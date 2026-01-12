import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { SQLiteDatabase } from 'expo-sqlite';
import { useOrderBookStore } from '../store/orderBookStore';

type StreamEvent =
    | { type: 'trade'; market: string; tradeId: string; price: number; size: number; side: 'buy' | 'sell'; ts: number; seq: number }
    | { type: 'ob_delta'; market: string; side: 'bid' | 'ask'; price: number; size: number; ts: number; seq: number };

export class StreamEngine {
    private static instance: StreamEngine;
    private db: SQLiteDatabase | null = null;
    private events: string[] = [];
    private currentIndex: number = 0;
    private isProcessing: boolean = false;
    private isPlaying: boolean = false;
    private speed: number = 1;
    private intervalId: any = null;
    private readonly BASIC_BATCH_SIZE = 10; // Events per tick at 1x speed

    private constructor() { }

    static getInstance(): StreamEngine {
        if (!StreamEngine.instance) {
            StreamEngine.instance = new StreamEngine();
        }
        return StreamEngine.instance;
    }

    get hasEvents(): boolean {
        return this.events.length > 0;
    }

    setDatabase(db: SQLiteDatabase) {
        this.db = db;
    }

    async loadStream() {
        try {
            const asset = Asset.fromModule(require('../assets/stream/market_stream.ndjson'));
            await asset.downloadAsync();

            if (!asset.localUri) {
                console.error('Failed to resolve stream asset');
                return;
            }

            const content = await FileSystem.readAsStringAsync(asset.localUri);
            this.events = content.split('\n').filter(line => line.trim() !== '');
            console.log(`StreamEngine loaded ${this.events.length} events.`);
            this.currentIndex = 0;
        } catch (error) {
            console.error('Failed to load stream:', error);
        }
    }

    play() {
        console.log('StreamEngine: Play requested. isPlaying:', this.isPlaying, 'DB:', !!this.db, 'Events:', this.events.length);
        if (this.isPlaying) return;
        this.isPlaying = true;
        require('../store/marketStore').useMarketStore.getState().setPlaybackStatus('playing');
        this.startLoop();
    }

    pause() {
        console.log('StreamEngine: Pause requested.');
        this.isPlaying = false;
        require('../store/marketStore').useMarketStore.getState().setPlaybackStatus('paused');
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }

    restart() {
        this.pause();
        this.currentIndex = 0;
        useOrderBookStore.getState().reset();
        this.play();
    }

    setSpeed(speed: number) {
        this.speed = speed;
    }

    private startLoop() {
        console.log('StreamEngine: Starting loop...');
        // Run loop at ~60fps (16ms)
        this.intervalId = setInterval(async () => {
            if (!this.isPlaying || !this.db || this.isProcessing) {
                // console.log('Skipping tick', { isPlaying: this.isPlaying, hasDB: !!this.db, isProcessing: this.isProcessing });
                return;
            }
            this.isProcessing = true;
            try {
                await this.tick();
            } finally {
                this.isProcessing = false;
            }
        }, 16);
    }

    private async tick() {
        // console.log('Tick:', this.currentIndex);
        if (this.currentIndex >= this.events.length) {
            console.log('Stream finished. Looping...');
            this.currentIndex = 0;
            // Loop without pausing
        }

        const batchSize = Math.floor(this.BASIC_BATCH_SIZE * this.speed);
        const endIndex = Math.min(this.currentIndex + batchSize, this.events.length);
        const batchLines = this.events.slice(this.currentIndex, endIndex);

        this.currentIndex = endIndex;

        // Process batch
        // We update Store immediately for UI responsiveness
        // We batch DB writes transactionally

        // Store updates
        const updates: any[] = [];
        for (const line of batchLines) {
            try {
                const event: StreamEvent = JSON.parse(line);

                // Update Market Ticker (Global)
                if (event.type === 'trade') {
                    // Since we can't call hooks here, we access store directly.
                    // Ideally, we batch these too if high volume, but setTicker is light.
                    // Imports at top needed: import { useMarketStore } from '../store/marketStore';
                    // useMarketStore.getState().updateTicker(event.market, event.price);
                    // Moved import to top of file
                }

                if (event.type === 'ob_delta') {
                    updates.push({ type: 'delta', marketId: event.market, side: event.side, price: event.price, size: event.size });
                } else if (event.type === 'trade') {
                    updates.push({ type: 'trade', marketId: event.market, side: event.side, price: event.price, size: event.size, ts: event.ts });
                    // Also update ticker
                    require('../store/marketStore').useMarketStore.getState().updateTicker(event.market, event.price);
                }
            } catch (e) {
                console.warn('Parse error', e);
            }
        }
        useOrderBookStore.getState().applyBatch(updates);

        // DB updates
        if (this.db) {
            try {
                await this.db.withTransactionAsync(async () => {
                    for (const line of batchLines) {
                        const event: StreamEvent = JSON.parse(line);
                        await this.processDbEvent(event);
                    }
                });
            } catch (e: any) {
                console.error('DB Batch Error', e);
                if (e?.message?.includes('closed resource') || e?.message?.includes('finalizeAsync')) {
                    console.warn('StreamEngine: DB appears closed. Pausing stream.');
                    this.pause();
                    this.db = null; // Clear stale reference
                }
            }
        }
    }

    private async processDbEvent(event: StreamEvent) {
        if (!this.db) return;

        if (event.type === 'ob_delta') {
            if (event.size === 0) {
                await this.db.runAsync(
                    'DELETE FROM order_book WHERE marketId = ? AND side = ? AND price = ?',
                    event.market, event.side, event.price
                );
            } else {
                await this.db.runAsync(
                    'INSERT OR REPLACE INTO order_book (marketId, side, price, size) VALUES (?, ?, ?, ?)',
                    event.market, event.side, event.price, event.size
                );
            }
        } else if (event.type === 'trade') {
            await this.db.runAsync(
                'INSERT OR IGNORE INTO trades (tradeId, marketId, price, size, side, ts) VALUES (?, ?, ?, ?, ?, ?)',
                event.tradeId, event.market, event.price, event.size, event.side, event.ts
            );
        }
    }

    async resetDatabase() {
        if (!this.db) return;
        try {
            await this.db.execAsync(`
                PRAGMA foreign_keys = OFF;
                DROP TABLE IF EXISTS markets;
                DROP TABLE IF EXISTS assets;
                DROP TABLE IF EXISTS balances;
                DROP TABLE IF EXISTS order_book;
                DROP TABLE IF EXISTS trades;
                DROP TABLE IF EXISTS user_orders;
                PRAGMA foreign_keys = ON;
            `);
            console.log('Tables dropped. Please restart app to re-seed.');
            // Ideally we trigger re-seed immediately or reload updates.
            // But strict reload is safer.
        } catch (e) {
            console.error('Reset failed', e);
        }
    }
}
