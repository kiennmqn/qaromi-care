import { Router } from 'express';
import type { Request } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function isAdmin(req: Request) {
    return req.authUser?.role === 1;
}

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function boolValue(value: unknown) {
    return value === true || value === 1 || value === '1' ? 1 : 0;
}

async function writeLog(req: Request, details: string) {
    await db.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details) VALUES (?, ?, 'DEPARTMENT', ?)`,
        [req.authUser?.id || 0, req.authUser?.fullName || 'Hệ thống', details]
    );
}

router.get('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được sử dụng phân hệ này' });
    }

    try {
        const [rows] = await db.query<RowDataPacket[]>(`
            SELECT id, name, is_referrer, is_executor, can_do_service, can_do_qaromi, status
            FROM departments
            WHERE status = 1
            ORDER BY name ASC
        `);

        return res.json({
            success: true,
            departments: rows.map(row => ({
                id: Number(row.id),
                name: String(row.name),
                isReferrer: Number(row.is_referrer),
                isExecutor: Number(row.is_executor),
                canDoService: Number(row.can_do_service),
                canDoQaromi: Number(row.can_do_qaromi),
                status: Number(row.status)
            }))
        });
    } catch (error) {
        console.error('DEPARTMENTS GET ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải danh sách Phòng ban' });
    }
});

router.post('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được thực hiện thao tác này' });
    }

    const name = String(req.body.name || '').trim();
    const isReferrer = boolValue(req.body.isReferrer);
    const isExecutor = boolValue(req.body.isExecutor);
    const canDoService = boolValue(req.body.canDoService);
    const canDoQaromi = boolValue(req.body.canDoQaromi);

    if (!name) {
        return res.status(400).json({ success: false, message: 'Tên Phòng ban / Đơn vị không được để trống' });
    }

    try {
        const [result] = await db.execute<ResultSetHeader>(`
            INSERT INTO departments (
                name, is_referrer, is_executor, can_do_service, can_do_qaromi, status
            ) VALUES (?, ?, ?, ?, ?, 1)
        `, [name, isReferrer, isExecutor, canDoService, canDoQaromi]);

        await writeLog(
            req,
            `Thêm mới Phòng ban: ${name} (Tiếp thị: ${isReferrer ? 'Có' : 'Không'}, Thực thi: ${isExecutor ? 'Có' : 'Không'})`
        );

        return res.json({
            success: true,
            message: 'Thêm phòng ban thành công!',
            id: result.insertId
        });
    } catch (error: any) {
        console.error('DEPARTMENTS ADD ERROR:', error);

        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'Tên Phòng ban đã tồn tại' });
        }

        return res.status(500).json({ success: false, message: 'Không thể thêm Phòng ban' });
    }
});

router.put('/:id', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được thực hiện thao tác này' });
    }

    const id = positiveId(req.params.id);
    const name = String(req.body.name || '').trim();
    const isReferrer = boolValue(req.body.isReferrer);
    const isExecutor = boolValue(req.body.isExecutor);
    const canDoService = boolValue(req.body.canDoService);
    const canDoQaromi = boolValue(req.body.canDoQaromi);

    if (!id || !name) {
        return res.status(400).json({ success: false, message: 'Dữ liệu Phòng ban không hợp lệ' });
    }

    try {
        const [oldRows] = await db.execute<RowDataPacket[]>(`
            SELECT id, name, is_referrer, is_executor, can_do_service, can_do_qaromi
            FROM departments
            WHERE id = ? AND status = 1
            LIMIT 1
        `, [id]);

        if (!oldRows[0]) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy Phòng ban' });
        }

        const old = oldRows[0];
        const yesNo = (value: unknown) => Number(value) === 1 ? 'Có' : 'Không';
        const changes: string[] = [];

        if (String(old.name) !== name) changes.push(`Tên: ${old.name} -> ${name}`);
        if (Number(old.is_referrer) !== isReferrer) changes.push(`Tiếp thị: ${yesNo(old.is_referrer)} -> ${yesNo(isReferrer)}`);
        if (Number(old.is_executor) !== isExecutor) changes.push(`Thực thi: ${yesNo(old.is_executor)} -> ${yesNo(isExecutor)}`);
        if (Number(old.can_do_service) !== canDoService) changes.push(`Mảng DVGT: ${yesNo(old.can_do_service)} -> ${yesNo(canDoService)}`);
        if (Number(old.can_do_qaromi) !== canDoQaromi) changes.push(`Mảng Qaromi: ${yesNo(old.can_do_qaromi)} -> ${yesNo(canDoQaromi)}`);

        await db.execute(`
            UPDATE departments
            SET name = ?, is_referrer = ?, is_executor = ?, can_do_service = ?, can_do_qaromi = ?
            WHERE id = ?
        `, [name, isReferrer, isExecutor, canDoService, canDoQaromi, id]);

        await writeLog(
            req,
            `Sửa cấu hình Phòng ban ${old.name}. Chi tiết: ${changes.length ? changes.join(' | ') : 'Không có thay đổi'}`
        );

        return res.json({ success: true, message: 'Cập nhật cấu hình phòng ban thành công!' });
    } catch (error: any) {
        console.error('DEPARTMENTS EDIT ERROR:', error);

        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'Tên Phòng ban đã tồn tại' });
        }

        return res.status(500).json({ success: false, message: 'Không thể cập nhật Phòng ban' });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được thực hiện thao tác này' });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({ success: false, message: 'Phòng ban không hợp lệ' });
    }

    try {
        const [rows] = await db.execute<RowDataPacket[]>(
            `SELECT name FROM departments WHERE id = ? AND status = 1 LIMIT 1`,
            [id]
        );

        if (!rows[0]) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy Phòng ban' });
        }

        await db.execute(`UPDATE departments SET status = 0 WHERE id = ?`, [id]);
        await writeLog(req, `Vô hiệu hóa Phòng ban: ${rows[0].name}`);

        return res.json({ success: true, message: 'Đã vô hiệu hóa phòng ban!' });
    } catch (error) {
        console.error('DEPARTMENTS DISABLE ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể vô hiệu hóa Phòng ban' });
    }
});

export default router;
