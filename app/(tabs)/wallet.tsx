import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useMarketStore } from '@/store/marketStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Switch, View } from 'react-native';

interface Balance {
    asset: string;
    available: number;
    locked: number;
}

const HIDE_SMALL_BALANCES_KEY = 'HIDE_SMALL_BALANCES';

export default function WalletScreen() {
    const db = useSQLiteContext();
    const [balances, setBalances] = useState<Balance[]>([]);
    const [initialPrices, setInitialPrices] = useState<Record<string, number>>({});
    const [hideSmallBalances, setHideSmallBalances] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const tickers = useMarketStore(state => state.tickers);

    const loadData = useCallback(async () => {
        try {
            const balancesResult = await db.getAllAsync<Balance>('SELECT * FROM balances');
            setBalances(balancesResult);

            const marketsResult = await db.getAllAsync<{ marketId: string; initialLastPrice: number }>('SELECT marketId, initialLastPrice FROM markets');
            const pricesMap: Record<string, number> = {};
            marketsResult.forEach(m => {
                pricesMap[m.marketId] = m.initialLastPrice;
            });
            setInitialPrices(pricesMap);
        } catch (e) {
            console.error('Failed to load wallet data', e);
        }
    }, [db]);

    const loadSettings = async () => {
        try {
            const value = await AsyncStorage.getItem(HIDE_SMALL_BALANCES_KEY);
            if (value !== null) {
                setHideSmallBalances(JSON.parse(value));
            }
        } catch (e) {
            console.error(e);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
            loadSettings();
        }, [loadData])
    );

    const toggleHideSmallBalances = async (value: boolean) => {
        setHideSmallBalances(value);
        await AsyncStorage.setItem(HIDE_SMALL_BALANCES_KEY, JSON.stringify(value));
    };

    const getAssetValueInNGN = (balance: Balance) => {
        if (balance.asset === 'NGN') return balance.available + balance.locked;

        // Attempt to find a market like 'USDT-NGN' or 'USDC-NGN'
        // This assumes the quote is always NGN for simplification here.
        // If we have ETH-USDT, this simple logic is insufficient, but for now we follow the prompt's implied simple pairs.
        // We try [Asset]-NGN.
        const marketId = `${balance.asset}-NGN`;
        const ticker = tickers[marketId];
        const price = ticker?.lastPrice ?? initialPrices[marketId] ?? 0; // Use live ticker or fallback to initial price

        return (balance.available + balance.locked) * price;
    };

    const filteredBalances = balances.filter(b => {
        if (!hideSmallBalances) return true;
        const value = getAssetValueInNGN(b);
        return value >= 100;
    });

    const onRefresh = async () => {
        setRefreshing(true);
        await loadData();
        setRefreshing(false);
    };

    return (
        <ThemedView style={styles.container}>
            <View style={styles.header}>
                <ThemedText type="title">Wallet</ThemedText>
                <View style={styles.switchContainer}>
                    <ThemedText style={{ marginRight: 8 }}>Hide small balances</ThemedText>
                    <Switch value={hideSmallBalances} onValueChange={toggleHideSmallBalances} />
                </View>
            </View>

            <FlatList
                data={filteredBalances}
                keyExtractor={item => item.asset}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
                renderItem={({ item }) => (
                    <View style={styles.row}>
                        <View style={styles.assetContainer}>
                            <ThemedText type="subtitle">{item.asset}</ThemedText>
                        </View>
                        <View style={styles.valuesContainer}>
                            <View style={styles.valueRow}>
                                <ThemedText style={styles.label}>Available:</ThemedText>
                                <ThemedText>{item.available.toFixed(item.asset === 'NGN' ? 2 : 4)}</ThemedText>
                            </View>
                            <View style={styles.valueRow}>
                                <ThemedText style={styles.label}>In Orders:</ThemedText>
                                <ThemedText style={{ opacity: 0.7 }}>{item.locked.toFixed(item.asset === 'NGN' ? 2 : 4)}</ThemedText>
                            </View>
                        </View>
                    </View>
                )}
                ListEmptyComponent={
                    <View style={{ padding: 20, alignItems: 'center' }}>
                        <ThemedText>No balances found.</ThemedText>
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
        paddingHorizontal: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    switchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#333',
    },
    assetContainer: {
        flex: 1,
    },
    valuesContainer: {
        alignItems: 'flex-end',
        gap: 4,
    },
    valueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    label: {
        fontSize: 12,
        opacity: 0.6,
    }
});
