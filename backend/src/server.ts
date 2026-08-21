import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import 'dotenv/config';

import { testDatabaseConnection } from './config/database.js';

import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import ticketsRoutes from './routes/tickets.routes.js';
import plansRoutes from './routes/plans.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import reconRoutes from './routes/recon.routes.js';
import publicLookupRoutes from './routes/public-lookup.routes.js';
import itemsRoutes from './routes/items.routes.js';
import employeesRoutes from './routes/employees.routes.js';
import logsRoutes from './routes/logs.routes.js';
import departmentsRoutes from './routes/departments.routes.js';
import usersRoutes from './routes/users.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import accountRoutes from './routes/account.routes.js';
import mobileAuthRoutes from './routes/mobile-auth.routes.js';
import deliveriesRoutes from './routes/deliveries.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import operationsRoutes from './routes/operations.routes.js';
import ticketAssetsRoutes from './routes/ticket-assets.routes.js';
import { requireAuth, requireUnitOrHigher } from './middleware/auth.js';

const app = express();

const PORT = Number(process.env.API_PORT || 3000);
const HOST = process.env.API_HOST || '0.0.0.0';

/* ============================================================
   MIDDLEWARE
============================================================ */

app.disable('x-powered-by');

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN,
    credentials: true
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

/* ============================================================
   ROOT / HEALTH
============================================================ */

app.get('/api', (_req, res) => {
    res.json({
        success: true,
        application: 'QAROMI CARE',
        version: '2.0.0',
        message: 'QAROMI CARE API đang hoạt động'
    });
});

app.get('/api/health', (_req, res) => {
    res.json({
        success: true,
        status: 'healthy',
        time: new Date().toISOString()
    });
});

/* ============================================================
   ROUTES
============================================================ */

app.use('/api/auth', authRoutes);
app.use('/api/mobile/auth', mobileAuthRoutes);

// Employee User (role 4) chỉ được dùng Tickets của chính mình + Account.
// Các phân hệ quản trị/báo cáo vẫn yêu cầu Unit User trở lên.
app.use('/api/dashboard', requireAuth, requireUnitOrHigher, dashboardRoutes);
app.use('/api/tickets', ticketsRoutes);
app.use('/api/deliveries', deliveriesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/ticket-assets', ticketAssetsRoutes);
app.use('/api/plans', requireAuth, requireUnitOrHigher, plansRoutes);
app.use('/api/reports', requireAuth, requireUnitOrHigher, reportsRoutes);
app.use('/api/recon', requireAuth, requireUnitOrHigher, reconRoutes);
app.use('/api/public-lookup', publicLookupRoutes);
app.use('/api/items', requireAuth, requireUnitOrHigher, itemsRoutes);
app.use('/api/employees', requireAuth, requireUnitOrHigher, employeesRoutes);
app.use('/api/logs', requireAuth, requireUnitOrHigher, logsRoutes);
app.use('/api/departments', requireAuth, requireUnitOrHigher, departmentsRoutes);
app.use('/api/users', requireAuth, requireUnitOrHigher, usersRoutes);
app.use('/api/settings', requireAuth, requireUnitOrHigher, settingsRoutes);
app.use('/api/account', accountRoutes);

/* ============================================================
   404
============================================================ */

app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: 'API không tồn tại'
    });
});

/* ============================================================
   START
============================================================ */

async function startServer() {
    try {
        await testDatabaseConnection();

        app.listen(PORT, HOST, () => {
            console.log('');
            console.log('======================================');
            console.log('🚀 QAROMI CARE API');
            console.log(`🚀 Port: ${PORT}`);
            console.log('======================================');
            console.log('');
        });
    } catch (error) {
        console.error('❌ KHÔNG THỂ KHỞI ĐỘNG API');
        console.error(error);
        process.exit(1);
    }
}

startServer();
