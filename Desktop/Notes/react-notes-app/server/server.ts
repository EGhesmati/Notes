import { Pool } from "@neondatabase/serverless";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const JWT_SECRET = process.env.JWT_SECRET || "change-me-in-production";
const PORT = parseInt(process.env.PORT || "3001", 10);
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

// init tables
await pool.query(`
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    passcode TEXT NOT NULL UNIQUE,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE
  );

  CREATE TABLE IF NOT EXISTS notes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    text TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'border-l-sky-400',
    priority TEXT,
    due_date TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- backfill sort_order for existing notes so drag reordering works on old data
  ALTER TABLE notes ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
  UPDATE notes SET sort_order = id WHERE sort_order = 0;

  -- soft-delete support: trashed notes have a non-null deleted_at timestamp
  ALTER TABLE notes ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

  -- completion and tags support
  ALTER TABLE notes ADD COLUMN IF NOT EXISTS completed BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE notes ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
  ALTER TABLE notes ADD COLUMN IF NOT EXISTS tags TEXT NOT NULL DEFAULT '[]';

  -- password hashing support: new/changed passwords are stored here as scrypt hashes;
  -- legacy rows keep a plaintext passcode until they next verify (upgraded on login/change)
  ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

  -- token_version is bumped on password change to invalidate all previously issued JWTs
  ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE IF NOT EXISTS pomodoros (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    ts BIGINT NOT NULL,
    duration INTEGER NOT NULL,
    phase TEXT NOT NULL,
    note_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS user_awards (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    award_id TEXT NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, award_id)
  );

  CREATE TABLE IF NOT EXISTS user_award_profile (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    equipped_avatar TEXT NOT NULL DEFAULT 'fjord-drop',
    equipped_badge TEXT,
    pond_theme TEXT NOT NULL DEFAULT 'nord-frost',
    active_koi TEXT NOT NULL DEFAULT '[]',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  ALTER TABLE user_award_profile ADD COLUMN IF NOT EXISTS active_koi TEXT NOT NULL DEFAULT '[]';
`);

const app = express();
app.use(cors());
app.use(express.json());

// ---- Auth ----

async function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "unauthorized" });
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET) as { userId: number; version?: number };
    const { rows } = await pool.query("SELECT token_version FROM users WHERE id = $1", [payload.userId]);
    if (rows.length === 0 || Number(rows[0].token_version) !== (payload.version ?? 0)) {
      return res.status(401).json({ error: "invalid token" });
    }
    (req as any).userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ error: "invalid token" });
  }
}

// ---- Password hashing (Node built-in scrypt, no external deps) ----
// Stored format: "scrypt$<saltHex>$<hashHex>"

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

app.post("/api/auth/login", async (req, res) => {
  const name = (req.body.name || "").trim();
  const passcode = String(req.body.passcode ?? "");
  if (!name || !passcode) return res.status(400).json({ error: "name and passcode required" });
  const { rows } = await pool.query("SELECT id, name, is_admin, passcode, password_hash, token_version FROM users WHERE name = $1", [name]);
  if (rows.length === 0) return res.status(401).json({ error: "invalid credentials" });

  // usernames aren't unique in the schema, so match the row whose (hashed or plaintext)
  // passcode actually verifies, like the original name+passcode query did.
  let matched: any = null;
  for (const row of rows) {
    const hash = row.password_hash as string | null;
    const ok = hash
      ? verifyPassword(passcode, hash)
      : String(row.passcode) === passcode;
    if (ok) { matched = row; break; }
  }
  if (!matched) return res.status(401).json({ error: "invalid credentials" });

  // Legacy plaintext passcode → upgrade to a scrypt hash on successful login.
  if (!matched.password_hash) {
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hashPassword(passcode), matched.id]);
  }

  const token = jwt.sign({ userId: matched.id, version: Number(matched.token_version) ?? 0 }, JWT_SECRET, { expiresIn: "30d" });
  res.json({ token, user: { id: matched.id, name: matched.name, isAdmin: !!matched.is_admin } });
});

