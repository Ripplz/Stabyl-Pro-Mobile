import { SQLiteDatabase } from 'expo-sqlite';
import assets from '../seed/assets.json';
import markets from '../seed/markets.json';

export async function seedDatabase(db: SQLiteDatabase) {
    try {
        const result = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM markets');
        if (result && result.count > 0) {
            console.log('Database already seeded.');
            return;
        }

        console.log('Seeding database...');

        // Using a transaction for atomicity (implicit in runAsync if we chain or use withTransactionAsync if supported in recent versions, 
        // but pure SQL transaction is safer).
        // Note: execute transaction via `execAsync` or loop with `runAsync`. 
        // `withTransactionAsync` is the modern expo-sqlite way.

        await db.withTransactionAsync(async () => {
            // Seed Assets
            for (const asset of assets) {
                await db.runAsync(
                    'INSERT INTO assets (asset, decimals, description) VALUES (?, ?, ?)',
                    asset.asset,
                    asset.decimals,
                    asset.description
                );
            }

            // Seed Markets
            for (const market of markets) {
                await db.runAsync(
                    'INSERT INTO markets (marketId, base, quote, tickSize, minOrderSize, initialLastPrice, initialChange24h, isFavourite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    market.marketId,
                    market.base,
                    market.quote,
                    market.tickSize,
                    market.minOrderSize,
                    market.initialLastPrice,
                    market.initialChange24h,
                    market.isFavourite ? 1 : 0
                );
            }

            // Initial Balances for testing
            await db.runAsync('INSERT INTO balances (asset, available, locked) VALUES (?, ?, ?)', 'USDC', 10000, 0);
            await db.runAsync('INSERT INTO balances (asset, available, locked) VALUES (?, ?, ?)', 'BTC', 0.5, 0);
        });

        console.log('Seeding complete.');
    } catch (error) {
        console.error('Error seeding database:', error);
    }
}
