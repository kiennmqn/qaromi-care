import { Router } from 'express';
import type { Request } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { hashPassword } from '../utils/password.js';

const router = Router();

const ROLE_NAMES: Record<number, string> = {
    1: 'Admin',
    2: 'Manager',
    3: 'Unit User',
    4: 'Employee User'
};

function isAdmin(req: Request) {
    return req.authUser?.role === 1;
}

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function roleValue(value: unknown) {
    const role = Number(value);
    return [1, 2, 3, 4].includes(role) ? role : 4;
}

async function writeLog(req: Request, details: string) {
    await db.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details)
         VALUES (?, ?, 'USER', ?)`,
        [req.authUser?.id || 0, req.authUser?.fullName || 'Hệ thống', details]
    );
}

async function departmentName(id: number | null) {
    if (!id) return 'Hệ thống';

    const [rows] = await db.execute<RowDataPacket[]>(
        `SELECT name FROM departments WHERE id = ? LIMIT 1`,
        [id]
    );

    return rows[0] ? String(rows[0].name) : `ID ${id}`;
}

async function getEmployee(employeeId: number | null) {
    if (!employeeId) return null;

    const [rows] = await db.execute<RowDataPacket[]>(`
        SELECT
            e.id,
            e.full_name,
            e.department_id,
            d.name AS department_name
        FROM employees e
        LEFT JOIN departments d ON e.department_id = d.id
        WHERE e.id = ?
          AND e.status = 'ACTIVE'
        LIMIT 1
    `, [employeeId]);

    return rows[0] || null;
}

router.get('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được sử dụng phân hệ này'
        });
    }

    try {
        const [users] = await db.query<RowDataPacket[]>(`
            SELECT
                u.id,
                u.username,
                u.full_name,
                u.role,
                u.department_id,
                u.employee_id,
                u.status,
                d.name AS department_name,
                e.full_name AS employee_name
            FROM users u
            LEFT JOIN departments d ON u.department_id = d.id
            LEFT JOIN employees e ON u.employee_id = e.id
            ORDER BY u.role ASC, u.id DESC
        `);

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE status = 1
            ORDER BY name ASC
        `);

        return res.json({
            success: true,
            currentUserId: req.authUser?.id || 0,
            users: users.map(row => ({
                id: Number(row.id),
                username: String(row.username),
                fullName: String(row.full_name || ''),
                role: Number(row.role),
                departmentId: row.department_id !== null ? Number(row.department_id) : null,
                departmentName: row.department_name ? String(row.department_name) : '',
                employeeId: row.employee_id !== null ? Number(row.employee_id) : null,
                employeeName: row.employee_name ? String(row.employee_name) : '',
                status: Number(row.status ?? 1)
            })),
            departments: departments.map(row => ({
                id: Number(row.id),
                name: String(row.name)
            }))
        });
    } catch (error) {
        console.error('USERS GET ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể tải danh sách tài khoản'
        });
    }
});

/**
 * Search server-side để sau này 1.500+ nhân sự vẫn nhẹ.
 * Chỉ trả tối đa 50 kết quả và ưu tiên nhân sự chưa gắn với user.
 */
router.get('/employee-options', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được sử dụng chức năng này'
        });
    }

    const q = String(req.query.q || '').trim();
    const includeEmployeeId = positiveId(req.query.includeEmployeeId);
    const keyword = `%${q}%`;

    try {
        const params: Array<string | number> = [];
        const where: string[] = [`e.status = 'ACTIVE'`];

        if (q) {
            where.push(`(e.full_name LIKE ? OR d.name LIKE ?)`);
            params.push(keyword, keyword);
        }

        if (includeEmployeeId) {
            where.push(`(u.id IS NULL OR e.id = ?)`);
            params.push(includeEmployeeId);
        } else {
            where.push(`u.id IS NULL`);
        }

        const [rows] = await db.execute<RowDataPacket[]>(`
            SELECT
                e.id,
                e.full_name,
                e.department_id,
                d.name AS department_name
            FROM employees e
            LEFT JOIN departments d ON e.department_id = d.id
            LEFT JOIN users u ON u.employee_id = e.id
            WHERE ${where.join(' AND ')}
            ORDER BY e.full_name ASC
            LIMIT 50
        `, params);

        return res.json({
            success: true,
            employees: rows.map(row => ({
                id: Number(row.id),
                fullName: String(row.full_name),
                departmentId: row.department_id !== null ? Number(row.department_id) : null,
                departmentName: row.department_name ? String(row.department_name) : ''
            }))
        });
    } catch (error) {
        console.error('USER EMPLOYEE OPTIONS ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể tìm danh sách nhân sự'
        });
    }
});

