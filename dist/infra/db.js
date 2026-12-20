import { Pool } from 'pg';
import { logger } from '../shared/logger.js';
// 接続プールはプロセスで1つ。サーバー終了時に pool.end() する。
// Pool は生成時点では接続しない（初回クエリ時に張る）ので、
// DB がまだ起動していなくてもアプリ自体は起動できる。
export const pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/appdb',
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
});
pool.on('error', (err) => {
    // アイドル中のコネクションで起きたエラー（接続断など）はここに来る
    logger.error({ err }, 'pg pool error');
});
