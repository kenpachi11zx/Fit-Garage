import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { addDaysToIsoDate, getDb, syncExpiredSubscriptions, syncTrainerForPlan } from './db.ts';
import { hashPassword } from './auth.ts';

function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function isoDateTimeDaysAgo(daysAgo: number, hour = 10, minute = 15): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function ensureConfiguredAdminFromEnv(db: DatabaseSync): void {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!envEmail || !envPassword) return;

  const existing = db
    .prepare('SELECT id, role FROM users WHERE email = ?')
    .get(envEmail) as { id: number; role: string } | undefined;

  const passwordHash = hashPassword(envPassword);
  if (existing) {
    db.prepare(
      `UPDATE users SET password_hash = ?, role = 'Admin', updated_at = datetime('now') WHERE id = ?`
    ).run(passwordHash, existing.id);
  } else {
    db.prepare(
      `INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'Admin', 'Fit Garage Director')`
    ).run(envEmail, passwordHash);
  }
}

const CHHAYGAON_PLANS = [
  {
    name: 'Registration + Month 1',
    tagline: '₹1,500 one-time registration + ₹500 first month',
    duration_days: 30,
    price: 2000,
    features: [
      '₹1,500 one-time registration fee included',
      '₹500 first month unlimited gym floor access',
      'Member portal attendance & digital receipts',
      'Renew monthly thereafter at ₹500 / month',
    ],
    is_public: 1,
  },
  {
    name: 'Monthly Membership',
    tagline: 'Standard monthly floor access (₹500 / month)',
    duration_days: 30,
    price: 500,
    features: [
      'Unlimited gym equipment & strength floor access',
      'Digital check-in & workout plan portal',
      'For registered members (₹1,500 registration paid)',
    ],
    is_public: 1,
  },
  {
    name: 'PT — Niranjan Barman',
    tagline: 'Personal Training with Coach Niranjan Barman',
    duration_days: 30,
    price: 3000,
    features: [
      '1-on-1 Personal Training with Niranjan Barman',
      'Custom weekly workout & barbell form coaching',
      'Full monthly gym floor access included',
    ],
    is_public: 1,
  },
  {
    name: 'PT — Mridul Singha',
    tagline: 'Elite Personal Training with Coach Mridul Singha',
    duration_days: 30,
    price: 5000,
    features: [
      'Intensive 1-on-1 coaching with Mridul Singha',
      'Tailored strength, hypertrophy & conditioning split',
      'Weekly progress check-ins & full gym access',
    ],
    is_public: 1,
  },
];

const OFFICIAL_TRAINERS = [
  {
    full_name: 'Niranjan Barman',
    specialization: 'Personal Training & Strength Conditioning (PT ₹3,000/mo)',
    qualifications: 'Certified Personal Trainer & Strength Coach',
    experience_years: 5,
    bio: 'Personal trainer focused on foundational strength, compound lifting technique, fat loss, and consistent progressive overload.',
    photo_url: '',
    availability_schedule: 'Mon-Sat · 06:00 - 20:00',
    is_available: 1,
    is_featured: 1,
  },
  {
    full_name: 'Mridul Singha',
    specialization: 'Elite Personal Training & Athletic Transformation (PT ₹5,000/mo)',
    qualifications: 'Senior Personal Training & Conditioning Specialist',
    experience_years: 7,
    bio: 'Senior personal training specialist delivering structured hypertrophy programming, body recomposition, and high-accountability 1-on-1 coaching.',
    photo_url: '',
    availability_schedule: 'Mon-Sat · 06:00 - 21:00',
    is_available: 1,
    is_featured: 1,
  },
];

