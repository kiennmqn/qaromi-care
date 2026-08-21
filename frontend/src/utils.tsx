export function formatNumber(value: number) {
    return new Intl.NumberFormat('vi-VN').format(value || 0);
}

export function formatCurrency(value: number) {
    return `${formatNumber(value)} đ`;
}

export function formatDate(value: string | null | undefined) {
    if (!value) return '-';

    const parts = value.substring(0, 10).split('-');
    if (parts.length !== 3) return value;

    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getStatusLabel(status: string) {
    const labels: Record<string, string> = {
        CHUA_LIEN_LAC: 'Chưa liên lạc',
        CHUA_HEN_DUOC: 'Chưa hẹn được lịch',
        HEN_LICH_KHAC: 'Hẹn sang lịch khác',
        DA_HEN_LICH: 'Đã hẹn lịch',
        CANCEL_REQ: 'Chờ duyệt Hủy',
        CANCELLED: 'Đã Hủy',
        COMPLETED: 'Hoàn thành'
    };

    return labels[status] || status;
}

export function getStatusClass(status: string) {
    if (status === 'COMPLETED') return 'status-completed';
    if (status === 'CANCELLED') return 'status-cancelled';
    if (status === 'CANCEL_REQ') return 'status-cancel-request';
    if (status === 'DA_HEN_LICH') return 'status-scheduled';
    if (status === 'CHUA_HEN_DUOC') return 'status-warning';
    if (status === 'HEN_LICH_KHAC') return 'status-info';

    return 'status-default';
}

export function dateToInput(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}