import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import SelectModal, { SelectOption } from '../src/components/SelectModal';
import { formatMoney } from '../src/constants/format';
import { colors } from '../src/constants/theme';
import type { TicketMetaResponse } from '../src/types';

type TicketType = 'SERVICE' | 'QAROMI';
type PickerTarget =
    | { type: 'executor' }
    | { type: 'deliverer' }
    | { type: 'service'; index: number }
    | { type: 'product'; index: number }
    | null;

interface ProductLine {
    productId: number | null;
    quantity: number;
}

function normalizeText(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

export default function CreateTicketScreen() {
    const { user, loading: authLoading } = useAuth();

    const [meta, setMeta] = useState<TicketMetaResponse | null>(null);
    const [ticketType, setTicketType] = useState<TicketType>('SERVICE');

    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerAddress, setCustomerAddress] = useState('');
    const [notes, setNotes] = useState('');
    const [executorDepartmentId, setExecutorDepartmentId] = useState<number | null>(null);

    const [serviceIds, setServiceIds] = useState<Array<number | null>>([null]);
    const [productLines, setProductLines] = useState<ProductLine[]>([
        { productId: null, quantity: 1 }
    ]);

    const [deliveryType, setDeliveryType] = useState<'referrer' | 'default' | 'other'>('referrer');
    const [otherDelivererEmployeeId, setOtherDelivererEmployeeId] = useState<number | null>(null);
    const [picker, setPicker] = useState<PickerTarget>(null);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        loadMeta();
    }, []);

    async function loadMeta() {
        setLoading(true);
        setError('');

        try {
            const result = await apiFetch<TicketMetaResponse>('/api/tickets/meta');
            setMeta(result);

            if (result.executors.length === 1) {
                setExecutorDepartmentId(result.executors[0].id);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tạo đơn');
        } finally {
            setLoading(false);
        }
    }

    const selectedExecutor = useMemo(
        () => meta?.executors.find(item => item.id === executorDepartmentId) || null,
        [executorDepartmentId, meta]
    );

    const isOfficeDelivery = useMemo(() => (
        ticketType === 'QAROMI' &&
        normalizeText(selectedExecutor?.name || '').includes('van phong')
    ), [selectedExecutor, ticketType]);

    const selectedServices = useMemo(
        () => serviceIds.map(id => meta?.services.find(item => item.id === id) || null),
        [meta, serviceIds]
    );

    const selectedProducts = useMemo(
        () => productLines.map(line => meta?.products.find(item => item.id === line.productId) || null),
        [meta, productLines]
    );

    if (!authLoading && !user) {
        return <Redirect href="/login" />;
    }

    if (!authLoading && user && user.role !== 4) {
        return (
            <SafeAreaView style={styles.safe} edges={['bottom']}>
                <View style={styles.blocked}>
                    <Text style={styles.blockedIcon}>ℹ️</Text>
                    <Text style={styles.blockedTitle}>Màn tạo đơn Mobile giai đoạn 1</Text>
                    <Text style={styles.blockedText}>
                        Phiên bản đầu tiên ưu tiên luồng Employee User. Unit User / Manager / Admin
                        tiếp tục tạo và xử lý Ticket trên Web trong giai đoạn kiểm thử.
                    </Text>
                    <Pressable style={styles.primaryButton} onPress={() => router.replace('/home')}>
                        <Text style={styles.primaryButtonText}>Về Trang chủ</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    if (!user) return null;

    function selectService(index: number, option: SelectOption) {
        setServiceIds(current =>
            current.map((value, itemIndex) => itemIndex === index ? option.id : value)
        );
        setPicker(null);
    }

    function selectProduct(index: number, option: SelectOption) {
        setProductLines(current =>
            current.map((line, itemIndex) =>
                itemIndex === index ? { ...line, productId: option.id } : line
            )
        );
        setPicker(null);
    }

    function addServiceRow() {
        if (serviceIds.length < 3) setServiceIds(current => [...current, null]);
    }

    function addProductRow() {
        if (productLines.length < 3) {
            setProductLines(current => [...current, { productId: null, quantity: 1 }]);
        }
    }

    function removeServiceRow(index: number) {
        setServiceIds(current => current.filter((_, itemIndex) => itemIndex !== index));
    }

    function removeProductRow(index: number) {
        setProductLines(current => current.filter((_, itemIndex) => itemIndex !== index));
    }

    async function submit() {
        if (!meta?.currentEmployee) {
            setError('Tài khoản chưa được liên kết với hồ sơ nhân sự đang hoạt động.');
            return;
        }

        if (!customerName.trim()) {
            setError('Vui lòng nhập tên Khách hàng.');
            return;
        }

        if (!executorDepartmentId) {
            setError('Vui lòng chọn Đơn vị thực hiện.');
            return;
        }

        if (!customerPhone.trim() && !(ticketType === 'QAROMI' && isOfficeDelivery)) {
            setError('Vui lòng nhập Số điện thoại Khách hàng.');
            return;
        }

        const validServiceIds = serviceIds.filter((id): id is number => !!id);
        const validProducts = productLines
            .filter(line => !!line.productId && line.quantity > 0)
            .map(line => ({
                productId: line.productId as number,
                quantity: Math.max(1, Math.floor(line.quantity))
            }));

        if (ticketType === 'SERVICE' && validServiceIds.length === 0) {
            setError('Vui lòng chọn ít nhất 1 Dịch vụ.');
            return;
        }

        if (ticketType === 'QAROMI' && validProducts.length === 0) {
            setError('Vui lòng chọn ít nhất 1 Sản phẩm Qaromi.');
            return;
        }

        if (isOfficeDelivery && deliveryType === 'other' && !otherDelivererEmployeeId) {
            setError('Vui lòng tìm và chọn người nhận giao hộ.');
            return;
        }

        setSaving(true);
        setError('');

        try {
            const payload = ticketType === 'SERVICE'
                ? {
                    ticketType,
                    customerName: customerName.trim(),
                    customerPhone: customerPhone.trim(),
                    customerAddress: customerAddress.trim(),
                    notes: notes.trim(),
                    executorDepartmentId,
                    referrerEmployeeId: meta.currentEmployee.id,
                    serviceIds: validServiceIds
                }
                : {
                    ticketType,
                    customerName: customerName.trim(),
                    customerPhone: customerPhone.trim(),
                    customerAddress: customerAddress.trim(),
                    notes: notes.trim(),
                    executorDepartmentId,
                    referrerEmployeeId: meta.currentEmployee.id,
                    products: validProducts,
                    ...(isOfficeDelivery ? { deliveryType, otherDelivererEmployeeId } : {})
                };

            const result = await apiFetch<{
                success: boolean;
                message: string;
                ticketIds: number[];
            }>('/api/tickets', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            Alert.alert(
                'Đã gửi đơn',
                `${result.message}\nTicket: ${result.ticketIds.map(id => `#${id}`).join(', ')}`,
                [
                    {
                        text: 'Xem đơn của tôi',
                        onPress: () => router.replace('/tickets')
                    }
                ]
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Không thể tạo đơn');
        } finally {
            setSaving(false);
        }
    }

    function pickerConfig() {
        if (!meta || !picker) return null;

        if (picker.type === 'executor') {
            return {
                title: 'Chọn Đơn vị thực hiện',
                selectedId: executorDepartmentId,
                options: meta.executors.map(item => ({
                    id: item.id,
                    label: item.name
                })),
                onSelect: (option: SelectOption) => {
                    setExecutorDepartmentId(option.id);
                    setPicker(null);
                }
            };
        }

        if (picker.type === 'service') {
            return {
                title: `Chọn Dịch vụ ${picker.index + 1}`,
                selectedId: serviceIds[picker.index],
                options: meta.services.map(item => ({
                    id: item.id,
                    label: item.name,
                    subtitle: `${item.unit || 'Lần'} • ${formatMoney(item.defaultPrice)}`
                })),
                onSelect: (option: SelectOption) => selectService(picker.index, option)
            };
        }


        if (picker.type === 'deliverer') {
            return {
                title: 'Tìm người nhận giao hộ',
                selectedId: otherDelivererEmployeeId,
                options: (meta.deliveryEmployees || []).map(item => ({
                    id: item.id,
                    label: item.fullName,
                    subtitle: item.departmentName || 'Chưa xác định phòng ban'
                })),
                onSelect: (option: SelectOption) => {
                    setOtherDelivererEmployeeId(option.id);
                    setDeliveryType('other');
                    setPicker(null);
                }
            };
        }

        return {
            title: `Chọn Sản phẩm ${picker.index + 1}`,
            selectedId: productLines[picker.index]?.productId,
            options: meta.products.map(item => ({
                id: item.id,
                label: item.name,
                subtitle: `${item.unit || 'SP'} • ${formatMoney(item.defaultPrice)}`
            })),
            onSelect: (option: SelectOption) => selectProduct(picker.index, option)
        };
    }

    const pickerData = pickerConfig();

    if (loading) {
        return (
            <SafeAreaView style={styles.safe} edges={['bottom']}>
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={styles.loadingText}>Đang chuẩn bị biểu mẫu...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safe} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.fill}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.container}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.employeeBox}>
                        <Text style={styles.employeeLabel}>Người giới thiệu</Text>
                        <Text style={styles.employeeName}>
                            {meta?.currentEmployee?.fullName || user.fullName}
                        </Text>
                        <Text style={styles.employeeDept}>
                            {meta?.currentEmployee?.departmentName || 'Chưa xác định đơn vị'}
                        </Text>
                        <Text style={styles.employeeNote}>
                            Tài khoản Nhân viên chỉ được gửi đơn dưới chính hồ sơ nhân sự của mình.
                        </Text>
                    </View>

                    <View style={styles.typeSwitch}>
                        <Pressable
                            style={[
                                styles.typeButton,
                                ticketType === 'SERVICE' && styles.typeServiceActive
                            ]}
                            onPress={() => setTicketType('SERVICE')}
                        >
                            <Text
                                style={[
                                    styles.typeText,
                                    ticketType === 'SERVICE' && styles.typeTextActive
                                ]}
                            >
                                🔧 Dịch vụ GT
                            </Text>
                        </Pressable>

                        <Pressable
                            style={[
                                styles.typeButton,
                                ticketType === 'QAROMI' && styles.typeQaromiActive
                            ]}
                            onPress={() => setTicketType('QAROMI')}
                        >
                            <Text
                                style={[
                                    styles.typeText,
                                    ticketType === 'QAROMI' && styles.typeTextActive
                                ]}
                            >
                                💧 Nước Qaromi
                            </Text>
                        </Pressable>
                    </View>

                    {!!error && <Text style={styles.error}>{error}</Text>}

                    <Section title="Thông tin Khách hàng">
                        <Field label="Tên Khách hàng *">
                            <TextInput
                                style={styles.input}
                                value={customerName}
                                onChangeText={setCustomerName}
                                placeholder="Nhập tên Khách hàng"
                            />
                        </Field>

                        <Field label={`Số điện thoại${ticketType === 'QAROMI' && isOfficeDelivery ? '' : ' *'}`}>
                            <TextInput
                                style={styles.input}
                                value={customerPhone}
                                onChangeText={setCustomerPhone}
                                placeholder="VD: 0912345678"
                                keyboardType="phone-pad"
                            />
                        </Field>

                        <Field label="Địa chỉ">
                            <TextInput
                                style={styles.input}
                                value={customerAddress}
                                onChangeText={setCustomerAddress}
                                placeholder="Địa chỉ Khách hàng"
                            />
                        </Field>
                    </Section>

                    <Section title="Đơn vị thực hiện">
                        <ChoiceButton
                            label={selectedExecutor?.name || '-- Chọn Đơn vị thực hiện --'}
                            empty={!selectedExecutor}
                            onPress={() => setPicker({ type: 'executor' })}
                        />
                    </Section>

                    {ticketType === 'SERVICE' ? (
                        <Section title="Dịch vụ yêu cầu">
                            {serviceIds.map((serviceId, index) => (
                                <View style={styles.lineBlock} key={`service-${index}`}>
                                    <View style={styles.lineHeader}>
                                        <Text style={styles.lineTitle}>Dịch vụ {index + 1}</Text>
                                        {serviceIds.length > 1 && (
                                            <Pressable onPress={() => removeServiceRow(index)}>
                                                <Text style={styles.removeText}>Xóa</Text>
                                            </Pressable>
                                        )}
                                    </View>

                                    <ChoiceButton
                                        label={selectedServices[index]?.name || '-- Chọn Dịch vụ --'}
                                        empty={!serviceId}
                                        onPress={() => setPicker({ type: 'service', index })}
                                    />
                                </View>
                            ))}

                            {serviceIds.length < 3 && (
                                <Pressable style={styles.addLineButton} onPress={addServiceRow}>
                                    <Text style={styles.addLineText}>＋ Thêm Dịch vụ</Text>
                                </Pressable>
                            )}
                        </Section>
                    ) : (
                        <Section title="Sản phẩm Qaromi">
                            {productLines.map((line, index) => (
                                <View style={styles.lineBlock} key={`product-${index}`}>
                                    <View style={styles.lineHeader}>
                                        <Text style={styles.lineTitle}>Sản phẩm {index + 1}</Text>
                                        {productLines.length > 1 && (
                                            <Pressable onPress={() => removeProductRow(index)}>
                                                <Text style={styles.removeText}>Xóa</Text>
                                            </Pressable>
                                        )}
                                    </View>

                                    <ChoiceButton
                                        label={selectedProducts[index]?.name || '-- Chọn Sản phẩm --'}
                                        empty={!line.productId}
                                        onPress={() => setPicker({ type: 'product', index })}
                                    />

                                    <View style={styles.quantityRow}>
                                        <Text style={styles.quantityLabel}>Số lượng</Text>

                                        <View style={styles.stepper}>
                                            <Pressable
                                                style={styles.stepButton}
                                                onPress={() =>
                                                    setProductLines(current =>
                                                        current.map((item, itemIndex) =>
                                                            itemIndex === index
                                                                ? { ...item, quantity: Math.max(1, item.quantity - 1) }
                                                                : item
                                                        )
                                                    )
                                                }
                                            >
                                                <Text style={styles.stepText}>−</Text>
                                            </Pressable>

                                            <TextInput
                                                style={styles.quantityInput}
                                                value={String(line.quantity)}
                                                onChangeText={value =>
                                                    setProductLines(current =>
                                                        current.map((item, itemIndex) =>
                                                            itemIndex === index
                                                                ? {
                                                                    ...item,
                                                                    quantity: Math.max(
                                                                        1,
                                                                        Number(value.replace(/\D/g, '')) || 1
                                                                    )
                                                                }
                                                                : item
                                                        )
                                                    )
                                                }
                                                keyboardType="number-pad"
                                            />

                                            <Pressable
                                                style={styles.stepButton}
                                                onPress={() =>
                                                    setProductLines(current =>
                                                        current.map((item, itemIndex) =>
                                                            itemIndex === index
                                                                ? { ...item, quantity: item.quantity + 1 }
                                                                : item
                                                        )
                                                    )
                                                }
                                            >
                                                <Text style={styles.stepText}>＋</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                </View>
                            ))}

                            {productLines.length < 3 && (
                                <Pressable style={styles.addLineButton} onPress={addProductRow}>
                                    <Text style={styles.addLineText}>＋ Thêm Sản phẩm</Text>
                                </Pressable>
                            )}
                        </Section>
                    )}

                    {isOfficeDelivery && (
                        <Section title="Giao nước Khối Văn phòng">
                            <Text style={styles.deliveryDescription}>
                                Chọn người giao hàng. Phí mặc định hiện tại: {formatMoney(meta?.deliveryFee || 0)}/SP.
                            </Text>

                            <Pressable
                                style={[
                                    styles.radioCard,
                                    deliveryType === 'referrer' && styles.radioCardActive
                                ]}
                                onPress={() => setDeliveryType('referrer')}
                            >
                                <Text style={styles.radioMark}>
                                    {deliveryType === 'referrer' ? '●' : '○'}
                                </Text>
                                <View style={styles.radioText}>
                                    <Text style={styles.radioTitle}>
                                        {meta?.currentEmployee?.fullName || user.fullName}
                                    </Text>
                                    <Text style={styles.radioSubtitle}>Người giới thiệu tự giao</Text>
                                </View>
                            </Pressable>

                            <Pressable
                                style={[
                                    styles.radioCard,
                                    deliveryType === 'other' && styles.radioCardActive
                                ]}
                                onPress={() => { setDeliveryType('other'); setPicker({ type: 'deliverer' }); }}
                            >
                                <Text style={styles.radioMark}>{deliveryType === 'other' ? '●' : '○'}</Text>
                                <View style={styles.radioText}>
                                    <Text style={styles.radioTitle}>
                                        {meta?.deliveryEmployees?.find(item => item.id === otherDelivererEmployeeId)?.fullName || 'Tìm người giao khác'}
                                    </Text>
                                    <Text style={styles.radioSubtitle}>Gõ tên hoặc phòng ban để nhờ lấy/giao hộ</Text>
                                </View>
                            </Pressable>

                            <Pressable
                                style={[
                                    styles.radioCard,
                                    deliveryType === 'default' && styles.radioCardActive
                                ]}
                                onPress={() => setDeliveryType('default')}
                            >
                                <Text style={styles.radioMark}>
                                    {deliveryType === 'default' ? '●' : '○'}
                                </Text>
                                <View style={styles.radioText}>
                                    <Text style={styles.radioTitle}>{meta?.defaultDelivererName}</Text>
                                    <Text style={styles.radioSubtitle}>Người giao mặc định</Text>
                                </View>
                            </Pressable>
                        </Section>
                    )}

                    <Section title="Ghi chú">
                        <TextInput
                            style={[styles.input, styles.textarea]}
                            value={notes}
                            onChangeText={setNotes}
                            placeholder="Thông tin bổ sung cho đơn vị xử lý..."
                            multiline
                            textAlignVertical="top"
                        />
                    </Section>

                    <View style={styles.submitNote}>
                        <Text style={styles.submitNoteText}>
                            Sau khi gửi, bạn chỉ theo dõi tiến độ. Việc chỉnh sửa và xử lý Ticket sẽ do Unit User,
                            Manager hoặc Admin thực hiện.
                        </Text>
                    </View>

                    <Pressable
                        style={({ pressed }) => [
                            styles.primaryButton,
                            (pressed || saving) && styles.buttonPressed
                        ]}
                        onPress={submit}
                        disabled={saving}
                    >
                        {saving
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.primaryButtonText}>GỬI YÊU CẦU</Text>}
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>

            {!!pickerData && (
                <SelectModal
                    visible
                    title={pickerData.title}
                    options={pickerData.options}
                    selectedId={pickerData.selectedId}
                    onSelect={pickerData.onSelect}
                    onClose={() => setPicker(null)}
                />
            )}
        </SafeAreaView>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {children}
        </View>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <View style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            {children}
        </View>
    );
}

