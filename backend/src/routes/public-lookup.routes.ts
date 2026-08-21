import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';

const router = Router();

const VALID_STATUSES = ['ALL', 'UNCOMPLETED', 'COMPLETED', 'CANCELLED'];
const VALID_TYPES = ['ALL', 'SERVICE', 'QAROMI'];

function cleanDate(value: unknown) { return String(value || '').slice(0, 10); }
function positiveId(value: unknown) { const id = Number(value); return Number.isInteger(id) && id > 0 ? id : null; }
function num(value: unknown) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
function validDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value); }
function todayText() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function monthRange() { const d = new Date(); const y = d.getFullYear(); const m = d.getMonth() + 1; const last = new Date(y, m, 0).getDate(); return { fromDate: `${y}-${String(m).padStart(2, '0')}-01`, toDate: `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}` }; }

function maskPublicPhone(value: unknown) {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('*')) return raw;

    const digits = raw.replace(/\D/g, '');

    // SĐT hợp lệ/khả dụng: che số thứ 4, 5, 6.
    // VD: 0393852048 -> 039***2048
    if (digits.length >= 7) {
        return `${digits.slice(0, 3)}***${digits.slice(6)}`;
    }

    // Các giá trị như "Không rõ", "-", chuỗi ngắn... giữ nguyên.
    return raw;
}

function statusSql(status: string) {
    if (status === 'UNCOMPLETED') return ` AND t.status NOT IN ('COMPLETED', 'CANCELLED', 'CANCEL_REQ') `;
    if (status === 'COMPLETED') return ` AND t.status = 'COMPLETED' `;
    if (status === 'CANCELLED') return ` AND t.status IN ('CANCELLED', 'CANCEL_REQ') `;
    return '';
}

function calculateStats(tickets: any[]) {
    const stats = {
        total: { all: 0, service: 0, qaromi: 0 },
        processing: { all: 0, service: 0, qaromi: 0 },
        completed: { all: 0, service: 0, qaromi: 0 },
        cancelled: { all: 0, service: 0, qaromi: 0 },
        revenue: { all: 0, service: 0, qaromi: 0 }
    };

    for (const t of tickets) {
        const type = t.ticketType === 'SERVICE' ? 'service' : 'qaromi';
        stats.total.all++; stats.total[type]++;
        if (t.status === 'COMPLETED') {
            stats.completed.all++; stats.completed[type]++;
            stats.revenue.all += t.revenue; stats.revenue[type] += t.revenue;
        } else if (['CANCELLED', 'CANCEL_REQ'].includes(t.status)) {
            stats.cancelled.all++; stats.cancelled[type]++;
        } else {
            stats.processing.all++; stats.processing[type]++;
        }
    }

    return stats;
}

/* PUBLIC: KHÔNG DÙNG requireAuth */
router.get('/meta', async (_req: Request, res: Response) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        const [departments] = await db.query<RowDataPacket[]>(`
            SELECT id, name FROM departments
            WHERE status = 1 AND is_referrer = 1 ORDER BY id ASC
        `);
        const [employees] = await db.query<RowDataPacket[]>(`
            SELECT e.id, e.full_name, e.department_id, d.name AS department_name
            FROM employees e
            INNER JOIN departments d ON e.department_id = d.id
            WHERE e.status = 'ACTIVE' AND d.status = 1 AND d.is_referrer = 1
            ORDER BY e.full_name
        `);

        res.json({
            success: true,
            departments: departments.map(r => ({ id: Number(r.id), name: String(r.name) })),
            employees: employees.map(r => ({ id: Number(r.id), fullName: String(r.full_name), departmentId: Number(r.department_id), departmentName: String(r.department_name) }))
        });
    } catch (error) {
        console.error('PUBLIC LOOKUP META ERROR:', error);
        res.status(500).json({ success: false, message: 'Không thể tải dữ liệu tra cứu công khai' });
    }
});

