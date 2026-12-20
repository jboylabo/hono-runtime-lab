import { z } from 'zod'
import { insertUser, listUsers } from '../infra/user-repository.js'
import { logger } from '../shared/logger.js'

// 入力スキーマもユースケース層に置く。HTTP層は「このスキーマで
// バリデーションする」ことだけを知ればよい。
export const createUserSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.email(),
})

export type CreateUserInput = z.infer<typeof createUserSchema>

// Hono に依存しない純粋な async 関数。テストもHTTPを通さず書ける。
export async function createUser(input: CreateUserInput) {
  const user = await insertUser(input)
  // ALS 経由で requestId が自動付与される
  logger.info({ userId: user.id }, 'user created')
  return user
}

export { listUsers }
