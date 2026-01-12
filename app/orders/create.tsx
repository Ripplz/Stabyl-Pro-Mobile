import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import * as Crypto from 'expo-crypto';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';

export default function CreateOrderScreen() {
    const { marketId: initialMarketId } = useLocalSearchParams();
    const db = useSQLiteContext();
    const [marketId, setMarketId] = useState(Array.isArray(initialMarketId) ? initialMarketId[0] : (initialMarketId || 'USDC-NGN'));
    const [markets, setMarkets] = useState<string[]>([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [side, setSide] = useState<'buy' | 'sell'>('buy');

    useEffect(() => {
        const fetchMarkets = async () => {
            try {
                const result = await db.getAllAsync<{ marketId: string }>('SELECT marketId FROM markets');
                setMarkets(result.map(m => m.marketId));
            } catch (e) {
                console.error('Failed to fetch markets', e);
            }
        };
        fetchMarkets();
    }, [db]);
    const [price, setPrice] = useState('');
    const [amount, setAmount] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        if (!price || !amount) {
            Toast.show({
                type: 'error',
                text1: 'Error',
                text2: 'Please enter price and amount'
            });
            return;
        }

        const numPrice = parseFloat(price);
        const numAmount = parseFloat(amount);

        if (isNaN(numPrice) || isNaN(numAmount) || numPrice <= 0 || numAmount <= 0) {
            Toast.show({
                type: 'error',
                text1: 'Error',
                text2: 'Invalid numeric values'
            });
            return;
        }

        const cost = numPrice * numAmount;
        const [base, quote] = marketId.split('-'); // e.g., USDC-NGN -> USDC, NGN

        setLoading(true);

        try {
            await db.withTransactionAsync(async () => {
                // Check balances
                const balanceAsset = side === 'buy' ? quote : base; // Buy uses NGN (quote), Sell uses Base
                const requiredAmount = side === 'buy' ? cost : numAmount;

                const balanceResult = await db.getFirstAsync<{ available: number }>(
                    'SELECT available FROM balances WHERE asset = ?',
                    [balanceAsset]
                );

                const available = balanceResult?.available ?? 0;

                if (available < requiredAmount) {
                    throw new Error(`Insufficient ${balanceAsset} balance. Required: ${requiredAmount.toFixed(4)}, Available: ${available.toFixed(4)}`);
                }

                // Insert Order
                const id = Crypto.randomUUID();
                const dbSide = side === 'buy' ? 'bid' : 'ask';
                await db.runAsync(
                    'INSERT INTO user_orders (id, marketId, side, price, amount, status) VALUES (?, ?, ?, ?, ?, ?)',
                    id, marketId, dbSide, numPrice, numAmount, 'open'
                );

                // Update Balances
                // Deduct from Available, Add to Locked
                await db.runAsync(
                    'UPDATE balances SET available = available - ?, locked = locked + ? WHERE asset = ?',
                    requiredAmount, requiredAmount, balanceAsset
                );
            });

            Toast.show({
                type: 'success',
                text1: 'Success',
                text2: 'Order placed successfully'
            });
            router.back();
        } catch (e: any) {
            Toast.show({
                type: 'error',
                text1: 'Order Failed',
                text2: e.message
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <ThemedView style={styles.container}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <IconSymbol name="chevron.left" size={24} color="#fff" />
                </TouchableOpacity>
                <ThemedText type="title">Create Order</ThemedText>
                <View style={{ width: 40 }} />
            </View>

            <View style={styles.form}>
                <TouchableOpacity onPress={() => setModalVisible(true)} style={styles.marketSelector}>
                    <ThemedText style={styles.marketSelectorText}>{marketId}</ThemedText>
                    <IconSymbol name="chevron.down" size={20} color="#888" />
                </TouchableOpacity>

                <Modal
                    visible={modalVisible}
                    transparent={true}
                    animationType="fade"
                    onRequestClose={() => setModalVisible(false)}
                >
                    <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalVisible(false)}>
                        <View style={styles.modalContent}>
                            <ThemedText type="subtitle" style={{ marginBottom: 16 }}>Select Market</ThemedText>
                            <FlatList
                                data={markets}
                                keyExtractor={(item) => item}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        style={styles.modalItem}
                                        onPress={() => {
                                            setMarketId(item);
                                            setModalVisible(false);
                                        }}
                                    >
                                        <ThemedText style={{ fontSize: 16 }}>{item}</ThemedText>
                                        {marketId === item && <IconSymbol name="checkmark" size={20} color="#0a7ea4" />}
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    </TouchableOpacity>
                </Modal>

                <View style={styles.tabsContainer}>
                    <TouchableOpacity
                        style={[styles.tab, side === 'buy' && { backgroundColor: '#00c087' }]}
                        onPress={() => setSide('buy')}
                    >
                        <ThemedText style={{ fontWeight: 'bold', color: side === 'buy' ? '#fff' : '#888' }}>Buy</ThemedText>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, side === 'sell' && { backgroundColor: '#ff3b30' }]}
                        onPress={() => setSide('sell')}
                    >
                        <ThemedText style={{ fontWeight: 'bold', color: side === 'sell' ? '#fff' : '#888' }}>Sell</ThemedText>
                    </TouchableOpacity>
                </View>

                <View style={[styles.inputContainer, { borderColor: side === 'buy' ? 'rgba(0,192,135,0.3)' : 'rgba(255,59,48,0.3)' }]}>
                    <ThemedText style={styles.inputLabel}>Price</ThemedText>
                    <TextInput
                        style={styles.input}
                        value={price}
                        onChangeText={setPrice}
                        keyboardType="numeric"
                        placeholder="0.00"
                        placeholderTextColor="#555"
                    />
                </View>

                <View style={[styles.inputContainer, { borderColor: side === 'buy' ? 'rgba(0,192,135,0.3)' : 'rgba(255,59,48,0.3)' }]}>
                    <ThemedText style={styles.inputLabel}>Amount</ThemedText>
                    <TextInput
                        style={styles.input}
                        value={amount}
                        onChangeText={setAmount}
                        keyboardType="numeric"
                        placeholder="0.00"
                        placeholderTextColor="#555"
                    />
                </View>

                <TouchableOpacity
                    style={[
                        styles.submitButton,
                        { backgroundColor: side === 'buy' ? '#00c087' : '#ff3b30', opacity: loading ? 0.7 : 1 }
                    ]}
                    onPress={handleSubmit}
                    disabled={loading}
                >
                    <ThemedText style={styles.submitButtonText}>
                        {loading ? "Placing Order..." : `${side.toUpperCase()} ${marketId.split('-')[0]}`}
                    </ThemedText>
                </TouchableOpacity>
            </View>
        </ThemedView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingTop: 60,
        paddingHorizontal: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: -10, // Adjust alignment
    },
    form: {
        gap: 16,
    },

    row: {
        flexDirection: 'row',
        gap: 10,
    },
    marketSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        borderWidth: 1,
        borderColor: '#333',
        borderRadius: 8,
        backgroundColor: '#1c1c1e',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: '80%',
        backgroundColor: '#1c1c1e',
        borderRadius: 12,
        padding: 20,
        maxHeight: '60%',
    },
    modalItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#333',
    },
    marketSelectorText: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: '#1c1c1e',
        borderRadius: 8,
        padding: 4,
        marginVertical: 10,
    },
    tab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 6,
    },
    inputContainer: {
        borderWidth: 1,
        borderRadius: 8,
        padding: 12,
        backgroundColor: '#1c1c1e',
        gap: 8,
    },
    inputLabel: {
        fontSize: 12,
        color: '#888',
        fontWeight: '600',
    },
    input: {
        fontSize: 20,
        color: '#fff',
        fontWeight: 'bold',
        padding: 0, // Remove default padding
    },
    submitButton: {
        paddingVertical: 16,
        borderRadius: 30,
        alignItems: 'center',
        marginTop: 20,
    },
    submitButtonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
    }
});
