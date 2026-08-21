export interface User {
    id: number;
    username: string;
    fullName: string;
    role: number;
    departmentId: number | null;
    employeeId: number | null;
}

export type PageKey =
    | 'dashboard'
    | 'tickets'
    | 'my-deliveries'
    | 'my-delivery-fees'
    | 'plans'
    | 'report-movement'
    | 'report-units'
    | 'recon'
    | 'public-lookup'
    | 'items'
    | 'employees'
    | 'logs'
    | 'departments'
    | 'users'
    | 'settings'
    | 'change-password';

export interface DashboardStats {
    revenue: {
        total: number;
        service: number;
        qaromi: number;
    };

    tickets: {
        total: number;
        completed: number;
        processing: number;
    };
}

export interface RecentTicket {
    id: number;
    ticketType: string;
    customerName: string;
    customerPhone: string | null;
    serviceName: string | null;
    productName: string | null;
    quantity: number;
    executorName: string | null;
    referrerName: string | null;
    referrerDepartmentName: string | null;
    status: string;
    receivedDate: string | null;
    executionDate: string | null;
    revenue: number;
}

export interface DashboardResponse {
    success: boolean;
    message?: string;

    scope?: {
        isManager: boolean;
        departmentId: number | null;
    };

    stats?: {
        year: DashboardStats;
        month: DashboardStats;
    };

    charts?: {
        monthlyRevenue: Array<{
            month: number;
            service: number;
            qaromi: number;
            total: number;
        }>;
    };

    recentTickets?: RecentTicket[];
}
