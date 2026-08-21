import { Platform } from 'react-native';
import * as Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { apiFetch } from '../api/client';

export async function registerPushNotifications() {
    if (!Device.isDevice) return null;
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
            name: 'QAROMI CARE', importance: Notifications.AndroidImportance.HIGH
        });
    }
    const current = await Notifications.getPermissionsAsync();
    const permission = current.status === 'granted' ? current : await Notifications.requestPermissionsAsync();
    if (permission.status !== 'granted') return null;
    const projectId = Constants.default.easConfig?.projectId || Constants.default.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await apiFetch('/api/notifications/push-token', {
        method: 'POST',
        body: JSON.stringify({ expoPushToken: token, deviceName: Device.deviceName || Device.modelName, platform: Platform.OS })
    });
    return token;
}