const CHHAYGAON_GALLERY = [
  {
    title: 'Illuminated Free Weights & Mirror Zone',
    category: 'Free Weights',
    image_url: '/src/assets/images/fg_dumbbell_mirror_1796738597023.jpg',
    caption: 'Warm LED-backlit wall mirror, paired dumbbell racks, adjustable benches, and dip station.',
  },
  {
    title: 'Dual Cable Crossover & Main Floor',
    category: 'Facility',
    image_url: '/src/assets/images/fg_cable_floor_1796738594984.jpg',
    caption: 'Multi-station cable crossover rig, padded tile training zone, and full upper-body rigs.',
  },
  {
    title: 'Cardio & Spin Studio',
    category: 'Cardio',
    image_url: '/src/assets/images/fg_cardio_zone_1796738596453.jpg',
    caption: 'Twin MAXPRO motorized treadmills, commercial spin bikes, and dedicated core conditioning bench.',
  },
  {
    title: 'Power Rack & Gymnastic Rings Bay',
    category: 'Strength',
    image_url: '/src/assets/images/fg_power_rack_1796738617694.jpg',
    caption: 'Heavy-duty squat cage with overhead pull-up bar, wooden rings, and Olympic barbell station.',
  },
  {
    title: 'Heavy Leg Press Action Station',
    category: 'Strength',
    image_url: '/src/assets/images/fg_hero_legpress_1796738595131.jpg',
    caption: '45-degree plate-loaded leg press and cable selectorized stacks built for heavy lower-body iron.',
  },
  {
    title: 'Hack Squat & Calf Training Bay',
    category: 'Strength',
    image_url: '/src/assets/images/fg_squat_machines_1796738616906.jpg',
    caption: 'Dedicated lower-body machine lineup featuring hack squat and plate-loaded squat stations.',
  },
  {
    title: 'Flat & Incline Bench Press Zone',
    category: 'Free Weights',
    image_url: '/src/assets/images/fg_bench_zone_1796738618309.jpg',
    caption: 'Flat barbell press rack, adjustable incline benches, and plate-loaded chest press in front of LED mirrors.',
  },
  {
    title: 'Lat Pulldown & Upper Back Stack',
    category: 'Strength',
    image_url: '/src/assets/images/fg_pulldown_stack_1796738643304.jpg',
    caption: 'Selectorized lat pulldown, low cable row, and pec-fly conditioning machines.',
  },
  {
    title: 'T-Bar Row & Leg Extension Station',
    category: 'Strength',
    image_url: '/src/assets/images/fg_tbar_row_1796738620470.jpg',
    caption: 'Plate-loaded T-bar row platform paired with leg extension and hamstring curl isolation benches.',
  },
];

