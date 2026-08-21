import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../src/auth/AuthContext';
import { colors } from '../src/constants/theme';

export default function LoginScreen() {
    const { user, loading, login } = useAuth();

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (!loading && user) {
        return <Redirect href="/home" />;
    }

    async function submit() {
        if (!username.trim() || !password) {
            setError('Vui lòng nhập tài khoản và mật khẩu');
            return;
        }

        setBusy(true);
        setError('');

        try {
            await login(username.trim(), password);
            router.replace('/home');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Đăng nhập không thành công');
        } finally {
            setBusy(false);
        }
    }

    return (
        <SafeAreaView style={styles.safe}>
            <KeyboardAvoidingView
                style={styles.fill}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.container}>
                    <View style={styles.brand}>
                        <View style={styles.logoPlaceholder}>
                            <Image source={require('../assets/logo-quawaco.png')} style={styles.logoImage} resizeMode="contain" />
                        </View>

                        <Text style={styles.brandName}>QAROMI CARE</Text>
                        <Text style={styles.subtitle}>Đăng nhập hệ thống</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.label}>Tên đăng nhập</Text>
                        <TextInput
                            style={styles.input}
                            value={username}
                            onChangeText={setUsername}
                            placeholder="Nhập tên đăng nhập"
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="next"
                        />

                        <Text style={styles.label}>Mật khẩu</Text>
                        <TextInput
                            style={styles.input}
                            value={password}
                            onChangeText={setPassword}
                            placeholder="Nhập mật khẩu"
                            secureTextEntry
                            returnKeyType="done"
                            onSubmitEditing={submit}
                        />

                        {!!error && <Text style={styles.error}>{error}</Text>}

                        <Pressable
                            style={({ pressed }) => [
                                styles.button,
                                (pressed || busy) && styles.buttonPressed
                            ]}
                            onPress={submit}
                            disabled={busy}
                        >
                            {busy
                                ? <ActivityIndicator color="#fff" />
                                : <Text style={styles.buttonText}>ĐĂNG NHẬP</Text>}
                        </Pressable>
                    </View>

                    <Text style={styles.footer}>
                        Công ty CP Nước sạch Quảng Ninh • QAROMI CARE Mobile
                    </Text>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: colors.primary
    },
    fill: {
        flex: 1
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        padding: 20
    },
    brand: {
        alignItems: 'center',
        marginBottom: 22
    },
    logoPlaceholder: {
        width: 92,
        height: 92,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 22,
        backgroundColor: '#fff'
    },
    logoImage: {
        width: 84,
        height: 84,
        borderRadius: 16
    },
    brandName: {
        marginTop: 12,
        color: '#fff',
        fontSize: 28,
        fontWeight: '900'
    },
    subtitle: {
        marginTop: 4,
        color: 'rgba(255,255,255,.84)',
        fontSize: 14
    },
    card: {
        padding: 18,
        borderRadius: 18,
        backgroundColor: '#fff'
    },
    label: {
        marginBottom: 6,
        color: colors.text,
        fontSize: 13,
        fontWeight: '700'
    },
    input: {
        height: 50,
        marginBottom: 15,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        color: colors.text,
        backgroundColor: '#fbfcfe',
        fontSize: 15
    },
    error: {
        marginBottom: 12,
        color: colors.danger,
        fontSize: 13
    },
    button: {
        height: 50,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        backgroundColor: colors.primary
    },
    buttonPressed: {
        opacity: .72
    },
    buttonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '900'
    },
    footer: {
        marginTop: 20,
        color: 'rgba(255,255,255,.78)',
        textAlign: 'center',
        fontSize: 11
    }
});
