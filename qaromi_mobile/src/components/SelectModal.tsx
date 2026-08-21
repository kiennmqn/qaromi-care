import { useEffect, useMemo, useState } from 'react';
import {
    FlatList,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { colors } from '../constants/theme';

export interface SelectOption {
    id: number;
    label: string;
    subtitle?: string;
}

interface Props {
    visible: boolean;
    title: string;
    options: SelectOption[];
    selectedId?: number | null;
    searchable?: boolean;
    searchPlaceholder?: string;
    onSelect: (option: SelectOption) => void;
    onClose: () => void;
}

function normalizeText(value: string) {
    // Không dùng String.normalize: một số Android/Hermes cũ có thể thiếu hàm này
    // và làm ứng dụng đóng ngay khi người dùng bắt đầu nhập tìm kiếm.
    return String(value || '')
        .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
        .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
        .replace(/[ìíịỉĩ]/g, 'i')
        .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
        .replace(/[ùúụủũưừứựửữ]/g, 'u')
        .replace(/[ỳýỵỷỹ]/g, 'y')
        .replace(/đ/g, 'd')
        .toLowerCase();
}

export default function SelectModal({
    visible,
    title,
    options,
    selectedId,
    searchable = true,
    searchPlaceholder = 'Gõ để tìm...',
    onSelect,
    onClose
}: Props) {
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (!visible) setSearch('');
    }, [visible]);

    const filteredOptions = useMemo(() => {
        const keyword = normalizeText(search.trim());

        if (!keyword) return options;

        return options.filter(option =>
            normalizeText(`${String(option?.label || '')} ${String(option?.subtitle || '')}`).includes(keyword)
        );
    }, [options, search]);

    function close() {
        setSearch('');
        onClose();
    }

    if (!visible) return null;

    return (
        <View style={styles.overlay}>
                <View style={styles.sheet}>
                    <View style={styles.handle} />

                    <View style={styles.header}>
                        <Text style={styles.title}>{title}</Text>
                        <Pressable style={styles.closeButton} onPress={close}>
                            <Text style={styles.closeText}>✕</Text>
                        </Pressable>
                    </View>

                    {searchable && (
                        <TextInput
                            style={styles.search}
                            value={search}
                            onChangeText={setSearch}
                            placeholder={searchPlaceholder}
                            autoCorrect={false}
                            autoCapitalize="none"
                            returnKeyType="search"
                        />
                    )}

                    <FlatList
                        data={filteredOptions}
                        keyExtractor={item => String(item.id)}
                        keyboardShouldPersistTaps="handled"
                        contentContainerStyle={styles.listContent}
                        renderItem={({ item }) => {
                            const selected = item.id === selectedId;

                            return (
                                <Pressable
                                    style={({ pressed }) => [
                                        styles.option,
                                        selected && styles.optionSelected,
                                        pressed && styles.pressed
                                    ]}
                                    onPress={() => {
                                        setSearch('');
                                        onSelect(item);
                                    }}
                                >
                                    <View style={styles.optionText}>
                                        <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                                            {item.label}
                                        </Text>
                                        {!!item.subtitle && (
                                            <Text style={styles.optionSubtitle}>{item.subtitle}</Text>
                                        )}
                                    </View>

                                    {selected && <Text style={styles.check}>✓</Text>}
                                </Pressable>
                            );
                        }}
                        ListEmptyComponent={
                            <Text style={styles.empty}>Không tìm thấy dữ liệu phù hợp.</Text>
                        }
                    />
                </View>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 9999,
        elevation: 30,
        backgroundColor: colors.card
    },
    sheet: {
        flex: 1,
        paddingTop: 6,
        backgroundColor: colors.card
    },
    handle: {
        width: 42,
        height: 4,
        alignSelf: 'center',
        marginBottom: 6,
        borderRadius: 20,
        backgroundColor: '#ccd4dd'
    },
    header: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingHorizontal: 16
    },
    title: {
        flex: 1,
        color: colors.text,
        fontSize: 16,
        fontWeight: '900'
    },
    closeButton: {
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 9,
        backgroundColor: '#f0f3f6'
    },
    closeText: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '800'
    },
    search: {
        height: 42,
        marginHorizontal: 16,
        marginBottom: 8,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9,
        color: colors.text,
        backgroundColor: '#fafbfd',
        fontSize: 14
    },
    listContent: {
        paddingHorizontal: 12,
        paddingBottom: 12
    },
    option: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border
    },
    optionSelected: {
        borderRadius: 9,
        backgroundColor: colors.softBlue
    },
    pressed: {
        opacity: .68
    },
    optionText: {
        flex: 1
    },
    optionLabel: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700'
    },
    optionLabelSelected: {
        color: colors.primary
    },
    optionSubtitle: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 11
    },
    check: {
        color: colors.primary,
        fontSize: 17,
        fontWeight: '900'
    },
    empty: {
        padding: 24,
        color: colors.muted,
        textAlign: 'center',
        fontSize: 12
    }
});
