import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../shared/logger.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { requestLoggerMiddleware } from './middleware/request-logger.js';
import { labRoute } from './routes/lab.js';
import { usersRoute } from './routes/users.js';
// ミドルウェアは登録順に「外側→内側」で実行される:
//   request
//     → requestContext  (requestId を ALS に載せる。最外)
//       → requestLogger (duration/status/memory を finally で記録)
//         → route handler → usecase → db
//   response は内側から外側へ戻り、requestLogger の finally が走る
const app = new Hono();
app.use(requestContextMiddleware);
app.use(requestLoggerMiddleware);
app.get('/health', (c) => c.json({ status: 'ok' }));
app.route('/users', usersRoute);
app.route('/lab', labRoute);
app.notFound((c) => c.json({ error: 'not found' }, 404));
// ハンドラ内の未処理例外はここに集約される。
// requestLogger の finally は先に走るので、エラー時も
// status=500 のアクセスログが1行残る。
app.onError((err, c) => {
    if (err instanceof HTTPException) {
        logger.warn({ err, status: err.status }, 'http exception');
        return err.getResponse();
    }
    logger.error({ err }, 'unhandled error');
    return c.json({ error: 'internal server error' }, 500);
});
export default app;
