import { useEffect, useMemo, useState } from 'react';
import { exportXlsx } from '../publicExcel';
import { formatCurrency, formatDate, formatNumber } from '../utils';

type ReconTab = 'canhan' | 'phongban';

interface Employee {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string;
}

interface Department {
    id: number;
    name: string;
}

interface ReconDetail {
    ticketId: number;
    executionDate: string;
    delivererEmployeeId: number;
    delivererName: string;
    delivererDepartmentName: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    productName: string;
    productUnit: string;
    quantity: number;
    revenue: number;
    deliveryFee: number;
}

interface ReconResponse {
    success: boolean;
    message?: string;
    tab: ReconTab;
    fromDate: string;
    toDate: string;
    employeeId: number | null;
    departmentId: number | null;
    selectedName: string;
    hasSelection: boolean;
    employees: Employee[];
    departments: Department[];
    totals: {
        totalRevenue: number;
        totalDeliveryFee: number;
        totalQuantity: number;
        totalOrders: number;
    };
    details: ReconDetail[];
}

function normalizeText(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

function currentMonthRange() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const lastDay = new Date(year, month, 0).getDate();

    return {
        from: `${year}-${String(month).padStart(2, '0')}-01`,
        to: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    };
}

function initialTab(): ReconTab {
    const saved = localStorage.getItem('activeTabDelivery') || '';
    return saved.includes('phongban') ? 'phongban' : 'canhan';
}

