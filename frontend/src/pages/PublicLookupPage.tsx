import { useEffect, useMemo, useState } from 'react';
import { exportXlsx } from '../publicExcel';
import { formatCurrency, formatDate, formatNumber, getStatusClass, getStatusLabel } from '../utils';

type PublicTab = 'canhan' | 'phongban' | 'vanchuyen' | 'luyke';
type StatusFilter = 'ALL' | 'UNCOMPLETED' | 'COMPLETED' | 'CANCELLED';
type CumulativeType = 'ALL' | 'SERVICE' | 'QAROMI';

interface Props { isAuthenticated: boolean; onBack: () => void; }
interface Employee { id: number; fullName: string; departmentId: number; departmentName: string; }
interface Department { id: number; name: string; }
interface MetaResponse { success: boolean; message?: string; employees: Employee[]; departments: Department[]; }

interface PublicTicket {
    id: number; ticketType: string; customerName: string; customerPhone: string; serviceName: string;
    productName: string; productUnit: string; quantity: number; referrerName: string;
    referrerDepartmentName: string; executorDepartmentName: string; status: string; revenue: number;
    notes: string; receivedDate: string; executionDate: string;
}
interface StatsGroup { all: number; service: number; qaromi: number; }
interface TicketStats { total: StatsGroup; processing: StatsGroup; completed: StatsGroup; cancelled: StatsGroup; revenue: StatsGroup; }
interface TicketResponse {
    success: boolean; message?: string; scope: 'employee' | 'department'; targetId: number | null;
    fromDate: string; toDate: string; status: StatusFilter; selectedName: string; stats: TicketStats; tickets: PublicTicket[];
}
interface TicketAttachment {
    id: number; originalName: string; mimeType: string; caption: string;
    uploaderName: string; createdAt: string; url: string;
}

interface TransportEmployee { employeeId: number; fullName: string; departmentId: number | null; departmentName: string; productCount: number; totalFee: number; }
interface TransportDepartment { departmentId: number; departmentName: string; employeeCount: number; productCount: number; totalFee: number; }
interface TransportResponse {
    success: boolean; message?: string; fromDate: string; toDate: string; departmentId: number | null;
    employees: TransportEmployee[]; departments: TransportDepartment[];
    totals: { employeeCount: number; employeeProductCount: number; employeeTotalFee: number; departmentEmployeeCount: number; departmentProductCount: number; departmentTotalFee: number; };
}

interface CumulativeDepartment { departmentId: number; departmentName: string; employeeCount: number; totalItems: number; totalRevenue: number; averageRevenue: number; }
interface CumulativeEmployee { employeeId: number; fullName: string; totalItems: number; totalRevenue: number; evaluation: string; }
interface CumulativeResponse {
    success: boolean; message?: string; year: number; type: CumulativeType; departmentId: number | null; currentDepartmentAverage: number;
    totals: { employeeCount: number; totalItems: number; totalRevenue: number; };
    departments: CumulativeDepartment[]; employees: CumulativeEmployee[];
}

