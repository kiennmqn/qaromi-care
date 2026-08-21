import { useEffect, useState } from 'react';

import type { DashboardResponse } from '../types';
import { formatCurrency, formatDate, formatNumber, getStatusClass, getStatusLabel } from '../utils';

interface Props {
    onOpenTickets: () => void;
}

function StatCard(props: {
    className: string;
    title: string;
    value: string;
    unit?: string;
    footer: React.ReactNode;
}) {
    return (
        <article className={`dashboard-stat-card ${props.className}`}>
            <div className="dashboard-stat-title">{props.title}</div>

            <div className="dashboard-stat-number">
                {props.value}
                {props.unit && <span>{props.unit}</span>}
            </div>

            <div className="dashboard-stat-footer">
                {props.footer}
            </div>
        </article>
    );
}

export default function DashboardPage({ onOpenTickets }: Props) {
    const [data, setData] = useState<DashboardResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [overdue, setOverdue] = useState<Array<{ticketId:number;customerName:string;executorName:string;kind:string}>>([]);

    const now = new Date();
    const yearLabel = now.getFullYear();
    const monthLabel = `${String(now.getMonth() + 1).padStart(2, '0')}/${yearLabel}`;

    useEffect(() => {
        loadDashboard();
        fetch('/api/operations/overdue',{credentials:'include'}).then(r=>r.json()).then(r=>setOverdue(r.alerts||[])).catch(()=>setOverdue([]));
    }, []);

    async function loadDashboard() {
        setLoading(true);
        setError('');

        try {
            const response = await fetch('/api/dashboard', { credentials: 'include' });
            const result: DashboardResponse = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể tải Dashboard');
            }

            setData(result);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể tải Dashboard');
        } finally {
            setLoading(false);
        }
    }

    const year = data?.stats?.year;
    const month = data?.stats?.month;
    const tickets = data?.recentTickets || [];
    const monthlyRevenue = data?.charts?.monthlyRevenue || [];

    return (
        <>
            <div className="dashboard-heading">
                <div>
                    <h1>
                        <i className="fa-solid fa-chart-pie"></i>
                        Tổng Quan Hệ Thống
                    </h1>

                    {data?.scope && !data.scope.isManager && (
                        <div className="unit-scope-badge">
                            <i className="fa-solid fa-building"></i>
                            Số liệu nội bộ Đơn vị của bạn
                        </div>
                    )}
                </div>

                <button className="btn-main" onClick={onOpenTickets}>
                    <i className="fa-solid fa-plus"></i>
                    Khởi tạo Ticket
                </button>
            </div>

            {error && <div className="error-message">{error}</div>}
            {overdue.length>0&&<section className="overdue-panel"><div><strong><i className="fa-solid fa-triangle-exclamation"></i> Cảnh báo quá hạn</strong><span>{overdue.length} Ticket cần kiểm tra</span></div><div className="overdue-items">{overdue.slice(0,6).map(x=><button key={x.ticketId} onClick={onOpenTickets}><b>#{x.ticketId}</b> {x.customerName}<small>{x.kind==='DELIVERY_OVERDUE'?'Giao hàng quá hạn':x.kind==='SETTLEMENT_OVERDUE'?'Chờ đối soát quá hạn':'Chưa liên hệ quá hạn'}</small></button>)}</div></section>}

            {loading && !data ? (
                <div className="page-loading">
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Đang tải dữ liệu...
                </div>
            ) : (
                <>
                    <section className="dashboard-block">
                        <h2 className="dashboard-block-title year">
                            <i className="fa-solid fa-calendar-days"></i>
                            LŨY KẾ NĂM HIỆN TẠI ({yearLabel})
                        </h2>

                        <div className="dashboard-stat-grid">
                            <StatCard
                                className="revenue-year"
                                title="TỔNG DOANH THU"
                                value={formatNumber(year?.revenue.total || 0)}
                                unit="đ"
                                footer={
                                    <>
                                        <span>DVGT: <strong>{formatNumber(year?.revenue.service || 0)}</strong></span>
                                        <span>Qaromi: <strong>{formatNumber(year?.revenue.qaromi || 0)}</strong></span>
                                    </>
                                }
                            />

                            <StatCard
                                className="ticket-total"
                                title="ĐƠN ĐÃ KHỞI TẠO"
                                value={formatNumber(year?.tickets.total || 0)}
                                unit="Yêu cầu"
                                footer={<span>Tổng số lượng ticket tạo trong năm</span>}
                            />

                            <StatCard
                                className="ticket-completed"
                                title="ĐÃ HOÀN THÀNH"
                                value={formatNumber(year?.tickets.completed || 0)}
                                unit="Yêu cầu"
                                footer={<span>Các yêu cầu đã chốt doanh thu</span>}
                            />

                            <StatCard
                                className="ticket-processing"
                                title="ĐANG XỬ LÝ"
                                value={formatNumber(year?.tickets.processing || 0)}
                                unit="Yêu cầu"
                                footer={<span>Chưa hoàn thành hoặc chờ hủy</span>}
                            />
                        </div>
                    </section>

                    <section className="dashboard-block">
                        <h2 className="dashboard-block-title month">
                            <i className="fa-solid fa-calendar-week"></i>
                            LŨY KẾ THÁNG HIỆN TẠI (THÁNG {monthLabel})
                        </h2>

                        <div className="dashboard-stat-grid">
                            <StatCard
                                className="revenue-month"
                                title="TỔNG DOANH THU"
                                value={formatNumber(month?.revenue.total || 0)}
                                unit="đ"
                                footer={
                                    <>
                                        <span>DVGT: <strong>{formatNumber(month?.revenue.service || 0)}</strong></span>
                                        <span>Qaromi: <strong>{formatNumber(month?.revenue.qaromi || 0)}</strong></span>
                                    </>
                                }
                            />

                            <StatCard
                                className="ticket-total"
                                title="ĐƠN ĐÃ KHỞI TẠO"
                                value={formatNumber(month?.tickets.total || 0)}
                                unit="Yêu cầu"
                                footer={<span>Số lượng ticket tạo trong tháng</span>}
                            />

                            <StatCard
                                className="ticket-completed"
                                title="ĐÃ HOÀN THÀNH"
                                value={formatNumber(month?.tickets.completed || 0)}
                                unit="Yêu cầu"
                                footer={<span>Các yêu cầu đã chốt trong tháng</span>}
                            />

                            <StatCard
                                className="ticket-processing"
                                title="ĐANG XỬ LÝ"
                                value={formatNumber(month?.tickets.processing || 0)}
                                unit="Yêu cầu"
                                footer={<span>Ticket của tháng đang chạy</span>}
                            />
                        </div>
                    </section>

                    {monthlyRevenue.length === 12 && (
                        <RevenueCharts data={monthlyRevenue} year={yearLabel} />
                    )}

                    <section className="data-panel">
                        <div className="data-panel-header">
                            <strong>
                                <i className="fa-solid fa-clock-rotate-left"></i>
                                Danh sách 30 Ticket gần nhất
                            </strong>

                            <button className="btn-outline" onClick={onOpenTickets}>
                                Xem toàn bộ hệ thống
                                <i className="fa-solid fa-arrow-right"></i>
                            </button>
                        </div>

                        <div className="responsive-table">
                            <table className="main-table dashboard-table">
                                <thead>
                                    <tr>
                                        <th>Mã</th>
                                        <th>Khách hàng</th>
                                        <th>Yêu cầu</th>
                                        <th>Người giới thiệu</th>
                                        {data?.scope?.isManager && <th>Đơn vị thực hiện</th>}
                                        <th>Trạng thái</th>
                                        <th>Ngày tạo</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {tickets.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="empty-row">Chưa có dữ liệu.</td>
                                        </tr>
                                    ) : tickets.map(ticket => (
                                        <tr key={ticket.id}>
                                            <td data-label="Mã" className="id-cell">#{ticket.id}</td>

                                            <td data-label="Khách hàng">
                                                <strong>{ticket.customerName}</strong>
                                                <small className="phone-text">{ticket.customerPhone || 'Không rõ'}</small>
                                            </td>

                                            <td data-label="Yêu cầu">
                                                <span className={`type-badge ${ticket.ticketType === 'SERVICE' ? 'service' : 'qaromi'}`}>
                                                    <i className={ticket.ticketType === 'SERVICE' ? 'fa-solid fa-wrench' : 'fa-solid fa-bottle-water'}></i>
                                                    {ticket.ticketType === 'SERVICE' ? 'Dịch vụ' : 'Qaromi'}
                                                </span>

                                                <strong className="request-name">
                                                    {ticket.ticketType === 'SERVICE'
                                                        ? ticket.serviceName
                                                        : `${ticket.productName} (SL: ${ticket.quantity})`}
                                                </strong>
                                            </td>

                                            <td data-label="Người giới thiệu">
                                                <strong>{ticket.referrerName || '-'}</strong>
                                                <small>({ticket.referrerDepartmentName || '-'})</small>
                                            </td>

                                            {data?.scope?.isManager && (
                                                <td data-label="Đơn vị thực hiện">
                                                    <strong>{ticket.executorName || '-'}</strong>
                                                </td>
                                            )}

                                            <td data-label="Trạng thái">
                                                <span className={`status-badge ${getStatusClass(ticket.status)}`}>
                                                    {getStatusLabel(ticket.status)}
                                                </span>
                                            </td>

                                            <td data-label="Ngày tạo">{formatDate(ticket.receivedDate)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}
        </>
    );
}

function compactCurrency(value: number) {
    if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} tỷ`;
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(0)} tr`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(0)} k`;
    return formatNumber(value);
}

function RevenueCharts({ data, year }: {
    data: NonNullable<DashboardResponse['charts']>['monthlyRevenue'];
    year: number;
}) {
    const maxRevenue = Math.max(...data.map(item => item.total), 1);
    const serviceTotal = data.reduce((sum, item) => sum + item.service, 0);
    const qaromiTotal = data.reduce((sum, item) => sum + item.qaromi, 0);
    const total = serviceTotal + qaromiTotal;
    const servicePercent = total > 0 ? serviceTotal * 100 / total : 0;
    const qaromiPercent = total > 0 ? qaromiTotal * 100 / total : 0;

    return (
        <section className="dashboard-chart-section">
            <div className="dashboard-chart-heading">
                <div>
                    <h2>Phân tích doanh thu {year}</h2>
                    <p>Doanh thu đã hoàn thành, phân theo tháng và loại yêu cầu</p>
                </div>
                <div className="chart-legend">
                    <span><i className="legend-dot service"></i>DVGT</span>
                    <span><i className="legend-dot qaromi"></i>Qaromi</span>
                </div>
            </div>

            <div className="dashboard-chart-grid">
                <article className="chart-card monthly-chart-card">
                    <div className="chart-card-title">
                        <strong>Doanh thu từng tháng</strong>
                        <span>Đơn vị: đồng</span>
                    </div>
                    <div className="monthly-column-chart">
                        {data.map(item => (
                            <div className="month-column" key={item.month}>
                                <div className="month-column-value">
                                    {item.total > 0 ? compactCurrency(item.total) : '0'}
                                </div>
                                <div
                                    className="month-column-bars"
                                    title={`Tháng ${item.month}: DVGT ${formatCurrency(item.service)}; Qaromi ${formatCurrency(item.qaromi)}`}
                                >
                                    <div className="bar-segment qaromi" style={{ height: `${item.qaromi / maxRevenue * 100}%` }}></div>
                                    <div className="bar-segment service" style={{ height: `${item.service / maxRevenue * 100}%` }}></div>
                                </div>
                                <span className="month-label">T{item.month}</span>
                            </div>
                        ))}
                    </div>
                </article>

                <article className="chart-card revenue-share-card">
                    <div className="chart-card-title">
                        <strong>Cơ cấu doanh thu</strong>
                        <span>Lũy kế năm {year}</span>
                    </div>
                    <div className="revenue-share-content">
                        <div
                            className="revenue-donut"
                            style={{ background: total > 0
                                ? `conic-gradient(#1d78d4 0 ${servicePercent}%, #12b5cb ${servicePercent}% 100%)`
                                : '#dfe6ee' }}
                            role="img"
                            aria-label={`DVGT ${servicePercent.toFixed(1)}%, Qaromi ${qaromiPercent.toFixed(1)}%`}
                        >
                            <div className="donut-center">
                                <strong>{formatNumber(total)}</strong>
                                <span>Tổng doanh thu</span>
                            </div>
                        </div>
                        <div className="share-details">
                            <div className="share-row service">
                                <span><i className="legend-dot service"></i>DVGT</span>
                                <strong>{servicePercent.toFixed(1)}%</strong>
                                <small>{formatCurrency(serviceTotal)}</small>
                            </div>
                            <div className="share-row qaromi">
                                <span><i className="legend-dot qaromi"></i>Qaromi</span>
                                <strong>{qaromiPercent.toFixed(1)}%</strong>
                                <small>{formatCurrency(qaromiTotal)}</small>
                            </div>
                        </div>
                    </div>
                </article>
            </div>
        </section>
    );
}
