# 01. プロセス — 起動・見つけ方・止め方

## サーバーは「OSの1プロセス」である

`pnpm start` は `node dist/server.js` を実行するだけ。
OS から見れば、自分で書いたコードも全部まとめて **node という1プロセス**。

```
pnpm start   →   sh -c "node dist/server.js"   →   node プロセス (PID が振られる)
```

起動直後のログに `pid` が出る:

```json
{"level":30,"pid":7008,"port":3000,"msg":"server listening"}
```

この `pid` = OS がプロセスに振った番号。以降の観察はこの番号を追う。

### `pnpm dev` は複数プロセス

```
pnpm dev
 └─ sh -c "tsx watch src/server.ts"
     └─ tsx watch (cli)        … ファイル監視する「親」
         └─ node + tsx loader  … 実際に src/server.ts を実行する「子」
```

`tsx` は TypeScript をそのまま実行するためのローダーで、watch モードは
「ファイルが変わったら子プロセスを再起動する」親プロセスがいる。
**本番ではこの親はいない**（`node dist/server.js` だけ）ので、
プロセス制御の実験は `pnpm start` でやると「本番に近い1プロセス」になる。

## 起動中のプロセスを見つける

### パターンA: PID が分かっているとき

```
ps -o pid,ppid,%cpu,%mem,rss,command -p 7008
```

`ppid` は親プロセスの PID。親子関係を追うときに使う。

### パターンB: 名前から探す

```
pgrep -fl node          # コマンド名に node を含むプロセス全部
pgrep -fl 'server.js'   # もう少し絞る
ps aux | grep server.js # 定番。grep 自分自身も出るのが玉に瑕
```

### パターンC: ポートから探す（一番実用的）

「ポート3000を掴んでいるのは誰？」は `lsof` で一発:

```
lsof -i :3000
# COMMAND  PID  USER   FD  ... NAME
# node    6392  hashimotojunichi  22u  ... TCP *:hbci (LISTEN)
```

起動時に `EADDRINUSE`（アドレス使用中）エラーが出たら、
前のプロセスが残っている合図。`lsof -i :3000` → `kill` が定石。

### パターンD: 親子関係を見る

```
# macOS: プロセスツリー風に見る
ps -ejH | grep -A2 tsx
# または PPID をたどる
ps -o pid,ppid,command -p <子のPID>
```

`pnpm dev` のとき「tsx watch（親）と node（子）が別PIDでいる」
のが見えるはず。

## 止め方 — シグナルの基本

プロセスへの「お願い」はすべて**シグナル**で送る。

| シグナル | 番号 | 送り方 | 挙動 |
| --- | --- | --- | --- |
| SIGINT | 2 | ターミナルで Ctrl+C | 中断。捕まえて後処理できる |
| SIGTERM | 15 | `kill <pid>`（デフォルト） | 終了要求。捕まえて後処理できる |
| SIGKILL | 9 | `kill -9 <pid>` | **強制終了。捕まえられない・後処理もできない** |
| SIGTSTP | 18 | Ctrl+Z | 一時停止（終了ではない！） |

```
kill 7008            # SIGTERM（番号省略のデフォルト）
kill -SIGTERM 7008   # 明示するならこう
kill -INT 7008       # SIGINT = Ctrl+C と同じ
kill -9 7008         # 最終手段。リーク調査用途以外では避ける
kill -l              # シグナル一覧
```

### このアプリの場合

`src/server.ts` は SIGTERM/SIGINT を捕まえて**グレースフルシャットダウン**する:

1. `server.close()` → 新規接続の受付停止
2. `closeIdleConnections()` → keep-alive のアイドル接続を切断
3. 処理中リクエストの完了を待つ
4. `pool.end()` → DB 接続プールを解放
5. `process.exit(0)`

### 実験: 処理中リクエストを残したまま SIGTERM を送る

```
pnpm start &          # バックグラウンド起動
PID=$!

# 8秒かかるリクエストを裏で投げておく
curl 'localhost:3000/lab/slow?ms=8000' &

sleep 1
kill -SIGTERM $PID    # リクエスト処理中に終了要求

# 観察ポイント:
# - slow リクエストは中断されず 200 が返る（完了を待った証拠）
# - その間の新規リクエストは connection refused
# - ログに "shutdown: start" → "slow: done" → "db pool closed" → "done"
kill -9 $PID          # 比較用: これだと上記の処理は一切走らない
```

SIGKILL で殺すと「DB コネクションがサーバー側に残る」などの
中途半端な状態が起きる。だから本番のデプロイでも SIGTERM →
一定時間待ち → SIGKILL、という順番が使われる。

## ターミナル操作との対応（初心者がハマりやすい所）

| 操作 | 実際に起きること |
| --- | --- |
| `Ctrl+C` | フォアグラウンドのプロセス群に SIGINT |
| `Ctrl+Z` | **一時停止**（SIGTSTP）。終了ではないのでポートは掴まれたまま |
| `コマンド &` | バックグラウンド起動。`jobs` で一覧、`fg` で表に戻す |
| `kill %1` | ジョブ番号1番に SIGTERM（`jobs` の番号で指定） |

Ctrl+Z で止めてしまった場合は、ポートを掴んだまま眠っている。
`jobs` で確認 → `kill %1` で終了させるか、`fg` で戻して Ctrl+C。

```
jobs                    # [1]+  Stopped  pnpm start
kill %1                 # ジョブ1を終了
```

### `pnpm dev` を止めるとき

dev サーバーは親（tsx watch）と子（node）の2プロセス。
ターミナルで **Ctrl+C** すればプロセスグループ全体に SIGINT が
届いてまとめて終わる。子の node だけを `kill` すると親が残って
再起動する可能性があるので、止めるときは Ctrl+C が確実。

## 練習問題

1. `pnpm start` で起動 → `lsof -i :3000` で PID を特定 → `kill` で止める
2. `pnpm dev` で起動 → `ps -ejH` で親子2プロセスを見つける
3. わざと2回 `pnpm start` して `EADDRINUSE` を出し、`lsof` で原因を調べる
4. Ctrl+Z で suspend → `jobs` で確認 → `kill %1` で後始末する
