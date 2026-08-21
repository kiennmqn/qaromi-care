import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { hashPassword, isBcryptHash, verifyPassword } from '../utils/password.js';

const router = Router();

const ACCESS_TOKEN_TTL = '30m';
const REFRESH_TOKEN_DAYS = 30;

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

function refreshHash(token: string) {
    return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function newRefreshToken() {
    return crypto.randomBytes(48).toString('hex');
}

function refreshExpiry() {
    const date = new Date();
    date.setDate(date.getDate() + REFRESH_TOKEN_DAYS);
    return date;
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

function validateEmployeeUser(user: UserRow) {
    return Number(user.role) !== 4 ||
        (user.employee_id !== null && user.employee_status === 'ACTIVE');
}

function signAccessToken(user: ReturnType<typeof buildUser>) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) throw new Error('JWT_SECRET chưa được cấu hình');

    return jwt.sign(user, jwtSecret, { expiresIn: ACCESS_TOKEN_TTL });
}

async function insertRefreshToken(
    userId: number,
    refreshToken: string,
    deviceName: string | null
) {
    await db.execute(`
        INSERT INTO mobile_refresh_tokens (
            user_id,
            token_hash,
            device_name,
            expires_at
        ) VALUES (?, ?, ?, ?)
    `, [
        userId,
        refreshHash(refreshToken),
        deviceName,
        refreshExpiry()
    ]);
}

router.post('/login', async (req: Request, res: Response) => {
    try {
        const username = String(req.body.username || '').trim();
        const password = String(req.body.password || '');
        const deviceName = String(req.body.deviceName || '').trim().slice(0, 150) || null;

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

        if (!user || !validateEmployeeUser(user)) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        if (!await verifyPassword(password, String(user.password))) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        if (!isBcryptHash(String(user.password))) {
            await db.execute(
                `UPDATE users SET password = ? WHERE id = ?`,
                [await hashPassword(password), user.id]
            );
        }

        const authUser = buildUser(user);
        const accessToken = signAccessToken(authUser);
        const refreshToken = newRefreshToken();

        await insertRefreshToken(user.id, refreshToken, deviceName);

        // Dọn token hết hạn/revoked cũ của chính user.
        await db.execute(`
            DELETE FROM mobile_refresh_tokens
            WHERE user_id = ?
              AND (
                    expires_at < NOW()
                    OR (revoked_at IS NOT NULL AND revoked_at < DATE_SUB(NOW(), INTERVAL 30 DAY))
              )
        `, [user.id]);

        return res.json({
            success: true,
            accessToken,
            refreshToken,
            expiresInSeconds: 30 * 60,
            user: authUser
        });
    } catch (error) {
        console.error('MOBILE LOGIN ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể đăng nhập ứng dụng'
        });
    }
});

router.post('/refresh', async (req: Request, res: Response) => {
    const refreshToken = String(req.body.refreshToken || '').trim();
    const deviceName = String(req.body.deviceName || '').trim().slice(0, 150) || null;

    if (!refreshToken) {
        return res.status(400).json({
            success: false,
            message: 'Thiếu refresh token'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute<UserRow[]>(`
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
                e.status AS employee_status,
                mrt.id AS refresh_id
            FROM mobile_refresh_tokens mrt
            INNER JOIN users u ON mrt.user_id = u.id
            LEFT JOIN employees e ON u.employee_id = e.id
            WHERE mrt.token_hash = ?
              AND mrt.revoked_at IS NULL
              AND mrt.expires_at > NOW()
              AND u.status = 1
            LIMIT 1
            FOR UPDATE
        `, [refreshHash(refreshToken)]);

        const user = rows[0];

        if (!user || !validateEmployeeUser(user)) {
            await connection.rollback();
            return res.status(401).json({
                success: false,
                message: 'Phiên đăng nhập đã hết hạn'
            });
        }

        await connection.execute(`
            UPDATE mobile_refresh_tokens
            SET revoked_at = NOW(), last_used_at = NOW()
            WHERE id = ?
        `, [(user as any).refresh_id]);

        const authUser = buildUser(user);
        const accessToken = signAccessToken(authUser);
        const nextRefreshToken = newRefreshToken();

        await connection.execute(`
            INSERT INTO mobile_refresh_tokens (
                user_id,
                token_hash,
                device_name,
                expires_at
            ) VALUES (?, ?, ?, ?)
        `, [
            user.id,
            refreshHash(nextRefreshToken),
            deviceName,
            refreshExpiry()
        ]);

        await connection.commit();

        return res.json({
            success: true,
            accessToken,
            refreshToken: nextRefreshToken,
            expiresInSeconds: 30 * 60,
            user: authUser
        });
    } catch (error) {
        await connection.rollback();
        console.error('MOBILE REFRESH ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể làm mới phiên đăng nhập'
        });
    } finally {
        connection.release();
    }
});

router.post('/logout', async (req: Request, res: Response) => {
    const refreshToken = String(req.body.refreshToken || '').trim();

    if (refreshToken) {
        await db.execute(`
            UPDATE mobile_refresh_tokens
            SET revoked_at = NOW()
            WHERE token_hash = ?
              AND revoked_at IS NULL
        `, [refreshHash(refreshToken)]);
    }

    return res.json({
        success: true,
        message: 'Đăng xuất thành công'
    });
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
    return res.json({
        success: true,
        user: req.authUser
    });
});

export default router;
