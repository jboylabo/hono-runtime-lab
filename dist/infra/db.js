import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { logger } from '../shared/logger.js';
import * as schema from './schema.js';
// 接続プールはプロセスで1つ。サーバー終了時に pool.end() する。
// Pool は生成時点では接続しない（初回クエリ時に張る）ので、
// DB がまだ起動していなくてもアプリ自体は起動できる。
export const pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/appdb',
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
});
// drizzle は Pool の薄いラッパー。クエリだけ組み立てて
// 実行は pool 経由なので、プール管理・終了処理の考え方は pg と同じ。
export const db = drizzle(pool, { schema });
pool.on('error', (err) => {
    // アイドル中のコネクションで起きたエラー（接続断など）はここに来る
    logger.error({ err }, 'pg pool error');
});
