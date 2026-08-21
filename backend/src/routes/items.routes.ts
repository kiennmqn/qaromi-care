import { Router } from 'express';
import type { Request, Response } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function isManager(req: Request) {
    return req.authUser?.role === 1 || req.authUser?.role === 2;
}

function itemTable(type: unknown) {
    return String(type).toUpperCase() === 'PRODUCT'
        ? { table: 'products', type: 'PRODUCT', label: 'Sản phẩm' }
        : String(type).toUpperCase() === 'SERVICE'
            ? { table: 'services', type: 'SERVICE', label: 'Dịch vụ' }
            : null;
}

function money(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
}

async function writeLog(req: Request, details: string) {
    await db.execute(
        `INSERT INTO system_logs (user_id, user_name, module, action_details) VALUES (?, ?, 'ITEM', ?)`,
        [req.authUser?.id || 0, req.authUser?.fullName || 'Hệ thống', details]
    );
}

router.get('/', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập phân hệ này' });
    }

    try {
        const [products] = await db.query<RowDataPacket[]>(`
            SELECT id, name, unit, default_price, status
            FROM products
            ORDER BY name ASC
        `);

        const [services] = await db.query<RowDataPacket[]>(`
            SELECT id, name, unit, default_price, status
            FROM services
            ORDER BY name ASC
        `);

        return res.json({
            success: true,
            products: products.map(row => ({
                id: Number(row.id),
                name: String(row.name),
                unit: String(row.unit || ''),
                defaultPrice: Number(row.default_price || 0),
                status: Number(row.status)
            })),
            services: services.map(row => ({
                id: Number(row.id),
                name: String(row.name),
                unit: String(row.unit || ''),
                defaultPrice: Number(row.default_price || 0),
                status: Number(row.status)
            }))
        });
    } catch (error) {
        console.error('ITEMS GET ERROR:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải danh mục Sản phẩm / Dịch vụ' });
    }
});

router.post('/', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }

    const item = itemTable(req.body.itemType);
    const name = String(req.body.name || '').trim();
    const unit = String(req.body.unit || '').trim();
    const defaultPrice = money(req.body.defaultPrice);

    if (!item) return res.status(400).json({ success: false, message: 'Phân loại không hợp lệ' });
    if (!name) return res.status(400).json({ success: false, message: 'Tên hiển thị không được để trống' });

    try {
        const [result] = await db.execute<ResultSetHeader>(
            `INSERT INTO ${item.table} (name, unit, default_price, status) VALUES (?, ?, ?, 1)`,
            [name, unit, defaultPrice]
        );

        await writeLog(req, `Thêm ${item.label} mới: ${name} (ĐVT: ${unit || '-'}, Giá: ${defaultPrice.toLocaleString('vi-VN')} đ)`);

        return res.json({
            success: true,
            message: 'Đã thêm mới thành công!',
            id: result.insertId
        });
    } catch (error: any) {
        console.error('ITEMS ADD ERROR:', error);
        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'Tên danh mục đã tồn tại' });
        }
        return res.status(500).json({ success: false, message: 'Không thể thêm danh mục' });
    }
});

router.put('/:type/:id', requireAuth, async (req, res) => {
    if (!isManager(req)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }

    const item = itemTable(req.params.type);
    const id = Number(req.params.id);
    const name = String(req.body.name || '').trim();
    const unit = String(req.body.unit || '').trim();
    const defaultPrice = money(req.body.defaultPrice);
    const status = Number(req.body.status) === 0 ? 0 : 1;

    if (!item || !Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Danh mục không hợp lệ' });
    }

    if (!name) return res.status(400).json({ success: false, message: 'Tên hiển thị không được để trống' });

    try {
        const [oldRows] = await db.execute<RowDataPacket[]>(
            `SELECT id, name, unit, default_price, status FROM ${item.table} WHERE id = ? LIMIT 1`,
            [id]
        );

        if (!oldRows[0]) return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục' });

        const old = oldRows[0];
        const changes: string[] = [];

        if (String(old.name) !== name) changes.push(`Tên: ${old.name} -> ${name}`);
        if (String(old.unit || '') !== unit) changes.push(`ĐVT: ${old.unit || '-'} -> ${unit || '-'}`);
        if (Number(old.default_price || 0) !== defaultPrice) {
            changes.push(`Giá tiền: ${Number(old.default_price || 0).toLocaleString('vi-VN')} -> ${defaultPrice.toLocaleString('vi-VN')}`);
        }
        if (Number(old.status) !== status) {
            changes.push(`Trạng thái: ${Number(old.status) === 1 ? 'Hoạt động' : 'Đã khóa'} -> ${status === 1 ? 'Hoạt động' : 'Đã khóa'}`);
        }

        await db.execute(
            `UPDATE ${item.table} SET name = ?, unit = ?, default_price = ?, status = ? WHERE id = ?`,
            [name, unit, defaultPrice, status, id]
        );

        await writeLog(req, `Cập nhật ${item.label} ${old.name}. Chi tiết: ${changes.length ? changes.join(' | ') : 'Không có thay đổi'}`);

        return res.json({ success: true, message: 'Cập nhật thành công!' });
    } catch (error: any) {
        console.error('ITEMS EDIT ERROR:', error);
        if (error?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'Tên danh mục đã tồn tại' });
        }
        return res.status(500).json({ success: false, message: 'Không thể cập nhật danh mục' });
    }
});

export default router;
