#!/usr/bin/env bash
# users テーブルへのシード投入スクリプト。
#
# 使い方:
#   ./scripts/seed.sh          # 10件追加
#   COUNT=100 ./scripts/seed.sh # 100件追加
#   ./scripts/seed.sh -n 50    # 50件追加
#   ./scripts/seed.sh --reset  # 既存データを消してから10件

# -e: 失敗したら即終了 / -u: 未定義変数をエラーに / -o pipefail: パイプの途中失敗も検知
set -euo pipefail

# どのディレクトリから呼ばれても動くよう、スクリプト位置からリポジトリルートへ
cd "$(dirname "$0")/.."

# ${VAR:-default}: 環境変数が未設定ならデフォルト値を使う
DB_USER=${DB_USER:-app}
DB_NAME=${DB_NAME:-appdb}
COUNT=${COUNT:-10}
RESET=0

# 引数パース（while + case の定番パターン）
while [ $# -gt 0 ]; do
  case "$1" in
    --reset) RESET=1 ;;
    -n | --count)
      COUNT="$2"
      shift
      ;;
    *)
      echo "unknown option: $1" >&2
      exit 2
      ;;
  esac
  shift
done

# 関数化して psql の共通オプションをまとめる。
# -T: stdin を端末として扱わない（heredoc/パイプ入力に必須）
# ON_ERROR_STOP=1: SQL が失敗したら非0で終了 → set -e と合わせて即停止
psql_exec() {
  docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 "$@"
}

echo "[seed] waiting for postgres..."
# until ループ: pg_isready が成功するまでリトライ（起動待ちの定形）
until docker compose exec -T db pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; do
  sleep 0.5
done

if [ "$RESET" -eq 1 ]; then
  echo "[seed] truncating users..."
  psql_exec -c 'truncate table users restart identity;'
fi

echo "[seed] inserting $COUNT users..."
# ヒアドキュメントで複数行SQLをそのまま渡す。
# generate_series: N行まとめてINSERTするpostgresの便利関数
psql_exec <<SQL
insert into users (name, email)
select 'user_' || g, 'user_' || g || '@example.com'
from generate_series(
  coalesce((select max(id) from users), 0) + 1,
  coalesce((select max(id) from users), 0) + ${COUNT}
) as g;
SQL

# コマンド置換 $(...) でSQL結果をシェル変数に取り込む。
# -tA: ヘッダ・整形なしの「値だけ」出力
total=$(psql_exec -tAc 'select count(*) from users;')
echo "[seed] done. total users: $total"

psql_exec -c 'select id, name, email, created_at from users order by id desc limit 5;'
