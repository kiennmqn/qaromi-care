import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { colors } from '../src/constants/theme';
import type { TicketMetaResponse } from '../src/types';

function roleName(role: number) {
    if (role === 1) return 'Administrator';
    if (role === 2) return 'Manager';
    if (role === 3) return 'Unit User';
    return 'Employee User';
}

export default function ProfileScreen() {
    const { user, loading, logout } = useAuth();
    const [meta, setMeta] = useState<TicketMetaResponse | null>(null);
    const [logoutBusy, setLogoutBusy] = useState(false);

    useEffect(() => {
        if (user?.role === 4) {
            apiFetch<TicketMetaResponse>('/api/tickets/meta')
                .then(setMeta)
                .catch(() => undefined);
        }
    }, [user?.role]);

    if (!loading && !user) {
        return <Redirect href="/login" />;
    }

    if (!user) return null;

    async function doLogout() {
        setLogoutBusy(true);

        try {
            await logout();
            router.replace('/login');
        } catch (err) {
            Alert.alert(
                'Không thể đăng xuất',
                err instanceof Error ? err.message : 'Vui lòng thử lại'
            );
        } finally {
            setLogoutBusy(false);
        }
    }

    return (
        <SafeAreaView style={styles.safe} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                        {(user.fullName.trim()[0] || 'Q').toUpperCase()}
                    </Text>
                </View>

                <Text style={styles.name}>{user.fullName}</Text>
                <Text style={styles.role}>{roleName(user.role)}</Text>

                <View style={styles.card}>
                    <InfoRow label="Tên đăng nhập" value={user.username} />
                    <InfoRow label="User ID" value={String(user.id)} />
                    <InfoRow
                        label="Nhân sự liên kết"
                        value={user.employeeId ? `#${user.employeeId}` : 'Không gắn'}
                    />
                    <InfoRow
                        label="Phòng ban"
                        value={
                            meta?.currentEmployee?.departmentName ||
                            (user.departmentId ? `ID ${user.departmentId}` : 'Không gắn')
                        }
                        last
                    />
                </View>

                {user.role === 4 && (
                    <View style={styles.notice}>
                        <Text style={styles.noticeTitle}>Quyền Employee User</Text>
                        <Text style={styles.noticeText}>
                            Bạn được tạo yêu cầu và xem toàn bộ Ticket do mình là người giới thiệu.
                            Sau khi gửi, việc sửa và xử lý Ticket thuộc Unit User / Manager / Admin.
                        </Text>
                    </View>
                )}

                <Pressable style={styles.action} onPress={() => router.push('/change-password')}>
                    <Text style={styles.actionIcon}>🔑</Text>
                    <View style={styles.actionText}>
                        <Text style={styles.actionTitle}>Đổi mật khẩu</Text>
                        <Text style={styles.actionSub}>Cập nhật mật khẩu đăng nhập của bạn</Text>
                    </View>
                    <Text style={styles.arrow}>›</Text>
                </Pressable>

                <Pressable
                    style={[styles.logout, logoutBusy && styles.busy]}
                    onPress={doLogout}
                    disabled={logoutBusy}
                >
                    {logoutBusy
                        ? <ActivityIndicator color={colors.danger} />
                        : <Text style={styles.logoutText}>ĐĂNG XUẤT KHỎI THIẾT BỊ</Text>}
                </Pressable>
            </ScrollView>
        </SafeAreaView>
    );
}

function InfoRow({
    label,
    value,
    last = false
}: {
    label: string;
    value: string;
    last?: boolean;
}) {
    return (
        <View style={[styles.infoRow, last && styles.infoRowLast]}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: colors.background
    },
    container: {
        padding: 16,
        paddingBottom: 30
    },
    avatar: {
        width: 74,
        height: 74,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 37,
        backgroundColor: colors.primary
    },
    avatarText: {
        color: '#fff',
        fontSize: 30,
        fontWeight: '900'
    },
    name: {
        marginTop: 11,
        color: colors.text,
        textAlign: 'center',
        fontSize: 20,
        fontWeight: '900'
    },
    role: {
        marginTop: 3,
        color: colors.primary,
        textAlign: 'center',
        fontSize: 11,
        fontWeight: '800'
    },
    card: {
        marginTop: 18,
        paddingHorizontal: 13,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        backgroundColor: colors.card
    },
    infoRow: {
        minHeight: 47,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border
    },
    infoRowLast: {
        borderBottomWidth: 0
    },
    infoLabel: {
        color: colors.muted,
        fontSize: 10,
        fontWeight: '800'
    },
    infoValue: {
        flex: 1,
        color: colors.text,
        textAlign: 'right',
        fontSize: 12,
        fontWeight: '700'
    },
    notice: {
        marginTop: 10,
        padding: 11,
        borderRadius: 11,
        backgroundColor: colors.softBlue
    },
    noticeTitle: {
        color: colors.primary,
        fontSize: 11,
        fontWeight: '900'
    },
    noticeText: {
        marginTop: 3,
        color: colors.muted,
        fontSize: 10,
        lineHeight: 15
    },
    action: {
        minHeight: 62,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
        paddingHorizontal: 13,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 13,
        backgroundColor: colors.card
    },
    actionIcon: {
        fontSize: 22
    },
    actionText: {
        flex: 1
    },
    actionTitle: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '800'
    },
    actionSub: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 10
    },
    arrow: {
        color: colors.primary,
        fontSize: 26
    },
    logout: {
        minHeight: 47,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
        borderWidth: 1,
        borderColor: '#f0b7bb',
        borderRadius: 11,
        backgroundColor: '#fff5f5'
    },
    logoutText: {
        color: colors.danger,
        fontSize: 11,
        fontWeight: '900'
    },
    busy: {
        opacity: .65
    }
});
