import mongoose from 'mongoose';

// Card photos are kept in MongoDB (not on disk) so they survive restarts and
// redeploys on hosts like Render, whose disk is wiped. Each photo is ~100-400 KB.
const cardImageSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, default: 'image/jpeg' },
    size: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const CardImage = mongoose.model('CardImage', cardImageSchema);
