import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function cleanDate(value: unknown) {
    return String(value || '').slice(0, 10);
}

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function isValidDate(value: string) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/* ============================================================
   ĐỐI SOÁT VẬN CHUYỂN
   Giữ nguyên logic recon.php cũ:
   - Cá nhân: lọc theo td.deliverer_emp_id
   - Phòng ban: lọc theo phòng ban của nhân viên giao
   - Chỉ QAROMI + PERSON_DELIVERY + COMPLETED
============================================================ */

router.get('/', requireAuth, async (req: Request, res: Response) => {
    try {
        const tab = String(req.query.tab || 'canhan') === 'phongban'
            ? 'phongban'
            : 'canhan';

        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const lastDay = new Date(year, month, 0).getDate();

        const defaultFrom = `${year}-${String(month).padStart(2, '0')}-01`;
        const defaultTo = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

        const fromDate = cleanDate(req.query.fromDate) || defaultFrom;
        const toDate = cleanDate(req.query.toDate) || defaultTo;

        if (!isValidDate(fromDate) || !isValidDate(toDate)) {
            return res.status(400).json({
                success: false,
                message: 'Khoảng thời gian không hợp lệ'
            });
        }

        if (fromDate > toDate) {
            return res.status(400).json({
                success: false,
                message: 'Từ ngày không được lớn hơn Đến ngày'
            });
        }

        const employeeId = positiveId(req.query.employeeId);
        const departmentId = positiveId(req.query.departmentId);

        const [employees] = await db.query<RowDataPacket[]>(`
            SELECT
                e.id,
                e.full_name,
                e.department_id,
                d.name AS department_name
            FROM employees e
            LEFT JOIN departments d ON e.department_id = d.id
            WHERE e.status = 'ACTIVE'
            ORDER BY e.full_name
        `);

        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE status = 1 AND is_referrer = 1
            ORDER BY id ASC
        `);

        let detailRows: RowDataPacket[] = [];
        let selectedName = '';

        const baseSelect = `
            SELECT
                t.id,
                t.customer_name,
                t.customer_phone,
                t.customer_address,
                p.name AS product_name,
                p.unit,
                t.quantity,
                t.revenue,
                DATE_FORMAT(t.execution_date, '%Y-%m-%d') AS execution_date,
                COALESCE(td.total_fee, 0) AS total_delivery_fee,
                td.deliverer_emp_id,
                e.full_name,
                e.department_id,
                d.name AS deliverer_department_name
            FROM tickets t
            JOIN products p ON t.product_id = p.id
            JOIN ticket_deliveries td ON t.id = td.ticket_id
            JOIN employees e ON td.deliverer_emp_id = e.id
            LEFT JOIN departments d ON e.department_id = d.id
            WHERE t.ticket_type = 'QAROMI'
              AND td.delivery_method = 'PERSON_DELIVERY'
              AND t.status = 'COMPLETED'
        `;

        if (tab === 'canhan' && employeeId) {
            const [rows] = await db.execute<RowDataPacket[]>(`
                ${baseSelect}
                  AND td.deliverer_emp_id = ?
                  AND DATE(t.execution_date) BETWEEN ? AND ?
                ORDER BY t.execution_date DESC, t.id DESC
            `, [employeeId, fromDate, toDate]);

            detailRows = rows;

            const selected = employees.find(row => Number(row.id) === employeeId);
            selectedName = selected ? String(selected.full_name) : '';
        }

        if (tab === 'phongban' && departmentId) {
            const [rows] = await db.execute<RowDataPacket[]>(`
                ${baseSelect}
                  AND e.department_id = ?
                  AND DATE(t.execution_date) BETWEEN ? AND ?
                ORDER BY t.execution_date DESC, t.id DESC
            `, [departmentId, fromDate, toDate]);

            detailRows = rows;

            const selected = departments.find(row => Number(row.id) === departmentId);
            selectedName = selected ? String(selected.name) : '';
        }

        const details = detailRows.map(row => ({
            ticketId: Number(row.id),
            executionDate: String(row.execution_date || ''),
            delivererEmployeeId: Number(row.deliverer_emp_id),
            delivererName: String(row.full_name || ''),
            delivererDepartmentName: row.deliverer_department_name
                ? String(row.deliverer_department_name)
                : '',
            customerName: String(row.customer_name || ''),
            customerPhone: String(row.customer_phone || ''),
            customerAddress: String(row.customer_address || ''),
            productName: String(row.product_name || ''),
            productUnit: String(row.unit || ''),
            quantity: Number(row.quantity || 0),
            revenue: Number(row.revenue || 0),
            deliveryFee: Number(row.total_delivery_fee || 0)
        }));

        const totalRevenue = details.reduce((sum, row) => sum + row.revenue, 0);
        const totalDeliveryFee = details.reduce((sum, row) => sum + row.deliveryFee, 0);
        const totalQuantity = details.reduce((sum, row) => sum + row.quantity, 0);

        return res.json({
            success: true,
            tab,
            fromDate,
            toDate,
            employeeId,
            departmentId,
            selectedName,
            hasSelection:
                (tab === 'canhan' && employeeId !== null) ||
                (tab === 'phongban' && departmentId !== null),

            employees: employees.map(row => ({
                id: Number(row.id),
                fullName: String(row.full_name),
                departmentId: row.department_id !== null
                    ? Number(row.department_id)
                    : null,
                departmentName: row.department_name
                    ? String(row.department_name)
                    : ''
            })),

            departments: departments.map(row => ({
                id: Number(row.id),
                name: String(row.name)
            })),

            totals: {
                totalRevenue,
                totalDeliveryFee,
                totalQuantity,
                totalOrders: details.length
            },

            details
        });
    } catch (error) {
        console.error('RECON ERROR:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể tải dữ liệu Đối soát vận chuyển'
        });
    }
});

export default router;
