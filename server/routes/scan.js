import Anthropic from '@anthropic-ai/sdk';
import { Router } from 'express';
import { config } from '../config.js';

const router = Router();
const client = config.anthropicApiKey ? new Anthropic({ apiKey: config.anthropicApiKey }) : null;

const FIELDS = ['name', 'designation', 'company', 'mobile', 'phone', 'email', 'website', 'linkedin', 'address'];

const SCHEMA = {
  type: 'object',
  properties: Object.fromEntries([...FIELDS, 'all_text'].map((f) => [f, { type: 'string' }])),
  required: [...FIELDS, 'all_text'],
  additionalProperties: false,
};

const PROMPT = `This photo was taken by a salesperson at a trade exhibition. It shows a visiting card (business card) or an exhibition visitor badge. Extract the contact details of the person the card or badge belongs to.

- Use only text you can read in the photo. Leave a field as "" when it is not printed; never guess or fill in typical values.
- On an exhibition badge, leave out the event's own details: event name, dates, venue, organiser, sponsors, partner logos and the event website. The visitor's name and company are usually the large text in the middle of the badge.
- mobile: mobile numbers. phone: landline, office or fax numbers (add " (fax)" after a fax number). Separate several numbers with ", " and keep the country code if printed.
- email: separate several with ", ".
- company: the organisation's name as printed. address: the company's address on one line (never the event venue).
- name: the person's name, written in normal capitalisation (e.g. "Erpa Chandu", not "ERPA CHANDU").
- all_text: every piece of readable text on the card or badge, one line each.`;

// Server-side fallback re-runs a declined request on another model; only these models support it.
const SUPPORTS_FALLBACK = /^claude-(fable-5|opus-5|sonnet-5-5)/;

router.get('/status', (_req, res) => {
  res.json({ ai: Boolean(client) });
});

router.post('/card', async (req, res) => {
  if (!client) return res.status(404).json({ error: 'AI card reading is not set up' });

  const image = String(req.body?.image || '');
  const prefix = 'data:image/jpeg;base64,';
  if (!image.startsWith(prefix) || image.length > 7_000_000) {
    return res.status(400).json({ error: 'Card photo must be a JPEG image under 5 MB' });
  }

  let response;
  try {
    response = await client.beta.messages.create({
      model: config.aiModel,
      max_tokens: 16000,
      ...(SUPPORTS_FALLBACK.test(config.aiModel)
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }
        : {}),
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.slice(prefix.length) } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      console.error('Anthropic API key was rejected');
      return res.status(502).json({ error: 'The AI key on the server is not valid' });
    }
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: 'Too many scans at once. Try again in a moment.' });
    }
    if (err instanceof Anthropic.APIError) {
      console.error(`Anthropic API error ${err.status}: ${err.message}`);
      return res.status(502).json({ error: 'The AI card reader is not available right now' });
    }
    throw err;
  }

  if (response.stop_reason === 'refusal') {
    return res.status(422).json({ error: 'The AI could not read this photo' });
  }
  const text = response.content.find((b) => b.type === 'text')?.text;
  let data;
  try {
    data = JSON.parse(text || '');
  } catch {
    return res.status(502).json({ error: 'The AI returned an unreadable answer. Try again.' });
  }

  const fields = {};
  for (const f of FIELDS) fields[f] = typeof data[f] === 'string' ? data[f].trim().slice(0, 300) : '';
  res.json({ fields, rawText: typeof data.all_text === 'string' ? data.all_text.slice(0, 5000) : '' });
});

export default router;
