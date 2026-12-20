import { db } from './db.js';
import { users } from './schema.js';
export async function insertUser(input) {
    const [user] = await db.insert(users).values(input).returning();
    return user;
}
export async function listUsers() {
    return db.select().from(users).orderBy(users.id);
}
