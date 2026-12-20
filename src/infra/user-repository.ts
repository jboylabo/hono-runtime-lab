import { pool } from './db.js'

export type User = {
  id: number
  name: string
  email: string
  createdAt: string
}

const columns = 'id, name, email, created_at as "createdAt"'

export async function insertUser(input: {
  name: string
  email: string
}): Promise<User> {
  const { rows } = await pool.query<User>(
    `insert into users (name, email) values ($1, $2) returning ${columns}`,
    [input.name, input.email],
  )
  return rows[0]
}

export async function listUsers(): Promise<User[]> {
  const { rows } = await pool.query<User>(
    `select ${columns} from users order by id`,
  )
  return rows
}
