import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { db, runLockInSweep, seedDatabase, syncUserBadge } from './db.js';
import {
  attachUser,
  clearSessionCookie,
  getGoogleClientId,
  isDemoAuthAllowed,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyGoogleCredential,
} from './auth.js';
import {
  BADGE_LEVELS,
  BASE_REVIEW_POINTS,
  CATEGORIES,
  calculatePerformanceBreakdown,
  countWords,
  getBadgeByLevel,
  getNextBadge,
  isValidRating,
  LOCK_IN_MS,
  MAX_WORDS,
  MIN_WORDS,
  normalizeUsername,
  truncateForGuest,
} from './rules.js';

seedDatabase();
runLockInSweep();
setInterval(() => {
  try {
    runLockInSweep();
  } catch (err) {
    console.error('Lock-in sweep error:', err);
  }
}, 60 * 1000);

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);

function formatUserPublic(user) {
  if (!user) return null;
  const badge = getBadgeByLevel(user.badge_level);
  const nextBadge = getNextBadge(user.badge_level);
  const reviewCount = db
    .prepare('SELECT COUNT(*) as cnt FROM reviews WHERE user_id = ? AND is_hidden = 0')
    .get(user.id).cnt;
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    avatarUrl: user.avatar_url,
    bio: user.bio || '',
    role: user.role,
    status: user.status,
    badge,
    nextBadge,
    totalPoints: user.total_points,
    totalReviews: reviewCount,
    needsUsername: !user.username,
    createdAt: user.created_at,
  };
}

function getDailyReviewsUsed(userId) {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM reviews WHERE user_id = ? AND created_at >= ?')
    .get(userId, midnight);
  return row?.cnt || 0;
}

function formatReviewRow(r, viewer) {
  const isGuest = !viewer;
  const badge = getBadgeByLevel(r.author_badge_level);
  const createdMs = new Date(r.created_at).getTime();
  const lockAtMs = createdMs + LOCK_IN_MS;
  const isLocked = Boolean(r.points_locked_at);
  const breakdown = calculatePerformanceBreakdown({
    views: r.views,
    likes: r.likes_count,
    dislikes: r.dislikes_count,
  });

  let userVote = null;
  if (viewer) {
    const v = db
      .prepare('SELECT vote FROM review_votes WHERE review_id = ? AND user_id = ?')
      .get(r.id, viewer.id);
    userVote = v?.vote || null;
  }

  return {
    id: r.id,
    itemId: r.item_id,
    itemTitle: r.item_title,
    itemCategory: r.item_category,
    rating: r.rating,
    body: isGuest ? truncateForGuest(r.body, 24) : r.body,
    isTruncated: isGuest && countWords(r.body) > 24,
    wordCount: r.word_count,
    views: r.views,
    likesCount: r.likes_count,
    dislikesCount: r.dislikes_count,
    userVote,
    isOwner: viewer ? viewer.id === r.user_id : false,
    isHidden: Boolean(r.is_hidden),
    pointsLocked: isLocked,
    pointsLockAt: new Date(lockAtMs).toISOString(),
    pointsAwarded: isLocked ? r.final_points_awarded : r.base_points_awarded,
    projectedPoints: breakdown.finalTotal,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    author: {
      id: r.user_id,
      username: r.author_username,
      displayName: r.author_display_name,
      avatarUrl: r.author_avatar_url,
      badge,
    },
  };
}

// --- Public Config ---
app.get('/api/config', (_req, res) => {
  res.json({
    googleClientId: getGoogleClientId(),
    allowDemoAuth: isDemoAuthAllowed(),
    categories: CATEGORIES,
    badges: BADGE_LEVELS,
  });
});

