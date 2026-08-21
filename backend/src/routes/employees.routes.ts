import { Router } from 'express';
import type { Request, Response } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const POSITIONS = [
    'Chủ tịch HĐQT',
    'Tổng giám đốc',
    'Phó Tổng giám đốc',
    'Chủ tịch Công đoàn',
    'Trưởng phòng ban',
    'Phó phòng ban',
    'Tổ trưởng',
    'Tổ phó',
    'Công nhân viên',
    'Nhân viên'
];

const POSITION_ORDER = `
    CASE e.position
        WHEN 'Chủ tịch HĐQT' THEN 1
        WHEN 'Tổng giám đốc' THEN 2
        WHEN 'Phó Tổng giám đốc' THEN 3
        WHEN 'Chủ tịch Công đoàn' THEN 4
        WHEN 'Trưởng phòng ban' THEN 5
        WHEN 'Trưởng phòng' THEN 5
        WHEN 'Tổ trưởng' THEN 6
        WHEN 'Phó phòng ban' THEN 7
        WHEN 'Phó phòng' THEN 7
        WHEN 'Tổ phó' THEN 8
        ELSE 9
    END
`;

function isManager(req: Request) {
    return req.authUser?.role === 1 || req.authUser?.role === 2;
}

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function validStatus(value: unknown) {
    return String(value) === 'RESIGNED' ? 'RESIGNED' : 'ACTIVE';
}

function normalizePosition(value: unknown) {
    const position = String(value || '').trim();

    // Chuẩn hóa 2 tên chức vụ cũ về tên dùng thống nhất hiện nay.
    if (position === 'Trưởng phòng') return 'Trưởng phòng ban';
    if (position === 'Phó phòng') return 'Phó phòng ban';

    return position;
}

async function writeLog(req: Request, details: string) {
    await db.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details) VALUES (?, ?, 'EMPLOYEE', ?)`,
        [req.authUser?.id || 0, req.authUser?.fullName || 'Hệ thống', details]
    );
}

async function departmentName(id: number) {
    const [rows] = await db.execute<RowDataPacket[]>(
        `SELECT name FROM departments WHERE id = ? LIMIT 1`,
        [id]
    );
    return rows[0] ? String(rows[0].name) : `ID ${id}`;
}

router.get('/', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập phân hệ này' });
    }

    const departmentId = positiveId(req.query.departmentId);
    const sort = String(req.query.sort) === 'dept' ? 'dept' : 'position';

    try {
        const params: number[] = [];
        const where = departmentId ? 'WHERE e.department_id = ?' : '';
        if (departmentId) params.push(departmentId);

        const orderBy = sort === 'dept'
            ? `CASE WHEN d.name = 'Ban lãnh đạo' THEN 0 ELSE 1 END ASC, d.name ASC, ${POSITION_ORDER} ASC, SUBSTRING_INDEX(e.full_name, ' ', -1) ASC`
            : `${POSITION_ORDER} ASC, SUBSTRING_INDEX(e.full_name, ' ', -1) ASC`;

        const [employees] = await db.execute<RowDataPacket[]>(`
            SELECT
                e.id,
                e.full_name,
                e.department_id,
                e.position,
                e.notes,
                e.status,
                d.name AS department_name
            FROM employees e
            LEFT JOIN departments d ON e.department_id = d.id
            ${where}
            ORDER BY ${orderBy}
        `, params);

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE status = 1
            ORDER BY name ASC
        `);

        return res.json({
            success: true,
            departmentId,
            sort,
            positions: POSITIONS,
            departments: departments.map(row => ({ id: Number(row.id), name: String(row.name) })),
            employees: employees.map(row => ({
                id: Number(row.id),
                fullName: String(row.full_name),
                departmentId: row.department_id !== null ? Number(row.department_id) : null,
                departmentName: row.department_name ? String(row.department_name) : '',
                position: String(row.position || ''),
                notes: String(row.notes || ''),
                status: String(row.status)
            }))
        });
    } catch (error) {
        console.error('EMPLOYEES GET ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải danh sách nhân sự' });
    }
});

