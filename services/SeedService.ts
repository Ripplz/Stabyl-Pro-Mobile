import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { SQLiteDatabase } from 'expo-sqlite';
import assets from '../assets/seed/assets.json';
import balances from '../assets/seed/balances.json';
import markets from '../assets/seed/markets.json';
// Import orderbooks. Extend this list if more files are added or use dynamic require if possible (RN static bundle limitations usually apply)
import obUsdcNgn from '../assets/seed/orderbooks/USDC-NGN.json';
import obUsdtNgn from '../assets/seed/orderbooks/USDT-NGN.json';
import tradesUsdcNgn from '../assets/seed/trades/USDC-NGN.json';
import tradesUsdtNgn from '../assets/seed/trades/USDT-NGN.json';

const orderBooks = [obUsdcNgn, obUsdtNgn];
const initialTrades = [...tradesUsdcNgn, ...tradesUsdtNgn];

export async function seedDatabase(db: SQLiteDatabase) {
    try {
        const result = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM markets');
        if (result && result.count > 0) {
            console.log('Database already seeded.');
            return;
        }

        console.log('Seeding database...');

        await db.withTransactionAsync(async () => {
            // Seed Assets
            for (const asset of assets) {
                await db.runAsync(
                    'INSERT OR REPLACE INTO assets (asset, decimals, description) VALUES (?, ?, ?)',
                    asset.assetId,
                    asset.decimals,
                    asset.description
                );
            }

            // Seed Markets
            for (const market of markets) {
                await db.runAsync(
                    'INSERT OR REPLACE INTO markets (marketId, base, quote, tickSize, minOrderSize, initialLastPrice, initialChange24h, isFavourite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    market.marketId,
                    market.base,
                    market.quote,
                    market.tickSize,
                    market.minOrderSize,
                    market.initialLastPrice,
                    market.initialChange24h,
                    (market as any).isFavourite ? 1 : 0
                );
            }

            // Seed Balances
            for (const balance of balances) {
                await db.runAsync(
                    'INSERT OR REPLACE INTO balances (asset, available, locked) VALUES (?, ?, ?)',
                    balance.asset,
                    balance.available,
                    balance.locked
                );
            }

            // Seed Order Books
            for (const ob of orderBooks) {
                const { market, bids, asks } = ob;

                // Insert Bids
                for (const [price, size] of bids) {
                    await db.runAsync(
                        'INSERT OR REPLACE INTO order_book (marketId, side, price, size) VALUES (?, ?, ?, ?)',
                        market,
                        'bid',
                        price,
                        size
                    );
                }

                // Insert Asks
                for (const [price, size] of asks) {
                    await db.runAsync(
                        'INSERT OR REPLACE INTO order_book (marketId, side, price, size) VALUES (?, ?, ?, ?)',
                        market,
                        'ask',
                        price,
                        size
                    );
                }
            }

            // Seed Initial Trades
            for (const trade of initialTrades) {
                await db.runAsync(
                    'INSERT OR IGNORE INTO trades (tradeId, marketId, price, size, side, ts) VALUES (?, ?, ?, ?, ?, ?)',
                    trade.tradeId,
                    trade.market,
                    trade.price,
                    trade.size,
                    trade.side,
                    trade.ts
                );
            }
        });

        console.log('Seeding complete.');
    } catch (error) {
        console.error('Error seeding database:', error);
    }
}

export async function replayMarketStream(db: SQLiteDatabase) {
    try {
        console.log('Starting market stream replay...');

        // Resolve asset
        const asset = Asset.fromModule(require('../assets/stream/market_stream.ndjson'));
        await asset.downloadAsync();

        if (!asset.localUri) {
            console.error('Failed to resolve market stream asset URI');
            return;
        }

        // Read content
        const content = await FileSystem.readAsStringAsync(asset.localUri);
        const lines = content.split('\n').filter((line: string) => line.trim() !== '');

        console.log(`Replaying ${lines.length} events...`);

        const BATCH_SIZE = 50;

        // Process in batches
        for (let i = 0; i < lines.length; i += BATCH_SIZE) {
            const batch = lines.slice(i, i + BATCH_SIZE);

            await db.withTransactionAsync(async () => {
                for (const line of batch) {
                    try {
                        const event = JSON.parse(line);

                        if (event.tradeId) {
                            await db.runAsync(
                                'INSERT OR IGNORE INTO trades (tradeId, marketId, price, size, side, ts) VALUES (?, ?, ?, ?, ?, ?)',
                                event.tradeId,
                                event.marketId,
                                event.price,
                                event.size,
                                event.side,
                                event.ts
                            );
                        }
                    } catch (e) {
                        console.warn('Error processing stream line:', e);
                    }
                }
            });

            // Yield to UI
            await new Promise(resolve => setTimeout(resolve, 0));
        }

        console.log('Market stream replay complete.');
    } catch (error) {
        console.error('Error replaying market stream:', error);
    }
}