// --- Auth Routes ---
app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  const userOut = formatUserPublic(req.user);
  const dailyUsed = getDailyReviewsUsed(req.user.id);
  return res.json({
    user: {
      ...userOut,
      email: req.user.email,
      dailyUsed,
      dailyLimit: userOut.badge.dailyLimit,
    },
  });
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    if (!credential) {
      return res.status(400).json({ error: 'Missing Google credential token.' });
    }
    const profile = await verifyGoogleCredential(credential);
    const nowIso = new Date().toISOString();
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdminEmail = adminEmail && profile.email.toLowerCase() === adminEmail;

    let user = db.prepare('SELECT * FROM users WHERE google_sub = ? OR email = ?').get(profile.sub, profile.email);
    if (!user) {
      const insert = db.prepare(`
        INSERT INTO users (google_sub, email, username, display_name, avatar_url, role, status, badge_level, total_points, created_at)
        VALUES (?, ?, NULL, ?, ?, ?, 'active', 1, 0, ?)
      `);
      const id = insert.run(
        profile.sub,
        profile.email,
        profile.name,
        profile.picture,
        isAdminEmail ? 'admin' : 'user',
        nowIso
      ).lastInsertRowid;
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    } else {
      if (user.status === 'banned') {
        return res.status(403).json({ error: 'This account has been banned.' });
      }
      db.prepare('UPDATE users SET google_sub = ?, display_name = ?, avatar_url = ? WHERE id = ?').run(
        profile.sub,
        profile.name,
        profile.picture || user.avatar_url,
        user.id
      );
      if (isAdminEmail && user.role !== 'admin') {
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', user.id);
      }
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    }

    setSessionCookie(res, user.id);
    const userOut = formatUserPublic(user);
    return res.json({
      user: {
        ...userOut,
        email: user.email,
        dailyUsed: getDailyReviewsUsed(user.id),
        dailyLimit: userOut.badge.dailyLimit,
      },
    });
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Google authentication failed.' });
  }
});

app.post('/api/auth/demo', (req, res) => {
  if (!isDemoAuthAllowed()) {
    return res.status(403).json({ error: 'Demo authentication is disabled.' });
  }
  const { role = 'user' } = req.body || {};
  const email = role === 'admin' ? 'admin@verdict.local' : 'marcus@verdict.local';
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) {
    return res.status(404).json({ error: 'Demo user not found.' });
  }
  setSessionCookie(res, user.id);
  const userOut = formatUserPublic(user);
  return res.json({
    user: {
      ...userOut,
      email: user.email,
      dailyUsed: getDailyReviewsUsed(user.id),
      dailyLimit: userOut.badge.dailyLimit,
    },
  });
});

app.post('/api/auth/admin-login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const expectedUser = (process.env.ADMIN_USERNAME || 'admin').trim();
  const expectedPass = process.env.ADMIN_PASSWORD || 'VerdictAdmin@2026';

  const uBuf = Buffer.from(String(username).trim());
  const euBuf = Buffer.from(expectedUser);
  const pBuf = Buffer.from(String(password));
  const epBuf = Buffer.from(expectedPass);

  const userOk = uBuf.length === euBuf.length && crypto.timingSafeEqual(uBuf, euBuf);
  const passOk = pBuf.length === epBuf.length && crypto.timingSafeEqual(pBuf, epBuf);

  if (!userOk || !passOk) {
    return res.status(401).json({ error: 'Invalid admin username or password.' });
  }

  let adminUser = db.prepare("SELECT * FROM users WHERE email = 'platform-admin@verdict.local' AND role = 'admin'").get();
  if (!adminUser) {
    const nowIso = new Date().toISOString();
    const id = db
      .prepare(
        `INSERT INTO users (email, username, display_name, role, status, badge_level, total_points, created_at)
         VALUES (?, ?, ?, 'admin', 'active', 1, 0, ?)`
      )
      .run('platform-admin@verdict.local', 'platform_admin', 'Platform Admin', nowIso).lastInsertRowid;
    adminUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  setSessionCookie(res, adminUser.id);
  const userOut = formatUserPublic(adminUser);
  return res.json({
    user: {
      ...userOut,
      email: adminUser.email,
      dailyUsed: getDailyReviewsUsed(adminUser.id),
      dailyLimit: userOut.badge.dailyLimit,
    },
  });
});

