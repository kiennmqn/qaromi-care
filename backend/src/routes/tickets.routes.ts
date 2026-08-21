import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyTicketStakeholders } from '../services/ticket-activity.service.js';
import { canCompleteWithAttachments } from '../domain/ticket-policy.js';

const router = Router();

const OPEN_STATUSES = [
    'CHUA_LIEN_LAC',
    'CHUA_HEN_DUOC',
    'HEN_LICH_KHAC',
    'DA_HEN_LICH'
];

/* ============================================================
   HELPERS
============================================================ */

function isManager(req: Request) {
    return req.authUser?.role === 1 || req.authUser?.role === 2;
}

function canOperateTickets(req: Request) {
    return [1, 2, 3].includes(req.authUser?.role || 0);
}

function canCreateTickets(req: Request) {
    return [1, 2, 3, 4].includes(req.authUser?.role || 0);
}

function isEmployeeUser(req: Request) {
    return req.authUser?.role === 4;
}

function cleanText(value: unknown) {
    return String(value ?? '').trim();
}

function cleanNumber(value: unknown) {
    const number = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
    return Number.isFinite(number) ? number : 0;
}

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

async function writeLog(
    connection: PoolConnection,
    req: Request,
    details: string
) {
    const user = req.authUser!;

    await connection.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details)
         VALUES (?, ?, 'TICKET', ?)`,
        [user.id, user.fullName, details]
    );
}

async function writeTicketEvent(
    connection: PoolConnection,
    req: Request,
    ticketId: number,
    eventType: string,
    oldValue: unknown,
    newValue: unknown,
    details = ''
) {
    const user = req.authUser!;
    await connection.execute(
        `INSERT INTO ticket_events
         (ticket_id, actor_user_id, actor_name, event_type, old_value, new_value, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [ticketId, user.id, user.fullName, eventType,
            oldValue === null ? null : JSON.stringify(oldValue),
            newValue === null ? null : JSON.stringify(newValue), details || null]
    );
}

async function getTicket(
    connection: PoolConnection,
    id: number
) {
    const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT t.*, td.deliverer_emp_id
         FROM tickets t
         LEFT JOIN ticket_deliveries td ON td.ticket_id = t.id
         WHERE t.id = ? LIMIT 1`,
        [id]
    );

    return rows[0] || null;
}

async function checkTicketAccess(
    connection: PoolConnection,
    req: Request,
    id: number
) {
    const ticket = await getTicket(connection, id);

    if (!ticket) {
        throw new Error('TICKET_NOT_FOUND');
    }

    if (isManager(req)) {
        return ticket;
    }

    if (req.authUser?.role === 3) {
        const departmentId = req.authUser.departmentId || 0;

        if (Number(ticket.executor_dept_id) !== departmentId) {
            throw new Error('TICKET_FORBIDDEN');
        }

        return ticket;
    }

    if (isEmployeeUser(req)) {
        const employeeId = req.authUser?.employeeId || 0;

        const isReferrer = Number(ticket.referrer_emp_id) === employeeId;
        const isDeliverer = Number(ticket.deliverer_emp_id) === employeeId;

        if (!employeeId || (!isReferrer && !isDeliverer)) {
            throw new Error('TICKET_FORBIDDEN');
        }

        return ticket;
    }

    throw new Error('TICKET_FORBIDDEN');
}

function handleError(res: Response, error: unknown) {
    console.error('TICKET ERROR:', error);

    if (error instanceof Error) {
        if (error.message === 'TICKET_NOT_FOUND') {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy Ticket'
            });
        }

        if (error.message === 'TICKET_FORBIDDEN') {
            return res.status(403).json({
                success: false,
                message: 'Bạn không có quyền thao tác Ticket này'
            });
        }

        if (error.message.startsWith('VALIDATION:')) {
            return res.status(400).json({
                success: false,
                message: error.message.substring(11)
            });
        }
    }

    return res.status(500).json({
        success: false,
        message: 'Có lỗi xảy ra khi xử lý Ticket'
    });
}


/* ============================================================
   META
============================================================ */

router.get('/meta', requireAuth, async (req: Request, res: Response) => {
    try {
        const [services] = await db.query<RowDataPacket[]>(`
            SELECT id, name, unit, default_price
            FROM services
            WHERE status = 1
            ORDER BY name
        `);

        const [products] = await db.query<RowDataPacket[]>(`
            SELECT id, name, unit, default_price
            FROM products
            WHERE status = 1
            ORDER BY name
        `);

        const [executors] = await db.query<RowDataPacket[]>(`
            SELECT id, name
            FROM departments
            WHERE is_executor = 1 AND status = 1
            ORDER BY id
        `);

        const employeeUserId =
            isEmployeeUser(req) ? (req.authUser?.employeeId || 0) : 0;

        const [employees] = employeeUserId
            ? await db.execute<RowDataPacket[]>(`
                SELECT
                    e.id,
                    e.full_name,
                    e.department_id,
                    d.name AS department_name
                FROM employees e
                LEFT JOIN departments d ON e.department_id = d.id
                WHERE e.status = 'ACTIVE'
                  AND e.id = ?
                ORDER BY e.full_name
            `, [employeeUserId])
            : await db.query<RowDataPacket[]>(`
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

        const [settings] = await db.query<RowDataPacket[]>(`
            SELECT setting_key, setting_value
            FROM system_settings
            WHERE setting_key IN (
                'qaromi_delivery_fee',
                'default_deliverer_id'
            )
        `);

        const settingMap: Record<string, string> = {};

        for (const row of settings) {
            settingMap[String(row.setting_key)] = String(row.setting_value);
        }

        const defaultDelivererId =
            Number(settingMap.default_deliverer_id || 275);

        const [defaultDelivererRows] =
            await db.execute<RowDataPacket[]>(`
                SELECT full_name
                FROM employees
                WHERE id = ?
                  AND status = 'ACTIVE'
                LIMIT 1
            `, [defaultDelivererId]);

        const defaultDelivererName =
            defaultDelivererRows[0]?.full_name || 'Nhân viên mặc định';

        const [deliveryEmployees] = await db.query<RowDataPacket[]>(`
            SELECT e.id, e.full_name, e.department_id, d.name AS department_name
            FROM employees e
            LEFT JOIN departments d ON d.id = e.department_id
            WHERE e.status = 'ACTIVE'
            ORDER BY e.full_name
        `);

        return res.json({
            success: true,
            isManager: isManager(req),
            canCreate: canCreateTickets(req),
            canOperate: canOperateTickets(req),
            currentEmployee: isEmployeeUser(req) && employees[0]
                ? {
                    id: Number(employees[0].id),
                    fullName: String(employees[0].full_name),
                    departmentId:
                        employees[0].department_id !== null
                            ? Number(employees[0].department_id)
                            : null,
                    departmentName: employees[0].department_name
                }
                : null,

            services: services.map(row => ({
                id: Number(row.id),
                name: row.name,
                unit: row.unit,
                defaultPrice: Number(row.default_price || 0)
            })),

            products: products.map(row => ({
                id: Number(row.id),
                name: row.name,
                unit: row.unit,
                defaultPrice: Number(row.default_price || 0)
            })),

            executors: executors.map(row => ({
                id: Number(row.id),
                name: row.name
            })),

            employees: employees.map(row => ({
                id: Number(row.id),
                fullName: row.full_name,
                departmentId:
                    row.department_id !== null
                        ? Number(row.department_id)
                        : null,
                departmentName: row.department_name
            })),

            deliveryEmployees: deliveryEmployees.map(row => ({
                id: Number(row.id),
                fullName: String(row.full_name),
                departmentId: row.department_id !== null ? Number(row.department_id) : null,
                departmentName: row.department_name ? String(row.department_name) : null
            })),

            deliveryFee:
                Number(settingMap.qaromi_delivery_fee || 5000),

            defaultDelivererId,

            defaultDelivererName
        });
    } catch (error) {
        return handleError(res, error);
    }
});


