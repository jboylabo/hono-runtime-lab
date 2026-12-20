import { randomUUID } from 'node:crypto';
import { createMiddleware } from 'hono/factory';
import { requestContext } from '../../shared/context.js';
import { defineMiddleware } from 'hono/handler';
// 最外に置くミドルウェア。以降の処理はすべて ALS の store の中で
// 実行されるので、下位層は requestId を引数でもらわなくてよい。
export const requestContextMiddleware = defineMiddleware(async (c, next) => {
    // 外部から来た x-request-id があれば引き継ぐ（分散トレースの入口）
    const requestId = c.req.header('x-request-id') ?? randomUUID();
    c.header('x-request-id', requestId);
    await requestContext.run({ requestId }, next);
});