app.post("/api/auth/register", async (req, res) => {
  const name = (req.body.name || "").trim();
  const passcode = String(req.body.passcode ?? "");
  if (!name) return res.status(400).json({ error: "name required" });
  if (passcode.length < 4) return res.status(400).json({ error: "passcode must be at least 4 characters" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO users (name, passcode, password_hash) VALUES ($1, $2, $3) RETURNING id, name, is_admin, token_version",
      [name, passcode, hashPassword(passcode)],
    );
    const user = rows[0];
    const token = jwt.sign({ userId: user.id, version: Number(user.token_version) ?? 0 }, JWT_SECRET, { expiresIn: "30d" });
    res.json({ token, user: { id: user.id, name: user.name, isAdmin: !!user.is_admin } });
  } catch {
    res.status(409).json({ error: "name already taken" });
  }
});

// Returns the current user's fresh profile (used by the client to sync isAdmin).
app.get("/api/auth/me", authMiddleware, async (req, res) => {
  const { rows } = await pool.query("SELECT id, name, is_admin FROM users WHERE id = $1", [(req as any).userId]);
  if (rows.length === 0) return res.status(404).json({ error: "user not found" });
  const u = rows[0];
  res.json({ id: u.id, name: u.name, isAdmin: !!u.is_admin });
});

// Change the authenticated user's passcode (verifies the current one first).
app.post("/api/auth/change-password", authMiddleware, async (req, res) => {
  const { currentPasscode, newPasscode } = req.body;
  if (!currentPasscode || !newPasscode) return res.status(400).json({ error: "current and new passcode required" });
  if (String(newPasscode).length < 4) return res.status(400).json({ error: "new passcode must be at least 4 characters" });

  const { rows } = await pool.query("SELECT passcode, password_hash FROM users WHERE id = $1", [(req as any).userId]);
  if (rows.length === 0) return res.status(404).json({ error: "user not found" });
  const user = rows[0];
  const hash = user.password_hash as string | null;
  const ok = hash
    ? verifyPassword(String(currentPasscode), hash)
    : String(user.passcode) === String(currentPasscode);
  if (!ok) return res.status(401).json({ error: "current passcode is incorrect" });

  await pool.query("UPDATE users SET passcode = $1, password_hash = $2, token_version = token_version + 1 WHERE id = $3", [
    String(newPasscode),
    hashPassword(String(newPasscode)),
    (req as any).userId,
  ]);

  // Issue a fresh token against the new version so the user stays signed in.
  let version = 1;
  const v = await pool.query("SELECT token_version FROM users WHERE id = $1", [(req as any).userId]);
  if (v.rows.length > 0) version = Number(v.rows[0].token_version);
  const token = jwt.sign({ userId: (req as any).userId, version }, JWT_SECRET, { expiresIn: "30d" });
  res.json({ ok: true, token });
});

// Change the authenticated user's display name (verifies the current passcode, checks uniqueness).
app.post("/api/auth/change-username", authMiddleware, async (req, res) => {
  const { newName, currentPasscode } = req.body;
  const clean = (newName || "").trim();
  if (!clean) return res.status(400).json({ error: "new name required" });

  const { rows } = await pool.query("SELECT passcode, password_hash FROM users WHERE id = $1", [(req as any).userId]);
  if (rows.length === 0) return res.status(404).json({ error: "user not found" });
  const user = rows[0];
  const hash = user.password_hash as string | null;
  const ok = hash
    ? verifyPassword(String(currentPasscode || ""), hash)
    : String(user.passcode) === String(currentPasscode || "");
  if (!ok) return res.status(401).json({ error: "current passcode is incorrect" });

  try {
    const updated = await pool.query(
      "UPDATE users SET name = $1 WHERE id = $2 RETURNING id, name, is_admin",
      [clean, (req as any).userId],
    );
    const u = updated.rows[0];
    res.json({ ok: true, user: { id: u.id, name: u.name, isAdmin: !!u.is_admin } });
  } catch {
    res.status(409).json({ error: "name already taken" });
  }
});

// ---- Notes ----

