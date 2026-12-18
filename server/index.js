import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { config } from './config.js';
import { requireAppHeader, requireAuth } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import leadRoutes from './routes/leads.js';
import scanRoutes from './routes/scan.js';

const app = express();
app.disable('x-powered-by');
// Behind Render / nginx: trust the proxy so HTTPS is detected (secure cookie) and the real client IP is used
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' })); // card photos arrive as base64 JPEG
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: mongoose.connection.readyState === 1 }));
app.use('/api', requireAppHeader);
app.use('/api/auth', authRoutes);
app.use('/api/leads', requireAuth, leadRoutes);
app.use('/api/scan', requireAuth, scanRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// In production Express also serves the built React app (npm run build).
if (fs.existsSync(config.clientDist)) {
  // Built files in /assets have a content hash in their name, so phones may keep them for a
  // year. The OCR files change only with a new version of the app. index.html is always
  // checked, so a new deploy reaches phones on the next open.
  app.use(
    express.static(config.clientDist, {
      setHeaders(res, filePath) {
        const rel = path.relative(config.clientDist, filePath).replace(/\\/g, '/');
        if (rel.startsWith('assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else if (rel.startsWith('ocr/')) res.setHeader('Cache-Control', 'public, max-age=604800');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    })
  );
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } }));
}

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Photo is too large' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' });
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: Object.values(err.errors).map((e) => e.message).join(', ') });
  }
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

try {
  await mongoose.connect(config.mongoUri);
  console.log(`MongoDB connected: ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
} catch (err) {
  console.error(`Could not connect to MongoDB at ${config.mongoUri}: ${err.message}`);
  process.exit(1);
}

app.listen(config.port, '0.0.0.0', () => {
  console.log(`API running on http://localhost:${config.port}`);
});
