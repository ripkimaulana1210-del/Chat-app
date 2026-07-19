const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");

const DB_PATH = process.env.DB_PATH || (process.env.RAILWAY_ENV ? "/data/chat.db" : "./database/chat.db");
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error("Gagal membuka database:", err.message);
  } else {
    console.log("Terhubung ke SQLite:", DB_PATH);
  }
});

db.run("PRAGMA foreign_keys = ON");

db.serialize(() => {
  /* ============ USERS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      friend_id TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar TEXT,
      status TEXT DEFAULT 'Hey there! I am using Ace Chat.',
      last_seen INTEGER DEFAULT (strftime('%s','now')),
      is_online INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      UNIQUE (friend_id)
    )
  `);

  /* ============ FRIENDS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS friends (
      user_id INTEGER NOT NULL,
      friend_id INTEGER NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      PRIMARY KEY (user_id, friend_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ FAVORITES (per-user relationship) ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL,
      friend_id INTEGER NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      PRIMARY KEY (user_id, friend_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ FRIEND REQUESTS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS friend_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at INTEGER DEFAULT (strftime('%s','now')),
      updated_at INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE (sender_id, receiver_id)
    )
  `);

  /* ============ CONVERSATIONS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT DEFAULT 'private',
      name TEXT,
      avatar TEXT,
      description TEXT,
      created_by INTEGER,
      group_id INTEGER,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      last_message TEXT,
      last_message_at INTEGER,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  /* ============ CONVERSATION MEMBERS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT DEFAULT 'member',
      joined_at INTEGER DEFAULT (strftime('%s','now')),
      muted INTEGER DEFAULT 0,
      last_read_at INTEGER DEFAULT (strftime('%s','now')),
      PRIMARY KEY (conversation_id, user_id),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ MESSAGES (unified: private + group) ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      text TEXT,
      media_path TEXT,
      media_type TEXT,
      status TEXT DEFAULT 'sent',
      is_read INTEGER DEFAULT 0,
      edited INTEGER DEFAULT 0,
      deleted INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ GROUPS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      avatar TEXT,
      description TEXT,
      creator_id INTEGER NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ GROUP MEMBERS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS group_members (
      group_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT DEFAULT 'member',
      joined_at INTEGER DEFAULT (strftime('%s','now')),
      PRIMARY KEY (group_id, user_id),
      FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  /* ============ NOTIFICATIONS ============ */
  db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT,
      body TEXT,
      reference_id INTEGER,
      is_read INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  db.run("CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_fr_receiver ON friend_requests(receiver_id, status)");
  db.run("CREATE INDEX IF NOT EXISTS idx_fr_sender ON friend_requests(sender_id, status)");
  db.run("CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read)");
  db.run("CREATE INDEX IF NOT EXISTS idx_user_friendid ON users(friend_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_conv_member ON conversation_members(user_id, conversation_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_friend_user ON friends(user_id, friend_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_fav_user ON favorites(user_id, friend_id)");

  /* ---- Migration: ensure existing users have numeric 8-digit friend_id ---- */
  db.all("SELECT id, friend_id FROM users", (err, rows) => {
    if (err) return;
    const used = new Set();
    rows.forEach((row) => {
      let fid = String(row.friend_id || "").trim();
      if (!/^\d{8}$/.test(fid)) {
        do {
          fid = String(Math.floor(10000000 + Math.random() * 90000000));
        } while (used.has(fid));
        used.add(fid);
        db.run("UPDATE users SET friend_id = ? WHERE id = ?", [fid, row.id]);
      } else {
        used.add(fid);
      }
    });
  });

  /* ---- Migration: backfill favorites from deprecated global user.favorite column ---- */
  db.all("SELECT id FROM users WHERE favorite = 1", (err, rows) => {
    if (err) return;
    rows.forEach((u) => {
      db.all("SELECT user_id, friend_id FROM friends WHERE user_id = ?", [u.id], (e2, frs) => {
        if (e2) return;
        frs.forEach((f) => db.run("INSERT OR IGNORE INTO favorites (user_id, friend_id) VALUES (?, ?)", [f.user_id, f.friend_id]));
      });
    });
    db.run("ALTER TABLE users DROP COLUMN favorite", [], () => {});
  });
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

module.exports = { db, run, get, all };
