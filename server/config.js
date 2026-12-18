import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

export const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/expo_leads',
  appPassword: process.env.APP_PASSWORD || '',
  jwtSecret: process.env.JWT_SECRET || '',
  clientDist: path.join(root, 'client', 'dist'),
  // Optional: with a key set, cards and badges are read by Claude (much more accurate);
  // without one, the free in-browser OCR is used.
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'claude-opus-5-5',
};

if (!config.appPassword || !config.jwtSecret) {
  console.error('APP_PASSWORD and JWT_SECRET must be set in .env (copy .env.example to .env).');
  process.exit(1);
}
