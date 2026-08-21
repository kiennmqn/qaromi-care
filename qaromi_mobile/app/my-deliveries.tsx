import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { formatMoney } from '../src/constants/format';
import { colors } from '../src/constants/theme';
import type { DeliveryItem } from '../src/types';

const labels = { PENDING: 'Chờ bàn giao', HANDED_OVER: 'Đã nhận hàng — Đang giao', DELIVERED: 'Đã giao — Chờ đối soát', SETTLED: 'Đã đối soát' };

export default function MyDeliveries() {
    const { user, loading: auth } = useAuth();
    const [data, setData] = useState<DeliveryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [confirming, setConfirming] = useState<DeliveryItem | null>(null);
    const [photoRequired, setPhotoRequired] = useState(false);
    const [configLoaded, setConfigLoaded] = useState(false);
    const [attachmentCount, setAttachmentCount] = useState(0);
    const [previewUri, setPreviewUri] = useState('');
    const [modalBusy, setModalBusy] = useState(false);
    const [modalError, setModalError] = useState('');

    const load = useCallback(async (refresh = false) => {
        refresh ? setRefreshing(true) : setLoading(true);
        try {
            setError('');
            const result = await apiFetch<{ success: boolean; deliveries: DeliveryItem[] }>('/api/deliveries/mine?fromDate=2000-01-01&toDate=2099-12-31&status=ALL');
            setData(result.deliveries);
        } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Không tải được dữ liệu'); }
        finally { setLoading(false); setRefreshing(false); }
    }, []);

    useEffect(() => { void load(); }, [load]);
    if (!auth && !user) return <Redirect href="/login" />;

    function receive(delivery: DeliveryItem) {
        Alert.alert('Xác nhận đã nhận hàng?', `Ticket #${delivery.ticketId}`, [{ text: 'Hủy', style: 'cancel' }, { text: 'Xác nhận', onPress: async () => {
            try {
                const result = await apiFetch<{ queued?: boolean; message?: string }>(`/api/deliveries/${delivery.id}/receive`, { method: 'POST', body: '{}', queueIfOffline: true });
                if (result.queued) Alert.alert('Đã lưu ngoại tuyến', result.message); else await load();
            } catch (actionError) { Alert.alert('Không thành công', actionError instanceof Error ? actionError.message : 'Có lỗi xảy ra'); }
        } }]);
    }

    async function openDeliveryConfirmation(delivery: DeliveryItem) {
        setConfirming(delivery); setModalBusy(true); setModalError(''); setPreviewUri(''); setAttachmentCount(0); setConfigLoaded(false);
        try {
            const [config, assets] = await Promise.all([
                apiFetch<{ completionPhotoRequired: boolean }>('/api/ticket-assets/config'),
                apiFetch<{ attachments: Array<{ id: number }> }>(`/api/ticket-assets/ticket/${delivery.ticketId}`)
            ]);
            setPhotoRequired(config.completionPhotoRequired);
            setConfigLoaded(true);
            setAttachmentCount(assets.attachments?.length || 0);
        } catch (loadError) { setModalError(loadError instanceof Error ? loadError.message : 'Không tải được cấu hình ảnh'); }
        finally { setModalBusy(false); }
    }

    async function pickAndUpload(camera: boolean) {
        if (!confirming) return;
        try {
            const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permission.granted) {
                Alert.alert('Chưa được cấp quyền', `Hãy cho phép ứng dụng ${camera ? 'sử dụng máy ảnh' : 'truy cập thư viện ảnh'} trong cài đặt.`); return;
            }
            const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: .75, allowsEditing: false };
            const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
            if (result.canceled) return;
            setModalBusy(true); setModalError('');
            const asset = result.assets[0];
            const resized = await ImageManipulator.manipulateAsync(asset.uri, asset.width > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: .68, format: ImageManipulator.SaveFormat.JPEG });
            const form = new FormData();
            form.append('file', new File(resized.uri), `delivery-${confirming.ticketId}-${Date.now()}.jpg`);
            await apiFetch(`/api/ticket-assets/ticket/${confirming.ticketId}`, { method: 'POST', body: form });
            setPreviewUri(resized.uri); setAttachmentCount(count => count + 1);
        } catch (uploadError) { setModalError(uploadError instanceof Error ? uploadError.message : 'Không tải được ảnh'); }
        finally { setModalBusy(false); }
    }

    async function confirmDelivered(skipPhoto: boolean) {
        if (!confirming || (photoRequired && attachmentCount === 0) || (!skipPhoto && attachmentCount === 0)) return;
        setModalBusy(true); setModalError('');
        try {
            const result = await apiFetch<{ queued?: boolean; message?: string }>(`/api/deliveries/${confirming.id}/deliver`, { method: 'POST', body: '{}', queueIfOffline: !photoRequired });
            setConfirming(null);
            if (result.queued) Alert.alert('Đã lưu ngoại tuyến', result.message); else await load();
        } catch (actionError) { setModalError(actionError instanceof Error ? actionError.message : 'Không thể xác nhận đã giao khách'); }
        finally { setModalBusy(false); }
    }

    return <SafeAreaView style={s.safe} edges={['bottom']}>
        <View style={s.head}><Text style={s.title}>Đơn tôi giao</Text><Text style={s.sub}>Nhận hàng → giao khách → chờ Unit User đối soát</Text></View>
        {!!error && <Text style={s.error}>{error}</Text>}
        {loading ? <ActivityIndicator style={{ marginTop: 50 }} color={colors.primary} /> : <FlatList data={data} keyExtractor={item => String(item.id)} contentContainerStyle={s.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} ListEmptyComponent={<Text style={s.empty}>Chưa có đơn được giao.</Text>} renderItem={({ item }) => <View style={s.card}>
            <View style={s.top}><Text style={s.id}>#{item.ticketId}</Text><Text style={s.badge}>{labels[item.deliveryStatus]}</Text></View><Text style={s.customer}>{item.customerName}</Text><Text style={s.meta}>{item.productName} · SL {item.quantity} {item.productUnit}</Text><Text style={s.meta}>{item.customerPhone || 'Không rõ SĐT'} · {item.customerAddress || 'Chưa có địa chỉ'}</Text><Text style={s.fee}>Cước: {formatMoney(item.totalFee)}</Text>
            {item.deliveryStatus === 'PENDING' && <Pressable style={s.button} onPress={() => receive(item)}><Text style={s.buttonText}>XÁC NHẬN ĐÃ NHẬN HÀNG</Text></Pressable>}
            {item.deliveryStatus === 'HANDED_OVER' && <Pressable style={[s.button, s.green]} onPress={() => void openDeliveryConfirmation(item)}><Text style={s.buttonText}>XÁC NHẬN ĐÃ GIAO KHÁCH</Text></Pressable>}
            {item.deliveryStatus === 'DELIVERED' && <Text style={s.wait}>Đã giao khách — Chờ đối soát</Text>}
        </View>} />}
        <Modal visible={Boolean(confirming)} transparent animationType="slide" onRequestClose={() => !modalBusy && setConfirming(null)}><View style={s.overlay}><View style={s.modal}>
            <Text style={s.modalTitle}>Xác nhận đã giao khách</Text><Text style={s.modalSub}>Ticket #{confirming?.ticketId} · {confirming?.customerName}</Text>
            <View style={[s.requirement, photoRequired ? s.required : s.optional]}><Text style={s.requirementText}>{photoRequired ? 'Ảnh/chứng từ là BẮT BUỘC' : 'Ảnh/chứng từ không bắt buộc'}</Text><Text style={s.count}>Đã có {attachmentCount} ảnh/chứng từ</Text></View>
            {!!previewUri && <Image source={{ uri: previewUri }} style={s.preview} />}{!!modalError && <Text style={s.modalError}>{modalError}</Text>}
            <View style={s.photoActions}><Pressable disabled={modalBusy} style={s.photoButton} onPress={() => void pickAndUpload(true)}><Text style={s.photoButtonText}>📷 CHỤP ẢNH</Text></Pressable><Pressable disabled={modalBusy} style={s.photoButton} onPress={() => void pickAndUpload(false)}><Text style={s.photoButtonText}>▣ CHỌN THƯ VIỆN</Text></Pressable></View>
            <Pressable disabled={modalBusy || attachmentCount === 0} style={[s.confirmButton, (modalBusy || attachmentCount === 0) && s.disabled]} onPress={() => void confirmDelivered(false)}><Text style={s.buttonText}>✓ XÁC NHẬN ĐÃ GIAO KHÁCH</Text></Pressable>
            <Pressable disabled={modalBusy || photoRequired || !configLoaded} style={[s.skipButton, (modalBusy || photoRequired || !configLoaded) && s.disabled]} onPress={() => void confirmDelivered(true)}><Text style={s.skipText}>{!configLoaded ? 'CHƯA TẢI ĐƯỢC CẤU HÌNH ẢNH' : photoRequired ? 'BỎ QUA ẢNH (ĐANG BỊ KHÓA)' : 'BỎ QUA ẢNH VÀ XÁC NHẬN'}</Text></Pressable>
            <Pressable disabled={modalBusy} style={s.closeButton} onPress={() => setConfirming(null)}><Text style={s.closeText}>Đóng</Text></Pressable>{modalBusy && <ActivityIndicator style={s.spinner} color={colors.primary} />}
        </View></View></Modal>
    </SafeAreaView>;
}

