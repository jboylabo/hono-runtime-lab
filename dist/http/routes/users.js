import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { createUser, createUserSchema, listUsers, } from '../../usecase/users.js';
// ルート = HTTP の入出口だけ。業務ロジックは usecase 側にある。
export const usersRoute = new Hono()
    .get('/', async (c) => {
    return c.json(await listUsers());
})
    .post('/', zValidator('json', createUserSchema), async (c) => {
    // ここに来た時点でバリデーション済み（失敗時は自動で400）
    const input = c.req.valid('json');
    const user = await createUser(input);
    return c.json(user, 201);
});
