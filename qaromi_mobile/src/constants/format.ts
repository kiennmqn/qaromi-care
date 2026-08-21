export function statusLabel(status: string) {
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

export function formatDate(value: string | null | undefined) {
    if (!value) return '-';

    const [year, month, day] = value.substring(0, 10).split('-');
    return day && month && year ? `${day}/${month}/${year}` : value;
}

export function formatMoney(value: number) {
    return `${new Intl.NumberFormat('vi-VN').format(value || 0)} đ`;
}

export function inputDate(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
