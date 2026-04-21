/**
 * MedTrack – Complete Backend Server
 * npm install && node server.js  →  http://localhost:3000
 */

const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = 3000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use(cors({ origin: true, credentials: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "medtrack-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 },
  }),
);

// ── DB Pool ───────────────────────────────────────────────────────────────────
const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root", // ← change
  password: process.env.DB_PASSWORD || "Hrudesh@179", // ← change
  database: process.env.DB_NAME || "medtrack",
  waitForConnections: true,
  connectionLimit: 10,
};

let db;
(async () => {
  try {
    db = await mysql.createPool(dbConfig);
    await db.query("SELECT 1");
    console.log("✅ MySQL connected");
  } catch (e) {
    console.error("❌ DB connection failed:", e.message);
    console.log("💡 Edit dbConfig in server.js, then restart.");
  }
})();

const requireAuth = (req, res, next) => {
  if (!req.session.userId)
    return res.status(401).json({ error: "Not authenticated" });
  next();
};

// ── AUTH ──────────────────────────────────────────────────────────────────────

/* Register */
app.post("/api/register", async (req, res) => {
  const { first_name, last_name, email, phone, age, role, password } = req.body;
  if (
    !first_name ||
    !last_name ||
    !email ||
    !phone ||
    !age ||
    !role ||
    !password
  )
    return res.status(400).json({ error: "All fields are required." });
  if (password.length < 8)
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters." });

  try {
    const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [
      email,
    ]);
    if (existing.length)
      return res.status(409).json({
        error: "account_exists",
        message:
          "⚠️ An account with this email already exists. Please sign in.",
      });

    const hash = await bcrypt.hash(password, 10);
    const [r] = await db.query(
      "INSERT INTO users (first_name,last_name,email,phone,age,role,password_hash) VALUES (?,?,?,?,?,?,?)",
      [first_name, last_name, email, phone, age, role, hash],
    );
    req.session.userId = r.insertId;
    req.session.userName = first_name;
    res.json({
      success: true,
      message: `🎉 Welcome to MedTrack, ${first_name}!`,
      userId: r.insertId,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error." });
  }
});

/* Login */
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: "Email and password are required." });
  try {
    const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [
      email,
    ]);
    if (!rows.length)
      return res
        .status(401)
        .json({ error: "No account found with this email." });
    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: "Incorrect password." });

    req.session.userId = user.id;
    req.session.userName = user.first_name;
    res.json({
      success: true,
      message: `Welcome back, ${user.first_name}!`,
      user: {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
        role: user.role,
      },
    });
  } catch (e) {
    res.status(500).json({ error: "Server error." });
  }
});