router.post('/', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }

    const fullName = String(req.body.fullName || '').trim();
    const departmentId = positiveId(req.body.departmentId);
    const position = normalizePosition(req.body.position);
    const notes = String(req.body.notes || '').trim();
    const status = validStatus(req.body.status);

    if (!fullName || !departmentId || !position) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ Họ tên, Phòng ban và Chức vụ' });
    }

    if (!POSITIONS.includes(position)) {
        return res.status(400).json({ success: false, message: 'Chức vụ không nằm trong danh sách chức vụ chuẩn' });
    }

    try {
        const [result] = await db.execute<ResultSetHeader>(
            `INSERT INTO employees (full_name, department_id, position, notes, status) VALUES (?, ?, ?, ?, ?)`,
            [fullName, departmentId, position, notes, status]
        );

        const deptName = await departmentName(departmentId);
        await writeLog(req, `Thêm NS mới: ${fullName} (Phòng: ${deptName}, Chức vụ: ${position})`);

        return res.json({ success: true, message: 'Thêm nhân sự thành công!', id: result.insertId });
    } catch (error) {
        console.error('EMPLOYEES ADD ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể thêm nhân sự' });
    }
});

router.put('/:id', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }

    const id = positiveId(req.params.id);
    const fullName = String(req.body.fullName || '').trim();
    const departmentId = positiveId(req.body.departmentId);
    const position = normalizePosition(req.body.position);
    const notes = String(req.body.notes || '').trim();
    const status = validStatus(req.body.status);

    if (!id || !fullName || !departmentId || !position) {
        return res.status(400).json({ success: false, message: 'Dữ liệu nhân sự không hợp lệ' });
    }

    if (!POSITIONS.includes(position)) {
        return res.status(400).json({ success: false, message: 'Chức vụ không nằm trong danh sách chức vụ chuẩn' });
    }

    try {
        const [oldRows] = await db.execute<RowDataPacket[]>(
            `SELECT id, full_name, department_id, position, notes, status FROM employees WHERE id = ? LIMIT 1`,
            [id]
        );

        if (!oldRows[0]) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân sự' });

        const old = oldRows[0];
        const changes: string[] = [];

        if (String(old.full_name) !== fullName) changes.push(`Tên: ${old.full_name} -> ${fullName}`);

        if (Number(old.department_id) !== departmentId) {
            const oldDept = old.department_id ? await departmentName(Number(old.department_id)) : 'Không có';
            const newDept = await departmentName(departmentId);
            changes.push(`Phòng ban: ${oldDept} -> ${newDept}`);
        }

        if (String(old.position || '') !== position) changes.push(`Chức vụ: ${old.position || '-'} -> ${position}`);
        if (String(old.status) !== status) {
            changes.push(`Trạng thái: ${old.status === 'ACTIVE' ? 'Đang làm việc' : 'Đã nghỉ/Chuyển'} -> ${status === 'ACTIVE' ? 'Đang làm việc' : 'Đã nghỉ/Chuyển'}`);
        }
        if (String(old.notes || '') !== notes) changes.push(`Ghi chú: ${old.notes || ''} -> ${notes}`);

        await db.execute(
            `UPDATE employees SET full_name = ?, department_id = ?, position = ?, notes = ?, status = ? WHERE id = ?`,
            [fullName, departmentId, position, notes, status, id]
        );

        // Đồng bộ tài khoản Employee User nếu nhân sự được đổi tên / chuyển đơn vị / nghỉ việc.
        await db.execute(
            `UPDATE users
             SET
                full_name = ?,
                department_id = ?,
                status = CASE WHEN ? = 'ACTIVE' THEN 1 ELSE 0 END
             WHERE employee_id = ?
               AND role = 4`,
            [fullName, departmentId, status, id]
        );

        await writeLog(req, `Sửa thông tin NS ${old.full_name}. Chi tiết: ${changes.length ? changes.join(' | ') : 'Không có thay đổi'}`);

        return res.json({ success: true, message: 'Cập nhật thông tin thành công!' });
    } catch (error) {
        console.error('EMPLOYEES EDIT ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể cập nhật nhân sự' });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }

    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Nhân sự không hợp lệ' });

    try {
        const [oldRows] = await db.execute<RowDataPacket[]>(
            `SELECT full_name FROM employees WHERE id = ? LIMIT 1`,
            [id]
        );

        if (!oldRows[0]) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân sự' });

        await db.execute(`DELETE FROM employees WHERE id = ?`, [id]);
        await writeLog(req, `Xóa vĩnh viễn NS: ${oldRows[0].full_name}`);

        return res.json({ success: true, message: 'Đã xóa nhân sự!' });
    } catch (error: any) {
        console.error('EMPLOYEES DELETE ERROR:', error);

        if (error?.code === 'ER_ROW_IS_REFERENCED_2' || error?.code === 'ER_ROW_IS_REFERENCED') {
            return res.status(409).json({
                success: false,
                message: 'Không thể xóa nhân sự này vì đã phát sinh dữ liệu trong hệ thống. Hãy chuyển trạng thái sang Nghỉ / Chuyển ĐV.'
            });
        }

        return res.status(500).json({ success: false, message: 'Không thể xóa nhân sự' });
    }
});

export default router;