function formatNoteRow(n: any) {
  let tags: string[];
  try {
    tags = typeof n.tags === "string" ? JSON.parse(n.tags || "[]") : (n.tags || []);
  } catch {
    tags = [];
  }
  return {
    ...n,
    dueDate: n.due_date || undefined,
    pinned: !!n.pinned,
    completed: !!n.completed,
    completedAt: n.completed_at || undefined,
    tags: Array.isArray(tags) ? tags : [],
  };
}

app.get("/api/notes", authMiddleware, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM notes WHERE user_id = $1 AND deleted_at IS NULL ORDER BY pinned DESC, sort_order ASC, created_at DESC",
    [(req as any).userId],
  );
  res.json(rows.map(formatNoteRow));
});

// List trashed (soft-deleted) notes, most recently deleted first.
app.get("/api/notes/trash", authMiddleware, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM notes WHERE user_id = $1 AND deleted_at IS NOT NULL ORDER BY deleted_at DESC",
    [(req as any).userId],
  );
  res.json(rows.map(formatNoteRow));
});

// Restore a soft-deleted note back to the active list.
app.post("/api/notes/:id/restore", authMiddleware, async (req, res) => {
  await pool.query(
    "UPDATE notes SET deleted_at = NULL, updated_at = NOW() WHERE id = $1 AND user_id = $2",
    [req.params.id, (req as any).userId],
  );
  res.json({ ok: true });
});

app.post("/api/notes", authMiddleware, async (req, res) => {
  const { text, color, priority, dueDate, pinned, completed, tags } = req.body;
  const tagsJson = JSON.stringify(Array.isArray(tags) ? tags : []);
  const isCompleted = !!completed;
  const completedAt = isCompleted ? new Date().toISOString() : null;
  const { rows } = await pool.query(
    "INSERT INTO notes (user_id, text, color, priority, due_date, pinned, completed, completed_at, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *",
    [(req as any).userId, text, color, priority || null, dueDate || null, pinned ? 1 : 0, isCompleted, completedAt, tagsJson],
  );
  res.json(formatNoteRow(rows[0]));
});

app.put("/api/notes/:id", authMiddleware, async (req, res) => {
  const { text, color, priority, dueDate, pinned, completed, tags } = req.body;
  const tagsJson = tags !== undefined ? JSON.stringify(Array.isArray(tags) ? tags : []) : null;

  await pool.query(
    `UPDATE notes SET
      text = COALESCE($1, text),
      color = COALESCE($2, color),
      priority = CASE WHEN $3::text IS NOT NULL THEN $3 ELSE priority END,
      due_date = CASE WHEN $4::text IS NOT NULL THEN $4 ELSE due_date END,
      pinned = COALESCE($5, pinned),
      completed = COALESCE($6, completed),
      completed_at = CASE
        WHEN $6 IS TRUE THEN NOW()
        WHEN $6 IS FALSE THEN NULL
        ELSE completed_at
      END,
      tags = COALESCE($7, tags),
      updated_at = NOW()
    WHERE id = $8 AND user_id = $9`,
    [
      text,
      color,
      priority !== undefined ? priority : null,
      dueDate !== undefined ? dueDate : null,
      pinned != null ? (pinned ? 1 : 0) : null,
      completed != null ? completed : null,
      tagsJson,
      req.params.id,
      (req as any).userId,
    ],
  );
  res.json({ ok: true });
});

// Soft-delete: hide the note from the active list and put it in the trash.
app.delete("/api/notes/:id", authMiddleware, async (req, res) => {
  await pool.query(
    "UPDATE notes SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND user_id = $2",
    [req.params.id, (req as any).userId],
  );
  res.json({ ok: true });
});

// Permanently remove a note (only from the trash view).
app.delete("/api/notes/:id/permanent", authMiddleware, async (req, res) => {
  await pool.query("DELETE FROM notes WHERE id = $1 AND user_id = $2", [req.params.id, (req as any).userId]);
  res.json({ ok: true });
});

// ---- Reorder notes ----

