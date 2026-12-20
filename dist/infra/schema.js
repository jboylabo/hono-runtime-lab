import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
// スキーマの正はこのファイル。DDL は drizzle-kit がここから生成する:
//   pnpm db:generate … drizzle/ に SQL マイグレーションを生成
//   pnpm db:push     … 直接 DB に反映（ローカル開発ではこれで十分）
export const users = pgTable('users', {
    id: integer().generatedAlwaysAsIdentity().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
});
