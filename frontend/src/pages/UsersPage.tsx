import { FormEvent, useEffect, useMemo, useState } from 'react';
import { exportXlsx } from '../publicExcel';

interface Department {
    id: number;
    name: string;
}

interface EmployeeOption {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string;
}

interface UserRow {
    id: number;
    username: string;
    fullName: string;
    role: number;
    departmentId: number | null;
    departmentName: string;
    employeeId: number | null;
    employeeName: string;
    status: number;
}

interface UsersResponse {
    success: boolean;
    message?: string;
    currentUserId: number;
    users: UserRow[];
    departments: Department[];
}

interface EmployeeOptionsResponse {
    success: boolean;
    message?: string;
    employees: EmployeeOption[];
}

type ModalMode = 'add' | 'edit' | null;

function roleName(role: number) {
    if (role === 1) return 'Admin';
    if (role === 2) return 'Manager';
    if (role === 3) return 'Unit User';
    if (role === 4) return 'Employee User';
    return `Role ${role}`;
}

export default function UsersPage() {
    const [users, setUsers] = useState<UserRow[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [currentUserId, setCurrentUserId] = useState(0);

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [modal, setModal] = useState<ModalMode>(null);
    const [editingId, setEditingId] = useState<number | null>(null);

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('123456');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState(4);
    const [departmentId, setDepartmentId] = useState('');

    const [employeeId, setEmployeeId] = useState('');
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
    const [employeeLoading, setEmployeeLoading] = useState(false);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const visibleUsers = useMemo(() => {
        const keyword = search.trim().toLocaleLowerCase('vi');

        return users.filter(user => {
            if (roleFilter && String(user.role) !== roleFilter) return false;
            if (!keyword) return true;

            return `${user.username} ${user.fullName} ${user.departmentName} ${user.employeeName} ${roleName(user.role)}`
                .toLocaleLowerCase('vi')
                .includes(keyword);
        });
    }, [users, search, roleFilter]);

    const selectedEmployee = useMemo(() => {
        const id = Number(employeeId);
        return employeeOptions.find(item => item.id === id) ||
            users
                .filter(user => user.employeeId === id)
                .map(user => ({
                    id,
                    fullName: user.employeeName || user.fullName,
                    departmentId: user.departmentId,
                    departmentName: user.departmentName
                }))[0] ||
            null;
    }, [employeeId, employeeOptions, users]);

    useEffect(() => {
        loadUsers();
    }, []);

    useEffect(() => {
        if (!success) return;
        const timer = window.setTimeout(() => setSuccess(''), 3500);
        return () => window.clearTimeout(timer);
    }, [success]);

    useEffect(() => {
        if (!modal || role !== 4) return;

        const timer = window.setTimeout(() => {
            loadEmployeeOptions(employeeSearch);
        }, 250);

        return () => window.clearTimeout(timer);
    }, [employeeSearch, role, modal]);

    async function api<T>(url: string, options: RequestInit = {}) {
        const response = await fetch(url, {
            ...options,
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        });

        const result = await response.json();

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Thao tác không thành công');
        }

        return result as T;
    }

    async function loadUsers() {
        setLoading(true);
        setError('');

        try {
            const result = await api<UsersResponse>('/api/users');
            setUsers(result.users || []);
            setDepartments(result.departments || []);
            setCurrentUserId(result.currentUserId || 0);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải tài khoản');
        } finally {
            setLoading(false);
        }
    }

    async function loadEmployeeOptions(keyword = '', includeId = employeeId) {
        setEmployeeLoading(true);

        try {
            const qs = new URLSearchParams();
            if (keyword.trim()) qs.set('q', keyword.trim());
            if (includeId) qs.set('includeEmployeeId', includeId);

            const result = await api<EmployeeOptionsResponse>(
                `/api/users/employee-options?${qs.toString()}`
            );

            setEmployeeOptions(result.employees || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tìm nhân sự');
        } finally {
            setEmployeeLoading(false);
        }
    }

    function openAdd() {
        setEditingId(null);
        setUsername('');
        setPassword('123456');
        setFullName('');
        setRole(4);
        setDepartmentId('');
        setEmployeeId('');
        setEmployeeSearch('');
        setEmployeeOptions([]);
        setError('');
        setModal('add');
    }

    function openEdit(user: UserRow) {
        setEditingId(user.id);
        setUsername(user.username);
        setPassword('');
        setFullName(user.fullName);
        setRole(user.role);
        setDepartmentId(user.departmentId ? String(user.departmentId) : '');
        setEmployeeId(user.employeeId ? String(user.employeeId) : '');
        setEmployeeSearch(user.employeeName || user.fullName || '');
        setEmployeeOptions(
            user.employeeId
                ? [{
                    id: user.employeeId,
                    fullName: user.employeeName || user.fullName,
                    departmentId: user.departmentId,
                    departmentName: user.departmentName
                }]
                : []
        );
        setError('');
        setModal('edit');
    }

    function changeRole(nextRole: number) {
        setRole(nextRole);

        if (nextRole !== 4) {
            setEmployeeId('');
            setEmployeeSearch('');
            setEmployeeOptions([]);
        }
    }

    function chooseEmployee(employee: EmployeeOption) {
        setEmployeeId(String(employee.id));
        setEmployeeSearch(employee.fullName);
        setFullName(employee.fullName);
        setDepartmentId(employee.departmentId ? String(employee.departmentId) : '');
        setEmployeeOptions([employee]);
    }

    function closeModal() {
        if (!saving) setModal(null);
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError('');

        try {
            if (role === 4 && !employeeId) {
                throw new Error('Vui lòng chọn nhân sự liên kết cho Employee User');
            }

            if (modal === 'add') {
                await api('/api/users', {
                    method: 'POST',
                    body: JSON.stringify({
                        username,
                        password,
                        fullName,
                        role,
                        departmentId: departmentId ? Number(departmentId) : null,
                        employeeId: employeeId ? Number(employeeId) : null
                    })
                });

                setSuccess('Thêm tài khoản thành công!');
            } else if (editingId) {
                await api(`/api/users/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                        fullName,
                        role,
                        departmentId: departmentId ? Number(departmentId) : null,
                        employeeId: employeeId ? Number(employeeId) : null
                    })
                });

                setSuccess('Cập nhật thông tin User thành công!');
            }

            setModal(null);
            await loadUsers();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể lưu tài khoản');
        } finally {
            setSaving(false);
        }
    }

    async function resetPassword(user: UserRow) {
        if (!window.confirm(`Reset mật khẩu của "${user.username}" về 123456?`)) return;

        setError('');

        try {
            await api(`/api/users/${user.id}/reset-password`, { method: 'POST' });
            setSuccess(`Đã Reset mật khẩu tài khoản ${user.username} về 123456`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể Reset mật khẩu');
        }
    }

    async function deleteUser(user: UserRow) {
        if (user.id === currentUserId) {
            setError('Không thể tự xóa tài khoản của chính mình!');
            return;
        }

        if (!window.confirm(
            `Xóa vĩnh viễn tài khoản "${user.username}"?\n\nThao tác này không thể hoàn tác.`
        )) return;

        setError('');

        try {
            await api(`/api/users/${user.id}`, { method: 'DELETE' });
            setSuccess('Đã xóa Tài khoản thành công!');
            await loadUsers();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xóa tài khoản');
        }
    }

    async function exportExcel() {
        if (!visibleUsers.length) return;

        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(
                `Danh_sach_tai_khoan_${new Date().toISOString().slice(0, 10)}.xlsx`,
                [{
                    name: 'Tài khoản',
                    title: 'QAROMI CARE - DANH SÁCH TÀI KHOẢN HỆ THỐNG',
                    headers: [
                        'STT',
                        'Tên đăng nhập',
                        'Họ và Tên',
                        'Phân quyền',
                        'Nhân sự liên kết',
                        'Phòng ban trực thuộc',
                        'Trạng thái'
                    ],
                    widths: [8, 22, 30, 18, 30, 30, 16],
                    rows: visibleUsers.map((user, index) => [
                        index + 1,
                        user.username,
                        user.fullName,
                        roleName(user.role),
                        user.employeeName || '',
                        user.departmentName || 'Hệ thống',
                        user.status === 1 ? 'Hoạt động' : 'Đã khóa'
                    ])
                }]
            );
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
                    <h1><i className="fa-solid fa-users-gear"></i> Quản Lý Tài Khoản</h1>
                    <p>
                        Employee User được liên kết 1-1 với hồ sơ Nhân sự và chỉ xem các Ticket do chính mình giới thiệu.
                    </p>
                </div>

                <div className="system-heading-actions">
                    <button
                        className="system-excel-btn"
                        onClick={exportExcel}
                        disabled={excelBusy || !visibleUsers.length}
                    >
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i>
                        Xuất Excel .xlsx
                    </button>

                    <button className="system-primary-btn" onClick={openAdd}>
                        <i className="fa-solid fa-plus"></i>
                        Thêm Tài Khoản
                    </button>
                </div>
            </div>

            {success && (
                <div className="system-success">
                    <i className="fa-solid fa-circle-check"></i>{success}
                </div>
            )}

            {error && !modal && (
                <div className="system-error">
                    <i className="fa-solid fa-triangle-exclamation"></i>{error}
                </div>
            )}

            <section className="system-filter-panel user-filter-panel">
                <div className="system-form-field">
                    <label>Phân quyền</label>
                    <select value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
                        <option value="">-- Tất cả vai trò --</option>
                        <option value="1">Admin</option>
                        <option value="2">Manager</option>
                        <option value="3">Unit User</option>
                        <option value="4">Employee User</option>
                    </select>
                </div>

                <div className="system-form-field system-search-field">
                    <label>Tìm tài khoản</label>
                    <input
                        value={search}
                        onChange={event => setSearch(event.target.value)}
                        placeholder="Tên đăng nhập, họ tên, nhân sự, phòng ban..."
                    />
                </div>
            </section>

            <div className="system-result-count">
                Hiển thị: <strong>{visibleUsers.length}</strong> / {users.length} tài khoản
            </div>

            {loading ? (
                <div className="page-loading">
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Đang tải tài khoản...
                </div>
            ) : (
                <>
                    <div className="system-desktop-table">
                        <table className="system-table users-table users-table-v4">
                            <thead>
                                <tr>
                                    <th className="left">Tên Đăng Nhập</th>
                                    <th className="left">Họ Tên</th>
                                    <th>Phân quyền</th>
                                    <th className="left">Nhân sự liên kết</th>
                                    <th className="left">Phòng Ban</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>

                            <tbody>
                                {visibleUsers.map(user => (
                                    <tr key={user.id}>
                                        <td className="left strong user-username">{user.username}</td>
                                        <td className="left strong">{user.fullName}</td>
                                        <td>
                                            <span className={`system-role-badge role-${user.role}`}>
                                                {roleName(user.role)}
                                            </span>
                                        </td>
                                        <td className="left">
                                            {user.employeeName || <span className="system-muted-text">Không liên kết</span>}
                                        </td>
                                        <td className="left">
                                            {user.departmentName || <span className="system-muted-text">Hệ thống</span>}
                                        </td>
                                        <td>
                                            <div className="system-action-group">
                                                <button
                                                    className="system-icon-btn edit"
                                                    onClick={() => openEdit(user)}
                                                    title="Sửa"
                                                >
                                                    <i className="fa-solid fa-pen"></i>
                                                </button>

                                                <button
                                                    className="system-icon-btn reset"
                                                    onClick={() => resetPassword(user)}
                                                    title="Reset mật khẩu về 123456"
                                                >
                                                    <i className="fa-solid fa-rotate-left"></i>
                                                </button>

                                                <button
                                                    className="system-icon-btn delete"
                                                    onClick={() => deleteUser(user)}
                                                    title={user.id === currentUserId ? 'Không thể tự xóa chính mình' : 'Xóa'}
                                                    disabled={user.id === currentUserId}
                                                >
                                                    <i className="fa-solid fa-trash"></i>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {visibleUsers.map(user => (
                            <article className="system-mobile-card" key={user.id}>
                                <div className="system-mobile-card-title">
                                    <div>
                                        <small>@{user.username}</small>
                                        <strong>{user.fullName}</strong>
                                    </div>

                                    <span className={`system-role-badge role-${user.role}`}>
                                        {roleName(user.role)}
                                    </span>
                                </div>

                                {user.employeeName && (
                                    <div className="system-mobile-row left-value">
                                        <span>Nhân sự</span>
                                        <strong>{user.employeeName}</strong>
                                    </div>
                                )}

                                <div className="system-mobile-row left-value">
                                    <span>Phòng ban</span>
                                    <strong>{user.departmentName || 'Hệ thống'}</strong>
                                </div>

                                <div className="system-mobile-row">
                                    <span>Trạng thái</span>
                                    <div>
                                        <span className={`system-status ${user.status === 1 ? 'active' : 'locked'}`}>
                                            {user.status === 1 ? 'Hoạt động' : 'Đã khóa'}
                                        </span>
                                    </div>
                                </div>

                                <div className="system-user-mobile-actions">
                                    <button onClick={() => openEdit(user)}>
                                        <i className="fa-solid fa-pen"></i> Sửa
                                    </button>
                                    <button className="reset" onClick={() => resetPassword(user)}>
                                        <i className="fa-solid fa-rotate-left"></i> Reset MK
                                    </button>
                                    <button
                                        className="danger"
                                        onClick={() => deleteUser(user)}
                                        disabled={user.id === currentUserId}
                                    >
                                        <i className="fa-solid fa-trash"></i> Xóa
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                </>
            )}

            {modal && (
                <div className="system-modal-layer" onMouseDown={closeModal}>
                    <form
                        className="system-modal-card"
                        onSubmit={submit}
                        onMouseDown={event => event.stopPropagation()}
                    >
                        <div className={`system-modal-header ${modal === 'edit' ? 'warning' : 'primary'}`}>
                            <h3>{modal === 'add' ? 'Tạo Tài Khoản Mới' : 'Sửa Thông Tin User'}</h3>
                            <button type="button" onClick={closeModal}>
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>

                        <div className="system-modal-body">
                            {error && (
                                <div className="system-error">
                                    <i className="fa-solid fa-triangle-exclamation"></i>{error}
                                </div>
                            )}

                            <div className="system-form-grid">
                                <div className="system-form-field">
                                    <label>Tên đăng nhập *</label>
                                    <input
                                        value={username}
                                        onChange={event => setUsername(event.target.value)}
                                        disabled={modal === 'edit'}
                                        required
                                    />
                                </div>

                                {modal === 'add' && (
                                    <div className="system-form-field">
                                        <label>Mật khẩu khởi tạo *</label>
                                        <input
                                            value={password}
                                            onChange={event => setPassword(event.target.value)}
                                            minLength={6}
                                            required
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="system-form-field">
                                <label>Vai trò (Role)</label>
                                <select value={role} onChange={event => changeRole(Number(event.target.value))}>
                                    <option value={4}>Employee User — Nhân viên</option>
                                    <option value={3}>Unit User — Đơn vị xử lý</option>
                                    <option value={2}>Manager — Điều hành</option>
                                    <option value={1}>Admin — Quản trị</option>
                                </select>
                            </div>

                            {role === 4 ? (
                                <div className="system-form-field">
                                    <label>Liên kết Nhân sự *</label>

                                    <div className="user-employee-search">
                                        <i className="fa-solid fa-magnifying-glass"></i>
                                        <input
                                            value={employeeSearch}
                                            onChange={event => {
                                                setEmployeeSearch(event.target.value);
                                                setEmployeeId('');
                                            }}
                                            placeholder="Gõ tên nhân viên hoặc phòng ban..."
                                        />
                                    </div>

                                    {employeeLoading && (
                                        <div className="user-employee-loading">
                                            <i className="fa-solid fa-spinner fa-spin"></i> Đang tìm...
                                        </div>
                                    )}

                                    {employeeOptions.length > 0 && (
                                        <div className="user-employee-options">
                                            {employeeOptions.map(employee => (
                                                <button
                                                    type="button"
                                                    key={employee.id}
                                                    className={employeeId === String(employee.id) ? 'selected' : ''}
                                                    onClick={() => chooseEmployee(employee)}
                                                >
                                                    <span>
                                                        <strong>{employee.fullName}</strong>
                                                        <small>{employee.departmentName || 'Không rõ phòng ban'}</small>
                                                    </span>

                                                    {employeeId === String(employee.id) && (
                                                        <i className="fa-solid fa-check"></i>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {selectedEmployee && (
                                        <div className="user-linked-employee">
                                            <i className="fa-solid fa-link"></i>
                                            <span>
                                                Tài khoản sẽ liên kết với <strong>{selectedEmployee.fullName}</strong>
                                                {selectedEmployee.departmentName
                                                    ? ` — ${selectedEmployee.departmentName}`
                                                    : ''}
                                            </span>
                                        </div>
                                    )}

                                    <small className="user-role-note">
                                        Họ tên và Phòng ban của Employee User được đồng bộ từ hồ sơ Nhân sự.
                                    </small>
                                </div>
                            ) : (
                                <>
                                    <div className="system-form-field">
                                        <label>Họ và Tên *</label>
                                        <input
                                            value={fullName}
                                            onChange={event => setFullName(event.target.value)}
                                            required
                                        />
                                    </div>

                                    <div className="system-form-field">
                                        <label>Phòng ban phụ trách</label>
                                        <select
                                            value={departmentId}
                                            onChange={event => setDepartmentId(event.target.value)}
                                        >
                                            <option value="">-- Hệ thống (Không gắn ĐV) --</option>
                                            {departments.map(department => (
                                                <option key={department.id} value={department.id}>
                                                    {department.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="system-modal-footer">
                            <button
                                type="button"
                                className="system-secondary-btn"
                                onClick={closeModal}
                            >
                                Hủy
                            </button>

                            <button
                                type="submit"
                                className="system-primary-btn"
                                disabled={saving}
                            >
                                {saving
                                    ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang lưu...</>
                                    : <><i className="fa-solid fa-floppy-disk"></i> {modal === 'add' ? 'Tạo Tài Khoản' : 'Lưu Thay Đổi'}</>}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
