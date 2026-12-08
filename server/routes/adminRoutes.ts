import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { addDaysToIsoDate, getDb, syncExpiredSubscriptions, syncTrainerForPlan } from '../db.ts';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  sha256Hex,
  type AuthenticatedRequest,
} from '../auth.ts';
import {
  generateReceiptNumber,
  generateTransactionRef,
  isValidEmail,
  sanitizeImageInput,
  sanitizeVideoInput,
  saveUploadedVideoBuffer,
} from '../utils.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

// 1. Dashboard Analytics (Real SQL aggregates)
adminRouter.get('/dashboard', (_req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const totalMembers = (
    db.prepare('SELECT COUNT(*) as c FROM member_profiles').get() as { c: number }
  ).c;

  const activeMemberships = (
    db
      .prepare(`SELECT COUNT(*) as c FROM member_subscriptions WHERE status = 'Active'`)
      .get() as { c: number }
  ).c;

  const expiredMemberships = (
    db
      .prepare(`SELECT COUNT(*) as c FROM member_subscriptions WHERE status = 'Expired'`)
      .get() as { c: number }
  ).c;

  const totalTrainers = (
    db.prepare('SELECT COUNT(*) as c FROM trainer_profiles').get() as { c: number }
  ).c;

  const monthlyRevenue = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM payments
         WHERE status = 'Completed' AND strftime('%Y-%m', paid_at) = ?`
      )
      .get(currentMonth) as { total: number }
  ).total;

  const yearlyRevenue = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM payments
         WHERE status = 'Completed' AND strftime('%Y', paid_at) = ?`
      )
      .get(currentYear) as { total: number }
  ).total;

  const todayAttendance = (
    db
      .prepare(`SELECT COUNT(*) as c FROM attendance_records WHERE attendance_date = ?`)
      .get(today) as { c: number }
  ).c;

  const currentlyCheckedIn = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM attendance_records WHERE attendance_date = ? AND check_out_at IS NULL`
      )
      .get(today) as { c: number }
  ).c;

  const newEnquiriesCount = (
    db.prepare(`SELECT COUNT(*) as c FROM contact_enquiries WHERE status = 'New'`).get() as {
      c: number;
    }
  ).c;

  // Last 6 months revenue trend
  const revenueByMonth: Array<{ month: string; label: string; total: number }> = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const ym = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    const row = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM payments
         WHERE status = 'Completed' AND strftime('%Y-%m', paid_at) = ?`
      )
      .get(ym) as { total: number };
    revenueByMonth.push({ month: ym, label, total: row.total });
  }

  const membershipByPlan = db
    .prepare(
      `SELECT mp.name as plan_name,
              SUM(CASE WHEN ms.status = 'Active' THEN 1 ELSE 0 END) as active_count,
              SUM(CASE WHEN ms.status = 'Expired' THEN 1 ELSE 0 END) as expired_count
       FROM membership_plans mp
       LEFT JOIN member_subscriptions ms ON ms.plan_id = mp.id
       GROUP BY mp.id
       ORDER BY active_count DESC`
    )
    .all();

  const recentRegistrations = db
    .prepare(
      `SELECT m.id, m.member_code, u.full_name, u.email, m.phone, m.status, m.created_at
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       ORDER BY m.created_at DESC
       LIMIT 5`
    )
    .all();

  const recentPayments = db
    .prepare(
      `SELECT p.id, p.amount, p.method, p.status, p.receipt_number, p.paid_at,
              u.full_name as member_name, m.member_code, mp.name as plan_name
       FROM payments p
       JOIN member_profiles m ON m.id = p.member_id
       JOIN users u ON u.id = m.user_id
       LEFT JOIN membership_plans mp ON mp.id = p.plan_id
       ORDER BY p.paid_at DESC
       LIMIT 5`
    )
    .all();

  res.json({
    metrics: {
      totalMembers,
      activeMemberships,
      expiredMemberships,
      totalTrainers,
      monthlyRevenue,
      yearlyRevenue,
      todayAttendance,
      currentlyCheckedIn,
      newEnquiriesCount,
    },
    revenueByMonth,
    membershipByPlan,
    recentRegistrations,
    recentPayments,
  });
});

// 2. Member Management
adminRouter.get('/members', (req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);

  const q = String(req.query.q ?? '').trim().toLowerCase();
  const status = String(req.query.status ?? 'All');
  const subStatus = String(req.query.subStatus ?? 'All');
  const trainerFilter = String(req.query.trainerFilter ?? 'All');
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10)));
  const sortBy = String(req.query.sortBy ?? 'created_at');
  const sortDir = String(req.query.sortDir ?? 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const allowedSorts: Record<string, string> = {
    created_at: 'm.created_at',
    full_name: 'u.full_name',
    member_code: 'm.member_code',
    status: 'm.status',
  };
  const orderCol = allowedSorts[sortBy] ?? 'm.created_at';

  const rows = db
    .prepare(
      `SELECT m.id, m.user_id, m.member_code, u.full_name, u.email, m.phone,
              m.date_of_birth, m.gender, m.address, m.photo_url, m.status, m.created_at,
              (SELECT ms.status FROM member_subscriptions ms WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as subscription_status,
              (SELECT ms.expiry_date FROM member_subscriptions ms WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as expiry_date,
              (SELECT mp.name FROM member_subscriptions ms JOIN membership_plans mp ON mp.id = ms.plan_id WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as plan_name,
              (SELECT tp.id FROM trainer_assignments ta JOIN trainer_profiles tp ON tp.id = ta.trainer_id WHERE ta.member_id = m.id AND ta.is_active = 1 ORDER BY ta.id DESC LIMIT 1) as trainer_id,
              (SELECT tp.full_name FROM trainer_assignments ta JOIN trainer_profiles tp ON tp.id = ta.trainer_id WHERE ta.member_id = m.id AND ta.is_active = 1 ORDER BY ta.id DESC LIMIT 1) as trainer_name
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       ORDER BY ${orderCol} ${sortDir}`
    )
    .all() as any[];

  const filtered = rows.filter((r) => {
    const matchesQ =
      !q ||
      r.full_name.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q) ||
      r.member_code.toLowerCase().includes(q) ||
      r.phone.toLowerCase().includes(q);
    const matchesStatus = status === 'All' || r.status === status;
    const effectiveSub = r.subscription_status || 'None';
    const matchesSub = subStatus === 'All' || effectiveSub === subStatus;
    const matchesTrainer =
      trainerFilter === 'All' ||
      (trainerFilter === 'WithPT' && Boolean(r.trainer_id)) ||
      (trainerFilter === 'NoPT' && !r.trainer_id) ||
      String(r.trainer_id ?? '') === trainerFilter;
    return matchesQ && matchesStatus && matchesSub && matchesTrainer;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const items = filtered.slice((page - 1) * limit, page * limit);

  res.json({ items, total, page, limit, totalPages });
});

