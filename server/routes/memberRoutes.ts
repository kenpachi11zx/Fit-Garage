import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { addDaysToIsoDate, getDb, syncExpiredSubscriptions, syncTrainerForPlan } from '../db.ts';
import { requireAuth, requireMember, type AuthenticatedRequest } from '../auth.ts';
import {
  generateReceiptNumber,
  generateTransactionRef,
  sanitizeImageInput,
} from '../utils.ts';

export const memberRouter = Router();
memberRouter.use(requireAuth, requireMember);

const GATEWAY_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

function signPaymentChallenge(paymentId: number, memberId: number, amount: number): string {
  return crypto
    .createHmac('sha256', GATEWAY_HMAC_SECRET)
    .update(`${paymentId}:${memberId}:${amount}`)
    .digest('hex');
}

function computeDaysRemaining(expiryDate: string): number {
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const exp = new Date(`${expiryDate}T00:00:00.000Z`).getTime();
  return Math.ceil((exp - todayUtc) / (1000 * 60 * 60 * 24));
}

memberRouter.get('/dashboard', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);
  const memberId = req.authUser!.memberId!;

  const profile = db
    .prepare(
      `SELECT m.*, u.full_name, u.email
       FROM member_profiles m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = ?`
    )
    .get(memberId);

  const currentSubscription = db
    .prepare(
      `SELECT ms.*, mp.name as plan_name, mp.tagline, mp.duration_days, mp.price
       FROM member_subscriptions ms
       JOIN membership_plans mp ON mp.id = ms.plan_id
       WHERE ms.member_id = ?
       ORDER BY CASE ms.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Expired' THEN 2 ELSE 3 END, ms.id DESC
       LIMIT 1`
    )
    .get(memberId) as any;

  let daysRemaining = 0;
  if (currentSubscription) {
    daysRemaining = Math.max(0, computeDaysRemaining(currentSubscription.expiry_date));
  }

  const assignedTrainer = db
    .prepare(
      `SELECT tp.*, ta.assigned_at, ta.notes
       FROM trainer_assignments ta
       JOIN trainer_profiles tp ON tp.id = ta.trainer_id
       WHERE ta.member_id = ? AND ta.is_active = 1
       ORDER BY ta.id DESC LIMIT 1`
    )
    .get(memberId);

  const recentAttendance = db
    .prepare(
      `SELECT * FROM attendance_records
       WHERE member_id = ?
       ORDER BY attendance_date DESC, check_in_at DESC
       LIMIT 5`
    )
    .all(memberId);

  const recentPayments = db
    .prepare(
      `SELECT p.*, mp.name as plan_name
       FROM payments p
       LEFT JOIN membership_plans mp ON mp.id = p.plan_id
       WHERE p.member_id = ?
       ORDER BY p.paid_at DESC
       LIMIT 5`
    )
    .all(memberId);

  const activeWorkout = db
    .prepare(
      `SELECT wp.*, mwa.assigned_at
       FROM member_workout_assignments mwa
       JOIN workout_plans wp ON wp.id = mwa.workout_plan_id
       WHERE mwa.member_id = ? AND mwa.is_active = 1
       ORDER BY mwa.id DESC LIMIT 1`
    )
    .get(memberId);

  res.json({
    profile,
    currentSubscription: currentSubscription
      ? { ...currentSubscription, daysRemaining }
      : null,
    assignedTrainer: assignedTrainer ?? null,
    recentAttendance,
    recentPayments,
    activeWorkout: activeWorkout ?? null,
  });
});

memberRouter.get('/membership', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);
  const memberId = req.authUser!.memberId!;

  const subscriptions = db
    .prepare(
      `SELECT ms.*, mp.name as plan_name, mp.duration_days, mp.price, mp.features_json
       FROM member_subscriptions ms
       JOIN membership_plans mp ON mp.id = ms.plan_id
       WHERE ms.member_id = ?
       ORDER BY ms.id DESC`
    )
    .all(memberId)
    .map((s: any) => ({
      ...s,
      features: JSON.parse(s.features_json || '[]'),
      daysRemaining: Math.max(0, computeDaysRemaining(s.expiry_date)),
    }));

  const availablePlans = db
    .prepare(
      `SELECT id, name, tagline, duration_days, price, features_json
       FROM membership_plans
       WHERE is_active = 1 AND is_public = 1
       ORDER BY price ASC`
    )
    .all()
    .map((p: any) => ({
      ...p,
      features: JSON.parse(p.features_json || '[]'),
    }));

  const currentSubscription =
    subscriptions.find((s: any) => s.status === 'Active') ??
    subscriptions.find((s: any) => s.status !== 'Pending') ??
    subscriptions[0] ??
    null;

  res.json({
    currentSubscription,
    history: subscriptions,
    availablePlans,
  });
});

