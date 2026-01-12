import { applyUpdates, OrderBookUpdate, Trade } from '@/logic/OrderBookLogic';

describe('OrderBookLogic', () => {
    const marketId = 'USDC-NGN';
    const otherMarketId = 'USDT-NGN';

    it('returns null if no active market', () => {
        const result = applyUpdates(null, [], [], [], null, []);
        expect(result).toBeNull();
    });

    it('ignores updates for other markets', () => {
        const updates: OrderBookUpdate[] = [
            { type: 'delta', marketId: otherMarketId, side: 'bid', price: 100, size: 1 }
        ];
        const result = applyUpdates(marketId, [], [], [], null, updates);
        expect(result).toBeNull();
    });

    it('adds and updates bids/asks correctly', () => {
        const updates: OrderBookUpdate[] = [
            { type: 'delta', marketId: marketId, side: 'bid', price: 100, size: 10 },
            { type: 'delta', marketId: marketId, side: 'ask', price: 110, size: 5 },
            { type: 'delta', marketId: marketId, side: 'bid', price: 90, size: 20 },
        ];

        // Initial state empty
        const result = applyUpdates(marketId, [], [], [], null, updates);

        expect(result).not.toBeNull();
        expect(result?.bids).toHaveLength(2);
        expect(result?.asks).toHaveLength(1);

        // Check sorting: Bids DESC
        expect(result?.bids[0]).toEqual([100, 10]);
        expect(result?.bids[1]).toEqual([90, 20]);
    });

    it('removes levels when size is 0', () => {
        const initialBids: [number, number][] = [[100, 10]];
        const updates: OrderBookUpdate[] = [
            { type: 'delta', marketId: marketId, side: 'bid', price: 100, size: 0 }
        ];

        const result = applyUpdates(marketId, initialBids, [], [], null, updates);
        expect(result?.bids).toHaveLength(0);
    });

    it('processes trades correctly', () => {
        const updates: OrderBookUpdate[] = [
            { type: 'trade', marketId: marketId, side: 'buy', price: 105, size: 2, ts: 1000 }
        ];

        const result = applyUpdates(marketId, [], [], [], null, updates);

        expect(result?.trades).toHaveLength(1);
        expect(result?.trades[0]).toEqual({ price: 105, size: 2, side: 'buy', ts: 1000 });
        expect(result?.lastTrade).toEqual({ price: 105, size: 2, side: 'buy', ts: 1000 });
    });

    it('prepends trades and limits to 50', () => {
        // Create 50 initial trades
        const existingTrades: Trade[] = Array.from({ length: 50 }, (_, i) => ({
            price: 100 + i, size: 1, side: 'buy', ts: i
        }));

        const updates: OrderBookUpdate[] = [
            { type: 'trade', marketId: marketId, side: 'sell', price: 200, size: 5, ts: 9999 }
        ];

        const result = applyUpdates(marketId, [], [], existingTrades, null, updates);

        expect(result?.trades).toHaveLength(50);
        expect(result?.trades[0].price).toBe(200); // Newest first
        expect(result?.trades[49].price).toBe(148); // Oldest (149) removed. item at index 48 (price 148) becomes index 49. 
        // existingTrades: [ {price:100}, {price:101}, ... {price:149} ]
        // After prepend: [ {price:200}, {price:100}, ... ]
        // Wait, slice(0, 50).
        // 0: 200
        // 1: 100
        // ...
        // 49: 148
        // 149 is at index 50, so it's dropped.

        // Actually, let's verify exact contents
        expect(result?.trades[0].ts).toBe(9999);
        expect(result?.trades[1].ts).toBe(0); // The first of existing
    });
});
