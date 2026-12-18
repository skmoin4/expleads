import mongoose from 'mongoose';

export const INTERESTS = ['hot', 'warm', 'cold'];
export const STATUSES = ['new', 'contacted', 'meeting', 'won', 'lost'];
export const SOURCES = ['card', 'qr', 'manual'];

const text = (maxlength = 300) => ({ type: String, trim: true, default: '', maxlength });

const leadSchema = new mongoose.Schema(
  {
    name: text(),
    designation: text(),
    company: text(),
    mobile: text(),
    phone: text(),
    email: text(),
    website: text(),
    linkedin: text(),
    address: text(2000),
    interest: { type: String, enum: INTERESTS, default: 'warm' },
    status: { type: String, enum: STATUSES, default: 'new' },
    notes: text(5000),
    source: { type: String, enum: SOURCES, default: 'manual' },
    event: text(150),
    capturedBy: text(60),
    rawText: text(10000),
    image: { type: String, default: '' }, // file name inside server/uploads

    // Normalised keys used to spot the same visitor scanned twice
    emailKeys: { type: [String], default: [] },
    phoneKeys: { type: [String], default: [] },
  },
  { timestamps: true }
);

leadSchema.index({ createdAt: -1 });
leadSchema.index({ event: 1, createdAt: -1 });
leadSchema.index({ interest: 1 });
leadSchema.index({ emailKeys: 1 });
leadSchema.index({ phoneKeys: 1 });

export function emailKeysOf(email) {
  return [...new Set(String(email || '').toLowerCase().split(/[,;\s]+/).filter((e) => e.includes('@')))];
}

/** Last 10 digits of every number, so "+91 98200 12345" and "098200-12345" match. */
export function phoneKeysOf(...values) {
  const keys = values
    .join(',')
    .split(/[,;/]+/)
    .map((p) => p.replace(/\D/g, ''))
    .filter((d) => d.length >= 8)
    .map((d) => d.slice(-10));
  return [...new Set(keys)];
}

leadSchema.methods.refreshKeys = function refreshKeys() {
  this.emailKeys = emailKeysOf(this.email);
  this.phoneKeys = phoneKeysOf(this.mobile, this.phone);
};

leadSchema.pre('save', function () {
  this.refreshKeys();
});

leadSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    ret.hasImage = Boolean(ret.image);
    delete ret._id;
    delete ret.__v;
    delete ret.image;
    delete ret.emailKeys;
    delete ret.phoneKeys;
    return ret;
  },
});

export const Lead = mongoose.model('Lead', leadSchema);
