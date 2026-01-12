import { OrderBook } from '@/components/OrderBook';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { StreamEngine } from '@/services/StreamEngine';
import { useMarketStore } from '@/store/marketStore';
import { useOrderBookStore } from '@/store/orderBookStore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Button, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';

export default function MarketDetailScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const marketId = Array.isArray(id) ? id[0] : id;

    const [activeTab, setActiveTab] = useState<'book' | 'trades'>('book');
    const trades = useOrderBookStore(state => state.trades);
    const setActiveMarket = useOrderBookStore(state => state.setActiveMarket);

    // Global ticker for price header
    const ticker = useMarketStore(state => state.tickers[marketId]);

    const db = useSQLiteContext();

    useEffect(() => {
        if (marketId) {
            setActiveMarket(marketId);

            // Fetch snapshot from DB
            const loadSnapshot = async () => {
                try {
                    const bidsResult = await db.getAllAsync<{ price: number; size: number }>(
                        'SELECT price, size FROM order_book WHERE marketId = ? AND side = ? ORDER BY price DESC',
                        [marketId, 'bid']
                    );
                    const asksResult = await db.getAllAsync<{ price: number; size: number }>(
                        'SELECT price, size FROM order_book WHERE marketId = ? AND side = ? ORDER BY price ASC',
                        [marketId, 'ask']
                    );

                    const bids: [number, number][] = bidsResult.map(r => [r.price, r.size]);
                    const asks: [number, number][] = asksResult.map(r => [r.price, r.size]);

                    useOrderBookStore.getState().setSnapshot(bids, asks);

                    // Fetch recent trades
                    const tradesResult = await db.getAllAsync<{ price: number; size: number; side: string; ts: number }>(
                        'SELECT price, size, side, ts FROM trades WHERE marketId = ? ORDER BY ts DESC LIMIT 50',
                        [marketId]
                    );

                    if (tradesResult.length > 0) {
                        const tradeObjects = tradesResult.map(t => ({
                            price: t.price,
                            size: t.size,
                            side: t.side as 'buy' | 'sell',
                            ts: t.ts
                        }));
                        useOrderBookStore.getState().setTrades(tradeObjects);

                        // Set last trade from the most recent one
                        const last = tradeObjects[0];
                        useOrderBookStore.getState().setLastTrade(last.price, last.size, last.side);
                    }

                } catch (e) {
                    console.error('Failed to load snapshot', e);
                }
            };
            loadSnapshot();
        }

        // Ensure engine has DB connection
        const engine = StreamEngine.getInstance();
        engine.setDatabase(db);
        if (!engine.hasEvents) {
            engine.loadStream();
        }

        return () => {
            setActiveMarket(null);
            engine.pause();
        };
    }, [marketId, db]);

    const engine = StreamEngine.getInstance();

    return (
        <ThemedView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <IconSymbol name="chevron.left" size={24} color="#fff" />
                </TouchableOpacity>
                <View style={styles.priceContainer}>
                    <ThemedText type="title">{marketId}</ThemedText>
                    <ThemedText type="subtitle" style={{ fontSize: 24 }}>
                        {ticker?.lastPrice?.toFixed(2) ?? '---'}
                    </ThemedText>
                    <ThemedText style={{ fontSize: 12, opacity: 0.6, marginTop: 4 }}>
                        {useMarketStore(state => state.playbackStatus).toUpperCase()}
                    </ThemedText>
                </View>
                <View style={{ width: 40 }} />
            </View>

            <View style={styles.controls}>
                <Button title="Play" onPress={() => engine.play()} />
                <Button title="Pause" onPress={() => engine.pause()} />
                <Button title="Restart" onPress={() => engine.restart()} />
            </View>

            <View style={styles.tabContainer}>
                <TouchableOpacity onPress={() => setActiveTab('book')} style={[styles.tab, activeTab === 'book' && styles.activeTab]}>
                    <ThemedText>Order Book</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setActiveTab('trades')} style={[styles.tab, activeTab === 'trades' && styles.activeTab]}>
                    <ThemedText>Recent Trades</ThemedText>
                </TouchableOpacity>
            </View>

            <View style={styles.content}>
                {activeTab === 'book' ? (
                    <OrderBook />
                ) : (
                    <View style={{ flex: 1 }}>
                        <FlatList
                            data={trades}
                            keyExtractor={(item, index) => `${item.ts}-${index}`}
                            renderItem={({ item }) => (
                                <View style={styles.tradeRow}>
                                    <ThemedText style={{ flex: 1, color: item.side === 'buy' ? 'green' : 'red' }}>{item.price.toFixed(2)}</ThemedText>
                                    <ThemedText style={{ flex: 1, textAlign: 'right' }}>{item.size.toFixed(4)}</ThemedText>
                                    <ThemedText style={{ flex: 1, textAlign: 'right', fontSize: 10 }}>{new Date(item.ts || 0).toLocaleTimeString()}</ThemedText>
                                </View>
                            )}
                            ListHeaderComponent={() => (
                                <View style={styles.tradeRowHeader}>
                                    <ThemedText style={{ flex: 1, color: '#888', fontSize: 12 }}>PRICE</ThemedText>
                                    <ThemedText style={{ flex: 1, textAlign: 'right', color: '#888', fontSize: 12 }}>SIZE</ThemedText>
                                    <ThemedText style={{ flex: 1, textAlign: 'right', color: '#888', fontSize: 12 }}>TIME</ThemedText>
                                </View>
                            )}
                            stickyHeaderIndices={[0]}
                        />
                    </View>
                )}
            </View>

            <LastTradeFooter />
        </ThemedView>
    );
}

const LastTradeFooter = () => {
    const lastTrade = useOrderBookStore(state => state.lastTrade);
    return (
        <View style={styles.footer}>
            <ThemedText>
                Last Trade: {lastTrade ? `${lastTrade.price} (${lastTrade.size})` : '-'}
            </ThemedText>
        </View>
    );
}
const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingTop: 60,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 10,
        marginBottom: 20,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    priceContainer: {
        alignItems: 'center',
    },
    controls: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginBottom: 10,
        gap: 10,
    },
    tabContainer: {
        flexDirection: 'row',
        marginBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#333',
    },
    tab: {
        flex: 1,
        padding: 10,
        alignItems: 'center',
    },
    activeTab: {
        borderBottomWidth: 2,
        borderBottomColor: '#0a7ea4',
    },
    content: {
        flex: 1,
        paddingHorizontal: 10,
    },
    tradeRowHeader: {
        flexDirection: 'row',
        paddingVertical: 12,
        paddingHorizontal: 4,
        borderBottomWidth: 1,
        borderBottomColor: '#333',
        backgroundColor: '#111', // Match theme background
    },
    tradeRow: {
        flexDirection: 'row',
        paddingVertical: 8,
        paddingHorizontal: 4,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#222',
        alignItems: 'center',
    },
    footer: {
        padding: 16,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#333',
        alignItems: 'center',
    }
});
