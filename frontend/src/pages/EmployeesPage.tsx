import { FormEvent, useEffect, useMemo, useState } from 'react';
import { exportXlsx } from '../publicExcel';

type EmployeeStatus = 'ACTIVE' | 'RESIGNED';
type EmployeeTab = 'ACTIVE' | 'RESIGNED';
type SortType = 'position' | 'dept';
type ModalMode = 'add' | 'edit' | null;

interface Department { id: number; name: string; }
interface Employee {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string;
    position: string;
    notes: string;
    status: EmployeeStatus;
}

interface EmployeesResponse {
    success: boolean;
    message?: string;
    departmentId: number | null;
    sort: SortType;
    positions: string[];
    departments: Department[];
    employees: Employee[];
}

function canonicalPosition(value: string) {
    if (value === 'Trưởng phòng') return 'Trưởng phòng ban';
    if (value === 'Phó phòng') return 'Phó phòng ban';
    return value;
}

export default function EmployeesPage() {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [positions, setPositions] = useState<string[]>([]);

    const [departmentId, setDepartmentId] = useState('');
    const [sort, setSort] = useState<SortType>('position');
    const [tab, setTab] = useState<EmployeeTab>('ACTIVE');
    const [search, setSearch] = useState('');

    const [modal, setModal] = useState<ModalMode>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [fullName, setFullName] = useState('');
    const [formDepartmentId, setFormDepartmentId] = useState('');
    const [position, setPosition] = useState('Công nhân viên');
    const [employeeStatus, setEmployeeStatus] = useState<EmployeeStatus>('ACTIVE');
    const [notes, setNotes] = useState('');

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const activeCount = employees.filter(item => item.status === 'ACTIVE').length;
    const resignedCount = employees.filter(item => item.status === 'RESIGNED').length;

    const visibleEmployees = useMemo(() => {
        const keyword = search.trim().toLocaleLowerCase('vi');
        return employees.filter(item => {
            if (item.status !== tab) return false;
            if (!keyword) return true;
            return `${item.fullName} ${item.departmentName} ${item.position} ${item.notes}`.toLocaleLowerCase('vi').includes(keyword);
        });
    }, [employees, tab, search]);

    useEffect(() => {
        loadEmployees();
    }, [departmentId, sort]);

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

    async function loadEmployees() {
        setLoading(true);
        setError('');

        try {
            const qs = new URLSearchParams({ sort });
            if (departmentId) qs.set('departmentId', departmentId);

            const result = await api<EmployeesResponse>(`/api/employees?${qs.toString()}`);
            setEmployees(result.employees || []);
            setDepartments(result.departments || []);
            setPositions(
                (result.positions || [])
                    .filter(value => value !== 'Trưởng phòng' && value !== 'Phó phòng')
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải nhân sự');
        } finally {
            setLoading(false);
        }
    }

    function openAdd() {
        setModal('add');
        setEditingId(null);
        setFullName('');
        setFormDepartmentId(departments[0] ? String(departments[0].id) : '');
        setPosition('Công nhân viên');
        setEmployeeStatus('ACTIVE');
        setNotes('');
        setError('');
    }

    function openEdit(employee: Employee) {
        setModal('edit');
        setEditingId(employee.id);
        setFullName(employee.fullName);
        setFormDepartmentId(employee.departmentId ? String(employee.departmentId) : '');
        setPosition(canonicalPosition(employee.position));
        setEmployeeStatus(employee.status);
        setNotes(employee.notes || '');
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
                fullName,
                departmentId: Number(formDepartmentId),
                position,
                status: employeeStatus,
                notes
            };

            if (modal === 'add') {
                await api('/api/employees', { method: 'POST', body: JSON.stringify(payload) });
                setSuccess('Thêm nhân sự thành công!');
            } else if (editingId) {
                await api(`/api/employees/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
                setSuccess('Cập nhật thông tin thành công!');
            }

            setModal(null);
            await loadEmployees();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể lưu nhân sự');
        } finally {
            setSaving(false);
        }
    }

    async function deleteEmployee(employee: Employee) {
        if (!window.confirm(`Bạn có chắc chắn muốn xóa nhân sự: ${employee.fullName}?\n\nNếu nhân sự đã phát sinh dữ liệu, hệ thống sẽ không cho xóa và nên chuyển sang trạng thái Nghỉ / Chuyển ĐV.`)) return;

        setError('');

        try {
            await api(`/api/employees/${employee.id}`, { method: 'DELETE' });
            setSuccess('Đã xóa nhân sự!');
            await loadEmployees();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xóa nhân sự');
        }
    }

    async function exportExcel() {
        if (!employees.length) return;
        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(`Danh_sach_nhan_su_${new Date().toISOString().slice(0, 10)}.xlsx`, [{
                name: 'Danh sách nhân sự',
                title: 'QAROMI CARE - DANH SÁCH NHÂN SỰ',
                headers: ['STT', 'Họ và Tên', 'Phòng ban / Đơn vị', 'Chức vụ', 'Trạng thái', 'Ghi chú'],
                widths: [8, 30, 28, 24, 20, 35],
                rows: employees.map((employee, index) => [
                    index + 1,
                    employee.fullName,
                    employee.departmentName,
                    canonicalPosition(employee.position),
                    employee.status === 'ACTIVE' ? 'Đang làm việc' : 'Đã nghỉ / Chuyển ĐV',
                    employee.notes
                ])
            }]);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xuất Excel');
        } finally {
            setExcelBusy(false);
        }
    }

    function positionTone(value: string) {
        const normalized = canonicalPosition(value);

        if (normalized === 'Chủ tịch HĐQT') return 'green';
        if (['Tổng giám đốc', 'Phó Tổng giám đốc', 'Chủ tịch Công đoàn'].includes(normalized)) return 'cyan';
        if (['Trưởng phòng ban', 'Tổ trưởng'].includes(normalized)) return 'yellow';
        if (normalized === 'Phó phòng ban') return 'pink';

        return 'gray';
    }

    return (
        <div className="system-page">
            <div className="system-page-heading">
                <div>
                    <h1><i className="fa-solid fa-id-badge"></i> Quản lý Nhân sự</h1>
                    <p>Quản lý nhân sự, phòng ban, chức vụ và trạng thái làm việc</p>
                </div>

                <div className="system-heading-actions">
                    <button className="system-excel-btn" onClick={exportExcel} disabled={excelBusy || !employees.length}>
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i> Xuất Excel .xlsx
                    </button>
                    <button className="system-primary-btn" onClick={openAdd}>
                        <i className="fa-solid fa-plus"></i> Thêm Nhân sự
                    </button>
                </div>
            </div>

            {success && <div className="system-success"><i className="fa-solid fa-circle-check"></i>{success}</div>}
            {error && !modal && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            <section className="system-filter-panel">
                <div className="system-form-field">
                    <label>Lọc theo Phòng ban / Đơn vị</label>
                    <select value={departmentId} onChange={e => setDepartmentId(e.target.value)}>
                        <option value="">-- Tất cả các phòng ban --</option>
                        {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                    </select>
                </div>

                <div className="system-form-field">
                    <label>Quy tắc Sắp xếp</label>
                    <select value={sort} onChange={e => setSort(e.target.value as SortType)}>
                        <option value="position">Theo Chức vụ</option>
                        <option value="dept">Theo Phòng ban</option>
                    </select>
                </div>

                <div className="system-form-field system-search-field">
                    <label>Tìm nhanh</label>
                    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tên, phòng ban, chức vụ..." />
                </div>
            </section>

            <div className="system-tabs">
                <button className={tab === 'ACTIVE' ? 'active service' : ''} onClick={() => setTab('ACTIVE')}>
                    Đang làm việc <span>{activeCount}</span>
                </button>
                <button className={tab === 'RESIGNED' ? 'active muted' : ''} onClick={() => setTab('RESIGNED')}>
                    Đã nghỉ / Chuyển ĐV <span>{resignedCount}</span>
                </button>
            </div>

            <div className="system-result-count">Hiển thị: <strong>{visibleEmployees.length}</strong> nhân sự</div>

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải nhân sự...</div>
            ) : (
                <>
                    <div className="system-desktop-table">
                        <table className="system-table employee-table">
                            <thead>
                                <tr>
                                    <th>STT</th>
                                    <th className="left">Họ và Tên</th>
                                    <th className="left">{tab === 'ACTIVE' ? 'Phòng ban / Đơn vị' : 'Phòng ban cũ'}</th>
                                    <th>Chức vụ</th>
                                    {tab === 'RESIGNED' && <th>Trạng thái</th>}
                                    <th className="left">Ghi chú</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleEmployees.map((employee, index) => (
                                    <tr key={employee.id}>
                                        <td>{index + 1}</td>
                                        <td className={`left strong ${employee.status === 'RESIGNED' ? 'resigned-name' : ''}`}>{employee.fullName}</td>
                                        <td className="left"><span className="system-dept-badge">{employee.departmentName || '-'}</span></td>
                                        <td><span className={`system-position ${positionTone(employee.position)}`}>{canonicalPosition(employee.position)}</span></td>
                                        {tab === 'RESIGNED' && <td><span className="system-status locked">Đã nghỉ / Chuyển</span></td>}
                                        <td className="left notes-cell">{employee.notes || '-'}</td>
                                        <td>
                                            <div className="system-action-group">
                                                <button className="system-icon-btn edit" onClick={() => openEdit(employee)} title="Sửa"><i className="fa-solid fa-pen-to-square"></i></button>
                                                <button className="system-icon-btn delete" onClick={() => deleteEmployee(employee)} title="Xóa"><i className="fa-solid fa-trash"></i></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {visibleEmployees.map((employee, index) => (
                            <article className="system-mobile-card employee-mobile-card" key={employee.id}>
                                <div className="system-mobile-card-title">
                                    <div>
                                        <small>#{index + 1}</small>
                                        <strong className={employee.status === 'RESIGNED' ? 'resigned-name' : ''}>{employee.fullName}</strong>
                                    </div>
                                    <span className={`system-status ${employee.status === 'ACTIVE' ? 'active' : 'locked'}`}>
                                        {employee.status === 'ACTIVE' ? 'Đang làm việc' : 'Đã nghỉ'}
                                    </span>
                                </div>

                                <div className="system-mobile-row left-value"><span>Phòng ban</span><strong>{employee.departmentName || '-'}</strong></div>
                                <div className="system-mobile-row left-value"><span>Chức vụ</span><div><span className={`system-position ${positionTone(employee.position)}`}>{canonicalPosition(employee.position)}</span></div></div>
                                {employee.notes && <div className="system-mobile-row left-value"><span>Ghi chú</span><div>{employee.notes}</div></div>}

                                <div className="system-card-actions">
                                    <button className="system-card-action" onClick={() => openEdit(employee)}><i className="fa-solid fa-pen-to-square"></i> Sửa</button>
                                    <button className="system-card-action danger" onClick={() => deleteEmployee(employee)}><i className="fa-solid fa-trash"></i> Xóa</button>
                                </div>
                            </article>
                        ))}
                    </div>
                </>
            )}

            {modal && (
                <div className="system-modal-layer" onMouseDown={closeModal}>
                    <form className="system-modal-card" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
                        <div className={`system-modal-header ${modal === 'edit' ? 'warning' : 'primary'}`}>
                            <h3>{modal === 'add' ? 'Thêm Nhân sự mới' : 'Sửa thông tin Nhân sự'}</h3>
                            <button type="button" onClick={closeModal}><i className="fa-solid fa-xmark"></i></button>
                        </div>

                        <div className="system-modal-body">
                            {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

                            <div className="system-form-field">
                                <label>Họ và Tên *</label>
                                <input value={fullName} onChange={e => setFullName(e.target.value)} required placeholder="Nhập họ và tên nhân viên..." />
                            </div>

                            <div className="system-form-field">
                                <label>Phòng ban / Đơn vị *</label>
                                <select value={formDepartmentId} onChange={e => setFormDepartmentId(e.target.value)} required>
                                    <option value="">-- Chọn phòng ban --</option>
                                    {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                                </select>
                            </div>

                            <div className="system-form-grid">
                                <div className="system-form-field">
                                    <label>Chức vụ *</label>
                                    <select value={position} onChange={e => setPosition(e.target.value)} required>
                                        {positions.map(value => <option key={value} value={value}>{value}</option>)}
                                    </select>
                                </div>

                                <div className="system-form-field">
                                    <label>Trạng thái *</label>
                                    <select value={employeeStatus} onChange={e => setEmployeeStatus(e.target.value as EmployeeStatus)}>
                                        <option value="ACTIVE">Đang làm việc</option>
                                        <option value="RESIGNED">Nghỉ / Chuyển ĐV</option>
                                    </select>
                                </div>
                            </div>

                            <div className="system-form-field">
                                <label>Ghi chú</label>
                                <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Nhập thông tin bổ sung..." />
                            </div>
                        </div>

                        <div className="system-modal-footer">
                            <button type="button" className="system-secondary-btn" onClick={closeModal}>Hủy</button>
                            <button type="submit" className="system-primary-btn" disabled={saving}>
                                {saving ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang lưu...</> : <><i className="fa-solid fa-floppy-disk"></i> {modal === 'add' ? 'Lưu lại' : 'Cập nhật'}</>}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