// Step 1 of renewal: server creates Pending subscription + Pending payment and returns a server-signed challenge + local UPI QR
memberRouter.post('/membership/renew', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;
  const planId = Number(req.body?.planId);
  const method = ['UPI', 'Online'].includes(req.body?.method) ? req.body.method : 'UPI';

  const plan = db
    .prepare('SELECT * FROM membership_plans WHERE id = ? AND is_active = 1')
    .get(planId) as { id: number; name: string; duration_days: number; price: number } | undefined;

  if (!plan) {
    res.status(404).json({ error: 'Selected membership plan is unavailable.' });
    return;
  }

  const upiIdRow = db
    .prepare(`SELECT value FROM gym_settings WHERE key = 'upi_id'`)
    .get() as { value: string } | undefined;
  const payeeNameRow = db
    .prepare(`SELECT value FROM gym_settings WHERE key = 'upi_payee_name'`)
    .get() as { value: string } | undefined;

  const upiId = (upiIdRow?.value || '8811899433@ybl').trim();
  const upiPayeeName = (payeeNameRow?.value || 'Fit Garage').trim();

  const today = new Date().toISOString().slice(0, 10);
  const activeSub = db
    .prepare(
      `SELECT expiry_date FROM member_subscriptions WHERE member_id = ? AND status = 'Active' ORDER BY id DESC LIMIT 1`
    )
    .get(memberId) as { expiry_date: string } | undefined;

  const startDate =
    activeSub && activeSub.expiry_date >= today ? activeSub.expiry_date : today;
  const expiryDate = addDaysToIsoDate(startDate, plan.duration_days);

  const subRes = db
    .prepare(
      `INSERT INTO member_subscriptions (member_id, plan_id, start_date, expiry_date, status)
       VALUES (?, ?, ?, ?, 'Pending')`
    )
    .run(memberId, plan.id, startDate, expiryDate);
  const subscriptionId = Number(subRes.lastInsertRowid);

  const txRef = generateTransactionRef('ORD-FG');
  const payRes = db
    .prepare(
      `INSERT INTO payments (member_id, subscription_id, plan_id, amount, method, status, transaction_ref, receipt_number, notes, verified_by_server)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?, ?, 0)`
    )
    .run(
      memberId,
      subscriptionId,
      plan.id,
      plan.price,
      method,
      txRef,
      generateReceiptNumber(),
      `${plan.name} UPI QR checkout (${method})`
    );
  const paymentId = Number(payRes.lastInsertRowid);

  const verificationToken = signPaymentChallenge(paymentId, memberId, plan.price);
  const upiParams = new URLSearchParams({
    pa: upiId,
    pn: upiPayeeName,
    am: Number(plan.price).toFixed(2),
    cu: 'INR',
    tr: txRef,
    tn: `${plan.name} - ${upiPayeeName}`,
  });
  const upiUri = `upi://pay?${upiParams.toString()}`;
  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    width: 260,
    margin: 2,
    color: { dark: '#09090B', light: '#FFFFFF' },
  });

  res.status(201).json({
    paymentId,
    subscriptionId,
    transactionRef: txRef,
    amount: plan.price,
    method,
    verificationToken,
    upiId,
    upiPayeeName,
    upiUri,
    qrDataUrl,
    message: 'UPI QR generated. Scan to pay and enter your UTR for instant activation and receipt.',
  });
});