app.post('/api/auth/username', requireAuth, (req, res) => {
  const clean = normalizeUsername(req.body?.username);
  if (clean.length < 3 || clean.length > 30) {
    return res.status(400).json({ error: 'Username must be 3 to 30 characters (letters, numbers, _, ., -).' });
  }
  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?')
    .get(clean, req.user.id);
  if (existing) {
    return res.status(409).json({ error: 'That username is already taken. Please choose another.' });
  }
  db.prepare('UPDATE users SET username = ? WHERE id = ?').run(clean, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const userOut = formatUserPublic(updated);
  return res.json({
    user: {
      ...userOut,
      email: updated.email,
      dailyUsed: getDailyReviewsUsed(updated.id),
      dailyLimit: userOut.badge.dailyLimit,
    },
  });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// --- Reviews Feed Route (X / Reddit style home feed) ---
app.get('/api/reviews', (req, res) => {
  runLockInSweep();
  const { category, sort = 'latest', q } = req.query;
  const conditions = ['r.is_hidden = 0'];
  const params = [];

  if (category && category !== 'All') {
    conditions.push('i.category = ?');
    params.push(category);
  }
  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    conditions.push('(r.body LIKE ? OR i.title LIKE ? OR u.username LIKE ?)');
    params.push(term, term, term);
  }

  let orderBy = 'r.created_at DESC';
  if (sort === 'top') orderBy = 'r.likes_count DESC, r.created_at DESC';
  if (sort === 'helpful') orderBy = '(r.likes_count - r.dislikes_count) DESC, r.views DESC';

  const isGuest = !req.user;
  const limitClause = isGuest ? 'LIMIT 5' : 'LIMIT 50';

  const rows = db
    .prepare(
      `SELECT
        r.*,
        i.title AS item_title,
        i.category AS item_category,
        i.image_url AS item_image_url,
        u.username AS author_username,
        u.display_name AS author_display_name,
        u.avatar_url AS author_avatar_url,
        u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}
       ${limitClause}`
    )
    .all(...params);

  const totalMatching = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE ${conditions.join(' AND ')}`
    )
    .get(...params).cnt;

  res.json({
    reviews: rows.map((r) => ({
      ...formatReviewRow(r, req.user),
      itemImageUrl: r.item_image_url || '',
    })),
    totalMatching,
    isGuestLimited: isGuest && totalMatching > 5,
  });
});

// --- Items Routes ---
app.get('/api/items', (req, res) => {
  const { category, q, sort = 'popular' } = req.query;
  const conditions = [];
  const params = [];

  if (category && category !== 'All') {
    conditions.push('i.category = ?');
    params.push(category);
  }
  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    conditions.push('(i.title LIKE ? OR i.subtitle LIKE ? OR i.description LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  let orderClause = 'ORDER BY review_count DESC, avg_rating DESC';
  if (sort === 'highest') orderClause = 'ORDER BY avg_rating DESC, review_count DESC';
  if (sort === 'newest') orderClause = 'ORDER BY i.created_at DESC';

  const rows = db
    .prepare(
      `SELECT
        i.*,
        COUNT(CASE WHEN r.is_hidden = 0 THEN r.id END) AS review_count,
        COALESCE(ROUND(AVG(CASE WHEN r.is_hidden = 0 THEN r.rating END), 2), 0) AS avg_rating
       FROM items i
       LEFT JOIN reviews r ON r.item_id = i.id
       ${whereClause}
       GROUP BY i.id
       ${orderClause}`
    )
    .all(...params);

  res.json({ items: rows });
});

app.post('/api/items', requireAuth, (req, res) => {
  const { title, category, subtitle = '', location = '', description = '' } = req.body || {};
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || !CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Item title and a valid category are required.' });
  }

  const existing = db
    .prepare('SELECT * FROM items WHERE LOWER(title) = LOWER(?) AND category = ?')
    .get(cleanTitle, category);
  if (existing) {
    return res.json({ item: existing, existed: true });
  }

  const desc = String(description || '').trim() || `${cleanTitle} (${category})`;
  const id = db
    .prepare(
      `INSERT INTO items (title, category, subtitle, description, image_url, release_year, location, created_by, created_at)
       VALUES (?, ?, ?, ?, '', '', ?, ?, ?)`
    )
    .run(cleanTitle, category, String(subtitle).trim(), desc, String(location).trim(), req.user.id, new Date().toISOString())
    .lastInsertRowid;

  const created = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  res.status(201).json({ item: created, existed: false });
});

app.get('/api/items/:id', (req, res) => {
  runLockInSweep();
  const itemId = Number(req.params.id);
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
  if (!item) return res.status(404).json({ error: 'Item not found.' });

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) AS review_count,
        COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating
       FROM reviews
       WHERE item_id = ? AND is_hidden = 0`
    )
    .get(itemId);

  const distRows = db
    .prepare(
      `SELECT rating, COUNT(*) AS count
       FROM reviews
       WHERE item_id = ? AND is_hidden = 0
       GROUP BY rating
       ORDER BY rating DESC`
    )
    .all(itemId);

  const distribution = {};
  for (let s = 5.0; s >= 0.5; s -= 0.5) {
    distribution[s.toFixed(1)] = 0;
  }
  for (const d of distRows) {
    distribution[Number(d.rating).toFixed(1)] = d.count;
  }

  const { rating: filterRating, sort = 'latest' } = req.query;
  const revConditions = ['r.item_id = ?', 'r.is_hidden = 0'];
  const revParams = [itemId];

  if (filterRating && filterRating !== 'all') {
    const parsed = Number(filterRating);
    if (isValidRating(parsed)) {
      revConditions.push('r.rating = ?');
      revParams.push(parsed);
    }
  }

  let orderBy = 'r.created_at DESC';
  if (sort === 'most_liked') orderBy = 'r.likes_count DESC, r.created_at DESC';
  if (sort === 'most_helpful') orderBy = '(r.likes_count - r.dislikes_count) DESC, r.views DESC';
  if (sort === 'highest') orderBy = 'r.rating DESC, r.created_at DESC';
  if (sort === 'lowest') orderBy = 'r.rating ASC, r.created_at DESC';

  const isGuest = !req.user;
  const limitClause = isGuest ? 'LIMIT 5' : '';

  const reviewRows = db
    .prepare(
      `SELECT
        r.*,
        i.title AS item_title,
        i.category AS item_category,
        u.username AS author_username,
        u.display_name AS author_display_name,
        u.avatar_url AS author_avatar_url,
        u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE ${revConditions.join(' AND ')}
       ORDER BY ${orderBy}
       ${limitClause}`
    )
    .all(...revParams);

  const totalMatching = db
    .prepare(`SELECT COUNT(*) as cnt FROM reviews r WHERE ${revConditions.join(' AND ')}`)
    .get(...revParams).cnt;

  res.json({
    item: {
      ...item,
      avgRating: stats.avg_rating,
      reviewCount: stats.review_count,
    },
    distribution,
    reviews: reviewRows.map((r) => formatReviewRow(r, req.user)),
    totalMatching,
    isGuestLimited: isGuest && totalMatching > 5,
  });
});

// --- Reviews Routes ---
app.get('/api/reviews/:id', (req, res) => {
  runLockInSweep();
  const reviewId = Number(req.params.id);
  const r = db
    .prepare(
      `SELECT
        r.*,
        i.title AS item_title,
        i.category AS item_category,
        u.username AS author_username,
        u.display_name AS author_display_name,
        u.avatar_url AS author_avatar_url,
        u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE r.id = ? AND r.is_hidden = 0`
    )
    .get(reviewId);
  if (!r) return res.status(404).json({ error: 'Review not found.' });
  res.json({ review: formatReviewRow(r, req.user) });
});

app.post('/api/reviews', requireAuth, (req, res) => {
  if (!req.user.username) {
    return res.status(400).json({ error: 'Please choose a unique username before posting a review.' });
  }
  const { itemId, rating, body } = req.body || {};
  const item = db.prepare('SELECT id FROM items WHERE id = ?').get(Number(itemId));
  if (!item) return res.status(404).json({ error: 'Item not found.' });

  if (!isValidRating(rating)) {
    return res.status(400).json({ error: 'Rating must be between 0.5 and 5.0 stars in 0.5 increments.' });
  }
  const wordCount = countWords(body);
  if (wordCount < MIN_WORDS || wordCount > MAX_WORDS) {
    return res.status(400).json({
      error: `Review must be between ${MIN_WORDS} and ${MAX_WORDS} words (currently ${wordCount}).`,
    });
  }

  const badge = getBadgeByLevel(req.user.badge_level);
  const dailyUsed = getDailyReviewsUsed(req.user.id);
  if (dailyUsed >= badge.dailyLimit) {
    return res.status(429).json({
      error: `Daily review limit reached (${dailyUsed}/${badge.dailyLimit} for ${badge.name}). Resets at midnight.`,
    });
  }

  const nowIso = new Date().toISOString();
  const revId = db
    .prepare(
      `INSERT INTO reviews (
        item_id, user_id, rating, body, word_count,
        views, likes_count, dislikes_count,
        base_points_awarded, is_hidden, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 0, ?, ?)`
    )
    .run(item.id, req.user.id, Number(rating), body.trim(), wordCount, BASE_REVIEW_POINTS, nowIso, nowIso)
    .lastInsertRowid;

  db.prepare('UPDATE users SET total_points = total_points + ? WHERE id = ?').run(
    BASE_REVIEW_POINTS,
    req.user.id
  );
  db.prepare(
    'INSERT INTO points_history (user_id, review_id, amount, reason, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(req.user.id, revId, BASE_REVIEW_POINTS, 'Base points for valid review', nowIso);

  syncUserBadge(req.user.id);

  const created = db
    .prepare(
      `SELECT r.*, i.title AS item_title, i.category AS item_category,
              u.username AS author_username, u.display_name AS author_display_name,
              u.avatar_url AS author_avatar_url, u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    )
    .get(revId);

  res.status(201).json({ review: formatReviewRow(created, req.user) });
});

app.patch('/api/reviews/:id', requireAuth, (req, res) => {
  const reviewId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
  if (!existing) return res.status(404).json({ error: 'Review not found.' });
  if (existing.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own reviews.' });
  }

  const { rating, body } = req.body || {};
  if (!isValidRating(rating)) {
    return res.status(400).json({ error: 'Rating must be between 0.5 and 5.0 stars in 0.5 increments.' });
  }
  const wordCount = countWords(body);
  if (wordCount < MIN_WORDS || wordCount > MAX_WORDS) {
    return res.status(400).json({
      error: `Review must be between ${MIN_WORDS} and ${MAX_WORDS} words (currently ${wordCount}).`,
    });
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE reviews SET rating = ?, body = ?, word_count = ?, updated_at = ? WHERE id = ?').run(
    Number(rating),
    body.trim(),
    wordCount,
    nowIso,
    reviewId
  );

  const updated = db
    .prepare(
      `SELECT r.*, i.title AS item_title, i.category AS item_category,
              u.username AS author_username, u.display_name AS author_display_name,
              u.avatar_url AS author_avatar_url, u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    )
    .get(reviewId);

  res.json({ review: formatReviewRow(updated, req.user) });
});

app.delete('/api/reviews/:id', requireAuth, (req, res) => {
  const reviewId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
  if (!existing) return res.status(404).json({ error: 'Review not found.' });
  if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own reviews.' });
  }
  db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
  syncUserBadge(existing.user_id);
  res.json({ ok: true });
});

app.post('/api/reviews/:id/view', (req, res) => {
  const reviewId = Number(req.params.id);
  const existing = db.prepare('SELECT id, views FROM reviews WHERE id = ? AND is_hidden = 0').get(reviewId);
  if (!existing) return res.status(404).json({ error: 'Review not found.' });
  db.prepare('UPDATE reviews SET views = views + 1 WHERE id = ?').run(reviewId);
  res.json({ views: existing.views + 1 });
});

app.post('/api/reviews/:id/vote', requireAuth, (req, res) => {
  const reviewId = Number(req.params.id);
  const { vote } = req.body || {};
  if (vote !== 'like' && vote !== 'dislike') {
    return res.status(400).json({ error: 'Vote must be "like" or "dislike".' });
  }
  const review = db.prepare('SELECT * FROM reviews WHERE id = ? AND is_hidden = 0').get(reviewId);
  if (!review) return res.status(404).json({ error: 'Review not found.' });

  const existing = db
    .prepare('SELECT vote FROM review_votes WHERE review_id = ? AND user_id = ?')
    .get(reviewId, req.user.id);

  let nextVote = vote;
  if (!existing) {
    db.prepare('INSERT INTO review_votes (review_id, user_id, vote, created_at) VALUES (?, ?, ?, ?)').run(
      reviewId,
      req.user.id,
      vote,
      new Date().toISOString()
    );
  } else if (existing.vote === vote) {
    db.prepare('DELETE FROM review_votes WHERE review_id = ? AND user_id = ?').run(reviewId, req.user.id);
    nextVote = null;
  } else {
    db.prepare('UPDATE review_votes SET vote = ?, created_at = ? WHERE review_id = ? AND user_id = ?').run(
      vote,
      new Date().toISOString(),
      reviewId,
      req.user.id
    );
  }

  const likesCount = db
    .prepare("SELECT COUNT(*) as cnt FROM review_votes WHERE review_id = ? AND vote = 'like'")
    .get(reviewId).cnt;
  const dislikesCount = db
    .prepare("SELECT COUNT(*) as cnt FROM review_votes WHERE review_id = ? AND vote = 'dislike'")
    .get(reviewId).cnt;

  // Keep seeded baseline + real votes or recount cleanly:
  // If seeded reviews had initial likes/dislikes without rows in review_votes, compute delta carefully:
  const prevLikes = existing?.vote === 'like' ? 1 : 0;
  const prevDislikes = existing?.vote === 'dislike' ? 1 : 0;
  const newLikes = nextVote === 'like' ? 1 : 0;
  const newDislikes = nextVote === 'dislike' ? 1 : 0;

  const updatedLikes = Math.max(likesCount, review.likes_count - prevLikes + newLikes);
  const updatedDislikes = Math.max(dislikesCount, review.dislikes_count - prevDislikes + newDislikes);

  db.prepare('UPDATE reviews SET likes_count = ?, dislikes_count = ? WHERE id = ?').run(
    updatedLikes,
    updatedDislikes,
    reviewId
  );

  res.json({ likesCount: updatedLikes, dislikesCount: updatedDislikes, userVote: nextVote });
});

app.post('/api/reviews/:id/report', requireAuth, (req, res) => {
  const reviewId = Number(req.params.id);
  const { reason, details = '' } = req.body || {};
  if (!reason || !String(reason).trim()) {
    return res.status(400).json({ error: 'Please select a reason for reporting.' });
  }
  const review = db.prepare('SELECT id FROM reviews WHERE id = ?').get(reviewId);
  if (!review) return res.status(404).json({ error: 'Review not found.' });

  db.prepare(
    'INSERT INTO reports (review_id, reporter_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(reviewId, req.user.id, String(reason).trim(), String(details).trim(), 'open', new Date().toISOString());

  res.status(201).json({ ok: true });
});

// --- User Profile & Follow Routes ---
app.get('/api/users/:username', (req, res) => {
  runLockInSweep();
  const user = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(req.params.username);
  if (!user) return res.status(404).json({ error: 'Reviewer not found.' });

  const isGuest = !req.user;
  const followersCount = db.prepare('SELECT COUNT(*) as cnt FROM follows WHERE following_id = ?').get(user.id).cnt;
  const followingCount = db.prepare('SELECT COUNT(*) as cnt FROM follows WHERE follower_id = ?').get(user.id).cnt;
  const isFollowing = req.user
    ? Boolean(
        db
          .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
          .get(req.user.id, user.id)
      )
    : false;

  const limitClause = isGuest ? 'LIMIT 5' : '';
  const reviews = db
    .prepare(
      `SELECT r.*, i.title AS item_title, i.category AS item_category,
              u.username AS author_username, u.display_name AS author_display_name,
              u.avatar_url AS author_avatar_url, u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ? AND r.is_hidden = 0
       ORDER BY r.created_at DESC
       ${limitClause}`
    )
    .all(user.id);

  const profile = formatUserPublic(user);
  res.json({
    profile: {
      ...profile,
      bio: isGuest && profile.bio.length > 90 ? profile.bio.slice(0, 90) + '…' : profile.bio,
      followersCount,
      followingCount,
      isFollowing,
      isSelf: req.user ? req.user.id === user.id : false,
    },
    reviews: reviews.map((r) => formatReviewRow(r, req.user)),
    isGuestLimited: isGuest,
  });
});

app.patch('/api/users/me', requireAuth, (req, res) => {
  const { bio, displayName } = req.body || {};
  const nextBio = typeof bio === 'string' ? bio.trim().slice(0, 300) : req.user.bio;
  const nextName =
    typeof displayName === 'string' && displayName.trim()
      ? displayName.trim().slice(0, 60)
      : req.user.display_name;

  db.prepare('UPDATE users SET bio = ?, display_name = ? WHERE id = ?').run(nextBio, nextName, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: formatUserPublic(updated) });
});

app.post('/api/users/:username/follow', requireAuth, (req, res) => {
  const target = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(req.params.username);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }
  const existing = db
    .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
    .get(req.user.id, target.id);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user.id, target.id);
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
      req.user.id,
      target.id,
      new Date().toISOString()
    );
  }
  const followersCount = db.prepare('SELECT COUNT(*) as cnt FROM follows WHERE following_id = ?').get(target.id).cnt;
  res.json({ isFollowing: !existing, followersCount });
});

