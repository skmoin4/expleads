import { Router } from 'express';
import mongoose from 'mongoose';
import { CardImage } from '../models/CardImage.js';
import { INTERESTS, Lead, STATUSES } from '../models/Lead.js';

const router = Router();

const EDITABLE = [
  'name', 'designation', 'company', 'mobile', 'phone', 'email', 'website', 'linkedin',
  'address', 'interest', 'status', 'notes', 'source', 'event', 'rawText',
];
const SEARCHABLE = ['name', 'company', 'designation', 'email', 'mobile', 'phone', 'notes', 'event', 'capturedBy', 'address'];
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

function pickFields(body = {}) {
  const data = {};
  for (const f of EDITABLE) {
    if (body[f] !== undefined && body[f] !== null) data[f] = String(body[f]).trim();
  }
  return data;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFilter(query) {
  const filter = {};
  const q = String(query.q || '').trim();
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = SEARCHABLE.map((f) => ({ [f]: re }));
  }
  if (INTERESTS.includes(query.interest)) filter.interest = query.interest;
  if (STATUSES.includes(query.status)) filter.status = query.status;
  if (query.event) filter.event = String(query.event);
  return filter;
}

async function findLead(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ error: 'Lead not found' });
    return null;
  }
  const lead = await Lead.findById(req.params.id);
  if (!lead) res.status(404).json({ error: 'Lead not found' });
  return lead;
}

async function findDuplicate(lead) {
  if (!lead.emailKeys.length && !lead.phoneKeys.length) return null;
  const or = [];
  if (lead.emailKeys.length) or.push({ emailKeys: { $in: lead.emailKeys } });
  if (lead.phoneKeys.length) or.push({ phoneKeys: { $in: lead.phoneKeys } });
  return Lead.findOne({ _id: { $ne: lead._id }, $or: or }).select('name company capturedBy event createdAt');
}

async function saveImage(dataUrl) {
  const prefix = 'data:image/jpeg;base64,';
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
    throw Object.assign(new Error('Card photo must be a JPEG image'), { status: 400 });
  }
  const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg || bytes.length > MAX_IMAGE_BYTES) {
    throw Object.assign(new Error('Card photo could not be read'), { status: 400 });
  }
  const image = await CardImage.create({ data: bytes, contentType: 'image/jpeg', size: bytes.length });
  return String(image._id);
}

async function removeImage(imageId) {
  if (imageId && mongoose.isValidObjectId(imageId)) await CardImage.deleteOne({ _id: imageId }).catch(() => {});
}

function hasContactInfo(lead) {
  return ['name', 'company', 'email', 'mobile', 'phone'].some((f) => lead[f]);
}

/** Shared by create and update: duplicate check, optional new photo, save. */
async function saveLead(req, res, lead, isNew) {
  if (!hasContactInfo(lead)) {
    return res.status(400).json({ error: 'Enter at least a name, company, email or phone number' });
  }
  const oldKeys = [...lead.emailKeys, ...lead.phoneKeys].join(',');
  lead.refreshKeys();
  // When editing, ask about a duplicate only if the email or phone number was changed;
  // otherwise a lead saved with "Save anyway" would ask again on every edit.
  const keysChanged = isNew || oldKeys !== [...lead.emailKeys, ...lead.phoneKeys].join(',');
  if (keysChanged && !req.body.force) {
    const duplicate = await findDuplicate(lead);
    if (duplicate) return res.status(409).json({ error: 'This visitor is already saved', duplicate });
  }
  await lead.validate();

  let oldImage = null;
  if (req.body.image) {
    oldImage = lead.image;
    lead.image = await saveImage(req.body.image);
  }
  try {
    await lead.save();
  } catch (err) {
    if (req.body.image) await removeImage(lead.image);
    throw err;
  }
  await removeImage(oldImage);
  res.status(isNew ? 201 : 200).json({ lead });
}

// ---------- list & reports ----------

