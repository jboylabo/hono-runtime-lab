# 02. メモリ — 見方と実験

## Node.js のメモリ地図

`process.memoryUsage()` が返す値（`/lab/memstats` で実際に見られる）:

| フィールド | 意味 | 増えるもの |
| --- | --- | --- |
| `rss` | Resident Set Size。OS から見た実メモリ総量 | 全部の合計 |
| `heapTotal` | V8 が確保した JS ヒープの総量 | V8 の管理するオブジェクト |
| `heapUsed` | そのうち実際に使用中 | 文字列・配列・オブジェクト |
| `external` | JS から参照される C++ 側のメモリ | `Buffer` の中身など |
| `arrayBuffers` | `external` のうち ArrayBuffer 系 | `Buffer.alloc` など |

重要なのは **「V8ヒープの中」と「ヒープ外」に分かれる** こと。

```
RSS = V8ヒープ + Buffer等(external) + コード/スタック/ネイティブ領域
```

`--max-old-space-size` で制限できるのは **V8ヒープだけ**。
Buffer を大量に食ってもヒープ制限には引っかからず、RSS だけが膨らむ。

## 観察方法（3つの視点）

### 1. アプリ内部から: `/lab/memstats` とリクエストログ

```
curl localhost:3000/lab/memstats
# {"rssMb":45.1,"heapTotalMb":26.2,"heapUsedMb":15.1,"externalMb":4.5,"arrayBuffersMb":0.3}
```

リクエストログにも `memory` 欄がある（request-logger ミドルウェア）:

```json
{"method":"POST","path":"/lab/memory","status":200,"durationMs":0,
 "memory":{"rssMb":170.6,"heapUsedMb":140.1,"deltaRssMb":134.7,"deltaHeapUsedMb":127.9}}
```

`delta*` は「このリクエストの前後での差分」。
ただし **プロセス全体の値**なので、同時リクエストがあると他の分も混ざる。

```
MEMWATCH=1 pnpm start   # 1秒ごとに rss/heapUsed をログに垂れ流す
```

### 2. OS から: `ps`

```
PID=$(lsof -ti :3000)                 # ポートから直接PIDを取る技
ps -o pid,rss,vsz,%mem,command -p $PID
while sleep 1; do ps -o rss= -p $PID; done   # RSS の推移を見る
```

`ps` の `rss` は KB 単位。`process.memoryUsage().rss` と同じものを
外側から見ている。アプリ内部の数値と OS の数値が一致することを確認するのが大事。

### 3. V8 から: 起動オプション

```
node --trace-gc dist/server.js        # GC 発生ごとに1行出る
NODE_OPTIONS='--max-old-space-size=64' pnpm start
NODE_OPTIONS='--heapsnapshot-near-heap-limit=3 --max-old-space-size=64' pnpm start
# → OOM 直前に Heap.*.heapsnapshot が生成される（Chrome DevTools で開ける）
```

## 実験

### 実験1: ヒープ内 vs ヒープ外

```
curl -s localhost:3000/lab/memstats
curl -X POST 'localhost:3000/lab/memory?mb=128&kind=heap&holdMs=3000'
# → heapUsed が +130MB ほど増える（V8ヒープ内に乗る）

curl -X POST 'localhost:3000/lab/memory?mb=128&kind=buffer&holdMs=3000'
# → heapUsed は増えない。rss と external/arrayBuffers が +128MB
```

`kind=heap` は数値配列、`kind=buffer` は `Buffer.alloc` で確保している
（実装は `src/http/routes/lab.ts`）。同じ128MBでも載る場所が違う。

### 実験2: ヒープ制限で OOM を起こす

```
NODE_OPTIONS='--max-old-space-size=64' pnpm start
curl -X POST 'localhost:3000/lab/memory?mb=200&kind=heap'
# → FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory
#   プロセスごと死ぬ（graceful shutdown すら走らない）
curl -X POST 'localhost:3000/lab/memory?mb=200&kind=buffer'
# → ヒープ制限に引っかからず普通に成功する（RSS は200MB増）
```

「ヒープ制限64MBなのにプロセスのRSSが200MB超える」状況が作れる。
コンテナのメモリ制限とヒープ制限が別物である理由がこれで分かる。

### 実験3: GC の観察

```
node --trace-gc dist/server.js
curl -X POST 'localhost:3000/lab/memory?mb=256&kind=heap'
# → [Scavenge ...] / [Mark-Compact ...] が何度も出る
#   holdMs の後に解放されると heapUsed が戻る
```

## ハマりポイント（実際にこのリポジトリで遭遇したもの）

**「文字列でメモリを食おうとしても増えない」**

`'x'.repeat(1048576)` のような繰り返し文字列は、V8 が ConsString
（遅延連結木）で表現するため実メモリをほとんど食わない。
大きくて一意な文字列（`randomBytes().toString('hex')`）は externalize
されて `heapUsed` に乗らず `external`/RSS 側に行く。
確実にヒープを消費したければ**配列やオブジェクト**を使う。

## 練習問題

1. `kind=heap` と `kind=buffer` で `deltaHeapUsedMb`/`deltaRssMb` の差を比較する
2. `--max-old-space-size=64` で `kind=buffer` だけが成功することを確認する
3. `MEMWATCH=1` で起動し、`holdMs=10000` のリクエスト中にメモリが増えて戻る様子を見る
4. `ps -o rss` の値と `/lab/memstats` の `rssMb` が一致することを確認する