function normalizeText(value: string) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}
function dateText(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function yearStart() { return `${new Date().getFullYear()}-01-01`; }
function monthRange() { const d = new Date(); const y = d.getFullYear(); const m = d.getMonth() + 1; return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` }; }
function initialTab(): PublicTab { const v = localStorage.getItem('activeTabPublicLookup'); return v === 'phongban' || v === 'vanchuyen' || v === 'luyke' ? v : 'canhan'; }

function maskPublicPhone(value: string) {
    const raw = String(value || '').trim();
    if (!raw || raw.includes('*')) return raw;

    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 7) return `${digits.slice(0, 3)}***${digits.slice(6)}`;

    return raw;
}

function StatCard({ icon, label, value, tone = '' }: { icon: string; label: string; value: string; tone?: string }) {
    return <div className={`public-stat-card ${tone}`}><i className={icon}></i><div><span>{label}</span><strong>{value}</strong></div></div>;
}

export default function PublicLookupPage({ isAuthenticated, onBack }: Props) {
    const range = monthRange();
    const [tab, setTab] = useState<PublicTab>(initialTab);
    const [meta, setMeta] = useState<MetaResponse | null>(null);
    const [metaLoading, setMetaLoading] = useState(true);
    const [error, setError] = useState('');
    const [excelBusy, setExcelBusy] = useState(false);

    const [employeeSearch, setEmployeeSearch] = useState('');
    const [employeeId, setEmployeeId] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [fromDate, setFromDate] = useState(yearStart());
    const [toDate, setToDate] = useState(dateText());
    const [status, setStatus] = useState<StatusFilter>('ALL');
    const [ticketData, setTicketData] = useState<TicketResponse | null>(null);
    const [ticketLoading, setTicketLoading] = useState(false);
    const [detailTicket, setDetailTicket] = useState<PublicTicket | null>(null);
    const [detailAttachments, setDetailAttachments] = useState<TicketAttachment[]>([]);
    const [detailAttachmentsLoading, setDetailAttachmentsLoading] = useState(false);
    const [detailAttachmentsError, setDetailAttachmentsError] = useState('');

    const [transportFromDate, setTransportFromDate] = useState(range.from);
    const [transportToDate, setTransportToDate] = useState(range.to);
    const [transportDepartmentId, setTransportDepartmentId] = useState('');
    const [transportData, setTransportData] = useState<TransportResponse | null>(null);
    const [transportLoading, setTransportLoading] = useState(false);

    const [cumulativeYear, setCumulativeYear] = useState(new Date().getFullYear());
    const [cumulativeType, setCumulativeType] = useState<CumulativeType>('ALL');
    const [cumulativeDepartmentId, setCumulativeDepartmentId] = useState('');
    const [cumulativeData, setCumulativeData] = useState<CumulativeResponse | null>(null);
    const [cumulativeLoading, setCumulativeLoading] = useState(false);

    const filteredEmployees = useMemo(() => {
        const keyword = normalizeText(employeeSearch.trim());
        if (!keyword) return meta?.employees || [];
        return (meta?.employees || []).filter(e => normalizeText(`${e.fullName} ${e.departmentName}`).includes(keyword));
    }, [meta, employeeSearch]);

    useEffect(() => { loadMeta(); }, []);
    useEffect(() => {
        if (!meta || cumulativeDepartmentId) return;
        const first = meta.departments[0]?.id;
        if (first) setCumulativeDepartmentId(String(first));
    }, [meta, cumulativeDepartmentId]);
    useEffect(() => { if (meta && !cumulativeData) loadCumulative(); }, [meta]);
    useEffect(() => {
        let cancelled = false;
        setDetailAttachments([]);
        setDetailAttachmentsError('');

        if (!detailTicket) return;
        if (!isAuthenticated) {
            setDetailAttachmentsError('Đăng nhập để xem ảnh và chứng từ của đơn hàng.');
            return;
        }

        setDetailAttachmentsLoading(true);
        fetchJson<{ success: boolean; attachments: TicketAttachment[] }>(`/api/ticket-assets/ticket/${detailTicket.id}`)
            .then(result => { if (!cancelled) setDetailAttachments(result.attachments || []); })
            .catch(error => {
                if (!cancelled) setDetailAttachmentsError(error instanceof Error ? error.message : 'Không thể tải ảnh và chứng từ');
            })
            .finally(() => { if (!cancelled) setDetailAttachmentsLoading(false); });

        return () => { cancelled = true; };
    }, [detailTicket, isAuthenticated]);

    async function fetchJson<T>(url: string): Promise<T> {
        const response = await fetch(url, { credentials: 'include' });
        const result = await response.json();
        if (!response.ok || result.success === false) throw new Error(result.message || 'Không thể tải dữ liệu');
        return result;
    }

    async function deleteDetailAttachment(attachment: TicketAttachment) {
        if (!window.confirm(`Xóa ảnh/chứng từ “${attachment.originalName}”?\nThao tác này không thể hoàn tác.`)) return;
        setDetailAttachmentsError('');
        try {
            const response=await fetch(`/api/ticket-assets/file/${attachment.id}`,{method:'DELETE',credentials:'include'});
            const result=await response.json().catch(()=>({}));
            if(!response.ok||result.success===false)throw new Error(result.message||'Không thể xóa ảnh/chứng từ');
            setDetailAttachments(items=>items.filter(item=>item.id!==attachment.id));
        } catch(error) {
            setDetailAttachmentsError(error instanceof Error?error.message:'Không thể xóa ảnh/chứng từ');
        }
    }

    async function loadMeta() {
        setMetaLoading(true); setError('');
        try { setMeta(await fetchJson<MetaResponse>('/api/public-lookup/meta')); }
        catch (e) { setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu tra cứu'); }
        finally { setMetaLoading(false); }
    }

    function changeTab(next: PublicTab) { setTab(next); localStorage.setItem('activeTabPublicLookup', next); setError(''); }

    async function loadTickets(scope: 'employee' | 'department') {
        const targetId = scope === 'employee' ? employeeId : departmentId;
        if (!targetId) return setError(scope === 'employee' ? 'Vui lòng chọn Nhân viên giới thiệu' : 'Vui lòng chọn Phòng ban');
        if (fromDate > toDate) return setError('Từ ngày không được lớn hơn Đến ngày');
        setTicketLoading(true); setError('');
        try {
            const qs = new URLSearchParams({ scope, targetId, fromDate, toDate, status });
            setTicketData(await fetchJson<TicketResponse>(`/api/public-lookup/tickets?${qs}`));
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể tra cứu đơn hàng'); }
        finally { setTicketLoading(false); }
    }

    function applyQuickMonth(month: number, year: number) {
        const last = new Date(year, month, 0).getDate();
        setTransportFromDate(`${year}-${String(month).padStart(2, '0')}-01`);
        setTransportToDate(`${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`);
    }

    async function loadTransport() {
        if (transportFromDate > transportToDate) return setError('Từ ngày không được lớn hơn Đến ngày');
        setTransportLoading(true); setError('');
        try {
            const qs = new URLSearchParams({ fromDate: transportFromDate, toDate: transportToDate });
            if (transportDepartmentId) qs.set('departmentId', transportDepartmentId);
            setTransportData(await fetchJson<TransportResponse>(`/api/public-lookup/transport?${qs}`));
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu vận chuyển'); }
        finally { setTransportLoading(false); }
    }

    async function loadCumulative() {
        if (!meta) return;
        const dept = cumulativeDepartmentId || String(meta.departments[0]?.id || '');
        const qs = new URLSearchParams({ year: String(cumulativeYear), type: cumulativeType });
        if (dept) qs.set('departmentId', dept);
        setCumulativeLoading(true); setError('');
        try {
            const result = await fetchJson<CumulativeResponse>(`/api/public-lookup/cumulative?${qs}`);
            setCumulativeData(result);
            if (result.departmentId) setCumulativeDepartmentId(String(result.departmentId));
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu lũy kế'); }
        finally { setCumulativeLoading(false); }
    }

    async function exportTickets() {
        if (!ticketData?.tickets.length) return;
        setExcelBusy(true); setError('');
        try {
            const dept = ticketData.scope === 'department';
            const headers = ['Ngày tạo', ...(dept ? ['Người giới thiệu'] : []), 'Khách hàng', 'Số điện thoại', 'Đơn vị thực hiện', 'Loại đơn', 'Nội dung', 'Trạng thái', 'Ghi chú', 'Doanh thu chốt'];
            const rows = ticketData.tickets.map(t => [
                formatDate(t.receivedDate), ...(dept ? [t.referrerName] : []), t.customerName, maskPublicPhone(t.customerPhone),
                t.executorDepartmentName, t.ticketType === 'QAROMI' ? 'Qaromi' : 'Dịch vụ',
                t.ticketType === 'QAROMI' ? `${t.productName} - SL: ${t.quantity} ${t.productUnit}` : t.serviceName,
                getStatusLabel(t.status), t.notes, t.status === 'COMPLETED' ? t.revenue : null
            ]);
            await exportXlsx(`${dept ? 'LichSu_PhongBan' : 'LichSu_CaNhan'}_${ticketData.selectedName}_${ticketData.fromDate}_${ticketData.toDate}.xlsx`, [{
                name: 'Lịch sử đơn hàng', title: `QAROMI CARE - ${ticketData.selectedName}`, headers,
                widths: dept ? [13,24,24,15,24,13,30,18,30,18] : [13,24,15,24,13,30,18,30,18], rows,
                currencyColumns: [headers.length]
            }]);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể xuất Excel'); }
        finally { setExcelBusy(false); }
    }

    async function exportTransport() {
        if (!transportData) return;
        setExcelBusy(true); setError('');
        try {
            await exportXlsx(`VanChuyen_${transportData.fromDate}_${transportData.toDate}.xlsx`, [
                {
                    name: 'Cá nhân', title: `THÙ LAO VẬN CHUYỂN CÁ NHÂN - ${transportData.fromDate} đến ${transportData.toDate}`,
                    headers: ['STT','Họ và tên','Phòng ban','Số SP vận chuyển','Thành tiền'], widths: [8,28,25,18,18],
                    rows: [...transportData.employees.map((r,i) => [i+1,r.fullName,r.departmentName,r.productCount,r.totalFee]), ['', 'TỔNG CỘNG', '', transportData.totals.employeeProductCount, transportData.totals.employeeTotalFee]], currencyColumns: [5]
                },
                {
                    name: 'Phòng ban', title: `THÙ LAO VẬN CHUYỂN PHÒNG BAN - ${transportData.fromDate} đến ${transportData.toDate}`,
                    headers: ['STT','Phòng ban','CBCNV','Số SP vận chuyển','Thành tiền'], widths: [8,30,12,18,18],
                    rows: [...transportData.departments.map((r,i) => [i+1,r.departmentName,r.employeeCount,r.productCount,r.totalFee]), ['', 'TỔNG CỘNG', transportData.totals.departmentEmployeeCount, transportData.totals.departmentProductCount, transportData.totals.departmentTotalFee]], currencyColumns: [5]
                }
            ]);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể xuất Excel'); }
        finally { setExcelBusy(false); }
    }

    async function exportCumulative() {
        if (!cumulativeData) return;
        setExcelBusy(true); setError('');
        try {
            await exportXlsx(`LuyKe_${cumulativeData.type}_${cumulativeData.year}.xlsx`, [
                {
                    name: 'Phòng ban', title: `LŨY KẾ PHÒNG BAN NĂM ${cumulativeData.year}`,
                    headers: ['STT','Phòng ban','CBCNV','SL/Khách','Doanh thu','Bình quân'], widths: [8,30,12,14,18,18],
                    rows: [...cumulativeData.departments.map((r,i) => [i+1,r.departmentName,r.employeeCount,r.totalItems,r.totalRevenue,r.averageRevenue]), ['', 'TỔNG CỘNG TOÀN CÔNG TY', cumulativeData.totals.employeeCount, cumulativeData.totals.totalItems, cumulativeData.totals.totalRevenue, null]], currencyColumns: [5,6]
                },
                {
                    name: 'Cá nhân', title: `LŨY KẾ CÁ NHÂN NĂM ${cumulativeData.year}`,
                    headers: ['STT','Họ và tên','SL/Khách','Doanh thu','Đánh giá'], widths: [8,30,14,18,16],
                    rows: cumulativeData.employees.map((r,i) => [i+1,r.fullName,r.totalItems,r.totalRevenue,r.evaluation]), currencyColumns: [4]
                }
            ]);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể xuất Excel'); }
        finally { setExcelBusy(false); }
    }

    const transMonth = Number(transportFromDate.slice(5,7)) || new Date().getMonth()+1;
    const transYear = Number(transportFromDate.slice(0,4)) || new Date().getFullYear();

    return <div className="public-lookup-page">
        <header className="public-lookup-header"><div className="public-header-inner">
            <img src="/logo_Quawaco.png" alt="Quawaco" />
            <div className="public-header-title"><h1><i className="fa-solid fa-magnifying-glass-chart"></i> CỔNG TRA CỨU ĐƠN HÀNG QAROMI - DỊCH VỤ GIA TĂNG</h1><strong>KHỐI VĂN PHÒNG CÔNG TY</strong></div>
            <button type="button" className="public-back-button" onClick={onBack}><i className="fa-solid fa-arrow-left"></i>{isAuthenticated ? 'Quay lại Hệ thống' : 'Quay lại Đăng nhập'}</button>
        </div></header>

        <main className="public-lookup-container">
            <div className="public-tabs">
                <button className={tab==='canhan'?'active':''} onClick={() => changeTab('canhan')}><i className="fa-solid fa-user"></i>Cá nhân</button>
                <button className={tab==='phongban'?'active':''} onClick={() => changeTab('phongban')}><i className="fa-solid fa-building"></i>Phòng ban</button>
                <button className={tab==='vanchuyen'?'active':''} onClick={() => changeTab('vanchuyen')}><i className="fa-solid fa-truck"></i>Vận chuyển</button>
                <button className={tab==='luyke'?'active':''} onClick={() => changeTab('luyke')}><i className="fa-solid fa-chart-column"></i>Lũy kế Năm</button>
            </div>

            {error && <div className="public-error"><i className="fa-solid fa-triangle-exclamation"></i>{error}</div>}
            {metaLoading ? <div className="public-loading"><i className="fa-solid fa-spinner fa-spin"></i>Đang tải dữ liệu tra cứu...</div> : <>

                {(tab==='canhan'||tab==='phongban') && <section className="public-card">
                    <div className="public-filter-grid">
                        {tab==='canhan' ? <div className="public-field public-person-picker">
                            <label>Chọn Nhân viên giới thiệu</label>
                            <input value={employeeSearch} onChange={e=>setEmployeeSearch(e.target.value)} placeholder="🔍 Gõ tên nhân viên hoặc phòng ban..." />
                            <div className="public-person-list">{filteredEmployees.map(e => <label key={e.id} className={employeeId===String(e.id)?'selected':''}>
                                <input type="radio" name="publicEmployee" checked={employeeId===String(e.id)} onChange={()=>setEmployeeId(String(e.id))}/><span><strong>{e.fullName}</strong><small>{e.departmentName}</small></span>
                            </label>)}</div>
                        </div> : <div className="public-field"><label>Chọn Phòng ban</label><select value={departmentId} onChange={e=>setDepartmentId(e.target.value)}><option value="">-- Chọn Phòng ban --</option>{meta?.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>}
                        <div className="public-field"><label>Từ ngày</label><input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></div>
                        <div className="public-field"><label>Đến ngày</label><input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></div>
                        <div className="public-field"><label>Trạng thái</label><select value={status} onChange={e=>setStatus(e.target.value as StatusFilter)}><option value="ALL">Tất cả</option><option value="UNCOMPLETED">Đang xử lý</option><option value="COMPLETED">Đã hoàn thành</option><option value="CANCELLED">Đã hủy</option></select></div>
                        <button className="public-search-button" onClick={()=>loadTickets(tab==='canhan'?'employee':'department')} disabled={ticketLoading}><i className={ticketLoading?'fa-solid fa-spinner fa-spin':'fa-solid fa-filter'}></i>{ticketLoading?'Đang tra cứu...':'Tra cứu'}</button>
                    </div>

                    {ticketData && <>
                        <div className="public-result-title"><strong>{ticketData.selectedName}</strong><span>{formatDate(ticketData.fromDate)} — {formatDate(ticketData.toDate)}</span></div>
                        <div className="public-stats-grid">
                            <StatCard icon="fa-solid fa-clipboard-list" label="Tổng đơn" value={formatNumber(ticketData.stats.total.all)}/>
                            <StatCard icon="fa-solid fa-clock" label="Đang xử lý" value={formatNumber(ticketData.stats.processing.all)} tone="warning"/>
                            <StatCard icon="fa-solid fa-circle-check" label="Hoàn thành" value={formatNumber(ticketData.stats.completed.all)} tone="success"/>
                            <StatCard icon="fa-solid fa-ban" label="Đã hủy" value={formatNumber(ticketData.stats.cancelled.all)} tone="danger"/>
                            <StatCard icon="fa-solid fa-sack-dollar" label="Tổng Doanh Thu" value={formatCurrency(ticketData.stats.revenue.all)} tone="revenue"/>
                        </div>
                        <div className="public-export-row"><button className="public-excel-button" onClick={exportTickets} disabled={excelBusy||!ticketData.tickets.length}><i className={excelBusy?'fa-solid fa-spinner fa-spin':'fa-solid fa-file-excel'}></i>Xuất Excel .xlsx</button></div>
                        <div className="public-table-wrap"><table className="public-table"><thead><tr><th>Ngày Tạo</th>{ticketData.scope==='department'&&<th>Người giới thiệu</th>}<th>Khách hàng</th><th className="public-hide-mobile">Đơn vị thực hiện</th><th>Loại Đơn</th><th>Trạng thái</th><th className="public-hide-mobile">Ghi chú</th><th>Doanh thu chốt</th><th>Thao tác</th></tr></thead><tbody>
                            {!ticketData.tickets.length ? <tr><td colSpan={ticketData.scope==='department'?9:8} className="public-empty-row">Không có dữ liệu phù hợp.</td></tr> : ticketData.tickets.map(t=><tr key={t.id}>
                                <td data-label="Ngày Tạo">{formatDate(t.receivedDate)}</td>{ticketData.scope==='department'&&<td data-label="Người giới thiệu"><strong>{t.referrerName||'-'}</strong></td>}
                                <td data-label="Khách hàng"><strong>{t.customerName}</strong><small>{maskPublicPhone(t.customerPhone)||'Không rõ'}</small></td><td data-label="Đơn vị TH" className="public-hide-mobile">{t.executorDepartmentName}</td>
                                <td data-label="Loại Đơn">{t.ticketType==='QAROMI'?<><strong className="public-qaromi-text">Nước: {t.productName}</strong><small>SL: {formatNumber(t.quantity)} {t.productUnit}</small></>:<strong className="public-service-text">Dịch vụ: {t.serviceName}</strong>}</td>
                                <td data-label="Trạng thái"><span className={`status-badge ${getStatusClass(t.status)}`}>{getStatusLabel(t.status)}</span></td><td data-label="Ghi chú" className="public-hide-mobile public-note-cell" title={t.notes}>{t.notes||'-'}</td>
                                <td data-label="Doanh thu"><strong className="public-revenue-text">{t.status==='COMPLETED'?formatCurrency(t.revenue):'-'}</strong></td><td data-label="Thao tác"><button className="public-detail-button" onClick={()=>setDetailTicket(t)}><i className="fa-solid fa-circle-info"></i>Xem chi tiết</button></td>
                            </tr>)}
                        </tbody></table></div>
                    </>}
                </section>}

                {tab==='vanchuyen' && <section className="public-card">
                    <div className="public-transport-filter">
                        <div className="public-field"><label>Tháng nhanh</label><select value={transMonth} onChange={e=>applyQuickMonth(Number(e.target.value),transYear)}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>Tháng {m}</option>)}</select></div>
                        <div className="public-field"><label>Năm</label><select value={transYear} onChange={e=>applyQuickMonth(transMonth,Number(e.target.value))}>{Array.from({length:4},(_,i)=>new Date().getFullYear()-2+i).map(y=><option key={y}>{y}</option>)}</select></div>
                        <div className="public-field"><label>Hoặc từ ngày</label><input type="date" value={transportFromDate} onChange={e=>setTransportFromDate(e.target.value)}/></div><div className="public-field"><label>Đến ngày</label><input type="date" value={transportToDate} onChange={e=>setTransportToDate(e.target.value)}/></div>
                        <div className="public-field"><label>Lọc nhân sự theo Phòng</label><select value={transportDepartmentId} onChange={e=>setTransportDepartmentId(e.target.value)}><option value="">-- Tất cả phòng ban --</option>{meta?.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
                        <button className="public-search-button" onClick={loadTransport} disabled={transportLoading}><i className={transportLoading?'fa-solid fa-spinner fa-spin':'fa-solid fa-magnifying-glass'}></i>{transportLoading?'Đang tải...':'Tra cứu'}</button>
                    </div>
                    {transportData&&<><div className="public-export-row"><button className="public-excel-button" onClick={exportTransport} disabled={excelBusy}><i className={excelBusy?'fa-solid fa-spinner fa-spin':'fa-solid fa-file-excel'}></i>Xuất 1 file Excel - 2 Sheet</button></div>
                        <div className="public-two-column">
                            <div><div className="public-section-head blue"><strong><i className="fa-solid fa-user-tag"></i>Lượt vận chuyển Cá nhân</strong></div><div className="public-mini-stats"><StatCard icon="fa-solid fa-users" label="Cán bộ" value={formatNumber(transportData.totals.employeeCount)}/><StatCard icon="fa-solid fa-bottle-water" label="Tổng Số SP" value={formatNumber(transportData.totals.employeeProductCount)} tone="info"/><StatCard icon="fa-solid fa-money-bill" label="Thành tiền" value={formatCurrency(transportData.totals.employeeTotalFee)} tone="revenue"/></div><SimpleTransportTable employees={transportData.employees}/></div>
                            <div><div className="public-section-head green"><strong><i className="fa-solid fa-building"></i>Tổng hợp Phòng ban</strong></div><div className="public-mini-stats"><StatCard icon="fa-solid fa-users" label="CBCNV" value={formatNumber(transportData.totals.departmentEmployeeCount)}/><StatCard icon="fa-solid fa-bottle-water" label="Tổng Số SP" value={formatNumber(transportData.totals.departmentProductCount)} tone="success"/><StatCard icon="fa-solid fa-money-bill" label="Thành tiền" value={formatCurrency(transportData.totals.departmentTotalFee)} tone="revenue"/></div><SimpleDepartmentTable rows={transportData.departments}/></div>
                        </div></>}
                </section>}

                {tab==='luyke' && <section className="public-card">
                    <div className="public-cumulative-filter"><div className="public-field"><label>Chọn Năm</label><select value={cumulativeYear} onChange={e=>setCumulativeYear(Number(e.target.value))}>{Array.from({length:3},(_,i)=>new Date().getFullYear()-1+i).map(y=><option key={y}>{y}</option>)}</select></div><div className="public-field"><label>Loại dữ liệu</label><select value={cumulativeType} onChange={e=>setCumulativeType(e.target.value as CumulativeType)}><option value="ALL">Lũy kế Tổng (Tất cả)</option><option value="SERVICE">Lũy kế Dịch vụ GT</option><option value="QAROMI">Lũy kế Nước Qaromi</option></select></div><div className="public-field"><label>Chi tiết Cá nhân theo Đơn vị</label><select value={cumulativeDepartmentId} onChange={e=>setCumulativeDepartmentId(e.target.value)}>{meta?.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div><button className="public-search-button" onClick={loadCumulative} disabled={cumulativeLoading}><i className={cumulativeLoading?'fa-solid fa-spinner fa-spin':'fa-solid fa-rotate'}></i>{cumulativeLoading?'Đang tải...':'Tra cứu'}</button></div>
                    {cumulativeData&&<><div className="public-export-row"><button className="public-excel-button" onClick={exportCumulative} disabled={excelBusy}><i className={excelBusy?'fa-solid fa-spinner fa-spin':'fa-solid fa-file-excel'}></i>Xuất 1 file Excel - 2 Sheet</button></div><div className="public-two-column"><CumulativeDepartmentTable data={cumulativeData}/><CumulativeEmployeeTable data={cumulativeData}/></div></>}
                </section>}
            </>}
        </main>

        {detailTicket&&<div className="public-modal-layer" onMouseDown={()=>setDetailTicket(null)}><div className="public-modal-card" onMouseDown={e=>e.stopPropagation()}><div className="public-modal-header"><h3><i className="fa-solid fa-circle-info"></i>Chi tiết Đơn hàng #{detailTicket.id}</h3><button onClick={()=>setDetailTicket(null)}><i className="fa-solid fa-xmark"></i></button></div><div className="public-detail-list">
            <div><strong>Ngày tạo</strong><span>{formatDate(detailTicket.receivedDate)}</span></div>{detailTicket.referrerName&&<div><strong>Người GT</strong><span>{detailTicket.referrerName}</span></div>}<div><strong>Khách hàng</strong><span>{detailTicket.customerName}<small>{maskPublicPhone(detailTicket.customerPhone)||'Không rõ'}</small></span></div><div><strong>Đơn vị TH</strong><span>{detailTicket.executorDepartmentName}</span></div><div><strong>Loại đơn</strong><span>{detailTicket.ticketType==='QAROMI'?`Nước: ${detailTicket.productName} (SL: ${detailTicket.quantity} ${detailTicket.productUnit})`:`Dịch vụ: ${detailTicket.serviceName}`}</span></div><div><strong>Trạng thái</strong><span>{getStatusLabel(detailTicket.status)}</span></div><div><strong>Doanh thu</strong><span className="public-revenue-text">{detailTicket.status==='COMPLETED'?formatCurrency(detailTicket.revenue):'-'}</span></div><div><strong>Ghi chú</strong><span>{detailTicket.notes||'Không có ghi chú'}</span></div>
            <section className="public-ticket-assets"><h4><i className="fa-solid fa-images"></i>Ảnh và chứng từ</h4>{detailAttachmentsLoading?<p><i className="fa-solid fa-spinner fa-spin"></i> Đang tải ảnh...</p>:<>{detailAttachmentsError&&<p className="error">{detailAttachmentsError}</p>}{detailAttachments.length?<div className="public-ticket-asset-grid">{detailAttachments.map(asset=><article key={asset.id}><a href={asset.url} target="_blank" rel="noreferrer" title={asset.caption||asset.originalName}>{asset.mimeType.startsWith('image/')?<img src={asset.url} alt={asset.caption||asset.originalName}/>:<span className="public-ticket-pdf"><i className="fa-solid fa-file-pdf"></i>PDF</span>}<small>{asset.originalName}</small>{asset.uploaderName&&<em>{asset.uploaderName}</em>}</a><button type="button" onClick={()=>void deleteDetailAttachment(asset)}><i className="fa-solid fa-trash"></i> Xóa</button></article>)}</div>:!detailAttachmentsError&&<p>Chưa có ảnh hoặc chứng từ.</p>}</>}</section>
        </div><div className="public-modal-footer"><button onClick={()=>setDetailTicket(null)}>Đóng</button></div></div></div>}
    </div>;
}

function SimpleTransportTable({ employees }: { employees: TransportEmployee[] }) {
    return <div className="public-table-wrap compact"><table className="public-table"><thead><tr><th>STT</th><th>Họ và tên cán bộ, nhân viên</th><th>Số SP vận chuyển</th><th>Thành tiền</th></tr></thead><tbody>{!employees.length?<tr><td colSpan={4} className="public-empty-row">Không có dữ liệu vận chuyển.</td></tr>:employees.map((r,i)=><tr key={r.employeeId}><td data-label="STT">{i+1}</td><td data-label="Họ và tên"><strong>{r.fullName}</strong><small>{r.departmentName}</small></td><td data-label="Số SP"><strong>{formatNumber(r.productCount)}</strong></td><td data-label="Thành tiền"><strong className="public-revenue-text">{formatCurrency(r.totalFee)}</strong></td></tr>)}</tbody></table></div>;
}

function SimpleDepartmentTable({ rows }: { rows: TransportDepartment[] }) {
    return <div className="public-table-wrap compact"><table className="public-table"><thead><tr><th>STT</th><th>Phòng, ban</th><th>CBCNV</th><th>Số SP vận chuyển</th><th>Thành tiền</th></tr></thead><tbody>{!rows.length?<tr><td colSpan={5} className="public-empty-row">Không có dữ liệu vận chuyển.</td></tr>:rows.map((r,i)=><tr key={r.departmentId}><td data-label="STT">{i+1}</td><td data-label="Phòng, ban"><strong>{r.departmentName}</strong></td><td data-label="CBCNV">{formatNumber(r.employeeCount)}</td><td data-label="Số SP"><strong>{formatNumber(r.productCount)}</strong></td><td data-label="Thành tiền"><strong className="public-revenue-text">{formatCurrency(r.totalFee)}</strong></td></tr>)}</tbody></table></div>;
}

function CumulativeDepartmentTable({ data }: { data: CumulativeResponse }) {
    return <div><div className="public-section-head blue"><strong><i className="fa-solid fa-chart-bar"></i>Tổng hợp Lũy kế Phòng ban</strong></div><div className="public-table-wrap compact"><table className="public-table cumulative"><thead><tr><th>STT</th><th>Phòng, ban</th><th>CBCNV</th><th>SL/Khách</th><th>Doanh thu</th><th>Bình quân</th></tr></thead><tbody>{data.departments.map((r,i)=><tr key={r.departmentId} className={r.departmentId===data.departmentId?'public-selected-row':''}><td data-label="STT">{i+1}</td><td data-label="Phòng, ban"><strong>{r.departmentName}</strong></td><td data-label="CBCNV">{formatNumber(r.employeeCount)}</td><td data-label="SL/Khách"><strong>{formatNumber(r.totalItems)}</strong></td><td data-label="Doanh thu"><strong className="public-revenue-text">{formatCurrency(r.totalRevenue)}</strong></td><td data-label="Bình quân">{formatCurrency(r.averageRevenue)}</td></tr>)}<tr className="public-total-row"><td></td><td data-label="Tổng kết"><strong>TỔNG CỘNG TOÀN CÔNG TY</strong></td><td data-label="Tổng CBCNV">{formatNumber(data.totals.employeeCount)}</td><td data-label="Tổng SL/Khách">{formatNumber(data.totals.totalItems)}</td><td data-label="Tổng Doanh Thu">{formatCurrency(data.totals.totalRevenue)}</td><td data-label="Bình quân">-</td></tr></tbody></table></div></div>;
}

function CumulativeEmployeeTable({ data }: { data: CumulativeResponse }) {
    return <div><div className="public-section-head red"><strong><i className="fa-solid fa-list-ol"></i>Chi tiết Cá nhân thuộc phòng đang chọn</strong></div><div className="public-table-wrap compact"><table className="public-table cumulative"><thead><tr><th>STT</th><th>Họ và tên</th><th>SL/Khách</th><th>Doanh thu</th><th>Đánh giá</th></tr></thead><tbody>{!data.employees.length?<tr><td colSpan={5} className="public-empty-row">Không có dữ liệu cá nhân.</td></tr>:data.employees.map((r,i)=><tr key={r.employeeId}><td data-label="STT">{i+1}</td><td data-label="Họ và tên"><strong className="public-service-text">{r.fullName}</strong></td><td data-label="SL/Khách"><strong>{formatNumber(r.totalItems)}</strong></td><td data-label="Doanh thu"><strong className="public-revenue-text">{formatCurrency(r.totalRevenue)}</strong></td><td data-label="Đánh giá"><span className={`public-evaluation ${r.evaluation==='Trên TB'?'above':'below'}`}>{r.evaluation}</span></td></tr>)}</tbody></table></div></div>;
}
