import { useEffect, useState } from 'react';
import { formatCurrency, formatDate } from '../utils';
import './employee-delivery.css';

export interface DeliveryItem {
    id:number; ticketId:number; customerName:string; customerPhone:string; customerAddress:string;
    productName:string; productUnit:string; quantity:number; executorName:string; notes:string;
    ticketStatus:string; deliveryStatus:string; feePerItem:number; totalFee:number;
    receivedDate:string; executionDate:string; handedOverAt:string|null; deliveredAt:string|null;
    settledAt:string|null; deliveryNote:string;
}

const labels:Record<string,string>={PENDING:'Chờ bàn giao',HANDED_OVER:'Đã nhận hàng',DELIVERED:'Đã giao - Chờ đối soát',SETTLED:'Đã đối soát'};

export default function MyDeliveriesPage() {
    const now=new Date(); const [items,setItems]=useState<DeliveryItem[]>([]); const [loading,setLoading]=useState(true);
    const [error,setError]=useState(''); const [message,setMessage]=useState('');
    const [fromDate,setFromDate]=useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`);
    const [toDate,setToDate]=useState(now.toISOString().slice(0,10)); const [status,setStatus]=useState('ALL');

    async function load(){setLoading(true);setError('');try{const q=new URLSearchParams({fromDate,toDate,status});const r=await fetch(`/api/deliveries/mine?${q}`,{credentials:'include'});const d=await r.json();if(!r.ok)throw new Error(d.message);setItems(d.deliveries||[]);}catch(e){setError(e instanceof Error?e.message:'Không tải được dữ liệu');}finally{setLoading(false)}}
    useEffect(()=>{void load()},[]);
    async function action(id:number,kind:'receive'|'deliver'){setError('');setMessage('');try{const r=await fetch(`/api/deliveries/${id}/${kind}`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});const d=await r.json();if(!r.ok)throw new Error(d.message);setMessage(d.message);await load();}catch(e){setError(e instanceof Error?e.message:'Không cập nhật được trạng thái')}}

    return <div className="employee-delivery-page">
        <div className="page-title-row"><div><h1 className="module-title"><i className="fa-solid fa-truck"></i> Đơn tôi giao</h1><p>Xác nhận nhận hàng và giao khách; doanh thu vẫn do đơn vị thực hiện chốt.</p></div></div>
        {message&&<div className="success-message">{message}</div>}{error&&<div className="error-message">{error}</div>}
        <section className="employee-delivery-filter"><label>Từ ngày<input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label><label>Đến ngày<input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label><label>Trạng thái<select value={status} onChange={e=>setStatus(e.target.value)}><option value="ALL">Tất cả</option>{Object.entries(labels).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><button onClick={load}>Lọc</button></section>
        {loading?<div className="page-loading">Đang tải...</div>:items.length===0?<div className="employee-empty">Chưa có đơn giao trong kỳ này.</div>:<div className="employee-delivery-grid">{items.map(x=><article className="employee-delivery-card" key={x.id}>
            <header><strong>Ticket #{x.ticketId}</strong><span className={`delivery-status ${x.deliveryStatus.toLowerCase()}`}>{labels[x.deliveryStatus]||x.deliveryStatus}</span></header>
            <h3>{x.customerName}</h3><p>{x.customerPhone||'Không rõ SĐT'} · {x.customerAddress||'Chưa có địa chỉ'}</p>
            <dl><div><dt>Sản phẩm</dt><dd>{x.productName}</dd></div><div><dt>Số lượng</dt><dd>{x.quantity} {x.productUnit}</dd></div><div><dt>Đơn vị xử lý</dt><dd>{x.executorName||'-'}</dd></div><div><dt>Cước</dt><dd>{formatCurrency(x.totalFee)}</dd></div></dl>
            {x.notes&&<div className="delivery-note"><b>Ghi chú đơn:</b> {x.notes}</div>}
            <div className="delivery-timeline"><span>Ngày tạo: {formatDate(x.receivedDate)}</span>{x.handedOverAt&&<span>Nhận hàng: {x.handedOverAt}</span>}{x.deliveredAt&&<span>Giao khách: {x.deliveredAt}</span>}{x.settledAt&&<span>Đối soát: {x.settledAt}</span>}</div>
            {x.deliveryStatus==='PENDING'&&<button className="delivery-action receive" onClick={()=>action(x.id,'receive')}>Xác nhận đã nhận hàng</button>}
            {x.deliveryStatus==='HANDED_OVER'&&<button className="delivery-action deliver" onClick={()=>action(x.id,'deliver')}>Xác nhận đã giao khách</button>}
            {x.deliveryStatus==='DELIVERED'&&<div className="waiting-settlement">Đã giao khách — chờ Unit User đối soát</div>}
        </article>)}</div>}
    </div>
}
