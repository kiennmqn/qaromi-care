import { FormEvent, useEffect, useMemo, useState } from 'react';

interface Setting {
    key: string;
    value: string;
    name: string;
    description: string;
}

interface Employee {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string;
}

interface SettingsResponse {
    success: boolean;
    message?: string;
    settings: Setting[];
    employees: Employee[];
}

function normalizeText(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

export default function SettingsPage() {
    const [settings, setSettings] = useState<Setting[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [values, setValues] = useState<Record<string, string>>({});

    const [employeePickerOpen, setEmployeePickerOpen] = useState(false);
    const [employeeSearch, setEmployeeSearch] = useState('');

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const filteredEmployees = useMemo(() => {
        const keyword = normalizeText(employeeSearch.trim());
        if (!keyword) return employees;

        return employees.filter(employee =>
            normalizeText(`${employee.fullName} ${employee.departmentName}`).includes(keyword)
        );
    }, [employees, employeeSearch]);

    const selectedDeliverer = useMemo(() => {
        const id = Number(values.default_deliverer_id || 0);
        return employees.find(employee => employee.id === id) || null;
    }, [employees, values]);

    useEffect(() => {
        loadSettings();
    }, []);

    useEffect(() => {
        if (!success) return;
        const timer = window.setTimeout(() => setSuccess(''), 3500);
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

    async function loadSettings() {
        setLoading(true);
        setError('');

        try {
            const result = await api<SettingsResponse>('/api/settings');
            setSettings(result.settings || []);
            setEmployees(result.employees || []);

            const nextValues: Record<string, string> = {};
            for (const setting of result.settings || []) nextValues[setting.key] = setting.value;
            setValues(nextValues);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải cấu hình');
        } finally {
            setLoading(false);
        }
    }

    function updateValue(key: string, value: string) {
        setValues(current => ({ ...current, [key]: value }));
    }

    function selectEmployee(employee: Employee) {
        updateValue('default_deliverer_id', String(employee.id));
        setEmployeePickerOpen(false);
        setEmployeeSearch('');
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError('');

        try {
            await api('/api/settings', {
                method: 'PUT',
                body: JSON.stringify({ settings: values })
            });

            setSuccess('Đã cập nhật cấu hình hệ thống thành công!');
            await loadSettings();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể cập nhật cấu hình');
        } finally {
            setSaving(false);
        }
    }

    function renderSettingValue(setting: Setting) {
        if (setting.key === 'ticket_completion_photo_required') {
            const enabled = (values[setting.key] ?? setting.value) === '1';
            return (
                <button type="button" className={`setting-toggle ${enabled ? 'enabled' : ''}`} onClick={() => updateValue(setting.key, enabled ? '0' : '1')}>
                    <span>{enabled ? 'BẬT' : 'TẮT'}</span>
                    <strong>{enabled ? 'Bắt buộc ảnh/chứng từ trước khi hoàn thành' : 'Ảnh/chứng từ không bắt buộc'}</strong>
                </button>
            );
        }

        if (setting.key === 'default_deliverer_id') {
            return (
                <div className="setting-employee-picker">
                    <button
                        type="button"
                        className="setting-current-employee"
                        onClick={() => setEmployeePickerOpen(value => !value)}
                    >
                        <span>
                            <i className="fa-solid fa-user-check"></i>
                            <strong>{selectedDeliverer?.fullName || 'Chưa xác định'}</strong>
                            <small>{selectedDeliverer?.departmentName || `ID: ${values.default_deliverer_id || '-'}`}</small>
                        </span>

                        <span className="setting-change-text">
                            Thay đổi <i className="fa-solid fa-caret-down"></i>
                        </span>
                    </button>

                    {employeePickerOpen && (
                        <div className="setting-employee-dropdown">
                            <div className="setting-employee-search">
                                <i className="fa-solid fa-magnifying-glass"></i>
                                <input
                                    autoFocus
                                    value={employeeSearch}
                                    onChange={event => setEmployeeSearch(event.target.value)}
                                    placeholder="Gõ tên nhân viên hoặc phòng ban..."
                                />
                            </div>

                            <div className="setting-employee-list">
                                {filteredEmployees.map(employee => (
                                    <button
                                        type="button"
                                        key={employee.id}
                                        className={employee.id === Number(values.default_deliverer_id) ? 'selected' : ''}
                                        onClick={() => selectEmployee(employee)}
                                    >
                                        <span>
                                            <strong>{employee.fullName}</strong>
                                            <small>{employee.departmentName || 'Không có phòng ban'}</small>
                                        </span>

                                        {employee.id === Number(values.default_deliverer_id) && (
                                            <i className="fa-solid fa-check"></i>
                                        )}
                                    </button>
                                ))}

                                {filteredEmployees.length === 0 && (
                                    <div className="setting-employee-empty">
                                        Không tìm thấy nhân viên phù hợp
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        const isMoney = setting.key.includes('fee') || setting.key.includes('price');

        return (
            <div className={`setting-value-input ${isMoney ? 'money' : ''}`}>
                <input
                    type={isMoney ? 'number' : 'text'}
                    min={isMoney ? 0 : undefined}
                    value={values[setting.key] ?? setting.value}
                    onChange={event => updateValue(setting.key, event.target.value)}
                />
                {isMoney && <span>VNĐ</span>}
            </div>
        );
    }

    return (
        <div className="system-page">
            <div className="system-page-heading">
                <div>
                    <h1><i className="fa-solid fa-gears"></i> Cấu hình tham số Hệ thống</h1>
                    <p>Các tham số này ảnh hưởng trực tiếp đến Ticket được tạo từ thời điểm cập nhật trở đi</p>
                </div>

                <button
                    className="system-primary-btn settings-top-save"
                    type="submit"
                    form="system-settings-form"
                    disabled={saving || loading}
                >
                    {saving
                        ? <><i className="fa-solid fa-spinner fa-spin"></i> Đang lưu...</>
                        : <><i className="fa-solid fa-floppy-disk"></i> LƯU THAY ĐỔI</>}
                </button>
            </div>

            {success && <div className="system-success"><i className="fa-solid fa-circle-check"></i>{success}</div>}
            {error && <div className="system-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            <div className="system-warning">
                <i className="fa-solid fa-triangle-exclamation"></i>
                <div>
                    <strong>Lưu ý</strong>
                    <span>Việc thay đổi các tham số này sẽ ảnh hưởng trực tiếp đến các đơn hàng tạo ra từ thời điểm này trở đi.</span>
                </div>
            </div>

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải cấu hình...</div>
            ) : (
                <form id="system-settings-form" onSubmit={submit}>
                    <div className="system-desktop-table settings-table-shell">
                        <table className="system-table settings-table">
                            <thead>
                                <tr>
                                    <th className="left">Tên cấu hình</th>
                                    <th className="left">Mô tả</th>
                                    <th className="left">Giá trị cấu hình</th>
                                </tr>
                            </thead>

                            <tbody>
                                {settings.map(setting => (
                                    <tr key={setting.key}>
                                        <td className="left">
                                            <strong>{setting.name}</strong>
                                            <small className="setting-key">Key: {setting.key}</small>
                                        </td>

                                        <td className="left setting-description">
                                            {setting.description}
                                        </td>

                                        <td className="left setting-control-cell">
                                            {renderSettingValue(setting)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="system-mobile-list">
                        {settings.map(setting => (
                            <article className="system-mobile-card setting-mobile-card" key={setting.key}>
                                <div className="system-mobile-card-title">
                                    <div>
                                        <strong>{setting.name}</strong>
                                        <small>Key: {setting.key}</small>
                                    </div>
                                </div>

                                {setting.description && (
                                    <p className="setting-mobile-description">
                                        {setting.description}
                                    </p>
                                )}

                                <div className="setting-mobile-control">
                                    {renderSettingValue(setting)}
                                </div>
                            </article>
                        ))}
                    </div>
                </form>
            )}
        </div>
    );
}
