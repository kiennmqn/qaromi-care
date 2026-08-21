import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import type { User } from '../types';
import { dateToInput, formatCurrency, formatDate, getStatusClass, getStatusLabel } from '../utils';

type TicketType = 'SERVICE' | 'QAROMI';
type StatusFilter = 'UNCOMPLETED' | 'COMPLETED' | 'CANCEL_REQ' | 'ALL';
type ModalType = 'add' | 'edit' | 'complete' | 'cancel' | 'detail' | null;
type DeliveryType = 'referrer' | 'default' | 'other';

interface Props {
    user: User;
}

interface Service {
    id: number;
    name: string;
    unit: string;
    defaultPrice: number;
}

interface Product {
    id: number;
    name: string;
    unit: string;
    defaultPrice: number;
}

interface Executor {
    id: number;
    name: string;
}

interface Employee {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string | null;
}

interface MetaResponse {
    success: boolean;
    message?: string;
    isManager: boolean;
    canCreate: boolean;
    canOperate: boolean;
    currentEmployee: Employee | null;
    services: Service[];
    products: Product[];
    executors: Executor[];
    employees: Employee[];
    deliveryFee: number;
    defaultDelivererId: number;
    defaultDelivererName: string;
}

interface Ticket {
    id: number;
    ticketType: TicketType;

    customerName: string;
    customerPhone: string;
    customerAddress: string;

    serviceId: number | null;
    serviceName: string | null;
    servicePrice: number;

    productId: number | null;
    productName: string | null;
    productUnit: string | null;
    productPrice: number;
    quantity: number;

    referrerEmployeeId: number | null;
    referrerName: string | null;
    referrerDepartmentName: string | null;

    executorDepartmentId: number | null;
    executorName: string | null;

    delivererEmployeeId: number | null;
    delivererName: string | null;
    deliveryStatus: string | null;
    deliveryFeePerItem: number;
    deliveryTotalFee: number;
    handedOverAt: string | null;
    deliveredAt: string | null;
    settledAt: string | null;
    deliveryNote: string;

    notes: string;
    status: string;
    revenue: number;
    cancelReason: string;

    receivedDate: string;
    executionDate: string | null;
}

interface TicketsResponse {
    success: boolean;
    message?: string;
    isManager: boolean;
    canCreate: boolean;
    canOperate: boolean;
    total: number;
    serviceCount: number;
    qaromiCount: number;
    tickets: Ticket[];
}
interface TicketEvent { id:number; actorName:string; eventType:string; details:string; createdAt:string; }
interface TicketAttachment { id:number; originalName:string; mimeType:string; caption:string; uploaderName:string; createdAt:string; url:string; }

interface AddForm {
    ticketType: TicketType;
    referrerEmployeeId: string;
    customerPhone: string;
    customerName: string;
    customerAddress: string;
    executorDepartmentId: string;
    serviceIds: string[];
    products: { productId: string; quantity: number }[];
    deliveryType: DeliveryType;
    otherDelivererEmployeeId: string;
    notes: string;
}

interface EditForm {
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    serviceId: string;
    productId: string;
    quantity: number;
    delivererEmployeeId: string;
    notes: string;
    executionDate: string;
    revenue: string;
}

const OPEN_STATUSES = ['CHUA_LIEN_LAC', 'CHUA_HEN_DUOC', 'HEN_LICH_KHAC', 'DA_HEN_LICH'];

const DELIVERY_STATUS_LABELS: Record<string, string> = {
    PENDING: 'Chờ bàn giao',
    HANDED_OVER: 'Đã nhận hàng — Đang giao',
    DELIVERED: 'Đã giao — Chờ đối soát',
    SETTLED: 'Đã đối soát'
};

function getDeliveryStatusClass(status: string | null) {
    return String(status || '').toLowerCase();
}

function normalizeText(value: string | null | undefined) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

function currencyInput(value: string) {
    const number = value.replace(/\D/g, '');
    return number ? Number(number).toLocaleString('vi-VN') : '';
}

function currencyNumber(value: string) {
    return Number(value.replace(/\D/g, '')) || 0;
}

function Modal(props: {
    title: string;
    icon?: string;
    tone?: string;
    wide?: boolean;
    onClose: () => void;
    children: ReactNode;
    footer: ReactNode;
}) {
    return (
        <div className="modal-layer" onMouseDown={props.onClose}>
            <div
                className={`modal-card ${props.wide ? 'wide' : ''}`}
                onMouseDown={e => e.stopPropagation()}
            >
                <div className={`modal-header ${props.tone || ''}`}>
                    <h3>
                        {props.icon && <i className={props.icon}></i>}
                        {props.title}
                    </h3>

                    <button type="button" className="modal-close" onClick={props.onClose}>
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <div className="modal-body">{props.children}</div>
                <div className="modal-footer">{props.footer}</div>
            </div>
        </div>
    );
}

function createAddForm(type: TicketType): AddForm {
    return {
        ticketType: type,
        referrerEmployeeId: '',
        customerPhone: '',
        customerName: '',
        customerAddress: '',
        executorDepartmentId: '',
        serviceIds: ['', '', ''],
        products: [
            { productId: '', quantity: 1 },
            { productId: '', quantity: 1 },
            { productId: '', quantity: 1 }
        ],
        deliveryType: 'referrer',
        otherDelivererEmployeeId: '',
        notes: ''
    };
}