adminRouter.get('/members/:id', (req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);
  const memberId = Number(req.params.id);

  const member = db
    .prepare(
      `SELECT m.*, u.full_name, u.email
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId);

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const subscriptions = db
    .prepare(
      `SELECT ms.*, mp.name as plan_name, mp.duration_days, mp.price
       FROM member_subscriptions ms
       JOIN membership_plans mp ON mp.id = ms.plan_id
       WHERE ms.member_id = ?
       ORDER BY ms.id DESC`
    )
    .all(memberId);

  const payments = db
    .prepare(
      `SELECT p.*, mp.name as plan_name
       FROM payments p
       LEFT JOIN membership_plans mp ON mp.id = p.plan_id
       WHERE p.member_id = ?
       ORDER BY p.paid_at DESC`
    )
    .all(memberId);

  const attendance = db
    .prepare(
      `SELECT * FROM attendance_records WHERE member_id = ? ORDER BY attendance_date DESC, check_in_at DESC LIMIT 30`
    )
    .all(memberId);

  const assignedTrainer = db
    .prepare(
      `SELECT ta.id as assignment_id, ta.assigned_at, tp.*
       FROM trainer_assignments ta
       JOIN trainer_profiles tp ON tp.id = ta.trainer_id
       WHERE ta.member_id = ? AND ta.is_active = 1
       ORDER BY ta.id DESC LIMIT 1`
    )
    .get(memberId);

  const assignedWorkouts = db
    .prepare(
      `SELECT mwa.id as assignment_id, mwa.assigned_at, mwa.notes, wp.*
       FROM member_workout_assignments mwa
       JOIN workout_plans wp ON wp.id = mwa.workout_plan_id
       WHERE mwa.member_id = ? AND mwa.is_active = 1
       ORDER BY mwa.id DESC`
    )
    .all(memberId);

  res.json({ member, subscriptions, payments, attendance, assignedTrainer, assignedWorkouts });
});

adminRouter.post('/members', (req, res) => {
  const {
    fullName,
    email,
    password,
    phone,
    dateOfBirth,
    gender,
    address,
    emergencyContact,
    status,
    planId,
    paymentMethod,
  } = req.body ?? {};

  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPass = String(password ?? '');

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }
  if (rawPass.length < 8) {
    res.status(400).json({ error: 'Initial member password must be at least 8 characters.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }

  const userRes = db
    .prepare(`INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'Member', ?)`)
    .run(cleanEmail, hashPassword(rawPass), cleanName);
  const userId = Number(userRes.lastInsertRowid);
  const memberCode = `FG-${1000 + userId}`;

  const allowedStatus = ['Active', 'Suspended', 'Inactive'].includes(status) ? status : 'Active';
  const profileRes = db
    .prepare(
      `INSERT INTO member_profiles (user_id, member_code, phone, date_of_birth, gender, address, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      memberCode,
      String(phone ?? '').trim(),
      String(dateOfBirth ?? '').trim(),
      String(gender ?? 'Prefer not to say').trim(),
      String(address ?? '').trim(),
      String(emergencyContact ?? '').trim(),
      allowedStatus
    );
  const memberId = Number(profileRes.lastInsertRowid);

  if (planId) {
    const plan = db
      .prepare('SELECT * FROM membership_plans WHERE id = ?')
      .get(Number(planId)) as { id: number; duration_days: number; price: number; name: string } | undefined;
    if (plan) {
      const startDate = new Date().toISOString().slice(0, 10);
      const expiryDate = addDaysToIsoDate(startDate, plan.duration_days);
      const subRes = db
        .prepare(
          `INSERT INTO member_subscriptions (member_id, plan_id, start_date, expiry_date, status)
           VALUES (?, ?, ?, ?, 'Active')`
        )
        .run(memberId, plan.id, startDate, expiryDate);
      const method = ['Cash', 'UPI', 'Online'].includes(paymentMethod) ? paymentMethod : 'Cash';
      db.prepare(
        `INSERT INTO payments (member_id, subscription_id, plan_id, amount, method, status, transaction_ref, receipt_number, notes, verified_by_server)
         VALUES (?, ?, ?, ?, ?, 'Completed', ?, ?, ?, 1)`
      ).run(
        memberId,
        Number(subRes.lastInsertRowid),
        plan.id,
        plan.price,
        method,
        generateTransactionRef(),
        generateReceiptNumber(),
        `${plan.name} enrollment by Admin`
      );
      syncTrainerForPlan(db, memberId, plan.name);
    }
  }

  res.status(201).json({ id: memberId, memberCode, message: 'Member created successfully.' });
});

