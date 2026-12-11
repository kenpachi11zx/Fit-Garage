import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, syncExpiredSubscriptions } from '../db.ts';
import {
  hashPassword,
  requireAuth,
  sha256Hex,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.ts';
import { isValidEmail, verifyEmailAddress } from '../utils.ts';
import { isEmailDeliveryConfigured, maskEmail, sendEmail } from '../mailer.ts';

export const authRouter = Router();

function needsAdminSetupFlag(): { needsAdminSetup: boolean; envConfigured: boolean } {
  const db = getDb();
  const envConfigured = Boolean(
    process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim()
  );
  const adminCount = (
    db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'Admin'`).get() as { c: number }
  ).c;
  return {
    needsAdminSetup: adminCount === 0 && !envConfigured,
    envConfigured,
  };
}

authRouter.get('/admin-setup-status', (_req, res) => {
  res.json(needsAdminSetupFlag());
});

authRouter.post('/setup-admin', async (req, res) => {
  const status = needsAdminSetupFlag();
  if (!status.needsAdminSetup) {
    res.status(403).json({ error: 'Administrator account is already configured.' });
    return;
  }

  const { fullName, email, password } = req.body ?? {};
  const cleanName = String(fullName ?? '').trim();
  const rawPass = String(password ?? '');

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Admin name must be at least 2 characters.' });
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

  const userId = Number(result.lastInsertRowid);
  const token = signAuthToken({ sub: userId, email: cleanEmail, role: 'Admin' });

  res.status(201).json({
    token,
    user: {
      id: userId,
      email: cleanEmail,
      role: 'Admin',
      fullName: cleanName,
      memberId: null,
      memberCode: null,
    },
  });
});

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

function contactMatchesMember(contact: string, memberEmail: string, memberPhone: string): boolean {
  const cleanContact = contact.trim();
  if (!cleanContact) return false;

  if (cleanContact.toLowerCase() === memberEmail.trim().toLowerCase()) {
    return true;
  }

  const inputDigits = normalizePhoneDigits(cleanContact);
  const storedDigits = normalizePhoneDigits(memberPhone || '');
  if (inputDigits.length >= 7 && storedDigits.length >= 7) {
    if (inputDigits === storedDigits) return true;
    if (inputDigits.length >= 10 && storedDigits.endsWith(inputDigits.slice(-10))) return true;
    if (storedDigits.length >= 10 && inputDigits.endsWith(storedDigits.slice(-10))) return true;
  }

  return false;
}

interface InviteLookupRow {
  invite_id: number;
  invite_code: string;
  invite_status: 'Unused' | 'Used' | 'Revoked';
  expires_at: string;
  member_id: number;
  member_code: string;
  member_status: string;
  account_type: 'online' | 'offline';
  phone: string;
  user_id: number;
  email: string;
  full_name: string;
}

function findAndValidateInvite(
  rawCode: unknown,
  rawContact: unknown
): { ok: true; record: InviteLookupRow } | { ok: false; status: number; error: string } {
  const db = getDb();
  const code = String(rawCode ?? '').trim().toUpperCase();
  const contact = String(rawContact ?? '').trim();

  if (!code || !contact) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter your Invite Code (or Member ID) and your registered email or phone number.',
    };
  }

  let row = db
    .prepare(
      `SELECT mi.id as invite_id, mi.invite_code, mi.status as invite_status, mi.expires_at,
              m.id as member_id, m.member_code, m.status as member_status, m.account_type, m.phone,
              u.id as user_id, u.email, u.full_name
       FROM member_invites mi
       JOIN member_profiles m ON m.id = mi.member_id
       JOIN users u ON u.id = m.user_id
       WHERE UPPER(mi.invite_code) = ?
       ORDER BY mi.id DESC
       LIMIT 1`
    )
    .get(code) as InviteLookupRow | undefined;

  if (!row) {
    row = db
      .prepare(
        `SELECT mi.id as invite_id, mi.invite_code, mi.status as invite_status, mi.expires_at,
                m.id as member_id, m.member_code, m.status as member_status, m.account_type, m.phone,
                u.id as user_id, u.email, u.full_name
         FROM member_invites mi
         JOIN member_profiles m ON m.id = mi.member_id
         JOIN users u ON u.id = m.user_id
         WHERE UPPER(m.member_code) = ?
         ORDER BY CASE mi.status WHEN 'Unused' THEN 0 WHEN 'Used' THEN 1 ELSE 2 END, mi.id DESC
         LIMIT 1`
      )
      .get(code) as InviteLookupRow | undefined;
  }

  if (!row || !contactMatchesMember(contact, row.email, row.phone)) {
    return {
      ok: false,
      status: 400,
      error:
        'Invalid invite details. Please verify your Invite Code and registered email or phone number, or contact Fit Garage front desk staff.',
    };
  }

  if (row.account_type === 'offline' || row.member_status === 'Offline') {
    return {
      ok: false,
      status: 403,
      error:
        'This is an offline gym membership. Ask Fit Garage front desk staff to enable online access.',
    };
  }

  if (row.invite_status === 'Used') {
    return {
      ok: false,
      status: 400,
      error:
        'This invite code has already been used. Please sign in with your password or contact Fit Garage front desk staff.',
    };
  }

  if (row.invite_status === 'Revoked') {
    return {
      ok: false,
      status: 400,
      error:
        'This invite code has been revoked. Please contact Fit Garage front desk staff to request a new invite.',
    };
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    return {
      ok: false,
      status: 400,
      error:
        'This invite code has expired. Please contact Fit Garage front desk staff to issue a new invite.',
    };
  }

  return { ok: true, record: row };
}

authRouter.post('/register', (_req, res) => {
  res.status(403).json({
    error:
      'Open self-registration is disabled. Please activate your account with an invite code issued by Fit Garage staff.',
  });
});

async function issueAndSendActivationOtp(
  userId: number,
  email: string,
  fullName: string
): Promise<void> {
  const db = getDb();
  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(`DELETE FROM email_verification_codes WHERE user_id = ? AND verified_at IS NULL`).run(
    userId
  );
  db.prepare(
    `INSERT INTO email_verification_codes (user_id, email, code_hash, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(userId, email, sha256Hex(otp), expiresAt);

  await sendEmail({
    to: email,
    subject: 'Fit Garage — Your Email Verification Code',
    text: `Hi ${fullName},\n\nYour Fit Garage email verification code is: ${otp}\n\nThis code expires in 15 minutes. If you did not request account activation, please ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;background:#090909;color:#F5F5F5;padding:24px;border-radius:8px;max-width:480px;">
      <h2 style="margin:0 0 12px;color:#E50914;">Fit Garage Email Verification</h2>
      <p style="margin:0 0 16px;color:#D4D4D8;">Hi ${fullName.replace(/[<>&"]/g, '')}, use the 6-digit code below to verify your email address and activate your Fit Garage member account:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace;background:#171719;color:#E50914;padding:14px 18px;border-radius:8px;text-align:center;border:1px solid #292929;">${otp}</div>
      <p style="margin:16px 0 0;font-size:12px;color:#A1A1AA;">This code expires in 15 minutes. If you did not request this, please contact Fit Garage front desk staff.</p>
    </div>`,
  });
}

authRouter.post('/verify-invite', async (req, res) => {
  const { code, contact } = req.body ?? {};
  const result = findAndValidateInvite(code, contact);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  const { record } = result;
  const requiresEmailOtp = isEmailDeliveryConfigured();

  if (requiresEmailOtp) {
    try {
      await issueAndSendActivationOtp(record.user_id, record.email, record.full_name);
    } catch {
      res.status(502).json({
        error:
          'Unable to send verification code to your email right now. Please try again or contact Fit Garage front desk staff.',
      });
      return;
    }
  }

  res.json({
    valid: true,
    fullName: record.full_name,
    memberCode: record.member_code,
    inviteCode: record.invite_code,
    email: record.email,
    maskedEmail: maskEmail(record.email),
    requiresEmailOtp,
    expiresAt: record.expires_at,
  });
});

authRouter.post('/resend-activation-otp', async (req, res) => {
  if (!isEmailDeliveryConfigured()) {
    res.status(400).json({ error: 'Email OTP verification is not active on this server.' });
    return;
  }

  const { code, contact } = req.body ?? {};
  const result = findAndValidateInvite(code, contact);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  const { record } = result;
  const db = getDb();
  const recent = db
    .prepare(
      `SELECT created_at FROM email_verification_codes
       WHERE user_id = ? AND verified_at IS NULL
       ORDER BY id DESC LIMIT 1`
    )
    .get(record.user_id) as { created_at: string } | undefined;

  if (recent) {
    const ageMs = Date.now() - new Date(`${recent.created_at}Z`).getTime();
    if (Number.isFinite(ageMs) && ageMs < 30 * 1000) {
      res.status(429).json({
        error: 'Please wait 30 seconds before requesting another verification code.',
      });
      return;
    }
  }

  try {
    await issueAndSendActivationOtp(record.user_id, record.email, record.full_name);
  } catch {
    res.status(502).json({
      error: 'Unable to send verification code right now. Please try again shortly.',
    });
    return;
  }

  res.json({
    message: `A fresh 6-digit verification code was sent to ${maskEmail(record.email)}.`,
  });
});

authRouter.post('/activate-account', (req, res) => {
  const { code, contact, otp, password, confirmPassword } = req.body ?? {};
  const rawPass = String(password ?? '');
  const rawConfirm = String(confirmPassword ?? '');

  if (rawPass.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (rawPass !== rawConfirm) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const db = getDb();
  const result = findAndValidateInvite(code, contact);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  const { record } = result;
  const requiresEmailOtp = isEmailDeliveryConfigured();
  let verifiedOtpId: number | null = null;

  if (requiresEmailOtp) {
    const cleanOtp = String(otp ?? '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({
        error: 'Please enter the 6-digit verification code sent to your email address.',
      });
      return;
    }

    const otpRow = db
      .prepare(
        `SELECT id, code_hash, attempts, expires_at
         FROM email_verification_codes
         WHERE user_id = ? AND email = ? AND verified_at IS NULL
         ORDER BY id DESC LIMIT 1`
      )
      .get(record.user_id, record.email) as
      | { id: number; code_hash: string; attempts: number; expires_at: string }
      | undefined;

    if (!otpRow) {
      res.status(400).json({
        error: 'No active email verification code found. Please request a new code.',
      });
      return;
    }

    if (otpRow.attempts >= 5) {
      res.status(400).json({
        error: 'Too many incorrect verification attempts. Please request a new 6-digit code.',
      });
      return;
    }

    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({
        error: 'Your 6-digit verification code has expired. Please request a new code.',
      });
      return;
    }

    const incomingBuf = Buffer.from(sha256Hex(cleanOtp), 'hex');
    const storedBuf = Buffer.from(otpRow.code_hash, 'hex');
    if (incomingBuf.length !== storedBuf.length || !crypto.timingSafeEqual(incomingBuf, storedBuf)) {
      const nextAttempts = otpRow.attempts + 1;
      db.prepare(`UPDATE email_verification_codes SET attempts = ? WHERE id = ?`).run(
        nextAttempts,
        otpRow.id
      );
      const remaining = Math.max(0, 5 - nextAttempts);
      res.status(400).json({
        error:
          remaining > 0
            ? `Incorrect email verification code (${remaining} attempt${remaining === 1 ? '' : 's'} left).`
            : 'Too many incorrect verification attempts. Please request a new 6-digit code.',
      });
      return;
    }

    verifiedOtpId = otpRow.id;
  }

  const passwordHash = hashPassword(rawPass);

  try {
    db.exec('BEGIN IMMEDIATE;');
    const redeemRes = db
      .prepare(
        `UPDATE member_invites
         SET status = 'Used', used_at = datetime('now')
         WHERE id = ? AND status = 'Unused'`
      )
      .run(record.invite_id);

    if (redeemRes.changes !== 1) {
      db.exec('ROLLBACK;');
      res.status(400).json({
        error:
          'This invite code is no longer valid or was already redeemed. Please contact Fit Garage front desk staff.',
      });
      return;
    }

    if (verifiedOtpId !== null) {
      db.prepare(
        `UPDATE email_verification_codes SET verified_at = datetime('now') WHERE id = ?`
      ).run(verifiedOtpId);
      db.prepare(
        `UPDATE users
         SET password_hash = ?, email_verified = 1, email_verified_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(passwordHash, record.user_id);
    } else {
      db.prepare(
        `UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(passwordHash, record.user_id);
    }

    db.prepare(
      `UPDATE member_profiles SET status = 'Active', updated_at = datetime('now') WHERE id = ?`
    ).run(record.member_id);
    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    res.status(500).json({ error: 'Unable to activate account right now. Please try again.' });
    return;
  }

  res.json({
    message: 'Your Fit Garage account is now active. Please sign in with your email and new password.',
    email: record.email,
    emailVerified: requiresEmailOtp,
  });
});

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPass = String(password ?? '');

  if (!isValidEmail(cleanEmail) || !rawPass) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  syncExpiredSubscriptions(db);

  const user = db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, m.id as member_id, m.member_code, m.status as member_status, m.account_type
       FROM users u
       LEFT JOIN member_profiles m ON m.user_id = u.id
       WHERE u.email = ?`
    )
    .get(cleanEmail) as
    | {
        id: number;
        email: string;
        password_hash: string;
        role: 'Admin' | 'Member';
        full_name: string;
        member_id: number | null;
        member_code: string | null;
        member_status: string | null;
        account_type: 'online' | 'offline' | null;
      }
    | undefined;

  if (
    user &&
    user.role === 'Member' &&
    (user.account_type === 'offline' ||
      user.member_status === 'Offline' ||
      user.password_hash === '!OFFLINE_MEMBER!')
  ) {
    res.status(403).json({
      error:
        'This is an offline gym membership. Ask Fit Garage front desk staff to enable online access.',
    });
    return;
  }

  if (
    user &&
    user.role === 'Member' &&
    (user.member_status === 'Pending Activation' || user.password_hash === '!PENDING_ACTIVATION!')
  ) {
    res.status(403).json({
      error:
        'Your account is pending activation. Please activate your account using your Fit Garage invite code first.',
    });
    return;
  }

  if (!user || !verifyPassword(rawPass, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.role === 'Member' && user.member_status === 'Inactive') {
    res.status(403).json({ error: 'Your member account is deactivated. Please contact gym reception.' });
    return;
  }

  const token = signAuthToken({ sub: user.id, email: user.email, role: user.role });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
      memberId: user.member_id ?? null,
      memberCode: user.member_code ?? null,
    },
  });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const cur = String(currentPassword ?? '');
  const next = String(newPassword ?? '');

  if (!cur || next.length < 8) {
    res.status(400).json({ error: 'Current password and a new password (8+ characters) are required.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.authUser!.id) as { id: number; password_hash: string } | undefined;

  if (!user || !verifyPassword(cur, user.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(next),
    user.id
  );
  res.json({ message: 'Password updated successfully.' });
});

authRouter.post('/forgot-password', (req, res) => {
  const cleanEmail = String(req.body?.email ?? '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT u.id, u.password_hash, m.status as member_status, m.account_type
       FROM users u
       LEFT JOIN member_profiles m ON m.user_id = u.id
       WHERE u.email = ?`
    )
    .get(cleanEmail) as
    | {
        id: number;
        password_hash: string;
        member_status: string | null;
        account_type: 'online' | 'offline' | null;
      }
    | undefined;

  if (
    user &&
    user.account_type !== 'offline' &&
    user.member_status !== 'Offline' &&
    user.password_hash !== '!OFFLINE_MEMBER!'
  ) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
    ).run(user.id, sha256Hex(rawToken), expiresAt);
  }

  res.json({
    message:
      'If an account matches that email, a password reset request has been logged. Contact Fit Garage reception or your Admin for your one-time reset code.',
  });
});

authRouter.post('/reset-password', (req, res) => {
  const { token, newPassword } = req.body ?? {};
  const cleanToken = String(token ?? '').trim();
  const nextPass = String(newPassword ?? '');

  if (!cleanToken || nextPass.length < 8) {
    res.status(400).json({ error: 'A valid reset token and a new password (8+ characters) are required.' });
    return;
  }

  const db = getDb();
  const tokenHash = sha256Hex(cleanToken);
  const record = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | { id: number; user_id: number; expires_at: string; used_at: string | null }
    | undefined;

  if (!record || record.used_at || new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(nextPass),
    record.user_id
  );
  db.prepare(`UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?`).run(
    record.id
  );

  res.json({ message: 'Your password has been reset. You may now sign in.' });
});
