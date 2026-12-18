import crypto from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AUTH_COOKIE, requireAuth } from '../middleware/auth.js';

const router = Router();
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const failed = new Map(); // ip -> { count, lockedUntil }

function samePassword(a, b) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

router.post('/login', (req, res) => {
  const ip = req.ip;
  const entry = failed.get(ip);
  if (entry?.lockedUntil > Date.now()) {
    return res.status(429).json({ error: 'Too many wrong attempts. Try again in a few minutes.' });
  }

  const staffName = String(req.body?.staffName || '').trim().slice(0, 60);
  const password = String(req.body?.password || '');
  if (!staffName) {
    return res.status(400).json({ error: 'Enter your name' });
  }
  if (!samePassword(password, config.appPassword)) {
    const count = (entry?.count || 0) + 1;
    failed.set(ip, count >= 5 ? { count: 0, lockedUntil: Date.now() + 5 * 60 * 1000 } : { count });
    return res.status(401).json({ error: 'Wrong password' });
  }

  failed.delete(ip);
  const token = jwt.sign({ staffName }, config.jwtSecret, { expiresIn: '30d' });
  res.cookie(AUTH_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: THIRTY_DAYS });
  res.json({ staffName });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ staffName: req.user.staffName });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE);
  res.json({ ok: true });
});

export default router;
