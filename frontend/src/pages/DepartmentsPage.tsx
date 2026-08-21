import { FormEvent, useEffect, useState } from 'react';
import { exportXlsx } from '../publicExcel';

interface Department {
    id: number;
    name: string;
    isReferrer: number;
    isExecutor: number;
    canDoService: number;
    canDoQaromi: number;
    status: number;
}

interface DepartmentsResponse {
    success: boolean;
    message?: string;
    departments: Department[];
}

export default function DepartmentsPage() {
    const [departments, setDepartments] = useState<Department[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);

    const [name, setName] = useState('');
    const [isReferrer, setIsReferrer] = useState(true);
    const [isExecutor, setIsExecutor] = useState(false);
    const [canDoService, setCanDoService] = useState(false);
    const [canDoQaromi, setCanDoQaromi] = useState(false);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        loadDepartments();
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

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Thao tác không thành công');
        }

        return result as T;
    }

    async function loadDepartments() {
        setLoading(true);
        setError('');

        try {
            const result = await api<DepartmentsResponse>('/api/departments');
            setDepartments(result.departments || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải Phòng ban');
        } finally {
            setLoading(false);
        }
    }

    function openAdd() {
        setEditingId(null);
        setName('');
        setIsReferrer(true);
        setIsExecutor(false);
        setCanDoService(false);
        setCanDoQaromi(false);
        setError('');
        setModalOpen(true);
    }

    function openEdit(department: Department) {
        setEditingId(department.id);
        setName(department.name);
        setIsReferrer(department.isReferrer === 1);
        setIsExecutor(department.isExecutor === 1);
        setCanDoService(department.canDoService === 1);
        setCanDoQaromi(department.canDoQaromi === 1);
        setError('');
        setModalOpen(true);
    }

    function closeModal() {
        if (!saving) setModalOpen(false);
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError('');

        const payload = {
            name,
            isReferrer,
            isExecutor,
            canDoService,
            canDoQaromi
        };

        try {
            if (editingId) {
                await api(`/api/departments/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });
                setSuccess('Cập nhật cấu hình phòng ban thành công!');
            } else {
                await api('/api/departments', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                setSuccess('Thêm phòng ban thành công!');
            }

            setModalOpen(false);
            await loadDepartments();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể lưu Phòng ban');
        } finally {
            setSaving(false);
        }
    }

    async function disableDepartment(department: Department) {
        if (!window.confirm(`Vô hiệu hóa "${department.name}"?\n\nPhòng ban này sẽ không còn xuất hiện trong các form chọn mới.`)) return;

        setError('');

        try {
            await api(`/api/departments/${department.id}`, { method: 'DELETE' });
            setSuccess('Đã vô hiệu hóa phòng ban!');
            await loadDepartments();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể vô hiệu hóa Phòng ban');
        }
    }

    async function exportExcel() {
        if (!departments.length) return;

        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(`Cau_hinh_Phong_ban_${new Date().toISOString().slice(0, 10)}.xlsx`, [{
                name: 'Phòng ban',
                title: 'QAROMI CARE - CƠ CẤU TỔ CHỨC & PHÂN LUỒNG',
                headers: ['STT', 'Tên Đơn vị / Phòng ban', 'Đơn vị Tiếp thị', 'Đơn vị Thực thi', 'Nhận Dịch vụ GT', 'Nhận Qaromi'],
                widths: [8, 34, 18, 18, 18, 18],
                rows: departments.map((department, index) => [
                    index + 1,
                    department.name,
                    department.isReferrer ? 'Có' : 'Không',
                    department.isExecutor ? 'Có' : 'Không',
                    department.canDoService ? 'Có' : 'Không',
                    department.canDoQaromi ? 'Có' : 'Không'
                ])
            }]);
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
                    <h1><i className="fa-solid fa-building"></i> Cơ Cấu Tổ Chức & Phân Luồng</h1>
                    <p>Thiết lập vai trò tiếp thị, thực thi và loại Ticket được phép nhận của từng đơn vị</p>
                </div>

                <div className="system-heading-actions">
                    <button className="system-excel-btn" onClick={exportExcel} disabled={excelBusy || !departments.length}>
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i> Xuất Excel .xlsx
                    </button>
                    <button className="system-primary-btn" onClick={openAdd}>
                        <i className="fa-solid fa-plus"></i> Thêm Phòng Ban
                    </button>
                </div>
            </div>

            {success && <div className="system-success"><i className="fa-solid fa-circle-check"></i>{success}</div>}
            {error && !modalOpen && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải Phòng ban...</div>
            ) : (
                <>
                    <div className="system-desktop-table">
                        <table className="system-table department-table">
                            <thead>
                                <tr>
                                    <th className="left">Tên Đơn vị / Phòng ban</th>
                                    <th>Chức năng Chính</th>
                                    <th>Mảng được phép Thực thi</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {departments.map(department => (
                                    <tr key={department.id}>
                                        <td className="left strong">{department.name}</td>
                                        <td>
                                            <div className="system-badge-group centered">
                                                {department.isReferrer === 1 && <span className="system-flow-badge referrer">Tiếp thị</span>}
                                                {department.isExecutor === 1 && <span className="system-flow-badge executor">Thực thi</span>}
                                                {!department.isReferrer && !department.isExecutor && <span className="system-muted-text">Không có</span>}
                                            </div>
                                        </td>
                                        <td>
                                            {department.isExecutor ? (
                                                <div className="system-badge-group centered">
                                                    {department.canDoService === 1 && <span className="system-flow-badge service"><i className="fa-solid fa-wrench"></i> Dịch vụ</span>}
                                                    {department.canDoQaromi === 1 && <span className="system-flow-badge qaromi"><i className="fa-solid fa-bottle-water"></i> Qaromi</span>}
                                                    {!department.canDoService && !department.canDoQaromi && <span className="system-muted-text">Chưa cấp mảng</span>}
                                                </div>
                                            ) : (
                                                <span className="system-muted-text">Không có</span>
                                            )}
                                        </td>
                                        <td>
                                            <div className="system-action-group">
                                                <button className="system-icon-btn edit" onClick={() => openEdit(department)}>
                                                    <i className="fa-solid fa-pen"></i> Sửa
                                                </button>
                                                <button className="system-icon-btn delete" onClick={() => disableDepartment(department)} title="Vô hiệu hóa">
                                                    <i className="fa-solid fa-ban"></i>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {departments.map(department => (
                            <article className="system-mobile-card" key={department.id}>
                                <div className="system-mobile-card-title">
                                    <strong>{department.name}</strong>
                                </div>

                                <div className="system-mobile-row left-value">
                                    <span>Chức năng</span>
                                    <div className="system-badge-group">
                                        {department.isReferrer === 1 && <span className="system-flow-badge referrer">Tiếp thị</span>}
                                        {department.isExecutor === 1 && <span className="system-flow-badge executor">Thực thi</span>}
                                        {!department.isReferrer && !department.isExecutor && <span className="system-muted-text">Không có</span>}
                                    </div>
                                </div>

                                <div className="system-mobile-row left-value">
                                    <span>Mảng thực thi</span>
                                    <div className="system-badge-group">
                                        {department.isExecutor && department.canDoService === 1 && <span className="system-flow-badge service">Dịch vụ</span>}
                                        {department.isExecutor && department.canDoQaromi === 1 && <span className="system-flow-badge qaromi">Qaromi</span>}
                                        {!department.isExecutor && <span className="system-muted-text">Không có</span>}
                                    </div>
                                </div>

                                <div className="system-card-actions">
                                    <button className="system-card-action" onClick={() => openEdit(department)}>
                                        <i className="fa-solid fa-pen"></i> Sửa
                                    </button>
                                    <button className="system-card-action danger" onClick={() => disableDepartment(department)}>
                                        <i className="fa-solid fa-ban"></i> Vô hiệu hóa
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                </>
            )}

            {modalOpen && (
                <div className="system-modal-layer" onMouseDown={closeModal}>
                    <form className="system-modal-card" onSubmit={submit} onMouseDown={event => event.stopPropagation()}>
                        <div className={`system-modal-header ${editingId ? 'warning' : 'primary'}`}>
                            <h3>{editingId ? 'Chỉnh sửa Phân Luồng Phòng Ban' : 'Thêm Đơn Vị Mới'}</h3>
                            <button type="button" onClick={closeModal}><i className="fa-solid fa-xmark"></i></button>
                        </div>

                        <div className="system-modal-body">
                            {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

                            <div className="system-form-field">
                                <label>Tên Phòng Ban / Xí nghiệp *</label>
                                <input value={name} onChange={event => setName(event.target.value)} required />
                            </div>

                            <div className="system-config-box">
                                <div className="system-config-title">CẤU HÌNH LOGIC</div>

                                <ToggleRow
                                    checked={isReferrer}
                                    onChange={setIsReferrer}
                                    title="Là Đơn vị Tiếp thị"
                                    description="Có nhân viên đi giới thiệu khách hàng / dịch vụ"
                                />

                                <ToggleRow
                                    checked={isExecutor}
                                    onChange={setIsExecutor}
                                    title="Là Đơn vị Thực thi"
                                    description="Được phép nhận Ticket để xử lý"
                                />

                                <div className={`system-executor-options ${isExecutor ? '' : 'disabled'}`}>
                                    <ToggleRow
                                        checked={canDoService}
                                        onChange={setCanDoService}
                                        title="Được nhận Dịch vụ Gia tăng"
                                        compact
                                    />

                                    <ToggleRow
                                        checked={canDoQaromi}
                                        onChange={setCanDoQaromi}
                                        title="Được nhận Giao nước Qaromi"
                                        compact
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="system-modal-footer">
                            <button type="button" className="system-secondary-btn" onClick={closeModal}>Hủy</button>
                            <button type="submit" className="system-primary-btn" disabled={saving}>
                                {saving ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang lưu...</> : <><i className="fa-solid fa-floppy-disk"></i> Lưu Cấu Hình</>}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

function ToggleRow({
    checked,
    onChange,
    title,
    description,
    compact = false
}: {
    checked: boolean;
    onChange: (value: boolean) => void;
    title: string;
    description?: string;
    compact?: boolean;
}) {
    return (
        <label className={`system-toggle-row ${compact ? 'compact' : ''}`}>
            <span>
                <strong>{title}</strong>
                {description && <small>{description}</small>}
            </span>

            <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
            <i></i>
        </label>
    );
}
