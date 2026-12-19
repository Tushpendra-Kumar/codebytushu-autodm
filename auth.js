/**
 * Admin Session & Authentication (Zero external dependencies)
 * Restricts Admin Panel access to the owner's whitelisted email
 * (default: tushpendrakumar@gmail.com) using HMAC-SHA256 signed HttpOnly cookies.
 */

const crypto = require('crypto');

const COOKIE_NAME = 'cbt_admin_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getAllowedEmail() {
  return String(process.env.ADMIN_EMAIL || 'codebytushu@gmail.com').trim().toLowerCase();
}

function getAdminPassword() {
  return String(process.env.ADMIN_PASSWORD || 'Kavi@2196');
}

function getSessionSecret() {
  return String(
    process.env.SESSION_SECRET ||
    process.env.META_APP_SECRET ||
    `cbt_local_secret_${getAdminPassword()}`
  );
}

function signPayload(payloadB64) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

function createSessionToken(email) {
  const payload = {
    email: String(email).toLowerCase(),
    exp: Date.now() + SESSION_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !String(token).includes('.')) return null;
  const [payloadB64, sig] = String(token).split('.');
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload.email || !payload.exp || Date.now() > payload.exp) return null;
    if (payload.email.toLowerCase() !== getAllowedEmail()) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySessionToken(token);
}

function buildSessionCookieHeader(token, req) {
  const isHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(process.env.VERCEL);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function buildClearCookieHeader() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function validateLogin(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const allowed = getAllowedEmail();

  if (cleanEmail !== allowed) {
    return { ok: false, error: `Access restricted. Only ${allowed} can log in.` };
  }
  if (!cleanPass || cleanPass !== getAdminPassword()) {
    return { ok: false, error: 'Incorrect password / PIN.' };
  }
  return { ok: true, email: cleanEmail };
}

module.exports = {
  COOKIE_NAME,
  getAllowedEmail,
  getAuthenticatedUser,
  createSessionToken,
  buildSessionCookieHeader,
  buildClearCookieHeader,
  validateLogin
};
