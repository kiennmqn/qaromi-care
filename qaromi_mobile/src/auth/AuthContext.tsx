import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { apiFetch, mobileLogin, mobileLogout, refreshSession } from '../api/client';
import { clearTokens, getAccessToken } from './tokenStore';
import type { AuthUser } from '../types';

interface AuthContextValue {
    user: AuthUser | null;
    loading: boolean;
    login: (username: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    restore: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);

    async function restore() {
        setLoading(true);

        try {
            const accessToken = await getAccessToken();

            if (!accessToken) {
                const refreshed = await refreshSession();
                setUser(refreshed);
                return;
            }

            try {
                const result = await apiFetch<{ success: boolean; user: AuthUser }>(
                    '/api/mobile/auth/me'
                );
                setUser(result.user);
            } catch {
                const refreshed = await refreshSession();
                setUser(refreshed);
            }
        } finally {
            setLoading(false);
        }
    }

    async function login(username: string, password: string) {
        const nextUser = await mobileLogin(username, password);
        setUser(nextUser);
    }

    async function logout() {
        await mobileLogout();
        setUser(null);
    }

    useEffect(() => {
        restore();
    }, []);

    const value = useMemo(
        () => ({ user, loading, login, logout, restore }),
        [user, loading]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error('useAuth phải nằm bên trong AuthProvider');
    }

    return context;
}
