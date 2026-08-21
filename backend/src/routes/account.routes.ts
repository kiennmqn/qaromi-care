import { Router } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

const router = Router();

router.post('/change-password', requireAuth, async (req, res) => {
    const userId = req.authUser?.id;
    const oldPassword = String(req.body.oldPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'Phiên đăng nhập không hợp lệ'
        });
    }

    if (!oldPassword || !newPassword) {
        return res.status(400).json({
            success: false,
            message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới'
        });
    }

    if (newPassword.length < 6) {
        return res.status(400).json({
            success: false,
            message: 'Mật khẩu mới phải có ít nhất 6 ký tự'
        });
    }

    try {
        const [rows] = await db.execute<RowDataPacket[]>(
            `SELECT username, password FROM users WHERE id = ? LIMIT 1`,
            [userId]
        );

        if (!rows[0]) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        if (!await verifyPassword(oldPassword, String(rows[0].password))) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu hiện tại không chính xác!'
            });
        }

        await db.execute(
            `UPDATE users SET password = ? WHERE id = ?`,
            [await hashPassword(newPassword), userId]
        );

        await db.execute(
            `INSERT INTO system_logs (user_id, user_name, module, action_details)
             VALUES (?, ?, 'USER', ?)`,
            [
                userId,
                req.authUser?.fullName || 'Hệ thống',
                `Đổi mật khẩu cho tài khoản: ${rows[0].username}`
            ]
        );

        return res.json({
            success: true,
            message: 'Đổi mật khẩu thành công!'
        });
    } catch (error) {
        console.error('CHANGE PASSWORD ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể đổi mật khẩu'
        });
    }
});

export default router;