router.get('/tickets', async (req: Request, res: Response) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        const scope = String(req.query.scope || 'employee') === 'department' ? 'department' : 'employee';
        const targetId = positiveId(req.query.targetId);
        const now = new Date();
        const fromDate = cleanDate(req.query.fromDate) || `${now.getFullYear()}-01-01`;
        const toDate = cleanDate(req.query.toDate) || todayText();
        const rawStatus = String(req.query.status || 'ALL').toUpperCase();
        const status = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'ALL';

        if (!validDate(fromDate) || !validDate(toDate)) return res.status(400).json({ success: false, message: 'Khoảng ngày không hợp lệ' });
        if (fromDate > toDate) return res.status(400).json({ success: false, message: 'Từ ngày không được lớn hơn Đến ngày' });
        if (!targetId) return res.json({ success: true, scope, targetId: null, fromDate, toDate, status, selectedName: '', stats: calculateStats([]), tickets: [] });

        const targetColumn = scope === 'employee' ? 't.referrer_emp_id' : 't.referrer_dept_id';
        const [rows] = await db.execute<RowDataPacket[]>(`
            SELECT t.id, t.ticket_type, t.customer_name, t.customer_phone, t.quantity, t.status, t.revenue, t.notes,
                   DATE_FORMAT(t.received_date, '%Y-%m-%d') AS received_date,
                   DATE_FORMAT(t.execution_date, '%Y-%m-%d') AS execution_date,
                   s.name AS service_name, p.name AS product_name, p.unit AS product_unit,
                   e.full_name AS referrer_name, d.name AS referrer_department_name,
                   ex.name AS executor_department_name
            FROM tickets t
            LEFT JOIN services s ON t.service_id = s.id
            LEFT JOIN products p ON t.product_id = p.id
            LEFT JOIN employees e ON t.referrer_emp_id = e.id
            LEFT JOIN departments d ON t.referrer_dept_id = d.id
            LEFT JOIN departments ex ON t.executor_dept_id = ex.id
            WHERE t.received_date BETWEEN ? AND ?
              ${statusSql(status)}
              AND ${targetColumn} = ?
            ORDER BY
              CASE
                WHEN t.status NOT IN ('COMPLETED', 'CANCELLED', 'CANCEL_REQ') THEN 1
                WHEN t.status = 'COMPLETED' THEN 2
                ELSE 3
              END ASC,
              t.execution_date DESC, t.received_date DESC, t.id DESC
        `, [fromDate, toDate, targetId]);

        const tickets = rows.map(r => ({
            id: Number(r.id), ticketType: String(r.ticket_type), customerName: String(r.customer_name || ''), customerPhone: maskPublicPhone(r.customer_phone),
            serviceName: String(r.service_name || ''), productName: String(r.product_name || ''), productUnit: String(r.product_unit || ''), quantity: num(r.quantity),
            referrerName: String(r.referrer_name || ''), referrerDepartmentName: String(r.referrer_department_name || ''), executorDepartmentName: String(r.executor_department_name || 'Chưa phân công'),
            status: String(r.status), revenue: num(r.revenue), notes: String(r.notes || ''), receivedDate: String(r.received_date || ''), executionDate: String(r.execution_date || '')
        }));

        let selectedName = '';
        if (scope === 'employee') {
            const [selected] = await db.execute<RowDataPacket[]>(`SELECT full_name FROM employees WHERE id = ? LIMIT 1`, [targetId]);
            selectedName = selected[0] ? String(selected[0].full_name) : '';
        } else {
            const [selected] = await db.execute<RowDataPacket[]>(`SELECT name FROM departments WHERE id = ? LIMIT 1`, [targetId]);
            selectedName = selected[0] ? String(selected[0].name) : '';
        }

        res.json({ success: true, scope, targetId, fromDate, toDate, status, selectedName, stats: calculateStats(tickets), tickets });
    } catch (error) {
        console.error('PUBLIC LOOKUP TICKETS ERROR:', error);
        res.status(500).json({ success: false, message: 'Không thể tra cứu lịch sử đơn hàng' });
    }
});