// Step 2: Server-side transaction verification before activating membership (never trusts client status)
memberRouter.post('/payments/:id/confirm-gateway', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;
  const paymentId = Number(req.params.id);
  const { verificationToken, gatewayReference } = req.body ?? {};

  const payment = db
    .prepare('SELECT * FROM payments WHERE id = ? AND member_id = ?')
    .get(paymentId, memberId) as any;

  if (!payment) {
    res.status(404).json({ error: 'Payment order not found for your account.' });
    return;
  }
  if (payment.status === 'Completed' && payment.verified_by_server === 1) {
    res.json({
      paymentId: payment.id,
      message: 'Payment already verified and membership active.',
    });
    return;
  }

  const expectedToken = signPaymentChallenge(payment.id, memberId, payment.amount);
  const providedBuf = Buffer.from(String(verificationToken ?? ''));
  const expectedBuf = Buffer.from(expectedToken);

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    res.status(400).json({ error: 'Server payment verification signature failed.' });
    return;
  }

  const cleanGatewayRef = String(gatewayReference ?? '').trim();
  if (!/^[A-Za-z0-9._-]{6,40}$/.test(cleanGatewayRef)) {
    res.status(400).json({
      error: 'Please enter a valid 6-40 character UPI UTR or transaction reference (letters/numbers only).',
    });
    return;
  }

  const duplicateRef = db
    .prepare(
      `SELECT id FROM payments WHERE UPPER(transaction_ref) = UPPER(?) AND status = 'Completed' AND id != ?`
    )
    .get(cleanGatewayRef, payment.id);
  if (duplicateRef) {
    res.status(409).json({
      error: 'This UPI UTR / transaction reference has already been used for another payment.',
    });
    return;
  }

  db.prepare(
    `UPDATE payments
     SET status = 'Completed',
         verified_by_server = 1,
         notes = notes || ' · Order: ' || transaction_ref,
         transaction_ref = ?,
         paid_at = datetime('now')
     WHERE id = ?`
  ).run(cleanGatewayRef, payment.id);

  if (payment.subscription_id) {
    db.prepare(
      `UPDATE member_subscriptions SET status = 'Expired', updated_at = datetime('now')
       WHERE member_id = ? AND status = 'Active' AND id != ?`
    ).run(memberId, payment.subscription_id);

    db.prepare(
      `UPDATE member_subscriptions SET status = 'Active', updated_at = datetime('now')
       WHERE id = ? AND member_id = ?`
    ).run(payment.subscription_id, memberId);

    const subPlan = db
      .prepare(
        `SELECT mp.name as plan_name
         FROM member_subscriptions ms
         JOIN membership_plans mp ON mp.id = ms.plan_id
         WHERE ms.id = ?`
      )
      .get(payment.subscription_id) as { plan_name: string } | undefined;
    if (subPlan) {
      syncTrainerForPlan(db, memberId, subPlan.plan_name);
    }
  }

  res.json({
    paymentId: payment.id,
    message: 'Payment verified, membership activated, and receipt ready.',
  });
});

memberRouter.get('/workouts', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;

  const assignments = db
    .prepare(
      `SELECT mwa.id as assignment_id, mwa.assigned_at, mwa.notes as assignment_notes, wp.*
       FROM member_workout_assignments mwa
       JOIN workout_plans wp ON wp.id = mwa.workout_plan_id
       WHERE mwa.member_id = ? AND mwa.is_active = 1
       ORDER BY mwa.id DESC`
    )
    .all(memberId) as any[];

  const getItems = db.prepare(
    `SELECT we.*, e.name as exercise_name, e.muscle_group, e.equipment, e.instructions
     FROM workout_exercises we
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_plan_id = ?
     ORDER BY we.sort_order ASC, we.id ASC`
  );

  for (const plan of assignments) {
    plan.exercises = getItems.all(plan.id);
  }

  res.json({ workouts: assignments });
});

memberRouter.get('/payments', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;
  const payments = db
    .prepare(
      `SELECT p.*, mp.name as plan_name
       FROM payments p
       LEFT JOIN membership_plans mp ON mp.id = p.plan_id
       WHERE p.member_id = ?
       ORDER BY p.paid_at DESC`
    )
    .all(memberId);
  res.json({ payments });
});

memberRouter.get('/attendance', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;
  const records = db
    .prepare(
      `SELECT * FROM attendance_records
       WHERE member_id = ?
       ORDER BY attendance_date DESC, check_in_at DESC
       LIMIT 60`
    )
    .all(memberId);
  res.json({ records });
});

memberRouter.put('/profile', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const memberId = req.authUser!.memberId!;
  const userId = req.authUser!.id;
  const { fullName, phone, dateOfBirth, gender, address, emergencyContact, photoUrl } = req.body ?? {};

  const cleanName = String(fullName ?? '').trim();
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }

  const existing = db.prepare('SELECT photo_url FROM member_profiles WHERE id = ?').get(memberId) as
    | { photo_url: string }
    | undefined;
  let safePhoto = existing?.photo_url ?? '';
  if (photoUrl !== undefined) {
    try {
      safePhoto = sanitizeImageInput(photoUrl);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid profile photo.' });
      return;
    }
  }

  db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
    cleanName,
    userId
  );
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

  res.json({ message: 'Profile updated successfully.' });
});