function ChoiceButton({
    label,
    empty,
    onPress
}: {
    label: string;
    empty?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable style={styles.choiceButton} onPress={onPress}>
            <Text style={[styles.choiceText, empty && styles.choiceEmpty]} numberOfLines={2}>
                {label}
            </Text>
            <Text style={styles.choiceArrow}>›</Text>
        </Pressable>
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
        padding: 14,
        paddingBottom: 30
    },
    loadingBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center'
    },
    loadingText: {
        marginTop: 8,
        color: colors.muted,
        fontSize: 12
    },
    employeeBox: {
        padding: 13,
        borderWidth: 1,
        borderColor: '#bad6ee',
        borderRadius: 13,
        backgroundColor: colors.softBlue
    },
    employeeLabel: {
        color: colors.muted,
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase'
    },
    employeeName: {
        marginTop: 3,
        color: colors.primary,
        fontSize: 16,
        fontWeight: '900'
    },
    employeeDept: {
        marginTop: 2,
        color: colors.text,
        fontSize: 11,
        fontWeight: '700'
    },
    employeeNote: {
        marginTop: 7,
        color: colors.muted,
        fontSize: 10,
        lineHeight: 14
    },
    typeSwitch: {
        flexDirection: 'row',
        gap: 7,
        marginVertical: 12
    },
    typeButton: {
        flex: 1,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 11,
        backgroundColor: colors.card
    },
    typeServiceActive: {
        borderColor: colors.service,
        backgroundColor: colors.service
    },
    typeQaromiActive: {
        borderColor: colors.qaromi,
        backgroundColor: colors.qaromi
    },
    typeText: {
        color: colors.muted,
        fontSize: 12,
        fontWeight: '800'
    },
    typeTextActive: {
        color: '#fff'
    },
    error: {
        marginBottom: 10,
        padding: 10,
        borderRadius: 9,
        color: colors.danger,
        backgroundColor: '#fff0f0',
        fontSize: 11,
        lineHeight: 15
    },
    section: {
        marginBottom: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 13,
        backgroundColor: colors.card
    },
    sectionTitle: {
        marginBottom: 9,
        color: colors.text,
        fontSize: 13,
        fontWeight: '900'
    },
    field: {
        marginBottom: 10
    },
    label: {
        marginBottom: 5,
        color: colors.text,
        fontSize: 10,
        fontWeight: '800'
    },
    input: {
        minHeight: 43,
        paddingHorizontal: 11,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9,
        color: colors.text,
        backgroundColor: '#fbfcfd',
        fontSize: 13
    },
    textarea: {
        minHeight: 78,
        paddingTop: 10,
        paddingBottom: 10
    },
    choiceButton: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9,
        backgroundColor: '#fbfcfd'
    },
    choiceText: {
        flex: 1,
        color: colors.text,
        fontSize: 12,
        fontWeight: '700'
    },
    choiceEmpty: {
        color: colors.muted,
        fontWeight: '500'
    },
    choiceArrow: {
        color: colors.primary,
        fontSize: 24,
        lineHeight: 24
    },
    lineBlock: {
        marginBottom: 9,
        padding: 9,
        borderWidth: 1,
        borderColor: '#e3e8ee',
        borderRadius: 10,
        backgroundColor: '#fafbfd'
    },
    lineHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6
    },
    lineTitle: {
        color: colors.muted,
        fontSize: 10,
        fontWeight: '800'
    },
    removeText: {
        color: colors.danger,
        fontSize: 10,
        fontWeight: '800'
    },
    addLineButton: {
        minHeight: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.primary,
        borderRadius: 8
    },
    addLineText: {
        color: colors.primary,
        fontSize: 10,
        fontWeight: '900'
    },
    quantityRow: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginTop: 7
    },
    quantityLabel: {
        color: colors.text,
        fontSize: 10,
        fontWeight: '800'
    },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center'
    },
    stepButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: '#fff'
    },
    stepText: {
        color: colors.primary,
        fontSize: 18,
        fontWeight: '900'
    },
    quantityInput: {
        width: 54,
        height: 36,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
        color: colors.text,
        textAlign: 'center',
        fontSize: 13,
        fontWeight: '800'
    },
    deliveryDescription: {
        marginBottom: 8,
        color: colors.muted,
        fontSize: 10,
        lineHeight: 14
    },
    radioCard: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        marginBottom: 7,
        padding: 9,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9
    },
    radioCardActive: {
        borderColor: colors.qaromi,
        backgroundColor: colors.softGreen
    },
    radioMark: {
        color: colors.qaromi,
        fontSize: 17
    },
    radioText: {
        flex: 1
    },
    radioTitle: {
        color: colors.text,
        fontSize: 12,
        fontWeight: '800'
    },
    radioSubtitle: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 9
    },
    submitNote: {
        marginBottom: 10,
        padding: 10,
        borderRadius: 9,
        backgroundColor: '#fff8df'
    },
    submitNoteText: {
        color: '#735f22',
        fontSize: 10,
        lineHeight: 15
    },
    primaryButton: {
        minHeight: 50,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 11,
        backgroundColor: colors.primary
    },
    primaryButtonText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '900'
    },
    buttonPressed: {
        opacity: .72
    },
    blocked: {
        flex: 1,
        justifyContent: 'center',
        padding: 20
    },
    blockedIcon: {
        textAlign: 'center',
        fontSize: 38
    },
    blockedTitle: {
        marginTop: 10,
        color: colors.text,
        textAlign: 'center',
        fontSize: 18,
        fontWeight: '900'
    },
    blockedText: {
        marginVertical: 14,
        color: colors.muted,
        textAlign: 'center',
        fontSize: 12,
        lineHeight: 18
    }
});