router.post('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được thực hiện thao tác này'
        });
    }

    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const role = roleValue(req.body.role);

    let fullName = String(req.body.fullName || '').trim();
    let departmentId = positiveId(req.body.departmentId);
    let employeeId = positiveId(req.body.employeeId);

    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: 'Tên đăng nhập và mật khẩu là bắt buộc'
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            success: false,
            message: 'Mật khẩu khởi tạo phải có ít nhất 6 ký tự'
        });
    }

    try {
        if (role === 4) {
            const employee = await getEmployee(employeeId);

            if (!employee) {
                return res.status(400).json({
                    success: false,
                    message: 'Employee User bắt buộc phải liên kết với một nhân sự đang làm việc'
                });
            }

            employeeId = Number(employee.id);
            fullName = String(employee.full_name);
            departmentId = employee.department_id !== null
                ? Number(employee.department_id)
                : null;
        } else {
            employeeId = null;

            if (!fullName) {
                return res.status(400).json({
                    success: false,
                    message: 'Họ và tên là bắt buộc'
                });
            }
        }

        const [result] = await db.execute<ResultSetHeader>(`
            INSERT INTO users (
                username,
                password,
                full_name,
                role,
                department_id,
                employee_id
            ) VALUES (?, ?, ?, ?, ?, ?)
        `, [
            username,
            await hashPassword(password),
            fullName,
            role,
            departmentId,
            employeeId
        ]);

        await writeLog(
            req,
            `Tạo tài khoản mới: ${username} ` +
            `(Tên: ${fullName}, Quyền: ${ROLE_NAMES[role]}, ` +
            `Phòng: ${await departmentName(departmentId)}, ` +
            `Employee ID: ${employeeId || '-'})`
        );

        return res.json({
            success: true,
            message: 'Thêm tài khoản thành công!',
            id: result.insertId
        });
    } catch (error: any) {
        console.error('USERS ADD ERROR:', error);

        if (error?.code === 'ER_DUP_ENTRY') {
            const message = String(error?.message || '').includes('uq_users_employee_id')
                ? 'Nhân sự này đã được liên kết với một tài khoản khác'
                : 'Tên đăng nhập đã tồn tại';

            return res.status(409).json({
                success: false,
                message
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Không thể tạo tài khoản'
        });
    }
});