router.get('/', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 2000);
  const leads = await Lead.find(buildFilter(req.query)).sort({ createdAt: -1 }).limit(limit);
  res.json({ leads });
});

router.get('/stats', async (req, res) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const match = req.query.event ? { event: String(req.query.event) } : {};

  const [summary] = await Lead.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        today: { $sum: { $cond: [{ $gte: ['$createdAt', startOfDay] }, 1, 0] } },
        hot: { $sum: { $cond: [{ $eq: ['$interest', 'hot'] }, 1, 0] } },
        warm: { $sum: { $cond: [{ $eq: ['$interest', 'warm'] }, 1, 0] } },
        cold: { $sum: { $cond: [{ $eq: ['$interest', 'cold'] }, 1, 0] } },
      },
    },
  ]);
  const byStaff = await Lead.aggregate([
    { $match: match },
    { $group: { _id: '$capturedBy', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  res.json({
    total: summary?.total || 0,
    today: summary?.today || 0,
    hot: summary?.hot || 0,
    warm: summary?.warm || 0,
    cold: summary?.cold || 0,
    byStaff: byStaff.map((s) => ({ staff: s._id || 'Unknown', count: s.count })),
  });
});

router.get('/events', async (_req, res) => {
  const events = (await Lead.distinct('event')).filter(Boolean).sort();
  res.json({ events });
});

router.get('/export.csv', async (req, res) => {
  const columns = [
    ['createdAt', 'Date'], ['event', 'Event'], ['capturedBy', 'Captured By'], ['interest', 'Interest'],
    ['status', 'Status'], ['name', 'Name'], ['designation', 'Designation'], ['company', 'Company'],
    ['mobile', 'Mobile'], ['phone', 'Phone'], ['email', 'Email'], ['website', 'Website'],
    ['linkedin', 'LinkedIn'], ['address', 'Address'], ['notes', 'Notes'], ['source', 'Source'],
  ];
  const leads = await Lead.find(buildFilter(req.query)).sort({ createdAt: 1 }).lean();

  const cell = (key, value) => {
    let v = value instanceof Date ? value.toLocaleString('en-IN') : String(value ?? '');
    if ((key === 'mobile' || key === 'phone') && v) {
      // Keep "+91 98200 12345" as text in Excel instead of a number like 9.18E+11
      v = `="${v.replace(/[^0-9+\-()\s,/a-zA-Z.]/g, '')}"`;
    } else if (/^[=+\-@\t\r]/.test(v)) {
      v = `'${v}`; // never let Excel run a typed value as a formula
    }
    return `"${v.replace(/"/g, '""')}"`;
  };

  const lines = [columns.map(([, label]) => `"${label}"`).join(',')];
  for (const lead of leads) lines.push(columns.map(([key]) => cell(key, lead[key])).join(','));

  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="expo-leads-${date}.csv"`);
  res.send('﻿' + lines.join('\r\n')); // BOM so Excel shows every character correctly
});

// ---------- single lead ----------

router.get('/:id', async (req, res) => {
  const lead = await findLead(req, res);
  if (lead) res.json({ lead });
});

router.get('/:id/image', async (req, res) => {
  const lead = await findLead(req, res);
  if (!lead) return;
  const image = mongoose.isValidObjectId(lead.image) ? await CardImage.findById(lead.image) : null;
  if (!image) return res.status(404).end();
  res.setHeader('Content-Type', image.contentType);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(image.data);
});

router.post('/', async (req, res) => {
  const lead = new Lead({ ...pickFields(req.body), capturedBy: req.user.staffName });
  await saveLead(req, res, lead, true);
});

router.put('/:id', async (req, res) => {
  const lead = await findLead(req, res);
  if (!lead) return;
  lead.set(pickFields(req.body));
  await saveLead(req, res, lead, false);
});

router.delete('/:id', async (req, res) => {
  const lead = await findLead(req, res);
  if (!lead) return;
  await lead.deleteOne();
  await removeImage(lead.image);
  res.json({ ok: true });
});

export default router;
