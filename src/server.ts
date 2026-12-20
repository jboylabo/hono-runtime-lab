import { serve } from '@hono/node-server'
import app from './http/app.js'
import { pool } from './infra/db.js'
import { logger } from './shared/logger.js'

const port = Number(process.env.PORT ?? 3000)

const server = serve({ fetch: app.fetch, port }, (info) => {
  logger.info({ port: info.port, pid: process.pid }, 'server listening')
})

// MEMWATCH=1 で1秒ごとにメモリ統計を垂れ流す（観察用）
if (process.env.MEMWATCH === '1') {
  const toMb = (b: number) => Math.round(b / 1024 / 1024)
  setInterval(() => {
    const m = process.memoryUsage()
    logger.info(
      { rssMb: toMb(m.rss), heapUsedMb: toMb(m.heapUsed) },
      'memwatch',
    )
  }, 1000).unref()
}

// --- graceful shutdown ---
// やること:
//   1. server.close()          … 新規接続の受付を停止
//   2. closeIdleConnections()  … keep-alive のアイドル接続を切る
//      （これをしないと keep-alive な接続が残って close() が返らない）
//   3. 処理中リクエストの完了を待つ（close のコールバック）
//   4. DBプールを解放して exit
//   ※ タイムアウトで強制終了する保険も入れる
let shuttingDown = false

function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal, pid: process.pid }, 'shutdown: start')

  const force = setTimeout(() => {
    logger.warn('shutdown: timed out, forcing exit')
    process.exit(1)
  }, 10_000)
  force.unref()

  server.close((err) => {
    if (err) logger.error({ err }, 'shutdown: server close error')
    pool
      .end()
      .then(() => logger.info('shutdown: db pool closed'))
      .catch((e) => logger.error({ err: e }, 'shutdown: db pool close error'))
      .finally(() => {
        logger.info('shutdown: done')
        process.exit(err ? 1 : 0)
      })
  })
  // serve() の返り値は http/https/http2 の union 型なので、
  // Node の http.Server として扱う
  ;(server as import('node:http').Server).closeIdleConnections()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