/* ============================================================
   DANH SÁCH TICKET
============================================================ */

router.get('/', requireAuth, async (req: Request, res: Response) => {
    try {
        const fromDate = cleanText(req.query.fromDate);
        const toDate = cleanText(req.query.toDate);
        const status = cleanText(req.query.status || 'UNCOMPLETED');
        const executorId = positiveId(req.query.executorId);
        const search = cleanText(req.query.search).slice(0, 100);
        const paged = req.query.page !== undefined || req.query.pageSize !== undefined || search.length > 0;
        const page = Math.max(1, Number(req.query.page) || 1);
        const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 30));
        const offset = (page - 1) * pageSize;

        if (!fromDate || !toDate) {
            throw new Error('VALIDATION:Thiếu khoảng thời gian lọc dữ liệu');
        }

        const where: string[] = [
            't.received_date BETWEEN ? AND ?'
        ];

        const params: Array<string | number> = [
            fromDate,
            toDate
        ];

        if (isEmployeeUser(req)) {
            const employeeId = req.authUser?.employeeId || 0;

            if (!employeeId) {
                throw new Error('TICKET_FORBIDDEN');
            }

            where.push('t.referrer_emp_id = ?');
            params.push(employeeId);
        } else if (req.authUser?.role === 3) {
            where.push('t.executor_dept_id = ?');
            params.push(req.authUser?.departmentId || 0);
        } else if (isManager(req) && executorId) {
            where.push('t.executor_dept_id = ?');
            params.push(executorId);
        }

        if (status === 'UNCOMPLETED') {
            where.push(`
                t.status NOT IN ('COMPLETED', 'CANCELLED')
            `);
        } else if (status === 'COMPLETED') {
            where.push(`t.status = 'COMPLETED'`);
        } else if (status === 'CANCEL_REQ') {
            where.push(`t.status = 'CANCEL_REQ'`);
        }

        if (search) {
            const numericId = positiveId(search);
            where.push(numericId
                ? '(t.id = ? OR t.customer_name LIKE ? OR t.customer_phone LIKE ?)'
                : '(t.customer_name LIKE ? OR t.customer_phone LIKE ?)');
            if (numericId) params.push(numericId);
            params.push(`%${search}%`, `%${search}%`);
        }

        const [summaryRows] = await db.execute<RowDataPacket[]>(`
            SELECT COUNT(*) AS total,
                   SUM(CASE WHEN t.ticket_type='SERVICE' THEN 1 ELSE 0 END) AS service_count,
                   SUM(CASE WHEN t.ticket_type='QAROMI' THEN 1 ELSE 0 END) AS qaromi_count
            FROM tickets t WHERE ${where.join(' AND ')}
        `, params);
        const resultTotal = Number(summaryRows[0]?.total || 0);
        const fetchLimit = paged ? Math.min(5000, offset + pageSize) : 5000;

        const [rows] = await db.execute<RowDataPacket[]>(`
            SELECT
                t.id,
                t.ticket_type,
                t.customer_name,
                t.customer_phone,
                t.customer_address,

                t.service_id,
                t.product_id,
                t.quantity,

                t.referrer_emp_id,
                t.referrer_dept_id,
                t.executor_dept_id,

                t.notes,
                t.status,
                t.revenue,
                t.cancel_reason,

                DATE_FORMAT(t.received_date, '%Y-%m-%d') AS received_date,
                DATE_FORMAT(t.execution_date, '%Y-%m-%d') AS execution_date,

                s.name AS service_name,
                s.default_price AS service_price,

                p.name AS product_name,
                p.unit AS product_unit,
                p.default_price AS product_price,

                e.full_name AS referrer_name,
                d.name AS referrer_department_name,

                ex.name AS executor_name,

                td.deliverer_emp_id,
                deliv.full_name AS deliverer_name,
                td.delivery_status,
                td.fee_per_item,
                td.total_fee,
                DATE_FORMAT(td.handed_over_at, '%Y-%m-%d %H:%i:%s') AS handed_over_at,
                DATE_FORMAT(td.delivered_at, '%Y-%m-%d %H:%i:%s') AS delivered_at,
                DATE_FORMAT(td.settled_at, '%Y-%m-%d %H:%i:%s') AS settled_at,
                td.delivery_note

            FROM tickets t

            LEFT JOIN services s
                ON t.service_id = s.id

            LEFT JOIN products p
                ON t.product_id = p.id

            LEFT JOIN employees e
                ON t.referrer_emp_id = e.id

            LEFT JOIN departments d
                ON t.referrer_dept_id = d.id

            LEFT JOIN departments ex
                ON t.executor_dept_id = ex.id

            LEFT JOIN ticket_deliveries td
                ON t.id = td.ticket_id

            LEFT JOIN employees deliv
                ON td.deliverer_emp_id = deliv.id

            WHERE ${where.join(' AND ')}

            ORDER BY
                t.execution_date DESC,
                t.id DESC

            LIMIT ${fetchLimit}
        `, params);

        const pageRows = paged ? rows.slice(offset, offset + pageSize) : rows;
        const tickets = pageRows.map(row => ({
            id: Number(row.id),
            ticketType: row.ticket_type,

            customerName: row.customer_name,
            customerPhone: row.customer_phone || '',
            customerAddress: row.customer_address || '',

            serviceId:
                row.service_id !== null
                    ? Number(row.service_id)
                    : null,

            serviceName: row.service_name,
            servicePrice: Number(row.service_price || 0),

            productId:
                row.product_id !== null
                    ? Number(row.product_id)
                    : null,

            productName: row.product_name,
            productUnit: row.product_unit,
            productPrice: Number(row.product_price || 0),
            quantity: Number(row.quantity || 0),

            referrerEmployeeId:
                row.referrer_emp_id !== null
                    ? Number(row.referrer_emp_id)
                    : null,

            referrerName: row.referrer_name,
            referrerDepartmentName:
                row.referrer_department_name,

            executorDepartmentId:
                row.executor_dept_id !== null
                    ? Number(row.executor_dept_id)
                    : null,

            executorName: row.executor_name,

            delivererEmployeeId:
                row.deliverer_emp_id !== null
                    ? Number(row.deliverer_emp_id)
                    : null,

            delivererName: row.deliverer_name,
            deliveryStatus: row.delivery_status || null,
            deliveryFeePerItem: Number(row.fee_per_item || 0),
            deliveryTotalFee: Number(row.total_fee || 0),
            handedOverAt: row.handed_over_at || null,
            deliveredAt: row.delivered_at || null,
            settledAt: row.settled_at || null,
            deliveryNote: row.delivery_note || '',

            notes: row.notes || '',
            status: row.status,

            revenue: Number(row.revenue || 0),
            cancelReason: row.cancel_reason || '',

            receivedDate: row.received_date,
            executionDate: row.execution_date
        }));

        return res.json({
            success: true,
            isManager: isManager(req),
            canCreate: canCreateTickets(req),
            canOperate: canOperateTickets(req),

            total: resultTotal,
            page: paged ? page : 1,
            pageSize: paged ? pageSize : tickets.length,
            totalPages: paged ? Math.max(1, Math.ceil(resultTotal / pageSize)) : 1,

            serviceCount: Number(summaryRows[0]?.service_count || 0),

            qaromiCount: Number(summaryRows[0]?.qaromi_count || 0),

            tickets
        });
    } catch (error) {
        return handleError(res, error);
    }
});

