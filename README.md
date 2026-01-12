# Stabyl Pro Mobile

A high-performance crypto exchange simulation built with React Native, Expo, and SQLite.

## Run Instructions

### Option A: Fastest (Expo Go)
This application uses `expo-sqlite`, which is fully compatible with the Expo Go client. This is the quickest way to test the application without compiling native code.

1.  Start the development server:
    ```bash
    npx expo start
    ```
2.  Scan the QR code with the **Expo Go** app on your Android or iOS device.

### Option B: Native Performance (Development Build)
For a closer-to-production experience with accurate performance profiling, run a prebuild and launch on a simulator/emulator.

```bash
# Prebuild
npx expo prebuild

# iOS
npx expo run:ios

# Android
npx expo run:android
```

---

## Architecture: Hybrid State Management

The application employs a **Hybrid Architecture** to balance data integrity with high-frequency UI updates (60fps).

### 1. SQLite as Source of Truth
All critical data is persisted in SQLite (`expo-sqlite`). This ensures that the application state is robust and survives restarts.
- **Tables**: `markets`, `trades`, `order_book`, `balances`, `user_orders`.
- **Transactions**: Critical operations (Order Placement, Stream Ingestion) use `db.withTransactionAsync` to guarantee ACID compliance.

### 2. Zustand as Write-Through Cache
Reading from disk for every ticker update (ms-level frequency) would cause frame drops. To solve this, I use **Zustand** stores as an high-performance intermediary layer:
- The **Stream Engine** processes events and immediately updates the Zustand `orderBookStore` (memory).
- Simultaneously, it batches these events and writes them to **SQLite** (disk) in the background.
- This decoupling allows the UI to render completely independently of disk I/O latency.

---

## Performance Optimizations

### Virtualization with FlashList
I utilize **@shopify/flash-list** (and optimized `FlatList` configurations) for rendering the Order Book and Recent Trades. This provides:
- **Recycling**: Views are reused rather than destroyed, significantly reducing GC overhead.
- **Responsiveness**: Smooth scrolling even when hundreds of trade events are processed per second.

### Event Batching
The `StreamEngine` acts as a buffer. Instead of executing a SQL `INSERT` for every single text line in the stream, it:
1.  Accumulates events into a batch (e.g., 50ms window or N events).
2.  Commits the entire batch in a single SQLite transaction.
3.  Calculates `ob_delta` states in memory to avoid redundant DB reads.

---

## Design Trade-offs

### Eventual Consistency
I deliberately chose **Eventual Consistency** for the replay simulation.
- **Decision**: The UI (Zustand) updates *instantly* to provide immediate visual feedback to the user. The Database (SQLite) updates *asynchronously* in batches.
- **Trade-off**: In a crash scenario occurring precisely between a memory update and a disk commit, the last few milliseconds of stream data might be lost from persistence.
- **Gain**: This compromise allows the application to maintain a buttery-smooth **60fps** interface even while processing a high-throughput financial data stream on a mobile device.

---

## Features
- **Markets**: Real-time ticker updates, favorites favorite persistence.
- **Market Detail**: Live Order Book, Real-time Trades list, Playback controls (Play/Pause/Restart).
- **Trading**: Limit Orders, Balance Validation, Open Order Management (Cancel/Refund).
- **Wallet**: Real-time portfolio value, "Hide small balances" preference.