export default function ReconPage() {
    const range = currentMonthRange();

    const [tab, setTab] = useState<ReconTab>(initialTab);
    const [fromDate, setFromDate] = useState(range.from);
    const [toDate, setToDate] = useState(range.to);

    const [employeeId, setEmployeeId] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [employeeSearch, setEmployeeSearch] = useState('');

    const [data, setData] = useState<ReconResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');

    const filteredEmployees = useMemo(() => {
        const employees = data?.employees || [];
        const keyword = normalizeText(employeeSearch.trim());

        if (!keyword) return employees;

        return employees.filter(employee =>
            normalizeText(
                `${employee.fullName} ${employee.departmentName}`
            ).includes(keyword)
        );
    }, [data, employeeSearch]);

    useEffect(() => {
        loadRecon(false);
    }, []);

    function changeTab(nextTab: ReconTab) {
        setTab(nextTab);
        localStorage.setItem(
            'activeTabDelivery',
            nextTab === 'canhan' ? '#tab-canhan' : '#tab-phongban'
        );
        setError('');
    }

    async function loadRecon(validateSelection = true) {
        if (fromDate > toDate) {
            setError('Từ ngày không được lớn hơn Đến ngày');
            return;
        }

        if (validateSelection) {
            if (tab === 'canhan' && !employeeId) {
                setError('Vui lòng chọn Nhân viên giao hàng');
                return;
            }

            if (tab === 'phongban' && !departmentId) {
                setError('Vui lòng chọn Phòng ban');
                return;
            }
        }

        setLoading(true);
        setError('');

        try {
            const params = new URLSearchParams({
                tab,
                fromDate,
                toDate
            });

            if (employeeId) params.set('employeeId', employeeId);
            if (departmentId) params.set('departmentId', departmentId);

            const response = await fetch(`/api/recon?${params.toString()}`, {
                credentials: 'include'
            });

            const result: ReconResponse = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể tải dữ liệu đối soát');
            }

            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu đối soát');
        } finally {
            setLoading(false);
        }
    }


    async function exportExcel() {
        if (!data?.hasSelection) return;

        setExcelBusy(true);
        setError('');

        try {
            await exportXlsx(
                `Doi_Soat_Van_Chuyen_${tab === 'canhan' ? 'Ca_Nhan' : 'Phong_Ban'}_${data.fromDate}_${data.toDate}.xlsx`,
                [
                    {
                        name: 'Tổng hợp',
                        title: `ĐỐI SOÁT VẬN CHUYỂN - ${data.selectedName || 'Chưa xác định'}`,
                        headers: [
                            'Đối tượng',
                            'Hình thức',
                            'Từ ngày',
                            'Đến ngày',
                            'Tổng doanh thu',
                            'Tổng phí vận chuyển',
                            'Tổng sản phẩm',
                            'Số Ticket'
                        ],
                        widths: [32, 18, 15, 15, 22, 22, 18, 16],
                        rows: [[
                            data.selectedName || '-',
                            tab === 'canhan' ? 'Cá nhân' : 'Phòng ban',
                            formatDate(data.fromDate),
                            formatDate(data.toDate),
                            data.totals.totalRevenue,
                            data.totals.totalDeliveryFee,
                            data.totals.totalQuantity,
                            data.totals.totalOrders
                        ]],
                        currencyColumns: [5, 6]
                    },
                    {
                        name: 'Chi tiết vận chuyển',
                        title: `CHI TIẾT VẬN CHUYỂN - ${data.selectedName || 'Chưa xác định'} - ${formatDate(data.fromDate)} đến ${formatDate(data.toDate)}`,
                        headers: [
                            'STT',
                            'Ngày giao',
                            'Nhân viên giao',
                            'Đơn vị nhân viên',
                            'Khách hàng',
                            'SĐT',
                            'Địa chỉ',
                            'Sản phẩm',
                            'Số lượng',
                            'ĐVT',
                            'Doanh thu đơn',
                            'Phí vận chuyển'
                        ],
                        widths: [7, 15, 28, 28, 28, 16, 38, 35, 12, 12, 20, 20],
                        rows: data.details.map((row, index) => [
                            index + 1,
                            formatDate(row.executionDate),
                            row.delivererName,
                            row.delivererDepartmentName || '',
                            row.customerName,
                            row.customerPhone || '',
                            row.customerAddress || '',
                            row.productName,
                            row.quantity,
                            row.productUnit,
                            row.revenue,
                            row.deliveryFee
                        ]),
                        currencyColumns: [11, 12]
                    }
                ]
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xuất Excel');
        } finally {
            setExcelBusy(false);
        }
    }

    return (
        <div className="recon-page">
            <div className="report-page-heading">
                <div>
                    <h1>
                        <i className="fa-solid fa-file-invoice-dollar"></i>
                        ĐỐI SOÁT VẬN CHUYỂN
                    </h1>
                    <p>Đối soát doanh thu Qaromi và phí vận chuyển theo người giao / phòng ban</p>
                </div>

                <button
                    className="report-excel-btn report-heading-export"
                    onClick={exportExcel}
                    disabled={!data?.hasSelection || excelBusy}
                >
                    <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i>
                    {excelBusy ? 'Đang xuất...' : 'Xuất Excel .xlsx - 2 Sheet'}
                </button>
            </div>

            <div className="recon-tabs">
                <button
                    type="button"
                    className={tab === 'canhan' ? 'active individual' : ''}
                    onClick={() => changeTab('canhan')}
                >
                    <i className="fa-solid fa-user"></i>
                    Đối soát Cá nhân
                </button>

                <button
                    type="button"
                    className={tab === 'phongban' ? 'active department' : ''}
                    onClick={() => changeTab('phongban')}
                >
                    <i className="fa-solid fa-building"></i>
                    Đối soát Phòng ban
                </button>
            </div>

            <section className="recon-filter-panel">
                <div className="recon-target-box">
                    {tab === 'canhan' ? (
                        <>
                            <label className="recon-target-label individual">
                                <i className="fa-solid fa-magnifying-glass"></i>
                                Tìm Nhân viên giao
                            </label>

                            <input
                                type="text"
                                className="recon-search-input"
                                value={employeeSearch}
                                onChange={e => setEmployeeSearch(e.target.value)}
                                placeholder="Gõ tên nhân viên hoặc phòng ban..."
                            />

                            <div className="recon-employee-list">
                                {filteredEmployees.map(employee => (
                                    <label
                                        key={employee.id}
                                        className={`recon-employee-item ${
                                            employeeId === String(employee.id) ? 'selected' : ''
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="reconEmployee"
                                            value={employee.id}
                                            checked={employeeId === String(employee.id)}
                                            onChange={() => setEmployeeId(String(employee.id))}
                                        />

                                        <span>
                                            <strong>{employee.fullName}</strong>
                                            <small>{employee.departmentName || 'Không rõ phòng ban'}</small>
                                        </span>
                                    </label>
                                ))}

                                {filteredEmployees.length === 0 && (
                                    <div className="recon-no-employee">
                                        Không tìm thấy nhân viên phù hợp
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            <label className="recon-target-label department">
                                <i className="fa-solid fa-building"></i>
                                Chọn Phòng ban Tiếp thị
                            </label>

                            <select
                                className="recon-department-select"
                                value={departmentId}
                                onChange={e => setDepartmentId(e.target.value)}
                            >
                                <option value="">-- Chọn phòng ban --</option>

                                {(data?.departments || []).map(department => (
                                    <option key={department.id} value={department.id}>
                                        {department.name}
                                    </option>
                                ))}
                            </select>
                        </>
                    )}
                </div>

                <div className="recon-date-box">
                    <div className="recon-date-field">
                        <label>Từ ngày</label>
                        <input
                            type="date"
                            value={fromDate}
                            onChange={e => setFromDate(e.target.value)}
                        />
                    </div>

                    <div className="recon-date-field">
                        <label>Đến ngày</label>
                        <input
                            type="date"
                            value={toDate}
                            onChange={e => setToDate(e.target.value)}
                        />
                    </div>

                    <button
                        type="button"
                        className="recon-filter-button"
                        onClick={() => loadRecon(true)}
                        disabled={loading}
                    >
                        {loading ? (
                            <>
                                <i className="fa-solid fa-spinner fa-spin"></i>
                                Đang tải
                            </>
                        ) : (
                            <>
                                <i className="fa-solid fa-magnifying-glass"></i>
                                Lọc Báo Cáo
                            </>
                        )}
                    </button>
                </div>
            </section>

            {error && (
                <div className="error-message">
                    <i className="fa-solid fa-triangle-exclamation"></i>
                    {error}
                </div>
            )}

            {loading && !data ? (
                <div className="page-loading">
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Đang tải dữ liệu đối soát...
                </div>
            ) : data?.hasSelection ? (
                <>
                    <div className="recon-selection-title">
                        <i className={
                            tab === 'canhan'
                                ? 'fa-solid fa-user-check'
                                : 'fa-solid fa-building-circle-check'
                        }></i>
                        {tab === 'canhan' ? 'Nhân viên: ' : 'Phòng ban: '}
                        <strong>{data.selectedName || '-'}</strong>
                        <span>
                            {formatDate(data.fromDate)} — {formatDate(data.toDate)}
                        </span>
                    </div>

                    <div className="recon-summary-grid">
                        <div className="recon-summary-card revenue">
                            <div className="recon-summary-icon">
                                <i className="fa-solid fa-sack-dollar"></i>
                            </div>
                            <div>
                                <span>Tổng Doanh Thu Hàng đã vận chuyển</span>
                                <strong>{formatCurrency(data.totals.totalRevenue)}</strong>
                            </div>
                        </div>

                        <div className="recon-summary-card fee">
                            <div className="recon-summary-icon">
                                <i className="fa-solid fa-truck-fast"></i>
                            </div>
                            <div>
                                <span>Tổng Phí Vận Chuyển Nhận Được</span>
                                <strong>{formatCurrency(data.totals.totalDeliveryFee)}</strong>
                            </div>
                        </div>

                        <div className="recon-summary-card quantity">
                            <div className="recon-summary-icon">
                                <i className="fa-solid fa-bottle-water"></i>
                            </div>
                            <div>
                                <span>Tổng sản phẩm đã giao</span>
                                <strong>{formatNumber(data.totals.totalQuantity)} SP</strong>
                            </div>
                        </div>

                        <div className="recon-summary-card orders">
                            <div className="recon-summary-icon">
                                <i className="fa-solid fa-receipt"></i>
                            </div>
                            <div>
                                <span>Số Ticket vận chuyển</span>
                                <strong>{formatNumber(data.totals.totalOrders)} Ticket</strong>
                            </div>
                        </div>
                    </div>

                    <section className="recon-data-panel">
                        <div className="recon-data-header">
                            <strong>
                                <i className="fa-solid fa-list-check"></i>
                                Chi tiết vận chuyển
                            </strong>
                            <span>{data.details.length} dòng dữ liệu</span>
                        </div>

                        <div className="recon-table-wrap">
                            <table className="recon-table">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>Ngày Giao</th>
                                        <th>Nhân viên Giao</th>
                                        <th>Khách hàng / SĐT</th>
                                        <th>Sản phẩm (SL)</th>
                                        <th>Doanh thu Đơn</th>
                                        <th>Phí VC</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {data.details.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="recon-empty">
                                                Không phát sinh vận chuyển trong kỳ lọc.
                                            </td>
                                        </tr>
                                    ) : data.details.map((row, index) => (
                                        <tr key={row.ticketId}>
                                            <td data-label="STT" className="center muted">
                                                {index + 1}
                                            </td>

                                            <td data-label="Ngày Giao" className="strong">
                                                {formatDate(row.executionDate)}
                                            </td>

                                            <td data-label="Nhân viên Giao">
                                                <strong className="recon-deliverer">
                                                    {row.delivererName}
                                                </strong>
                                                {row.delivererDepartmentName && (
                                                    <small>{row.delivererDepartmentName}</small>
                                                )}
                                            </td>

                                            <td data-label="Khách / SĐT">
                                                <strong>{row.customerName}</strong>
                                                <small>
                                                    <i className="fa-solid fa-phone"></i>
                                                    {' '}{row.customerPhone || 'Không rõ'}
                                                </small>
                                            </td>

                                            <td data-label="Sản phẩm (SL)">
                                                <strong className="recon-product">
                                                    {row.productName}
                                                </strong>
                                                <span className="recon-qty-badge">
                                                    SL: {formatNumber(row.quantity)} {row.productUnit}
                                                </span>
                                            </td>

                                            <td data-label="Doanh thu Đơn" className="money revenue">
                                                {formatCurrency(row.revenue)}
                                            </td>

                                            <td data-label="Phí VC" className="money fee">
                                                {formatCurrency(row.deliveryFee)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            ) : (
                <div className="recon-empty-state">
                    <i className="fa-solid fa-arrow-up"></i>
                    <h3>Vui lòng chọn Đối tượng và Khoảng thời gian để tra cứu</h3>
                    <p>
                        {tab === 'canhan'
                            ? 'Tìm và chọn một nhân viên giao hàng ở phía trên.'
                            : 'Chọn một phòng ban tiếp thị ở phía trên.'}
                    </p>
                </div>
            )}
        </div>
    );
}
