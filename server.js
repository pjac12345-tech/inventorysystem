const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");

const { db, init } = require("./db");
init();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || "dev_secret_change_me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true }
}));

// Static files
app.use(express.static(path.join(__dirname, "public")));

function nowIso() {
  return new Date().toISOString();
}

function addLog(username, action, details = "") {
  const stmt = db.prepare("INSERT INTO logs (dt, username, action, details) VALUES (?, ?, ?, ?)");
  stmt.run(nowIso(), username || "SYSTEM", action, details || "");
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Not logged in" });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Not logged in" });
  if (req.session.user.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}

// Seed default admin if not existing
(function seedAdmin() {
  const exists = db.prepare("SELECT id FROM users WHERE username=?").get("admin");
  if (!exists) {
    const pass_hash = bcrypt.hashSync("admin123", 10);
    db.prepare("INSERT INTO users (username, pass_hash, role, status) VALUES (?, ?, ?, ?)")
      .run("admin", pass_hash, "admin", "Active");
    addLog("SYSTEM", "SEED", "Created default admin user (admin/admin123)");
  }
})();

// -------- AUTH ----------
app.post("/api/login", (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!username || !password) return res.status(400).json({ error: "Username and password required" });

  const user = db.prepare("SELECT id, username, pass_hash, role, status FROM users WHERE lower(username)=?")
    .get(username);

  if (!user) return res.status(401).json({ error: "Invalid username or password" });
  if (String(user.status).toLowerCase() !== "active") return res.status(403).json({ error: "Account is not Active" });

  const ok = bcrypt.compareSync(password, user.pass_hash);
  if (!ok) return res.status(401).json({ error: "Invalid username or password" });

  req.session.user = { id: user.id, username: user.username, role: user.role };
  addLog(user.username, "LOGIN", "User logged in");
  res.json({ ok: true, user: req.session.user });
});

