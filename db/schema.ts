import { SQLiteDatabase } from 'expo-sqlite';

export async function createTables(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS markets (
      marketId TEXT PRIMARY KEY NOT NULL,
      base TEXT NOT NULL,
      quote TEXT NOT NULL,
      tickSize REAL NOT NULL,
      minOrderSize REAL NOT NULL,
      initialLastPrice REAL NOT NULL,
      initialChange24h REAL NOT NULL,
      isFavourite INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS assets (
      asset TEXT PRIMARY KEY NOT NULL,
      decimals INTEGER NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS balances (
      asset TEXT PRIMARY KEY NOT NULL,
      available REAL NOT NULL DEFAULT 0,
      locked REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (asset) REFERENCES assets(asset)
    );

    CREATE TABLE IF NOT EXISTS order_book (
      marketId TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('bid', 'ask')),
      price REAL NOT NULL,
      size REAL NOT NULL,
      PRIMARY KEY (marketId, side, price)
    );

    CREATE TABLE IF NOT EXISTS trades (
      tradeId TEXT PRIMARY KEY NOT NULL,
      marketId TEXT NOT NULL,
      price REAL NOT NULL,
      size REAL NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
      ts INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_orders (
      id TEXT PRIMARY KEY NOT NULL,
      marketId TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('bid', 'ask')),
      price REAL NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'cancelled', 'filled'))
    );
  `);
}
