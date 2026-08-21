import { Router } from 'express';
import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2';
import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { recordTicketEvent, notifyTicketStakeholders } from '../services/ticket-activity.service.js';
import { canCompleteWithAttachments } from '../domain/ticket-policy.js';

const router = Router();
const allowedStatuses = ['PENDING', 'HANDED_OVER', 'DELIVERED', 'SETTLED'];

function positiveId(value: unknown) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function employeeId(req: Request) {
    return positiveId(req.authUser?.employeeId);
}

function mapDelivery(row: RowDataPacket) {
    return {
        id: Number(row.id), ticketId: Number(row.ticket_id),
        customerName: String(row.customer_name || ''),
        customerPhone: String(row.customer_phone || ''),
        customerAddress: String(row.customer_address || ''),
        productName: String(row.product_name || ''), productUnit: String(row.product_unit || ''),
        quantity: Number(row.quantity || 0), executorName: String(row.executor_name || ''),
        notes: String(row.notes || ''), ticketStatus: String(row.ticket_status || ''),
        deliveryStatus: allowedStatuses.includes(String(row.delivery_status)) ? String(row.delivery_status) : 'PENDING',
        feePerItem: Number(row.fee_per_item || 0), totalFee: Number(row.total_fee || 0),
        receivedDate: String(row.received_date || ''), executionDate: String(row.execution_date || ''),
        handedOverAt: row.handed_over_at ? String(row.handed_over_at) : null,
        deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
        settledAt: row.settled_at ? String(row.settled_at) : null,
        deliveryNote: String(row.delivery_note || '')
    };
}

const selectSql = `
    SELECT td.id, td.ticket_id, td.delivery_status, td.fee_per_item, td.total_fee,
           DATE_FORMAT(td.handed_over_at, '%Y-%m-%d %H:%i:%s') handed_over_at,
           DATE_FORMAT(td.delivered_at, '%Y-%m-%d %H:%i:%s') delivered_at,
           DATE_FORMAT(td.settled_at, '%Y-%m-%d %H:%i:%s') settled_at,
           td.delivery_note, t.customer_name, t.customer_phone, t.customer_address,
           t.quantity, t.notes, t.status ticket_status,
           DATE_FORMAT(t.received_date, '%Y-%m-%d') received_date,
           DATE_FORMAT(t.execution_date, '%Y-%m-%d') execution_date,
           p.name product_name, p.unit product_unit, ex.name executor_name
    FROM ticket_deliveries td
    JOIN tickets t ON t.id = td.ticket_id
    LEFT JOIN products p ON p.id = t.product_id
    LEFT JOIN departments ex ON ex.id = t.executor_dept_id`;

router.get('/mine', requireAuth, async (req: Request, res: Response) => {
    const empId = employeeId(req);
    if (!empId) return res.status(403).json({ success: false, message: 'Tài khoản chưa liên kết nhân sự' });
    const fromDate = String(req.query.fromDate || '2000-01-01');
    const toDate = String(req.query.toDate || '2099-12-31');
    const status = String(req.query.status || 'ALL').toUpperCase();
    const params: Array<string | number> = [empId, fromDate, toDate];
    let statusSql = '';
    if (allowedStatuses.includes(status)) { statusSql = ' AND td.delivery_status = ?'; params.push(status); }
    const [rows] = await db.execute<RowDataPacket[]>(`${selectSql}
        WHERE td.deliverer_emp_id = ? AND DATE(t.received_date) BETWEEN ? AND ? ${statusSql}
        ORDER BY t.received_date DESC, td.id DESC`, params);
    return res.json({ success: true, deliveries: rows.map(mapDelivery) });
});

router.get('/mine/summary', requireAuth, async (req: Request, res: Response) => {
    const empId = employeeId(req);
    if (!empId) return res.status(403).json({ success: false, message: 'Tài khoản chưa liên kết nhân sự' });
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || new Date().getFullYear()));
    const month = Math.min(12, Math.max(1, Number(req.query.month) || new Date().getMonth() + 1));
    const mode = String(req.query.mode || 'year').toLowerCase() === 'month' ? 'month' : 'year';
    const currentYear = new Date().getFullYear();
    const params: number[] = [empId, year];
    let periodSql = 'YEAR(COALESCE(td.delivered_at, t.received_date)) = ?';
    if (mode === 'year' && year === currentYear) {
        periodSql += ' AND COALESCE(td.delivered_at, t.received_date) <= NOW()';
    }
    if (mode === 'month') {
        periodSql += ' AND MONTH(COALESCE(td.delivered_at, t.received_date)) = ?';
        params.push(month);
    }
    const [rows] = await db.execute<RowDataPacket[]>(`${selectSql}
        WHERE td.deliverer_emp_id = ? AND ${periodSql}
        ORDER BY COALESCE(td.delivered_at, td.handed_over_at, t.received_date) DESC, td.id DESC`, params);
    const deliveries = rows.map(mapDelivery);
    const delivered = deliveries.filter(d => ['DELIVERED', 'SETTLED'].includes(d.deliveryStatus));
    return res.json({ success: true, period: { mode, year, month, isYearToDate: mode === 'year' && year === currentYear }, summary: {
        deliveryCount: delivered.length,
        productCount: delivered.reduce((sum, d) => sum + d.quantity, 0),
        accruedFee: delivered.reduce((sum, d) => sum + d.totalFee, 0),
        pendingFee: delivered.filter(d => d.deliveryStatus === 'DELIVERED').reduce((sum, d) => sum + d.totalFee, 0),
        settledFee: delivered.filter(d => d.deliveryStatus === 'SETTLED').reduce((sum, d) => sum + d.totalFee, 0)
    }, deliveries });
});

