import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export const AUTH_COOKIE = 'expo_token';

export function requireAuth(req, res, next) {
  try {
    req.user = jwt.verify(req.cookies?.[AUTH_COOKIE] || '', config.jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
}

/**
 * Every change must come from the app itself. A custom header cannot be sent by a
 * plain form or link on another website, which blocks cross-site requests that
 * would otherwise ride on the login cookie.
 */
export function requireAppHeader(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.get('X-Requested-With') === 'expo-app') {
    return next();
  }
  res.status(403).json({ error: 'Request blocked' });
}
