import { Redirect, router } from 'expo-router';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../src/auth/AuthContext';
import { colors } from '../src/constants/theme';

function roleName(role: number) {
    if (role === 1) return 'Administrator';
    if (role === 2) return 'Manager';
    if (role === 3) return 'Unit User';
    return 'Employee User';
}

export default function HomeScreen() {
    const { user, loading } = useAuth();

    if (!loading && !user) {
        return <Redirect href="/login" />;
    }

    if (!user) return null;

    return (
        <SafeAreaView style={styles.safe} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.hero}>
                    <Text style={styles.hello}>Xin chào,</Text>
                    <Text style={styles.name}>{user.fullName}</Text>
                    <Text style={styles.role}>{roleName(user.role)}</Text>
                </View>

                <Text style={styles.sectionTitle}>Chức năng nhanh</Text>

                <Pressable
                    style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
                    onPress={() => router.push('/tickets')}
                >
                    <View style={[styles.menuIcon, styles.blue]}>
                        <Text style={styles.menuEmoji}>📋</Text>
                    </View>

                    <View style={styles.menuText}>
                        <Text style={styles.menuTitle}>
                            {user.role === 4 ? 'Đơn hàng của tôi' : 'Đơn hàng'}
                        </Text>
                        <Text style={styles.menuDescription}>
                            {user.role === 4
                                ? 'Theo dõi các yêu cầu do chính bạn giới thiệu'
                                : 'Theo dõi Ticket theo phạm vi tài khoản'}
                        </Text>
                    </View>
                </Pressable>

                {user.role === 4 && (
                    <>
                    <Pressable style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]} onPress={() => router.push('/my-deliveries')}>
                        <View style={[styles.menuIcon, styles.blue]}><Text style={styles.menuEmoji}>🚚</Text></View><View style={styles.menuText}><Text style={styles.menuTitle}>Đơn tôi giao</Text><Text style={styles.menuDescription}>Xác nhận nhận hàng và đã giao khách.</Text></View>
                    </Pressable>
                    <Pressable style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]} onPress={() => router.push('/delivery-fees')}>
                        <View style={[styles.menuIcon, styles.green]}><Text style={styles.menuEmoji}>💰</Text></View><View style={styles.menuText}><Text style={styles.menuTitle}>Cước vận chuyển của tôi</Text><Text style={styles.menuDescription}>Xem lũy kế năm, lọc tháng và trạng thái đối soát.</Text></View>
                    </Pressable>
                    </>
                )}

                <Pressable style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]} onPress={() => router.push('/public-lookup')}>
                    <View style={[styles.menuIcon, styles.gray]}><Text style={styles.menuEmoji}>🌐</Text></View><View style={styles.menuText}><Text style={styles.menuTitle}>Tra cứu chung</Text><Text style={styles.menuDescription}>Tra cứu cá nhân và phòng ban trực tiếp trong ứng dụng.</Text></View>
                </Pressable>

                {user.role <= 3 && (
                    <>
                        <Pressable style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]} onPress={() => router.push('/unit-center')}>
                            <View style={[styles.menuIcon, styles.blue]}><Text style={styles.menuEmoji}>📊</Text></View>
                            <View style={styles.menuText}><Text style={styles.menuTitle}>Điều hành đơn vị</Text><Text style={styles.menuDescription}>Tổng quan tháng/năm, báo cáo vận động và kết quả thực hiện.</Text></View>
                        </Pressable>
                        <Pressable style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]} onPress={() => router.push('/unit-recon')}>
                            <View style={[styles.menuIcon, styles.green]}><Text style={styles.menuEmoji}>🚚</Text></View>
                            <View style={styles.menuText}><Text style={styles.menuTitle}>Đối soát vận chuyển</Text><Text style={styles.menuDescription}>Tra cứu doanh thu, sản lượng và cước theo phòng hoặc người giao.</Text></View>
                        </Pressable>
                    </>
                )}

                {user.role === 4 && (
                    <Pressable
                        style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
                        onPress={() => router.push('/create-ticket')}
                    >
                        <View style={[styles.menuIcon, styles.green]}>
                            <Text style={styles.menuEmoji}>＋</Text>
                        </View>

                        <View style={styles.menuText}>
                            <Text style={styles.menuTitle}>Tạo đơn mới</Text>
                            <Text style={styles.menuDescription}>
                                Gửi yêu cầu DVGT hoặc Nước Qaromi trực tiếp, không cần nhắn Manager tạo hộ.
                            </Text>
                        </View>
                    </Pressable>
                )}

                <Pressable
                    style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
                    onPress={() => router.push('/profile')}
                >
                    <View style={[styles.menuIcon, styles.gray]}>
                        <Text style={styles.menuEmoji}>👤</Text>
                    </View>

                    <View style={styles.menuText}>
                        <Text style={styles.menuTitle}>Tài khoản</Text>
                        <Text style={styles.menuDescription}>
                            Xem thông tin đăng nhập và đăng xuất khỏi thiết bị.
                        </Text>
                    </View>
                </Pressable>

                {user.role !== 4 && (
                    <View style={styles.notice}>
                        <Text style={styles.noticeTitle}>QAROMI CARE Mobile</Text>
                        <Text style={styles.noticeText}>
                            Các chức năng quản trị hệ thống, danh mục, nhân sự và tài khoản Admin vẫn bắt buộc sử dụng Web trên PC.
                        </Text>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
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
    hero: {
        padding: 20,
        borderRadius: 18,
        backgroundColor: colors.primary
    },
    hello: {
        color: 'rgba(255,255,255,.78)',
        fontSize: 13
    },
    name: {
        marginTop: 3,
        color: '#fff',
        fontSize: 24,
        fontWeight: '900'
    },
    role: {
        alignSelf: 'flex-start',
        marginTop: 10,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
        color: '#fff',
        backgroundColor: 'rgba(255,255,255,.17)',
        fontSize: 11,
        fontWeight: '700'
    },
    sectionTitle: {
        marginTop: 22,
        marginBottom: 9,
        color: colors.text,
        fontSize: 16,
        fontWeight: '900'
    },
    menuCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 10,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        backgroundColor: colors.card
    },
    pressed: {
        opacity: .72
    },
    menuIcon: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12
    },
    blue: {
        backgroundColor: colors.softBlue
    },
    green: {
        backgroundColor: colors.softGreen
    },
    gray: {
        backgroundColor: '#f0f2f5'
    },
    menuEmoji: {
        fontSize: 22
    },
    menuText: {
        flex: 1
    },
    menuTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '800'
    },
    menuDescription: {
        marginTop: 3,
        color: colors.muted,
        fontSize: 12,
        lineHeight: 17
    },
    notice: {
        marginTop: 12,
        padding: 13,
        borderRadius: 12,
        backgroundColor: '#fff8df'
    },
    noticeTitle: {
        color: '#7c5d00',
        fontSize: 12,
        fontWeight: '900'
    },
    noticeText: {
        marginTop: 4,
        color: '#7b6a37',
        fontSize: 11,
        lineHeight: 16
    }
});