app.put("/api/notes/reorder", authMiddleware, async (req, res) => {
  const { order } = req.body;
  if (!Array.isArray(order)) return res.status(400).json({ error: "order array required" });
  // order: array of note ids in their desired display order
  for (let i = 0; i < order.length; i++) {
    const noteId = Number(order[i]);
    if (!Number.isFinite(noteId)) continue;
    await pool.query(
      "UPDATE notes SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3",
      [i, noteId, (req as any).userId],
    );
  }
  res.json({ ok: true });
});

// ---- Safe admin user summary ----

async function adminMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "unauthorized" });
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET) as { userId: number; version?: number };
    const { rows } = await pool.query("SELECT token_version FROM users WHERE id = $1", [payload.userId]);
    if (rows.length === 0 || Number(rows[0].token_version) !== (payload.version ?? 0)) {
      return res.status(401).json({ error: "invalid token" });
    }
    (req as any).userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ error: "invalid token" });
  }
}

app.get("/api/admin/users", adminMiddleware, async (req, res) => {
  const { rows: currentRows } = await pool.query("SELECT is_admin FROM users WHERE id = $1", [(req as any).userId]);
  if (!currentRows[0]?.is_admin) return res.status(403).json({ error: "forbidden" });
  const { rows } = await pool.query("SELECT id, name, created_at, is_admin FROM users ORDER BY id");
  res.json(rows.map((u: any) => ({
    id: u.id,
    name: u.name,
    createdAt: u.created_at,
    isAdmin: !!u.is_admin,
  })));
});

// ---- Pomodoro endpoints ----

app.post("/api/pomodoros", authMiddleware, async (req, res) => {
  const { ts, duration, phase, noteId } = req.body;
  if (!ts || !duration || !phase) return res.status(400).json({ error: "ts, duration and phase required" });
  try {
    const { rows } = await pool.query(
      "INSERT INTO pomodoros (user_id, ts, duration, phase, note_id) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [(req as any).userId, ts, duration, phase, noteId || null],
    );
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "failed to save" });
  }
});

app.get("/api/pomodoros", authMiddleware, async (req, res) => {
  const since = req.query.since ? Number(req.query.since) : null;
  const params: any[] = [(req as any).userId];
  let q = "SELECT id, ts, duration, phase, note_id FROM pomodoros WHERE user_id = $1";
  if (since) {
    q += " AND ts >= $2";
    params.push(since);
  }
  q += " ORDER BY ts DESC LIMIT 10000";
  try {
    const { rows } = await pool.query(q, params);
    res.json(rows.map((r: any) => ({ ts: Number(r.ts), duration: r.duration, phase: r.phase, noteId: r.note_id })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "failed to fetch" });
  }
});

// ---- Awards & Profile customization ----

const VALID_ID_RE = /^[a-z0-9-]{2,48}$/;

app.get("/api/awards", authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  try {
    const [awardsRes, profileRes] = await Promise.all([
      pool.query(
        "SELECT award_id, unlocked_at FROM user_awards WHERE user_id = $1 ORDER BY unlocked_at ASC",
        [userId],
      ),
      pool.query(
        "SELECT equipped_avatar, equipped_badge, pond_theme, active_koi FROM user_award_profile WHERE user_id = $1",
        [userId],
      ),
    ]);
    const p = profileRes.rows[0];
    let activeKoi: string[] = [];
    try {
      const parsed = typeof p?.active_koi === "string" ? JSON.parse(p.active_koi || "[]") : p?.active_koi;
      if (Array.isArray(parsed)) {
        activeKoi = parsed.filter((id: unknown): id is string => typeof id === "string" && VALID_ID_RE.test(id)).slice(0, 5);
      }
    } catch {
      activeKoi = [];
    }
    res.json({
      unlocked: awardsRes.rows.map((r: any) => ({
        awardId: String(r.award_id),
        unlockedAt: r.unlocked_at ? new Date(r.unlocked_at).toISOString() : new Date().toISOString(),
      })),
      profile: {
        equippedAvatar: p?.equipped_avatar || "fjord-drop",
        equippedBadge: p?.equipped_badge || null,
        pondTheme: p?.pond_theme || "nord-frost",
        activeKoi,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "failed to fetch awards" });
  }
});