// --- Reviewer Dashboard ---
app.get('/api/dashboard', requireAuth, (req, res) => {
  runLockInSweep();
  const userId = req.user.id;
  const badge = getBadgeByLevel(req.user.badge_level);
  const nextBadge = getNextBadge(req.user.badge_level);
  const dailyUsed = getDailyReviewsUsed(userId);

  const agg = db
    .prepare(
      `SELECT
        COUNT(*) AS total_reviews,
        COALESCE(SUM(likes_count), 0) AS total_likes,
        COALESCE(SUM(views), 0) AS total_views
       FROM reviews
       WHERE user_id = ?`
    )
    .get(userId);

  const reviews = db
    .prepare(
      `SELECT r.*, i.title AS item_title, i.category AS item_category,
              u.username AS author_username, u.display_name AS author_display_name,
              u.avatar_url AS author_avatar_url, u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(userId);

  const history = db
    .prepare(
      `SELECT ph.*, i.title AS item_title
       FROM points_history ph
       LEFT JOIN reviews r ON r.id = ph.review_id
       LEFT JOIN items i ON i.id = r.item_id
       WHERE ph.user_id = ?
       ORDER BY ph.created_at DESC
       LIMIT 50`
    )
    .all(userId);

  res.json({
    stats: {
      totalReviews: agg.total_reviews,
      totalLikes: agg.total_likes,
      totalViews: agg.total_views,
      totalPoints: req.user.total_points,
      dailyUsed,
      dailyLimit: badge.dailyLimit,
      badge,
      nextBadge,
    },
    reviews: reviews.map((r) => formatReviewRow(r, req.user)),
    pointsHistory: history,
  });
});

// --- Admin Routes ---
app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  const usersCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  const itemsCount = db.prepare('SELECT COUNT(*) as cnt FROM items').get().cnt;
  const reviewsCount = db.prepare('SELECT COUNT(*) as cnt FROM reviews').get().cnt;
  const openReports = db.prepare("SELECT COUNT(*) as cnt FROM reports WHERE status = 'open'").get().cnt;
  const totalPoints = db.prepare('SELECT COALESCE(SUM(total_points), 0) as sum FROM users').get().sum;
  res.json({ usersCount, itemsCount, reviewsCount, openReports, totalPoints });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.*, COUNT(r.id) as review_count
       FROM users u
       LEFT JOIN reviews r ON r.user_id = u.id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    )
    .all();
  res.json({
    users: users.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      email: u.email,
      role: u.role,
      status: u.status,
      badgeLevel: u.badge_level,
      badgeName: getBadgeByLevel(u.badge_level).name,
      totalPoints: u.total_points,
      reviewCount: u.review_count,
      createdAt: u.created_at,
    })),
  });
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const { status, badgeLevel, totalPoints, pointsDelta } = req.body || {};
  if (status && ['active', 'suspended', 'banned'].includes(status)) {
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
  }
  if (badgeLevel === 'auto') {
    db.prepare('UPDATE users SET badge_override = NULL WHERE id = ?').run(targetId);
    syncUserBadge(targetId);
  } else if (badgeLevel !== undefined) {
    const lvl = Math.max(1, Math.min(6, Number(badgeLevel)));
    db.prepare('UPDATE users SET badge_level = ?, badge_override = ? WHERE id = ?').run(lvl, lvl, targetId);
  }
  if (totalPoints !== undefined) {
    const pts = Math.max(0, Number(totalPoints));
    const delta = pts - target.total_points;
    db.prepare('UPDATE users SET total_points = ? WHERE id = ?').run(pts, targetId);
    db.prepare('INSERT INTO points_history (user_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(
      targetId,
      delta,
      'Admin manual points adjustment',
      new Date().toISOString()
    );
  } else if (pointsDelta !== undefined && Number(pointsDelta) !== 0) {
    const delta = Number(pointsDelta);
    db.prepare('UPDATE users SET total_points = MAX(0, total_points + ?) WHERE id = ?').run(delta, targetId);
    db.prepare('INSERT INTO points_history (user_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(
      targetId,
      delta,
      'Admin manual points adjustment',
      new Date().toISOString()
    );
  }

  res.json({ ok: true });
});

app.get('/api/admin/reviews', requireAuth, requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, i.title AS item_title, i.category AS item_category,
              u.username AS author_username, u.display_name AS author_display_name,
              u.avatar_url AS author_avatar_url, u.badge_level AS author_badge_level
       FROM reviews r
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json({ reviews: rows.map((r) => formatReviewRow(r, req.user)) });
});

app.patch('/api/admin/reviews/:id', requireAuth, requireAdmin, (req, res) => {
  const reviewId = Number(req.params.id);
  const { isHidden } = req.body || {};
  db.prepare('UPDATE reviews SET is_hidden = ? WHERE id = ?').run(isHidden ? 1 : 0, reviewId);
  res.json({ ok: true });
});

app.delete('/api/admin/reviews/:id', requireAuth, requireAdmin, (req, res) => {
  const reviewId = Number(req.params.id);
  const rev = db.prepare('SELECT user_id FROM reviews WHERE id = ?').get(reviewId);
  if (rev) {
    db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
    syncUserBadge(rev.user_id);
  }
  res.json({ ok: true });
});

app.get('/api/admin/reports', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT rep.*, r.body AS review_body, r.rating AS review_rating, r.is_hidden AS review_hidden,
              i.title AS item_title, u.username AS reporter_username, au.username AS author_username
       FROM reports rep
       JOIN reviews r ON r.id = rep.review_id
       JOIN items i ON i.id = r.item_id
       JOIN users u ON u.id = rep.reporter_id
       JOIN users au ON au.id = r.user_id
       ORDER BY CASE WHEN rep.status = 'open' THEN 0 ELSE 1 END, rep.created_at DESC`
    )
    .all();
  res.json({ reports: rows });
});

