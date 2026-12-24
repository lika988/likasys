import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

/* ------------------------------------------------------------------ */
/* Sekreti i JWT — gjenerohet vetë herën e parë, ruhet lokalisht.      */
/* ------------------------------------------------------------------ */

const SECRET_FILE = path.join(config.dataDir, 'jwt-secret');

function loadSecret() {
  try {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch { /* nuk ekziston — gjenerojmë */ }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
  return secret;
}

const SECRET = loadSecret();

const TOKEN_TTL = '7d';

/* ------------------------------------------------------------------ */
/* Fjalëkalimet — scrypt (Node crypto, pa varësi native)               */
/* ------------------------------------------------------------------ */

const SCRYPT_KEYLEN = 64;

/** Kthe hash-in e formatit `salt:hash` (të dy hex). */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${hash}`;
}

/** Verifiko fjalëkalimin kundër hash-it të ruajtur (timing-safe). */
export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/* ------------------------------------------------------------------ */
/* JWT                                                                 */
/* ------------------------------------------------------------------ */

/** Krijo token për përdoruesin. Payload: { sub, username, role }. */
export function signToken(user) {
  return jwt.sign(
    { username: user.username, role: user.role },
    SECRET,
    { subject: String(user.id), expiresIn: TOKEN_TTL }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, SECRET);
}

/* ------------------------------------------------------------------ */
/* Fastify preHandler — kërkon Authorization: Bearer <token>           */
/* ------------------------------------------------------------------ */

/** preHandler dytësor: kërkon rolin admin (vlen pas authenticate). */
export async function requireAdmin(req, reply) {
  if (req.user?.role !== 'admin') {
    return reply.code(403).send({ error: 'Kërkohet roli Administrator' });
  }
}

export async function authenticate(req, reply) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return reply.code(401).send({ error: 'Mungon token-i i autentifikimit' });
  }
  try {
    const payload = verifyToken(token);
    req.user = {
      id: Number(payload.sub),
      username: payload.username,
      role: payload.role,
    };
  } catch {
    return reply.code(401).send({ error: 'Token i pavlefshëm ose i skaduar — hyr sërish' });
  }
}
