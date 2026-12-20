import { Hono } from 'hono';
import { logger } from '../../shared/logger.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toMb = (bytes) => Math.round((bytes / 1024 / 1024) * 10) / 10;
const clamp = (n, min, max) => Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min;
const memoryStats = () => {
    const m = process.memoryUsage();
    return {
        rssMb: toMb(m.rss),
        heapTotalMb: toMb(m.heapTotal),
        heapUsedMb: toMb(m.heapUsed),
        externalMb: toMb(m.external),
        arrayBuffersMb: toMb(m.arrayBuffers),
    };
};
// 観察・実験用エンドポイント。本番ではこういうのは置かない。
export const labRoute = new Hono()
    // わざと遅い処理: シャットダウン時に「処理中リクエストが完了を
    // 待つか」を確認するのに使う。 GET /lab/slow?ms=8000
    .get('/slow', async (c) => {
    const ms = clamp(Number(c.req.query('ms') ?? 1000), 0, 30_000);
    logger.info({ sleepMs: ms }, 'slow: start');
    await sleep(ms);
    logger.info('slow: done');
    return c.json({ sleptMs: ms });
})
    // メモリ統計をそのまま返す。 GET /lab/memstats
    .get('/memstats', (c) => c.json(memoryStats()))
    // 一時的にメモリを食う。 POST /lab/memory?mb=128&holdMs=5000&kind=heap
    //   kind=buffer … Buffer.alloc。ヒープ外(external/arrayBuffers)なので
    //               RSS は増えるが heapUsed は増えない。
    //   kind=heap   … 巨大文字列。ヒープ上に残るので
    //               --max-old-space-size で OOM を再現できる。
    .post('/memory', async (c) => {
    const mb = clamp(Number(c.req.query('mb') ?? 64), 1, 512);
    const holdMs = clamp(Number(c.req.query('holdMs') ?? 0), 0, 30_000);
    const kind = c.req.query('kind') === 'heap' ? 'heap' : 'buffer';
    const before = memoryStats();
    // 参照を配列で保持しないと即 GC される
    const held = [];
    for (let i = 0; i < mb; i++) {
        held.push(
        // heap 側は数値配列を使う。文字列は padStart/repeat だと
        // ConsString（遅延連結木）になり、一意な大きい文字列でも
        // externalize されて heapUsed に乗らないため
        kind === 'heap'
            ? new Array(128 * 1024).fill(i) // 128K要素 × 8B ≒ 1MB
            : Buffer.alloc(1024 * 1024, i % 256));
    }
    const after = memoryStats();
    logger.info({ mb, kind, holdMs, after }, 'memory: allocated');
    if (holdMs > 0)
        await sleep(holdMs);
    return c.json({ kind, allocatedMb: mb, before, after });
});