function applyChhaygaonConfigIfNeeded(db: DatabaseSync): void {
  const ensureSetting = db.prepare(
    `INSERT OR IGNORE INTO gym_settings (key, value) VALUES (?, ?)`
  );
  ensureSetting.run('upi_id', '8811899433@ybl');
  ensureSetting.run('upi_payee_name', 'Fit Garage');

  const versionRow = db
    .prepare(`SELECT value FROM gym_settings WHERE key = 'config_version'`)
    .get() as { value: string } | undefined;

  if (versionRow?.value === 'chhaygaon_v4') {
    return;
  }

  const upsertSetting = db.prepare(
    `INSERT INTO gym_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );

  if (versionRow?.value !== 'chhaygaon_v2' && versionRow?.value !== 'chhaygaon_v3') {
    upsertSetting.run('address', '29WM+8V4, Ukiam Rd, Ratanpur, Chhaygaon, Assam 781124');
    upsertSetting.run('phone', '+91 88118 99433');
    upsertSetting.run('maps_url', 'https://maps.app.goo.gl/nRrFPdoMvHNzBbcX7');
    upsertSetting.run('email', 'concierge@fitgarage.club');
    upsertSetting.run('registration_fee', '1500');
    upsertSetting.run('monthly_fee', '500');
    upsertSetting.run(
      'announcement_text',
      'New Registration ₹1,500 · Monthly Membership ₹500 · Personal Training from ₹3,000/mo at Fit Garage Chhaygaon.'
    );

    // Sync Trainers: keep ONLY Niranjan Barman and Mridul Singha
    db.prepare(`DELETE FROM trainer_assignments`).run();
    db.prepare(`DELETE FROM trainer_profiles`).run();

    const insertTrainer = db.prepare(
      `INSERT INTO trainer_profiles (full_name, specialization, qualifications, experience_years, bio, photo_url, availability_schedule, is_available, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of OFFICIAL_TRAINERS) {
      insertTrainer.run(
        t.full_name,
        t.specialization,
        t.qualifications,
        t.experience_years,
        t.bio,
        t.photo_url,
        t.availability_schedule,
        t.is_available,
        t.is_featured
      );
    }

    // Update Membership Plans in-place so existing subscriptions/payments keep valid foreign keys
    const existingPlans = db
      .prepare('SELECT id FROM membership_plans ORDER BY id ASC')
      .all() as Array<{ id: number }>;

    CHHAYGAON_PLANS.forEach((p, idx) => {
      if (existingPlans[idx]) {
        db.prepare(
          `UPDATE membership_plans
           SET name = ?, tagline = ?, duration_days = ?, price = ?, features_json = ?, is_public = ?, is_active = 1, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          p.name,
          p.tagline,
          p.duration_days,
          p.price,
          JSON.stringify(p.features),
          p.is_public,
          existingPlans[idx].id
        );
      } else {
        db.prepare(
          `INSERT INTO membership_plans (name, tagline, duration_days, price, features_json, is_public, is_active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`
        ).run(
          p.name,
          p.tagline,
          p.duration_days,
          p.price,
          JSON.stringify(p.features),
          p.is_public
        );
      }
    });

    // Remove old placeholder coach photos from gallery
    db.prepare(
      `DELETE FROM gallery_images WHERE title IN ('Strength Coaching Bench', 'Mobility & Technique Lab')`
    ).run();
  }

  if (versionRow?.value !== 'chhaygaon_v3') {
    // v3 migration: ensure ONLY members on PT plans keep a trainer assignment (non-PT members -> No PT)
    const members = db.prepare('SELECT id FROM member_profiles ORDER BY id ASC').all() as Array<{
      id: number;
    }>;
    const getLatestPlan = db.prepare(
      `SELECT mp.name as plan_name
       FROM member_subscriptions ms
       JOIN membership_plans mp ON mp.id = ms.plan_id
       WHERE ms.member_id = ?
       ORDER BY ms.id DESC LIMIT 1`
    );
    for (const m of members) {
      const latest = getLatestPlan.get(m.id) as { plan_name: string } | undefined;
      syncTrainerForPlan(db, m.id, latest?.plan_name ?? '');
    }
  }

  // v4 migration: replace placeholder stock gallery URLs with curated real Fit Garage photos
  db.prepare(
    `DELETE FROM gallery_images WHERE image_url LIKE '%hero_fit_garage%' OR image_url LIKE '%facility_strength_zone%'`
  ).run();
  const existingTitles = new Set(
    (db.prepare(`SELECT title FROM gallery_images`).all() as Array<{ title: string }>).map(
      (r) => r.title
    )
  );
  const insertGallery = db.prepare(
    `INSERT INTO gallery_images (title, category, image_url, caption, sort_order) VALUES (?, ?, ?, ?, ?)`
  );
  CHHAYGAON_GALLERY.forEach((g, idx) => {
    if (!existingTitles.has(g.title)) {
      insertGallery.run(g.title, g.category, g.image_url, g.caption, idx + 1);
    }
  });

  const currentFac = db
    .prepare(`SELECT value FROM gym_settings WHERE key = 'facilities_json'`)
    .get() as { value: string } | undefined;
  if (!currentFac || currentFac.value.includes('Calibrated Barbell & Rack Bays')) {
    upsertSetting.run(
      'facilities_json',
      JSON.stringify([
        {
          title: 'Power Racks, Benches & Free Weights',
          detail:
            'Paired dumbbells, Olympic barbells, flat/incline benches, and LED-mirrored lifting bays.',
        },
        {
          title: 'Heavy Lower Body & Plate Machines',
          detail:
            '45-degree leg press, hack squat, T-bar row, and plate-loaded leg extension stations.',
        },
        {
          title: 'Dual Cable Crossover & Lat Towers',
          detail: 'Full selectorized cable stacks, lat pulldown, seated row, and pec-fly attachments.',
        },
        {
          title: 'Cardio & Personal Training Desk',
          detail:
            'MAXPRO treadmills, spin bikes, and 1-on-1 coaching with Niranjan Barman and Mridul Singha.',
        },
      ])
    );
  }

  upsertSetting.run('config_version', 'chhaygaon_v4');
}

export function seedDatabaseIfEmpty(): void {
  const db = getDb();
  ensureConfiguredAdminFromEnv(db);

  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM gym_settings').get() as { c: number })
    .c;
  if (settingsCount > 0) {
    applyChhaygaonConfigIfNeeded(db);
    syncExpiredSubscriptions(db);
    return;
  }

  const defaultSettings: Record<string, string> = {
    gym_name: 'Fit Garage',
    tagline: 'Industrial Strength & Athletic Conditioning · Chhaygaon',
    hero_headline: 'Built for Heavy Iron and Measurable Progress.',
    hero_subtitle:
      'Fit Garage pairs competition-grade strength equipment, structured periodized programming, and dedicated personal training in Ratanpur, Chhaygaon.',
    about_title: 'An Industrial Performance Facility Engineered for Serious Training.',
    about_description:
      'Located on Ukiam Rd in Ratanpur, Chhaygaon, Fit Garage eliminates gimmicks. Every square meter is built for barbell strength, conditioning, and guided personal training.',
    announcement_text:
      'New Registration ₹1,500 · Monthly Membership ₹500 · Personal Training from ₹3,000/mo at Fit Garage Chhaygaon.',
    address: '29WM+8V4, Ukiam Rd, Ratanpur, Chhaygaon, Assam 781124',
    phone: '+91 88118 99433',
    maps_url: 'https://maps.app.goo.gl/nRrFPdoMvHNzBbcX7',
    email: 'concierge@fitgarage.club',
    opening_hours: 'Mon - Sat: 05:30 - 22:30 · Sun: 07:00 - 18:00',
    currency_symbol: '₹',
    registration_fee: '1500',
    monthly_fee: '500',
    upi_id: '8811899433@ybl',
    upi_payee_name: 'Fit Garage',
    config_version: 'chhaygaon_v4',
    facilities_json: JSON.stringify([
      {
        title: 'Power Racks, Benches & Free Weights',
        detail: 'Paired dumbbells, Olympic barbells, flat/incline benches, and LED-mirrored lifting bays.',
      },
      {
        title: 'Heavy Lower Body & Plate Machines',
        detail: '45-degree leg press, hack squat, T-bar row, and plate-loaded leg extension stations.',
      },
      {
        title: 'Dual Cable Crossover & Lat Towers',
        detail: 'Full selectorized cable stacks, lat pulldown, seated row, and pec-fly attachments.',
      },
      {
        title: 'Cardio & Personal Training Desk',
        detail: 'MAXPRO treadmills, spin bikes, and 1-on-1 coaching with Niranjan Barman and Mridul Singha.',
      },
    ]),
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO gym_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // Seed Membership Plans
  const insertPlan = db.prepare(
    `INSERT INTO membership_plans (name, tagline, duration_days, price, features_json, is_public, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  );
  const planIds: number[] = [];
  for (const p of CHHAYGAON_PLANS) {
    const res = insertPlan.run(
      p.name,
      p.tagline,
      p.duration_days,
      p.price,
      JSON.stringify(p.features),
      p.is_public
    );
    planIds.push(Number(res.lastInsertRowid));
  }

  // Seed ONLY Niranjan Barman and Mridul Singha as Trainers
  const insertTrainer = db.prepare(
    `INSERT INTO trainer_profiles (full_name, specialization, qualifications, experience_years, bio, photo_url, availability_schedule, is_available, is_featured)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const trainerIds: number[] = [];
  for (const t of OFFICIAL_TRAINERS) {
    const res = insertTrainer.run(
      t.full_name,
      t.specialization,
      t.qualifications,
      t.experience_years,
      t.bio,
      t.photo_url,
      t.availability_schedule,
      t.is_available,
      t.is_featured
    );
    trainerIds.push(Number(res.lastInsertRowid));
  }

  // Seed Exercises & Workout Plans
  const exercises = [
    ['Back Squat', 'Lower Body / Quads', 'Barbell & Rack', 'Brace core before unrack, descend to parallel with knees tracking toes, drive forcefully through midfoot.'],
    ['Romanian Deadlift', 'Posterior Chain', 'Barbell', 'Hinge hips backward with soft knee bend, keep barbell tight to thighs until hamstring stretch, lock out with glutes.'],
    ['Bench Press', 'Chest & Triceps', 'Barbell & Bench', 'Retract scapulae, plant feet firmly, lower bar to lower sternum under control, press vertically.'],
    ['Weighted Pull-Up', 'Upper Back & Lats', 'Pull-Up Rig', 'Initiate from dead hang by depressing shoulder blades, pull chest toward bar without kipping.'],
    ['Overhead Press', 'Shoulders & Core', 'Barbell', 'Squeeze glutes and quads, press bar directly overhead in a straight vertical path, finish with biceps by ears.'],
    ['Pendlay Row', 'Mid-Back & Lats', 'Barbell', 'Torso parallel to floor, pull bar explosively from dead stop to lower ribcage each rep.'],
    ['Sled Push', 'Conditioning & Lower', 'Prowler Sled', 'Lean forward at 45 degrees with locked arms and drive powerful short strides across the turf.'],
    ['Kettlebell Swing', 'Posterior Chain & Conditioning', 'Kettlebell', 'Snap hips forcefully from hinge to standing plank; arms act strictly as ropes guiding the bell.'],
    ['Walking Dumbbell Lunge', 'Quads & Glutes', 'Dumbbells', 'Step long enough for 90-degree knee angles, keep torso tall, drive off front heel.'],
    ['Hanging Leg Raise', 'Core', 'Pull-Up Rig', 'Control swing, curl pelvis upward toward ribcage rather than just lifting straight legs.'],
  ];

  const insertEx = db.prepare(
    'INSERT INTO exercises (name, muscle_group, equipment, instructions) VALUES (?, ?, ?, ?)'
  );
  const exIds: Record<string, number> = {};
  for (const [name, muscle, eq, instr] of exercises) {
    const r = insertEx.run(name, muscle, eq, instr);
    exIds[name] = Number(r.lastInsertRowid);
  }

  const insertWorkout = db.prepare(
    `INSERT INTO workout_plans (title, goal, difficulty, duration_weeks, description) VALUES (?, ?, ?, ?, ?)`
  );
  const wp1 = Number(
    insertWorkout.run(
      '4-Day Garage Strength Split',
      'Maximal Strength & Lean Mass',
      'Intermediate',
      8,
      'Four structured compound lifting days pairing heavy primary barbell lifts with targeted hypertrophy accessories.'
    ).lastInsertRowid
  );
  const wp2 = Number(
    insertWorkout.run(
      'Athletic Conditioning & Power',
      'Work Capacity & Fat Loss',
      'All Levels',
      6,
      'Combines lower-body power hinges with turf sled intervals and kettlebell density work.'
    ).lastInsertRowid
  );

  const insertWe = db.prepare(
    `INSERT INTO workout_exercises (workout_plan_id, exercise_id, day_of_week, sets, reps, rest_seconds, notes, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const wp1Schedule: Array<[string, string, number, string, number, string]> = [
    ['Monday', 'Back Squat', 4, '5', 180, 'Build to RPE 8 working sets'],
    ['Monday', 'Romanian Deadlift', 3, '8', 120, '3-second eccentric lower'],
    ['Monday', 'Walking Dumbbell Lunge', 3, '12 / leg', 90, 'Controlled knee tracking'],
    ['Tuesday', 'Bench Press', 4, '5', 150, '1-second pause on chest'],
    ['Tuesday', 'Weighted Pull-Up', 4, '6-8', 120, 'Full dead hang reset'],
    ['Thursday', 'Overhead Press', 4, '6', 120, 'Strict bracing, no leg drive'],
    ['Thursday', 'Pendlay Row', 4, '8', 90, 'Explosive concentric pull'],
    ['Friday', 'Sled Push', 5, '30m', 90, 'Heavy load power strides'],
    ['Friday', 'Hanging Leg Raise', 3, '12-15', 60, 'Zero momentum'],
  ];
  wp1Schedule.forEach(([day, name, sets, reps, rest, notes], idx) => {
    insertWe.run(wp1, exIds[name], day, sets, reps, rest, notes, idx + 1);
  });

  const wp2Schedule: Array<[string, string, number, string, number, string]> = [
    ['Monday', 'Kettlebell Swing', 5, '15', 60, 'Crisp hip snap every rep'],
    ['Monday', 'Sled Push', 6, '25m', 75, 'High cadence turf sprint'],
    ['Wednesday', 'Back Squat', 3, '8', 120, 'Explosive ascent'],
    ['Wednesday', 'Weighted Pull-Up', 3, '8-10', 90, 'Submaximal controlled reps'],
    ['Friday', 'Bench Press', 3, '10', 90, 'Moderate tempo'],
    ['Friday', 'Hanging Leg Raise', 4, '12', 60, 'Strict pelvic curl'],
  ];
  wp2Schedule.forEach(([day, name, sets, reps, rest, notes], idx) => {
    insertWe.run(wp2, exIds[name], day, sets, reps, rest, notes, idx + 1);
  });

  const sampleMembers = [
    {
      name: 'Rohan Das',
      email: 'rohan.das@example.com',
      code: 'FG-1001',
      phone: '+91 98640 11223',
      dob: '1994-05-14',
      gender: 'Male',
      address: 'Ratanpur, Chhaygaon, Assam',
      status: 'Active',
      planIdx: 3, // PT Mridul Singha (5000)
      startAgo: 12,
      trainerIdx: 1,
      wpId: wp1,
      method: 'UPI',
    },
    {
      name: 'Ananya Kalita',
      email: 'ananya.kalita@example.com',
      code: 'FG-1002',
      phone: '+91 98640 33445',
      dob: '1996-11-02',
      gender: 'Female',
      address: 'Chhaygaon Main Rd, Assam',
      status: 'Active',
      planIdx: 2, // PT Niranjan Barman (3000)
      startAgo: 15,
      trainerIdx: 0,
      wpId: wp2,
      method: 'Online',
    },
    {
      name: 'Vikram Rabha',
      email: 'vikram.rabha@example.com',
      code: 'FG-1003',
      phone: '+91 99541 77889',
      dob: '1991-08-22',
      gender: 'Male',
      address: 'Ukiam Rd, Chhaygaon, Assam',
      status: 'Active',
      planIdx: 1, // Monthly 500 (No PT)
      startAgo: 40, // Expired 10 days ago
      trainerIdx: null as number | null,
      wpId: wp1,
      method: 'Cash',
    },
    {
      name: 'Meera Boro',
      email: 'meera.boro@example.com',
      code: 'FG-1004',
      phone: '+91 97062 55667',
      dob: '1998-02-19',
      gender: 'Female',
      address: 'Ratanpur, Assam 781124',
      status: 'Active',
      planIdx: 0, // Reg + Month 1 (2000, No PT)
      startAgo: 8,
      trainerIdx: null as number | null,
      wpId: wp2,
      method: 'UPI',
    },
    {
      name: 'Kabir Sharma',
      email: 'kabir.sharma@example.com',
      code: 'FG-1005',
      phone: '+91 98540 99001',
      dob: '1993-09-30',
      gender: 'Male',
      address: 'Chhaygaon Bazar, Assam',
      status: 'Suspended',
      planIdx: 1, // Monthly 500 (No PT)
      startAgo: 20,
      trainerIdx: null as number | null,
      wpId: wp1,
      method: 'Cash',
    },
  ];

  const insertUser = db.prepare(
    `INSERT INTO users (email, password_hash, role, full_name, created_at) VALUES (?, ?, 'Member', ?, ?)`
  );
  const insertProfile = db.prepare(
    `INSERT INTO member_profiles (user_id, member_code, phone, date_of_birth, gender, address, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertSub = db.prepare(
    `INSERT INTO member_subscriptions (member_id, plan_id, start_date, expiry_date, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertPay = db.prepare(
    `INSERT INTO payments (member_id, subscription_id, plan_id, amount, method, status, transaction_ref, receipt_number, notes, paid_at, verified_by_server, created_at)
     VALUES (?, ?, ?, ?, ?, 'Completed', ?, ?, ?, ?, 1, ?)`
  );
  const insertAssignTrainer = db.prepare(
    `INSERT INTO trainer_assignments (member_id, trainer_id, notes, is_active) VALUES (?, ?, 'Personal training & floor guidance', 1)`
  );
  const insertAssignWp = db.prepare(
    `INSERT INTO member_workout_assignments (member_id, workout_plan_id, notes, is_active) VALUES (?, ?, 'Primary 8-week progression', 1)`
  );
  const insertAtt = db.prepare(
    `INSERT INTO attendance_records (member_id, attendance_date, check_in_at, check_out_at, notes) VALUES (?, ?, ?, ?, ?)`
  );

  const seededPlaceholderHash = process.env.DEMO_MEMBER_PASSWORD
    ? hashPassword(process.env.DEMO_MEMBER_PASSWORD)
    : `LOCKED:${crypto.randomBytes(16).toString('hex')}`;

  sampleMembers.forEach((m, idx) => {
    const createdAt = isoDateTimeDaysAgo(m.startAgo, 9, 30);
    const uRes = insertUser.run(m.email, seededPlaceholderHash, m.name, createdAt);
    const userId = Number(uRes.lastInsertRowid);

    const pRes = insertProfile.run(
      userId,
      m.code,
      m.phone,
      m.dob,
      m.gender,
      m.address,
      m.status,
      createdAt
    );
    const memberId = Number(pRes.lastInsertRowid);

    const plan = CHHAYGAON_PLANS[m.planIdx];
    const planId = planIds[m.planIdx];
    const startDate = isoDaysAgo(m.startAgo);
    const expiryDate = addDaysToIsoDate(startDate, plan.duration_days);
    const subStatus =
      m.status === 'Suspended' ? 'Suspended' : expiryDate < isoDaysAgo(0) ? 'Expired' : 'Active';

    const sRes = insertSub.run(memberId, planId, startDate, expiryDate, subStatus, createdAt);
    const subId = Number(sRes.lastInsertRowid);

    insertPay.run(
      memberId,
      subId,
      planId,
      plan.price,
      m.method,
      `TXN-FG-${10040 + idx}`,
      `RCPT-2026-${101 + idx}`,
      `${plan.name} enrollment`,
      createdAt,
      createdAt
    );

    if (m.trainerIdx !== null) {
      insertAssignTrainer.run(memberId, trainerIds[m.trainerIdx]);
    }
    insertAssignWp.run(memberId, m.wpId);

    if (idx < 3) {
      const today = isoDaysAgo(0);
      insertAtt.run(
        memberId,
        today,
        `${today}T06:45:00.000Z`,
        idx === 0 ? null : `${today}T08:05:00.000Z`,
        'Morning strength block'
      );
      const twoDaysAgo = isoDaysAgo(2);
      insertAtt.run(
        memberId,
        twoDaysAgo,
        `${twoDaysAgo}T07:10:00.000Z`,
        `${twoDaysAgo}T08:25:00.000Z`,
        'Conditioning session'
      );
    }
  });

  const historicalPayments = [
    { memberId: 1, planId: planIds[3], amount: 5000, method: 'UPI', daysAgo: 95, ref: 'TXN-FG-09911', rcpt: 'RCPT-2026-081' },
    { memberId: 2, planId: planIds[2], amount: 3000, method: 'Online', daysAgo: 62, ref: 'TXN-FG-09945', rcpt: 'RCPT-2026-089' },
    { memberId: 4, planId: planIds[1], amount: 500, method: 'Cash', daysAgo: 35, ref: 'TXN-FG-09988', rcpt: 'RCPT-2026-094' },
  ];
  for (const hp of historicalPayments) {
    const dt = isoDateTimeDaysAgo(hp.daysAgo, 11, 0);
    insertPay.run(hp.memberId, null, hp.planId, hp.amount, hp.method, hp.ref, hp.rcpt, 'Previous cycle renewal', dt, dt);
  }

  const insertGallery = db.prepare(
    `INSERT INTO gallery_images (title, category, image_url, caption, sort_order) VALUES (?, ?, ?, ?, ?)`
  );
  CHHAYGAON_GALLERY.forEach((g, idx) => insertGallery.run(g.title, g.category, g.image_url, g.caption, idx + 1));

  const testimonials = [
    {
      author_name: 'Siddharth Rao',
      author_role: 'Personal Training Member · Coach Mridul Singha',
      quote:
        'Training with Mridul transformed my squat and deadlift mechanics in just three months. Clean equipment, structured tracking, and real accountability.',
      metric_highlight: '+40kg Squat in 14 Weeks',
    },
    {
      author_name: 'Priya Das',
      author_role: 'Personal Training Member · Coach Niranjan Barman',
      quote:
        'Niranjan built a realistic 4-day routine around my work schedule. The gym atmosphere in Ratanpur is focused and welcoming.',
      metric_highlight: '4 Sessions/Week Consistency',
    },
    {
      author_name: 'Arjun Kalita',
      author_role: 'Monthly Member · Chhaygaon',
      quote:
        'Transparent ₹500 monthly pricing with real barbells and platforms. Easily the best strength facility in Chhaygaon.',
      metric_highlight: '10 Months Active Streak',
    },
  ];
  const insertTesti = db.prepare(
    `INSERT INTO testimonials (author_name, author_role, quote, metric_highlight, is_published) VALUES (?, ?, ?, ?, 1)`
  );
  for (const t of testimonials) {
    insertTesti.run(t.author_name, t.author_role, t.quote, t.metric_highlight);
  }

  db.prepare(
    `INSERT INTO contact_enquiries (name, email, phone, subject, message, status) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    'Nikhil Verma',
    'nikhil.verma@example.com',
    '+91 98112 44019',
    'Personal Training Assessment',
    'Interested in the 3k PT plan with Niranjan Barman starting this Monday.',
    'New'
  );
}
