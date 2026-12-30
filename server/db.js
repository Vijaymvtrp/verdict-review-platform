import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  BASE_REVIEW_POINTS,
  calculatePerformanceBreakdown,
  getBadgeForReviewCount,
  LOCK_IN_MS,
} from './rules.js';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'reviews.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    google_sub TEXT UNIQUE,
    email TEXT UNIQUE,
    username TEXT UNIQUE,
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    bio TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    badge_level INTEGER NOT NULL DEFAULT 1,
    badge_override INTEGER,
    total_points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    description TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    release_year TEXT DEFAULT '',
    location TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating REAL NOT NULL,
    body TEXT NOT NULL,
    word_count INTEGER NOT NULL,
    views INTEGER NOT NULL DEFAULT 0,
    likes_count INTEGER NOT NULL DEFAULT 0,
    dislikes_count INTEGER NOT NULL DEFAULT 0,
    base_points_awarded INTEGER NOT NULL DEFAULT 8,
    final_points_awarded INTEGER,
    points_locked_at TEXT,
    is_hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_votes (
    review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote TEXT NOT NULL CHECK(vote IN ('like', 'dislike')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (review_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (follower_id, following_id)
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    admin_note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );

  CREATE TABLE IF NOT EXISTS points_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    review_id INTEGER REFERENCES reviews(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(item_id);
  CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id);
  CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
`);

export function syncUserBadge(userId) {
  const user = db.prepare('SELECT id, badge_override FROM users WHERE id = ?').get(userId);
  if (!user) return;
  if (user.badge_override) {
    db.prepare('UPDATE users SET badge_level = ? WHERE id = ?').run(user.badge_override, userId);
    return;
  }
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM reviews WHERE user_id = ? AND word_count >= 10')
    .get(userId);
  const badge = getBadgeForReviewCount(row?.cnt || 0);
  db.prepare('UPDATE users SET badge_level = ? WHERE id = ?').run(badge.level, userId);
}

export function runLockInSweep() {
  const cutoffIso = new Date(Date.now() - LOCK_IN_MS).toISOString();
  const pending = db
    .prepare(
      `SELECT id, user_id, views, likes_count, dislikes_count
       FROM reviews
       WHERE points_locked_at IS NULL AND created_at <= ?`
    )
    .all(cutoffIso);

  if (pending.length === 0) return 0;

  const nowIso = new Date().toISOString();
  for (const rev of pending) {
    const breakdown = calculatePerformanceBreakdown({
      views: rev.views,
      likes: rev.likes_count,
      dislikes: rev.dislikes_count,
    });

    db.prepare(
      `UPDATE reviews
       SET final_points_awarded = ?, points_locked_at = ?
       WHERE id = ? AND points_locked_at IS NULL`
    ).run(breakdown.finalTotal, nowIso, rev.id);

    if (breakdown.settlementDelta !== 0) {
      db.prepare(
        `UPDATE users
         SET total_points = MAX(0, total_points + ?)
         WHERE id = ?`
      ).run(breakdown.settlementDelta, rev.user_id);

      db.prepare(
        `INSERT INTO points_history (user_id, review_id, amount, reason, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        rev.user_id,
        rev.id,
        breakdown.settlementDelta,
        `48h lock-in settlement (${rev.views} views, ${rev.likes_count} likes, ${rev.dislikes_count} dislikes)`,
        nowIso
      );
    } else {
      db.prepare(
        `INSERT INTO points_history (user_id, review_id, amount, reason, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(rev.user_id, rev.id, 0, '48h lock-in settled (base points retained)', nowIso);
    }
  }
  return pending.length;
}

export function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 60 * 60 * 1000).toISOString();

  const insertUser = db.prepare(`
    INSERT INTO users (google_sub, email, username, display_name, avatar_url, bio, role, status, badge_level, total_points, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `);

  const u1 = insertUser.run(
    'demo-admin-sub',
    'admin@verdict.local',
    'editorial_admin',
    'Aria Vance',
    'https://api.dicebear.com/9.x/notionists/svg?seed=Aria',
    'Platform Curator & Film/Restaurant Critic. Keeping ratings fair and transparent.',
    'admin',
    3,
    412,
    hoursAgo(720)
  ).lastInsertRowid;

  const u2 = insertUser.run(
    'demo-critic-sub',
    'marcus@verdict.local',
    'marcus_chen',
    'Marcus Chen',
    'https://api.dicebear.com/9.x/notionists/svg?seed=Marcus',
    'Indie games, sci-fi cinema, and late-night ramen spots. Always honest, half-star precise.',
    'user',
    2,
    248,
    hoursAgo(500)
  ).lastInsertRowid;

  const u3 = insertUser.run(
    'demo-explorer-sub',
    'elena@verdict.local',
    'elena_rodriguez',
    'Elena Rodriguez',
    'https://api.dicebear.com/9.x/notionists/svg?seed=Elena',
    'Urban parks, specialty coffee shops, and weekend series marathons.',
    'user',
    1,
    94,
    hoursAgo(200)
  ).lastInsertRowid;

  const insertItem = db.prepare(`
    INSERT INTO items (title, category, subtitle, description, image_url, release_year, location, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const items = [
    [
      'Dune: Part Two',
      'Movies',
      'Directed by Denis Villeneuve',
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
      'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=80',
      '2024',
      'Global',
      u1,
    ],
    [
      'Severance',
      'Series',
      'Apple TV+ Sci-Fi Thriller',
      'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.',
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
      '2022–2025',
      'Streaming',
      u1,
    ],
    [
      'Baldur’s Gate 3',
      'Games',
      'Larian Studios RPG',
      'Gather your party and return to the Forgotten Realms in a tale of fellowship and betrayal, sacrifice and survival.',
      'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=900&q=80',
      '2023',
      'PC / Console',
      u2,
    ],
    [
      'Osteria Mozza',
      'Restaurants',
      'Italian • Artisanal Pasta & Mozzarella Bar',
      'Renowned neighborhood dining room serving handmade pastas, wood-fired mains, and a celebrated mozzarella bar.',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
      '',
      'Los Angeles, CA',
      u3,
    ],
    [
      'Central Park Conservancy',
      'Parks',
      '843-acre Urban Oasis',
      'Iconic landscaped park featuring shaded walking paths, boating lakes, meadows, and open-air cultural spaces.',
      'https://images.unsplash.com/photo-1534270804882-6b5048b1c1fc?auto=format&fit=crop&w=900&q=80',
      '',
      'New York, NY',
      u3,
    ],
    [
      'Pixel Arena Arcade & Lounge',
      'Gaming Areas',
      'Retro Cabinets & Esports Booths',
      'High-refresh tournament rigs, classic 90s arcade cabinets, and craft sodas under one roof.',
      'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=900&q=80',
      '',
      'Austin, TX',
      u2,
    ],
    [
      'The Bear',
      'TV Shows',
      'FX Culinary Drama',
      'A young chef from the fine dining world returns to Chicago to run his family’s sandwich shop.',
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
      '2022–2025',
      'Hulu / FX',
      u1,
    ],
    [
      'Champions League Final',
      'Sports',
      'Annual European Club Football Showdown',
      'Europe’s premier club football tournament climaxing in a high-stakes single-match final.',
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=900&q=80',
      '2026',
      'Europe',
      u2,
    ],
    [
      'Kyoto Old Town & Gion',
      'Places',
      'Historic Cultural District',
      'Preserved wooden machiya townhouses, lantern-lit alleys, and centuries-old temples.',
      'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
      '',
      'Kyoto, Japan',
      u3,
    ],
    [
      'Blue Bottle Roastery',
      'Shops',
      'Specialty Coffee & Gear',
      'Minimalist coffee bar pouring single-origin pour-overs alongside brewing equipment and whole beans.',
      'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=900&q=80',
      '',
      'San Francisco, CA',
      u3,
    ],
    [
      'Westfield Century City',
      'Malls',
      'Open-Air Retail & Dining Pavilion',
      'Sunlit outdoor promenades with flagship boutiques, cinema, and curated food hall.',
      'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=900&q=80',
      '',
      'Los Angeles, CA',
      u1,
    ],
    [
      'Analogue Pocket',
      'Other items',
      'FPGA Handheld Console',
      'Precision-engineered handheld that plays original Game Boy cartridges on a razor-sharp 1600x1440 display.',
      'https://images.unsplash.com/photo-1531525645387-7f14be1bdbbd?auto=format&fit=crop&w=900&q=80',
      '2024',
      'Hardware',
      u2,
    ],
  ];

  const itemIds = items.map((it) => insertItem.run(...it, hoursAgo(300)).lastInsertRowid);

  const insertReview = db.prepare(`
    INSERT INTO reviews (
      item_id, user_id, rating, body, word_count,
      views, likes_count, dislikes_count,
      base_points_awarded, final_points_awarded, points_locked_at,
      is_hidden, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  const seedReviews = [
    {
      itemId: itemIds[0],
      userId: u2,
      rating: 5.0,
      body: 'An astonishing theatrical achievement. Every frame feels carved out of desert stone and sound design hits like thunder. Villeneuve turns dense sci-fi politics into visceral, unforgettable cinema that demands the largest screen possible.',
      views: 134,
      likes: 28,
      dislikes: 1,
      hours: 72,
    },
    {
      itemId: itemIds[0],
      userId: u3,
      rating: 4.5,
      body: 'Visually breathtaking from start to finish. The pacing in the second act flies by, and Rebecca Ferguson commands every scene she appears in. Only a few abrupt transitions keep it shy of a full five.',
      views: 68,
      likes: 14,
      dislikes: 2,
      hours: 18,
    },
    {
      itemId: itemIds[0],
      userId: u1,
      rating: 4.5,
      body: 'Rarely does a blockbuster balance mythic scale with intimate character dread this well. Hans Zimmer’s score and the monochrome Giedi Prime sequence alone set a new benchmark for modern filmmaking.',
      views: 92,
      likes: 19,
      dislikes: 0,
      hours: 90,
    },
    {
      itemId: itemIds[1],
      userId: u1,
      rating: 5.0,
      body: 'Razor-sharp satire wrapped in a claustrophobic mystery box. The production design of Lumon Industries is immaculate, and every episode tightens the tension without ever feeling gimmicky.',
      views: 112,
      likes: 26,
      dislikes: 1,
      hours: 80,
    },
    {
      itemId: itemIds[2],
      userId: u2,
      rating: 5.0,
      body: 'A generational leap for role-playing games. Even after eighty hours, the reactivity of companions and freedom to solve encounters in absurdly creative ways feels unmatched in modern gaming.',
      views: 145,
      likes: 31,
      dislikes: 2,
      hours: 120,
    },
    {
      itemId: itemIds[3],
      userId: u3,
      rating: 4.5,
      body: 'The burrata and fresh tagliatelle are worth every bit of the hype. Service is warm and unhurried, though the dining room gets lively and loud after eight on weekends.',
      views: 54,
      likes: 11,
      dislikes: 1,
      hours: 12,
    },
    {
      itemId: itemIds[4],
      userId: u3,
      rating: 5.0,
      body: 'Early morning walks around the Reservoir feel like stepping into another world. Clean paths, vibrant street musicians near Bethesda Terrace, and endless spots to read under the elms.',
      views: 42,
      likes: 9,
      dislikes: 0,
      hours: 60,
    },
    {
      itemId: itemIds[5],
      userId: u2,
      rating: 4.0,
      body: 'Awesome lineup of well-maintained CRT cabinets and low-latency fighting game setups. Drinks are reasonably priced, though weekend wait times for popular rhythm games can stretch past twenty minutes.',
      views: 31,
      likes: 7,
      dislikes: 1,
      hours: 6,
    },
  ];

  const insertHistory = db.prepare(`
    INSERT INTO points_history (user_id, review_id, amount, reason, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const r of seedReviews) {
    const wc = r.body.trim().split(/\s+/).length;
    const isLocked = r.hours >= 48;
    const breakdown = calculatePerformanceBreakdown({
      views: r.views,
      likes: r.likes,
      dislikes: r.dislikes,
    });
    const createdAt = hoursAgo(r.hours);
    const lockedAt = isLocked ? hoursAgo(r.hours - 48) : null;
    const finalPts = isLocked ? breakdown.finalTotal : null;

    const revId = insertReview.run(
      r.itemId,
      r.userId,
      r.rating,
      r.body,
      wc,
      r.views,
      r.likes,
      r.dislikes,
      BASE_REVIEW_POINTS,
      finalPts,
      lockedAt,
      createdAt,
      createdAt
    ).lastInsertRowid;

    insertHistory.run(r.userId, revId, BASE_REVIEW_POINTS, 'Base points for valid review', createdAt);
    if (isLocked && breakdown.settlementDelta !== 0) {
      insertHistory.run(
        r.userId,
        revId,
        breakdown.settlementDelta,
        `48h lock-in settlement (${r.views} views, ${r.likes} likes, ${r.dislikes} dislikes)`,
        lockedAt
      );
    }
  }

  // Follow relationship sample
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
    u3,
    u2,
    hoursAgo(40)
  );
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
    u2,
    u1,
    hoursAgo(45)
  );
}
