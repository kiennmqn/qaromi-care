import { ClipboardEvent, FocusEvent, useEffect, useMemo, useState } from 'react';

type PlanType = 'SERVICE' | 'QAROMI';

interface Department {
    id: number;
    name: string;
}

interface PlansResponse {
    success: boolean;
    message?: string;
    year: number;
    departments: Department[];
    plans: Record<string, Record<PlanType, number[]>>;
}

type PlanMatrix = Record<number, string[]>;

function formatMoney(value: string | number) {
    const digits = String(value ?? '').replace(/\D/g, '');
    return digits ? Number(digits).toLocaleString('vi-VN') : '';
}

function rawMoney(value: string | number) {
    return String(value ?? '').replace(/\D/g, '');
}

function matrixFromData(departments: Department[], plans: PlansResponse['plans'], type: PlanType): PlanMatrix {
    const matrix: PlanMatrix = {};

    for (const department of departments) {
        const values = plans[String(department.id)]?.[type] || Array(12).fill(0);
        matrix[department.id] = Array.from({ length: 12 }, (_, index) => {
            const value = Number(values[index] || 0);
            return value > 0 ? value.toLocaleString('vi-VN') : '';
        });
    }

    return matrix;
}

export default function PlansPage() {
    const currentYear = new Date().getFullYear();
    const years = useMemo(() => [currentYear - 1, currentYear, currentYear + 1, currentYear + 2], [currentYear]);

    const [year, setYear] = useState(currentYear);
    const [activeType, setActiveType] = useState<PlanType>(() =>
        localStorage.getItem('qaromi_plan_tab') === 'QAROMI' ? 'QAROMI' : 'SERVICE'
    );

    const [departments, setDepartments] = useState<Department[]>([]);
    const [servicePlans, setServicePlans] = useState<PlanMatrix>({});
    const [qaromiPlans, setQaromiPlans] = useState<PlanMatrix>({});

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        loadPlans(year);
    }, [year]);

    useEffect(() => {
        if (!success) return;
        const timer = window.setTimeout(() => setSuccess(''), 3500);
        return () => window.clearTimeout(timer);
    }, [success]);

    async function loadPlans(selectedYear: number) {
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`/api/plans?year=${selectedYear}`, { credentials: 'include' });
            const data: PlansResponse = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || 'Không thể tải dữ liệu Kế hoạch');
            }

            setDepartments(data.departments || []);
            setServicePlans(matrixFromData(data.departments || [], data.plans || {}, 'SERVICE'));
            setQaromiPlans(matrixFromData(data.departments || [], data.plans || {}, 'QAROMI'));
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể tải dữ liệu Kế hoạch');
        } finally {
            setLoading(false);
        }
    }

    function changeType(type: PlanType) {
        setActiveType(type);
        localStorage.setItem('qaromi_plan_tab', type);
    }

    function currentMatrix() {
        return activeType === 'SERVICE' ? servicePlans : qaromiPlans;
    }

    function setCurrentMatrix(matrix: PlanMatrix) {
        if (activeType === 'SERVICE') setServicePlans(matrix);
        else setQaromiPlans(matrix);
    }

    function updateCell(departmentId: number, monthIndex: number, value: string) {
        const matrix = currentMatrix();
        const row = [...(matrix[departmentId] || Array(12).fill(''))];
        row[monthIndex] = value.replace(/[^0-9]/g, '');
        setCurrentMatrix({ ...matrix, [departmentId]: row });
    }

    function handleFocus(event: FocusEvent<HTMLInputElement>) {
        event.currentTarget.value = rawMoney(event.currentTarget.value);
        event.currentTarget.select();
    }

    function handleBlur(departmentId: number, monthIndex: number, event: FocusEvent<HTMLInputElement>) {
        const formatted = formatMoney(event.currentTarget.value);
        const matrix = currentMatrix();
        const row = [...(matrix[departmentId] || Array(12).fill(''))];
        row[monthIndex] = formatted;
        setCurrentMatrix({ ...matrix, [departmentId]: row });
    }

    function handlePaste(event: ClipboardEvent<HTMLInputElement>, startRow: number, startCol: number) {
        const text = event.clipboardData.getData('text');
        if (!text.includes('\t') && !text.includes('\n') && !text.includes('\r')) return;

        event.preventDefault();

        const pastedRows = text.split(/\r\n|\n|\r/).filter(row => row.trim() !== '');
        const matrix = { ...currentMatrix() };

        pastedRows.forEach((rowText, rowOffset) => {
            const department = departments[startRow + rowOffset];
            if (!department) return;

            const row = [...(matrix[department.id] || Array(12).fill(''))];
            const columns = rowText.split('\t');

            columns.forEach((cell, colOffset) => {
                const monthIndex = startCol + colOffset;
                if (monthIndex > 11) return;

                const digits = cell.replace(/[^0-9]/g, '');
                row[monthIndex] = digits ? Number(digits).toLocaleString('vi-VN') : '';
            });

            matrix[department.id] = row;
        });

        setCurrentMatrix(matrix);
    }

    async function savePlans() {
        setSaving(true);
        setError('');

        try {
            const matrix = currentMatrix();
            const payload = {
                year,
                plans: departments.map(department => ({
                    departmentId: department.id,
                    months: Array.from({ length: 12 }, (_, index) =>
                        Number(rawMoney(matrix[department.id]?.[index] || '')) || 0
                    )
                }))
            };

            const response = await fetch(`/api/plans/${activeType}`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok || data.success === false) {
                throw new Error(data.message || 'Không thể lưu Kế hoạch');
            }

            setSuccess(data.message || 'Đã lưu Kế hoạch thành công!');
            await loadPlans(year);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể lưu Kế hoạch');
        } finally {
            setSaving(false);
        }
    }

    const matrix = currentMatrix();

    return (
        <div className="plans-page">
            <div className="plans-heading">
                <div>
                    <h1><i className="fa-solid fa-file-invoice-dollar"></i> NHẬP KẾ HOẠCH DOANH THU</h1>
                    <p>Nhập kế hoạch 12 tháng cho các Phòng/ban thuộc Khối Tiếp thị.</p>
                </div>

                <div className="plans-year-box">
                    <span>Năm Kế hoạch</span>
                    <select value={year} onChange={e => setYear(Number(e.target.value))} disabled={loading || saving}>
                        {years.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                </div>
            </div>

            {success && <div className="success-message"><i className="fa-solid fa-circle-check"></i>{success}</div>}
            {error && <div className="error-message"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}

            <div className="plans-tip">
                <i className="fa-solid fa-lightbulb"></i>
                <span><strong>Mẹo nhập nhanh:</strong> Copy cột hoặc vùng số liệu từ Excel → click ô bắt đầu → nhấn <strong>Ctrl + V</strong>.</span>
            </div>

            <div className="plans-tabs">
                <button className={activeType === 'SERVICE' ? 'service active' : 'service'} onClick={() => changeType('SERVICE')}>
                    <i className="fa-solid fa-wrench"></i> KẾ HOẠCH DỊCH VỤ GIA TĂNG
                </button>

                <button className={activeType === 'QAROMI' ? 'qaromi active' : 'qaromi'} onClick={() => changeType('QAROMI')}>
                    <i className="fa-solid fa-droplet"></i> KẾ HOẠCH NƯỚC QAROMI
                </button>
            </div>

            {loading ? (
                <div className="page-loading"><i className="fa-solid fa-spinner fa-spin"></i> Đang tải Kế hoạch...</div>
            ) : (
                <>
                    <div className={`plans-table-wrap ${activeType === 'SERVICE' ? 'service' : 'qaromi'}`}>
                        <table className="plans-table">
                            <thead>
                                <tr>
                                    <th className="plans-sticky-index">TT</th>
                                    <th className="plans-sticky-dept">Phòng/ban (Khối Tiếp thị)</th>
                                    {Array.from({ length: 12 }, (_, index) => <th key={index}>Tháng {index + 1}</th>)}
                                </tr>
                            </thead>

                            <tbody>
                                {departments.map((department, rowIndex) => (
                                    <tr key={department.id}>
                                        <td className="plans-sticky-index">{rowIndex + 1}</td>
                                        <td className="plans-sticky-dept">{department.name}</td>

                                        {Array.from({ length: 12 }, (_, monthIndex) => (
                                            <td key={monthIndex}>
                                                <input
                                                    className="plans-input"
                                                    value={matrix[department.id]?.[monthIndex] || ''}
                                                    placeholder="0"
                                                    inputMode="numeric"
                                                    data-row={rowIndex}
                                                    data-col={monthIndex}
                                                    onChange={e => updateCell(department.id, monthIndex, e.target.value)}
                                                    onFocus={handleFocus}
                                                    onBlur={e => handleBlur(department.id, monthIndex, e)}
                                                    onPaste={e => handlePaste(e, rowIndex, monthIndex)}
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="plans-save-row">
                        <button className={`plans-save-btn ${activeType === 'SERVICE' ? 'service' : 'qaromi'}`} onClick={savePlans} disabled={saving}>
                            {saving ? (
                                <><i className="fa-solid fa-spinner fa-spin"></i> ĐANG LƯU...</>
                            ) : (
                                <><i className="fa-solid fa-floppy-disk"></i> Lưu KH {activeType === 'SERVICE' ? 'Dịch vụ' : 'Qaromi'} năm {year}</>
                            )}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