export default function TicketsPage({ user }: Props) {
    const today = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(today.getDate() - 30);

    const [meta, setMeta] = useState<MetaResponse | null>(null);
    const [tickets, setTickets] = useState<Ticket[]>([]);

    const [fromDate, setFromDate] = useState(dateToInput(thirtyDaysAgo));
    const [toDate, setToDate] = useState(dateToInput(today));
    const [status, setStatus] = useState<StatusFilter>('UNCOMPLETED');
    const [executorId, setExecutorId] = useState('');

    const [activeTab, setActiveTab] = useState<TicketType>(
        localStorage.getItem('activeTabTicketsV2') === 'QAROMI' ? 'QAROMI' : 'SERVICE'
    );

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [modal, setModal] = useState<ModalType>(null);
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
    const [ticketEvents, setTicketEvents] = useState<TicketEvent[]>([]);
    const [ticketAttachments, setTicketAttachments] = useState<TicketAttachment[]>([]);

    const [addForm, setAddForm] = useState<AddForm>(() => createAddForm(activeTab));
    const [referrerSearch, setReferrerSearch] = useState('');

    const [editForm, setEditForm] = useState<EditForm>({
        customerName: '',
        customerPhone: '',
        customerAddress: '',
        serviceId: '',
        productId: '',
        quantity: 1,
        delivererEmployeeId: '',
        notes: '',
        executionDate: '',
        revenue: ''
    });

    const [completeDate, setCompleteDate] = useState(dateToInput(today));
    const [completeRevenue, setCompleteRevenue] = useState('');
    const [cancelReason, setCancelReason] = useState('');

    const isManager = meta?.isManager ?? (user.role === 1 || user.role === 2);
    const canCreate = meta?.canCreate ?? [1, 2, 3, 4].includes(user.role);
    const canOperate = meta?.canOperate ?? [1, 2, 3].includes(user.role);
    const isEmployeeUser = user.role === 4;

    useEffect(() => {
        if (modal !== 'detail' || !selectedTicket) return;
        Promise.all([
            fetch(`/api/operations/tickets/${selectedTicket.id}/timeline`, { credentials:'include' }).then(r=>r.json()),
            fetch(`/api/ticket-assets/ticket/${selectedTicket.id}`, { credentials:'include' }).then(r=>r.json())
        ]).then(([events,assets])=>{setTicketEvents(events.events||[]);setTicketAttachments(assets.attachments||[])}).catch(()=>{setTicketEvents([]);setTicketAttachments([])});
    }, [modal, selectedTicket]);

    async function uploadTicketAttachment(file: File) {
        if (!selectedTicket) return;
        const uploadFile=file.type.startsWith('image/')?await compressBrowserImage(file):file;
        const form=new FormData();form.append('file',uploadFile);
        const response=await fetch(`/api/ticket-assets/ticket/${selectedTicket.id}`,{method:'POST',credentials:'include',body:form});
        const result=await response.json();if(!response.ok)throw new Error(result.message||'Không tải được tệp');
        const assets=await fetch(`/api/ticket-assets/ticket/${selectedTicket.id}`,{credentials:'include'}).then(r=>r.json());setTicketAttachments(assets.attachments||[]);
    }

    async function deleteTicketAttachment(attachment: TicketAttachment) {
        if (!selectedTicket || !window.confirm(`Xóa ảnh/chứng từ “${attachment.originalName}”?\nThao tác này không thể hoàn tác.`)) return;
        setBusy(true); setError('');
        try {
            const response=await fetch(`/api/ticket-assets/file/${attachment.id}`,{method:'DELETE',credentials:'include'});
            const result=await response.json().catch(()=>({}));
            if(!response.ok||result.success===false)throw new Error(result.message||'Không thể xóa ảnh/chứng từ');
            setTicketAttachments(items=>items.filter(item=>item.id!==attachment.id));
            setSuccess(result.message||'Đã xóa ảnh/chứng từ');
        } catch(error) { setError(error instanceof Error?error.message:'Không thể xóa ảnh/chứng từ'); }
        finally { setBusy(false); }
    }

    const visibleTickets = useMemo(
        () => tickets.filter(ticket => ticket.ticketType === activeTab),
        [tickets, activeTab]
    );

    const filteredEmployees = useMemo(() => {
        const keyword = normalizeText(referrerSearch);

        if (!keyword) return meta?.employees || [];

        return (meta?.employees || []).filter(employee =>
            normalizeText(`${employee.fullName} ${employee.departmentName || ''}`).includes(keyword)
        );
    }, [meta, referrerSearch]);

    const selectedExecutor = useMemo(
        () => meta?.executors.find(ex => String(ex.id) === addForm.executorDepartmentId),
        [meta, addForm.executorDepartmentId]
    );

    const isOfficeDelivery =
        addForm.ticketType === 'QAROMI' &&
        normalizeText(selectedExecutor?.name).includes('van phong');

    const phoneRequired = !isOfficeDelivery;

    useEffect(() => {
        loadMeta();
        loadTickets();
    }, []);

    useEffect(() => {
        document.body.classList.toggle('modal-open-body', modal !== null);
        return () => document.body.classList.remove('modal-open-body');
    }, [modal]);

    useEffect(() => {
        if (!success) return;
        const timer = window.setTimeout(() => setSuccess(''), 3500);
        return () => window.clearTimeout(timer);
    }, [success]);

    async function apiAction(url: string, method: string, body?: unknown) {
        const response = await fetch(url, {
            method,
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: body !== undefined ? JSON.stringify(body) : undefined
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || data.success === false) {
            throw new Error(data.message || 'Không thể thực hiện thao tác');
        }

        return data;
    }

    async function loadMeta() {
        try {
            const response = await fetch('/api/tickets/meta', { credentials: 'include' });
            const data: MetaResponse = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || 'Không thể tải dữ liệu cấu hình');
            }

            setMeta(data);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể tải dữ liệu cấu hình');
        }
    }

    async function loadTickets(nextStatus: StatusFilter = status) {
        setLoading(true);
        setError('');

        try {
            const params = new URLSearchParams({
                fromDate,
                toDate,
                status: nextStatus
            });

            if (executorId) params.set('executorId', executorId);

            const response = await fetch(`/api/tickets?${params.toString()}`, {
                credentials: 'include'
            });

            const data: TicketsResponse = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || 'Không thể tải danh sách Ticket');
            }

            setTickets(data.tickets || []);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể tải danh sách Ticket');
        } finally {
            setLoading(false);
        }
    }

    function changeTab(tab: TicketType) {
        setActiveTab(tab);
        localStorage.setItem('activeTabTicketsV2', tab);
    }

    function changeStatus(nextStatus: StatusFilter) {
        setStatus(nextStatus);
        loadTickets(nextStatus);
    }

    function openAddModal() {
        const nextForm = createAddForm(activeTab);

        if (isEmployeeUser && meta?.currentEmployee) {
            nextForm.referrerEmployeeId = String(meta.currentEmployee.id);
        }

        setAddForm(nextForm);
        setReferrerSearch('');
        setError('');
        setModal('add');
    }

    function closeModal() {
        if (busy) return;
        setModal(null);
        setSelectedTicket(null);
        setCancelReason('');
    }

    function updateService(index: number, value: string) {
        const values = [...addForm.serviceIds];
        values[index] = value;
        setAddForm({ ...addForm, serviceIds: values });
    }

    function updateProduct(index: number, field: 'productId' | 'quantity', value: string | number) {
        const values = addForm.products.map((item, i) =>
            i === index ? { ...item, [field]: value } : item
        );

        setAddForm({ ...addForm, products: values });
    }

    async function handleCreate(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError('');

        try {
            const serviceIds = addForm.serviceIds.filter(Boolean);
            const products = addForm.products
                .filter(item => item.productId && Number(item.quantity) > 0)
                .map(item => ({
                    productId: Number(item.productId),
                    quantity: Number(item.quantity)
                }));

            if (addForm.ticketType === 'SERVICE' && serviceIds.length === 0) {
                throw new Error('Vui lòng chọn ít nhất 1 Dịch vụ');
            }

            if (addForm.ticketType === 'QAROMI' && products.length === 0) {
                throw new Error('Vui lòng chọn ít nhất 1 Sản phẩm Qaromi');
            }

            if (!isEmployeeUser && !addForm.referrerEmployeeId) {
                throw new Error('Vui lòng chọn Người giới thiệu');
            }

            if (isEmployeeUser && !meta?.currentEmployee) {
                throw new Error('Tài khoản chưa được liên kết với Nhân sự');
            }

            if (!addForm.executorDepartmentId) {
                throw new Error('Vui lòng chọn Đơn vị thực hiện');
            }

            if (phoneRequired && !addForm.customerPhone.trim()) {
                throw new Error('Vui lòng nhập Số điện thoại Khách hàng');
            }

            const payload = {
                ticketType: addForm.ticketType,
                customerName: addForm.customerName,
                customerPhone: addForm.customerPhone,
                customerAddress: addForm.customerAddress,
                referrerEmployeeId: isEmployeeUser
                    ? (meta?.currentEmployee?.id || null)
                    : Number(addForm.referrerEmployeeId),
                executorDepartmentId: Number(addForm.executorDepartmentId),
                serviceIds: serviceIds.map(Number),
                products,
                deliveryType: addForm.deliveryType,
                otherDelivererEmployeeId: addForm.otherDelivererEmployeeId
                    ? Number(addForm.otherDelivererEmployeeId)
                    : null,
                notes: addForm.notes
            };

            const result = await apiAction('/api/tickets', 'POST', payload);

            changeTab(addForm.ticketType);
            setModal(null);
            setSuccess(result.message || 'Đã tạo Ticket thành công!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể tạo Ticket');
        } finally {
            setBusy(false);
        }
    }

    function openEditModal(ticket: Ticket) {
        setSelectedTicket(ticket);

        setEditForm({
            customerName: ticket.customerName || '',
            customerPhone: ticket.customerPhone || '',
            customerAddress: ticket.customerAddress || '',
            serviceId: ticket.serviceId ? String(ticket.serviceId) : '',
            productId: ticket.productId ? String(ticket.productId) : '',
            quantity: ticket.quantity || 1,
            delivererEmployeeId: ticket.delivererEmployeeId
                ? String(ticket.delivererEmployeeId)
                : '',
            notes: ticket.notes || '',
            executionDate: ticket.executionDate || '',
            revenue: ticket.revenue ? Number(ticket.revenue).toLocaleString('vi-VN') : ''
        });

        setError('');
        setModal('edit');
    }

    async function openDetailModal(ticket: Ticket) {
        setBusy(true);
        setError('');

        try {
            const response = await fetch(`/api/tickets/${ticket.id}`, { credentials: 'include' });
            const result = await response.json().catch(() => ({}));

            if (!response.ok || result.success === false) {
                throw new Error(result.message || 'Không thể xem chi tiết Ticket');
            }

            setSelectedTicket(result.ticket as Ticket);
            setTicketEvents([]);
            setTicketAttachments([]);
            setModal('detail');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể xem chi tiết Ticket');
        } finally {
            setBusy(false);
        }
    }

    async function handleEdit(event: FormEvent) {
        event.preventDefault();

        if (!selectedTicket) return;

        setBusy(true);
        setError('');

        try {
            const payload = {
                customerName: editForm.customerName,
                customerPhone: editForm.customerPhone,
                customerAddress: editForm.customerAddress,
                notes: editForm.notes,

                serviceId:
                    selectedTicket.ticketType === 'SERVICE'
                        ? Number(editForm.serviceId)
                        : null,

                productId:
                    selectedTicket.ticketType === 'QAROMI'
                        ? Number(editForm.productId)
                        : null,

                quantity:
                    selectedTicket.ticketType === 'QAROMI'
                        ? Number(editForm.quantity)
                        : 1,

                delivererEmployeeId:
                    editForm.delivererEmployeeId
                        ? Number(editForm.delivererEmployeeId)
                        : null,

                executionDate:
                    selectedTicket.status === 'COMPLETED'
                        ? editForm.executionDate
                        : null,

                revenue:
                    selectedTicket.status === 'COMPLETED'
                        ? currencyNumber(editForm.revenue)
                        : null
            };

            const result = await apiAction(
                `/api/tickets/${selectedTicket.id}`,
                'PUT',
                payload
            );

            setModal(null);
            setSuccess(result.message || 'Đã lưu thay đổi!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể sửa Ticket');
        } finally {
            setBusy(false);
        }
    }

    async function handleStatus(ticketId: number, nextStatus: string) {
        if (!nextStatus) return;

        setBusy(true);
        setError('');

        try {
            const result = await apiAction(
                `/api/tickets/${ticketId}/status`,
                'PATCH',
                { status: nextStatus }
            );

            setSuccess(result.message || 'Đã cập nhật tiến độ!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái');
        } finally {
            setBusy(false);
        }
    }

    function openCompleteModal(ticket: Ticket) {
        const estimate =
            ticket.ticketType === 'QAROMI'
                ? ticket.productPrice * ticket.quantity
                : ticket.servicePrice;

        setSelectedTicket(ticket);
        setCompleteDate(dateToInput(new Date()));
        setCompleteRevenue(estimate ? Number(estimate).toLocaleString('vi-VN') : '');
        setError('');
        setModal('complete');
    }

    async function handleComplete(event: FormEvent) {
        event.preventDefault();
        if (!selectedTicket) return;

        setBusy(true);
        setError('');

        try {
            const result = await apiAction(
                `/api/tickets/${selectedTicket.id}/complete`,
                'POST',
                {
                    executionDate: completeDate,
                    revenue: currencyNumber(completeRevenue)
                }
            );

            setModal(null);
            setSuccess(result.message || 'Đã hoàn thành Ticket!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể hoàn thành Ticket');
        } finally {
            setBusy(false);
        }
    }

    function openCancelModal(ticket: Ticket) {
        setSelectedTicket(ticket);
        setCancelReason('');
        setError('');
        setModal('cancel');
    }

    async function handleCancel(event: FormEvent) {
        event.preventDefault();
        if (!selectedTicket) return;

        setBusy(true);
        setError('');

        try {
            const result = await apiAction(
                `/api/tickets/${selectedTicket.id}/cancel-request`,
                'POST',
                { reason: cancelReason }
            );

            setModal(null);
            setSuccess(result.message || 'Đã gửi yêu cầu Hủy!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể gửi yêu cầu Hủy');
        } finally {
            setBusy(false);
        }
    }

    async function approveCancel(ticket: Ticket) {
        if (!window.confirm(`Phê duyệt HỦY Ticket #${ticket.id}?`)) return;

        setBusy(true);
        setError('');

        try {
            const result = await apiAction(
                `/api/tickets/${ticket.id}/cancel-approve`,
                'POST'
            );

            setSuccess(result.message || 'Đã phê duyệt Hủy!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể duyệt Hủy');
        } finally {
            setBusy(false);
        }
    }

    async function rejectCancel(ticket: Ticket) {
        if (!window.confirm(
            `Không duyệt Hủy Ticket #${ticket.id}?\nTicket sẽ quay lại trạng thái "Chưa liên lạc".`
        )) return;

        setBusy(true);
        setError('');

        try {
            const result = await apiAction(
                `/api/tickets/${ticket.id}/cancel-reject`,
                'POST'
            );

            setSuccess(result.message || 'Đã không duyệt Hủy!');
            await loadTickets();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Không thể xử lý yêu cầu Hủy');
        } finally {
            setBusy(false);
        }
    }

    function canEdit(ticket: Ticket) {
        if (!canOperate) return false;

        return isManager ||
            !['COMPLETED', 'CANCELLED', 'CANCEL_REQ'].includes(ticket.status);
    }

    function isOpen(ticket: Ticket) {
        return OPEN_STATUSES.includes(ticket.status);
    }

    function renderActions(ticket: Ticket) {
        if (!canOperate) {
            return (
                <button type="button" className="action-btn edit" onClick={() => void openDetailModal(ticket)} disabled={busy}>
                    <i className="fa-solid fa-eye"></i> Xem chi tiết
                </button>
            );
        }

        if (ticket.status === 'CANCEL_REQ' && isManager) {
            return (
                <div className="action-buttons">
                    <button
                        type="button"
                        className="action-btn edit"
                        onClick={() => void openDetailModal(ticket)}
                        disabled={busy}
                    >
                        <i className="fa-solid fa-eye"></i>
                        Xem chi tiết
                    </button>

                    <div className="cancel-reason">
                        <strong>Lý do hủy:</strong> {ticket.cancelReason || 'Không rõ'}
                    </div>

                    <button
                        type="button"
                        className="action-btn approve"
                        onClick={() => approveCancel(ticket)}
                        disabled={busy}
                    >
                        <i className="fa-solid fa-check"></i>
                        Duyệt Hủy
                    </button>

                    <button
                        type="button"
                        className="action-btn reject"
                        onClick={() => rejectCancel(ticket)}
                        disabled={busy}
                    >
                        Không duyệt
                    </button>

                    <button
                        type="button"
                        className="action-btn edit"
                        onClick={() => openEditModal(ticket)}
                    >
                        <i className="fa-solid fa-pen"></i>
                        Sửa
                    </button>
                </div>
            );
        }

        const waitingForPersonalDelivery =
            ticket.ticketType === 'QAROMI' &&
            Boolean(ticket.delivererEmployeeId) &&
            !['DELIVERED', 'SETTLED'].includes(String(ticket.deliveryStatus));

        const hasPersonalDeliverer =
            ticket.ticketType === 'QAROMI' && Boolean(ticket.delivererEmployeeId);

        return (
            <div className="action-buttons">
                <button
                    type="button"
                    className="action-btn edit"
                    onClick={() => void openDetailModal(ticket)}
                    disabled={busy}
                >
                    <i className="fa-solid fa-eye"></i>
                    Xem chi tiết
                </button>

                {canEdit(ticket) ? (
                    <button
                        type="button"
                        className="action-btn edit"
                        onClick={() => openEditModal(ticket)}
                    >
                        <i className="fa-solid fa-pen"></i>
                        Sửa
                    </button>
                ) : (
                    <span className="locked-badge">
                        <i className="fa-solid fa-lock"></i>
                        Đã khóa
                    </span>
                )}

                {isOpen(ticket) && (
                    <>
                        {!hasPersonalDeliverer && <select
                            className="action-select"
                            value=""
                            disabled={busy}
                            onChange={e => handleStatus(ticket.id, e.target.value)}
                        >
                            <option value="" disabled>Tiến độ</option>
                            <option value="CHUA_LIEN_LAC">Chưa liên lạc</option>
                            <option value="CHUA_HEN_DUOC">Chưa hẹn được lịch</option>
                            <option value="HEN_LICH_KHAC">Hẹn sang lịch khác</option>
                            <option value="DA_HEN_LICH">Đã hẹn lịch</option>
                        </select>}

                        {waitingForPersonalDelivery ? (
                            <span className="delivery-waiting-lock" title="Chỉ được chốt sau khi người giao xác nhận đã giao khách">
                                <i className="fa-solid fa-hourglass-half"></i>
                                {ticket.deliveryStatus === 'HANDED_OVER'
                                    ? 'Đang giao — Chưa thể chốt'
                                    : 'Chờ bàn giao — Chưa thể chốt'}
                            </span>
                        ) : (
                            <button
                                type="button"
                                className="action-btn complete"
                                onClick={() => openCompleteModal(ticket)}
                            >
                                <i className="fa-solid fa-check"></i>
                                {ticket.ticketType === 'QAROMI' && ticket.deliveryStatus === 'DELIVERED'
                                    ? 'Đối soát & hoàn thành'
                                    : ticket.ticketType === 'QAROMI' ? 'Chốt đơn' : 'Hoàn thành'}
                            </button>
                        )}

                        <button
                            type="button"
                            className="action-btn cancel"
                            onClick={() => openCancelModal(ticket)}
                            title="Yêu cầu Hủy"
                        >
                            <i className="fa-solid fa-xmark"></i>
                        </button>
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="ticket-page">
            <div className="page-title-row">
                <div>
                    <h1 className="module-title">
                        <i className="fa-solid fa-clipboard-list"></i>
                        {isEmployeeUser ? 'Đơn hàng của tôi' : 'Quản lý & Xử lý Yêu cầu'}
                    </h1>

                    <p>
                        {isEmployeeUser
                            ? 'Tạo yêu cầu mới và theo dõi tiến độ các đơn do bạn giới thiệu'
                            : 'Quản lý Dịch vụ Gia tăng và Nước Qaromi'}
                    </p>
                </div>

                {canCreate && (
                    <button type="button" className="btn-main" onClick={openAddModal}>
                        <i className="fa-solid fa-plus"></i>
                        Tạo Ticket Mới
                    </button>
                )}
            </div>

            {success && (
                <div className="success-message">
                    <i className="fa-solid fa-circle-check"></i>
                    {success}
                </div>
            )}

            {error && (
                <div className="error-message">
                    <i className="fa-solid fa-triangle-exclamation"></i>
                    {error}
                </div>
            )}

            <section className="filter-panel">
                <div className="filter-field">
                    <label>Từ ngày</label>
                    <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} />
                </div>

                <div className="filter-field">
                    <label>Đến ngày</label>
                    <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} />
                </div>

                {isManager && (
                    <div className="filter-field executor-filter">
                        <label>Đơn vị thực hiện</label>

                        <select value={executorId} onChange={e => setExecutorId(e.target.value)}>
                            <option value="">Tất cả Đơn vị</option>

                            {meta?.executors.map(executor => (
                                <option key={executor.id} value={executor.id}>
                                    {executor.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div className="filter-field status-filter">
                    <label>Trạng thái</label>

                    <div className="status-filter-buttons">
                        <button
                            type="button"
                            className={status === 'UNCOMPLETED' ? 'active processing' : ''}
                            onClick={() => changeStatus('UNCOMPLETED')}
                        >
                            Đang xử lý
                        </button>

                        <button
                            type="button"
                            className={status === 'COMPLETED' ? 'active completed' : ''}
                            onClick={() => changeStatus('COMPLETED')}
                        >
                            Đã hoàn thành
                        </button>

                        {isManager && (
                            <button
                                type="button"
                                className={status === 'CANCEL_REQ' ? 'active cancel' : ''}
                                onClick={() => changeStatus('CANCEL_REQ')}
                            >
                                Chờ duyệt Hủy
                            </button>
                        )}

                        <button
                            type="button"
                            className={status === 'ALL' ? 'active all' : ''}
                            onClick={() => changeStatus('ALL')}
                        >
                            Tất cả
                        </button>
                    </div>
                </div>

                <button type="button" className="btn-filter" onClick={() => loadTickets()}>
                    <i className="fa-solid fa-filter"></i>
                    Lọc
                </button>
            </section>

            <div className="ticket-tabs">
                <button
                    type="button"
                    className={activeTab === 'SERVICE' ? 'active service' : ''}
                    onClick={() => changeTab('SERVICE')}
                >
                    <i className="fa-solid fa-wrench"></i>
                    Dịch vụ Gia tăng
                    <span>{tickets.filter(t => t.ticketType === 'SERVICE').length}</span>
                </button>

                <button
                    type="button"
                    className={activeTab === 'QAROMI' ? 'active qaromi' : ''}
                    onClick={() => changeTab('QAROMI')}
                >
                    <i className="fa-solid fa-bottle-water"></i>
                    Nước Qaromi
                    <span>{tickets.filter(t => t.ticketType === 'QAROMI').length}</span>
                </button>
            </div>

            <section className="data-panel ticket-list-panel">
                {loading ? (
                    <div className="page-loading">
                        <i className="fa-solid fa-spinner fa-spin"></i>
                        Đang tải danh sách...
                    </div>
                ) : (
                    <div className="responsive-table">
                        <table className="main-table ticket-management-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Khách hàng</th>
                                    <th>{activeTab === 'SERVICE' ? 'Dịch vụ yêu cầu' : 'Sản phẩm (SL)'}</th>
                                    <th>Nguồn Giới thiệu</th>
                                    <th>Trạng thái</th>
                                    <th>Chốt & D.Thu</th>
                                    <th className="action-column">Thao tác</th>
                                </tr>
                            </thead>

                            <tbody>
                                {visibleTickets.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="empty-row">Không có dữ liệu phù hợp.</td>
                                    </tr>
                                ) : visibleTickets.map(ticket => (
                                    <tr key={ticket.id}>
                                        <td data-label="ID" className="id-cell">#{ticket.id}</td>

                                        <td data-label="Khách hàng">
                                            <strong>{ticket.customerName}</strong>
                                            <small className="phone-text">{ticket.customerPhone || 'Không rõ'}</small>
                                        </td>

                                        <td data-label={activeTab === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}>
                                            <strong className={activeTab === 'SERVICE' ? 'service-text' : 'qaromi-text'}>
                                                {activeTab === 'SERVICE'
                                                    ? ticket.serviceName
                                                    : ticket.productName}
                                            </strong>

                                            {activeTab === 'QAROMI' && (
                                                <span className="quantity-badge">
                                                    SL: {ticket.quantity} {ticket.productUnit || ''}
                                                </span>
                                            )}

                                            <small className="executor-text">
                                                <i className="fa-solid fa-building-user"></i>
                                                {' '}{ticket.executorName || '-'}
                                            </small>

                                            {ticket.notes && (
                                                <small>
                                                    <i className="fa-solid fa-pen-clip"></i>
                                                    {' '}{ticket.notes}
                                                </small>
                                            )}
                                        </td>

                                        <td data-label="Nguồn giới thiệu">
                                            <strong>{ticket.referrerName || '-'}</strong>
                                            <small>({ticket.referrerDepartmentName || '-'})</small>
                                        </td>

                                        <td data-label="Trạng thái">
                                            <div className="ticket-status-stack">
                                                {!ticket.delivererEmployeeId && <>
                                                    <small className="status-kind-label">Xử lý khách</small>
                                                    <span className={`status-badge ${getStatusClass(ticket.status)}`}>
                                                        {getStatusLabel(ticket.status)}
                                                    </span>
                                                </>}
                                                {ticket.ticketType === 'QAROMI' && ticket.deliveryStatus && (
                                                    <>
                                                        <small className="status-kind-label delivery">Vận chuyển</small>
                                                        <span className={`delivery-progress-badge ${getDeliveryStatusClass(ticket.deliveryStatus)}`}>
                                                            <i className="fa-solid fa-truck"></i>
                                                            {DELIVERY_STATUS_LABELS[ticket.deliveryStatus] || ticket.deliveryStatus}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </td>

                                        <td data-label="Doanh thu">
                                            {ticket.status === 'COMPLETED' ? (
                                                <>
                                                    <strong className="revenue-text">
                                                        {formatCurrency(ticket.revenue)}
                                                    </strong>
                                                    <small>{formatDate(ticket.executionDate)}</small>
                                                </>
                                            ) : (
                                                <span className="muted-text">-</span>
                                            )}
                                        </td>

                                        <td data-label="Thao tác" className="action-column">
                                            {renderActions(ticket)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {modal === 'detail' && selectedTicket && (
                <Modal title={`Chi tiết Ticket #${selectedTicket.id}`} icon="fa-solid fa-eye" tone="primary" onClose={closeModal}
                    footer={<button type="button" className="modal-btn secondary" onClick={closeModal}>Đóng</button>}>
                    <div className="employee-ticket-detail">
                        <div><strong>Loại đơn</strong><span>{selectedTicket.ticketType === 'QAROMI' ? 'Nước Qaromi' : 'Dịch vụ Gia tăng'}</span></div>
                        <div><strong>Khách hàng</strong><span>{selectedTicket.customerName}</span></div>
                        <div><strong>Số điện thoại</strong><span>{selectedTicket.customerPhone || 'Không rõ'}</span></div>
                        <div><strong>Địa chỉ</strong><span>{selectedTicket.customerAddress || '-'}</span></div>
                        <div><strong>Nội dung</strong><span>{selectedTicket.ticketType === 'QAROMI' ? `${selectedTicket.productName || '-'} — ${selectedTicket.quantity} ${selectedTicket.productUnit || ''}` : selectedTicket.serviceName || '-'}</span></div>
                        <div><strong>Đơn vị thực hiện</strong><span>{selectedTicket.executorName || '-'}</span></div>
                        <div><strong>Người giới thiệu</strong><span>{selectedTicket.referrerName || '-'} ({selectedTicket.referrerDepartmentName || '-'})</span></div>
                        <div><strong>Trạng thái hiện tại</strong><span className={`status-badge ${getStatusClass(selectedTicket.status)}`}>{getStatusLabel(selectedTicket.status)}</span></div>
                        <div><strong>Ngày tiếp nhận</strong><span>{formatDate(selectedTicket.receivedDate)}</span></div>
                        <div><strong>Ngày hẹn / thực hiện</strong><span>{selectedTicket.executionDate ? formatDate(selectedTicket.executionDate) : 'Chưa có'}</span></div>
                        <div><strong>Ghi chú</strong><span>{selectedTicket.notes || 'Không có'}</span></div>
                        {selectedTicket.cancelReason && <div><strong>Lý do hủy</strong><span>{selectedTicket.cancelReason}</span></div>}
                        {selectedTicket.status === 'COMPLETED' && <div><strong>Doanh thu</strong><span className="revenue-text">{formatCurrency(selectedTicket.revenue)}</span></div>}
                        {selectedTicket.ticketType === 'QAROMI' && <>
                            <div><strong>Người giao</strong><span>{selectedTicket.delivererName || 'Chưa phân công'}</span></div>
                            <div><strong>Trạng thái vận chuyển</strong><span>{DELIVERY_STATUS_LABELS[selectedTicket.deliveryStatus || ''] || 'Chưa có vận chuyển'}</span></div>
                            <div><strong>Cước vận chuyển</strong><span>{formatCurrency(selectedTicket.deliveryTotalFee)}</span></div>
                            {selectedTicket.handedOverAt && <div><strong>Nhận hàng lúc</strong><span>{selectedTicket.handedOverAt}</span></div>}
                            {selectedTicket.deliveredAt && <div><strong>Giao khách lúc</strong><span>{selectedTicket.deliveredAt}</span></div>}
                            {selectedTicket.settledAt && <div><strong>Đối soát lúc</strong><span>{selectedTicket.settledAt}</span></div>}
                        </>}
                    </div>
                    <section className="ticket-phase3-section"><h4>Ảnh và chứng từ</h4><div className="ticket-asset-grid">{ticketAttachments.map(a=><article key={a.id}><a href={a.url} target="_blank" rel="noreferrer">{a.mimeType.startsWith('image/')?<img src={a.url} alt={a.caption||a.originalName}/>:<span className="ticket-pdf">PDF</span>}<small>{a.originalName}</small></a><button type="button" className="ticket-asset-delete" onClick={()=>void deleteTicketAttachment(a)} disabled={busy} title="Xóa ảnh/chứng từ"><i className="fa-solid fa-trash"></i> Xóa</button></article>)}</div>{ticketAttachments.length===0&&<p>Chưa có ảnh hoặc chứng từ.</p>}<label className="ticket-upload">＋ Đính kèm ảnh/PDF<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const file=e.target.files?.[0];if(file)void uploadTicketAttachment(file).catch(err=>setError(err.message));e.currentTarget.value='' }}/></label></section>
                    <section className="ticket-phase3-section"><h4>Timeline thay đổi</h4><div className="ticket-event-list">{ticketEvents.map(e=><article key={e.id}><i></i><div><strong>{eventLabel(e.eventType)}</strong><small>{e.actorName||'Hệ thống'} · {new Date(e.createdAt).toLocaleString('vi-VN')}</small>{e.details&&<p>{e.details}</p>}</div></article>)}</div>{ticketEvents.length===0&&<p>Chưa có lịch sử chi tiết.</p>}</section>
                </Modal>
            )}

            {/* ======================== TẠO TICKET ======================== */}

            {modal === 'add' && meta && (
                <Modal
                    title="TẠO YÊU CẦU MỚI"
                    icon="fa-solid fa-plus"
                    tone="primary"
                    wide
                    onClose={closeModal}
                    footer={
                        <>
                            <button type="button" className="modal-btn secondary" onClick={closeModal}>
                                Đóng
                            </button>

                            <button
                                type="submit"
                                form="add-ticket-form"
                                className="modal-btn primary"
                                disabled={busy}
                            >
                                {busy
                                    ? <><i className="fa-solid fa-spinner fa-spin"></i> ĐANG TẠO...</>
                                    : <><i className="fa-solid fa-check"></i> TẠO YÊU CẦU</>}
                            </button>
                        </>
                    }
                >
                    <form id="add-ticket-form" onSubmit={handleCreate}>
                        <div className="ticket-type-switch">
                            <button
                                type="button"
                                className={addForm.ticketType === 'SERVICE' ? 'service active' : 'service'}
                                onClick={() => setAddForm({ ...addForm, ticketType: 'SERVICE' })}
                            >
                                <i className="fa-solid fa-wrench"></i>
                                DỊCH VỤ
                            </button>

                            <button
                                type="button"
                                className={addForm.ticketType === 'QAROMI' ? 'qaromi active' : 'qaromi'}
                                onClick={() => setAddForm({ ...addForm, ticketType: 'QAROMI' })}
                            >
                                <i className="fa-solid fa-bottle-water"></i>
                                QAROMI
                            </button>
                        </div>

                        {isEmployeeUser ? (
                            <div className="modal-section">
                                <div className="modal-section-title">
                                    Người giới thiệu
                                </div>

                                <div className="employee-option selected employee-self-box">
                                    <i className="fa-solid fa-user-check"></i>
                                    <span>
                                        <strong>{meta.currentEmployee?.fullName || user.fullName}</strong>
                                        <small>
                                            {meta.currentEmployee?.departmentName || 'Phòng ban theo hồ sơ nhân sự'}
                                        </small>
                                    </span>
                                </div>

                                <div className="delivery-fee-note">
                                    Employee User chỉ được tạo đơn với chính mình là Người giới thiệu.
                                </div>
                            </div>
                        ) : (
                            <div className="modal-section">
                                <div className="modal-section-title required">
                                    Người giới thiệu *
                                </div>

                                <input
                                    type="text"
                                    className="modal-input"
                                    value={referrerSearch}
                                    onChange={e => setReferrerSearch(e.target.value)}
                                    placeholder="🔍 Gõ tên nhân viên hoặc phòng ban để lọc..."
                                />

                                <div className="employee-picker">
                                    {filteredEmployees.map(employee => (
                                        <label
                                            key={employee.id}
                                            className={`employee-option ${
                                                addForm.referrerEmployeeId === String(employee.id) ? 'selected' : ''
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="referrer"
                                                value={employee.id}
                                                checked={addForm.referrerEmployeeId === String(employee.id)}
                                                onChange={() =>
                                                    setAddForm({
                                                        ...addForm,
                                                        referrerEmployeeId: String(employee.id)
                                                    })
                                                }
                                            />

                                            <span>
                                                <strong>{employee.fullName}</strong>
                                                <small>{employee.departmentName || 'Không rõ phòng ban'}</small>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="modal-form-grid">
                            <div className="modal-field">
                                <label className={phoneRequired ? 'required' : ''}>
                                    Số điện thoại KH {phoneRequired ? '*' : '(Không bắt buộc)'}
                                </label>

                                <input
                                    className="modal-input"
                                    value={addForm.customerPhone}
                                    onChange={e => setAddForm({ ...addForm, customerPhone: e.target.value })}
                                    required={phoneRequired}
                                />
                            </div>

                            <div className="modal-field">
                                <label className="required">Tên Khách hàng *</label>

                                <input
                                    className="modal-input"
                                    value={addForm.customerName}
                                    onChange={e => setAddForm({ ...addForm, customerName: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="modal-field full">
                                <label>Địa chỉ</label>

                                <input
                                    className="modal-input"
                                    value={addForm.customerAddress}
                                    onChange={e => setAddForm({ ...addForm, customerAddress: e.target.value })}
                                />
                            </div>

                            <div className="modal-field full">
                                <label className="required">Giao cho Đơn vị *</label>

                                <select
                                    className="modal-select executor-select"
                                    value={addForm.executorDepartmentId}
                                    onChange={e =>
                                        setAddForm({
                                            ...addForm,
                                            executorDepartmentId: e.target.value
                                        })
                                    }
                                    required
                                >
                                    <option value="">-- Chọn Đơn vị --</option>

                                    {meta.executors.map(executor => (
                                        <option key={executor.id} value={executor.id}>
                                            {executor.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {isOfficeDelivery && (
                            <div className="delivery-box">
                                <div className="delivery-title">
                                    <i className="fa-solid fa-truck"></i>
                                    Vận chuyển Khối Văn phòng
                                </div>

                                <label>
                                    <input
                                        type="radio"
                                        name="deliveryType"
                                        checked={addForm.deliveryType === 'referrer'}
                                        onChange={() =>
                                            setAddForm({
                                                ...addForm,
                                                deliveryType: 'referrer'
                                            })
                                        }
                                    />
                                    Chính người giới thiệu
                                </label>

                                <label>
                                    <input
                                        type="radio"
                                        name="deliveryType"
                                        checked={addForm.deliveryType === 'default'}
                                        onChange={() =>
                                            setAddForm({
                                                ...addForm,
                                                deliveryType: 'default'
                                            })
                                        }
                                    />
                                    <strong>{meta.defaultDelivererName}</strong>
                                    <small> — người giao mặc định</small>
                                </label>

                                {!isEmployeeUser && (
                                    <label>
                                        <input
                                            type="radio"
                                            name="deliveryType"
                                            checked={addForm.deliveryType === 'other'}
                                            onChange={() =>
                                                setAddForm({
                                                    ...addForm,
                                                    deliveryType: 'other'
                                                })
                                            }
                                        />
                                        Người khác
                                    </label>
                                )}

                                {!isEmployeeUser && addForm.deliveryType === 'other' && (
                                    <select
                                        className="modal-select"
                                        value={addForm.otherDelivererEmployeeId}
                                        onChange={e =>
                                            setAddForm({
                                                ...addForm,
                                                otherDelivererEmployeeId: e.target.value
                                            })
                                        }
                                        required
                                    >
                                        <option value="">-- Chọn người giao hàng --</option>

                                        {meta.employees.map(employee => (
                                            <option key={employee.id} value={employee.id}>
                                                {employee.fullName}
                                                {employee.departmentName
                                                    ? ` — ${employee.departmentName}`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                )}

                                <div className="delivery-fee-note">
                                    Phí vận chuyển hiện tại: <strong>{formatCurrency(meta.deliveryFee)}/SP</strong>
                                </div>
                            </div>
                        )}

                        {addForm.ticketType === 'SERVICE' ? (
                            <div className="modal-section">
                                <div className="modal-section-title required">
                                    Danh sách Dịch vụ — tối đa 3
                                </div>

                                {addForm.serviceIds.map((serviceId, index) => (
                                    <div className="item-line" key={index}>
                                        <span>{index + 1}</span>

                                        <select
                                            className="modal-select"
                                            value={serviceId}
                                            onChange={e => updateService(index, e.target.value)}
                                            required={index === 0}
                                        >
                                            <option value="">-- Chọn dịch vụ --</option>

                                            {meta.services.map(service => (
                                                <option key={service.id} value={service.id}>
                                                    {service.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="modal-section">
                                <div className="modal-section-title required">
                                    Danh sách Nước Qaromi — tối đa 3
                                </div>

                                {addForm.products.map((product, index) => (
                                    <div className="item-line product" key={index}>
                                        <span>{index + 1}</span>

                                        <select
                                            className="modal-select"
                                            value={product.productId}
                                            onChange={e =>
                                                updateProduct(index, 'productId', e.target.value)
                                            }
                                            required={index === 0}
                                        >
                                            <option value="">-- Chọn Sản phẩm --</option>

                                            {meta.products.map(item => (
                                                <option key={item.id} value={item.id}>
                                                    {item.name} ({item.unit})
                                                </option>
                                            ))}
                                        </select>

                                        <input
                                            type="number"
                                            min="1"
                                            className="modal-input quantity-input"
                                            value={product.quantity}
                                            onChange={e =>
                                                updateProduct(
                                                    index,
                                                    'quantity',
                                                    Math.max(1, Number(e.target.value))
                                                )
                                            }
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="modal-field">
                            <label>Ghi chú</label>

                            <textarea
                                className="modal-textarea"
                                rows={2}
                                value={addForm.notes}
                                onChange={e => setAddForm({ ...addForm, notes: e.target.value })}
                            />
                        </div>
                    </form>
                </Modal>
            )}

            {/* ======================== SỬA TICKET ======================== */}

            {modal === 'edit' && selectedTicket && meta && (
                <Modal
                    title={`Sửa thông tin Ticket #${selectedTicket.id}`}
                    icon="fa-solid fa-pen"
                    tone="warning"
                    onClose={closeModal}
                    footer={
                        <>
                            <button type="button" className="modal-btn secondary" onClick={closeModal}>
                                Đóng
                            </button>

                            <button
                                type="submit"
                                form="edit-ticket-form"
                                className="modal-btn warning"
                                disabled={busy}
                            >
                                {busy
                                    ? <><i className="fa-solid fa-spinner fa-spin"></i> ĐANG LƯU...</>
                                    : <><i className="fa-solid fa-floppy-disk"></i> LƯU THAY ĐỔI</>}
                            </button>
                        </>
                    }
                >
                    <form id="edit-ticket-form" onSubmit={handleEdit}>
                        <div className="modal-form-grid">
                            <div className="modal-field">
                                <label>SĐT Khách hàng</label>
                                <input
                                    className="modal-input"
                                    value={editForm.customerPhone}
                                    onChange={e => setEditForm({ ...editForm, customerPhone: e.target.value })}
                                />
                            </div>

                            <div className="modal-field">
                                <label className="required">Tên Khách hàng *</label>
                                <input
                                    className="modal-input"
                                    value={editForm.customerName}
                                    onChange={e => setEditForm({ ...editForm, customerName: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="modal-field full">
                                <label>Địa chỉ</label>
                                <input
                                    className="modal-input"
                                    value={editForm.customerAddress}
                                    onChange={e => setEditForm({ ...editForm, customerAddress: e.target.value })}
                                />
                            </div>
                        </div>

                        {selectedTicket.ticketType === 'SERVICE' ? (
                            <div className="modal-field">
                                <label className="service-label">Dịch vụ</label>

                                <select
                                    className="modal-select service-border"
                                    value={editForm.serviceId}
                                    onChange={e => setEditForm({ ...editForm, serviceId: e.target.value })}
                                    required
                                >
                                    {meta.services.map(service => (
                                        <option key={service.id} value={service.id}>
                                            {service.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <>
                                <div className="edit-product-grid">
                                    <div className="modal-field">
                                        <label className="qaromi-label">Nước Qaromi</label>

                                        <select
                                            className="modal-select qaromi-border"
                                            value={editForm.productId}
                                            onChange={e => setEditForm({ ...editForm, productId: e.target.value })}
                                            required
                                        >
                                            {meta.products.map(product => (
                                                <option key={product.id} value={product.id}>
                                                    {product.name} ({product.unit})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="modal-field">
                                        <label className="qaromi-label">Số lượng</label>

                                        <input
                                            type="number"
                                            min="1"
                                            className="modal-input qaromi-border"
                                            value={editForm.quantity}
                                            onChange={e =>
                                                setEditForm({
                                                    ...editForm,
                                                    quantity: Math.max(1, Number(e.target.value))
                                                })
                                            }
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="modal-field">
                                    <label className="delivery-label">
                                        <i className="fa-solid fa-truck"></i>
                                        Người giao hàng
                                    </label>

                                    <select
                                        className="modal-select delivery-border"
                                        value={editForm.delivererEmployeeId}
                                        onChange={e =>
                                            setEditForm({
                                                ...editForm,
                                                delivererEmployeeId: e.target.value
                                            })
                                        }
                                    >
                                        <option value="">-- Chưa chọn người giao --</option>

                                        {meta.employees.map(employee => (
                                            <option key={employee.id} value={employee.id}>
                                                {employee.fullName}
                                                {employee.departmentName
                                                    ? ` — ${employee.departmentName}`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </>
                        )}

                        <div className="modal-field">
                            <label>Ghi chú</label>
                            <textarea
                                className="modal-textarea"
                                rows={2}
                                value={editForm.notes}
                                onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                            />
                        </div>

                        {selectedTicket.status === 'COMPLETED' && isManager && (
                            <div className="completed-edit-box">
                                <div className="completed-edit-title">
                                    <i className="fa-solid fa-circle-check"></i>
                                    Sửa Chốt Hoàn thành
                                </div>

                                <div className="modal-form-grid">
                                    <div className="modal-field">
                                        <label>Ngày hoàn thành</label>
                                        <input
                                            type="date"
                                            className="modal-input"
                                            value={editForm.executionDate}
                                            onChange={e =>
                                                setEditForm({
                                                    ...editForm,
                                                    executionDate: e.target.value
                                                })
                                            }
                                            required
                                        />
                                    </div>

                                    <div className="modal-field">
                                        <label>Doanh thu (VNĐ)</label>
                                        <input
                                            className="modal-input revenue-input"
                                            value={editForm.revenue}
                                            onChange={e =>
                                                setEditForm({
                                                    ...editForm,
                                                    revenue: currencyInput(e.target.value)
                                                })
                                            }
                                            required
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </form>
                </Modal>
            )}

            {/* ======================== HOÀN THÀNH ======================== */}

            {modal === 'complete' && selectedTicket && (
                <Modal
                    title={selectedTicket.ticketType === 'QAROMI' ? 'Xác nhận Đã giao' : 'Chốt Hoàn thành'}
                    icon="fa-solid fa-circle-check"
                    tone="success"
                    onClose={closeModal}
                    footer={
                        <button
                            type="submit"
                            form="complete-ticket-form"
                            className="modal-btn success"
                            disabled={busy}
                        >
                            {busy ? 'ĐANG XỬ LÝ...' : 'XÁC NHẬN CHỐT'}
                        </button>
                    }
                >
                    <form id="complete-ticket-form" onSubmit={handleComplete}>
                        <div className="modal-field">
                            <label className="required">Ngày thực hiện *</label>

                            <input
                                type="date"
                                className="modal-input success-border"
                                value={completeDate}
                                onChange={e => setCompleteDate(e.target.value)}
                                required
                            />
                        </div>

                        <div className="modal-field">
                            <label className="required">Doanh thu thực tế (VNĐ) *</label>

                            <input
                                className="modal-input revenue-input success-border"
                                value={completeRevenue}
                                onChange={e => setCompleteRevenue(currencyInput(e.target.value))}
                                placeholder="0"
                                required
                            />
                        </div>
                    </form>
                </Modal>
            )}

            {/* ======================== HỦY ======================== */}

            {modal === 'cancel' && selectedTicket && (
                <Modal
                    title={`Yêu cầu Hủy Ticket #${selectedTicket.id}`}
                    icon="fa-solid fa-triangle-exclamation"
                    tone="danger"
                    onClose={closeModal}
                    footer={
                        <button
                            type="submit"
                            form="cancel-ticket-form"
                            className="modal-btn danger"
                            disabled={busy}
                        >
                            {busy ? 'ĐANG GỬI...' : 'GỬI YÊU CẦU HỦY'}
                        </button>
                    }
                >
                    <form id="cancel-ticket-form" onSubmit={handleCancel}>
                        <div className="modal-field">
                            <label className="required">Lý do Hủy *</label>

                            <textarea
                                className="modal-textarea danger-border"
                                rows={4}
                                value={cancelReason}
                                onChange={e => setCancelReason(e.target.value)}
                                placeholder="Nhập rõ lý do hủy..."
                                required
                                autoFocus
                            />
                        </div>
                    </form>
                </Modal>
            )}
        </div>
    );
}

function eventLabel(value:string){return({TICKET_CREATED:'Khởi tạo Ticket',TICKET_UPDATED:'Cập nhật thông tin',STATUS_CHANGED:'Đổi trạng thái',TICKET_COMPLETED:'Hoàn thành Ticket',CANCEL_REQUESTED:'Yêu cầu hủy',CANCEL_APPROVED:'Duyệt hủy',CANCEL_REJECTED:'Từ chối hủy',DELIVERY_RECEIVED:'Người giao nhận hàng',DELIVERY_COMPLETED:'Đã giao khách',ATTACHMENT_ADDED:'Thêm ảnh/chứng từ',ATTACHMENT_DELETED:'Xóa ảnh/chứng từ'} as Record<string,string>)[value]||value}
async function compressBrowserImage(file:File){const bitmap=await createImageBitmap(file);const scale=Math.min(1,1600/bitmap.width);const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Không thể nén ảnh')),'image/jpeg',.7));return new File([blob],`${file.name.replace(/\.[^.]+$/,'')}.jpg`,{type:'image/jpeg',lastModified:Date.now()})}
