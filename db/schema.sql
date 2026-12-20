-- docker-entrypoint-initdb.d にマウントされ、初回起動時にだけ実行される。
-- 既存ボリュームには再実行されない点に注意（やり直すなら db:down -v）。
create table if not exists users (
  id          integer generated always as identity primary key,
  name        text not null,
  email       text not null unique,
  created_at  timestamptz not null default now()
);
