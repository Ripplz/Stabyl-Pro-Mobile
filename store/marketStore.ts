import { create } from 'zustand';

interface MarketState {
    tickers: Record<string, { lastPrice: number }>;
    playbackStatus: 'playing' | 'paused' | 'finished';
    updateTicker: (marketId: string, price: number) => void;
    setPlaybackStatus: (status: 'playing' | 'paused' | 'finished') => void;
}

export const useMarketStore = create<MarketState>((set) => ({
    tickers: {},
    playbackStatus: 'paused',
    updateTicker: (marketId, price) =>
        set((state) => ({
            tickers: {
                ...state.tickers,
                [marketId]: { lastPrice: price },
            },
        })),
    setPlaybackStatus: (status) => set({ playbackStatus: status }),
}));