/* ============================================================
   CHI TIẾT TICKET - Employee User chỉ đọc Ticket của chính mình
============================================================ */
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID Ticket không hợp lệ' });
    const connection = await db.getConnection();
    try {
        await checkTicketAccess(connection, req, id);
        const [rows] = await connection.execute<RowDataPacket[]>(`
            SELECT t.id,t.ticket_type,t.customer_name,t.customer_phone,t.customer_address,
                   t.quantity,t.notes,t.status,t.revenue,t.cancel_reason,
                   DATE_FORMAT(t.received_date,'%Y-%m-%d') received_date,
                   DATE_FORMAT(t.execution_date,'%Y-%m-%d') execution_date,
                   s.name service_name,s.default_price service_price,
                   p.name product_name,p.unit product_unit,p.default_price product_price,
                   ref.full_name referrer_name,rd.name referrer_department_name,
                   ex.name executor_name,td.deliverer_emp_id,deliv.full_name deliverer_name,
                   td.delivery_status,td.fee_per_item,td.total_fee,td.delivery_note,
                   DATE_FORMAT(td.handed_over_at,'%Y-%m-%d %H:%i:%s') handed_over_at,
                   DATE_FORMAT(td.delivered_at,'%Y-%m-%d %H:%i:%s') delivered_at,
                   DATE_FORMAT(td.settled_at,'%Y-%m-%d %H:%i:%s') settled_at
            FROM tickets t
            LEFT JOIN services s ON s.id=t.service_id
            LEFT JOIN products p ON p.id=t.product_id
            LEFT JOIN employees ref ON ref.id=t.referrer_emp_id
            LEFT JOIN departments rd ON rd.id=t.referrer_dept_id
            LEFT JOIN departments ex ON ex.id=t.executor_dept_id
            LEFT JOIN ticket_deliveries td ON td.ticket_id=t.id
            LEFT JOIN employees deliv ON deliv.id=td.deliverer_emp_id
            WHERE t.id=? LIMIT 1`, [id]);
        const row = rows[0];
        return res.json({ success: true, ticket: {
            id:Number(row.id), ticketType:row.ticket_type, customerName:row.customer_name,
            customerPhone:row.customer_phone||'', customerAddress:row.customer_address||'',
            serviceName:row.service_name||null, servicePrice:Number(row.service_price||0),
            productName:row.product_name||null, productPrice:Number(row.product_price||0),
            productUnit:row.product_unit||null, quantity:Number(row.quantity||0),
            referrerName:row.referrer_name||null, referrerDepartmentName:row.referrer_department_name||null,
            executorName:row.executor_name||null, notes:row.notes||'', status:row.status,
            revenue:Number(row.revenue||0), cancelReason:row.cancel_reason||'',
            receivedDate:row.received_date, executionDate:row.execution_date||null,
            delivererEmployeeId:row.deliverer_emp_id?Number(row.deliverer_emp_id):null,
            delivererName:row.deliverer_name||null, deliveryStatus:row.delivery_status||null,
            deliveryFeePerItem:Number(row.fee_per_item||0), deliveryTotalFee:Number(row.total_fee||0),
            deliveryNote:row.delivery_note||'', handedOverAt:row.handed_over_at||null,
            deliveredAt:row.delivered_at||null, settledAt:row.settled_at||null
        }});
    } catch (error) { return handleError(res,error); }
    finally { connection.release(); }
});


