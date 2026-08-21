import { FormEvent, useEffect, useMemo, useState } from 'react';

import DashboardPage from './pages/DashboardPage';
import TicketsPage from './pages/TicketsPage';
import PlansPage from './pages/PlansPage';
import ReportMovementPage from './pages/ReportMovementPage';
import ReportUnitsPage from './pages/ReportUnitsPage';
import ReconPage from './pages/ReconPage';
import PublicLookupPage from './pages/PublicLookupPage';
import ItemsPage from './pages/ItemsPage';
import EmployeesPage from './pages/EmployeesPage';
import LogsPage from './pages/LogsPage';
import DepartmentsPage from './pages/DepartmentsPage';
import UsersPage from './pages/UsersPage';
import SettingsPage from './pages/SettingsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import MyDeliveriesPage from './pages/MyDeliveriesPage';
import MyDeliveryFeesPage from './pages/MyDeliveryFeesPage';
import './system-pages.css';

import type { PageKey, User } from './types';

interface LoginResponse {
    success: boolean;
    message?: string;
    user?: User;
}

interface MenuItem {
    key: PageKey;
    label: string;
    icon: string;
}

const pageTitles: Record<PageKey, string> = {
    dashboard: 'Tổng quan hệ thống',
    tickets: 'Quản lý Đơn hàng',
    'my-deliveries': 'Đơn tôi giao',
    'my-delivery-fees': 'Cước vận chuyển của tôi',
    plans: 'Nhập Kế hoạch',
    'report-movement': 'Báo cáo vận động',
    'report-units': 'Báo cáo thực hiện',
    recon: 'Đối soát vận chuyển',
    'public-lookup': 'Tra cứu công khai',
    items: 'Quản lý Sản phẩm & Dịch vụ',
    employees: 'Quản lý Nhân sự',
    logs: 'Lịch sử Hệ thống',
    departments: 'Quản lý Phòng ban',
    users: 'Quản lý Users',
    settings: 'Cấu hình Hệ thống',
    'change-password': 'Đổi mật khẩu'
};

function getRoleName(role: number) {
    if (role === 1) return 'Administrator';
    if (role === 2) return 'Manager';
    if (role === 3) return 'Unit User';
    if (role === 4) return 'Employee User';
    return 'User';
}

function Placeholder({ title }: { title: string }) {
    return (
        <div className="placeholder-page">
            <div className="placeholder-icon">
                <i className="fa-solid fa-screwdriver-wrench"></i>
            </div>

            <h2>{title}</h2>
            <p>Phân hệ này đang được chuyển sang React + TypeScript.</p>
        </div>
    );
}

