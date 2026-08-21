import { useEffect, useState } from 'react';
import { exportXlsx } from '../publicExcel';
import { formatNumber } from '../utils';

interface MovementRow {
    departmentId: number;
    departmentName: string;
    planService: number;
    planQaromi: number;
    planTotal: number;
    actualService: number;
    actualQaromi: number;
    actualTotal: number;
    percentService: number;
    percentQaromi: number;
    percentTotal: number;
}

interface MovementResponse {
    success: boolean;
    message?: string;
    month: number;
    year: number;
    rows: MovementRow[];
    totals: Omit<MovementRow, 'departmentId' | 'departmentName'>;
}

function money(value: number) {
    return value > 0 ? `${formatNumber(value)} đ` : '-';
}

function pct(value: number, force = false) {
    return value > 0 || force
        ? `${value.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
        : '-';
}

export default function ReportMovementPage() {
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [data, setData] = useState<MovementResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [excelBusy, setExcelBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        loadReport();
    }, []);

    async function loadReport() {
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`/api/reports/movement?month=${month}&year=${year}`, {
                credentials: 'include'
            });
            const result: MovementResponse = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể tải Báo cáo vận động');
            }

            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải Báo cáo vận động');
        } finally {
            setLoading(false);
        }
    }


    async function exportExcel() {
        if (!data) return;

        setExcelBusy(true);
        setError('');

        try {
            const rows: Array<Array<string | number | null>> = data.rows.map((row, index) => [
                index + 1,
                row.departmentName,
                row.planService,
                row.planQaromi,
                row.planTotal,
                row.actualService,
                `${row.percentService.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`,
                row.actualQaromi,
                `${row.percentQaromi.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`,
                row.actualTotal,
                `${row.percentTotal.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
            ]);

            rows.push([
                '',
                'TỔNG CỘNG',
                data.totals.planService,
                data.totals.planQaromi,
                data.totals.planTotal,
                data.totals.actualService,
                `${data.totals.percentService.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`,
                data.totals.actualQaromi,
                `${data.totals.percentQaromi.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`,
                data.totals.actualTotal,
                `${data.totals.percentTotal.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
            ]);

            await exportXlsx(
                `Bao_Cao_Van_Dong_${String(data.month).padStart(2, '0')}_${data.year}.xlsx`,
                [{
                    name: 'Báo cáo vận động',
                    title: `BÁO CÁO KẾT QUẢ THỰC HIỆN DVGT & QAROMI - THÁNG ${String(data.month).padStart(2, '0')}/${data.year}`,
                    headers: [
                        'TT',
                        'Phòng / ban',
                        'Kế hoạch DVGT',
                        'Kế hoạch Qaromi',
                        'Tổng kế hoạch',
                        'Thực hiện DVGT',
                        'Tỷ lệ DVGT',
                        'Thực hiện Qaromi',
                        'Tỷ lệ Qaromi',
                        'Tổng thực hiện',
                        'Tỷ lệ thực hiện'
                    ],
                    widths: [7, 30, 18, 18, 18, 18, 14, 18, 14, 18, 14],
                    rows,
                    currencyColumns: [3, 4, 5, 6, 8, 10]
                }]
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể xuất Excel');
        } finally {
            setExcelBusy(false);
        }
    }

    return (
        <div className="movement-page">
            <div className="report-page-heading">
                <div>
                    <h1><i className="fa-solid fa-chart-line"></i> BÁO CÁO SO VỚI KẾ HOẠCH</h1>
                    <p>Theo dõi kết quả vận động DVGT & Qaromi theo đơn vị giới thiệu</p>
                </div>

                <div className="report-filter-inline">
                    <label>Tháng</label>
                    <select value={month} onChange={e => setMonth(Number(e.target.value))}>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                            <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                        ))}
                    </select>

                    <label>Năm</label>
                    <input
                        type="number"
                        min="2000"
                        max="2100"
                        value={year}
                        onChange={e => setYear(Number(e.target.value))}
                    />

                    <button className="report-filter-btn" onClick={loadReport}>
                        <i className="fa-solid fa-filter"></i> Lọc
                    </button>

                    <button className="report-excel-btn" onClick={exportExcel} disabled={!data || excelBusy}>
                        <i className={excelBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-file-excel'}></i>
                        {excelBusy ? 'Đang xuất...' : 'Xuất Excel .xlsx'}
                    </button>
                </div>
            </div>

            {error && <div className="error-message">{error}</div>}

            {loading ? (
                <div className="page-loading">
                    <i className="fa-solid fa-spinner fa-spin"></i> Đang tải báo cáo...
                </div>
            ) : data && (
                <>
                    <div className="report-title-print">
                        BÁO CÁO KẾT QUẢ THỰC HIỆN DỊCH VỤ GIA TĂNG & QAROMI<br />
                        THÁNG {String(data.month).padStart(2, '0')} NĂM {data.year}
                    </div>

                    <div className="movement-table-wrap">
                        <table id="movement-report-table" className="movement-table">
                            <thead>
                                <tr>
                                    <th rowSpan={3} className="report-sticky-index neutral">TT</th>
                                    <th rowSpan={3} className="report-sticky-dept neutral">Phòng/ban</th>
                                    <th colSpan={3} className="movement-plan-head">KẾ HOẠCH</th>
                                    <th colSpan={6} className="movement-total-head">THỰC HIỆN</th>
                                </tr>
                                <tr>
                                    <th rowSpan={2} className="movement-plan-sub">Kế hoạch<br />DVGT</th>
                                    <th rowSpan={2} className="movement-plan-sub">Kế hoạch<br />Qaromi</th>
                                    <th rowSpan={2} className="movement-plan-sub">Tổng kế<br />hoạch</th>
                                    <th colSpan={2} className="movement-service-head">Dịch vụ gia tăng</th>
                                    <th colSpan={2} className="movement-qaromi-head">Thương mại Qaromi</th>
                                    <th rowSpan={2} className="movement-total-head">Tổng DVGT &<br />Qaromi</th>
                                    <th rowSpan={2} className="movement-total-head">Tỷ lệ<br />thực hiện</th>
                                </tr>
                                <tr>
                                    <th className="movement-service-sub">Thực hiện</th>
                                    <th className="movement-service-sub">Tỷ lệ</th>
                                    <th className="movement-qaromi-sub">Thực hiện</th>
                                    <th className="movement-qaromi-sub">Tỷ lệ</th>
                                </tr>
                            </thead>

                            <tbody>
                                {data.rows.map((row, index) => (
                                    <tr key={row.departmentId}>
                                        <td className="report-sticky-index">{index + 1}</td>
                                        <td className="report-sticky-dept">{row.departmentName}</td>
                                        <td className="num">{money(row.planService)}</td>
                                        <td className="num">{money(row.planQaromi)}</td>
                                        <td className="num strong">{money(row.planTotal)}</td>
                                        <td className="num">{money(row.actualService)}</td>
                                        <td className="percent">{pct(row.percentService)}</td>
                                        <td className="num">{money(row.actualQaromi)}</td>
                                        <td className="percent">{pct(row.percentQaromi)}</td>
                                        <td className="num strong">{money(row.actualTotal)}</td>
                                        <td className="percent total-percent">{pct(row.percentTotal)}</td>
                                    </tr>
                                ))}

                                <tr className="report-grand-total">
                                    <td className="report-sticky-index"></td>
                                    <td className="report-sticky-dept center">TỔNG CỘNG</td>
                                    <td className="num">{formatNumber(data.totals.planService)} đ</td>
                                    <td className="num">{formatNumber(data.totals.planQaromi)} đ</td>
                                    <td className="num">{formatNumber(data.totals.planTotal)} đ</td>
                                    <td className="num">{formatNumber(data.totals.actualService)} đ</td>
                                    <td className="percent">{pct(data.totals.percentService, true)}</td>
                                    <td className="num">{formatNumber(data.totals.actualQaromi)} đ</td>
                                    <td className="percent">{pct(data.totals.percentQaromi, true)}</td>
                                    <td className="num">{formatNumber(data.totals.actualTotal)} đ</td>
                                    <td className="percent total-percent">{pct(data.totals.percentTotal, true)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}
