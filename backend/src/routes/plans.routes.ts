import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

type PlanType = 'SERVICE' | 'QAROMI';

function canManagePlans(req: Request) {
    return req.authUser?.role === 1 || req.authUser?.role === 2;
}

function validYear(value: unknown) {
    const year = Number(value);
    return Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : null;
}

function normalizeAmount(value: unknown) {
    const amount = Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
}

function normalizeType(value: unknown): PlanType | null {
    const type = String(value || '').toUpperCase();
    return type === 'SERVICE' || type === 'QAROMI' ? type : null;
}

function forbidden(res: Response) {
    return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền truy cập phân hệ Kế hoạch'
    });
}

/* ============================================================
   GET /api/plans?year=2026
============================================================ */

router.get('/', requireAuth, async (req: Request, res: Response) => {
    if (!canManagePlans(req)) return forbidden(res);

    try {
        const year = validYear(req.query.year) || new Date().getFullYear();

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE status = 1 AND is_referrer = 1
            ORDER BY id
        `);

        const [planRows] = await db.execute<RowDataPacket[]>(`
            SELECT department_id, plan_month, plan_type, target_revenue
            FROM department_plans
            WHERE plan_year = ?
            ORDER BY department_id, plan_type, plan_month
        `, [year]);

        const plans: Record<string, Record<string, number[]>> = {};

        for (const department of departments) {
            plans[String(department.id)] = {
                SERVICE: Array(12).fill(0),
                QAROMI: Array(12).fill(0)
            };
        }

        for (const row of planRows) {
            const departmentId = String(row.department_id);
            const type = normalizeType(row.plan_type);
            const month = Number(row.plan_month);

            if (!plans[departmentId] || !type || month < 1 || month > 12) continue;
            plans[departmentId][type][month - 1] = Number(row.target_revenue || 0);
        }

        return res.json({
            success: true,
            year,
            departments: departments.map(row => ({ id: Number(row.id), name: String(row.name) })),
            plans
        });
    } catch (error) {
        console.error('PLANS LOAD ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải dữ liệu Kế hoạch' });
    }
});

/* ============================================================
   PUT /api/plans/:type
   Body: { year, plans: [{ departmentId, months: number[12] }] }
============================================================ */

router.put('/:type', requireAuth, async (req: Request, res: Response) => {
    if (!canManagePlans(req)) return forbidden(res);

    const type = normalizeType(req.params.type);
    const year = validYear(req.body.year);
    const inputPlans = Array.isArray(req.body.plans) ? req.body.plans : [];

    if (!type) {
        return res.status(400).json({ success: false, message: 'Loại Kế hoạch không hợp lệ' });
    }

    if (!year) {
        return res.status(400).json({ success: false, message: 'Năm Kế hoạch không hợp lệ' });
    }

    if (inputPlans.length === 0) {
        return res.status(400).json({ success: false, message: 'Không có dữ liệu Kế hoạch để lưu' });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [departmentRows] = await connection.query<RowDataPacket[]>(`
            SELECT id
            FROM departments
            WHERE status = 1 AND is_referrer = 1
        `);

        const allowedDepartments = new Set(departmentRows.map(row => Number(row.id)));
        const updateSql = `UPDATE department_plans SET target_revenue = ?
                           WHERE department_id = ? AND plan_year = ? AND plan_month = ? AND plan_type = ?`;
        const insertSql = `INSERT INTO department_plans
                           (department_id, plan_year, plan_month, plan_type, target_revenue)
                           VALUES (?, ?, ?, ?, ?)`;

        let savedCells = 0;

        for (const item of inputPlans) {
            const departmentId = Number(item?.departmentId);
            const months = Array.isArray(item?.months) ? item.months : [];

            if (!allowedDepartments.has(departmentId)) continue;

            for (let month = 1; month <= 12; month++) {
                const amount = normalizeAmount(months[month - 1]);
                const [updated]: any = await connection.execute(updateSql, [amount, departmentId, year, month, type]);
                if (!updated.affectedRows) {
                    await connection.execute(insertSql, [departmentId, year, month, type, amount]);
                }
                savedCells++;
            }
        }

        await connection.execute(
            `INSERT INTO system_logs (user_id, user_name, module, action_details)
             VALUES (?, ?, 'PLAN', ?)`,
            [
                req.authUser!.id,
                req.authUser!.fullName,
                `Cập nhật Kế hoạch ${type === 'SERVICE' ? 'Dịch vụ gia tăng' : 'Qaromi'} năm ${year} (${savedCells} ô dữ liệu)`
            ]
        );

        await connection.commit();

        return res.json({
            success: true,
            message: `Đã lưu Kế hoạch ${type === 'SERVICE' ? 'Dịch vụ gia tăng' : 'Qaromi'} năm ${year} thành công!`
        });
    } catch (error) {
        await connection.rollback();
        console.error('PLANS SAVE ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể lưu dữ liệu Kế hoạch' });
    } finally {
        connection.release();
    }
});

export default router;
