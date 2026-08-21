import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { colors } from '../src/constants/theme';

export default function ChangePasswordScreen() {
    const { user, loading } = useAuth();

    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!loading && !user) {
        return <Redirect href="/login" />;
    }

    if (!user) return null;

    async function submit() {
        if (!oldPassword || !newPassword || !confirmPassword) {
            setError('Vui lòng nhập đầy đủ các trường.');
            return;
        }

        if (newPassword.length < 6) {
            setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('Xác nhận mật khẩu mới không khớp.');
            return;
        }

        setBusy(true);
        setError('');

        try {
            await apiFetch<{ success: boolean; message: string }>(
                '/api/account/change-password',
                {
                    method: 'POST',
                    body: JSON.stringify({
                        oldPassword,
                        newPassword
                    })
                }
            );

            Alert.alert(
                'Thành công',
                'Đã đổi mật khẩu.',
                [{ text: 'OK', onPress: () => router.back() }]
            );

            setOldPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu');
        } finally {
            setBusy(false);
        }
    }

    return (
        <SafeAreaView style={styles.safe} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.fill}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.container}>
                    <Text style={styles.title}>Bảo mật tài khoản</Text>
                    <Text style={styles.description}>
                        Mật khẩu mới phải có ít nhất 6 ký tự.
                    </Text>

                    {!!error && <Text style={styles.error}>{error}</Text>}

                    <Text style={styles.label}>Mật khẩu hiện tại</Text>
                    <TextInput
                        style={styles.input}
                        value={oldPassword}
                        onChangeText={setOldPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                    />

                    <Text style={styles.label}>Mật khẩu mới</Text>
                    <TextInput
                        style={styles.input}
                        value={newPassword}
                        onChangeText={setNewPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                    />

                    <Text style={styles.label}>Xác nhận mật khẩu mới</Text>
                    <TextInput
                        style={styles.input}
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        onSubmitEditing={submit}
                    />

                    <Pressable
                        style={styles.showRow}
                        onPress={() => setShowPassword(value => !value)}
                    >
                        <Text style={styles.showMark}>{showPassword ? '☑' : '☐'}</Text>
                        <Text style={styles.showText}>Hiện mật khẩu</Text>
                    </Pressable>

                    <Pressable
                        style={[styles.button, busy && styles.busy]}
                        onPress={submit}
                        disabled={busy}
                    >
                        {busy
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.buttonText}>CẬP NHẬT MẬT KHẨU</Text>}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: colors.background
    },
    fill: {
        flex: 1
    },
    container: {
        padding: 18
    },
    title: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '900'
    },
    description: {
        marginTop: 4,
        marginBottom: 18,
        color: colors.muted,
        fontSize: 11
    },
    error: {
        marginBottom: 12,
        padding: 10,
        borderRadius: 9,
        color: colors.danger,
        backgroundColor: '#fff0f0',
        fontSize: 11
    },
    label: {
        marginBottom: 5,
        color: colors.text,
        fontSize: 11,
        fontWeight: '800'
    },
    input: {
        height: 47,
        marginBottom: 13,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9,
        color: colors.text,
        backgroundColor: colors.card,
        fontSize: 14
    },
    showRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        alignSelf: 'flex-start',
        marginBottom: 15
    },
    showMark: {
        color: colors.primary,
        fontSize: 17
    },
    showText: {
        color: colors.muted,
        fontSize: 11,
        fontWeight: '700'
    },
    button: {
        height: 49,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        backgroundColor: colors.primary
    },
    buttonText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '900'
    },
    busy: {
        opacity: .7
    }
});
