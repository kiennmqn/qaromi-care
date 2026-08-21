import * as Device from 'expo-device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../auth/tokenStore';
import type { AuthUser, MobileLoginResponse } from '../types';

const API_BASE_URL = String(process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');
const CACHE_PREFIX = '@qaromi/cache/';
const QUEUE_KEY = '@qaromi/offline-queue';

export type ApiRequestInit = RequestInit & { queueIfOffline?: boolean; cacheIfOffline?: boolean };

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
    options: ApiRequestInit = {},
    retry = true
): Promise<T> {
    const { queueIfOffline = false, cacheIfOffline = options.method === undefined || options.method === 'GET', ...fetchOptions } = options;
    const accessToken = await getAccessToken();
    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
    let response: Response;
    try {
        response = await fetch(url(path), {
            ...fetchOptions,
            headers: {
                ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                ...(fetchOptions.headers || {})
            }
        });
    } catch (error) {
        if (queueIfOffline && String(fetchOptions.method || 'GET').toUpperCase() !== 'GET' && !isFormData) {
            const queue = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) || '[]');
            queue.push({ id: `${Date.now()}-${Math.random()}`, path, options: fetchOptions, createdAt: new Date().toISOString() });
            await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-100)));
            return { success: true, queued: true, message: 'Đã lưu thao tác; app sẽ tự gửi khi có mạng.' } as T;
        }
        if (cacheIfOffline) {
            const cached = await AsyncStorage.getItem(`${CACHE_PREFIX}${path}`);
            if (cached) return { ...JSON.parse(cached), offline: true } as T;
        }
        throw error;
    }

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

    if (cacheIfOffline && response.ok) await AsyncStorage.setItem(`${CACHE_PREFIX}${path}`, JSON.stringify(data));
    return data as T;
}

export async function flushOfflineQueue() {
    const state = await NetInfo.fetch();
    if (!state.isConnected) return 0;
    const queue: Array<{ id:string; path:string; options:ApiRequestInit }> = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) || '[]');
    const remaining: typeof queue = [];
    let sent = 0;
    for (const item of queue) {
        try { await apiFetch(item.path, { ...item.options, queueIfOffline: false, cacheIfOffline: false }); sent += 1; }
        catch { remaining.push(item); }
    }
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    return sent;
}

export function absoluteApiUrl(path: string) { return url(path); }
