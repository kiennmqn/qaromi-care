import { useEffect, useState } from 'react';
import { exportXlsx } from '../publicExcel';
import { formatNumber } from '../utils';

type FilterType = 'month' | 'quarter' | 'custom';
type ReportTab = 'summary' | 'service' | 'qaromi';

interface ItemDef {
    id: number;
    name: string;
}

interface ItemStat {
    qty: number;
    rev: number;
}

interface UnitRow {
    departmentId: number;
    departmentName: string;
    serviceQty: number;
    serviceRevenue: number;
    qaromiQty: number;
    qaromiRevenue: number;
    totalRevenue: number;
    services: Record<string, ItemStat>;
    products: Record<string, ItemStat>;
}

interface UnitsResponse {
    success: boolean;
    message?: string;
    filterType: FilterType;
    fromDate: string;
    toDate: string;
    periodLabel: string;
    services: ItemDef[];
    products: ItemDef[];
    rows: UnitRow[];
    totals: {
        serviceQty: number;
        serviceRevenue: number;
        qaromiQty: number;
        qaromiRevenue: number;
        totalRevenue: number;
        services: Record<string, ItemStat>;
        products: Record<string, ItemStat>;
    };
}

function money(value: number) {
    return `${formatNumber(value)} đ`;
}

export default function ReportUnitsPage() {
    const now = new Date();
    const [filterType, setFilterType] = useState<FilterType>('month');
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [quarter, setQuarter] = useState(Math.ceil((now.getMonth() + 1) / 3));
    const [fromDate, setFromDate] = useState(
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
    );
    const [toDate, setToDate] = useState(
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, '0')}`
    );

    const [tab, setTab] = useState<ReportTab>('summary');
    const [data, setData] = useState<UnitsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        loadReport();
    }, []);

    function buildQuery() {
        const params = new URLSearchParams({ filterType });

        if (filterType === 'month') {
            params.set('month', String(month));
            params.set('year', String(year));
        } else if (filterType === 'quarter') {
            params.set('quarter', String(quarter));
            params.set('year', String(year));
        } else {
            params.set('fromDate', fromDate);
            params.set('toDate', toDate);
        }

        return params.toString();
    }

    async function loadReport() {
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`/api/reports/units?${buildQuery()}`, {
                credentials: 'include'
            });
            const result: UnitsResponse = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể tải Báo cáo thực hiện');
            }

            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải Báo cáo thực hiện');
        } finally {
            setLoading(false);
        }
    }


    async function exportExcel() {
        if (!data) return;

        setExcelBusy(true);
        setError('');

        try {
            const summaryRows: Array<Array<string | number | null>> = data.rows.map((row, index) => [
                index + 1,
                row.departmentName,
                row.serviceQty,
                row.serviceRevenue,
                row.qaromiQty,
                row.qaromiRevenue,
                row.totalRevenue
            ]);

            summaryRows.push([
                '',
                'TỔNG CỘNG',
                data.totals.serviceQty,
                data.totals.serviceRevenue,
                data.totals.qaromiQty,
                data.totals.qaromiRevenue,
                data.totals.totalRevenue
            ]);

            const serviceHeaders = [
                'TT',
                'Đơn vị thực hiện',
                ...data.services.map(service => `SL/Khách - ${service.name}`),
                'Tổng SL/Khách',
                ...data.services.map(service => `Doanh thu - ${service.name}`),
                'Tổng doanh thu'
            ];

            const serviceRows: Array<Array<string | number | null>> = data.rows.map((row, index) => [
                index + 1,
                row.departmentName,
                ...data.services.map(service => row.services[String(service.id)]?.qty || 0),
                row.serviceQty,
                ...data.services.map(service => row.services[String(service.id)]?.rev || 0),
                row.serviceRevenue
            ]);

            serviceRows.push([
                '',
                'TỔNG CỘNG',
                ...data.services.map(service => data.totals.services[String(service.id)]?.qty || 0),
                data.totals.serviceQty,
                ...data.services.map(service => data.totals.services[String(service.id)]?.rev || 0),
                data.totals.serviceRevenue
            ]);

            const serviceRevenueStart = 2 + data.services.length + 1 + 1;
            const serviceCurrencyColumns = Array.from(
                { length: data.services.length + 1 },
                (_, index) => serviceRevenueStart + index
            );

            const qaromiHeaders = [
                'TT',
                'Đơn vị thực hiện',
                ...data.products.map(product => `SL - ${product.name}`),
                'Tổng sản phẩm',
                ...data.products.map(product => `Doanh thu - ${product.name}`),
                'Tổng doanh thu'
            ];

            const qaromiRows: Array<Array<string | number | null>> = data.rows.map((row, index) => [
                index + 1,
                row.departmentName,
                ...data.products.map(product => row.products[String(product.id)]?.qty || 0),
                row.qaromiQty,
                ...data.products.map(product => row.products[String(product.id)]?.rev || 0),
                row.qaromiRevenue
            ]);

            qaromiRows.push([
                '',
                'TỔNG CỘNG',
                ...data.products.map(product => data.totals.products[String(product.id)]?.qty || 0),
                data.totals.qaromiQty,
                ...data.products.map(product => data.totals.products[String(product.id)]?.rev || 0),
                data.totals.qaromiRevenue
            ]);

            const qaromiRevenueStart = 2 + data.products.length + 1 + 1;
            const qaromiCurrencyColumns = Array.from(
                { length: data.products.length + 1 },
                (_, index) => qaromiRevenueStart + index
            );

            await exportXlsx(
                `Bao_Cao_Thuc_Hien_${data.fromDate}_${data.toDate}.xlsx`,
                [
                    {
                        name: 'Tổng hợp',
                        title: `BÁO CÁO TỔNG HỢP THEO ĐƠN VỊ THỰC HIỆN - ${data.periodLabel}`,
                        headers: ['STT', 'Đơn vị thực hiện', 'SL/Khách DVGT', 'Doanh thu DVGT', 'SL Qaromi', 'Doanh thu Qaromi', 'Tổng doanh thu'],
                        widths: [7, 30, 16, 20, 16, 20, 20],
                        rows: summaryRows,
                        currencyColumns: [4, 6, 7]
                    },
                    {
                        name: 'Chi tiết DVGT',
                        title: `CHI TIẾT DỊCH VỤ GIA TĂNG - ${data.periodLabel}`,
                        headers: serviceHeaders,
                        widths: [
                            7,
                            30,
                            ...data.services.map(() => 18),
                            16,
                            ...data.services.map(() => 21),
                            21
                        ],
                        rows: serviceRows,
                        currencyColumns: serviceCurrencyColumns
                    },
                    {
                        name: 'Chi tiết Qaromi',
                        title: `CHI TIẾT NƯỚC QAROMI - ${data.periodLabel}`,
                        headers: qaromiHeaders,
                        widths: [
                            7,
                            30,
                            ...data.products.map(() => 18),
                            16,
                            ...data.products.map(() => 21),
                            21
                        ],
                        rows: qaromiRows,
                        currencyColumns: qaromiCurrencyColumns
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
        <div className="units-report-page">
            <div className="report-page-heading">
                <div>
                    <h1><i className="fa-solid fa-table-list"></i> BÁO CÁO TỔNG HỢP THEO ĐƠN VỊ THỰC HIỆN</h1>
                    <p>Thống kê số lượng và doanh thu DVGT / Qaromi theo đơn vị thực hiện</p>
                </div>

                <button
                    className="report-excel-btn report-heading-export"
                    onClick={exportExcel}
                    disabled={!data || excelBusy}
                >
                    <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i>
                    {excelBusy ? 'Đang xuất...' : 'Xuất Excel .xlsx - 3 Sheet'}
                </button>
            </div>

            <section className="units-filter-panel">
                <div className="units-filter-types">
                    <button
                        className={filterType === 'month' ? 'active month' : ''}
                        onClick={() => setFilterType('month')}
                    >
                        Theo Tháng
                    </button>
                    <button
                        className={filterType === 'quarter' ? 'active quarter' : ''}
                        onClick={() => setFilterType('quarter')}
                    >
                        Theo Quý
                    </button>
                    <button
                        className={filterType === 'custom' ? 'active custom' : ''}
                        onClick={() => setFilterType('custom')}
                    >
                        Tùy chọn
                    </button>
                </div>

                <div className="units-filter-fields">
                    {filterType === 'month' && (
                        <>
                            <label>Tháng</label>
                            <select value={month} onChange={e => setMonth(Number(e.target.value))}>
                                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                            </select>
                            <label>Năm</label>
                            <input type="number" value={year} onChange={e => setYear(Number(e.target.value))} />
                        </>
                    )}

                    {filterType === 'quarter' && (
                        <>
                            <label>Quý</label>
                            <select value={quarter} onChange={e => setQuarter(Number(e.target.value))}>
                                <option value={1}>I</option>
                                <option value={2}>II</option>
                                <option value={3}>III</option>
                                <option value={4}>IV</option>
                            </select>
                            <label>Năm</label>
                            <input type="number" value={year} onChange={e => setYear(Number(e.target.value))} />
                        </>
                    )}

                    {filterType === 'custom' && (
                        <>
                            <label>Từ ngày</label>
                            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
                            <label>Đến</label>
                            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} />
                        </>
                    )}

                    <button className="report-filter-btn" onClick={loadReport}>
                        <i className="fa-solid fa-filter"></i> Lọc
                    </button>
                </div>
            </section>

            {error && <div className="error-message">{error}</div>}

            {loading ? (
                <div className="page-loading">
                    <i className="fa-solid fa-spinner fa-spin"></i> Đang tải báo cáo...
                </div>
            ) : data && (
                <>
                    <div className="report-period-badge">
                        <i className="fa-regular fa-calendar-days"></i>
                        Dữ liệu: {data.periodLabel}
                    </div>

                    <div className="units-report-tabs">
                        <button className={tab === 'summary' ? 'active summary' : ''} onClick={() => setTab('summary')}>
                            📊 1. TỔNG HỢP CHUNG
                        </button>
                        <button className={tab === 'service' ? 'active service' : ''} onClick={() => setTab('service')}>
                            🔧 2. DỊCH VỤ GIA TĂNG
                        </button>
                        <button className={tab === 'qaromi' ? 'active qaromi' : ''} onClick={() => setTab('qaromi')}>
                            💧 3. NƯỚC QAROMI
                        </button>
                    </div>

                    {tab === 'summary' && (
                        <section>

                            <div className="units-table-wrap">
                                <table id="units-summary-table" className="units-table summary">
                                    <thead>
                                        <tr>
                                            <th className="units-sticky-index">STT</th>
                                            <th className="units-sticky-dept">Đơn vị thực hiện</th>
                                            <th>KH Dịch vụ<br />Gia tăng</th>
                                            <th>Doanh thu<br />Dịch vụ Gia tăng</th>
                                            <th>Số lượng<br />Qaromi</th>
                                            <th>Doanh thu<br />Qaromi</th>
                                            <th>TỔNG DOANH THU</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.rows.map((row, index) => (
                                            <tr key={row.departmentId}>
                                                <td className="units-sticky-index">{index + 1}</td>
                                                <td className="units-sticky-dept">{row.departmentName}</td>
                                                <td className="center strong">{formatNumber(row.serviceQty)}</td>
                                                <td className="num service-color">{money(row.serviceRevenue)}</td>
                                                <td className="center strong">{formatNumber(row.qaromiQty)}</td>
                                                <td className="num qaromi-color">{money(row.qaromiRevenue)}</td>
                                                <td className="num total-color">{money(row.totalRevenue)}</td>
                                            </tr>
                                        ))}
                                        <tr className="units-grand-total">
                                            <td className="units-sticky-index"></td>
                                            <td className="units-sticky-dept center">TỔNG CỘNG</td>
                                            <td className="center">{formatNumber(data.totals.serviceQty)}</td>
                                            <td className="num service-color">{money(data.totals.serviceRevenue)}</td>
                                            <td className="center">{formatNumber(data.totals.qaromiQty)}</td>
                                            <td className="num qaromi-color">{money(data.totals.qaromiRevenue)}</td>
                                            <td className="num total-color">{money(data.totals.totalRevenue)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {tab === 'service' && (
                        <section>

                            <div className="units-table-wrap">
                                <table id="units-service-table" className="units-table detail">
                                    <thead>
                                        <tr>
                                            <th rowSpan={2} className="units-sticky-index">TT</th>
                                            <th rowSpan={2} className="units-sticky-dept">Đơn vị thực hiện</th>
                                            <th colSpan={data.services.length + 1} className="units-qty-head">Hộ Khách hàng</th>
                                            <th colSpan={data.services.length + 1} className="units-service-rev-head">Doanh thu</th>
                                        </tr>
                                        <tr>
                                            {data.services.map(service => (
                                                <th key={`qty-${service.id}`} className="units-sub-qty">{service.name}</th>
                                            ))}
                                            <th className="units-sub-qty total-color">Tổng cộng</th>
                                            {data.services.map(service => (
                                                <th key={`rev-${service.id}`} className="units-sub-rev">{service.name}</th>
                                            ))}
                                            <th className="units-sub-rev total-color">Tổng cộng</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.rows.map((row, index) => (
                                            <tr key={row.departmentId}>
                                                <td className="units-sticky-index">{index + 1}</td>
                                                <td className="units-sticky-dept">{row.departmentName}</td>
                                                {data.services.map(service => (
                                                    <td key={`q-${service.id}`} className="center strong">
                                                        {formatNumber(row.services[String(service.id)]?.qty || 0)}
                                                    </td>
                                                ))}
                                                <td className="center total-color">{formatNumber(row.serviceQty)}</td>
                                                {data.services.map(service => (
                                                    <td key={`r-${service.id}`} className="num">
                                                        {money(row.services[String(service.id)]?.rev || 0)}
                                                    </td>
                                                ))}
                                                <td className="num total-color">{money(row.serviceRevenue)}</td>
                                            </tr>
                                        ))}

                                        <tr className="units-grand-total">
                                            <td className="units-sticky-index"></td>
                                            <td className="units-sticky-dept center">TỔNG CỘNG</td>
                                            {data.services.map(service => (
                                                <td key={`tq-${service.id}`} className="center">
                                                    {formatNumber(data.totals.services[String(service.id)]?.qty || 0)}
                                                </td>
                                            ))}
                                            <td className="center total-color">{formatNumber(data.totals.serviceQty)}</td>
                                            {data.services.map(service => (
                                                <td key={`tr-${service.id}`} className="num service-color">
                                                    {money(data.totals.services[String(service.id)]?.rev || 0)}
                                                </td>
                                            ))}
                                            <td className="num total-color">{money(data.totals.serviceRevenue)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {tab === 'qaromi' && (
                        <section>

                            <div className="units-table-wrap">
                                <table id="units-qaromi-table" className="units-table detail">
                                    <thead>
                                        <tr>
                                            <th rowSpan={2} className="units-sticky-index">TT</th>
                                            <th rowSpan={2} className="units-sticky-dept">Đơn vị thực hiện</th>
                                            <th colSpan={data.products.length + 1} className="units-qty-head">Sản phẩm</th>
                                            <th colSpan={data.products.length + 1} className="units-qaromi-rev-head">Doanh thu</th>
                                        </tr>
                                        <tr>
                                            {data.products.map(product => (
                                                <th key={`qty-${product.id}`} className="units-sub-qty">{product.name}</th>
                                            ))}
                                            <th className="units-sub-qty total-color">Tổng cộng</th>
                                            {data.products.map(product => (
                                                <th key={`rev-${product.id}`} className="units-sub-rev">{product.name}</th>
                                            ))}
                                            <th className="units-sub-rev total-color">Tổng cộng</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.rows.map((row, index) => (
                                            <tr key={row.departmentId}>
                                                <td className="units-sticky-index">{index + 1}</td>
                                                <td className="units-sticky-dept">{row.departmentName}</td>
                                                {data.products.map(product => (
                                                    <td key={`q-${product.id}`} className="center strong">
                                                        {formatNumber(row.products[String(product.id)]?.qty || 0)}
                                                    </td>
                                                ))}
                                                <td className="center total-color">{formatNumber(row.qaromiQty)}</td>
                                                {data.products.map(product => (
                                                    <td key={`r-${product.id}`} className="num">
                                                        {money(row.products[String(product.id)]?.rev || 0)}
                                                    </td>
                                                ))}
                                                <td className="num total-color">{money(row.qaromiRevenue)}</td>
                                            </tr>
                                        ))}

                                        <tr className="units-grand-total">
                                            <td className="units-sticky-index"></td>
                                            <td className="units-sticky-dept center">TỔNG CỘNG</td>
                                            {data.products.map(product => (
                                                <td key={`tq-${product.id}`} className="center">
                                                    {formatNumber(data.totals.products[String(product.id)]?.qty || 0)}
                                                </td>
                                            ))}
                                            <td className="center total-color">{formatNumber(data.totals.qaromiQty)}</td>
                                            {data.products.map(product => (
                                                <td key={`tr-${product.id}`} className="num qaromi-color">
                                                    {money(data.totals.products[String(product.id)]?.rev || 0)}
                                                </td>
                                            ))}
                                            <td className="num total-color">{money(data.totals.qaromiRevenue)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
