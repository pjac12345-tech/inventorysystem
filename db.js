const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

const dbPath = path.join(dataDir, "app.db");
const db = new Database(dbPath);

function init() {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      pass_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',   -- admin / user
      status TEXT NOT NULL DEFAULT 'Active' -- Active / Inactive
    );

    CREATE TABLE IF NOT EXISTS stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      cluster TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 0,
      reorder INTEGER NOT NULL DEFAULT 0,
      UNIQUE(item, cluster)
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dt TEXT NOT NULL,          -- ISO date
      item TEXT NOT NULL,
      qty INTEGER NOT NULL,
      cluster TEXT NOT NULL,
      issued_to TEXT,
      remarks TEXT
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dt TEXT NOT NULL,
      username TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT
    );
  `);
}

module.exports = { db, init };
