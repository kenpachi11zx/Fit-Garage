import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'fitgarage.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initializeSchema(db);
  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Admin', 'Member')),
      full_name TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS member_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      member_code TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'Prefer not to say',
      address TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      account_type TEXT NOT NULL DEFAULT 'online' CHECK (account_type IN ('online', 'offline')),
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Pending Activation', 'Suspended', 'Inactive', 'Offline')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trainer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      specialization TEXT NOT NULL,
      qualifications TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 1,
      bio TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      availability_schedule TEXT NOT NULL DEFAULT 'Mon-Sat · 06:00 - 20:00',
      is_available INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS membership_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      duration_days INTEGER NOT NULL CHECK (duration_days > 0),
      price REAL NOT NULL CHECK (price >= 0),
      features_json TEXT NOT NULL DEFAULT '[]',
      is_public INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS member_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
      start_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Active', 'Expired', 'Suspended', 'Pending')),
      auto_renew INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      subscription_id INTEGER REFERENCES member_subscriptions(id) ON DELETE SET NULL,
      plan_id INTEGER REFERENCES membership_plans(id) ON DELETE SET NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      method TEXT NOT NULL CHECK (method IN ('Cash', 'UPI', 'Online')),
      status TEXT NOT NULL CHECK (status IN ('Completed', 'Pending', 'Failed')),
      transaction_ref TEXT NOT NULL UNIQUE,
      receipt_number TEXT NOT NULL UNIQUE,
      notes TEXT NOT NULL DEFAULT '',
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      verified_by_server INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      check_in_at TEXT NOT NULL,
      check_out_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workout_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      goal TEXT NOT NULL DEFAULT 'Strength & Hypertrophy',
      difficulty TEXT NOT NULL DEFAULT 'Intermediate',
      duration_weeks INTEGER NOT NULL DEFAULT 8,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      muscle_group TEXT NOT NULL,
      equipment TEXT NOT NULL DEFAULT 'Barbell',
      instructions TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS workout_exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workout_plan_id INTEGER NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      day_of_week TEXT NOT NULL DEFAULT 'Monday',
      sets INTEGER NOT NULL DEFAULT 3,
      reps TEXT NOT NULL DEFAULT '8-10',
      rest_seconds INTEGER NOT NULL DEFAULT 90,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS member_workout_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      workout_plan_id INTEGER NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS trainer_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      trainer_id INTEGER NOT NULL REFERENCES trainer_profiles(id) ON DELETE CASCADE,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS gallery_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Facility',
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      quote TEXT NOT NULL,
      metric_highlight TEXT NOT NULL DEFAULT '',
      before_image_url TEXT NOT NULL DEFAULT '',
      after_image_url TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL,
      poster_url TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT 'Membership Enquiry',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Reviewed', 'Resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gym_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS member_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES member_profiles(id) ON DELETE CASCADE,
      invite_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'Unused' CHECK (status IN ('Unused', 'Used', 'Revoked')),
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe table migration to allow 'Pending Activation', 'Offline', and account_type on member_profiles
  const mpTable = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'member_profiles'`)
    .get() as { sql: string } | undefined;
  const mpCols = db.prepare('PRAGMA table_info(member_profiles)').all() as Array<{ name: string }>;
  const hasAccountType = mpCols.some((c) => c.name === 'account_type');
  if (
    mpTable &&
    (!mpTable.sql.includes("'Pending Activation'") ||
      !mpTable.sql.includes("'Offline'") ||
      !hasAccountType)
  ) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      BEGIN TRANSACTION;
      CREATE TABLE member_profiles_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        member_code TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL DEFAULT '',
        date_of_birth TEXT NOT NULL DEFAULT '',
        gender TEXT NOT NULL DEFAULT 'Prefer not to say',
        address TEXT NOT NULL DEFAULT '',
        photo_url TEXT NOT NULL DEFAULT '',
        emergency_contact TEXT NOT NULL DEFAULT '',
        account_type TEXT NOT NULL DEFAULT 'online' CHECK (account_type IN ('online', 'offline')),
        status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Pending Activation', 'Suspended', 'Inactive', 'Offline')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO member_profiles_new (
        id, user_id, member_code, phone, date_of_birth, gender, address, photo_url, emergency_contact, account_type, status, created_at, updated_at
      )
      SELECT id, user_id, member_code, phone, date_of_birth, gender, address, photo_url, emergency_contact,
             ${hasAccountType ? 'account_type' : "'online'"},
             status, created_at, updated_at
      FROM member_profiles;
      DROP TABLE member_profiles;
      ALTER TABLE member_profiles_new RENAME TO member_profiles;
      COMMIT;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Safe column migration for existing Fit Garage SQLite databases
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('email_verified')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`);
  }
  if (!userColNames.has('email_verified_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_verified_at TEXT`);
  }

  const testimonialCols = db.prepare('PRAGMA table_info(testimonials)').all() as Array<{
    name: string;
  }>;
  const colNames = new Set(testimonialCols.map((c) => c.name));
  if (!colNames.has('before_image_url')) {
    db.exec(`ALTER TABLE testimonials ADD COLUMN before_image_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.has('after_image_url')) {
    db.exec(`ALTER TABLE testimonials ADD COLUMN after_image_url TEXT NOT NULL DEFAULT ''`);
  }
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUniqueInviteCode(db: DatabaseSync): string {
  const existsStmt = db.prepare('SELECT id FROM member_invites WHERE invite_code = ?');
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += INVITE_ALPHABET[crypto.randomInt(0, INVITE_ALPHABET.length)];
    }
    const candidate = `FG-${suffix}`;
    if (!existsStmt.get(candidate)) {
      return candidate;
    }
  }
  return `FG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function syncExpiredSubscriptions(db: DatabaseSync): void {
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    `UPDATE member_subscriptions
     SET status = 'Expired', updated_at = datetime('now')
     WHERE status = 'Active' AND date(expiry_date) < date(?)`
  ).run(today);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function isPtPlanName(planName: string): boolean {
  const lower = String(planName ?? '').toLowerCase();
  return /\bpt\b/.test(lower) || lower.includes('personal training');
}

export function syncTrainerForPlan(
  db: DatabaseSync,
  memberId: number,
  planName: string
): void {
  db.prepare(`UPDATE trainer_assignments SET is_active = 0 WHERE member_id = ?`).run(memberId);

  if (!isPtPlanName(planName)) {
    return;
  }

  const lowerPlan = planName.toLowerCase();
  const trainers = db
    .prepare('SELECT id, full_name FROM trainer_profiles ORDER BY id ASC')
    .all() as Array<{ id: number; full_name: string }>;

  const matched = trainers.find((t) => {
    const clean = t.full_name.trim().toLowerCase();
    return clean && lowerPlan.includes(clean);
  });

  if (matched) {
    db.prepare(
      `INSERT INTO trainer_assignments (member_id, trainer_id, notes, is_active) VALUES (?, ?, ?, 1)`
    ).run(memberId, matched.id, `${planName} coaching`);
  }
}