router.post('/:id/receive', requireAuth, async (req: Request, res: Response) => {
    const id = positiveId(req.params.id); const empId = employeeId(req);
    if (!id || !empId) return res.status(400).json({ success: false, message: 'Dữ liệu không hợp lệ' });
    const [result]: any = await db.execute(`UPDATE ticket_deliveries
        SET delivery_status='HANDED_OVER', handed_over_at=COALESCE(handed_over_at,NOW())
        WHERE id=? AND deliverer_emp_id=? AND delivery_status='PENDING'`, [id, empId]);
    if (!result.affectedRows) return res.status(409).json({ success: false, message: 'Đơn không còn ở trạng thái chờ nhận hàng' });
    const [rows] = await db.execute<RowDataPacket[]>('SELECT ticket_id FROM ticket_deliveries WHERE id=? LIMIT 1', [id]);
    const ticketId = Number(rows[0]?.ticket_id || 0);
    if (ticketId) {
        await recordTicketEvent(ticketId, { id: req.authUser!.id, fullName: req.authUser!.fullName }, 'DELIVERY_RECEIVED', { deliveryStatus: 'PENDING' }, { deliveryStatus: 'HANDED_OVER' }, 'Người giao đã nhận hàng');
        void notifyTicketStakeholders(ticketId, req.authUser!.id, 'DELIVERY_RECEIVED', `Ticket #${ticketId}: đã nhận hàng`, 'Người giao đang vận chuyển đến khách').catch(() => undefined);
    }
    return res.json({ success: true, message: 'Đã xác nhận nhận hàng' });
});

router.post('/:id/deliver', requireAuth, async (req: Request, res: Response) => {
    const id = positiveId(req.params.id); const empId = employeeId(req);
    if (!id || !empId) return res.status(400).json({ success: false, message: 'Dữ liệu không hợp lệ' });
    const [deliveryRows] = await db.execute<RowDataPacket[]>('SELECT ticket_id FROM ticket_deliveries WHERE id=? AND deliverer_emp_id=? AND delivery_status=\'HANDED_OVER\' LIMIT 1', [id, empId]);
    const ticketId = Number(deliveryRows[0]?.ticket_id || 0);
    if (!ticketId) return res.status(409).json({ success: false, message: 'Phải xác nhận nhận hàng trước khi xác nhận đã giao khách' });
    const [settingRows] = await db.execute<RowDataPacket[]>("SELECT setting_value FROM system_settings WHERE setting_key='ticket_completion_photo_required' LIMIT 1");
    const photoRequired = String(settingRows[0]?.setting_value || '0') === '1';
    if (photoRequired) {
        const [attachmentRows] = await db.execute<RowDataPacket[]>('SELECT id FROM ticket_attachments WHERE ticket_id=? LIMIT 1', [ticketId]);
        if (!canCompleteWithAttachments(true, attachmentRows.length)) {
            return res.status(422).json({ success: false, code: 'PHOTO_REQUIRED', message: 'Phải chụp hoặc tải lên ít nhất một ảnh/chứng từ trước khi xác nhận đã giao khách' });
        }
    }
    const note = String(req.body?.deliveryNote || '').trim().substring(0, 1000);
    const [result]: any = await db.execute(`UPDATE ticket_deliveries
        SET delivery_status='DELIVERED', delivered_at=COALESCE(delivered_at,NOW()), delivery_note=?
        WHERE id=? AND deliverer_emp_id=? AND delivery_status='HANDED_OVER'`, [note, id, empId]);
    if (!result.affectedRows) return res.status(409).json({ success: false, message: 'Phải xác nhận nhận hàng trước khi xác nhận đã giao khách' });
    if (ticketId) {
        await recordTicketEvent(ticketId, { id: req.authUser!.id, fullName: req.authUser!.fullName }, 'DELIVERY_COMPLETED', { deliveryStatus: 'HANDED_OVER' }, { deliveryStatus: 'DELIVERED', note }, 'Đã giao khách, chờ đơn vị đối soát');
        void notifyTicketStakeholders(ticketId, req.authUser!.id, 'DELIVERY_COMPLETED', `Ticket #${ticketId}: đã giao khách`, note || 'Đang chờ đơn vị đối soát').catch(() => undefined);
    }
    return res.json({ success: true, message: 'Đã xác nhận giao khách; đang chờ đơn vị đối soát' });
});

export default router;
