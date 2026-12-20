# hono-runtime-lab

Node.js + Hono でバックエンドの基礎（HTTP・DB・ログ・メモリ・プロセス制御）を
観察しながら学ぶための最小リポジトリ。

## 構成

```
src/
  server.ts                    # エントリポイント: @hono/node-server + graceful shutdown
  http/
    app.ts                     # Hono アプリ（ミドルウェア順はファイル頭のコメント参照）
    middleware/
      request-context.ts       # requestId を AsyncLocalStorage に載せる
      request-logger.ts        # method/path/status/durationMs/memory を1行で記録
    routes/
      users.ts                 # 正常系 CRUD サンプル
      lab.ts                   # 観察用: slow / memstats / memory
  usecase/users.ts             # Hono非依存の業務ロジック + Zod スキーマ
  infra/
    db.ts                      # pg Pool + drizzle() ラッパー（終了時に pool.end()）
    schema.ts                  # Drizzle スキーマ（DB定義の正）
    user-repository.ts         # クエリ
  shared/
    context.ts                 # AsyncLocalStorage
    logger.ts                  # Pino（mixin で requestId を自動付与）
drizzle.config.ts              # drizzle-kit 設定
scripts/seed.sh                # シード投入（シェル学習用）
docker-compose.yml             # Postgres 17
```

リクエストの流れ: `request → requestContext(ALS) → requestLogger → handler →
usecase → db`。戻り時に `requestLogger` の `finally` が status/duration/memory を出力する。

## 起動

```
pnpm install
pnpm db:up        # Postgres 17 (docker compose)
pnpm db:push      # src/infra/schema.ts を DB に反映（drizzle-kit push）
pnpm db:seed      # users に10件投入（./scripts/seed.sh -n 100 なども可）
pnpm dev          # tsx watch（人が触る用）
# または本番に近い形で:
pnpm build && pnpm start
```

## エンドポイント

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/health` | liveness |
| GET | `/users` | 一覧 |
| POST | `/users` | 作成（Zod バリデーション。`{"name","email"}`） |
| GET | `/lab/slow?ms=8000` | わざと遅い処理（shutdown 観察用） |
| GET | `/lab/memstats` | `process.memoryUsage()` を返す |
| POST | `/lab/memory?mb=128&kind=heap|buffer&holdMs=5000` | 一時的にメモリ消費 |

## 観察コマンド集

詳しい解説は [docs/](./docs/README.md) へ（プロセス・メモリ・ログの入門ガイド）。

### ログ

```
pnpm dev                              # JSON 構造化ログ
LOG_PRETTY=1 pnpm dev                 # 人が読みやすい表示
pnpm start | npx pino-pretty          # 起動後でも整形できる（JSONをパイプ）
pnpm start | jq 'select(.status >= 400)'                    # エラーだけ抽出
pnpm start | jq -s 'group_by(.requestId)'                   # requestId ごとに束ねる
pnpm start | jq '.memory'                                   # メモリ欄だけ見る
```

`logger` は `mixin` で ALS から `requestId` を拾うので、ユースケース層の
`logger.info(...)` にも自動で requestId が付く。`x-request-id` ヘッダを
送るとそれを引き継ぐ: `curl -H 'x-request-id: test-123' localhost:3000/health`

### メモリ

```
MEMWATCH=1 pnpm start                 # 1秒ごとに rss/heapUsed をログ出力
node --trace-gc dist/server.js        # GC の発生を観察

PID=$(pgrep -f 'node dist/server.js')
ps -o pid,rss,vsz,%mem,command -p $PID          # RSS を直接見る
while sleep 1; do ps -o rss= -p $PID; done      # RSS の推移を見る

# ヒープとヒープ外の違いを観察
curl -X POST 'localhost:3000/lab/memory?mb=128&kind=heap'    # heapUsed/arrayBuffers が増える
curl -X POST 'localhost:3000/lab/memory?mb=128&kind=buffer'  # RSS と external だけ増える（ヒープ外）

# メモリ制限下での挙動（ヒープ OOM の再現）
NODE_OPTIONS='--max-old-space-size=64' pnpm start
curl -X POST 'localhost:3000/lab/memory?mb=200&kind=heap'    # FATAL ERROR: Reached heap limit

NODE_OPTIONS='--heapsnapshot-near-heap-limit=3 --max-old-space-size=64' pnpm start
# OOM 直前に Heap.*.heapsnapshot が書き出される → Chrome DevTools で開ける
```

### プロセス制御（graceful shutdown）

```
pnpm start &
PID=$!

# 8秒かかるリクエストを投げたまま SIGTERM を送る
curl 'localhost:3000/lab/slow?ms=8000' &
kill -SIGTERM $PID
# → slow は完了して 200 が返り、新規接続は connection refused、
#   "shutdown: db pool closed" の後に exit

kill -SIGINT $PID    # Ctrl+C 相当
kill -9 $PID         # SIGKILL: shutdown 処理は走らない（比較用）
```

### DB

```
pnpm db:push                          # schema.ts の内容をDBに反映
pnpm db:generate                      # drizzle/ に SQL マイグレーションを生成（生成SQLを読むのも学習になる）
pnpm db:psql                          # psql で入る
docker compose exec db psql -U app -d appdb -c 'select count(*) from users;'
./scripts/seed.sh --reset             # 消してから入れ直す
docker compose down -v                # ボリュームごと削除 → db:push からやり直し
```

### その他

```
npx hono routes src/http/app.ts       # ルート一覧（Hono CLI）
lsof -i :3000                         # ポートを掴んでいるプロセスを調べる
```
