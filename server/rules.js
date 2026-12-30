export const CATEGORIES = [
  'Movies',
  'Series',
  'TV Shows',
  'Sports',
  'Games',
  'Places',
  'Shops',
  'Malls',
  'Restaurants',
  'Gaming Areas',
  'Parks',
  'Other items',
];

export const BADGE_LEVELS = [
  { level: 1, name: 'New Voice', minReviews: 0, dailyLimit: 3 },
  { level: 2, name: 'Trusted Reviewer', minReviews: 25, dailyLimit: 5 },
  { level: 3, name: 'Expert Reviewer', minReviews: 100, dailyLimit: 7 },
  { level: 4, name: 'Influential Critic', minReviews: 250, dailyLimit: 10 },
  { level: 5, name: 'Legend Critic', minReviews: 500, dailyLimit: 15 },
  { level: 6, name: 'Grand Master', minReviews: 1000, dailyLimit: 20 },
];

export const LOCK_IN_HOURS = 48;
export const LOCK_IN_MS = LOCK_IN_HOURS * 60 * 60 * 1000;
export const BASE_REVIEW_POINTS = 8;
export const MAX_REVIEW_POINTS = 150;
export const MIN_WORDS = 10;
export const MAX_WORDS = 300;

export function getBadgeByLevel(level) {
  return BADGE_LEVELS.find((b) => b.level === Number(level)) || BADGE_LEVELS[0];
}

export function getBadgeForReviewCount(validReviewCount) {
  let matched = BADGE_LEVELS[0];
  for (const badge of BADGE_LEVELS) {
    if (validReviewCount >= badge.minReviews) {
      matched = badge;
    }
  }
  return matched;
}

export function getNextBadge(currentLevel) {
  return BADGE_LEVELS.find((b) => b.level === Number(currentLevel) + 1) || null;
}

export function countWords(text) {
  if (typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function isValidRating(rating) {
  const num = Number(rating);
  if (!Number.isFinite(num)) return false;
  if (num < 0.5 || num > 5.0) return false;
  return Math.round(num * 2) === num * 2;
}

export function calculatePerformanceBreakdown({ views = 0, likes = 0, dislikes = 0 }) {
  const viewPoints = Math.floor(views / 10) * 1;
  const likePoints = likes * 3;
  const dislikePoints = dislikes * -2;
  const bonus50Views = views >= 50 ? 10 : 0;
  const bonus100Views = views >= 100 ? 20 : 0;
  const bonus25Likes = likes >= 25 ? 30 : 0;
  const dislikePenalty = dislikes > likes ? -10 : 0;

  const rawPerformance =
    viewPoints +
    likePoints +
    dislikePoints +
    bonus50Views +
    bonus100Views +
    bonus25Likes +
    dislikePenalty;

  const rawTotal = BASE_REVIEW_POINTS + rawPerformance;
  const finalTotal = Math.max(0, Math.min(MAX_REVIEW_POINTS, rawTotal));
  const settlementDelta = finalTotal - BASE_REVIEW_POINTS;

  return {
    basePoints: BASE_REVIEW_POINTS,
    viewPoints,
    likePoints,
    dislikePoints,
    bonus50Views,
    bonus100Views,
    bonus25Likes,
    dislikePenalty,
    rawTotal,
    finalTotal,
    settlementDelta,
  };
}

export function truncateForGuest(text, maxWords = 24) {
  if (typeof text !== 'string') return '';
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ') + '…';
}

export function normalizeUsername(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 30);
}
