import { useOrderBookStore } from '@/store/orderBookStore';
import { FlashList } from '@shopify/flash-list';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from './themed-text';

const Row = React.memo(({ price, size, isBid, maxTotal }: { price: number; size: number; isBid: boolean; maxTotal: number }) => {
    const color = isBid ? '#00bfa5' : '#ff5252';
    const bg = isBid ? 'rgba(0, 191, 165, 0.1)' : 'rgba(255, 82, 82, 0.1)';
    // const width = Math.min((size / maxTotal) * 100, 100); // Visual depth bar if needed

    return (
        <View style={[styles.row, { flexDirection: isBid ? 'row-reverse' : 'row' }]}>
            <ThemedText style={[styles.cell, { color }]}>{price.toFixed(2)}</ThemedText>
            <ThemedText style={styles.cell}>{size.toFixed(4)}</ThemedText>
            {/* Background depth bar could go here */}
        </View>
    );
});

export const OrderBook = () => {
    const bids = useOrderBookStore(state => state.bids);
    const asks = useOrderBookStore(state => state.asks);

    // Slice for performance if list is huge, though FlashList handles large lists well.
    // Keeping top 30 for mobile view is usually enough.
    const VISIBLE_ROWS = 30;
    const bidSlice = useMemo(() => bids.slice(0, VISIBLE_ROWS), [bids]);
    const askSlice = useMemo(() => asks.slice(0, VISIBLE_ROWS), [asks]);

    return (
        <View style={styles.container}>
            <View style={styles.column}>
                <ThemedText style={styles.header}>Bids</ThemedText>
                <FlashList
                    data={bidSlice}
                    renderItem={({ item }) => <Row price={item[0]} size={item[1]} isBid={true} maxTotal={100} />}
                    // @ts-ignore
                    estimatedItemSize={24}
                    keyExtractor={(item) => item[0].toString()}
                    showsVerticalScrollIndicator={false}
                />
            </View>
            <View style={styles.column}>
                <ThemedText style={styles.header}>Asks</ThemedText>
                <FlashList
                    data={askSlice}
                    renderItem={({ item }) => <Row price={item[0]} size={item[1]} isBid={false} maxTotal={100} />}
                    // @ts-ignore
                    estimatedItemSize={24}
                    keyExtractor={(item) => item[0].toString()}
                    showsVerticalScrollIndicator={false}
                />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        flex: 1,
        height: '100%',
    },
    column: {
        flex: 1,
        paddingHorizontal: 4,
    },
    header: {
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 4,
        textAlign: 'center',
        opacity: 0.7,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        height: 24,
        alignItems: 'center',
    },
    cell: {
        fontSize: 11,
        fontVariant: ['tabular-nums'],
    }
});