router.put('/:id', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được thực hiện thao tác này'
        });
    }

    const id = positiveId(req.params.id);
    const role = roleValue(req.body.role);

    let fullName = String(req.body.fullName || '').trim();
    let departmentId = positiveId(req.body.departmentId);
    let employeeId = positiveId(req.body.employeeId);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'Dữ liệu tài khoản không hợp lệ'
        });
    }

    try {
        const [oldRows] = await db.execute<RowDataPacket[]>(`
            SELECT
                id,
                username,
                full_name,
                role,
                department_id,
                employee_id
            FROM users
            WHERE id = ?
            LIMIT 1
        `, [id]);

        if (!oldRows[0]) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        if (role === 4) {
            const employee = await getEmployee(employeeId);

            if (!employee) {
                return res.status(400).json({
                    success: false,
                    message: 'Employee User bắt buộc phải liên kết với một nhân sự đang làm việc'
                });
            }

            employeeId = Number(employee.id);
            fullName = String(employee.full_name);
            departmentId = employee.department_id !== null
                ? Number(employee.department_id)
                : null;
        } else {
            employeeId = null;

            if (!fullName) {
                return res.status(400).json({
                    success: false,
                    message: 'Họ và tên là bắt buộc'
                });
            }
        }

        const old = oldRows[0];
        const changes: string[] = [];

        if (String(old.full_name || '') !== fullName) {
            changes.push(`Họ tên: ${old.full_name || ''} -> ${fullName}`);
        }

        if (Number(old.role) !== role) {
            changes.push(
                `Quyền: ${ROLE_NAMES[Number(old.role)] || old.role} -> ${ROLE_NAMES[role]}`
            );
        }

        const oldDept = old.department_id !== null ? Number(old.department_id) : null;

        if (oldDept !== departmentId) {
            changes.push(
                `Phòng ban: ${await departmentName(oldDept)} -> ${await departmentName(departmentId)}`
            );
        }

        const oldEmployeeId =
            old.employee_id !== null ? Number(old.employee_id) : null;

        if (oldEmployeeId !== employeeId) {
            changes.push(
                `Employee ID: ${oldEmployeeId || '-'} -> ${employeeId || '-'}`
            );
        }

        await db.execute(`
            UPDATE users
            SET
                full_name = ?,
                role = ?,
                department_id = ?,
                employee_id = ?
            WHERE id = ?
        `, [
            fullName,
            role,
            departmentId,
            employeeId,
            id
        ]);

        await writeLog(
            req,
            `Sửa tài khoản ${old.username}. Chi tiết: ` +
            `${changes.length ? changes.join(' | ') : 'Không có thay đổi'}`
        );

        return res.json({
            success: true,
            message: 'Cập nhật thông tin User thành công!'
        });
    } catch (error: any) {
        console.error('USERS EDIT ERROR:', error);

        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Nhân sự này đã được liên kết với một tài khoản khác'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Không thể cập nhật tài khoản'
        });
    }
});

router.post('/:id/reset-password', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được thực hiện thao tác này'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'Tài khoản không hợp lệ'
        });
    }

    try {
        const [rows] = await db.execute<RowDataPacket[]>(
            `SELECT username FROM users WHERE id = ? LIMIT 1`,
            [id]
        );

        if (!rows[0]) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        await db.execute(
            `UPDATE users SET password = ? WHERE id = ?`,
            [await hashPassword('123456'), id]
        );

        await writeLog(
            req,
            `Khôi phục mật khẩu (Reset về 123456) cho tài khoản: ${rows[0].username}`
        );

        return res.json({
            success: true,
            message: 'Đã Reset mật khẩu về 123456 thành công!'
        });
    } catch (error) {
        console.error('USERS RESET PASSWORD ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể Reset mật khẩu'
        });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({
            success: false,
            message: 'Chỉ Administrator được thực hiện thao tác này'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'Tài khoản không hợp lệ'
        });
    }

    if (id === req.authUser?.id) {
        return res.status(400).json({
            success: false,
            message: 'Không thể tự xóa tài khoản của chính mình!'
        });
    }

    try {
        const [rows] = await db.execute<RowDataPacket[]>(
            `SELECT username FROM users WHERE id = ? LIMIT 1`,
            [id]
        );

        if (!rows[0]) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        await db.execute(`DELETE FROM users WHERE id = ?`, [id]);

        await writeLog(
            req,
            `Xóa tài khoản: ${rows[0].username}`
        );

        return res.json({
            success: true,
            message: 'Đã xóa Tài khoản thành công!'
        });
    } catch (error: any) {
        console.error('USERS DELETE ERROR:', error);

        if (
            error?.code === 'ER_ROW_IS_REFERENCED_2' ||
            error?.code === 'ER_ROW_IS_REFERENCED'
        ) {
            return res.status(409).json({
                success: false,
                message: 'Không thể xóa tài khoản này vì đã phát sinh dữ liệu liên quan trong hệ thống'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Không thể xóa tài khoản'
        });
    }
});

export default router;