adminRouter.put('/members/:id', (req, res) => {
  const memberId = Number(req.params.id);
  const { fullName, email, phone, dateOfBirth, gender, address, emergencyContact } = req.body ?? {};

  const db = getDb();
  const existing = db
    .prepare('SELECT m.id, m.user_id FROM member_profiles m WHERE m.id = ?')
    .get(memberId) as { id: number; user_id: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  if (cleanName.length < 2 || !isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Valid name and email are required.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
    .get(cleanEmail, existing.user_id);
  if (dup) {
    res.status(409).json({ error: 'Another account already uses this email.' });
    return;
  }

  db.prepare(`UPDATE users SET full_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?`).run(
    cleanName,
    cleanEmail,
    existing.user_id
  );
  db.prepare(
    `UPDATE member_profiles
     SET phone = ?, date_of_birth = ?, gender = ?, address = ?, emergency_contact = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(phone ?? '').trim(),
    String(dateOfBirth ?? '').trim(),
    String(gender ?? 'Prefer not to say').trim(),
    String(address ?? '').trim(),
    String(emergencyContact ?? '').trim(),
    memberId
  );

  res.json({ message: 'Member details updated.' });
});

adminRouter.patch('/members/:id/status', (req, res) => {
  const memberId = Number(req.params.id);
  const nextStatus = String(req.body?.status ?? '');
  if (!['Active', 'Suspended', 'Inactive'].includes(nextStatus)) {
    res.status(400).json({ error: 'Status must be Active, Suspended, or Inactive.' });
    return;
  }

  const db = getDb();
  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(memberId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  db.prepare(`UPDATE member_profiles SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    nextStatus,
    memberId
  );

  if (nextStatus === 'Suspended' || nextStatus === 'Inactive') {
    db.prepare(
      `UPDATE member_subscriptions SET status = 'Suspended', updated_at = datetime('now')
       WHERE member_id = ? AND status = 'Active'`
    ).run(memberId);
  } else if (nextStatus === 'Active') {
    const today = new Date().toISOString().slice(0, 10);
    db.prepare(
      `UPDATE member_subscriptions SET status = 'Active', updated_at = datetime('now')
       WHERE member_id = ? AND status = 'Suspended' AND date(expiry_date) >= date(?)`
    ).run(memberId, today);
  }

  res.json({ message: `Member status updated to ${nextStatus}.` });
});

adminRouter.delete('/members/:id', (req, res) => {
  const memberId = Number(req.params.id);
  const db = getDb();
  const row = db
    .prepare('SELECT user_id FROM member_profiles WHERE id = ?')
    .get(memberId) as { user_id: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(row.user_id);
  res.json({ message: 'Member deleted permanently.' });
});

adminRouter.post('/members/:id/reset-token', (req, res) => {
  const memberId = Number(req.params.id);
  const db = getDb();
  const row = db
    .prepare('SELECT user_id FROM member_profiles WHERE id = ?')
    .get(memberId) as { user_id: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const rawToken = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
  ).run(row.user_id, sha256Hex(rawToken), expiresAt);

  res.json({
    resetToken: rawToken,
    expiresAt,
    message: 'One-time password reset token generated (valid for 30 minutes).',
  });
});

// 3. Membership Plans & Subscriptions
adminRouter.get('/plans', (_req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);
  const plans = db
    .prepare(
      `SELECT mp.*,
              (SELECT COUNT(*) FROM member_subscriptions ms WHERE ms.plan_id = mp.id AND ms.status = 'Active') as active_subscribers
       FROM membership_plans mp
       ORDER BY mp.price ASC`
    )
    .all()
    .map((p: any) => ({
      ...p,
      features: JSON.parse(p.features_json || '[]'),
    }));
  res.json({ plans });
});

adminRouter.post('/plans', (req, res) => {
  const { name, tagline, durationDays, price, features, isPublic, isActive } = req.body ?? {};
  const cleanName = String(name ?? '').trim();
  const dur = Number(durationDays);
  const numPrice = Number(price);

  if (cleanName.length < 2 || !Number.isFinite(dur) || dur <= 0 || !Number.isFinite(numPrice) || numPrice < 0) {
    res.status(400).json({ error: 'Valid plan name, duration (days > 0), and price (>= 0) are required.' });
    return;
  }

  const featureList = Array.isArray(features)
    ? features.map((f) => String(f).trim()).filter(Boolean)
    : String(features ?? '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO membership_plans (name, tagline, duration_days, price, features_json, is_public, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanName,
      String(tagline ?? '').trim(),
      Math.round(dur),
      numPrice,
      JSON.stringify(featureList),
      isPublic ? 1 : 0,
      isActive === false ? 0 : 1
    );

  res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Membership plan created.' });
});

adminRouter.put('/plans/:id', (req, res) => {
  const planId = Number(req.params.id);
  const { name, tagline, durationDays, price, features, isPublic, isActive } = req.body ?? {};
  const cleanName = String(name ?? '').trim();
  const dur = Number(durationDays);
  const numPrice = Number(price);

  if (cleanName.length < 2 || !Number.isFinite(dur) || dur <= 0 || !Number.isFinite(numPrice) || numPrice < 0) {
    res.status(400).json({ error: 'Valid plan name, duration, and price are required.' });
    return;
  }

  const featureList = Array.isArray(features)
    ? features.map((f) => String(f).trim()).filter(Boolean)
    : String(features ?? '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  const db = getDb();
  db.prepare(
    `UPDATE membership_plans
     SET name = ?, tagline = ?, duration_days = ?, price = ?, features_json = ?, is_public = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    cleanName,
    String(tagline ?? '').trim(),
    Math.round(dur),
    numPrice,
    JSON.stringify(featureList),
    isPublic ? 1 : 0,
    isActive === false ? 0 : 1,
    planId
  );

  res.json({ message: 'Membership plan updated.' });
});

adminRouter.delete('/plans/:id', (req, res) => {
  const planId = Number(req.params.id);
  const db = getDb();
  const usage = (
    db.prepare('SELECT COUNT(*) as c FROM member_subscriptions WHERE plan_id = ?').get(planId) as {
      c: number;
    }
  ).c;
  if (usage > 0) {
    res.status(409).json({
      error: 'Cannot delete a plan assigned to existing member subscriptions. Deactivate it instead.',
    });
    return;
  }
  db.prepare('DELETE FROM membership_plans WHERE id = ?').run(planId);
  res.json({ message: 'Membership plan deleted.' });
});

adminRouter.post('/subscriptions/assign', (req, res) => {
  const { memberId, planId, startDate, paymentMethod, paymentStatus, notes } = req.body ?? {};
  const mId = Number(memberId);
  const pId = Number(planId);

  const db = getDb();
  syncExpiredSubscriptions(db);

  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(mId);
  const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(pId) as
    | { id: number; name: string; duration_days: number; price: number }
    | undefined;

  if (!member || !plan) {
    res.status(404).json({ error: 'Member or membership plan not found.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const effectiveStart =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(startDate)) ? String(startDate) : today;
  const expiryDate = addDaysToIsoDate(effectiveStart, plan.duration_days);

  const pStatus = ['Completed', 'Pending'].includes(paymentStatus) ? paymentStatus : 'Completed';
  const method = ['Cash', 'UPI', 'Online'].includes(paymentMethod) ? paymentMethod : 'Cash';
  const subStatus = pStatus === 'Completed' ? (expiryDate < today ? 'Expired' : 'Active') : 'Pending';

  // Expire or close previous active subscriptions only if activating immediately
  if (subStatus === 'Active') {
    db.prepare(
      `UPDATE member_subscriptions SET status = 'Expired', updated_at = datetime('now')
       WHERE member_id = ? AND status = 'Active'`
    ).run(mId);
  }

  const subRes = db
    .prepare(
      `INSERT INTO member_subscriptions (member_id, plan_id, start_date, expiry_date, status)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(mId, pId, effectiveStart, expiryDate, subStatus);
  const subscriptionId = Number(subRes.lastInsertRowid);

  const payRes = db
    .prepare(
      `INSERT INTO payments (member_id, subscription_id, plan_id, amount, method, status, transaction_ref, receipt_number, notes, verified_by_server)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      mId,
      subscriptionId,
      pId,
      plan.price,
      method,
      pStatus,
      generateTransactionRef(),
      generateReceiptNumber(),
      String(notes ?? `${plan.name} assigned by Admin`).trim(),
      pStatus === 'Completed' ? 1 : 0
    );

  if (subStatus === 'Active') {
    db.prepare(`UPDATE member_profiles SET status = 'Active', updated_at = datetime('now') WHERE id = ?`).run(
      mId
    );
    syncTrainerForPlan(db, mId, plan.name);
  }

  res.status(201).json({
    subscriptionId,
    paymentId: Number(payRes.lastInsertRowid),
    expiryDate,
    message:
      pStatus === 'Completed'
        ? `Membership activated through ${expiryDate}.`
        : 'Subscription created as Pending until payment verification.',
  });
});

// 4. Trainer Management
adminRouter.get('/trainers', (_req, res) => {
  const db = getDb();
  const trainers = db
    .prepare(
      `SELECT tp.*,
              (SELECT COUNT(*) FROM trainer_assignments ta WHERE ta.trainer_id = tp.id AND ta.is_active = 1) as assigned_members_count
       FROM trainer_profiles tp
       ORDER BY tp.id DESC`
    )
    .all();
  res.json({ trainers });
});

adminRouter.post('/trainers', (req, res) => {
  const {
    fullName,
    specialization,
    qualifications,
    experienceYears,
    bio,
    photoUrl,
    availabilitySchedule,
    isAvailable,
    isFeatured,
  } = req.body ?? {};

  const cleanName = String(fullName ?? '').trim();
  const cleanSpec = String(specialization ?? '').trim();
  const cleanQual = String(qualifications ?? '').trim();
  if (cleanName.length < 2 || !cleanSpec || !cleanQual) {
    res.status(400).json({ error: 'Trainer name, specialization, and qualifications are required.' });
    return;
  }

  let safePhoto = '';
  try {
    safePhoto = sanitizeImageInput(photoUrl);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid image upload.' });
    return;
  }

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO trainer_profiles (full_name, specialization, qualifications, experience_years, bio, photo_url, availability_schedule, is_available, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanName,
      cleanSpec,
      cleanQual,
      Math.max(0, Number(experienceYears ?? 1)),
      String(bio ?? '').trim(),
      safePhoto,
      String(availabilitySchedule ?? 'Mon-Sat · 06:00 - 20:00').trim(),
      isAvailable === false ? 0 : 1,
      isFeatured === false ? 0 : 1
    );

  res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Trainer added successfully.' });
});

adminRouter.put('/trainers/:id', (req, res) => {
  const trainerId = Number(req.params.id);
  const {
    fullName,
    specialization,
    qualifications,
    experienceYears,
    bio,
    photoUrl,
    availabilitySchedule,
    isAvailable,
    isFeatured,
  } = req.body ?? {};

  const db = getDb();
  const existing = db.prepare('SELECT photo_url FROM trainer_profiles WHERE id = ?').get(trainerId) as
    | { photo_url: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Trainer not found.' });
    return;
  }

  let safePhoto = existing.photo_url;
  if (photoUrl !== undefined) {
    try {
      safePhoto = sanitizeImageInput(photoUrl);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid image upload.' });
      return;
    }
  }

  db.prepare(
    `UPDATE trainer_profiles
     SET full_name = ?, specialization = ?, qualifications = ?, experience_years = ?, bio = ?, photo_url = ?, availability_schedule = ?, is_available = ?, is_featured = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(fullName ?? '').trim(),
    String(specialization ?? '').trim(),
    String(qualifications ?? '').trim(),
    Math.max(0, Number(experienceYears ?? 1)),
    String(bio ?? '').trim(),
    safePhoto,
    String(availabilitySchedule ?? '').trim(),
    isAvailable ? 1 : 0,
    isFeatured ? 1 : 0,
    trainerId
  );

  res.json({ message: 'Trainer profile updated.' });
});

adminRouter.delete('/trainers/:id', (req, res) => {
  const trainerId = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM trainer_profiles WHERE id = ?').run(trainerId);
  res.json({ message: 'Trainer removed.' });
});

adminRouter.post('/trainers/assign', (req, res) => {
  const memberId = Number(req.body?.memberId);
  const rawTrainerId = req.body?.trainerId;
  const trainerId = rawTrainerId ? Number(rawTrainerId) : 0;
  const notes = String(req.body?.notes ?? '').trim();

  const db = getDb();
  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(memberId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  if (!trainerId || trainerId <= 0) {
    db.prepare(`UPDATE trainer_assignments SET is_active = 0 WHERE member_id = ?`).run(memberId);
    res.json({ message: 'Personal trainer removed (No PT).' });
    return;
  }

  const trainer = db.prepare('SELECT id FROM trainer_profiles WHERE id = ?').get(trainerId);
  if (!trainer) {
    res.status(404).json({ error: 'Trainer not found.' });
    return;
  }

  db.prepare(`UPDATE trainer_assignments SET is_active = 0 WHERE member_id = ?`).run(memberId);
  db.prepare(
    `INSERT INTO trainer_assignments (member_id, trainer_id, notes, is_active) VALUES (?, ?, ?, 1)`
  ).run(memberId, trainerId, notes);

  res.json({ message: 'Trainer assigned to member.' });
});

// 5. Payment Management
adminRouter.get('/payments', (req, res) => {
  const db = getDb();
  const method = String(req.query.method ?? 'All');
  const status = String(req.query.status ?? 'All');
  const q = String(req.query.q ?? '').trim().toLowerCase();

  const rows = db
    .prepare(
      `SELECT p.*, u.full_name as member_name, m.member_code, mp.name as plan_name
       FROM payments p
       JOIN member_profiles m ON m.id = p.member_id
       JOIN users u ON u.id = m.user_id
       LEFT JOIN membership_plans mp ON mp.id = p.plan_id
       ORDER BY p.paid_at DESC`
    )
    .all() as any[];

  const filtered = rows.filter((r) => {
    const matchMethod = method === 'All' || r.method === method;
    const matchStatus = status === 'All' || r.status === status;
    const matchQ =
      !q ||
      r.member_name.toLowerCase().includes(q) ||
      r.member_code.toLowerCase().includes(q) ||
      r.receipt_number.toLowerCase().includes(q) ||
      r.transaction_ref.toLowerCase().includes(q);
    return matchMethod && matchStatus && matchQ;
  });

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const monthlyTotal = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'Completed' AND strftime('%Y-%m', paid_at) = ?`
      )
      .get(currentMonth) as { total: number }
  ).total;
  const yearlyTotal = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'Completed' AND strftime('%Y', paid_at) = ?`
      )
      .get(currentYear) as { total: number }
  ).total;
  const pendingTotal = (
    db
      .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'Pending'`)
      .get() as { total: number }
  ).total;

  res.json({ payments: filtered, summary: { monthlyTotal, yearlyTotal, pendingTotal } });
});

adminRouter.post('/payments', (req, res) => {
  const { memberId, planId, amount, method, status, notes, transactionRef } = req.body ?? {};
  const mId = Number(memberId);
  const numAmount = Number(amount);

  if (!mId || !Number.isFinite(numAmount) || numAmount < 0) {
    res.status(400).json({ error: 'Valid member and non-negative amount are required.' });
    return;
  }

  const db = getDb();
  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(mId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const safeMethod = ['Cash', 'UPI', 'Online'].includes(method) ? method : 'Cash';
  const safeStatus = ['Completed', 'Pending', 'Failed'].includes(status) ? status : 'Completed';
  const pId = planId ? Number(planId) : null;
  let subscriptionId: number | null = null;

  if (pId) {
    const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(pId) as
      | { id: number; name: string; duration_days: number }
      | undefined;
    if (plan) {
      const startDate = new Date().toISOString().slice(0, 10);
      const expiryDate = addDaysToIsoDate(startDate, plan.duration_days);
      const subStatus = safeStatus === 'Completed' ? 'Active' : 'Pending';
      if (subStatus === 'Active') {
        db.prepare(
          `UPDATE member_subscriptions SET status = 'Expired', updated_at = datetime('now') WHERE member_id = ? AND status = 'Active'`
        ).run(mId);
      }
      const subRes = db
        .prepare(
          `INSERT INTO member_subscriptions (member_id, plan_id, start_date, expiry_date, status) VALUES (?, ?, ?, ?, ?)`
        )
        .run(mId, plan.id, startDate, expiryDate, subStatus);
      subscriptionId = Number(subRes.lastInsertRowid);
      if (subStatus === 'Active') {
        syncTrainerForPlan(db, mId, plan.name);
      }
    }
  }

  const ref = String(transactionRef ?? '').trim() || generateTransactionRef();
  const payRes = db
    .prepare(
      `INSERT INTO payments (member_id, subscription_id, plan_id, amount, method, status, transaction_ref, receipt_number, notes, verified_by_server)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      mId,
      subscriptionId,
      pId,
      numAmount,
      safeMethod,
      safeStatus,
      ref,
      generateReceiptNumber(),
      String(notes ?? '').trim(),
      safeStatus === 'Completed' ? 1 : 0
    );

  res.status(201).json({ id: Number(payRes.lastInsertRowid), message: 'Payment recorded.' });
});

adminRouter.post('/payments/:id/verify', (req, res) => {
  const paymentId = Number(req.params.id);
  const db = getDb();

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as any;
  if (!payment) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }

  db.prepare(
    `UPDATE payments SET status = 'Completed', verified_by_server = 1, paid_at = datetime('now') WHERE id = ?`
  ).run(paymentId);

  if (payment.subscription_id) {
    const sub = db
      .prepare(
        `SELECT ms.*, mp.duration_days, mp.name as plan_name
         FROM member_subscriptions ms
         JOIN membership_plans mp ON mp.id = ms.plan_id
         WHERE ms.id = ?`
      )
      .get(payment.subscription_id) as any;
    if (sub) {
      const today = new Date().toISOString().slice(0, 10);
      const expiryDate = addDaysToIsoDate(today, sub.duration_days);
      db.prepare(
        `UPDATE member_subscriptions SET status = 'Expired', updated_at = datetime('now')
         WHERE member_id = ? AND status = 'Active' AND id != ?`
      ).run(payment.member_id, sub.id);
      db.prepare(
        `UPDATE member_subscriptions SET status = 'Active', start_date = ?, expiry_date = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(today, expiryDate, sub.id);
      syncTrainerForPlan(db, payment.member_id, sub.plan_name);
    }
  }

  res.json({ message: 'Payment verified on server and linked membership activated.' });
});

// 6. Attendance Management
adminRouter.get('/attendance', (req, res) => {
  const db = getDb();
  const date = String(req.query.date ?? '').trim();
  const memberId = req.query.memberId ? Number(req.query.memberId) : null;
  const q = String(req.query.q ?? '').trim().toLowerCase();

  let sql = `
    SELECT a.*, u.full_name as member_name, m.member_code
    FROM attendance_records a
    JOIN member_profiles m ON m.id = a.member_id
    JOIN users u ON u.id = m.user_id
    WHERE 1 = 1
  `;
  const params: Array<string | number> = [];

  if (date) {
    sql += ` AND a.attendance_date = ?`;
    params.push(date);
  }
  if (memberId) {
    sql += ` AND a.member_id = ?`;
    params.push(memberId);
  }
  sql += ` ORDER BY a.attendance_date DESC, a.check_in_at DESC LIMIT 200`;

  const rows = db.prepare(sql).all(...params) as any[];
  const filtered = q
    ? rows.filter(
        (r) =>
          r.member_name.toLowerCase().includes(q) || r.member_code.toLowerCase().includes(q)
      )
    : rows;

  res.json({ records: filtered });
});

adminRouter.post('/attendance/check-in', (req, res) => {
  const memberId = Number(req.body?.memberId);
  const notes = String(req.body?.notes ?? '').trim();
  const db = getDb();
  syncExpiredSubscriptions(db);

  const member = db
    .prepare('SELECT id, status FROM member_profiles WHERE id = ?')
    .get(memberId) as { id: number; status: string } | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (member.status !== 'Active') {
    res.status(400).json({ error: `Cannot check in: member status is ${member.status}.` });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const openSession = db
    .prepare(
      `SELECT id FROM attendance_records WHERE member_id = ? AND attendance_date = ? AND check_out_at IS NULL`
    )
    .get(memberId, today);
  if (openSession) {
    res.status(409).json({ error: 'Member is already checked in today without checking out.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO attendance_records (member_id, attendance_date, check_in_at, notes) VALUES (?, ?, ?, ?)`
    )
    .run(memberId, today, nowIso, notes);

  res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Check-in recorded.' });
});

adminRouter.post('/attendance/:id/check-out', (req, res) => {
  const recordId = Number(req.params.id);
  const db = getDb();
  const rec = db.prepare('SELECT id, check_out_at FROM attendance_records WHERE id = ?').get(recordId) as
    | { id: number; check_out_at: string | null }
    | undefined;
  if (!rec) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }
  if (rec.check_out_at) {
    res.status(400).json({ error: 'Member already checked out for this session.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE attendance_records SET check_out_at = ? WHERE id = ?').run(nowIso, recordId);
  res.json({ message: 'Check-out recorded.' });
});

// 7. Workout & Exercise Management
adminRouter.get('/workouts', (_req, res) => {
  const db = getDb();
  const exercises = db.prepare('SELECT * FROM exercises ORDER BY name ASC').all();
  const plans = db
    .prepare(
      `SELECT wp.*,
              (SELECT COUNT(*) FROM member_workout_assignments mwa WHERE mwa.workout_plan_id = wp.id AND mwa.is_active = 1) as assigned_count
       FROM workout_plans wp
       ORDER BY wp.id DESC`
    )
    .all() as any[];

  const getItems = db.prepare(
    `SELECT we.*, e.name as exercise_name, e.muscle_group, e.equipment, e.instructions
     FROM workout_exercises we
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_plan_id = ?
     ORDER BY we.sort_order ASC, we.id ASC`
  );

  for (const plan of plans) {
    plan.exercises = getItems.all(plan.id);
  }

  res.json({ exercises, plans });
});

adminRouter.post('/exercises', (req, res) => {
  const { name, muscleGroup, equipment, instructions } = req.body ?? {};
  const cleanName = String(name ?? '').trim();
  const cleanMuscle = String(muscleGroup ?? '').trim();
  if (cleanName.length < 2 || !cleanMuscle) {
    res.status(400).json({ error: 'Exercise name and muscle group are required.' });
    return;
  }

  const db = getDb();
  const dup = db.prepare('SELECT id FROM exercises WHERE LOWER(name) = LOWER(?)').get(cleanName);
  if (dup) {
    res.status(409).json({ error: 'An exercise with this name already exists.' });
    return;
  }

  const result = db
    .prepare(`INSERT INTO exercises (name, muscle_group, equipment, instructions) VALUES (?, ?, ?, ?)`)
    .run(cleanName, cleanMuscle, String(equipment ?? 'Barbell').trim(), String(instructions ?? '').trim());

  res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Exercise added to library.' });
});

adminRouter.delete('/exercises/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
  res.json({ message: 'Exercise removed.' });
});

adminRouter.post('/workouts', (req, res) => {
  const { title, goal, difficulty, durationWeeks, description, exercises } = req.body ?? {};
  const cleanTitle = String(title ?? '').trim();
  if (cleanTitle.length < 2) {
    res.status(400).json({ error: 'Workout plan title is required.' });
    return;
  }

  const db = getDb();
  const planRes = db
    .prepare(
      `INSERT INTO workout_plans (title, goal, difficulty, duration_weeks, description)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      cleanTitle,
      String(goal ?? 'Strength & Conditioning').trim(),
      String(difficulty ?? 'Intermediate').trim(),
      Math.max(1, Number(durationWeeks ?? 8)),
      String(description ?? '').trim()
    );
  const planId = Number(planRes.lastInsertRowid);

  if (Array.isArray(exercises)) {
    const insertWe = db.prepare(
      `INSERT INTO workout_exercises (workout_plan_id, exercise_id, day_of_week, sets, reps, rest_seconds, notes, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    exercises.forEach((item: any, idx: number) => {
      if (!item.exerciseId) return;
      insertWe.run(
        planId,
        Number(item.exerciseId),
        String(item.dayOfWeek ?? 'Monday').trim(),
        Math.max(1, Number(item.sets ?? 3)),
        String(item.reps ?? '8-10').trim(),
        Math.max(15, Number(item.restSeconds ?? 90)),
        String(item.notes ?? '').trim(),
        idx + 1
      );
    });
  }

  res.status(201).json({ id: planId, message: 'Workout plan created.' });
});

adminRouter.put('/workouts/:id', (req, res) => {
  const planId = Number(req.params.id);
  const { title, goal, difficulty, durationWeeks, description, exercises } = req.body ?? {};
  const cleanTitle = String(title ?? '').trim();
  if (cleanTitle.length < 2) {
    res.status(400).json({ error: 'Workout plan title is required.' });
    return;
  }

  const db = getDb();
  db.prepare(
    `UPDATE workout_plans
     SET title = ?, goal = ?, difficulty = ?, duration_weeks = ?, description = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    cleanTitle,
    String(goal ?? '').trim(),
    String(difficulty ?? 'Intermediate').trim(),
    Math.max(1, Number(durationWeeks ?? 8)),
    String(description ?? '').trim(),
    planId
  );

  if (Array.isArray(exercises)) {
    db.prepare('DELETE FROM workout_exercises WHERE workout_plan_id = ?').run(planId);
    const insertWe = db.prepare(
      `INSERT INTO workout_exercises (workout_plan_id, exercise_id, day_of_week, sets, reps, rest_seconds, notes, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    exercises.forEach((item: any, idx: number) => {
      if (!item.exerciseId) return;
      insertWe.run(
        planId,
        Number(item.exerciseId),
        String(item.dayOfWeek ?? 'Monday').trim(),
        Math.max(1, Number(item.sets ?? 3)),
        String(item.reps ?? '8-10').trim(),
        Math.max(15, Number(item.restSeconds ?? 90)),
        String(item.notes ?? '').trim(),
        idx + 1
      );
    });
  }

  res.json({ message: 'Workout plan updated.' });
});

adminRouter.delete('/workouts/:id', (req, res) => {
  const planId = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM workout_plans WHERE id = ?').run(planId);
  res.json({ message: 'Workout plan deleted.' });
});

adminRouter.post('/workouts/assign', (req, res) => {
  const memberId = Number(req.body?.memberId);
  const workoutPlanId = Number(req.body?.workoutPlanId);
  const notes = String(req.body?.notes ?? '').trim();

  const db = getDb();
  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(memberId);
  const wp = db.prepare('SELECT id FROM workout_plans WHERE id = ?').get(workoutPlanId);
  if (!member || !wp) {
    res.status(404).json({ error: 'Member or workout plan not found.' });
    return;
  }

  db.prepare(`UPDATE member_workout_assignments SET is_active = 0 WHERE member_id = ?`).run(memberId);
  db.prepare(
    `INSERT INTO member_workout_assignments (member_id, workout_plan_id, notes, is_active) VALUES (?, ?, ?, 1)`
  ).run(memberId, workoutPlanId, notes);

  res.json({ message: 'Workout plan assigned to member.' });
});

// 8. Website & Content Management
adminRouter.get('/website', (_req, res) => {
  const db = getDb();
  const settingsRows = db.prepare('SELECT key, value FROM gym_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const settings: Record<string, string> = {};
  for (const r of settingsRows) settings[r.key] = r.value;

  const gallery = db.prepare('SELECT * FROM gallery_images ORDER BY sort_order ASC, id DESC').all();
  const testimonials = db.prepare('SELECT * FROM testimonials ORDER BY id DESC').all();
  const videos = db.prepare('SELECT * FROM community_videos ORDER BY sort_order ASC, id DESC').all();
  const enquiries = db.prepare('SELECT * FROM contact_enquiries ORDER BY created_at DESC').all();

  res.json({ settings, gallery, testimonials, videos, enquiries });
});

adminRouter.put('/website/settings', (req, res) => {
  const updates = req.body ?? {};
  const allowedKeys = [
    'gym_name',
    'tagline',
    'hero_headline',
    'hero_subtitle',
    'about_title',
    'about_description',
    'about_image_url',
    'announcement_text',
    'address',
    'phone',
    'maps_url',
    'email',
    'opening_hours',
    'currency_symbol',
    'registration_fee',
    'monthly_fee',
    'upi_id',
    'upi_payee_name',
    'facilities_json',
  ];

  if (updates.upi_id !== undefined) {
    const cleanUpi = String(updates.upi_id).trim();
    if (cleanUpi && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleanUpi)) {
      res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@okaxis or mobile@ybl).' });
      return;
    }
  }

  let sanitizedAboutImage: string | undefined;
  if (updates.about_image_url !== undefined) {
    try {
      sanitizedAboutImage = sanitizeImageInput(updates.about_image_url);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid About page image.' });
      return;
    }
  }

  if (updates.facilities_json !== undefined) {
    try {
      const parsed = JSON.parse(String(updates.facilities_json));
      if (!Array.isArray(parsed)) {
        res.status(400).json({ error: 'Facility standards must be a list.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Invalid facility standards data.' });
      return;
    }
  }

  const db = getDb();
  const upsert = db.prepare(
    `INSERT INTO gym_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );

  for (const key of allowedKeys) {
    if (updates[key] !== undefined) {
      const val =
        key === 'about_image_url' && sanitizedAboutImage !== undefined
          ? sanitizedAboutImage
          : String(updates[key]).trim();
      upsert.run(key, val);
    }
  }

  res.json({ message: 'Website settings updated.' });
});

adminRouter.post('/website/gallery', (req, res) => {
  const { title, category, imageUrl, caption } = req.body ?? {};
  const cleanTitle = String(title ?? '').trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Gallery item title is required.' });
    return;
  }

  let safeUrl = '';
  try {
    safeUrl = sanitizeImageInput(imageUrl);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid image.' });
    return;
  }
  if (!safeUrl) {
    res.status(400).json({ error: 'A valid image upload or URL is required.' });
    return;
  }

  const db = getDb();
  const r = db
    .prepare(
      `INSERT INTO gallery_images (title, category, image_url, caption, sort_order) VALUES (?, ?, ?, ?, 0)`
    )
    .run(cleanTitle, String(category ?? 'Facility').trim(), safeUrl, String(caption ?? '').trim());

  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Gallery image added.' });
});

adminRouter.delete('/website/gallery/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM gallery_images WHERE id = ?').run(Number(req.params.id));
  res.json({ message: 'Gallery image deleted.' });
});

adminRouter.post('/website/testimonials', (req, res) => {
  const {
    authorName,
    authorRole,
    quote,
    metricHighlight,
    beforeImageUrl,
    afterImageUrl,
  } = req.body ?? {};
  if (!String(authorName ?? '').trim() || !String(quote ?? '').trim()) {
    res.status(400).json({ error: 'Author name and testimonial quote are required.' });
    return;
  }

  let safeBefore = '';
  let safeAfter = '';
  try {
    safeBefore = sanitizeImageInput(beforeImageUrl);
    safeAfter = sanitizeImageInput(afterImageUrl);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid testimonial photo upload.' });
    return;
  }

  const db = getDb();
  const r = db
    .prepare(
      `INSERT INTO testimonials (author_name, author_role, quote, metric_highlight, before_image_url, after_image_url, is_published)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      String(authorName).trim(),
      String(authorRole ?? 'Fit Garage Member').trim(),
      String(quote).trim(),
      String(metricHighlight ?? '').trim(),
      safeBefore,
      safeAfter
    );
  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Testimonial added.' });
});

adminRouter.patch('/website/testimonials/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db
    .prepare('SELECT id, is_published, before_image_url, after_image_url FROM testimonials WHERE id = ?')
    .get(id) as
    | { id: number; is_published: number; before_image_url: string; after_image_url: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Testimonial not found.' });
    return;
  }

  const body = req.body ?? {};
  const nextPublished =
    body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : existing.is_published;

  let nextBefore = existing.before_image_url;
  let nextAfter = existing.after_image_url;
  try {
    if (body.beforeImageUrl !== undefined) {
      nextBefore = sanitizeImageInput(body.beforeImageUrl);
    }
    if (body.afterImageUrl !== undefined) {
      nextAfter = sanitizeImageInput(body.afterImageUrl);
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid testimonial photo upload.' });
    return;
  }

  db.prepare(
    'UPDATE testimonials SET is_published = ?, before_image_url = ?, after_image_url = ? WHERE id = ?'
  ).run(nextPublished, nextBefore, nextAfter, id);
  res.json({ message: 'Testimonial updated.' });
});

adminRouter.delete('/website/testimonials/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM testimonials WHERE id = ?').run(Number(req.params.id));
  res.json({ message: 'Testimonial deleted.' });
});

adminRouter.patch('/website/enquiries/:id', (req, res) => {
  const status = String(req.body?.status ?? '');
  if (!['New', 'Reviewed', 'Resolved'].includes(status)) {
    res.status(400).json({ error: 'Invalid enquiry status.' });
    return;
  }
  const db = getDb();
  db.prepare('UPDATE contact_enquiries SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  res.json({ message: 'Enquiry status updated.' });
});

adminRouter.post(
  '/website/videos/upload',
  express.raw({ type: ['video/mp4', 'video/webm', 'video/quicktime'], limit: '42mb' }),
  (req, res) => {
    try {
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
      const videoUrl = saveUploadedVideoBuffer(req.body as Buffer, contentType);
      res.status(201).json({ videoUrl });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Video upload failed.' });
    }
  }
);

adminRouter.post('/website/videos', (req, res) => {
  const { title, subtitle, videoUrl, posterUrl } = req.body ?? {};
  const cleanTitle = String(title ?? '').trim().slice(0, 120);
  const cleanSubtitle = String(subtitle ?? '').trim().slice(0, 160);

  if (!cleanTitle) {
    res.status(400).json({ error: 'Video title is required.' });
    return;
  }

  const safeVideoUrl = sanitizeVideoInput(videoUrl);
  if (!safeVideoUrl) {
    res.status(400).json({ error: 'Please upload a valid MP4/WebM/MOV video or enter a valid URL.' });
    return;
  }

  let safePosterUrl = '';
  try {
    safePosterUrl = sanitizeImageInput(posterUrl);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid cover poster image.' });
    return;
  }

  const db = getDb();
  const r = db
    .prepare(
      `INSERT INTO community_videos (title, subtitle, video_url, poster_url, is_published, sort_order)
       VALUES (?, ?, ?, ?, 1, 0)`
    )
    .run(cleanTitle, cleanSubtitle, safeVideoUrl, safePosterUrl);

  res.status(201).json({ id: Number(r.lastInsertRowid), message: 'Video reel published.' });
});

adminRouter.patch('/website/videos/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db
    .prepare('SELECT id, title, subtitle, is_published FROM community_videos WHERE id = ?')
    .get(id) as
    | { id: number; title: string; subtitle: string; is_published: number }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Video reel not found.' });
    return;
  }

  const body = req.body ?? {};
  const nextTitle =
    body.title !== undefined ? String(body.title).trim().slice(0, 120) || existing.title : existing.title;
  const nextSubtitle =
    body.subtitle !== undefined ? String(body.subtitle).trim().slice(0, 160) : existing.subtitle;
  const nextPublished =
    body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : existing.is_published;

  db.prepare(
    'UPDATE community_videos SET title = ?, subtitle = ?, is_published = ? WHERE id = ?'
  ).run(nextTitle, nextSubtitle, nextPublished, id);

  res.json({ message: 'Video reel updated.' });
});

adminRouter.delete('/website/videos/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db
    .prepare('SELECT id, video_url, poster_url FROM community_videos WHERE id = ?')
    .get(id) as { id: number; video_url: string; poster_url: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Video reel not found.' });
    return;
  }

  db.prepare('DELETE FROM community_videos WHERE id = ?').run(id);

  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  for (const mediaUrl of [existing.video_url, existing.poster_url]) {
    if (
      typeof mediaUrl === 'string' &&
      (mediaUrl.startsWith('/uploads/vid_') || mediaUrl.startsWith('/uploads/img_'))
    ) {
      const filename = path.basename(mediaUrl);
      const targetPath = path.resolve(uploadsDir, filename);
      if (targetPath.startsWith(uploadsDir + path.sep)) {
        try {
          if (fs.existsSync(targetPath)) {
            fs.unlinkSync(targetPath);
          }
        } catch {
          // Non-fatal file cleanup failure
        }
      }
    }
  }

  res.json({ message: 'Video reel deleted.' });
});
