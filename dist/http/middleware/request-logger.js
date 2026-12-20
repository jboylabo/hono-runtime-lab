import { createMiddleware } from 'hono/factory';
import { logger } from '../../shared/logger.js';
import { defineMiddleware } from 'hono/handler';
const toMb = (bytes) => Math.round((bytes / 1024 / 1024) * 10) / 10;
// 1リクエスト = 1行のアクセスログ。
// status/duration に加えてメモリ差分も出す。ただし差分は
// プロセス全体の値なので、同時リクエストがあると混ざる点に注意
// （それ自体が学習ポイント）。
export const requestLoggerMiddleware = defineMiddleware(async (c, next) => {
    const start = performance.now();
    const memBefore = process.memoryUsage();
    try {
        await next();
    }
    finally {
        const memAfter = process.memoryUsage();
        logger.info({
            method: c.req.method,
            path: c.req.path,
            status: c.res.status,
            durationMs: Math.round(performance.now() - start),
            memory: {
                rssMb: toMb(memAfter.rss),
                heapUsedMb: toMb(memAfter.heapUsed),
                deltaRssMb: toMb(memAfter.rss - memBefore.rss),
                deltaHeapUsedMb: toMb(memAfter.heapUsed - memBefore.heapUsed),
            },
        }, 'request completed');
    }
});
