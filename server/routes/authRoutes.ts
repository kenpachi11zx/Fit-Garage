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
import { isValidEmail } from '../utils.ts';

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

authRouter.post('/setup-admin', (req, res) => {
  const status = needsAdminSetupFlag();
  if (!status.needsAdminSetup) {
    res.status(403).json({ error: 'Administrator account is already configured.' });
    return;
  }

  const { fullName, email, password } = req.body ?? {};
  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPass = String(password ?? '');

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Admin name must be at least 2 characters.' });
    return;
  }
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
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
    .prepare(`INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'Admin', ?)`)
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

authRouter.post('/register', (req, res) => {
  const { fullName, email, password, phone, dateOfBirth, gender, address } = req.body ?? {};
  const cleanName = String(fullName ?? '').trim();
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  const rawPass = String(password ?? '');
  const cleanPhone = String(phone ?? '').trim();
  const cleanDob = String(dateOfBirth ?? '').trim();
  const cleanGender = String(gender ?? 'Prefer not to say').trim();
  const cleanAddress = String(address ?? '').trim();

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (rawPass.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(rawPass);

  // Strictly enforce role = 'Member' on public registration
  const userRes = db
    .prepare(`INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'Member', ?)`)
    .run(cleanEmail, passwordHash, cleanName);
  const userId = Number(userRes.lastInsertRowid);

  const memberCode = `FG-${1000 + userId}`;
  const profileRes = db
    .prepare(
      `INSERT INTO member_profiles (user_id, member_code, phone, date_of_birth, gender, address, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Active')`
    )
    .run(userId, memberCode, cleanPhone, cleanDob, cleanGender, cleanAddress);
  const memberId = Number(profileRes.lastInsertRowid);

  const token = signAuthToken({ sub: userId, email: cleanEmail, role: 'Member' });

  res.status(201).json({
    token,
    user: {
      id: userId,
      email: cleanEmail,
      role: 'Member',
      fullName: cleanName,
      memberId,
      memberCode,
    },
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
      `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, m.id as member_id, m.member_code, m.status as member_status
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
      }
    | undefined;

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
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail) as
    | { id: number }
    | undefined;

  if (user) {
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
