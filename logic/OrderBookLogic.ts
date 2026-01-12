export interface Trade {
    price: number;
    size: number;
    side: 'buy' | 'sell';
    ts?: number;
}

export type OrderBookUpdate = {
    type: 'delta' | 'trade';
    marketId: string;
    side?: 'bid' | 'ask' | 'buy' | 'sell';
    price: number;
    size: number;
    ts?: number
};

export function applyUpdates(
    activeMarketId: string | null,
    currentBids: [number, number][],
    currentAsks: [number, number][],
    currentTrades: Trade[],
    lastTrade: Trade | null,
    updates: OrderBookUpdate[]
) {
    if (!activeMarketId) return null;

    const bids = [...currentBids];
    const asks = [...currentAsks];
    const newTrades: Trade[] = [];
    let updatedLastTrade = lastTrade;
    let hasChanges = false;

    for (const u of updates) {
        if (u.marketId !== activeMarketId) continue;

        hasChanges = true;
        if (u.type === 'trade') {
            if (u.side === 'buy' || u.side === 'sell') {
                const trade = { price: u.price, size: u.size, side: u.side, ts: u.ts };
                updatedLastTrade = trade;
                newTrades.unshift(trade);
            }
        } else if (u.type === 'delta') {
            const list = u.side === 'bid' ? bids : asks;
            const index = list.findIndex((item) => item[0] === u.price);
            if (u.size === 0) {
                if (index !== -1) list.splice(index, 1);
            } else {
                if (index !== -1) list[index] = [u.price, u.size];
                else list.push([u.price, u.size]);
            }
        }
    }

    if (!hasChanges) return null;

    bids.sort((a, b) => b[0] - a[0]);
    asks.sort((a, b) => a[0] - b[0]);

    // Keep only latest 50 trades
    const allTrades = [...newTrades, ...currentTrades].slice(0, 50);

    return { bids, asks, lastTrade: updatedLastTrade, trades: allTrades };
}