app.post("/api/logout", requireAuth, (req, res) => {
  const u = req.session.user;
  addLog(u.username, "LOGOUT", "User logged out");
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

// -------- DASHBOARD ----------
app.get("/api/dashboard", requireAuth, (req, res) => {
  const totalStockItems = db.prepare("SELECT COUNT(*) AS c FROM stock").get().c;
  const totalStockQty = db.prepare("SELECT IFNULL(SUM(qty),0) AS s FROM stock").get().s;
  const lowStock = db.prepare("SELECT COUNT(*) AS c FROM stock WHERE qty <= reorder AND reorder > 0").get().c;

  const topItems = db.prepare(`
    SELECT item, SUM(qty) AS total
    FROM inventory
    GROUP BY item
    ORDER BY total DESC
    LIMIT 10
  `).all();

  res.json({
    kpis: { totalStockItems, totalStockQty, lowStock },
    topItems
  });
});

// -------- STOCK ----------
app.get("/api/stock", requireAuth, (req, res) => {
  const q = String(req.query.q || "").trim();
  let rows;
  if (q) {
    rows = db.prepare(`
      SELECT * FROM stock
      WHERE item LIKE ? OR cluster LIKE ?
      ORDER BY item ASC
    `).all(`%${q}%`, `%${q}%`);
  } else {
    rows = db.prepare("SELECT * FROM stock ORDER BY item ASC").all();
  }
  res.json({ rows });
});

app.post("/api/stock", requireAuth, (req, res) => {
  const item = String(req.body.item || "").trim();
  const cluster = String(req.body.cluster || "").trim();
  const qty = parseInt(req.body.qty, 10);
  const reorder = parseInt(req.body.reorder || 0, 10);

  if (!item || !cluster || Number.isNaN(qty)) return res.status(400).json({ error: "Item, Cluster, Qty required" });

  const stmt = db.prepare(`
    INSERT INTO stock (item, cluster, qty, reorder)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(item, cluster) DO UPDATE SET
      qty=excluded.qty,
      reorder=excluded.reorder
  `);
  stmt.run(item, cluster, qty, Number.isNaN(reorder) ? 0 : reorder);

  addLog(req.session.user.username, "STOCK_UPSERT", `${item} @ ${cluster} qty=${qty} reorder=${reorder}`);
  res.json({ ok: true });
});

app.delete("/api/stock/:id", requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const row = db.prepare("SELECT * FROM stock WHERE id=?").get(id);
  if (!row) return res.status(404).json({ error: "Not found" });

  db.prepare("DELETE FROM stock WHERE id=?").run(id);
  addLog(req.session.user.username, "STOCK_DELETE", `${row.item} @ ${row.cluster}`);
  res.json({ ok: true });
});

// -------- INVENTORY (Transactions) ----------
app.get("/api/inventory", requireAuth, (req, res) => {
  const q = String(req.query.q || "").trim();
  let rows;
  if (q) {
    rows = db.prepare(`
      SELECT * FROM inventory
      WHERE item LIKE ? OR cluster LIKE ? OR IFNULL(issued_to,'') LIKE ? OR IFNULL(remarks,'') LIKE ?
      ORDER BY id DESC
      LIMIT 500
    `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  } else {
    rows = db.prepare("SELECT * FROM inventory ORDER BY id DESC LIMIT 500").all();
  }
  res.json({ rows });
});

app.post("/api/inventory", requireAuth, (req, res) => {
  const dt = String(req.body.dt || "").trim(); // YYYY-MM-DD
  const item = String(req.body.item || "").trim();
  const qty = parseInt(req.body.qty, 10);
  const cluster = String(req.body.cluster || "").trim();
  const issued_to = String(req.body.issued_to || "").trim();
  const remarks = String(req.body.remarks || "").trim();

  if (!dt || !item || !cluster || Number.isNaN(qty)) return res.status(400).json({ error: "Date, Item, Qty, Cluster required" });

  db.prepare("INSERT INTO inventory (dt, item, qty, cluster, issued_to, remarks) VALUES (?, ?, ?, ?, ?, ?)")
    .run(dt, item, qty, cluster, issued_to, remarks);

  // Update stock (add qty)
  db.prepare(`
    INSERT INTO stock (item, cluster, qty, reorder)
    VALUES (?, ?, ?, 0)
    ON CONFLICT(item, cluster) DO UPDATE SET qty = qty + excluded.qty
  `).run(item, cluster, qty);

  addLog(req.session.user.username, "INVENTORY_ADD", `${dt} | ${item} qty=${qty} | ${cluster}`);
  res.json({ ok: true });
});

app.put("/api/inventory/:id", requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const old = db.prepare("SELECT * FROM inventory WHERE id=?").get(id);
  if (!old) return res.status(404).json({ error: "Not found" });

  const dt = String(req.body.dt || old.dt).trim();
  const item = String(req.body.item || old.item).trim();
  const qty = parseInt(req.body.qty, 10);
  const cluster = String(req.body.cluster || old.cluster).trim();
  const issued_to = String(req.body.issued_to || old.issued_to || "").trim();
  const remarks = String(req.body.remarks || old.remarks || "").trim();

  if (!dt || !item || !cluster || Number.isNaN(qty)) return res.status(400).json({ error: "Date, Item, Qty, Cluster required" });

  // Reverse old qty in stock, then apply new qty
  db.prepare(`
    INSERT INTO stock (item, cluster, qty, reorder)
    VALUES (?, ?, ?, 0)
    ON CONFLICT(item, cluster) DO UPDATE SET qty = qty + excluded.qty
  `).run(old.item, old.cluster, -old.qty);

  db.prepare(`
    INSERT INTO stock (item, cluster, qty, reorder)
    VALUES (?, ?, ?, 0)
    ON CONFLICT(item, cluster) DO UPDATE SET qty = qty + excluded.qty
  `).run(item, cluster, qty);

  db.prepare("UPDATE inventory SET dt=?, item=?, qty=?, cluster=?, issued_to=?, remarks=? WHERE id=?")
    .run(dt, item, qty, cluster, issued_to, remarks, id);

  addLog(req.session.user.username, "INVENTORY_EDIT", `id=${id} ${item} qty=${qty} cluster=${cluster}`);
  res.json({ ok: true });
});

app.delete("/api/inventory/:id", requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const row = db.prepare("SELECT * FROM inventory WHERE id=?").get(id);
  if (!row) return res.status(404).json({ error: "Not found" });

  // reverse qty in stock
  db.prepare(`
    INSERT INTO stock (item, cluster, qty, reorder)
    VALUES (?, ?, ?, 0)
    ON CONFLICT(item, cluster) DO UPDATE SET qty = qty + excluded.qty
  `).run(row.item, row.cluster, -row.qty);

  db.prepare("DELETE FROM inventory WHERE id=?").run(id);

  addLog(req.session.user.username, "INVENTORY_DELETE", `id=${id} ${row.item} qty=${row.qty}`);
  res.json({ ok: true });
});