const s = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background }, head: { padding: 14 }, title: { color: colors.text, fontSize: 21, fontWeight: '900' }, sub: { marginTop: 3, color: colors.muted, fontSize: 11 }, error: { marginHorizontal: 14, padding: 10, color: colors.danger, backgroundColor: '#fff0f0' }, list: { padding: 14, paddingTop: 4 }, empty: { marginTop: 60, color: colors.muted, textAlign: 'center' }, card: { marginBottom: 10, padding: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: '#fff' }, top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, id: { fontWeight: '900' }, badge: { maxWidth: '70%', color: colors.primary, fontSize: 10, fontWeight: '900' }, customer: { marginTop: 9, color: colors.text, fontSize: 16, fontWeight: '900' }, meta: { marginTop: 4, color: colors.muted, fontSize: 11 }, fee: { marginTop: 8, color: colors.qaromi, fontSize: 12, fontWeight: '900' }, button: { marginTop: 11, padding: 12, borderRadius: 9, backgroundColor: colors.primary }, green: { backgroundColor: colors.qaromi }, buttonText: { color: '#fff', textAlign: 'center', fontSize: 11, fontWeight: '900' }, wait: { marginTop: 10, padding: 9, borderRadius: 8, color: '#805b00', backgroundColor: '#fff4d6', textAlign: 'center', fontSize: 10, fontWeight: '900' },
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.45)' }, modal: { padding: 18, paddingBottom: 28, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#fff' }, modalTitle: { color: colors.text, fontSize: 21, fontWeight: '900' }, modalSub: { marginTop: 4, color: colors.muted, fontSize: 12 }, requirement: { marginTop: 14, padding: 12, borderRadius: 10 }, required: { backgroundColor: '#fff0f0' }, optional: { backgroundColor: '#edf8f3' }, requirementText: { color: colors.text, fontSize: 12, fontWeight: '900' }, count: { marginTop: 4, color: colors.muted, fontSize: 11 }, preview: { width: '100%', height: 150, marginTop: 12, borderRadius: 10, resizeMode: 'cover' }, modalError: { marginTop: 10, padding: 9, color: colors.danger, backgroundColor: '#fff0f0', fontSize: 11 }, photoActions: { flexDirection: 'row', gap: 9, marginTop: 13 }, photoButton: { flex: 1, padding: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: 9 }, photoButtonText: { color: colors.primary, textAlign: 'center', fontSize: 10, fontWeight: '900' }, confirmButton: { marginTop: 12, padding: 14, borderRadius: 9, backgroundColor: colors.qaromi }, skipButton: { marginTop: 9, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: '#fff' }, skipText: { color: colors.muted, textAlign: 'center', fontSize: 10, fontWeight: '900' }, disabled: { opacity: .35 }, closeButton: { marginTop: 8, padding: 10 }, closeText: { color: colors.muted, textAlign: 'center', fontSize: 11, fontWeight: '800' }, spinner: { marginTop: 8 }
});
