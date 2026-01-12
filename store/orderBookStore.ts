import { applyUpdates, OrderBookUpdate, Trade } from '@/logic/OrderBookLogic';
import { create } from 'zustand';

interface OrderBookState {
    activeMarketId: string | null;
    bids: [number, number][]; // [price, size] sorted DESC
    asks: [number, number][]; // [price, size] sorted ASC
    lastTrade: Trade | null;
    trades: Trade[];
    setActiveMarket: (marketId: string | null) => void;
    applyBatch: (updates: OrderBookUpdate[]) => void;
    setSnapshot: (bids: [number, number][], asks: [number, number][]) => void;
    setLastTrade: (price: number, size: number, side: 'buy' | 'sell') => void;
    setTrades: (trades: Trade[]) => void;
    reset: () => void;
}

export const useOrderBookStore = create<OrderBookState>((set, get) => ({
    activeMarketId: null,
    bids: [],
    asks: [],
    lastTrade: null,
    trades: [],
    setActiveMarket: (marketId) => set({ activeMarketId: marketId, bids: [], asks: [], lastTrade: null, trades: [] }),
    applyBatch: (updates) =>
        set((state) => {
            const result = applyUpdates(
                state.activeMarketId,
                state.bids,
                state.asks,
                state.trades,
                state.lastTrade,
                updates
            );
            return result || {};
        }),
    setSnapshot: (bids, asks) => set({ bids, asks }),
    setLastTrade: (price, size, side) => set({ lastTrade: { price, size, side } }),
    setTrades: (trades) => set({ trades }),
    reset: () => set({ bids: [], asks: [], lastTrade: null, trades: [] }),
}));
