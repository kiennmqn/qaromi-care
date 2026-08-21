import { FormEvent, useEffect, useState } from 'react';
import { exportXlsx } from '../publicExcel';

type ItemType = 'PRODUCT' | 'SERVICE';
type ModalMode = 'add' | 'edit' | null;

interface Item {
    id: number;
    name: string;
    unit: string;
    defaultPrice: number;
    status: number;
}

interface ItemsResponse {
    success: boolean;
    message?: string;
    products: Item[];
    services: Item[];
}

function formatMoney(value: number) {
    return new Intl.NumberFormat('vi-VN').format(value || 0);
}

export default function ItemsPage() {
    const [products, setProducts] = useState<Item[]>([]);
    const [services, setServices] = useState<Item[]>([]);
    const [activeTab, setActiveTab] = useState<ItemType>(
        localStorage.getItem('activeTabItemsReact') === 'SERVICE' ? 'SERVICE' : 'PRODUCT'
    );

    const [modal, setModal] = useState<ModalMode>(null);
    const [itemType, setItemType] = useState<ItemType>('PRODUCT');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState('');
    const [unit, setUnit] = useState('');
    const [price, setPrice] = useState('0');
    const [status, setStatus] = useState(1);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const rows = activeTab === 'PRODUCT' ? products : services;

    useEffect(() => {
        loadItems();
    }, []);

    useEffect(() => {
        if (!success) return;
        const timer = window.setTimeout(() => setSuccess(''), 3000);
        return () => window.clearTimeout(timer);
    }, [success]);

    async function api<T>(url: string, options: RequestInit = {}) {
        const response = await fetch(url, {
            ...options,
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
        });
        const result = await response.json();
        if (!response.ok || result.success === false) throw new Error(result.message || 'Thao tác không thành công');
        return result as T;
    }

    async function loadItems() {
        setLoading(true);
        setError('');
        try {
            const result = await api<ItemsResponse>('/api/items');
            setProducts(result.products || []);
            setServices(result.services || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu');
        } finally {
            setLoading(false);
        }
    }

    function changeTab(type: ItemType) {
        setActiveTab(type);
        localStorage.setItem('activeTabItemsReact', type);
    }

    function openAdd() {
        setModal('add');
        setEditingId(null);
        setItemType(activeTab);
        setName('');
        setUnit('');
        setPrice('0');
        setStatus(1);
        setError('');
    }

    function openEdit(item: Item, type: ItemType) {
        setModal('edit');
        setEditingId(item.id);
        setItemType(type);
        setName(item.name);
        setUnit(item.unit || '');
        setPrice(String(item.defaultPrice || 0));
        setStatus(item.status);
        setError('');
    }

    function closeModal() {
        if (!saving) setModal(null);
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError('');

        try {
            const payload = {
                itemType,
                name,
                unit,
                defaultPrice: Number(price || 0),
                status
            };

            if (modal === 'add') {
                await api('/api/items', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                changeTab(itemType);
                setSuccess('Đã thêm mới thành công!');
            } else if (editingId) {
                await api(`/api/items/${itemType}/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });
                setSuccess('Cập nhật thành công!');
            }

            setModal(null);
            await loadItems();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể lưu dữ liệu');
        } finally {
            setSaving(false);
        }
    }


    async function exportExcel() {
        if (!products.length && !services.length) return;

        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(`Danh_muc_SP_DV_${new Date().toISOString().slice(0, 10)}.xlsx`, [
                {
                    name: 'Nước Qaromi',
                    title: 'QAROMI CARE - DANH MỤC NƯỚC QAROMI',
                    headers: ['STT', 'Tên Sản phẩm', 'Đơn vị tính', 'Giá mặc định', 'Trạng thái'],
                    widths: [8, 36, 18, 20, 18],
                    rows: products.map((item, index) => [
                        index + 1,
                        item.name,
                        item.unit || '-',
                        item.defaultPrice,
                        item.status === 1 ? 'Đang kinh doanh' : 'Đã khóa'
                    ]),
                    currencyColumns: [4]
                },
                {
                    name: 'Dịch vụ Gia tăng',
                    title: 'QAROMI CARE - DANH MỤC DỊCH VỤ GIA TĂNG',
                    headers: ['STT', 'Tên Dịch vụ', 'Đơn vị tính', 'Giá mặc định', 'Trạng thái'],
                    widths: [8, 42, 18, 20, 18],
                    rows: services.map((item, index) => [
                        index + 1,
                        item.name,
                        item.unit || '-',
                        item.defaultPrice,
                        item.status === 1 ? 'Đang phục vụ' : 'Đã khóa'
                    ]),
                    currencyColumns: [4]
                }
            ]);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xuất Excel');
        } finally {
            setExcelBusy(false);
        }
    }

    return (
        <div className="system-page">
            <div className="system-page-heading">
                <div>
                    <h1><i className="fa-solid fa-boxes-stacked"></i> Cấu hình Sản phẩm & Dịch vụ</h1>
                    <p>Quản lý danh mục Nước Qaromi và Dịch vụ Gia tăng</p>
                </div>

                <div className="system-heading-actions">
                    <button className="system-excel-btn" onClick={exportExcel} disabled={excelBusy || (!products.length && !services.length)}>
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i> Xuất Excel .xlsx
                    </button>
                    <button className="system-primary-btn" onClick={openAdd}>
                        <i className="fa-solid fa-plus"></i> Thêm Mới
                    </button>
                </div>
            </div>

            {success && <div className="system-success"><i className="fa-solid fa-circle-check"></i>{success}</div>}
            {error && !modal && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            <div className="system-tabs">
                <button className={activeTab === 'PRODUCT' ? 'active product' : ''} onClick={() => changeTab('PRODUCT')}>
                    <i className="fa-solid fa-bottle-water"></i> Nước Qaromi <span>{products.length}</span>
                </button>
                <button className={activeTab === 'SERVICE' ? 'active service' : ''} onClick={() => changeTab('SERVICE')}>
                    <i className="fa-solid fa-screwdriver-wrench"></i> Dịch vụ Gia tăng <span>{services.length}</span>
                </button>
            </div>

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu...</div>
            ) : (
                <>
                    <div className="system-desktop-table">
                        <table className="system-table">
                            <thead>
                                <tr>
                                    <th className="left">{activeTab === 'PRODUCT' ? 'Tên Sản phẩm' : 'Tên Dịch vụ'}</th>
                                    <th>Đơn vị tính</th>
                                    <th>Giá mặc định</th>
                                    <th>Trạng thái</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map(item => (
                                    <tr key={item.id}>
                                        <td className="left strong">{item.name}</td>
                                        <td>{item.unit || '-'}</td>
                                        <td className="money">{formatMoney(item.defaultPrice)} đ</td>
                                        <td>
                                            <span className={`system-status ${item.status === 1 ? 'active' : 'locked'}`}>
                                                {item.status === 1
                                                    ? activeTab === 'PRODUCT' ? 'Đang kinh doanh' : 'Đang phục vụ'
                                                    : 'Đã khóa'}
                                            </span>
                                        </td>
                                        <td>
                                            <button className="system-icon-btn edit" onClick={() => openEdit(item, activeTab)}>
                                                <i className="fa-solid fa-pen-to-square"></i> Cập nhật
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {rows.map(item => (
                            <article className="system-mobile-card" key={item.id}>
                                <div className="system-mobile-card-title">
                                    <strong>{item.name}</strong>
                                    <span className={`system-status ${item.status === 1 ? 'active' : 'locked'}`}>
                                        {item.status === 1 ? 'Hoạt động' : 'Đã khóa'}
                                    </span>
                                </div>

                                <div className="system-mobile-row"><span>Đơn vị tính</span><strong>{item.unit || '-'}</strong></div>
                                <div className="system-mobile-row"><span>Giá mặc định</span><strong className="money">{formatMoney(item.defaultPrice)} đ</strong></div>

                                <button className="system-card-action" onClick={() => openEdit(item, activeTab)}>
                                    <i className="fa-solid fa-pen-to-square"></i> Cập nhật
                                </button>
                            </article>
                        ))}
                    </div>
                </>
            )}

            {modal && (
                <div className="system-modal-layer" onMouseDown={closeModal}>
                    <form className="system-modal-card" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
                        <div className={`system-modal-header ${modal === 'edit' ? 'warning' : 'primary'}`}>
                            <h3>{modal === 'add' ? 'Thêm Danh mục Mới' : 'Chỉnh sửa Danh mục'}</h3>
                            <button type="button" onClick={closeModal}><i className="fa-solid fa-xmark"></i></button>
                        </div>

                        <div className="system-modal-body">
                            {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

                            <div className="system-form-field">
                                <label>Phân loại *</label>
                                <select value={itemType} onChange={e => setItemType(e.target.value as ItemType)} disabled={modal === 'edit'}>
                                    <option value="PRODUCT">Sản phẩm Nước (Qaromi)</option>
                                    <option value="SERVICE">Dịch vụ (Gia tăng)</option>
                                </select>
                            </div>

                            <div className="system-form-field">
                                <label>Tên hiển thị *</label>
                                <input value={name} onChange={e => setName(e.target.value)} required placeholder="VD: Vệ sinh bể, Vỉ 500ml..." />
                            </div>

                            <div className="system-form-grid">
                                <div className="system-form-field">
                                    <label>Đơn vị tính</label>
                                    <input value={unit} onChange={e => setUnit(e.target.value)} placeholder="Vỉ / Bình / Lần..." />
                                </div>

                                <div className="system-form-field">
                                    <label>Giá mặc định (VNĐ)</label>
                                    <input type="number" min="0" value={price} onChange={e => setPrice(e.target.value)} />
                                </div>
                            </div>

                            {modal === 'edit' && (
                                <div className="system-form-field">
                                    <label>Trạng thái *</label>
                                    <select value={status} onChange={e => setStatus(Number(e.target.value))}>
                                        <option value={1}>Đang hoạt động</option>
                                        <option value={0}>Ngừng kinh doanh (Khóa)</option>
                                    </select>
                                </div>
                            )}
                        </div>

                        <div className="system-modal-footer">
                            <button type="button" className="system-secondary-btn" onClick={closeModal}>Hủy</button>
                            <button type="submit" className="system-primary-btn" disabled={saving}>
                                {saving ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang lưu...</> : <><i className="fa-solid fa-floppy-disk"></i> Lưu Dữ Liệu</>}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
