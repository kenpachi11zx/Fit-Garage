import { Router } from 'express';
import { getDb, syncExpiredSubscriptions } from '../db.ts';
import { verifyEmailAddress } from '../utils.ts';

export const publicRouter = Router();

publicRouter.get('/home', (_req, res) => {
  const db = getDb();
  syncExpiredSubscriptions(db);

  const settingsRows = db.prepare('SELECT key, value FROM gym_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const settings: Record<string, string> = {};
  for (const r of settingsRows) settings[r.key] = r.value;

  const plans = db
    .prepare(
      `SELECT id, name, tagline, duration_days, price, features_json
       FROM membership_plans
       WHERE is_public = 1 AND is_active = 1
       ORDER BY price ASC`
    )
    .all()
    .map((p: any) => ({
      ...p,
      features: JSON.parse(p.features_json || '[]') as string[],
    }));

  const trainers = db
    .prepare(
      `SELECT id, full_name, specialization, qualifications, experience_years, bio, photo_url, availability_schedule, is_available, is_featured
       FROM trainer_profiles
       ORDER BY is_featured DESC, experience_years DESC`
    )
    .all();

  const gallery = db
    .prepare(
      `SELECT id, title, category, image_url, caption
       FROM gallery_images
       ORDER BY sort_order ASC, id DESC`
    )
    .all();

  const testimonials = db
    .prepare(
      `SELECT id, author_name, author_role, quote, metric_highlight, before_image_url, after_image_url
       FROM testimonials
       WHERE is_published = 1
       ORDER BY id DESC`
    )
    .all();

  const videos = db
    .prepare(
      `SELECT id, title, subtitle, video_url, poster_url
       FROM community_videos
       WHERE is_published = 1
       ORDER BY sort_order ASC, id DESC`
    )
    .all();

  const activeMemberCount = (
    db.prepare(`SELECT COUNT(*) as c FROM member_profiles WHERE status = 'Active'`).get() as { c: number }
  ).c;

  res.json({
    settings,
    plans,
    trainers,
    gallery,
    testimonials,
    videos,
    stats: {
      activeMembers: activeMemberCount,
      trainersCount: trainers.length,
      plansCount: plans.length,
    },
  });
});

publicRouter.post('/enquiries', async (req, res) => {
  const { name, email, phone, subject, message } = req.body ?? {};
  const cleanName = String(name ?? '').trim();
  const cleanPhone = String(phone ?? '').trim();
  const cleanSubject = String(subject ?? 'Membership Enquiry').trim();
  const cleanMessage = String(message ?? '').trim();

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  const emailCheck = await verifyEmailAddress(String(email ?? ''));
  if (!emailCheck.ok) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  const cleanEmail = emailCheck.email;
  if (cleanMessage.length < 10) {
    res.status(400).json({ error: 'Please include at least 10 characters in your message.' });
    return;
  }

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO contact_enquiries (name, email, phone, subject, message, status)
       VALUES (?, ?, ?, ?, ?, 'New')`
    )
    .run(cleanName, cleanEmail, cleanPhone, cleanSubject, cleanMessage);

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    message: 'Your enquiry has been received by the Fit Garage team.',
  });
});
