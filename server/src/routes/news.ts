import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { requireAuth, requireAdmin } from "../middleware/auth";

const router = Router();

function toDTO(r: any, withBody = false) {
  return {
    id: Number(r.id),
    title: r.title as string,
    summary: r.summary as string,
    category: r.category as string,
    imageUrl: (r.image_url ?? null) as string | null,
    publishedAt: r.published_at as string,
    sourceName: (r.source_name ?? null) as string | null, // set for stories fetched from other sites
    sourceUrl: (r.source_url ?? null) as string | null,
    ...(withBody ? { body: r.body as string } : {}),
  };
}

router.get("/", async (req, res) => {
  try {
    const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      return res.status(400).json({ error: "limit must be an integer from 1 to 50" });
    }
    const category = typeof req.query.category === "string" ? req.query.category.slice(0, 30) : null;
    const { rows } = await pool.query(
      `SELECT id, title, summary, category, image_url, published_at, source_name, source_url FROM news
        WHERE ($1::text IS NULL OR category = $1)
        ORDER BY published_at DESC, id DESC LIMIT $2`,
      [category, limit]
    );
    res.json({ news: rows.map((r) => toDTO(r)) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
    const { rows } = await pool.query("SELECT * FROM news WHERE id = $1", [id]);
    if (rows.length === 0) return res.status(404).json({ error: "Article not found" });
    res.json({ article: toDTO(rows[0], true) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

const httpsUrl = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((u) => u.startsWith("https://"), "Image must be an https URL");

const newsSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10).max(300),
  body: z.string().trim().max(5000).default(""),
  category: z.string().trim().min(1).max(30).default("General"),
  imageUrl: httpsUrl.optional(),
});

router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const parsed = newsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors });
  }
  const n = parsed.data;
  try {
    const { rows } = await pool.query(
      `INSERT INTO news (title, summary, body, category, image_url, author_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [n.title, n.summary, n.body, n.category, n.imageUrl ?? null, req.user!.id]
    );
    res.status(201).json({ article: toDTO(rows[0], true) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
    const r = await pool.query("DELETE FROM news WHERE id = $1", [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Article not found" });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