router.get('/tickets/:id', async (req: Request, res: Response) => {
    try {
        const id = positiveId(req.params.id);
        if (!id) return res.status(400).json({ success: false, message: 'Mã Ticket không hợp lệ' });
        const [rows] = await db.execute<RowDataPacket[]>(`
            SELECT t.id,t.ticket_type,t.customer_name,t.customer_phone,t.quantity,t.notes,t.status,t.revenue,t.cancel_reason,
                   DATE_FORMAT(t.received_date,'%Y-%m-%d') received_date,
                   DATE_FORMAT(t.execution_date,'%Y-%m-%d') execution_date,
                   s.name service_name,p.name product_name,p.unit product_unit,
                   ref.full_name referrer_name,rd.name referrer_department_name,ex.name executor_name,
                   deliv.full_name deliverer_name,td.delivery_status,td.total_fee,td.delivery_note,
                   DATE_FORMAT(td.handed_over_at,'%Y-%m-%d %H:%i:%s') handed_over_at,
                   DATE_FORMAT(td.delivered_at,'%Y-%m-%d %H:%i:%s') delivered_at,
                   DATE_FORMAT(td.settled_at,'%Y-%m-%d %H:%i:%s') settled_at
            FROM tickets t
            LEFT JOIN services s ON s.id=t.service_id LEFT JOIN products p ON p.id=t.product_id
            LEFT JOIN employees ref ON ref.id=t.referrer_emp_id LEFT JOIN departments rd ON rd.id=t.referrer_dept_id
            LEFT JOIN departments ex ON ex.id=t.executor_dept_id LEFT JOIN ticket_deliveries td ON td.ticket_id=t.id
            LEFT JOIN employees deliv ON deliv.id=td.deliverer_emp_id WHERE t.id=? LIMIT 1`, [id]);
        const r=rows[0];if(!r)return res.status(404).json({success:false,message:'Không tìm thấy Ticket'});
        res.setHeader('Cache-Control','no-store');
        return res.json({success:true,ticket:{id:Number(r.id),ticketType:String(r.ticket_type),customerName:String(r.customer_name||''),customerPhone:maskPublicPhone(r.customer_phone),quantity:num(r.quantity),notes:String(r.notes||''),status:String(r.status),revenue:num(r.revenue),cancelReason:String(r.cancel_reason||''),receivedDate:String(r.received_date||''),executionDate:String(r.execution_date||''),serviceName:String(r.service_name||''),productName:String(r.product_name||''),productUnit:String(r.product_unit||''),referrerName:String(r.referrer_name||''),referrerDepartmentName:String(r.referrer_department_name||''),executorName:String(r.executor_name||''),delivererName:String(r.deliverer_name||''),deliveryStatus:r.delivery_status?String(r.delivery_status):null,deliveryTotalFee:num(r.total_fee),deliveryNote:String(r.delivery_note||''),handedOverAt:r.handed_over_at||null,deliveredAt:r.delivered_at||null,settledAt:r.settled_at||null}});
    } catch(error) {
        console.error('PUBLIC LOOKUP TICKET DETAIL ERROR:',error);
        return res.status(500).json({success:false,message:'Không thể tải chi tiết Ticket'});
    }
});

router.get('/transport', async (req: Request, res: Response) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        const defaults = monthRange();
        const fromDate = cleanDate(req.query.fromDate) || defaults.fromDate;
        const toDate = cleanDate(req.query.toDate) || defaults.toDate;
        const departmentId = positiveId(req.query.departmentId);
        if (!validDate(fromDate) || !validDate(toDate)) return res.status(400).json({ success: false, message: 'Khoảng ngày không hợp lệ' });
        if (fromDate > toDate) return res.status(400).json({ success: false, message: 'Từ ngày không được lớn hơn Đến ngày' });

        const [deptRows] = await db.execute<RowDataPacket[]>(`
            SELECT d.id AS department_id, d.name AS department_name,
                   COUNT(DISTINCT e.id) AS employee_count,
                   COALESCE(SUM(t.quantity),0) AS product_count,
                   COALESCE(SUM(td.total_fee),0) AS total_fee
            FROM departments d
            INNER JOIN employees e ON d.id = e.department_id AND e.status = 'ACTIVE'
            INNER JOIN ticket_deliveries td ON e.id = td.deliverer_emp_id
            INNER JOIN tickets t ON td.ticket_id = t.id AND t.status = 'COMPLETED'
              AND DATE(t.execution_date) BETWEEN ? AND ?
            WHERE d.status = 1 AND d.is_referrer = 1
            GROUP BY d.id, d.name HAVING product_count > 0 ORDER BY d.id ASC
        `, [fromDate, toDate]);

        const params: Array<string | number> = [fromDate, toDate];
        let deptWhere = '';
        if (departmentId) { deptWhere = ' AND e.department_id = ? '; params.push(departmentId); }

        const [empRows] = await db.execute<RowDataPacket[]>(`
            SELECT e.id AS employee_id, e.full_name, e.department_id, d.name AS department_name,
                   COALESCE(SUM(t.quantity),0) AS product_count,
                   COALESCE(SUM(td.total_fee),0) AS total_fee
            FROM employees e
            LEFT JOIN departments d ON e.department_id = d.id
            INNER JOIN ticket_deliveries td ON e.id = td.deliverer_emp_id
            INNER JOIN tickets t ON td.ticket_id = t.id AND t.status = 'COMPLETED'
              AND DATE(t.execution_date) BETWEEN ? AND ?
            WHERE e.status = 'ACTIVE' ${deptWhere}
            GROUP BY e.id, e.full_name, e.department_id, d.name
            HAVING product_count > 0 ORDER BY e.id ASC
        `, params);

        const employees = empRows.map(r => ({ employeeId: Number(r.employee_id), fullName: String(r.full_name), departmentId: r.department_id !== null ? Number(r.department_id) : null, departmentName: String(r.department_name || ''), productCount: num(r.product_count), totalFee: num(r.total_fee) }));
        const departments = deptRows.map(r => ({ departmentId: Number(r.department_id), departmentName: String(r.department_name), employeeCount: num(r.employee_count), productCount: num(r.product_count), totalFee: num(r.total_fee) }));

        res.json({
            success: true, fromDate, toDate, departmentId, employees, departments,
            totals: {
                employeeCount: employees.length,
                employeeProductCount: employees.reduce((s, r) => s + r.productCount, 0),
                employeeTotalFee: employees.reduce((s, r) => s + r.totalFee, 0),
                departmentEmployeeCount: departments.reduce((s, r) => s + r.employeeCount, 0),
                departmentProductCount: departments.reduce((s, r) => s + r.productCount, 0),
                departmentTotalFee: departments.reduce((s, r) => s + r.totalFee, 0)
            }
        });
    } catch (error) {
        console.error('PUBLIC LOOKUP TRANSPORT ERROR:', error);
        res.status(500).json({ success: false, message: 'Không thể tải dữ liệu vận chuyển' });
    }
});