app.post("/api/awards/unlock", authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const raw = Array.isArray(req.body?.awardIds)
    ? req.body.awardIds
    : typeof req.body?.awardId === "string"
      ? [req.body.awardId]
      : [];
  const awardIds = Array.from(
    new Set(raw.filter((id: unknown): id is string => typeof id === "string" && VALID_ID_RE.test(id))),
  ).slice(0, 64);

  if (awardIds.length === 0) {
    return res.status(400).json({ error: "valid awardIds required" });
  }

  try {
    for (const awardId of awardIds) {
      await pool.query(
        "INSERT INTO user_awards (user_id, award_id) VALUES ($1, $2) ON CONFLICT (user_id, award_id) DO NOTHING",
        [userId, awardId],
      );
    }
    const { rows } = await pool.query(
      "SELECT award_id, unlocked_at FROM user_awards WHERE user_id = $1 ORDER BY unlocked_at ASC",
      [userId],
    );
    res.json({
      unlocked: rows.map((r: any) => ({
        awardId: String(r.award_id),
        unlockedAt: r.unlocked_at ? new Date(r.unlocked_at).toISOString() : new Date().toISOString(),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "failed to unlock awards" });
  }
});

app.put("/api/awards/profile", authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { equippedAvatar, equippedBadge, pondTheme, activeKoi } = req.body ?? {};

  if (equippedAvatar !== undefined && (typeof equippedAvatar !== "string" || !VALID_ID_RE.test(equippedAvatar))) {
    return res.status(400).json({ error: "invalid equippedAvatar" });
  }
  if (
    equippedBadge !== undefined &&
    equippedBadge !== null &&
    (typeof equippedBadge !== "string" || !VALID_ID_RE.test(equippedBadge))
  ) {
    return res.status(400).json({ error: "invalid equippedBadge" });
  }
  if (pondTheme !== undefined && (typeof pondTheme !== "string" || !VALID_ID_RE.test(pondTheme))) {
    return res.status(400).json({ error: "invalid pondTheme" });
  }
  if (
    activeKoi !== undefined &&
    (!Array.isArray(activeKoi) ||
      activeKoi.length > 5 ||
      activeKoi.some((id: unknown) => typeof id !== "string" || !VALID_ID_RE.test(id)))
  ) {
    return res.status(400).json({ error: "invalid activeKoi" });
  }

  try {
    const existing = await pool.query(
      "SELECT equipped_avatar, equipped_badge, pond_theme, active_koi FROM user_award_profile WHERE user_id = $1",
      [userId],
    );
    const cur = existing.rows[0] || {
      equipped_avatar: "fjord-drop",
      equipped_badge: null,
      pond_theme: "nord-frost",
      active_koi: "[]",
    };
    const nextAvatar = equippedAvatar !== undefined ? equippedAvatar : cur.equipped_avatar;
    const nextBadge = equippedBadge !== undefined ? equippedBadge : cur.equipped_badge;
    const nextTheme = pondTheme !== undefined ? pondTheme : cur.pond_theme;
    let curKoi: string[] = [];
    try {
      const parsed = typeof cur.active_koi === "string" ? JSON.parse(cur.active_koi || "[]") : cur.active_koi;
      if (Array.isArray(parsed)) curKoi = parsed;
    } catch {
      curKoi = [];
    }
    const nextKoi: string[] =
      activeKoi !== undefined ? Array.from(new Set<string>(activeKoi as string[])).slice(0, 5) : curKoi;

    await pool.query(
      `INSERT INTO user_award_profile (user_id, equipped_avatar, equipped_badge, pond_theme, active_koi, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         equipped_avatar = EXCLUDED.equipped_avatar,
         equipped_badge = EXCLUDED.equipped_badge,
         pond_theme = EXCLUDED.pond_theme,
         active_koi = EXCLUDED.active_koi,
         updated_at = NOW()`,
      [userId, nextAvatar, nextBadge, nextTheme, JSON.stringify(nextKoi)],
    );

    res.json({
      profile: {
        equippedAvatar: nextAvatar,
        equippedBadge: nextBadge,
        pondTheme: nextTheme,
        activeKoi: nextKoi,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "failed to update award profile" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
