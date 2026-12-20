import { pool } from './db.js';
const columns = 'id, name, email, created_at as "createdAt"';
export async function insertUser(input) {
    const { rows } = await pool.query(`insert into users (name, email) values ($1, $2) returning ${columns}`, [input.name, input.email]);
    return rows[0];
}
export async function listUsers() {
    const { rows } = await pool.query(`select ${columns} from users order by id`);
    return rows;
}
