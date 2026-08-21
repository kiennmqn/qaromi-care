export interface AuthUser {
    id: number;
    username: string;
    fullName: string;
    role: number;
    departmentId: number | null;
    employeeId: number | null;
}

export interface MobileLoginResponse {
    success: boolean;
    message?: string;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
    user: AuthUser;
}

export interface TicketMetaItem {
    id: number;
    name: string;
    unit: string;
    defaultPrice: number;
}

export interface Executor {
    id: number;
    name: string;
}

export interface CurrentEmployee {
    id: number;
    fullName: string;
    departmentId: number | null;
    departmentName: string | null;
}

export type DeliveryEmployee = CurrentEmployee;

export interface TicketMetaResponse {
    success: boolean;
    message?: string;
    isManager: boolean;
    canCreate: boolean;
    canOperate: boolean;
    currentEmployee: CurrentEmployee | null;
    services: TicketMetaItem[];
    products: TicketMetaItem[];
    executors: Executor[];
    deliveryEmployees: DeliveryEmployee[];
    deliveryFee: number;
    defaultDelivererId: number;
    defaultDelivererName: string;
}

export interface Ticket {
    id: number;
    ticketType: 'SERVICE' | 'QAROMI';
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    serviceName: string | null;
    servicePrice?: number;
    productName: string | null;
    productPrice?: number;
    productUnit: string | null;
    quantity: number;
    executorName: string | null;
    status: string;
    revenue: number;
    receivedDate: string;
    executionDate: string | null;
    referrerName?: string | null;
    referrerDepartmentName?: string | null;
    notes?: string;
    cancelReason?: string;
    delivererEmployeeId?: number | null;
    delivererName?: string | null;
    deliveryStatus?: string | null;
    deliveryFeePerItem?: number;
    deliveryTotalFee?: number;
    deliveryNote?: string;
    handedOverAt?: string | null;
    deliveredAt?: string | null;
    settledAt?: string | null;
}

export interface DeliveryItem {
    id:number; ticketId:number; customerName:string; customerPhone:string; customerAddress:string;
    productName:string; productUnit:string; quantity:number; executorName:string; notes:string;
    ticketStatus:string; deliveryStatus:'PENDING'|'HANDED_OVER'|'DELIVERED'|'SETTLED';
    feePerItem:number; totalFee:number; receivedDate:string; executionDate:string;
    handedOverAt:string|null; deliveredAt:string|null; settledAt:string|null; deliveryNote:string;
}
