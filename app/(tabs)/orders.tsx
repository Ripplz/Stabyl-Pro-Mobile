import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';

interface UserOrder {
    id: string;
    marketId: string;
    side: 'bid' | 'ask';
    price: number;
    amount: number;
    status: string;
}

export default function OrdersScreen() {
    const db = useSQLiteContext();
    const [orders, setOrders] = useState<UserOrder[]>([]);
    const [refreshing, setRefreshing] = useState(false);

    const loadOrders = useCallback(async () => {
        try {
            const result = await db.getAllAsync<UserOrder>('SELECT * FROM user_orders WHERE status = ?', ['open']);
            setOrders(result);
        } catch (e) {
            console.error('Failed to load orders', e);
        }
    }, [db]);

    useFocusEffect(
        useCallback(() => {
            loadOrders();
        }, [loadOrders])
    );

    const onRefresh = async () => {
        setRefreshing(true);
        await loadOrders();
        setRefreshing(false);
    };

    const handleCancel = async (order: UserOrder) => {
        try {
            await db.withTransactionAsync(async () => {
                // Mark cancelled
                await db.runAsync('UPDATE user_orders SET status = ? WHERE id = ?', 'cancelled', order.id);

                // Refund balances
                const [base, quote] = order.marketId.split('-');
                if (order.side === 'bid') {
                    // Refund NGN (quote) - Bid was a Buy order
                    const cost = order.price * order.amount;
                    await db.runAsync(
                        'UPDATE balances SET available = available + ?, locked = locked - ? WHERE asset = ?',
                        cost, cost, quote
                    );
                } else {
                    // Refund Base asset - Ask was a Sell order
                    await db.runAsync(
                        'UPDATE balances SET available = available + ?, locked = locked - ? WHERE asset = ?',
                        order.amount, order.amount, base
                    );
                }
            });
            Toast.show({
                type: 'success',
                text1: 'Success',
                text2: 'Order cancelled'
            });
            loadOrders();
        } catch (e: any) {
            Toast.show({
                type: 'error',
                text1: 'Error',
                text2: 'Failed to cancel order: ' + e.message
            });
        }
    };

    return (
        <ThemedView style={styles.container}>
            <View style={styles.header}>
                <ThemedText type="title">Open Orders</ThemedText>
                <TouchableOpacity onPress={() => router.push('/orders/create')} style={styles.newOrderButton}>
                    <ThemedText style={styles.newOrderText}>+ New Order</ThemedText>
                </TouchableOpacity>
            </View>

            <FlatList
                data={orders}
                keyExtractor={item => item.id}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
                contentContainerStyle={{ paddingBottom: 100 }}
                renderItem={({ item }) => (
                    <View style={styles.card}>
                        <View style={[styles.indicator, { backgroundColor: item.side === 'bid' ? '#00c087' : '#ff3b30' }]} />
                        <View style={styles.cardContent}>
                            <View style={styles.cardRow}>
                                <ThemedText type="subtitle">{item.marketId}</ThemedText>
                                <ThemedText style={{ color: item.side === 'bid' ? '#00c087' : '#ff3b30', fontWeight: 'bold' }}>
                                    {item.side === 'bid' ? 'BUY' : 'SELL'}
                                </ThemedText>
                            </View>
                            <View style={styles.cardRow}>
                                <ThemedText style={styles.detailsText}>
                                    {item.amount.toFixed(4)} <ThemedText style={{ opacity: 0.5, fontSize: 12 }}>qty</ThemedText> @ {item.price.toFixed(2)}
                                </ThemedText>
                                <TouchableOpacity onPress={() => handleCancel(item)} style={styles.cancelButton}>
                                    <ThemedText style={styles.cancelText}>Cancel</ThemedText>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                )}
                ListEmptyComponent={
                    <View style={{ padding: 20, alignItems: 'center', marginTop: 50 }}>
                        <ThemedText style={{ opacity: 0.5 }}>No open orders</ThemedText>
                    </View>
                }
            />
        </ThemedView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingTop: 60,
        paddingHorizontal: 16,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    card: {
        flexDirection: 'row',
        backgroundColor: '#1c1c1e',
        marginBottom: 12,
        borderRadius: 12,
        overflow: 'hidden',
    },
    indicator: {
        width: 4,
    },
    cardContent: {
        flex: 1,
        padding: 16,
    },
    cardRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    detailsText: {
        fontSize: 16,
    },
    cancelButton: {
        backgroundColor: '#2c2c2e',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
    },
    cancelText: {
        color: '#ff3b30',
        fontSize: 12,
        fontWeight: '600',
    },
    newOrderButton: {
        backgroundColor: '#0a7ea4',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    newOrderText: {
        color: '#fff',
        fontWeight: '600',
    }
});
