import { db } from './db.js'
import { users } from './schema.js'

// 型はスキーマから推論させる（手書きinterfaceとのズレを防ぐ）
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert

export async function insertUser(
  input: Pick<NewUser, 'name' | 'email'>,
): Promise<User> {
  const [user] = await db.insert(users).values(input).returning()
  return user
}

export async function listUsers(): Promise<User[]> {
  return db.select().from(users).orderBy(users.id)
}