export default function App() {
    const [user, setUser] = useState<User | null>(null);
    const [checkingAuth, setCheckingAuth] = useState(true);

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginLoading, setLoginLoading] = useState(false);
    const [loginError, setLoginError] = useState('');

    const [activePage, setActivePage] = useState<PageKey>('dashboard');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [publicLookupOpen, setPublicLookupOpen] = useState(window.location.hash === '#public-lookup');

    const menu = useMemo<MenuItem[]>(() => {
        if (!user) return [];

        if (user.role === 4) {
            return [
                { key: 'tickets', label: 'Đơn hàng của tôi', icon: 'fa-solid fa-clipboard-list' },
                { key: 'my-deliveries', label: 'Đơn tôi giao', icon: 'fa-solid fa-truck' },
                { key: 'my-delivery-fees', label: 'Cước vận chuyển của tôi', icon: 'fa-solid fa-coins' },
                { key: 'public-lookup', label: 'Tra cứu chung', icon: 'fa-solid fa-globe' }
            ];
        }

        const items: MenuItem[] = [
            { key: 'dashboard', label: 'Tổng quan', icon: 'fa-solid fa-chart-pie' },
            { key: 'tickets', label: 'Quản lý Đơn hàng', icon: 'fa-solid fa-clipboard-list' }
        ];

        if (user.role === 1 || user.role === 2) {
            items.push({ key: 'plans', label: 'Nhập Kế hoạch', icon: 'fa-solid fa-bullseye' });
        }

        items.push(
            { key: 'report-movement', label: 'Báo cáo vận động', icon: 'fa-solid fa-chart-line' },
            { key: 'report-units', label: 'Báo cáo thực hiện', icon: 'fa-solid fa-table-list' },
            { key: 'recon', label: 'Đối soát vận chuyển', icon: 'fa-solid fa-file-invoice-dollar' },
            { key: 'public-lookup', label: 'Tra cứu công khai', icon: 'fa-solid fa-globe' }
        );

        return items;
    }, [user]);

    const systemMenu = useMemo<MenuItem[]>(() => {
        if (!user || (user.role !== 1 && user.role !== 2)) return [];

        const items: MenuItem[] = [
            { key: 'items', label: 'Quản lý SP/DV', icon: 'fa-solid fa-boxes-stacked' },
            { key: 'employees', label: 'Quản lý Nhân sự', icon: 'fa-solid fa-id-badge' },
            { key: 'logs', label: 'Lịch sử Hệ thống', icon: 'fa-solid fa-clock-rotate-left' }
        ];

        if (user.role === 1) {
            items.push(
                { key: 'departments', label: 'Quản lý Phòng ban', icon: 'fa-solid fa-building' },
                { key: 'users', label: 'Quản lý Users', icon: 'fa-solid fa-users-gear' },
                { key: 'settings', label: 'Cấu hình Hệ thống', icon: 'fa-solid fa-gears' }
            );
        }

        return items;
    }, [user]);

    useEffect(() => {
        checkLogin();
    }, []);

    useEffect(() => {
        document.body.classList.toggle('sidebar-open-body', sidebarOpen);
        return () => document.body.classList.remove('sidebar-open-body');
    }, [sidebarOpen]);

    useEffect(() => {
        const syncPublicLookupHash = () => setPublicLookupOpen(window.location.hash === '#public-lookup');
        window.addEventListener('hashchange', syncPublicLookupHash);
        return () => window.removeEventListener('hashchange', syncPublicLookupHash);
    }, []);

    async function checkLogin() {
        try {
            const response = await fetch('/api/auth/me', { credentials: 'include' });

            if (!response.ok) {
                setUser(null);
                return;
            }

            const data = await response.json();

            if (data.success && data.user) {
                setUser(data.user);

                if (Number(data.user.role) === 4) {
                    setActivePage('tickets');
                }
            }
        } catch {
            setUser(null);
        } finally {
            setCheckingAuth(false);
        }
    }

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setLoginError('');
        setLoginLoading(true);

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username, password })
            });

            const data: LoginResponse = await response.json();

            if (!response.ok || !data.success || !data.user) {
                setLoginError(data.message || 'Đăng nhập không thành công');
                return;
            }

            setUser(data.user);
            setActivePage(data.user.role === 4 ? 'tickets' : 'dashboard');
            setPassword('');
        } catch {
            setLoginError('Không thể kết nối tới máy chủ QAROMI CARE');
        } finally {
            setLoginLoading(false);
        }
    }

    async function handleLogout() {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include'
            });
        } finally {
            setUser(null);
            setSidebarOpen(false);
            setActivePage('dashboard');
            setUsername('');
            setPassword('');
        }
    }

    function openPublicLookup() {
        window.location.hash = 'public-lookup';
        setPublicLookupOpen(true);
        setSidebarOpen(false);
        window.scrollTo({ top: 0 });
    }

    function closePublicLookup() {
        if (window.location.hash === '#public-lookup') {
            history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
        setPublicLookupOpen(false);
        window.scrollTo({ top: 0 });
    }

    function navigate(page: PageKey) {
        if (page === 'public-lookup') {
            openPublicLookup();
            return;
        }
        setActivePage(page);
        setSidebarOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }


    function renderMenuItem(item: MenuItem) {
        return (
            <button
                key={item.key}
                className={`sidebar-item ${activePage === item.key ? 'active' : ''}`}
                onClick={() => navigate(item.key)}
            >
                <span className="sidebar-item-icon"><i className={item.icon}></i></span>
                <span className="sidebar-item-text">{item.label}</span>
            </button>
        );
    }

    function renderPage() {
        if (!user) return null;

        if (activePage === 'dashboard') {
            if (user.role === 4) {
                return <TicketsPage user={user} />;
            }

            return <DashboardPage onOpenTickets={() => navigate('tickets')} />;
        }

        if (activePage === 'tickets') {
            return <TicketsPage user={user} />;
        }
        if (activePage === 'my-deliveries') return <MyDeliveriesPage />;
        if (activePage === 'my-delivery-fees') return <MyDeliveryFeesPage />;

        if (activePage === 'plans') {
            return <PlansPage />;
        }

        if (activePage === 'report-movement') {
            return <ReportMovementPage />;
        }

        if (activePage === 'report-units') {
            return <ReportUnitsPage />;
        }

        if (activePage === 'recon') {
            return <ReconPage />;
        }

        if (activePage === 'items') {
            return <ItemsPage />;
        }

        if (activePage === 'employees') {
            return <EmployeesPage />;
        }

        if (activePage === 'logs') {
            return <LogsPage />;
        }

        if (activePage === 'departments') {
            return <DepartmentsPage />;
        }

        if (activePage === 'users') {
            return <UsersPage />;
        }

        if (activePage === 'settings') {
            return <SettingsPage />;
        }

        if (activePage === 'change-password') {
            return <ChangePasswordPage />;
        }

        return <Placeholder title={pageTitles[activePage]} />;
    }

    if (checkingAuth) {
        return (
            <div className="loading-screen">
                <img className="loading-logo-image" src="/logo_Quawaco.png" alt="Quawaco" />
                <div className="loading-title">QAROMI CARE</div>
                <div className="loading-text">Đang khởi tạo hệ thống...</div>
            </div>
        );
    }

    if (publicLookupOpen) {
        return <PublicLookupPage isAuthenticated={Boolean(user)} onBack={closePublicLookup} />;
    }

    if (!user) {
        return (
            <div className="login-page">
                <div className="login-background">
                    <div className="bubble bubble-1"></div>
                    <div className="bubble bubble-2"></div>
                    <div className="bubble bubble-3"></div>
                </div>

                <main className="login-container">
                    <section className="login-brand">
                        <div className="brand-badge">QUAWACO</div>
                        <h1>QAROMI <span>CARE</span></h1>
                        <p className="brand-subtitle">Hệ thống quản lý Dịch vụ Gia tăng & Qaromi</p>

                        <div className="brand-feature-list">
                            <div className="brand-feature">
                                <div className="feature-icon"><i className="fa-solid fa-check"></i></div>
                                <div><strong>Quản lý tập trung</strong><span>Theo dõi yêu cầu và tiến độ xử lý</span></div>
                            </div>

                            <div className="brand-feature">
                                <div className="feature-icon"><i className="fa-solid fa-chart-line"></i></div>
                                <div><strong>Báo cáo tức thời</strong><span>Dữ liệu doanh thu, kế hoạch và kết quả</span></div>
                            </div>

                            <div className="brand-feature">
                                <div className="feature-icon"><i className="fa-solid fa-shield-halved"></i></div>
                                <div><strong>Phân quyền an toàn</strong><span>Quản lý theo phòng ban và tài khoản</span></div>
                            </div>
                        </div>
                    </section>

                    <section className="login-card">
                        <div className="login-card-header">
                            <div className="login-logo">
                                <img src="/logo_Quawaco.png" alt="Quawaco" />
                            </div>

                            <h2>Đăng nhập</h2>
                            <p>Chào mừng bạn quay lại QAROMI CARE</p>
                        </div>

                        <form onSubmit={handleLogin}>
                            <div className="form-group">
                                <label>Tên đăng nhập</label>

                                <div className="input-wrapper">
                                    <span className="input-icon"><i className="fa-solid fa-user"></i></span>

                                    <input
                                        type="text"
                                        value={username}
                                        onChange={e => setUsername(e.target.value)}
                                        placeholder="Nhập tên đăng nhập"
                                        autoComplete="username"
                                        autoFocus
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Mật khẩu</label>

                                <div className="input-wrapper">
                                    <span className="input-icon"><i className="fa-solid fa-lock"></i></span>

                                    <input
                                        type="password"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        placeholder="Nhập mật khẩu"
                                        autoComplete="current-password"
                                        required
                                    />
                                </div>
                            </div>

                            {loginError && <div className="error-message">{loginError}</div>}

                            <button className="login-button" disabled={loginLoading}>
                                {loginLoading ? 'ĐANG ĐĂNG NHẬP...' : 'ĐĂNG NHẬP'}
                            </button>
                        </form>

                        <button type="button" className="login-public-lookup-button" onClick={openPublicLookup}>
                            <i className="fa-solid fa-globe"></i>
                            Tra cứu công khai
                            <small>Không cần tài khoản đăng nhập</small>
                        </button>

                        <div className="login-footer">
                            Công ty CP Nước sạch Quảng Ninh
                            <small>QAROMI CARE 2.0</small>
                        </div>
                    </section>
                </main>
            </div>
        );
    }

    return (
        <div className="app-shell">
            <div
                className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
                onClick={() => setSidebarOpen(false)}
            ></div>

            <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-brand">
                    <div className="sidebar-brand-main">
                        <img src="/logo_Quawaco.png" className="sidebar-brand-logo" alt="Quawaco" />

                        <div className="sidebar-brand-text">
                            <strong>QAROMI CARE</strong>
                            <span>QUAWACO</span>
                        </div>
                    </div>

                    <button className="sidebar-close-button" onClick={() => setSidebarOpen(false)}>
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <div className="sidebar-scroll">
                    <nav className="sidebar-menu">
                        {menu.map(renderMenuItem)}

                        {systemMenu.length > 0 && (
                            <>
                                <div className="sidebar-section-title">HỆ THỐNG</div>
                                {systemMenu.map(renderMenuItem)}
                            </>
                        )}

                        <div className="sidebar-divider"></div>

                        <button
                            className={`sidebar-item password-item ${activePage === 'change-password' ? 'active' : ''}`}
                            onClick={() => navigate('change-password')}
                        >
                            <span className="sidebar-item-icon"><i className="fa-solid fa-key"></i></span>
                            <span className="sidebar-item-text">Đổi mật khẩu</span>
                        </button>
                    </nav>
                </div>

                <div className="sidebar-bottom">
                    <div className="sidebar-user">
                        <div className="avatar">{user.fullName.charAt(0).toUpperCase()}</div>

                        <div className="sidebar-user-info">
                            <strong>{user.fullName}</strong>
                            <span>{getRoleName(user.role)}</span>
                        </div>
                    </div>

                    <button className="logout-button" onClick={handleLogout}>
                        <i className="fa-solid fa-right-from-bracket"></i>
                        Đăng xuất
                    </button>
                </div>
            </aside>

            <main className="main-content">
                <header className="topbar">
                    <div className="topbar-left">
                        <button className="mobile-menu-button" onClick={() => setSidebarOpen(true)}>
                            <i className="fa-solid fa-bars"></i>
                        </button>

                        <div>
                            <h2>{pageTitles[activePage]}</h2>
                            <p>QAROMI CARE</p>
                        </div>
                    </div>

                    <div className="topbar-user">
                        Xin chào, <strong>{user.fullName}</strong>
                    </div>
                </header>

                <section className="page-content">
                    {renderPage()}
                </section>
            </main>
        </div>
    );
}