/* Logout */
app.post("/api/logout", (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

/* Me */
app.get("/api/me", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id,first_name,last_name,email,phone,age,role,blood_group,address,emergency_contact_name,emergency_contact_phone,created_at FROM users WHERE id=?",
      [req.session.userId],
    );
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

/* Update profile */
app.put("/api/profile", requireAuth, async (req, res) => {
  const {
    blood_group,
    address,
    emergency_contact_name,
    emergency_contact_phone,
  } = req.body;
  try {
    await db.query(
      "UPDATE users SET blood_group=?,address=?,emergency_contact_name=?,emergency_contact_phone=? WHERE id=?",
      [
        blood_group || null,
        address || null,
        emergency_contact_name || null,
        emergency_contact_phone || null,
        req.session.userId,
      ],
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

/* Change password */
app.put("/api/password", requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password || new_password.length < 8)
    return res.status(400).json({ error: "Invalid input." });
  try {
    const [rows] = await db.query(
      "SELECT password_hash FROM users WHERE id=?",
      [req.session.userId],
    );
    const match = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!match)
      return res.status(401).json({ error: "Current password is incorrect." });
    const hash = await bcrypt.hash(new_password, 10);
    await db.query("UPDATE users SET password_hash=? WHERE id=?", [
      hash,
      req.session.userId,
    ]);
    res.json({ success: true, message: "Password updated." });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── MEDICATIONS ───────────────────────────────────────────────────────────────
app.get("/api/medications", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM medications WHERE user_id=? AND is_active=1 ORDER BY created_at DESC",
      [req.session.userId],
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/medications", requireAuth, async (req, res) => {
  const {
    name,
    dosage,
    frequency,
    time_of_day,
    with_food,
    start_date,
    end_date,
    notes,
  } = req.body;
  if (!name || !dosage || !time_of_day || !start_date)
    return res
      .status(400)
      .json({ error: "Name, dosage, time, and start date are required." });
  try {
    const [r] = await db.query(
      "INSERT INTO medications (user_id,name,dosage,frequency,time_of_day,with_food,start_date,end_date,notes) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        req.session.userId,
        name,
        dosage,
        frequency || "Once daily",
        time_of_day,
        !!with_food,
        start_date,
        end_date || null,
        notes || null,
      ],
    );
    res.json({ success: true, id: r.insertId });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.delete("/api/medications/:id", requireAuth, async (req, res) => {
  try {
    await db.query(
      "UPDATE medications SET is_active=0 WHERE id=? AND user_id=?",
      [req.params.id, req.session.userId],
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/medications/:id/log", requireAuth, async (req, res) => {
  const { status } = req.body;
  try {
    await db.query(
      "INSERT INTO medication_logs (medication_id,user_id,status) VALUES (?,?,?)",
      [req.params.id, req.session.userId, status || "taken"],
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

/* Adherence stats */
app.get("/api/medications/stats", requireAuth, async (req, res) => {
  try {
    const [total] = await db.query(
      "SELECT COUNT(*) AS c FROM medications WHERE user_id=? AND is_active=1",
      [req.session.userId],
    );
    const [taken] = await db.query(
      "SELECT COUNT(*) AS c FROM medication_logs WHERE user_id=? AND status='taken' AND MONTH(taken_at)=MONTH(CURDATE())",
      [req.session.userId],
    );
    const [missed] = await db.query(
      "SELECT COUNT(*) AS c FROM medication_logs WHERE user_id=? AND status='missed' AND MONTH(taken_at)=MONTH(CURDATE())",
      [req.session.userId],
    );
    const t = taken[0].c + missed[0].c;
    const adherence = t > 0 ? Math.round((taken[0].c / t) * 100) : 0;
    res.json({ activeMeds: total[0].c, takenThisMonth: taken[0].c, adherence });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── REMINDERS ─────────────────────────────────────────────────────────────────
app.get("/api/reminders", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT r.*,m.name AS med_name FROM reminders r LEFT JOIN medications m ON r.medication_id=m.id WHERE r.user_id=? ORDER BY r.remind_at",
      [req.session.userId],
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/reminders", requireAuth, async (req, res) => {
  const { medication_id, title, remind_at, days_of_week } = req.body;
  if (!title || !remind_at)
    return res.status(400).json({ error: "Title and time required." });
  try {
    const [r] = await db.query(
      "INSERT INTO reminders (user_id,medication_id,title,remind_at,days_of_week) VALUES (?,?,?,?,?)",
      [
        req.session.userId,
        medication_id || null,
        title,
        remind_at,
        days_of_week || "1,2,3,4,5,6,7",
      ],
    );
    res.json({ success: true, id: r.insertId });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.delete("/api/reminders/:id", requireAuth, async (req, res) => {
  try {
    await db.query("DELETE FROM reminders WHERE id=? AND user_id=?", [
      req.params.id,
      req.session.userId,
    ]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.patch("/api/reminders/:id/toggle", requireAuth, async (req, res) => {
  try {
    await db.query(
      "UPDATE reminders SET is_active=NOT is_active WHERE id=? AND user_id=?",
      [req.params.id, req.session.userId],
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── PRESCRIPTIONS ─────────────────────────────────────────────────────────────
app.get("/api/prescriptions", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM prescriptions WHERE user_id=? ORDER BY issued_date DESC",
      [req.session.userId],
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/prescriptions", requireAuth, async (req, res) => {
  const { doctor_name, issued_date, notes, file_name } = req.body;
  if (!issued_date)
    return res.status(400).json({ error: "Issued date required." });
  try {
    const [r] = await db.query(
      "INSERT INTO prescriptions (user_id,doctor_name,issued_date,notes,file_name) VALUES (?,?,?,?,?)",
      [
        req.session.userId,
        doctor_name || null,
        issued_date,
        notes || null,
        file_name || null,
      ],
    );
    res.json({ success: true, id: r.insertId });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

app.delete("/api/prescriptions/:id", requireAuth, async (req, res) => {
  try {
    await db.query("DELETE FROM prescriptions WHERE id=? AND user_id=?", [
      req.params.id,
      req.session.userId,
    ]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── DRUG INTERACTIONS ─────────────────────────────────────────────────────────
app.post("/api/interactions/check", requireAuth, async (req, res) => {
  // Check interactions among the user's active medications vs DB reference table
  try {
    const [meds] = await db.query(
      "SELECT name FROM medications WHERE user_id=? AND is_active=1",
      [req.session.userId],
    );
    const names = meds.map((m) => m.name.toLowerCase());
    const [all] = await db.query("SELECT * FROM drug_interactions");
    const found = all.filter(
      (i) =>
        names.some((n) => n.includes(i.drug_a.toLowerCase())) &&
        names.some((n) => n.includes(i.drug_b.toLowerCase())),
    );
    res.json({ interactions: found, medicationNames: meds.map((m) => m.name) });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// Manual check (by drug names entered by user)
app.post("/api/interactions/manual", async (req, res) => {
  const { drugs } = req.body; // array of drug name strings
  if (!drugs || !drugs.length) return res.json({ interactions: [] });
  try {
    const [all] = await db.query("SELECT * FROM drug_interactions");
    const lower = drugs.map((d) => d.toLowerCase());
    const found = all.filter(
      (i) =>
        lower.some((n) => n.includes(i.drug_a.toLowerCase())) &&
        lower.some((n) => n.includes(i.drug_b.toLowerCase())),
    );
    res.json({ interactions: found });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── REPORTS ───────────────────────────────────────────────────────────────────
app.get("/api/reports/adherence", requireAuth, async (req, res) => {
  try {
    // Last 30 days daily log
    const [logs] = await db.query(
      `SELECT DATE(taken_at) AS day, status, COUNT(*) AS cnt
       FROM medication_logs
       WHERE user_id=? AND taken_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY day, status
       ORDER BY day`,
      [req.session.userId],
    );
    const [meds] = await db.query(
      "SELECT id,name,dosage,frequency FROM medications WHERE user_id=? AND is_active=1",
      [req.session.userId],
    );
    res.json({ logs, medications: meds });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── EMERGENCY ─────────────────────────────────────────────────────────────────
app.post("/api/emergency", async (req, res) => {
  const { request_type, location_lat, location_lng, address, notes } = req.body;
  try {
    const userId = req.session.userId || null;
    const [r] = await db.query(
      "INSERT INTO emergency_requests (user_id,request_type,location_lat,location_lng,address,notes,hospital_name,status) VALUES (?,?,?,?,?,?,?,?)",
      [
        userId,
        request_type || "ambulance",
        location_lat || null,
        location_lng || null,
        address || null,
        notes || null,
        "Ruby Hall Clinic, Pune",
        "dispatched",
      ],
    );
    res.json({
      success: true,
      requestId: r.insertId,
      message: "🚨 Emergency alert sent! Ambulance dispatched.",
      estimatedTime: "8–12 minutes",
      hospital: "Ruby Hall Clinic, Pune",
      contactNumber: "108",
    });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// ── Pages ─────────────────────────────────────────────────────────────────────
const pages = [
  "",
  "login",
  "register",
  "dashboard",
  "emergency",
  "profile",
  "medications",
  "reminders",
  "prescriptions",
  "interactions",
  "reports",
];
pages.forEach((p) => {
  app.get(p ? `/${p}` : "/", (req, res) =>
    res.sendFile(
      path.join(__dirname, "public", p ? `${p}.html` : "index.html"),
    ),
  );
});

app.listen(PORT, () => {
  console.log(`\n🚀  MedTrack running → http://localhost:${PORT}\n`);
  console.log(
    "  Pages: / /login /register /dashboard /medications /reminders /prescriptions /interactions /reports /emergency /profile",
  );
});