router.get('/cumulative', async (req: Request, res: Response) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        const currentYear = new Date().getFullYear();
        const year = Math.min(2100, Math.max(2000, Number(req.query.year) || currentYear));
        const rawType = String(req.query.type || 'ALL').toUpperCase();
        const type = VALID_TYPES.includes(rawType) ? rawType : 'ALL';
        let departmentId = positiveId(req.query.departmentId);

        if (!departmentId) {
            const [first] = await db.query<RowDataPacket[]>(`SELECT id FROM departments WHERE status = 1 AND is_referrer = 1 ORDER BY id ASC LIMIT 1`);
            departmentId = first[0] ? Number(first[0].id) : null;
        }

        const typeSql = type === 'SERVICE' ? ` AND t.ticket_type = 'SERVICE' ` : type === 'QAROMI' ? ` AND t.ticket_type = 'QAROMI' ` : '';

        const [deptRows] = await db.execute<RowDataPacket[]>(`
            SELECT d.id, d.name,
                   (SELECT COUNT(id) FROM employees WHERE department_id = d.id AND status = 'ACTIVE') AS employee_count,
                   COALESCE(SUM(CASE WHEN t.id IS NULL THEN 0 WHEN t.ticket_type = 'QAROMI' THEN t.quantity ELSE 1 END),0) AS total_items,
                   COALESCE(SUM(t.revenue),0) AS total_revenue
            FROM departments d
            LEFT JOIN tickets t ON t.referrer_dept_id = d.id AND t.status = 'COMPLETED'
              AND YEAR(t.execution_date) = ? ${typeSql}
            WHERE d.status = 1 AND d.is_referrer = 1
            GROUP BY d.id, d.name ORDER BY d.id ASC
        `, [year]);

        let employeeRows: RowDataPacket[] = [];
        if (departmentId) {
            const [rows] = await db.execute<RowDataPacket[]>(`
                SELECT e.id, e.full_name,
                       COALESCE(SUM(CASE WHEN t.id IS NULL THEN 0 WHEN t.ticket_type = 'QAROMI' THEN t.quantity ELSE 1 END),0) AS total_items,
                       COALESCE(SUM(t.revenue),0) AS total_revenue
                FROM employees e
                LEFT JOIN tickets t ON t.referrer_emp_id = e.id AND t.status = 'COMPLETED'
                  AND YEAR(t.execution_date) = ? ${typeSql}
                WHERE e.department_id = ? AND e.status = 'ACTIVE'
                GROUP BY e.id, e.full_name ORDER BY e.id ASC
            `, [year, departmentId]);
            employeeRows = rows;
        }

        const departments = deptRows.map(r => {
            const employeeCount = num(r.employee_count); const totalRevenue = num(r.total_revenue);
            return { departmentId: Number(r.id), departmentName: String(r.name), employeeCount, totalItems: num(r.total_items), totalRevenue, averageRevenue: employeeCount > 0 ? totalRevenue / employeeCount : 0 };
        });
        const selectedDepartment = departments.find(r => r.departmentId === departmentId);
        const currentDepartmentAverage = selectedDepartment?.averageRevenue || 0;
        const employees = employeeRows.map(r => {
            const totalRevenue = num(r.total_revenue);
            return { employeeId: Number(r.id), fullName: String(r.full_name), totalItems: num(r.total_items), totalRevenue, evaluation: totalRevenue >= currentDepartmentAverage ? 'Trên TB' : 'Dưới TB' };
        });

        res.json({
            success: true, year, type, departmentId, currentDepartmentAverage,
            totals: {
                employeeCount: departments.reduce((s, r) => s + r.employeeCount, 0),
                totalItems: departments.reduce((s, r) => s + r.totalItems, 0),
                totalRevenue: departments.reduce((s, r) => s + r.totalRevenue, 0)
            },
            departments, employees
        });
    } catch (error) {
        console.error('PUBLIC LOOKUP CUMULATIVE ERROR:', error);
        res.status(500).json({ success: false, message: 'Không thể tải dữ liệu lũy kế' });
    }
});

export default router;
