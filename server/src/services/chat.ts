import { pool } from "../config/db";

function toDTO(r: any) {
  return {
    id: Number(r.id),
    matchId: r.match_id as string,
    userId: Number(r.user_id),
    name: r.name as string,
    text: r.text as string,
    createdAt: r.created_at as string,
  };
}

export type ChatMessage = ReturnType<typeof toDTO>;

export async function saveMessage(matchId: string, userId: number, text: string): Promise<ChatMessage> {
  const { rows } = await pool.query(
    `WITH ins AS (
       INSERT INTO chat_messages (match_id, user_id, text)
       VALUES ($1, $2, $3) RETURNING *
     )
     SELECT ins.id, ins.match_id, ins.user_id, ins.text, ins.created_at, u.name
       FROM ins JOIN users u ON u.id = ins.user_id`,
    [matchId, userId, text]
  );
  return toDTO(rows[0]);
}

// The latest `limit` messages (optionally older than `before`), oldest first
export async function listMessages(matchId: string, limit: number, before?: number): Promise<ChatMessage[]> {
  const { rows } = await pool.query(
    `SELECT * FROM (
       SELECT c.id, c.match_id, c.user_id, c.text, c.created_at, u.name
         FROM chat_messages c JOIN users u ON u.id = c.user_id
        WHERE c.match_id = $1 AND ($3::bigint IS NULL OR c.id < $3)
        ORDER BY c.id DESC
        LIMIT $2
     ) t ORDER BY id ASC`,
    [matchId, limit, before ?? null]
  );
  return rows.map(toDTO);
}