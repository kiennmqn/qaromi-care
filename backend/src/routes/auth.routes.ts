import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';
import jwt from 'jsonwebtoken';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { hashPassword, isBcryptHash, verifyPassword } from '../utils/password.js';

const router = Router();

interface UserRow extends RowDataPacket {
    id: number;
    username: string;
    password: string;
    full_name: string;
    role: number;
    department_id: number | null;
    employee_id: number | null;
    status: number;
    employee_name: string | null;
    employee_department_id: number | null;
    employee_status: string | null;
}

function buildUser(user: UserRow) {
    const isEmployeeUser = Number(user.role) === 4;

    return {
        id: Number(user.id),
        username: String(user.username),
        fullName: isEmployeeUser && user.employee_name
            ? String(user.employee_name)
            : String(user.full_name || ''),
        role: Number(user.role),
        departmentId: isEmployeeUser
            ? (user.employee_department_id !== null ? Number(user.employee_department_id) : null)
            : (user.department_id !== null ? Number(user.department_id) : null),
        employeeId: user.employee_id !== null ? Number(user.employee_id) : null
    };
}

router.post('/login', async (req: Request, res: Response) => {
    try {
        const username = String(req.body.username ?? '').trim();
        const password = String(req.body.password ?? '');

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập tài khoản và mật khẩu'
            });
        }

        const [rows] = await db.execute<UserRow[]>(`
            SELECT
                u.id,
                u.username,
                u.password,
                u.full_name,
                u.role,
                u.department_id,
                u.employee_id,
                u.status,
                e.full_name AS employee_name,
                e.department_id AS employee_department_id,
                e.status AS employee_status
            FROM users u
            LEFT JOIN employees e ON u.employee_id = e.id
            WHERE u.username = ?
              AND u.status = 1
            LIMIT 1
        `, [username]);

        const user = rows[0];

        if (!user || (Number(user.role) === 4 && (!user.employee_id || user.employee_status !== 'ACTIVE'))) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        const passwordOK = await verifyPassword(password, String(user.password));

        if (!passwordOK) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        // Tự nâng cấp password PHP/plaintext sang bcrypt sau lần login thành công.
        if (!isBcryptHash(String(user.password))) {
            const bcryptPassword = await hashPassword(password);
            await db.execute(
                `UPDATE users SET password = ? WHERE id = ?`,
                [bcryptPassword, user.id]
            );
        }

        const jwtSecret = process.env.JWT_SECRET;
        if (!jwtSecret) throw new Error('JWT_SECRET chưa được cấu hình');

        const authUser = buildUser(user);

        const token = jwt.sign(authUser, jwtSecret, { expiresIn: '8h' });

        res.cookie('qaromi_token', token, {
            httpOnly: true,
            secure: process.env.COOKIE_SECURE === 'true',
            sameSite: 'lax',
            maxAge: 8 * 60 * 60 * 1000
        });

        return res.json({
            success: true,
            user: authUser
        });
    } catch (error) {
        console.error('LOGIN ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Có lỗi xảy ra khi đăng nhập'
        });
    }
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
    return res.json({
        success: true,
        user: req.authUser
    });
});

router.post('/logout', (_req: Request, res: Response) => {
    res.clearCookie('qaromi_token', {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === 'true',
        sameSite: 'lax'
    });

    return res.json({
        success: true,
        message: 'Đăng xuất thành công'
    });
});

export default router;
