import { pino } from 'pino';
import { getRequestId } from './context.js';
// mixin は「ログメソッドが呼ばれるたびに」実行され、その戻り値が
// ログ行にマージされる。呼び出し時点で ALS の中なら requestId が
// 自動で付くので、各層で logger.child() を作り回す必要がない。
export const logger = pino({
    level: process.env.LOG_LEVEL ?? 'info',
    mixin() {
        const requestId = getRequestId();
        return requestId ? { requestId } : {};
    },
    // 人が読みやすい出力にしたいとき: LOG_PRETTY=1 pnpm dev
    ...(process.env.LOG_PRETTY === '1'
        ? {
            transport: {
                target: 'pino-pretty',
                options: { translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname' },
            },
        }
        : {}),
});
