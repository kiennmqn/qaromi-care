import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { formatDate, formatMoney, inputDate, statusLabel } from '../src/constants/format';
import { colors } from '../src/constants/theme';
import type { Ticket } from '../src/types';

type StatusFilter = 'ALL' | 'UNCOMPLETED' | 'COMPLETED' | 'CANCEL_REQ';

interface TicketsResponse {
    success: boolean;
    message?: string;
    canCreate?: boolean;
    canOperate?: boolean;
    total: number;
    serviceCount: number;
    qaromiCount: number;
    tickets: Ticket[];
}

function daysAgo(days: number) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return inputDate(date);
}

function statusTone(status: string) {
    if (status === 'COMPLETED') return 'success';
    if (status === 'CANCELLED') return 'danger';
    if (status === 'CANCEL_REQ') return 'warning';
    if (status === 'DA_HEN_LICH') return 'info';
    return 'default';
}

export default function TicketsScreen() {
    const { user, loading: authLoading } = useAuth();

    const [status, setStatus] = useState<StatusFilter>('ALL');
    const [data, setData] = useState<TicketsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');

    const fromDate = useMemo(
        () => user?.role === 4 ? '2000-01-01' : daysAgo(90),
        [user?.role]
    );
    const toDate = inputDate(new Date());

    const loadTickets = useCallback(async (refresh = false) => {
        if (!user) return;

        if (refresh) setRefreshing(true);
        else setLoading(true);

        setError('');

        try {
            const qs = new URLSearchParams({
                fromDate,
                toDate,
                status
            });

            const result = await apiFetch<TicketsResponse>(`/api/tickets?${qs.toString()}`);
            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải danh sách đơn hàng');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [fromDate, status, toDate, user]);

    useEffect(() => {
        loadTickets();
    }, [loadTickets]);

    if (!authLoading && !user) {
        return <Redirect href="/login" />;
    }

    if (!user) return null;

    const filters: Array<{ key: StatusFilter; label: string }> = [
        { key: 'ALL', label: 'Tất cả' },
        { key: 'UNCOMPLETED', label: 'Đang xử lý' },
        { key: 'COMPLETED', label: 'Hoàn thành' },
        { key: 'CANCEL_REQ', label: 'Chờ hủy' }
    ];

    return (
        <SafeAreaView style={styles.safe} edges={['bottom']}>
            <View style={styles.topBar}>
                <View style={styles.topText}>
                    <Text style={styles.heading}>
                        {user.role === 4 ? 'Đơn hàng của tôi' : 'Đơn hàng'}
                    </Text>
                    <Text style={styles.subheading}>
                        {user.role === 4
                            ? 'Toàn bộ Ticket do bạn là người giới thiệu'
                            : '90 ngày gần nhất theo phạm vi tài khoản'}
                    </Text>
                </View>

                {user.role === 4 && (
                    <Pressable style={styles.createButton} onPress={() => router.push('/create-ticket')}>
                        <Text style={styles.createPlus}>＋</Text>
                        <Text style={styles.createText}>Tạo đơn</Text>
                    </Pressable>
                )}
            </View>

            <View style={styles.filters}>
                {filters.map(filter => (
                    <Pressable
                        key={filter.key}
                        style={[
                            styles.filterChip,
                            status === filter.key && styles.filterChipActive
                        ]}
                        onPress={() => setStatus(filter.key)}
                    >
                        <Text
                            style={[
                                styles.filterText,
                                status === filter.key && styles.filterTextActive
                            ]}
                        >
                            {filter.label}
                        </Text>
                    </Pressable>
                ))}
            </View>

            {!!data && (
                <View style={styles.stats}>
                    <Stat label="Tổng" value={data.total} />
                    <Stat label="DVGT" value={data.serviceCount} service />
                    <Stat label="Qaromi" value={data.qaromiCount} qaromi />
                </View>
            )}

            {!!error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                    <Pressable onPress={() => loadTickets()}>
                        <Text style={styles.retry}>Thử lại</Text>
                    </Pressable>
                </View>
            )}

            {loading && !data ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator color={colors.primary} size="large" />
                    <Text style={styles.loadingText}>Đang tải đơn hàng...</Text>
                </View>
            ) : (
                <FlatList
                    data={data?.tickets || []}
                    keyExtractor={item => String(item.id)}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadTickets(true)}
                            colors={[colors.primary]}
                        />
                    }
                    renderItem={({ item }) => <TicketCard ticket={item} />}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={styles.emptyIcon}>📭</Text>
                            <Text style={styles.emptyTitle}>Chưa có đơn hàng</Text>
                            <Text style={styles.emptyText}>
                                Không có Ticket phù hợp với bộ lọc đang chọn.
                            </Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

function Stat({
    label,
    value,
    service = false,
    qaromi = false
}: {
    label: string;
    value: number;
    service?: boolean;
    qaromi?: boolean;
}) {
    return (
        <View style={styles.stat}>
            <Text style={styles.statLabel}>{label}</Text>
            <Text
                style={[
                    styles.statValue,
                    service && styles.serviceText,
                    qaromi && styles.qaromiText
                ]}
            >
                {value}
            </Text>
        </View>
    );
}

function TicketCard({ ticket }: { ticket: Ticket }) {
    const hasPersonalDeliverer = ticket.ticketType === 'QAROMI' && Boolean(ticket.delivererEmployeeId);
    const deliveryLabel: Record<string,string> = {
        PENDING: 'Chờ bàn giao',
        HANDED_OVER: 'Đã nhận — Đang giao',
        DELIVERED: 'Đã giao — Chờ đối soát',
        SETTLED: 'Đã đối soát'
    };
    const tone = hasPersonalDeliverer
        ? (ticket.deliveryStatus === 'SETTLED' ? 'success' : ticket.deliveryStatus === 'DELIVERED' ? 'warning' : 'info')
        : statusTone(ticket.status);
    const itemName = ticket.ticketType === 'SERVICE'
        ? ticket.serviceName || 'Dịch vụ'
        : ticket.productName || 'Nước Qaromi';

    const statusStyle =
        tone === 'success' ? styles.status_success :
        tone === 'danger' ? styles.status_danger :
        tone === 'warning' ? styles.status_warning :
        tone === 'info' ? styles.status_info :
        styles.status_default;

    return (
        <Pressable style={({pressed})=>[styles.card,pressed&&styles.pressed]} onPress={()=>router.push({pathname:'/ticket-detail',params:{id:String(ticket.id)}})}>
            <View style={styles.cardHeader}>
                <View>
                    <Text style={styles.ticketId}>#{ticket.id}</Text>
                    <Text style={styles.date}>{formatDate(ticket.receivedDate)}</Text>
                </View>

                <View style={[styles.status, statusStyle]}>
                    <Text style={styles.statusText}>
                        {hasPersonalDeliverer
                            ? (deliveryLabel[ticket.deliveryStatus || 'PENDING'] || 'Chờ bàn giao')
                            : statusLabel(ticket.status)}
                    </Text>
                </View>
            </View>

            <Text style={styles.customer}>{ticket.customerName || 'Khách hàng'}</Text>
            {!!ticket.customerPhone && <Text style={styles.phone}>☎ {ticket.customerPhone}</Text>}

            <View style={styles.divider} />

            <Text
                style={[
                    styles.itemName,
                    ticket.ticketType === 'QAROMI' ? styles.qaromiText : styles.serviceText
                ]}
            >
                {ticket.ticketType === 'QAROMI' ? 'Nước: ' : 'Dịch vụ: '}
                {itemName}
            </Text>

            {ticket.ticketType === 'QAROMI' && (
                <Text style={styles.quantity}>
                    SL: {ticket.quantity} {ticket.productUnit || ''}
                </Text>
            )}

            <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Đơn vị thực hiện</Text>
                <Text style={styles.infoValue}>{ticket.executorName || '-'}</Text>
            </View>

            {ticket.status === 'COMPLETED' && (
                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Doanh thu</Text>
                    <Text style={[styles.infoValue, styles.revenue]}>
                        {formatMoney(ticket.revenue)}
                    </Text>
                </View>
            )}

            <Text style={styles.readOnlyNote}>
                {hasPersonalDeliverer
                    ? `Người giao: ${ticket.delivererName || 'Đã phân công'} · Theo dõi theo trạng thái vận chuyển.`
                    : ticket.status === 'COMPLETED'
                    ? `Hoàn thành: ${formatDate(ticket.executionDate)}`
                    : 'Sau khi gửi, đơn vị thực hiện sẽ liên hệ và cập nhật tiến độ.'}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: colors.background
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 8
    },
    topText: {
        flex: 1
    },
    heading: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '900'
    },
    subheading: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 11
    },
    createButton: {
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 11,
        borderRadius: 10,
        backgroundColor: colors.primary
    },
    createPlus: {
        color: '#fff',
        fontSize: 20,
        lineHeight: 22,
        fontWeight: '500'
    },
    createText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '900'
    },
    filters: {
        flexDirection: 'row',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 7
    },
    filterChip: {
        flex: 1,
        minHeight: 34,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 6,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 18,
        backgroundColor: colors.card
    },
    filterChipActive: {
        borderColor: colors.primary,
        backgroundColor: colors.primary
    },
    filterText: {
        color: colors.muted,
        fontSize: 10,
        fontWeight: '800'
    },
    filterTextActive: {
        color: '#fff'
    },
    stats: {
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 14,
        paddingBottom: 8
    },
    stat: {
        flex: 1,
        padding: 9,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        backgroundColor: colors.card
    },
    statLabel: {
        color: colors.muted,
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase'
    },
    statValue: {
        marginTop: 2,
        color: colors.text,
        fontSize: 18,
        fontWeight: '900'
    },
    list: {
        paddingHorizontal: 14,
        paddingBottom: 28
    },
    card: {
        marginBottom: 9,
        padding: 13,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        backgroundColor: colors.card
    },
    pressed: {
        opacity: .72
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8
    },
    ticketId: {
        color: colors.text,
        fontSize: 12,
        fontWeight: '900'
    },
    date: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 10
    },
    status: {
        maxWidth: '55%',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 7
    },
    status_default: {
        backgroundColor: '#6c7786'
    },
    status_success: {
        backgroundColor: colors.qaromi
    },
    status_danger: {
        backgroundColor: colors.danger
    },
    status_warning: {
        backgroundColor: '#c78c00'
    },
    status_info: {
        backgroundColor: colors.primary
    },
    statusText: {
        color: '#fff',
        textAlign: 'center',
        fontSize: 9,
        fontWeight: '900'
    },
    customer: {
        marginTop: 9,
        color: colors.text,
        fontSize: 15,
        fontWeight: '900'
    },
    phone: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 11
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        marginVertical: 9,
        backgroundColor: colors.border
    },
    itemName: {
        fontSize: 13,
        fontWeight: '800',
        lineHeight: 18
    },
    serviceText: {
        color: colors.service
    },
    qaromiText: {
        color: colors.qaromi
    },
    quantity: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 10
    },
    infoRow: {
        minHeight: 31,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginTop: 5
    },
    infoLabel: {
        color: colors.muted,
        fontSize: 10,
        fontWeight: '700'
    },
    infoValue: {
        flex: 1,
        color: colors.text,
        textAlign: 'right',
        fontSize: 11,
        fontWeight: '700'
    },
    revenue: {
        color: colors.qaromi,
        fontWeight: '900'
    },
    readOnlyNote: {
        marginTop: 8,
        padding: 8,
        borderRadius: 8,
        color: '#6b7687',
        backgroundColor: '#f5f7fa',
        fontSize: 10,
        lineHeight: 14
    },
    loadingBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center'
    },
    loadingText: {
        marginTop: 9,
        color: colors.muted,
        fontSize: 12
    },
    errorBox: {
        marginHorizontal: 14,
        marginBottom: 7,
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#fff0f0'
    },
    errorText: {
        color: colors.danger,
        fontSize: 11
    },
    retry: {
        marginTop: 5,
        color: colors.primary,
        fontSize: 11,
        fontWeight: '900'
    },
    empty: {
        alignItems: 'center',
        paddingTop: 60,
        paddingHorizontal: 20
    },
    emptyIcon: {
        fontSize: 36
    },
    emptyTitle: {
        marginTop: 8,
        color: colors.text,
        fontSize: 15,
        fontWeight: '900'
    },
    emptyText: {
        marginTop: 4,
        color: colors.muted,
        textAlign: 'center',
        fontSize: 11
    }
});
