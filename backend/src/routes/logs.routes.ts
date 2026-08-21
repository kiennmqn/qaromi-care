import { Router } from 'express';
import type { Request } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function isManager(req: Request) {
    return req.authUser?.role === 1 || req.authUser?.role === 2;
}

router.get('/', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập phân hệ này' });
    }

    try {
        const [rows] = await db.query<RowDataPacket[]>(`
            SELECT
                id,
                user_id,
                user_name,
                module,
                action_details,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
            FROM system_logs
            ORDER BY id DESC
            LIMIT 500
        `);

        return res.json({
            success: true,
            logs: rows.map(row => ({
                id: Number(row.id),
                userId: Number(row.user_id || 0),
                userName: String(row.user_name || ''),
                module: String(row.module || ''),
                actionDetails: String(row.action_details || ''),
                createdAt: String(row.created_at || '')
            }))
        });
    } catch (error) {
        console.error('LOGS GET ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải Lịch sử Hệ thống' });
    }
});

export default router;
