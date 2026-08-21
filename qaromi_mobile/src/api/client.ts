import * as Device from 'expo-device';

import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../auth/tokenStore';
import type { AuthUser, MobileLoginResponse } from '../types';

const API_BASE_URL = String(process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');

function url(path: string) {
    if (!API_BASE_URL) {
        throw new Error('Chưa cấu hình EXPO_PUBLIC_API_BASE_URL trong file .env');
    }

    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

async function parseJson(response: Response) {
    const text = await response.text();

    try {
        return text ? JSON.parse(text) : {};
    } catch {
        throw new Error(`Máy chủ trả dữ liệu không hợp lệ (${response.status})`);
    }
}

export async function mobileLogin(username: string, password: string) {
    const response = await fetch(url('/api/mobile/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            username,
            password,
            deviceName: Device.deviceName || Device.modelName || 'Mobile device'
        })
    });

    const data = await parseJson(response);

    if (!response.ok || !data.success) {
        throw new Error(data.message || 'Đăng nhập không thành công');
    }

    const result = data as MobileLoginResponse;
    await saveTokens(result.accessToken, result.refreshToken);

    return result.user;
}

export async function refreshSession(): Promise<AuthUser | null> {
    const refreshToken = await getRefreshToken();

    if (!refreshToken) return null;

    const response = await fetch(url('/api/mobile/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            refreshToken,
            deviceName: Device.deviceName || Device.modelName || 'Mobile device'
        })
    });

    const data = await parseJson(response);

    if (!response.ok || !data.success) {
        await clearTokens();
        return null;
    }

    await saveTokens(data.accessToken, data.refreshToken);
    return data.user as AuthUser;
}

export async function mobileLogout() {
    const refreshToken = await getRefreshToken();

    try {
        if (refreshToken) {
            await fetch(url('/api/mobile/auth/logout'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken })
            });
        }
    } finally {
        await clearTokens();
    }
}

export async function apiFetch<T>(
    path: string,
    options: RequestInit = {},
    retry = true
): Promise<T> {
    const accessToken = await getAccessToken();

    const response = await fetch(url(path), {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...(options.headers || {})
        }
    });

    if (response.status === 401 && retry) {
        const user = await refreshSession();

        if (user) {
            return apiFetch<T>(path, options, false);
        }
    }

    const data = await parseJson(response);

    if (!response.ok || data.success === false) {
        throw new Error(data.message || `API lỗi ${response.status}`);
    }

    return data as T;
}
