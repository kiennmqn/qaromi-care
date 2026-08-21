import 'react-native-gesture-handler';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '../src/auth/AuthContext';

export default function RootLayout() {
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <AuthProvider>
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
