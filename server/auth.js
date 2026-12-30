import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { db } from './db.js';

const SESSION_COOKIE = 'verdict_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function getSessionSecret() {
  return process.env.SESSION_SECRET || 'verdict-local-dev-secret-change-in-production';
}

export function getGoogleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim();
}

export function isDemoAuthAllowed() {
  return process.env.ALLOW_DEMO_AUTH !== 'false';
}

export function signSessionToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export function setSessionCookie(res, userId) {
  const token = signSessionToken(userId);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function attachUser(req, _res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  const userId = verifySessionToken(token);
  if (userId) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (user && user.status !== 'banned') {
      req.user = user;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
  }
  if (req.user.status === 'banned') {
    return res.status(403).json({ error: 'Your account has been banned.' });
  }
  if (req.user.status === 'suspended') {
    return res.status(403).json({ error: 'Your account is currently suspended from posting or interacting.' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

export async function verifyGoogleCredential(credential) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured on the server.');
  }
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.sub) {
    throw new Error('Invalid Google ID token.');
  }
  return {
    sub: payload.sub,
    email: payload.email || '',
    name: payload.name || payload.email?.split('@')[0] || 'Reviewer',
    picture: payload.picture || '',
  };
}