// -------- USERS (Admin only) ----------
app.get("/api/users", requireAdmin, (req, res) => {
  const q = String(req.query.q || "").trim();
  let rows;
  if (q) {
    rows = db.prepare(`
      SELECT id, username, role, status FROM users
      WHERE username LIKE ? OR role LIKE ? OR status LIKE ?
      ORDER BY username ASC
    `).all(`%${q}%`, `%${q}%`, `%${q}%`);
  } else {
    rows = db.prepare("SELECT id, username, role, status FROM users ORDER BY username ASC").all();
  }
  res.json({ rows });
});

app.post("/api/users", requireAdmin, (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "").trim();
  const role = String(req.body.role || "user").trim().toLowerCase();
  const status = String(req.body.status || "Active").trim();

  if (!username || !password) return res.status(400).json({ error: "Username and password required" });
  if (!["admin","user"].includes(role)) return res.status(400).json({ error: "Role must be admin/user" });

  const pass_hash = bcrypt.hashSync(password, 10);
  try {
    db.prepare("INSERT INTO users (username, pass_hash, role, status) VALUES (?, ?, ?, ?)")
      .run(username, pass_hash, role, status);
  } catch (e) {
    return res.status(400).json({ error: "Username already exists" });
  }

  addLog(req.session.user.username, "USER_ADD", `${username} role=${role} status=${status}`);
  res.json({ ok: true });
});

app.put("/api/users/:id", requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const old = db.prepare("SELECT * FROM users WHERE id=?").get(id);
  if (!old) return res.status(404).json({ error: "Not found" });

  const username = String(req.body.username || old.username).trim();
  const role = String(req.body.role || old.role).trim().toLowerCase();
  const status = String(req.body.status || old.status).trim();

  db.prepare("UPDATE users SET username=?, role=?, status=? WHERE id=?").run(username, role, status, id);

  // optional password reset
  const password = String(req.body.password || "").trim();
  if (password) {
    const pass_hash = bcrypt.hashSync(password, 10);
    db.prepare("UPDATE users SET pass_hash=? WHERE id=?").run(pass_hash, id);
  }

  addLog(req.session.user.username, "USER_EDIT", `${username} role=${role} status=${status}`);
  res.json({ ok: true });
});

app.delete("/api/users/:id", requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const row = db.prepare("SELECT id, username FROM users WHERE id=?").get(id);
  if (!row) return res.status(404).json({ error: "Not found" });
  if (row.username.toLowerCase() === "admin") return res.status(400).json({ error: "Cannot delete default admin" });

  db.prepare("DELETE FROM users WHERE id=?").run(id);
  addLog(req.session.user.username, "USER_DELETE", row.username);
  res.json({ ok: true });
});

// -------- LOGS ----------
app.get("/api/logs", requireAuth, (req, res) => {
  const q = String(req.query.q || "").trim();
  let rows;
  if (q) {
    rows = db.prepare(`
      SELECT * FROM logs
      WHERE username LIKE ? OR action LIKE ? OR IFNULL(details,'') LIKE ?
      ORDER BY id DESC
      LIMIT 500
    `).all(`%${q}%`, `%${q}%`, `%${q}%`);
  } else {
    rows = db.prepare("SELECT * FROM logs ORDER BY id DESC LIMIT 500").all();
  }
  res.json({ rows });
});

// -------- EXPORT CSV ----------
app.get("/api/export/:table", requireAuth, (req, res) => {
  const table = String(req.params.table || "");
  const allowed = ["stock", "inventory", "logs", "users"];
  if (!allowed.includes(table)) return res.status(400).send("Invalid table");

  if (table === "users" && req.session.user.role !== "admin") return res.status(403).send("Admin only");

  const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id DESC LIMIT 5000`).all();
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v) => {
    const s = (v === null || v === undefined) ? "" : String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [cols.join(",")].concat(rows.map(r => cols.map(c => esc(r[c])).join(","))).join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="${table}.csv"`);
  res.send(csv);
});

app.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}`);
});
