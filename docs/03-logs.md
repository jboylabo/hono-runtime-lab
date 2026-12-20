# 03. ログ — 構造化ログと requestId でリクエストを追う

## なぜ JSON で出すのか

`console.log` の文字列は人間には読みやすいが、検索・集計・集約ができない。
Pino の JSON ログは**各行がパース可能なオブジェクト**なので、
`jq` やログ基盤（Datadog 等）でフィルタ・集計できる。これが構造化ログ。

```json
{"level":30,"time":1797743670051,"pid":7008,"requestId":"75ebe63a-...",
 "method":"GET","path":"/lab/slow","status":200,"durationMs":2002,
 "memory":{"rssMb":45.2,"heapUsedMb":15.6},"msg":"request completed"}
```

## requestId — 1リクエストを横断追跡する糸

```
リクエスト到着
  → requestContext ミドルウェアが requestId を発行し AsyncLocalStorage に格納
    → 以降のすべての層（handler → usecase → repository）で
      logger.info() すると自動的に同じ requestId が付く
  → レスポンスヘッダ x-request-id にも載せて返す
```

実際のログで「"user created"（usecase層）」と「"request completed"
（middleware層）」が**同じ requestId** を持つことを確認:

```
curl -s -X POST localhost:3000/users \
  -H 'content-type: application/json' \
  -d '{"name":"test","email":"t@example.com"}' -D- | grep -i x-request-id

pnpm start | jq 'select(.requestId == "さっきのID")'
```

`x-request-id` を外部から送るとそれを引き継ぐ（マイクロサービス間の
トレース相関の入口）:

```
curl -H 'x-request-id: my-trace-001' localhost:3000/health
```

### AsyncLocalStorage の仕組み（コード側）

- `shared/context.ts`: `new AsyncLocalStorage()` で1つだけ作る
- `middleware/request-context.ts`: `requestContext.run({requestId}, next)` で囲む
- `shared/logger.ts`: pino の `mixin` で、ログ出力のたびに `getRequestId()` を読む

`run()` の中で起きたすべての非同期処理は同じ store を見られる。
引数で requestId をバケツリレーしなくていいのが利点。

## ログの実用コマンド

```
pnpm start                              # 生JSON
LOG_PRETTY=1 pnpm start                 # 開発中は人間向け表示
pnpm start | npx pino-pretty            # 起動後からでも整形可

# jq で絞り込む（ログがファイル/パイプに溜まっている前提）
jq 'select(.status >= 400)'            # エラーだけ
jq 'select(.durationMs > 100)'         # 遅いリクエストだけ
jq 'select(.path == "/users")'         # 特定パスだけ
jq -s 'group_by(.requestId)'           # requestId で束ねる（1リクエストの全ログ）
jq '.memory'                           # メモリ欄だけ連続で見る
jq 'select(.msg == "user created")'    # usecase層のイベントだけ
```

## ログレベル

```
LOG_LEVEL=debug pnpm start    # 詳細モード（level:20 から出る）
LOG_LEVEL=warn pnpm start     # warn以上だけ
```

pino の level: trace(10) < debug(20) < info(30) < warn(40) < error(50)。

## このアプリが出すログの一覧

| msg | 出る場所 | 意味 |
| --- | --- | --- |
| `server listening` | server.ts 起動時 | port/pid 付き |
| `request completed` | request-logger | method/path/status/durationMs/memory |
| `user created` | usecase/users.ts | ALS の requestId が自動付与 |
| `slow: start/done` | lab.ts | シャットダウン実験用 |
| `memory: allocated` | lab.ts | 確保量と統計 |
| `unhandled error` | app.ts onError | 500 のとき。err スタック付き |
| `shutdown: start/done` | server.ts | シグナル名付き |
| `memwatch` | server.ts | MEMWATCH=1 のとき1秒ごと |

## 練習問題

1. `x-request-id` を自分で付けて送り、同じIDのログ行を `jq` で全部拾う
2. わざとバリデーションエラー（400）と正常系（201）を混ぜて投げ、`status` で分類する
3. `/lab/memory` を呼んで `deltaRssMb` が大きいリクエストログを見つける
4. `LOG_LEVEL=warn` で起動すると `request completed`（info）が消えることを確認する
