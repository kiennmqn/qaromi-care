import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function asNumber(value: unknown) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

function percent(actual: number, plan: number) {
    return plan > 0 ? (actual / plan) * 100 : 0;
}

/* ============================================================
   BÁO CÁO VẬN ĐỘNG - SO VỚI KẾ HOẠCH
============================================================ */

router.get('/movement', requireAuth, async (req: Request, res: Response) => {
    try {
        const now = new Date();
        const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
        const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getFullYear()));

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE status = 1 AND is_referrer = 1
            ORDER BY id
        `);

        const [planRows] = await db.execute<RowDataPacket[]>(`
            SELECT department_id, plan_type, target_revenue
            FROM department_plans
            WHERE plan_month = ? AND plan_year = ?
        `, [month, year]);

        const [actualRows] = await db.execute<RowDataPacket[]>(`
            SELECT referrer_dept_id, ticket_type, SUM(revenue) AS actual_revenue
            FROM tickets
            WHERE status = 'COMPLETED'
              AND MONTH(execution_date) = ?
              AND YEAR(execution_date) = ?
            GROUP BY referrer_dept_id, ticket_type
        `, [month, year]);

        const plans = new Map<string, number>();
        const actuals = new Map<string, number>();

        for (const row of planRows) {
            plans.set(`${row.department_id}:${row.plan_type}`, asNumber(row.target_revenue));
        }

        for (const row of actualRows) {
            actuals.set(`${row.referrer_dept_id}:${row.ticket_type}`, asNumber(row.actual_revenue));
        }

        const totals = {
            planService: 0, planQaromi: 0, planTotal: 0,
            actualService: 0, actualQaromi: 0, actualTotal: 0
        };

        const rows = departments.map(dept => {
            const id = Number(dept.id);

            const planService = plans.get(`${id}:SERVICE`) || 0;
            const planQaromi = plans.get(`${id}:QAROMI`) || 0;
            const planTotal = planService + planQaromi;

            const actualService = actuals.get(`${id}:SERVICE`) || 0;
            const actualQaromi = actuals.get(`${id}:QAROMI`) || 0;
            const actualTotal = actualService + actualQaromi;

            totals.planService += planService;
            totals.planQaromi += planQaromi;
            totals.planTotal += planTotal;
            totals.actualService += actualService;
            totals.actualQaromi += actualQaromi;
            totals.actualTotal += actualTotal;

            return {
                departmentId: id,
                departmentName: String(dept.name),
                planService, planQaromi, planTotal,
                actualService, actualQaromi, actualTotal,
                percentService: percent(actualService, planService),
                percentQaromi: percent(actualQaromi, planQaromi),
                percentTotal: percent(actualTotal, planTotal)
            };
        });

        return res.json({
            success: true,
            month,
            year,
            rows,
            totals: {
                ...totals,
                percentService: percent(totals.actualService, totals.planService),
                percentQaromi: percent(totals.actualQaromi, totals.planQaromi),
                percentTotal: percent(totals.actualTotal, totals.planTotal)
            }
        });
    } catch (error) {
        console.error('REPORT MOVEMENT ERROR:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tải Báo cáo vận động'
        });
    }
});

/* ============================================================
   BÁO CÁO THỰC HIỆN THEO ĐƠN VỊ
============================================================ */

router.get('/units', requireAuth, async (req: Request, res: Response) => {
    try {
        const role = req.authUser?.role || 0;

        if (![1, 2, 3].includes(role)) {
            return res.status(403).json({
                success: false,
                message: 'Bạn không có quyền truy cập Báo cáo thực hiện'
            });
        }

        const now = new Date();
        const filterType = ['month', 'quarter', 'custom'].includes(String(req.query.filterType))
            ? String(req.query.filterType)
            : 'month';

        let fromDate = '';
        let toDate = '';
        let periodLabel = '';

        if (filterType === 'month') {
            const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
            const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getFullYear()));
            const lastDay = new Date(year, month, 0).getDate();

            fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
            toDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
            periodLabel = `Tháng ${month}/${year}`;
        } else if (filterType === 'quarter') {
            const quarter = Math.min(4, Math.max(1, Number(req.query.quarter) || Math.ceil((now.getMonth() + 1) / 3)));
            const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getFullYear()));
            const startMonth = (quarter - 1) * 3 + 1;
            const endMonth = startMonth + 2;
            const lastDay = new Date(year, endMonth, 0).getDate();

            fromDate = `${year}-${String(startMonth).padStart(2, '0')}-01`;
            toDate = `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
            periodLabel = `Quý ${quarter} Năm ${year}`;
        } else {
            fromDate = String(req.query.fromDate || '').slice(0, 10);
            toDate = String(req.query.toDate || '').slice(0, 10);

            if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
                return res.status(400).json({
                    success: false,
                    message: 'Khoảng ngày tùy chọn không hợp lệ'
                });
            }

            if (fromDate > toDate) {
                return res.status(400).json({
                    success: false,
                    message: 'Từ ngày không được lớn hơn Đến ngày'
                });
            }

            const formatDate = (value: string) => {
                const [y, m, d] = value.split('-');
                return `${d}/${m}/${y}`;
            };

            periodLabel = `Từ ${formatDate(fromDate)} đến ${formatDate(toDate)}`;
        }

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE is_executor = 1 AND status = 1
            ORDER BY id DESC
        `);

        const [services] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM services
            WHERE status = 1
            ORDER BY id
        `);

        const [products] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM products
            WHERE status = 1
            ORDER BY id
        `);

        const [serviceRows] = await db.execute<RowDataPacket[]>(`
            SELECT executor_dept_id, service_id,
                   COUNT(*) AS qty,
                   COALESCE(SUM(revenue), 0) AS rev
            FROM tickets
            WHERE status = 'COMPLETED'
              AND ticket_type = 'SERVICE'
              AND execution_date BETWEEN ? AND ?
            GROUP BY executor_dept_id, service_id
        `, [fromDate, toDate]);

        const [qaromiRows] = await db.execute<RowDataPacket[]>(`
            SELECT executor_dept_id, product_id,
                   COALESCE(SUM(quantity), 0) AS qty,
                   COALESCE(SUM(revenue), 0) AS rev
            FROM tickets
            WHERE status = 'COMPLETED'
              AND ticket_type = 'QAROMI'
              AND execution_date BETWEEN ? AND ?
            GROUP BY executor_dept_id, product_id
        `, [fromDate, toDate]);

        const serviceMap = new Map<string, { qty: number; rev: number }>();
        const qaromiMap = new Map<string, { qty: number; rev: number }>();

        for (const row of serviceRows) {
            serviceMap.set(`${row.executor_dept_id}:${row.service_id}`, {
                qty: asNumber(row.qty),
                rev: asNumber(row.rev)
            });
        }

        for (const row of qaromiRows) {
            qaromiMap.set(`${row.executor_dept_id}:${row.product_id}`, {
                qty: asNumber(row.qty),
                rev: asNumber(row.rev)
            });
        }

        const totalServiceByItem: Record<string, { qty: number; rev: number }> = {};
        const totalQaromiByItem: Record<string, { qty: number; rev: number }> = {};

        for (const service of services) {
            totalServiceByItem[String(service.id)] = { qty: 0, rev: 0 };
        }

        for (const product of products) {
            totalQaromiByItem[String(product.id)] = { qty: 0, rev: 0 };
        }

        const totals = {
            serviceQty: 0,
            serviceRevenue: 0,
            qaromiQty: 0,
            qaromiRevenue: 0
        };

        const rows = departments.map(dept => {
            const deptId = Number(dept.id);
            const serviceData: Record<string, { qty: number; rev: number }> = {};
            const qaromiData: Record<string, { qty: number; rev: number }> = {};

            let serviceQty = 0;
            let serviceRevenue = 0;
            let qaromiQty = 0;
            let qaromiRevenue = 0;

            for (const service of services) {
                const item = serviceMap.get(`${deptId}:${service.id}`) || { qty: 0, rev: 0 };
                serviceData[String(service.id)] = item;

                serviceQty += item.qty;
                serviceRevenue += item.rev;

                totalServiceByItem[String(service.id)].qty += item.qty;
                totalServiceByItem[String(service.id)].rev += item.rev;
            }

            for (const product of products) {
                const item = qaromiMap.get(`${deptId}:${product.id}`) || { qty: 0, rev: 0 };
                qaromiData[String(product.id)] = item;

                qaromiQty += item.qty;
                qaromiRevenue += item.rev;

                totalQaromiByItem[String(product.id)].qty += item.qty;
                totalQaromiByItem[String(product.id)].rev += item.rev;
            }

            totals.serviceQty += serviceQty;
            totals.serviceRevenue += serviceRevenue;
            totals.qaromiQty += qaromiQty;
            totals.qaromiRevenue += qaromiRevenue;

            return {
                departmentId: deptId,
                departmentName: String(dept.name),
                serviceQty,
                serviceRevenue,
                qaromiQty,
                qaromiRevenue,
                totalRevenue: serviceRevenue + qaromiRevenue,
                services: serviceData,
                products: qaromiData
            };
        });

        return res.json({
            success: true,
            filterType,
            fromDate,
            toDate,
            periodLabel,
            services: services.map(row => ({ id: Number(row.id), name: String(row.name) })),
            products: products.map(row => ({ id: Number(row.id), name: String(row.name) })),
            rows,
            totals: {
                ...totals,
                totalRevenue: totals.serviceRevenue + totals.qaromiRevenue,
                services: totalServiceByItem,
                products: totalQaromiByItem
            }
        });
    } catch (error) {
        console.error('REPORT UNITS ERROR:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tải Báo cáo thực hiện'
        });
    }
});

export default router;
