import { Router } from 'express';
import type { Request } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function isAdmin(req: Request) {
    return req.authUser?.role === 1;
}

async function writeLog(req: Request, details: string) {
    await db.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details) VALUES (?, ?, 'SETTING', ?)`,
        [req.authUser?.id || 0, req.authUser?.fullName || 'Hệ thống', details]
    );
}

router.get('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được sử dụng phân hệ này' });
    }

    try {
        const [settings] = await db.query<RowDataPacket[]>(`
            SELECT setting_key, setting_value, setting_name, description
            FROM system_settings
            ORDER BY setting_name ASC
        `);

        const [employees] = await db.query<RowDataPacket[]>(`
            SELECT
                e.id,
                e.full_name,
                e.department_id,
                d.name AS department_name
            FROM employees e
            LEFT JOIN departments d ON e.department_id = d.id
            WHERE e.status = 'ACTIVE'
            ORDER BY e.full_name ASC
        `);

        return res.json({
            success: true,
            settings: settings.map(row => ({
                key: String(row.setting_key),
                value: String(row.setting_value ?? ''),
                name: String(row.setting_name || row.setting_key),
                description: String(row.description || '')
            })),
            employees: employees.map(row => ({
                id: Number(row.id),
                fullName: String(row.full_name),
                departmentId: row.department_id !== null ? Number(row.department_id) : null,
                departmentName: row.department_name ? String(row.department_name) : ''
            }))
        });
    } catch (error) {
        console.error('SETTINGS GET ERROR:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tải cấu hình hệ thống. Kiểm tra bảng system_settings hiện có.'
        });
    }
});

router.put('/', requireAuth, async (req, res) => {
    if (!isAdmin(req)) {
        return res.status(403).json({ success: false, message: 'Chỉ Administrator được thực hiện thao tác này' });
    }

    const incoming = req.body?.settings;

    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return res.status(400).json({ success: false, message: 'Dữ liệu cấu hình không hợp lệ' });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.query<RowDataPacket[]>(`
            SELECT setting_key, setting_value, setting_name
            FROM system_settings
        `);

        const existing = new Map(
            existingRows.map(row => [
                String(row.setting_key),
                {
                    value: String(row.setting_value ?? ''),
                    name: String(row.setting_name || row.setting_key)
                }
            ])
        );

        const changes: string[] = [];

        for (const [key, rawValue] of Object.entries(incoming)) {
            if (!existing.has(key)) continue;

            let value = String(rawValue ?? '').trim();

            if (key === 'qaromi_delivery_fee') {
                const number = Number(value.replace(/[^\d.-]/g, ''));
                if (!Number.isFinite(number) || number < 0) {
                    throw new Error('Đơn giá vận chuyển phải là số không âm');
                }
                value = String(Math.round(number));
            }

            if (key === 'default_deliverer_id') {
                const employeeId = Number(value);

                if (!Number.isInteger(employeeId) || employeeId <= 0) {
                    throw new Error('Vui lòng chọn người giao hàng mặc định');
                }

                const [employeeRows] = await connection.execute<RowDataPacket[]>(
                    `SELECT id FROM employees WHERE id = ? AND status = 'ACTIVE' LIMIT 1`,
                    [employeeId]
                );

                if (!employeeRows[0]) {
                    throw new Error('Người giao hàng mặc định không còn hoạt động');
                }
            }

            if (key === 'ticket_completion_photo_required') {
                if (!['0', '1'].includes(value)) {
                    throw new Error('Cấu hình bắt buộc ảnh chỉ nhận giá trị Bật hoặc Tắt');
                }
            }

            const old = existing.get(key)!;

            if (old.value !== value) {
                changes.push(`${old.name}: ${old.value} -> ${value}`);
            }

            await connection.execute(
                `UPDATE system_settings SET setting_value = ? WHERE setting_key = ?`,
                [value, key]
            );
        }

        if (changes.length) {
            await connection.execute(
                `INSERT INTO system_logs (user_id, user_name, module, action_details) VALUES (?, ?, 'SETTING', ?)`,
                [
                    req.authUser?.id || 0,
                    req.authUser?.fullName || 'Hệ thống',
                    `Cập nhật cấu hình hệ thống: ${changes.join(' | ')}`
                ]
            );
        }

        await connection.commit();

        return res.json({
            success: true,
            message: 'Đã cập nhật cấu hình hệ thống thành công!'
        });
    } catch (error) {
        await connection.rollback();
        console.error('SETTINGS UPDATE ERROR:', error);

        return res.status(400).json({
            success: false,
            message: error instanceof Error ? error.message : 'Không thể cập nhật cấu hình'
        });
    } finally {
        connection.release();
    }
});

export default router;
