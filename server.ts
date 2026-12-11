import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getDb } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import { requireAuth, type AuthenticatedRequest } from './server/auth.ts';
import { publicRouter } from './server/routes/publicRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { memberRouter } from './server/routes/memberRoutes.ts';

async function startServer() {
  // Initialize SQLite database & seed initial Fit Garage data
  seedDatabaseIfEmpty();

  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Serve uploaded images safely
  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir, { maxAge: '1d' }));
  app.use('/src/assets/images', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  });

  // Mount API routes
  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/member', memberRouter);

  // Shared Receipt endpoint (Admin or owning Member only)
  app.get('/api/payments/:id/receipt', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const paymentId = Number(req.params.id);
    const payment = db
      .prepare(
        `SELECT p.*, u.full_name as member_name, u.email as member_email,
                m.member_code, m.phone as member_phone, m.address as member_address,
                mp.name as plan_name, mp.duration_days
         FROM payments p
         JOIN member_profiles m ON m.id = p.member_id
         JOIN users u ON u.id = m.user_id
         LEFT JOIN membership_plans mp ON mp.id = p.plan_id
         WHERE p.id = ?`
      )
      .get(paymentId) as any;

    if (!payment) {
      res.status(404).json({ error: 'Receipt not found.' });
      return;
    }
    if (req.authUser!.role !== 'Admin' && payment.member_id !== req.authUser!.memberId) {
      res.status(403).json({ error: 'You are not authorized to view this receipt.' });
      return;
    }

    const settingsRows = db.prepare('SELECT key, value FROM gym_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const gym: Record<string, string> = {};
    for (const s of settingsRows) gym[s.key] = s.value;

    if (typeof payment.member_email === 'string' && payment.member_email.endsWith('@offline.fitgarage.local')) {
      payment.member_email = '';
    }

    res.json({
      receipt: payment,
      gym: {
        name: gym.gym_name || 'Fit Garage',
        address: gym.address || '',
        phone: gym.phone || '',
        email: gym.email || '',
        currencySymbol: gym.currency_symbol || '₹',
      },
    });
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Mount Vite middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fit Garage server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fit Garage server:', err);
  process.exit(1);
});
