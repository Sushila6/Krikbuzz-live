import { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { pool } from "../config/db";
import { ballBus } from "../services/events";
import { BallDTO, getBallsSince } from "../services/balls";
import { userFromToken, AuthUser } from "../middleware/auth";

const PAGE_SIZE = 500;
const MAX_BUFFERED_BYTES = 1_000_000; // drop clients that cannot keep up
const HEARTBEAT_MS = 30_000;

interface Client {
  socket: WebSocket;
  matchId: string;
  user: AuthUser | null;
  syncing: boolean;
  lastSeq: number;
  buffer: BallDTO[];
  alive: boolean;
}

const rooms = new Map<string, Set<Client>>();

function send(c: Client, data: string) {
  if (c.socket.readyState !== WebSocket.OPEN) return;
  if (c.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
    c.socket.terminate(); // slow client: it will reconnect with since=<lastSeq>
    return;
  }
  c.socket.send(data);
}

// Used by later steps (leaderboard, chat, commentary) for non-ball messages
export function broadcast(matchId: string, payload: object) {
  const room = rooms.get(matchId);
  if (!room) return;
  const data = JSON.stringify(payload);
  for (const c of room) if (!c.syncing) send(c, data);
}

export function connectedCount(matchId: string): number {
  return rooms.get(matchId)?.size ?? 0;
}

// Sends every ball with seq > since in order, then flushes buffered live balls.
async function sync(c: Client, since: number) {
  try {
    let last = since;
    for (;;) {
      const page = await getBallsSince(c.matchId, last, PAGE_SIZE);
      for (const b of page) send(c, JSON.stringify(b));
      if (page.length) last = page[page.length - 1].seq;
      if (page.length < PAGE_SIZE || c.socket.readyState !== WebSocket.OPEN) break;
    }

    // IMPORTANT: no `await` from here until syncing = false
    c.buffer.sort((a, b) => a.seq - b.seq);
    for (const b of c.buffer) {
      if (b.seq > last) {
        send(c, JSON.stringify(b));
        last = b.seq;
      }
    }
    c.buffer = [];
    c.lastSeq = last;
    c.syncing = false;
    send(c, JSON.stringify({ type: "synced", lastSeq: last }));
  } catch (err) {
    console.error("[ws] sync failed", err);
    c.socket.close(1011, "sync failed");
  }
}

function deliver(c: Client, ball: BallDTO, data: string) {
  if (c.syncing) {
    c.buffer.push(ball);
    return;
  }
  if (ball.seq <= c.lastSeq) return; // duplicate
  if (ball.seq > c.lastSeq + 1) {
    // gap detected (for example with several instances): heal from the DB
    c.syncing = true;
    c.buffer.push(ball);
    void sync(c, c.lastSeq);
    return;
  }
  send(c, data);
  c.lastSeq = ball.seq;
}

async function currentSeq(matchId: string): Promise<number> {
  const { rows } = await pool.query(
    "SELECT COALESCE(MAX(seq), 0) AS s FROM balls WHERE match_id = $1",
    [matchId]
  );
  return Number(rows[0].s);
}

export function attachHub(server: Server) {
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 4096, perMessageDeflate: false });
  // One serialization per ball, shared by every client in the room
  ballBus.on("ball", (ball: BallDTO) => {
    const room = rooms.get(ball.matchId);
    if (!room) return;
    const data = JSON.stringify(ball);
    for (const c of room) deliver(c, ball, data);
  });

  wss.on("connection", async (socket, req) => {
    socket.on("error", () => {});

    const url = new URL(req.url || "", "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const sinceRaw = url.searchParams.get("since");
    const token = url.searchParams.get("token"); // optional, used by chat later

    if (!matchId || matchId.length > 64) return socket.close(4400, "matchId required");

    let since: number | null = null;
    if (sinceRaw !== null) {
      since = Number(sinceRaw);
      if (!Number.isInteger(since) || since < 0) {
        return socket.close(4400, "since must be a non-negative integer");
      }
    }

    const client: Client = {
      socket, matchId, user: null, syncing: true, lastSeq: 0, buffer: [], alive: true,
    };

    // Join the room BEFORE any await, so no live ball is missed during setup
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId)!.add(client);

    socket.on("pong", () => { client.alive = true; });
    socket.on("close", () => {
      const room = rooms.get(matchId);
      room?.delete(client);
      if (room && room.size === 0) rooms.delete(matchId);
    });

    try {
      const exists = await pool.query("SELECT 1 FROM matches WHERE id = $1", [matchId]);
      if (exists.rowCount === 0) return socket.close(4404, "Match not found");

      if (token) client.user = await userFromToken(token);

      // No `since`: live only, starting after the current last ball.
      const start = since ?? (await currentSeq(matchId));
      client.lastSeq = start;
      await sync(client, start);
    } catch (err) {
      console.error("[ws] connection setup failed", err);
      socket.close(1011, "server error");
    }
  });

  // Heartbeat: remove dead connections (phones that lost network silently)
  const timer = setInterval(() => {
    for (const room of rooms.values()) {
      for (const c of room) {
        if (!c.alive) { c.socket.terminate(); continue; }
        c.alive = false;
        c.socket.ping();
      }
    }
  }, HEARTBEAT_MS);
  wss.on("close", () => clearInterval(timer));

  return wss;
}