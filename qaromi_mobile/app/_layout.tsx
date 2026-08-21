import 'react-native-gesture-handler';

import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '../src/auth/AuthContext';
import { useAuth } from '../src/auth/AuthContext';
import { flushOfflineQueue } from '../src/api/client';
import { registerPushNotifications } from '../src/notifications/registerPush';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }) });

function AppServices() {
    const { user } = useAuth();
    useEffect(() => {
        if (!user) return;
        void registerPushNotifications().catch(() => undefined);
        void flushOfflineQueue().catch(() => undefined);
        const received = Notifications.addNotificationResponseReceivedListener(response => {
            const ticketId = response.notification.request.content.data?.ticketId;
            if (ticketId) router.push({ pathname: '/ticket-detail', params: { id: String(ticketId) } });
        });
        return () => received.remove();
    }, [user]);
    return null;
}

export default function RootLayout() {
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <AuthProvider>
                    <AppServices />
                    <StatusBar style="dark" />
                    <Stack
                        screenOptions={{
                            headerTitleAlign: 'center',
                            headerBackTitle: 'Quay lại'
                        }}
                    >
                        <Stack.Screen name="index" options={{ headerShown: false }} />
                        <Stack.Screen name="login" options={{ headerShown: false }} />
                        <Stack.Screen name="home" options={{ title: 'QAROMI CARE' }} />
                        <Stack.Screen name="tickets" options={{ title: 'Đơn hàng' }} />
                        <Stack.Screen name="ticket-detail" options={{ title: 'Chi tiết đơn' }} />
                        <Stack.Screen name="lookup-ticket-detail" options={{ title: 'Chi tiết tra cứu' }} />
                        <Stack.Screen name="my-deliveries" options={{ title: 'Đơn tôi giao' }} />
                        <Stack.Screen name="delivery-fees" options={{ title: 'Cước vận chuyển' }} />
                        <Stack.Screen name="public-lookup" options={{ title: 'Tra cứu chung' }} />
                        <Stack.Screen name="lookup-transport" options={{ title: 'Tra cứu vận chuyển' }} />
                        <Stack.Screen name="lookup-cumulative" options={{ title: 'Lũy kế năm' }} />
                        <Stack.Screen name="unit-center" options={{ title: 'Điều hành đơn vị' }} />
                        <Stack.Screen name="unit-recon" options={{ title: 'Đối soát vận chuyển' }} />
                        <Stack.Screen name="create-ticket" options={{ title: 'Tạo đơn mới' }} />
                        <Stack.Screen name="profile" options={{ title: 'Tài khoản' }} />
                        <Stack.Screen name="change-password" options={{ title: 'Đổi mật khẩu' }} />
                    </Stack>
                </AuthProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
