import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

interface AuthTokenPayload {
    id: number;
    username: string;
    fullName: string;
    role: number;
    departmentId: number | null;
    employeeId: number | null;
}

function getRequestToken(req: Request) {
    const authorization = String(req.headers.authorization || '').trim();

    if (authorization.toLowerCase().startsWith('bearer ')) {
        return authorization.substring(7).trim();
    }

    return req.cookies?.qaromi_token || null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
    const token = getRequestToken(req);
    const jwtSecret = process.env.JWT_SECRET;

    if (!token || !jwtSecret) {
        return res.status(401).json({
            success: false,
            message: 'Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn'
        });
    }

    try {
        const payload = jwt.verify(token, jwtSecret) as AuthTokenPayload;

        req.authUser = {
            id: Number(payload.id),
            username: String(payload.username),
            fullName: String(payload.fullName),
            role: Number(payload.role),
            departmentId: payload.departmentId !== null ? Number(payload.departmentId) : null,
            employeeId: payload.employeeId !== null && payload.employeeId !== undefined
                ? Number(payload.employeeId)
                : null
        };

        return next();
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn'
        });
    }
}

/**
 * Middleware này đặt SAU requireAuth ở server.ts.
 * Employee User (role 4) chỉ được dùng Auth + Tickets của chính mình + Account.
 */
export function requireUnitOrHigher(req: Request, res: Response, next: NextFunction) {
    if (!req.authUser) {
        return res.status(401).json({
            success: false,
            message: 'Bạn chưa đăng nhập'
        });
    }

    if (![1, 2, 3].includes(req.authUser.role)) {
        return res.status(403).json({
            success: false,
            message: 'Tài khoản Nhân viên không có quyền truy cập phân hệ này'
        });
    }

    return next();
}
