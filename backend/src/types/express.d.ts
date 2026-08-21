export {};

declare global {
    namespace Express {
        interface Request {
            authUser?: {
                id: number;
                username: string;
                fullName: string;
                role: number;
                departmentId: number | null;
                employeeId: number | null;
            };
        }
    }
}
