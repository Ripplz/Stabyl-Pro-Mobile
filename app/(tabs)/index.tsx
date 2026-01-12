import { IconSymbol } from '@/components/ui/icon-symbol';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';

import { HelloWave } from '@/components/hello-wave';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { StreamEngine } from '@/services/StreamEngine';
import { useMarketStore } from '@/store/marketStore';

interface Market {
  marketId: string;
  base: string;
  quote: string;
  initialLastPrice: number;
  initialChange24h: number;
  isFavourite: number;
}

const MarketItem = ({ market, onToggleFav }: { market: Market; onToggleFav: (id: string, current: number) => void }) => {
  const router = useRouter();
  const liveData = useMarketStore(state => state.tickers[market.marketId]);

  // Fallback to initial if no live update yet
  const price = liveData?.lastPrice ?? market.initialLastPrice;
  const change = market.initialChange24h;

  return (
    <TouchableOpacity
      style={styles.itemContainer}
      onPress={() => router.push(`/market/${market.marketId}`)}
    >
      <View style={styles.left}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={(e) => { e.stopPropagation(); onToggleFav(market.marketId, market.isFavourite); }}>
            <IconSymbol
              name={market.isFavourite ? 'star.fill' : 'star'}
              size={20}
              color={market.isFavourite ? '#FFD700' : '#666'}
            />
          </TouchableOpacity>
          <ThemedText type="defaultSemiBold">{market.base}/{market.quote}</ThemedText>
        </View>
        <ThemedText style={styles.subtext}>Vol: 1.2M</ThemedText>
      </View>
      <View style={styles.right}>
        <ThemedText type="defaultSemiBold">{price.toFixed(2)}</ThemedText>
        <ThemedText style={{ color: change >= 0 ? 'green' : 'red' }}>
          {change > 0 ? '+' : ''}{change.toFixed(2)}%
        </ThemedText>
      </View>
    </TouchableOpacity>
  );
};

export default function MarketsScreen() {
  const db = useSQLiteContext();
  const [markets, setMarkets] = useState<Market[]>([]);

  const loadMarkets = useCallback(() => {
    db.getAllAsync<Market>('SELECT * FROM markets ORDER BY isFavourite DESC, marketId ASC').then(setMarkets);
  }, [db]);

  useEffect(() => {
    // Init Stream Engine in background if not already
    const engine = StreamEngine.getInstance();
    engine.setDatabase(db);
    if (!engine.hasEvents) {
      engine.loadStream();
    }

    loadMarkets();
  }, [db, loadMarkets]);

  const toggleFavourite = async (marketId: string, currentStatus: number) => {
    const newStatus = currentStatus === 1 ? 0 : 1;
    await db.runAsync('UPDATE markets SET isFavourite = ? WHERE marketId = ?', newStatus, marketId);
    loadMarkets();
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title">Markets</ThemedText>
        <HelloWave />
      </View>

      <FlatList
        data={markets}
        keyExtractor={item => item.marketId}
        renderItem={({ item }) => <MarketItem market={item} onToggleFav={toggleFavourite} />}
        contentContainerStyle={styles.listContent}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 60,
  },
  header: {
    paddingHorizontal: 20,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  itemContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#333',
  },
  left: {
    gap: 4,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  subtext: {
    fontSize: 12,
    opacity: 0.6,
  }
});