/* ============================================================
   TẠO TICKET
   Role 1-3 có thể tạo thay người giới thiệu.
   Role 4 chỉ được tạo Ticket cho CHÍNH nhân sự liên kết với tài khoản.
============================================================ */

router.post('/', requireAuth, async (req: Request, res: Response) => {
    if (!canCreateTickets(req)) {
        return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền khởi tạo Ticket'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticketType = cleanText(req.body.ticketType).toUpperCase();

        const customerName = cleanText(req.body.customerName);
        const customerPhone = cleanText(req.body.customerPhone);
        const customerAddress = cleanText(req.body.customerAddress);
        const notes = cleanText(req.body.notes);

        const referrerEmployeeId =
            isEmployeeUser(req)
                ? positiveId(req.authUser?.employeeId)
                : positiveId(req.body.referrerEmployeeId);

        const executorDepartmentId =
            positiveId(req.body.executorDepartmentId);

        if (!['SERVICE', 'QAROMI'].includes(ticketType)) {
            throw new Error('VALIDATION:Loại Ticket không hợp lệ');
        }

        if (!customerName) {
            throw new Error('VALIDATION:Vui lòng nhập tên Khách hàng');
        }

        if (!referrerEmployeeId) {
            throw new Error('VALIDATION:Vui lòng chọn Người giới thiệu');
        }

        if (!executorDepartmentId) {
            throw new Error('VALIDATION:Vui lòng chọn Đơn vị thực hiện');
        }

        const [employeeRows] =
            await connection.execute<RowDataPacket[]>(
                `SELECT department_id, full_name
                 FROM employees
                 WHERE id = ? AND status = 'ACTIVE'
                 LIMIT 1`,
                [referrerEmployeeId]
            );

        const referrer = employeeRows[0];

        if (!referrer) {
            throw new Error('VALIDATION:Người giới thiệu không hợp lệ');
        }

        const [executorRows] =
            await connection.execute<RowDataPacket[]>(
                `SELECT name
                 FROM departments
                 WHERE id = ? AND status = 1
                 LIMIT 1`,
                [executorDepartmentId]
            );

        const executor = executorRows[0];

        if (!executor) {
            throw new Error('VALIDATION:Đơn vị thực hiện không hợp lệ');
        }

        const executorName = String(executor.name || '');
        const isOffice =
            executorName.toLocaleLowerCase('vi').includes('văn phòng');

        if (
            !customerPhone &&
            !(ticketType === 'QAROMI' && isOffice)
        ) {
            throw new Error('VALIDATION:Vui lòng nhập Số điện thoại Khách hàng');
        }

        const referrerDepartmentId =
            referrer.department_id !== null
                ? Number(referrer.department_id)
                : null;

        const logItems: string[] = [];
        const createdIds: number[] = [];

        /* ----------------------------------------------------
           DỊCH VỤ
        ---------------------------------------------------- */

        if (ticketType === 'SERVICE') {
            const serviceIds: number[] =
                Array.isArray(req.body.serviceIds)
                    ? req.body.serviceIds
                        .map(positiveId)
                        .filter((id: number | null): id is number => id !== null)
                        .slice(0, 3)
                    : [];

            if (serviceIds.length === 0) {
                throw new Error('VALIDATION:Vui lòng chọn ít nhất 1 Dịch vụ');
            }

            for (const serviceId of serviceIds) {
                const [serviceRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT name
                         FROM services
                         WHERE id = ? AND status = 1
                         LIMIT 1`,
                        [serviceId]
                    );

                if (!serviceRows[0]) {
                    throw new Error('VALIDATION:Có Dịch vụ không hợp lệ');
                }

                const [result]: any =
                    await connection.execute(
                        `INSERT INTO tickets (
                            ticket_type,
                            customer_name,
                            customer_phone,
                            customer_address,
                            service_id,
                            quantity,
                            referrer_emp_id,
                            referrer_dept_id,
                            executor_dept_id,
                            created_by_user_id,
                            notes,
                            status,
                            received_date
                        )
                        VALUES (
                            'SERVICE',
                            ?, ?, ?, ?,
                            1,
                            ?, ?, ?, ?, ?,
                            'CHUA_LIEN_LAC',
                            CURDATE()
                        )`,
                        [
                            customerName,
                            customerPhone,
                            customerAddress,
                            serviceId,
                            referrerEmployeeId,
                            referrerDepartmentId,
                            executorDepartmentId,
                            req.authUser?.id || null,
                            notes
                        ]
                    );

                createdIds.push(Number(result.insertId));
                logItems.push(String(serviceRows[0].name));
            }
        }

        /* ----------------------------------------------------
           QAROMI
        ---------------------------------------------------- */

        if (ticketType === 'QAROMI') {
            const rawItems =
                Array.isArray(req.body.products)
                    ? req.body.products
                    : [];

            const products = rawItems
                .map((item: any) => ({
                    productId: positiveId(item.productId),
                    quantity: Math.floor(cleanNumber(item.quantity))
                }))
                .filter(
                    (item: { productId: number | null; quantity: number }) =>
                        item.productId !== null &&
                        item.quantity > 0
                )
                .slice(0, 3);

            if (products.length === 0) {
                throw new Error('VALIDATION:Vui lòng chọn ít nhất 1 Sản phẩm Qaromi');
            }

            let delivererEmployeeId: number | null = null;

            if (isOffice) {
                const deliveryType =
                    cleanText(req.body.deliveryType);

                const [settingRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT setting_key, setting_value
                         FROM system_settings
                         WHERE setting_key IN (
                            'qaromi_delivery_fee',
                            'default_deliverer_id'
                         )`
                    );

                const settingMap: Record<string, string> = {};

                settingRows.forEach(row => {
                    settingMap[String(row.setting_key)] =
                        String(row.setting_value);
                });

                if (deliveryType === 'referrer') {
                    delivererEmployeeId = referrerEmployeeId;
                }

                if (deliveryType === 'default') {
                    delivererEmployeeId =
                        positiveId(settingMap.default_deliverer_id) || 275;
                }

                if (deliveryType === 'other') {
                    delivererEmployeeId =
                        positiveId(req.body.otherDelivererEmployeeId);

                    if (!delivererEmployeeId) {
                        throw new Error('VALIDATION:Vui lòng chọn Người giao hàng');
                    }

                    const [activeDeliverers] = await connection.execute<RowDataPacket[]>(
                        `SELECT id FROM employees WHERE id = ? AND status = 'ACTIVE' LIMIT 1`,
                        [delivererEmployeeId]
                    );
                    if (!activeDeliverers[0]) {
                        throw new Error('VALIDATION:Người giao đã chọn không còn hoạt động');
                    }
                }

                if (!deliveryType) {
                    delivererEmployeeId = referrerEmployeeId;
                }
            }

            const [feeRows] =
                await connection.execute<RowDataPacket[]>(
                    `SELECT setting_value
                     FROM system_settings
                     WHERE setting_key = 'qaromi_delivery_fee'
                     LIMIT 1`
                );

            const deliveryFee =
                Number(feeRows[0]?.setting_value || 5000);

            for (const item of products) {
                const [productRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT name, unit
                         FROM products
                         WHERE id = ? AND status = 1
                         LIMIT 1`,
                        [item.productId]
                    );

                const product = productRows[0];

                if (!product) {
                    throw new Error('VALIDATION:Có Sản phẩm Qaromi không hợp lệ');
                }

                const [result]: any =
                    await connection.execute(
                        `INSERT INTO tickets (
                            ticket_type,
                            customer_name,
                            customer_phone,
                            customer_address,
                            product_id,
                            quantity,
                            referrer_emp_id,
                            referrer_dept_id,
                            executor_dept_id,
                            created_by_user_id,
                            notes,
                            status,
                            received_date
                        )
                        VALUES (
                            'QAROMI',
                            ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?,
                            'CHUA_LIEN_LAC',
                            CURDATE()
                        )`,
                        [
                            customerName,
                            customerPhone,
                            customerAddress,
                            item.productId,
                            item.quantity,
                            referrerEmployeeId,
                            referrerDepartmentId,
                            executorDepartmentId,
                            req.authUser?.id || null,
                            notes
                        ]
                    );

                const ticketId = Number(result.insertId);
                createdIds.push(ticketId);

                if (isOffice) {
                    await connection.execute(
                        `INSERT INTO ticket_deliveries (
                            ticket_id,
                            delivery_method,
                            deliverer_emp_id,
                            fee_per_item,
                            total_fee
                        )
                        VALUES (?, 'PERSON_DELIVERY', ?, ?, ?)`,
                        [
                            ticketId,
                            delivererEmployeeId,
                            deliveryFee,
                            item.quantity * deliveryFee
                        ]
                    );
                }

                logItems.push(
                    `${String(item.quantity).padStart(2, '0')} ` +
                    `${product.unit || ''} ${product.name}`
                );
            }
        }

        await writeLog(
            connection,
            req,
            `Tạo mới Ticket (${ticketType}) cho khách hàng: ` +
            `${customerName} (SĐT: ${customerPhone}). ` +
            `Nội dung giao: ${logItems.join(', ')}`
        );

        for (const ticketId of createdIds) {
            await writeTicketEvent(connection, req, ticketId, 'TICKET_CREATED', null,
                { ticketType, status: 'CHUA_LIEN_LAC' }, `Khởi tạo cho khách hàng ${customerName}`);
        }

        await connection.commit();

        for (const ticketId of createdIds) {
            void notifyTicketStakeholders(ticketId, req.authUser!.id, 'TICKET_CREATED',
                `Ticket #${ticketId} vừa được tạo`, `${customerName} - ${ticketType}`).catch(() => undefined);
        }

        return res.status(201).json({
            success: true,
            message: 'Đã khởi tạo các Yêu cầu thành công!',
            ticketIds: createdIds
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   SỬA TICKET
============================================================ */

router.put('/:id', requireAuth, async (req: Request, res: Response) => {
    if (!canOperateTickets(req)) {
        return res.status(403).json({
            success: false,
            message: 'Employee User chỉ được theo dõi Ticket sau khi đã gửi'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const old = await checkTicketAccess(
            connection,
            req,
            id
        );

        const manager = isManager(req);

        if (
            !manager &&
            ['COMPLETED', 'CANCELLED', 'CANCEL_REQ']
                .includes(String(old.status))
        ) {
            return res.status(403).json({
                success: false,
                message: 'Ticket này đã bị khóa chỉnh sửa'
            });
        }

        const customerName =
            cleanText(req.body.customerName);

        const customerPhone =
            cleanText(req.body.customerPhone);

        const customerAddress =
            cleanText(req.body.customerAddress);

        const notes =
            cleanText(req.body.notes);

        if (!customerName) {
            throw new Error('VALIDATION:Vui lòng nhập tên Khách hàng');
        }

        const changes: string[] = [];

        if (String(old.customer_name || '') !== customerName) {
            changes.push(
                `Tên KH: ${old.customer_name || ''} -> ${customerName}`
            );
        }

        if (String(old.customer_phone || '') !== customerPhone) {
            changes.push(
                `SĐT: ${old.customer_phone || ''} -> ${customerPhone}`
            );
        }

        if (String(old.customer_address || '') !== customerAddress) {
            changes.push(
                `Địa chỉ: ${old.customer_address || ''} -> ${customerAddress}`
            );
        }

        if (String(old.notes || '') !== notes) {
            changes.push(
                `Ghi chú: ${old.notes || ''} -> ${notes}`
            );
        }

        await connection.execute(
            `UPDATE tickets
             SET
                customer_name = ?,
                customer_phone = ?,
                customer_address = ?,
                notes = ?
             WHERE id = ?`,
            [
                customerName,
                customerPhone,
                customerAddress,
                notes,
                id
            ]
        );

        /* ----------------------------------------------------
           SERVICE
        ---------------------------------------------------- */

        if (old.ticket_type === 'SERVICE') {
            const serviceId =
                positiveId(req.body.serviceId);

            if (serviceId && Number(old.service_id) !== serviceId) {
                const [oldRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT name FROM services WHERE id = ?`,
                        [old.service_id]
                    );

                const [newRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT name
                         FROM services
                         WHERE id = ? AND status = 1`,
                        [serviceId]
                    );

                if (!newRows[0]) {
                    throw new Error('VALIDATION:Dịch vụ không hợp lệ');
                }

                await connection.execute(
                    `UPDATE tickets
                     SET service_id = ?
                     WHERE id = ?`,
                    [serviceId, id]
                );

                changes.push(
                    `Dịch vụ: ${oldRows[0]?.name || 'Trống'} -> ` +
                    `${newRows[0].name}`
                );
            }
        }

        /* ----------------------------------------------------
           QAROMI
        ---------------------------------------------------- */

        if (old.ticket_type === 'QAROMI') {
            const productId =
                positiveId(req.body.productId);

            const quantity =
                Math.max(1, Math.floor(cleanNumber(req.body.quantity)));

            if (!productId) {
                throw new Error('VALIDATION:Sản phẩm Qaromi không hợp lệ');
            }

            const [productRows] =
                await connection.execute<RowDataPacket[]>(
                    `SELECT name
                     FROM products
                     WHERE id = ? AND status = 1`,
                    [productId]
                );

            if (!productRows[0]) {
                throw new Error('VALIDATION:Sản phẩm Qaromi không hợp lệ');
            }

            if (Number(old.product_id) !== productId) {
                const [oldRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT name FROM products WHERE id = ?`,
                        [old.product_id]
                    );

                changes.push(
                    `Sản phẩm: ${oldRows[0]?.name || 'Trống'} -> ` +
                    `${productRows[0].name}`
                );
            }

            if (Number(old.quantity) !== quantity) {
                changes.push(
                    `Số lượng SP: ${old.quantity} -> ${quantity}`
                );
            }

            await connection.execute(
                `UPDATE tickets
                 SET product_id = ?, quantity = ?
                 WHERE id = ?`,
                [productId, quantity, id]
            );

            const delivererEmployeeId =
                positiveId(req.body.delivererEmployeeId);

            if (delivererEmployeeId) {
                const [employeeRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT full_name
                         FROM employees
                         WHERE id = ? AND status = 'ACTIVE'`,
                        [delivererEmployeeId]
                    );

                if (!employeeRows[0]) {
                    throw new Error('VALIDATION:Người giao hàng không hợp lệ');
                }

                const [deliveryRows] =
                    await connection.execute<RowDataPacket[]>(
                        `SELECT deliverer_emp_id
                         FROM ticket_deliveries
                         WHERE ticket_id = ?
                         LIMIT 1`,
                        [id]
                    );

                if (deliveryRows[0]) {
                    const oldDelivererId =
                        positiveId(deliveryRows[0].deliverer_emp_id);

                    if (oldDelivererId !== delivererEmployeeId) {
                        const [oldEmployeeRows] =
                            oldDelivererId
                                ? await connection.execute<RowDataPacket[]>(
                                    `SELECT full_name
                                     FROM employees
                                     WHERE id = ?`,
                                    [oldDelivererId]
                                )
                                : [[] as any];

                        changes.push(
                            `Sửa người giao: ` +
                            `${(oldEmployeeRows as any)[0]?.full_name || 'Trống'} -> ` +
                            `${employeeRows[0].full_name}`
                        );
                    }

                    await connection.execute(
                        `UPDATE ticket_deliveries
                         SET
                            deliverer_emp_id = ?,
                            total_fee = fee_per_item * ?
                         WHERE ticket_id = ?`,
                        [
                            delivererEmployeeId,
                            quantity,
                            id
                        ]
                    );
                } else {
                    const [feeRows] =
                        await connection.execute<RowDataPacket[]>(
                            `SELECT setting_value
                             FROM system_settings
                             WHERE setting_key = 'qaromi_delivery_fee'
                             LIMIT 1`
                        );

                    const fee =
                        Number(feeRows[0]?.setting_value || 5000);

                    await connection.execute(
                        `INSERT INTO ticket_deliveries (
                            ticket_id,
                            delivery_method,
                            deliverer_emp_id,
                            fee_per_item,
                            total_fee
                         )
                         VALUES (
                            ?,
                            'PERSON_DELIVERY',
                            ?,
                            ?,
                            ?
                         )`,
                        [
                            id,
                            delivererEmployeeId,
                            fee,
                            quantity * fee
                        ]
                    );

                    changes.push(
                        `Bổ sung người giao: ${employeeRows[0].full_name}`
                    );
                }
            }
        }

        /* ----------------------------------------------------
           MANAGER SỬA TICKET ĐÃ HOÀN THÀNH
        ---------------------------------------------------- */

        if (
            manager &&
            old.status === 'COMPLETED' &&
            req.body.executionDate
        ) {
            const executionDate =
                cleanText(req.body.executionDate);

            const revenue =
                Math.max(0, cleanNumber(req.body.revenue));

            if (String(old.execution_date || '').substring(0, 10) !== executionDate) {
                changes.push(
                    `Ngày HT: ${String(old.execution_date || '').substring(0, 10)} ` +
                    `-> ${executionDate}`
                );
            }

            if (Number(old.revenue || 0) !== revenue) {
                changes.push(
                    `Doanh thu: ${Number(old.revenue || 0).toLocaleString('vi-VN')} ` +
                    `-> ${revenue.toLocaleString('vi-VN')}`
                );
            }

            await connection.execute(
                `UPDATE tickets
                 SET execution_date = ?, revenue = ?
                 WHERE id = ?`,
                [
                    executionDate,
                    revenue,
                    id
                ]
            );
        }

        await writeLog(
            connection,
            req,
            `Chỉnh sửa Ticket #${id}. Chi tiết: ` +
            `${changes.length ? changes.join(' | ') : 'Không có thay đổi dữ liệu'}`
        );

        await writeTicketEvent(connection, req, id, 'TICKET_UPDATED', null, { changes }, changes.join(' | '));

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'TICKET_UPDATED', `Ticket #${id} đã được cập nhật`, changes.join(' | ') || 'Thông tin đơn đã thay đổi').catch(() => undefined);

        return res.json({
            success: true,
            message: 'Đã lưu thay đổi thông tin Ticket!'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   CẬP NHẬT TIẾN ĐỘ
============================================================ */

router.patch('/:id/status', requireAuth, async (req: Request, res: Response) => {
    if (!canOperateTickets(req)) {
        return res.status(403).json({
            success: false,
            message: 'Employee User không được cập nhật tiến độ Ticket'
        });
    }

    const id = positiveId(req.params.id);
    const status = cleanText(req.body.status);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    if (!OPEN_STATUSES.includes(status)) {
        return res.status(400).json({
            success: false,
            message: 'Trạng thái không hợp lệ'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticket =
            await checkTicketAccess(
                connection,
                req,
                id
            );

        if (
            ['COMPLETED', 'CANCELLED', 'CANCEL_REQ']
                .includes(String(ticket.status))
        ) {
            throw new Error(
                'VALIDATION:Ticket này không thể cập nhật tiến độ'
            );
        }

        await connection.execute(
            `UPDATE tickets
             SET status = ?
             WHERE id = ?`,
            [status, id]
        );

        await writeLog(
            connection,
            req,
            `Cập nhật trạng thái Ticket #${id} ` +
            `(${ticket.status} -> ${status})`
        );

        await writeTicketEvent(connection, req, id, 'STATUS_CHANGED', { status: ticket.status }, { status }, 'Cập nhật tiến độ xử lý');

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'STATUS_CHANGED', `Ticket #${id} đổi trạng thái`, `${ticket.status} → ${status}`).catch(() => undefined);

        return res.json({
            success: true,
            message: 'Đã cập nhật trạng thái tiến độ!'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   HOÀN THÀNH / ĐÃ GIAO
============================================================ */

router.post('/:id/complete', requireAuth, async (req: Request, res: Response) => {
    if (!canOperateTickets(req)) {
        return res.status(403).json({
            success: false,
            message: 'Employee User không được chốt hoàn thành Ticket'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    const executionDate =
        cleanText(req.body.executionDate);

    const revenue =
        Math.max(0, cleanNumber(req.body.revenue));

    if (!executionDate) {
        return res.status(400).json({
            success: false,
            message: 'Vui lòng chọn ngày thực hiện'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticket =
            await checkTicketAccess(
                connection,
                req,
                id
            );

        if (
            ['COMPLETED', 'CANCELLED', 'CANCEL_REQ']
                .includes(String(ticket.status))
        ) {
            throw new Error(
                'VALIDATION:Ticket này không thể chốt hoàn thành'
            );
        }

        const [photoSettingRows] = await connection.execute<RowDataPacket[]>(
            `SELECT setting_value FROM system_settings
             WHERE setting_key='ticket_completion_photo_required' LIMIT 1`
        );
        if (String(photoSettingRows[0]?.setting_value || '0') === '1') {
            const [attachmentRows] = await connection.execute<RowDataPacket[]>(
                `SELECT id FROM ticket_attachments WHERE ticket_id=? LIMIT 1`, [id]
            );
            if (!canCompleteWithAttachments(true, attachmentRows.length)) {
                throw new Error('VALIDATION:Ticket này bắt buộc có ít nhất một ảnh hoặc chứng từ trước khi hoàn thành');
            }
        }

        if (String(ticket.ticket_type) === 'QAROMI') {
            const [deliveryRows] = await connection.execute<RowDataPacket[]>(
                `SELECT delivery_method, delivery_status
                 FROM ticket_deliveries
                 WHERE ticket_id = ?
                 ORDER BY id DESC
                 LIMIT 1`,
                [id]
            );

            const delivery = deliveryRows[0];
            if (
                delivery &&
                String(delivery.delivery_method) === 'PERSON_DELIVERY' &&
                !['DELIVERED', 'SETTLED'].includes(String(delivery.delivery_status))
            ) {
                const currentLabel = String(delivery.delivery_status) === 'HANDED_OVER'
                    ? 'người giao đã nhận hàng nhưng chưa xác nhận giao khách'
                    : 'đơn vẫn đang chờ bàn giao cho người giao';
                throw new Error(
                    `VALIDATION:Chưa thể đối soát và hoàn thành: ${currentLabel}`
                );
            }
        }

        await connection.execute(
            `UPDATE tickets
             SET
                status = 'COMPLETED',
                execution_date = ?,
                revenue = ?
             WHERE id = ?`,
            [
                executionDate,
                revenue,
                id
            ]
        );

        if (String(ticket.ticket_type) === 'QAROMI') {
            await connection.execute(
                `UPDATE ticket_deliveries
                 SET delivery_status='SETTLED', settled_at=COALESCE(settled_at,NOW()), settled_by_user_id=?
                 WHERE ticket_id=? AND delivery_status IN ('DELIVERED','SETTLED')`,
                [req.authUser?.id || null, id]
            );
        }

        await writeLog(
            connection,
            req,
            `Chốt hoàn thành Ticket #${id}, ` +
            `Doanh thu: ${revenue.toLocaleString('vi-VN')} đ ` +
            `(Ngày: ${executionDate})`
        );

        await writeTicketEvent(connection, req, id, 'TICKET_COMPLETED', { status: ticket.status }, { status: 'COMPLETED', revenue, executionDate }, 'Đơn vị chốt doanh thu và hoàn thành');

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'TICKET_COMPLETED', `Ticket #${id} đã hoàn thành`, `Doanh thu ${revenue.toLocaleString('vi-VN')} đ`).catch(() => undefined);

        return res.json({
            success: true,
            message:
                ticket.ticket_type === 'QAROMI'
                    ? 'Đã xác nhận giao hàng!'
                    : 'Đã chốt hoàn thành đơn!'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   YÊU CẦU HỦY
============================================================ */

router.post('/:id/cancel-request', requireAuth, async (req: Request, res: Response) => {
    if (!canOperateTickets(req)) {
        return res.status(403).json({
            success: false,
            message: 'Employee User không được thay đổi trạng thái Ticket sau khi gửi'
        });
    }

    const id = positiveId(req.params.id);
    const reason = cleanText(req.body.reason);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    if (!reason) {
        return res.status(400).json({
            success: false,
            message: 'Vui lòng nhập lý do Hủy'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticket =
            await checkTicketAccess(
                connection,
                req,
                id
            );

        if (
            ['COMPLETED', 'CANCELLED', 'CANCEL_REQ']
                .includes(String(ticket.status))
        ) {
            throw new Error(
                'VALIDATION:Ticket này không thể gửi yêu cầu Hủy'
            );
        }

        await connection.execute(
            `UPDATE tickets
             SET
                status = 'CANCEL_REQ',
                cancel_reason = ?
             WHERE id = ?`,
            [
                reason,
                id
            ]
        );

        await writeLog(
            connection,
            req,
            `Yêu cầu hủy Ticket #${id} (Lý do: ${reason})`
        );

        await writeTicketEvent(connection, req, id, 'CANCEL_REQUESTED', { status: ticket.status }, { status: 'CANCEL_REQ', reason }, reason);

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'CANCEL_REQUESTED', `Ticket #${id} yêu cầu hủy`, reason).catch(() => undefined);

        return res.json({
            success: true,
            message: 'Đã gửi yêu cầu Hủy đến Quản lý!'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   DUYỆT HỦY
============================================================ */

router.post('/:id/cancel-approve', requireAuth, async (req: Request, res: Response) => {
    if (!isManager(req)) {
        return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền phê duyệt Hủy'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticket = await getTicket(connection, id);

        if (!ticket) {
            throw new Error('TICKET_NOT_FOUND');
        }

        if (ticket.status !== 'CANCEL_REQ') {
            throw new Error(
                'VALIDATION:Ticket không ở trạng thái Chờ duyệt Hủy'
            );
        }

        await connection.execute(
            `UPDATE tickets
             SET status = 'CANCELLED'
             WHERE id = ?`,
            [id]
        );

        await writeLog(
            connection,
            req,
            `Phê duyệt Hủy Ticket #${id}`
        );

        await writeTicketEvent(connection, req, id, 'CANCEL_APPROVED', { status: ticket.status }, { status: 'CANCELLED' }, 'Quản lý phê duyệt hủy');

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'CANCEL_APPROVED', `Ticket #${id} đã được duyệt hủy`, 'Trạng thái: Đã hủy').catch(() => undefined);

        return res.json({
            success: true,
            message: 'Đã phê duyệt Hủy Ticket!'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});


/* ============================================================
   KHÔNG DUYỆT HỦY
============================================================ */

router.post('/:id/cancel-reject', requireAuth, async (req: Request, res: Response) => {
    if (!isManager(req)) {
        return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền xử lý yêu cầu Hủy'
        });
    }

    const id = positiveId(req.params.id);

    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'ID Ticket không hợp lệ'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const ticket = await getTicket(connection, id);

        if (!ticket) {
            throw new Error('TICKET_NOT_FOUND');
        }

        if (ticket.status !== 'CANCEL_REQ') {
            throw new Error(
                'VALIDATION:Ticket không ở trạng thái Chờ duyệt Hủy'
            );
        }

        await connection.execute(
            `UPDATE tickets
             SET
                status = 'CHUA_LIEN_LAC',
                cancel_reason = NULL
             WHERE id = ?`,
            [id]
        );

        await writeLog(
            connection,
            req,
            `Từ chối Hủy Ticket #${id} ` +
            `(Quay lại trạng thái Chưa liên lạc)`
        );

        await writeTicketEvent(connection, req, id, 'CANCEL_REJECTED', { status: ticket.status }, { status: 'CHUA_LIEN_LAC' }, 'Quản lý từ chối yêu cầu hủy');

        await connection.commit();

        void notifyTicketStakeholders(id, req.authUser!.id, 'CANCEL_REJECTED', `Ticket #${id} bị từ chối hủy`, 'Đơn quay lại trạng thái đang xử lý').catch(() => undefined);

        return res.json({
            success: true,
            message:
                'Đã KHÔNG DUYỆT Hủy. Ticket đã quay lại trạng thái Chưa liên lạc.'
        });
    } catch (error) {
        await connection.rollback();
        return handleError(res, error);
    } finally {
        connection.release();
    }
});

export default router;
