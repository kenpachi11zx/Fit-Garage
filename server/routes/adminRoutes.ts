import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import {
  addDaysToIsoDate,
  generateUniqueInviteCode,
  getDb,
  syncExpiredSubscriptions,
  syncTrainerForPlan,
} from '../db.ts';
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
  sanitizeImageInput,
  sanitizeVideoInput,
  saveUploadedVideoBuffer,
  verifyEmailAddress,
} from '../utils.ts';
import { isEmailDeliveryConfigured, sendEmail } from '../mailer.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const OFFLINE_EMAIL_SUFFIX = '@offline.fitgarage.local';

function maskInternalEmail(email: string | null | undefined): string {
  if (!email) return '';
  return email.endsWith(OFFLINE_EMAIL_SUFFIX) ? '' : email;
}

function normalizePhoneInput(raw: unknown): { ok: true; phone: string } | { ok: false; error: string } {
  const trimmed = String(raw ?? '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return { ok: true, phone: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return { ok: true, phone: `+91 ${local.slice(0, 5)} ${local.slice(5)}` };
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return { ok: true, phone: trimmed.startsWith('+') ? trimmed : `+${digits}` };
  }
  return {
    ok: false,
    error: 'Please enter a valid 10-digit +91 phone number.',
  };
}

async function sendMemberInviteEmail(params: {
  email: string;
  fullName: string;
  memberCode: string;
  inviteCode: string;
}): Promise<void> {
  const safeName = params.fullName.replace(/[<>&"]/g, '');
  await sendEmail({
    to: params.email,
    subject: `Fit Garage — Your Member Activation Code (${params.inviteCode})`,
    text: `Hi ${params.fullName},\n\nYou have been registered for online portal access at Fit Garage (${params.memberCode}).\n\nSingle-Use Invite Code: ${params.inviteCode}\n\nOpen Fit Garage -> Member Login -> Activate Account, enter your Invite Code and email/phone, verify the 6-digit email OTP, and set your password to check your plans and payment receipts.`,
    html: `<div style="font-family:Arial,sans-serif;background:#090909;color:#F5F5F5;padding:24px;border-radius:8px;max-width:520px;">
      <h2 style="margin:0 0 12px;color:#E50914;">Welcome to Fit Garage</h2>
      <p style="margin:0 0 14px;color:#D4D4D8;">Hi ${safeName}, your membership profile (<strong>${params.memberCode}</strong>) is ready for online portal activation.</p>
      <div style="background:#171719;border:1px solid #292929;border-radius:8px;padding:14px 18px;margin-bottom:16px;">
        <div style="font-size:12px;color:#A1A1AA;margin-bottom:4px;">Single-Use Invite Code</div>
        <div style="font-size:22px;font-weight:700;letter-spacing:4px;font-family:monospace;color:#E50914;">${params.inviteCode}</div>
      </div>
      <p style="margin:0;font-size:13px;color:#D4D4D8;">Go to <strong>Member Login &rarr; Activate Account</strong> on Fit Garage, enter this Invite Code with your email or phone number, complete email verification, and set your password.</p>
    </div>`,
  });
}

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

  const recentRegistrations = (
    db
      .prepare(
        `SELECT m.id, m.member_code, u.full_name, u.email, m.phone, m.photo_url, m.account_type, m.status, m.created_at
         FROM member_profiles m
         JOIN users u ON u.id = m.user_id
         ORDER BY m.created_at DESC
         LIMIT 5`
      )
      .all() as any[]
  ).map((r) => ({ ...r, email: maskInternalEmail(r.email) }));

  const recentPayments = db
    .prepare(
      `SELECT p.id, p.amount, p.method, p.status, p.receipt_number, p.paid_at,
              u.full_name as member_name, m.member_code, m.photo_url as member_photo_url, mp.name as plan_name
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

  const rows = (
    db
      .prepare(
        `SELECT m.id, m.user_id, m.member_code, u.full_name, u.email, u.email_verified, m.phone,
                m.date_of_birth, m.gender, m.address, m.photo_url, m.account_type, m.status, m.created_at,
                (SELECT ms.status FROM member_subscriptions ms WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as subscription_status,
                (SELECT ms.expiry_date FROM member_subscriptions ms WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as expiry_date,
                (SELECT mp.name FROM member_subscriptions ms JOIN membership_plans mp ON mp.id = ms.plan_id WHERE ms.member_id = m.id ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC LIMIT 1) as plan_name,
                (SELECT tp.id FROM trainer_assignments ta JOIN trainer_profiles tp ON tp.id = ta.trainer_id WHERE ta.member_id = m.id AND ta.is_active = 1 ORDER BY ta.id DESC LIMIT 1) as trainer_id,
                (SELECT tp.full_name FROM trainer_assignments ta JOIN trainer_profiles tp ON tp.id = ta.trainer_id WHERE ta.member_id = m.id AND ta.is_active = 1 ORDER BY ta.id DESC LIMIT 1) as trainer_name,
                (SELECT mi.invite_code FROM member_invites mi WHERE mi.member_id = m.id ORDER BY mi.id DESC LIMIT 1) as invite_code,
                (SELECT mi.status FROM member_invites mi WHERE mi.member_id = m.id ORDER BY mi.id DESC LIMIT 1) as invite_status,
                (SELECT mi.expires_at FROM member_invites mi WHERE mi.member_id = m.id ORDER BY mi.id DESC LIMIT 1) as invite_expires_at
         FROM member_profiles m
         JOIN users u ON u.id = m.user_id
         ORDER BY ${orderCol} ${sortDir}`
      )
      .all() as any[]
  ).map((r) => ({
    ...r,
    email: maskInternalEmail(r.email),
  }));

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

  res.json({
    items,
    total,
    page,
    limit,
    totalPages,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
  });
});

adminRouter.get('/members/:id', (req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);
  const memberId = Number(req.params.id);

  const member = db
    .prepare(
      `SELECT m.*, u.full_name, u.email, u.email_verified, u.email_verified_at,
              (u.password_hash != '!PENDING_ACTIVATION!' AND u.password_hash != '!OFFLINE_MEMBER!') as has_password
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as any;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  member.email = maskInternalEmail(member.email);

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

  const activeInvite = db
    .prepare(
      `SELECT id, invite_code, status, expires_at, used_at, created_at
       FROM member_invites
       WHERE member_id = ?
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(memberId);

  res.json({
    member,
    subscriptions,
    payments,
    attendance,
    assignedTrainer,
    assignedWorkouts,
    activeInvite: activeInvite ?? null,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
  });
});

adminRouter.post('/members', async (req, res) => {
  const {
    fullName,
    email,
    phone,
    dateOfBirth,
    gender,
    address,
    emergencyContact,
    planId,
    paymentMethod,
    accountType,
    isOffline: rawIsOffline,
  } = req.body ?? {};

  const isOffline = accountType === 'offline' || Boolean(rawIsOffline);
  const cleanName = String(fullName ?? '').trim();
  let cleanPhone = String(phone ?? '').trim();

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }

  const db = getDb();
  const rawEmail = String(email ?? '').trim();
  let cleanEmail = '';

  if (isOffline) {
    const phoneCheck = normalizePhoneInput(cleanPhone);
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    cleanPhone = phoneCheck.phone;

    const pId = Number(planId);
    const selectedPlan = pId
      ? (db.prepare('SELECT id FROM membership_plans WHERE id = ?').get(pId) as
          | { id: number }
          | undefined)
      : undefined;
    if (!selectedPlan) {
      res.status(400).json({ error: 'Please select a membership plan for the offline member.' });
      return;
    }

    if (rawEmail) {
      const emailCheck = await verifyEmailAddress(rawEmail);
      if (!emailCheck.ok) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(emailCheck.email);
      if (existing) {
        res.status(409).json({ error: 'Email is already registered.' });
        return;
      }
      cleanEmail = emailCheck.email;
    } else {
      cleanEmail = `offline-${crypto.randomUUID()}${OFFLINE_EMAIL_SUFFIX}`;
    }
  } else {
    const emailCheck = await verifyEmailAddress(rawEmail);
    if (!emailCheck.ok) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    cleanEmail = emailCheck.email;

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }
  }

  let safePhoto = '';
  if (req.body?.photoUrl !== undefined && String(req.body.photoUrl).trim() !== '') {
    try {
      safePhoto = sanitizeImageInput(req.body.photoUrl);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid profile photo.' });
      return;
    }
  }

  const userRes = db
    .prepare(`INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'Member', ?)`)
    .run(cleanEmail, isOffline ? '!OFFLINE_MEMBER!' : '!PENDING_ACTIVATION!', cleanName);
  const userId = Number(userRes.lastInsertRowid);
  const memberCode = `FG-${1000 + userId}`;

  const profileRes = db
    .prepare(
      `INSERT INTO member_profiles (user_id, member_code, phone, date_of_birth, gender, address, emergency_contact, photo_url, account_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      memberCode,
      cleanPhone,
      String(dateOfBirth ?? '').trim(),
      String(gender ?? 'Prefer not to say').trim(),
      String(address ?? '').trim(),
      String(emergencyContact ?? '').trim(),
      safePhoto,
      isOffline ? 'offline' : 'online',
      isOffline ? 'Offline' : 'Pending Activation'
    );
  const memberId = Number(profileRes.lastInsertRowid);

  let inviteCode: string | null = null;
  let expiresAt: string | null = null;

  if (!isOffline) {
    inviteCode = generateUniqueInviteCode(db);
    expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO member_invites (member_id, invite_code, status, expires_at)
       VALUES (?, ?, 'Unused', ?)`
    ).run(memberId, inviteCode, expiresAt);
  }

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
        `${plan.name} ${isOffline ? 'offline enrollment' : 'pre-registered'} by Admin`
      );
      syncTrainerForPlan(db, memberId, plan.name);
    }
  }

  let inviteEmailSent = false;
  if (!isOffline && inviteCode && isEmailDeliveryConfigured()) {
    try {
      await sendMemberInviteEmail({
        email: cleanEmail,
        fullName: cleanName,
        memberCode,
        inviteCode,
      });
      inviteEmailSent = true;
    } catch {
      inviteEmailSent = false;
    }
  }

  res.status(201).json({
    id: memberId,
    memberCode,
    accountType: isOffline ? 'offline' : 'online',
    status: isOffline ? 'Offline' : 'Pending Activation',
    inviteCode,
    expiresAt,
    inviteEmailSent,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
    message: isOffline
      ? 'Offline member added to roster.'
      : 'Member pre-registered with Pending Activation status.',
  });
});

adminRouter.put('/members/:id', async (req, res) => {
  const memberId = Number(req.params.id);
  const { fullName, email, phone, dateOfBirth, gender, address, emergencyContact, photoUrl } =
    req.body ?? {};

  const db = getDb();
  const existing = db
    .prepare(
      `SELECT m.id, m.user_id, m.photo_url, m.account_type, u.email as current_email
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as
    | {
        id: number;
        user_id: number;
        photo_url: string;
        account_type: 'online' | 'offline';
        current_email: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  let safePhoto = existing.photo_url;
  if (photoUrl !== undefined) {
    try {
      safePhoto = sanitizeImageInput(photoUrl);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid profile photo.' });
      return;
    }
  }

  const cleanName = String(fullName ?? '').trim();
  const rawEmail = String(email ?? '').trim().toLowerCase();
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Valid full name is required.' });
    return;
  }

  let nextEmail = existing.current_email;
  let emailChanged = false;

  if (existing.account_type === 'offline' && rawEmail === '') {
    nextEmail = existing.current_email.endsWith(OFFLINE_EMAIL_SUFFIX)
      ? existing.current_email
      : `offline-${crypto.randomUUID()}${OFFLINE_EMAIL_SUFFIX}`;
    emailChanged = nextEmail !== existing.current_email;
  } else {
    emailChanged = rawEmail !== existing.current_email.toLowerCase();
    if (emailChanged) {
      const emailCheck = await verifyEmailAddress(rawEmail);
      if (!emailCheck.ok) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
      nextEmail = emailCheck.email;
    } else {
      nextEmail = rawEmail;
    }
  }

  const dup = db
    .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
    .get(nextEmail, existing.user_id);
  if (dup) {
    res.status(409).json({ error: 'Another account already uses this email.' });
    return;
  }

  if (emailChanged) {
    db.prepare(
      `UPDATE users
       SET full_name = ?, email = ?, email_verified = 0, email_verified_at = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).run(cleanName, nextEmail, existing.user_id);
  } else {
    db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
      cleanName,
      existing.user_id
    );
  }
  db.prepare(
    `UPDATE member_profiles
     SET phone = ?, date_of_birth = ?, gender = ?, address = ?, emergency_contact = ?, photo_url = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(phone ?? '').trim(),
    String(dateOfBirth ?? '').trim(),
    String(gender ?? 'Prefer not to say').trim(),
    String(address ?? '').trim(),
    String(emergencyContact ?? '').trim(),
    safePhoto,
    memberId
  );

  res.json({ message: 'Member details updated.' });
});

adminRouter.post('/members/:id/enable-online', async (req, res) => {
  const memberId = Number(req.params.id);
  const rawEmail = String(req.body?.email ?? '').trim();

  const emailCheck = await verifyEmailAddress(rawEmail);
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  const cleanEmail = emailCheck.email;

  const db = getDb();
  const member = db
    .prepare(
      `SELECT m.id, m.user_id, m.member_code, m.account_type, m.status, u.full_name
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as
    | {
        id: number;
        user_id: number;
        member_code: string;
        account_type: 'online' | 'offline';
        status: string;
        full_name: string;
      }
    | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  if (member.account_type !== 'offline' && member.status !== 'Offline') {
    res.status(400).json({ error: 'This member already has online access enabled.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
    .get(cleanEmail, member.user_id);
  if (dup) {
    res.status(409).json({ error: 'Another account already uses this email address.' });
    return;
  }

  const inviteCode = generateUniqueInviteCode(db);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  try {
    db.exec('BEGIN IMMEDIATE;');
    db.prepare(
      `UPDATE users
       SET email = ?, password_hash = '!PENDING_ACTIVATION!', email_verified = 0, email_verified_at = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).run(cleanEmail, member.user_id);

    db.prepare(
      `UPDATE member_profiles
       SET account_type = 'online', status = 'Pending Activation', updated_at = datetime('now')
       WHERE id = ?`
    ).run(memberId);

    db.prepare(
      `UPDATE member_invites SET status = 'Revoked' WHERE member_id = ? AND status = 'Unused'`
    ).run(memberId);

    db.prepare(
      `INSERT INTO member_invites (member_id, invite_code, status, expires_at)
       VALUES (?, ?, 'Unused', ?)`
    ).run(memberId, inviteCode, expiresAt);
    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    res.status(500).json({ error: 'Unable to enable online access right now.' });
    return;
  }

  let inviteEmailSent = false;
  if (isEmailDeliveryConfigured()) {
    try {
      await sendMemberInviteEmail({
        email: cleanEmail,
        fullName: member.full_name,
        memberCode: member.member_code,
        inviteCode,
      });
      inviteEmailSent = true;
    } catch {
      inviteEmailSent = false;
    }
  }

  res.json({
    inviteCode,
    expiresAt,
    email: cleanEmail,
    inviteEmailSent,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
    message: inviteEmailSent
      ? `Online access enabled and activation invite emailed to ${cleanEmail}.`
      : `Online access enabled. Share Invite Code ${inviteCode} with ${member.full_name} to complete activation.`,
  });
});

adminRouter.patch('/members/:id/status', (req, res) => {
  const memberId = Number(req.params.id);
  const nextStatus = String(req.body?.status ?? '');
  if (!['Active', 'Pending Activation', 'Offline', 'Suspended', 'Inactive'].includes(nextStatus)) {
    res.status(400).json({
      error: 'Status must be Active, Pending Activation, Offline, Suspended, or Inactive.',
    });
    return;
  }

  const db = getDb();
  const member = db
    .prepare(
      `SELECT m.id, m.account_type, u.password_hash
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as
    | { id: number; account_type: 'online' | 'offline'; password_hash: string }
    | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  if (
    nextStatus === 'Active' &&
    (member.account_type === 'offline' || member.password_hash === '!OFFLINE_MEMBER!')
  ) {
    res.status(400).json({
      error: 'This member is offline. Use Enable Online Access first so they can set a password.',
    });
    return;
  }

  if (nextStatus === 'Active' && member.password_hash === '!PENDING_ACTIVATION!') {
    res.status(400).json({
      error:
        'Member has not set a password yet. Share their invite code so they can activate their account.',
    });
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
  } else if (nextStatus === 'Active' || nextStatus === 'Offline') {
    const today = new Date().toISOString().slice(0, 10);
    db.prepare(
      `UPDATE member_subscriptions SET status = 'Active', updated_at = datetime('now')
       WHERE member_id = ? AND status = 'Suspended' AND date(expiry_date) >= date(?)`
    ).run(memberId, today);
  }

  res.json({ message: `Member status updated to ${nextStatus}.` });
});

adminRouter.post('/members/:id/invite/regenerate', (req, res) => {
  const memberId = Number(req.params.id);
  const db = getDb();
  const member = db
    .prepare(
      `SELECT m.id, m.status, m.account_type, u.password_hash
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as
    | { id: number; status: string; account_type: 'online' | 'offline'; password_hash: string }
    | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  if (member.account_type === 'offline' || member.status === 'Offline') {
    res.status(400).json({
      error: 'This is an offline member. Use Enable Online Access first.',
    });
    return;
  }

  if (member.password_hash !== '!PENDING_ACTIVATION!' && member.status === 'Active') {
    res.status(400).json({
      error: 'This member account is already activated. Use Password Reset Token instead.',
    });
    return;
  }

  db.prepare(`UPDATE member_invites SET status = 'Revoked' WHERE member_id = ? AND status = 'Unused'`).run(
    memberId
  );

  const inviteCode = generateUniqueInviteCode(db);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO member_invites (member_id, invite_code, status, expires_at)
     VALUES (?, ?, 'Unused', ?)`
  ).run(memberId, inviteCode, expiresAt);

  if (member.status !== 'Pending Activation') {
    db.prepare(
      `UPDATE member_profiles SET status = 'Pending Activation', updated_at = datetime('now') WHERE id = ?`
    ).run(memberId);
  }

  res.status(201).json({
    inviteCode,
    expiresAt,
    status: 'Unused',
    message: 'New invite code generated.',
  });
});

adminRouter.post('/members/:id/invite/revoke', (req, res) => {
  const memberId = Number(req.params.id);
  const db = getDb();
  const member = db.prepare('SELECT id FROM member_profiles WHERE id = ?').get(memberId);
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const result = db
    .prepare(`UPDATE member_invites SET status = 'Revoked' WHERE member_id = ? AND status = 'Unused'`)
    .run(memberId);

  if (result.changes === 0) {
    res.status(400).json({ error: 'No unused invite code found to revoke.' });
    return;
  }

  res.json({ message: 'Unused invite code revoked.' });
});

adminRouter.post('/members/:id/invite/send-email', async (req, res) => {
  if (!isEmailDeliveryConfigured()) {
    res.status(400).json({
      error:
        'Email delivery is not configured on the server yet. Add SMTP or Resend credentials in Settings -> Secrets, or copy the invite code to share manually.',
    });
    return;
  }

  const memberId = Number(req.params.id);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT m.id, m.member_code, m.account_type, u.full_name, u.email,
              (SELECT mi.invite_code FROM member_invites mi WHERE mi.member_id = m.id AND mi.status = 'Unused' ORDER BY mi.id DESC LIMIT 1) as invite_code
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId) as
    | {
        id: number;
        member_code: string;
        account_type: 'online' | 'offline';
        full_name: string;
        email: string;
        invite_code: string | null;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (row.account_type === 'offline' || row.email.endsWith(OFFLINE_EMAIL_SUFFIX)) {
    res.status(400).json({
      error: 'This is an offline member. Use Enable Online Access first.',
    });
    return;
  }
  if (!row.invite_code) {
    res.status(400).json({
      error: 'No active unused invite code found for this member. Generate a new invite first.',
    });
    return;
  }

  try {
    await sendMemberInviteEmail({
      email: row.email,
      fullName: row.full_name,
      memberCode: row.member_code,
      inviteCode: row.invite_code,
    });
  } catch {
    res.status(502).json({
      error: 'Failed to send invite email. Check your SMTP/Resend configuration or copy the invite code manually.',
    });
    return;
  }

  res.json({ message: `Activation invite emailed to ${row.email}.` });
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
    .prepare('SELECT user_id, account_type, status FROM member_profiles WHERE id = ?')
    .get(memberId) as
    | { user_id: number; account_type: 'online' | 'offline'; status: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (row.account_type === 'offline' || row.status === 'Offline') {
    res.status(400).json({ error: 'This is an offline member. Use Enable Online Access first.' });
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
    db.prepare(
      `UPDATE member_profiles SET status = 'Active', updated_at = datetime('now')
       WHERE id = ? AND status != 'Pending Activation'`
    ).run(mId);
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
      `SELECT p.*, u.full_name as member_name, m.member_code, m.photo_url as member_photo_url, mp.name as plan_name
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
    SELECT a.*, u.full_name as member_name, m.member_code, m.photo_url as member_photo_url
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
  if (member.status !== 'Active' && member.status !== 'Offline') {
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

// 11. Administrator Team Management
adminRouter.get('/admins', (_req, res) => {
  const db = getDb();
  const admins = db
    .prepare(
      `SELECT id, email, full_name, email_verified, created_at
       FROM users
       WHERE role = 'Admin'
       ORDER BY id ASC`
    )
    .all();
  res.json({ admins });
});

adminRouter.post('/admins', async (req, res) => {
  const { fullName, email, password } = req.body ?? {};
  const cleanName = String(fullName ?? '').trim();
  const rawPass = String(password ?? '');

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Administrator name must be at least 2 characters.' });
    return;
  }

  const emailCheck = await verifyEmailAddress(String(email ?? ''));
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  const cleanEmail = emailCheck.email;

  if (rawPass.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(rawPass);
  const result = db
    .prepare(
      `INSERT INTO users (email, password_hash, role, full_name, email_verified, email_verified_at)
       VALUES (?, ?, 'Admin', ?, 1, datetime('now'))`
    )
    .run(cleanEmail, passwordHash, cleanName);

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    email: cleanEmail,
    fullName: cleanName,
    role: 'Admin',
    message: 'Administrator account created.',
  });
});

adminRouter.delete('/admins/:id', (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Invalid administrator ID.' });
    return;
  }

  if (req.authUser?.id === targetId) {
    res.status(400).json({ error: 'You cannot remove your own active administrator account.' });
    return;
  }

  const db = getDb();
  const target = db
    .prepare(`SELECT id, role FROM users WHERE id = ? AND role = 'Admin'`)
    .get(targetId) as { id: number; role: string } | undefined;

  if (!target) {
    res.status(404).json({ error: 'Administrator account not found.' });
    return;
  }

  const adminCount = (
    db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'Admin'`).get() as { c: number }
  ).c;
  if (adminCount <= 1) {
    res.status(400).json({ error: 'At least one administrator account must remain active.' });
    return;
  }

  db.prepare(`DELETE FROM users WHERE id = ? AND role = 'Admin'`).run(targetId);
  res.json({ message: 'Administrator account removed.' });
});