app.patch('/api/admin/reports/:id', requireAuth, requireAdmin, (req, res) => {
  const reportId = Number(req.params.id);
  const { status, hideReview } = req.body || {};
  const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
  if (!rep) return res.status(404).json({ error: 'Report not found.' });

  if (hideReview) {
    db.prepare('UPDATE reviews SET is_hidden = 1 WHERE id = ?').run(rep.review_id);
  }
  if (status && ['open', 'resolved', 'dismissed'].includes(status)) {
    db.prepare('UPDATE reports SET status = ?, resolved_at = ? WHERE id = ?').run(
      status,
      new Date().toISOString(),
      reportId
    );
  }
  res.json({ ok: true });
});

app.post('/api/admin/items', requireAuth, requireAdmin, (req, res) => {
  const { title, category, subtitle = '', description, imageUrl = '', releaseYear = '', location = '' } =
    req.body || {};
  if (!title || !CATEGORIES.includes(category) || !description) {
    return res.status(400).json({ error: 'Title, valid category, and description are required.' });
  }
  const id = db
    .prepare(
      `INSERT INTO items (title, category, subtitle, description, image_url, release_year, location, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title.trim(),
      category,
      subtitle.trim(),
      description.trim(),
      imageUrl.trim(),
      releaseYear.trim(),
      location.trim(),
      req.user.id,
      new Date().toISOString()
    ).lastInsertRowid;
  res.status(201).json({ id });
});

app.patch('/api/admin/items/:id', requireAuth, requireAdmin, (req, res) => {
  const itemId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });
  const { title, category, subtitle, description, imageUrl, releaseYear, location } = req.body || {};
  db.prepare(
    `UPDATE items SET title = ?, category = ?, subtitle = ?, description = ?, image_url = ?, release_year = ?, location = ?
     WHERE id = ?`
  ).run(
    title ?? existing.title,
    CATEGORIES.includes(category) ? category : existing.category,
    subtitle ?? existing.subtitle,
    description ?? existing.description,
    imageUrl ?? existing.image_url,
    releaseYear ?? existing.release_year,
    location ?? existing.location,
    itemId
  );
  res.json({ ok: true });
});

app.delete('/api/admin/items/:id', requireAuth, requireAdmin, (req, res) => {
  const itemId = Number(req.params.id);
  db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
  res.json({ ok: true });
});

// --- Serve built frontend in production ---
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`Verdict Review Platform running at http://localhost:${PORT}`);
});
