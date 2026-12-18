// Reads the common QR code formats found on visiting cards and exhibition badges.
import { COMPANY, DESIGNATION, STRONG_COMPANY, emptyFields, looksLikeMobile, parseCardText, titleCase } from './parseCard.js';

const append = (current, value) => [current, value].map((v) => (v || '').trim()).filter(Boolean).join(', ');

function unescapeVCard(v) {
  return v.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
}

function parseVCard(text) {
  const out = emptyFields();
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const head = line.slice(0, colon).toUpperCase();
    const key = head.split(';')[0].replace(/^ITEM\d+\./, '');
    const value = unescapeVCard(line.slice(colon + 1));
    if (!value) continue;
    switch (key) {
      case 'FN':
        out.name = value;
        break;
      case 'N':
        if (!out.name) {
          const [last, first, middle, prefix] = value.split(';');
          out.name = [prefix, first, middle, last].filter(Boolean).join(' ').trim();
        }
        break;
      case 'ORG':
        out.company = value.split(';').filter(Boolean).join(', ');
        break;
      case 'TITLE':
      case 'ROLE':
        out.designation = out.designation || value;
        break;
      case 'TEL': {
        const number = value.replace(/^tel:/i, '');
        if (/CELL|MOBILE|IPHONE/.test(head)) out.mobile = append(out.mobile, number);
        else if (/FAX/.test(head)) out.phone = append(out.phone, `${number} (fax)`);
        else out.phone = append(out.phone, number);
        break;
      }
      case 'EMAIL':
        out.email = append(out.email, value.replace(/^mailto:/i, ''));
        break;
      case 'URL':
      case 'X-SOCIALPROFILE':
        if (/linkedin\.com/i.test(value)) out.linkedin = value;
        else if (key === 'URL' && !out.website) out.website = value;
        break;
      case 'ADR':
        out.address = append(out.address, value.split(';').filter((s) => s.trim()).join(', '));
        break;
      case 'NOTE':
        out.notes = value;
        break;
      default:
    }
  }
  // Some cards only fill "phone": treat a lone number as the mobile
  if (!out.mobile && out.phone && !out.phone.includes(',') && !out.phone.includes('fax')) {
    out.mobile = out.phone;
    out.phone = '';
  }
  return out;
}

/** MECARD:N:Sharma,Rahul;TEL:...;EMAIL:...;; and BIZCARD:N:Rahul;X:Sharma;C:Company;; */
function parseSemicolonCard(text, isBizcard) {
  const out = emptyFields();
  const body = text.replace(/^(MECARD|BIZCARD):/i, '');
  const parts = body.split(/(?<!\\);/);
  let first = '';
  let last = '';
  for (const part of parts) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const key = part.slice(0, colon).toUpperCase();
    const value = part.slice(colon + 1).replace(/\\([;:,\\])/g, '$1').trim();
    if (!value) continue;
    if (isBizcard) {
      if (key === 'N') first = value;
      else if (key === 'X') last = value;
      else if (key === 'T') out.designation = value;
      else if (key === 'C') out.company = value;
      else if (key === 'A') out.address = value;
      else if (key === 'B') out.phone = append(out.phone, value);
      else if (key === 'M') out.mobile = append(out.mobile, value);
      else if (key === 'E') out.email = append(out.email, value);
    } else if (key === 'N') {
      const [l, f] = value.split(',');
      out.name = [f, l].filter(Boolean).join(' ').trim();
    } else if (key === 'ORG') out.company = value;
    else if (key === 'TITLE') out.designation = value;
    else if (key === 'TEL') out.mobile = append(out.mobile, value);
    else if (key === 'EMAIL') out.email = append(out.email, value);
    else if (key === 'URL') {
      if (/linkedin\.com/i.test(value)) out.linkedin = value;
      else out.website = value;
    } else if (key === 'ADR') out.address = value.replace(/,+/g, ', ');
    else if (key === 'NOTE') out.notes = value;
  }
  if (isBizcard) out.name = [first, last].filter(Boolean).join(' ');
  return out;
}

const KEY_MAP = {
  name: 'name', fullname: 'name', visitorname: 'name', contactname: 'name', delegatename: 'name', fn: 'name',
  company: 'company', companyname: 'company', organization: 'company', organisation: 'company', org: 'company', firm: 'company',
  designation: 'designation', title: 'designation', jobtitle: 'designation', position: 'designation', role: 'designation',
  email: 'email', emailid: 'email', mail: 'email', emailaddress: 'email',
  mobile: 'mobile', mobileno: 'mobile', mobilenumber: 'mobile', cell: 'mobile', whatsapp: 'mobile', contactno: 'mobile', contactnumber: 'mobile',
  phone: 'phone', phoneno: 'phone', phonenumber: 'phone', tel: 'phone', telephone: 'phone', contact: 'phone',
  website: 'website', web: 'website', url: 'website', site: 'website',
  address: 'address', city: 'address', state: 'address', country: 'address', location: 'address',
  linkedin: 'linkedin',
};

// Registration / badge numbers: kept in the notes as "Badge ID: …"
const BADGE_ID_KEYS = new Set([
  'id', 'regno', 'regid', 'regnumber', 'registrationno', 'registrationid', 'registrationnumber',
  'badgeid', 'badgeno', 'badgenumber', 'visitorid', 'visitorno', 'delegateid', 'barcode', 'uid', 'ticketno', 'ticketid',
]);

/** Badge QR codes as JSON or "Name: X" lines. Returns null if nothing recognisable. */
function parseKeyValues(pairs) {
  const out = emptyFields();
  let first = '';
  let last = '';
  let found = 0;
  for (const [rawKey, rawValue] of pairs) {
    const key = String(rawKey).toLowerCase().replace(/[^a-z]/g, '');
    const value = String(rawValue ?? '').trim();
    if (!value || typeof rawValue === 'object') continue;
    if (key === 'firstname' || key === 'fname') { first = value; found++; continue; }
    if (key === 'lastname' || key === 'lname' || key === 'surname') { last = value; found++; continue; }
    if (BADGE_ID_KEYS.has(key)) { out.notes = `Badge ID: ${value}`; continue; }
    const field = KEY_MAP[key];
    if (!field) continue;
    found++;
    out[field] = ['address', 'phone', 'mobile', 'email'].includes(field) ? append(out[field], value) : value;
  }
  if (!out.name && (first || last)) out.name = `${first} ${last}`.trim();
  return found >= 2 ? out : null;
}

function flatten(obj, into = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, into);
    else into.push([k, Array.isArray(v) ? v.join(', ') : v]);
  }
  return into;
}

const ONLY_EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const ONLY_URL = /^(?:https?:\/\/|www\.)\S+$/i;
const ONLY_PHONE = /^\+?[\d\s\-().]{8,20}$/;
const ONLY_ID = /^(?=.*\d)[A-Za-z0-9\-_/#.]{4,30}$/;

/**
 * Badge systems often join the visitor's fields with "|", e.g.
 * "PQR212984|SANTHOSH KUMAR CHEETIRALS|SRINIVASA ENTERPRISES|MD|= NOW()|".
 * The order differs between organisers, so each value is recognised by what it looks like.
 */
function parseDelimited(t) {
  if (/[\r\n]/.test(t)) return null;
  const sep = ['|', '^', '~', '\t'].find((s) => t.split(s).filter((p) => p.trim()).length >= 3);
  if (!sep) return null;
  const out = emptyFields();
  const ids = [];
  const texts = [];
  for (const part of t.split(sep).map((p) => p.trim())) {
    // skip empty values and spreadsheet formulas left in by the badge system ("= NOW()")
    if (!/[A-Za-z0-9]/.test(part) || part.startsWith('=') || /^(?:null|undefined|n\/?a|nil|none)$/i.test(part)) continue;
    if (ONLY_EMAIL.test(part)) out.email = append(out.email, part.toLowerCase());
    else if (ONLY_URL.test(part)) {
      if (/linkedin\.com/i.test(part)) out.linkedin = part;
      else out.website = out.website || part;
    } else if (ONLY_PHONE.test(part) && part.replace(/\D/g, '').length >= 8) {
      if (looksLikeMobile(part)) out.mobile = append(out.mobile, part);
      else out.phone = append(out.phone, part);
    } else if (ONLY_ID.test(part)) ids.push(part);
    else texts.push(part);
  }

  const leftovers = [];
  for (const part of texts) {
    const short = part.split(/\s+/).length <= 5;
    if (STRONG_COMPANY.test(part) && !out.company) out.company = part;
    else if (DESIGNATION.test(part) && short && !out.designation) out.designation = part;
    else if (COMPANY.test(part) && !out.company) out.company = part;
    else leftovers.push(part);
  }
  // The person's name usually comes first, then the company
  if (leftovers.length) out.name = leftovers.shift();
  if (!out.company && leftovers.length) out.company = leftovers.shift();
  if (out.name === out.name.toUpperCase()) out.name = titleCase(out.name);
  if (ids.length) out.notes = `Badge ID: ${ids.join(', ')}`;

  return out.name || out.company || out.email || out.mobile || out.phone ? out : null;
}

/** Returns { fields, note } where note explains anything the user should know. */
export function parseQr(text) {
  const t = String(text || '').trim();
  if (/^BEGIN:VCARD/i.test(t)) return { fields: parseVCard(t) };
  if (/^MECARD:/i.test(t)) return { fields: parseSemicolonCard(t, false) };
  if (/^BIZCARD:/i.test(t)) return { fields: parseSemicolonCard(t, true) };
  if (/^mailto:/i.test(t)) return { fields: { ...emptyFields(), email: decodeURIComponent(t.slice(7).split('?')[0]) } };
  if (/^tel:/i.test(t)) return { fields: { ...emptyFields(), mobile: t.slice(4) } };
  if (/^MATMSG:/i.test(t)) {
    const to = /TO:([^;]+)/i.exec(t);
    return { fields: { ...emptyFields(), email: to ? to[1] : '' } };
  }
  if (/^(https?:\/\/|www\.)\S+$/i.test(t)) {
    const fields = emptyFields();
    if (/linkedin\.com/i.test(t)) fields.linkedin = t;
    else fields.website = t;
    return { fields, note: 'This QR code only has a web link. Scan the visiting card too to get the person\'s details.' };
  }
  if (t.startsWith('{')) {
    try {
      const fields = parseKeyValues(flatten(JSON.parse(t)));
      if (fields) return { fields };
    } catch {
      // not JSON after all
    }
  }
  const labelled = t
    .split(/\r?\n|;|\|/)
    .map((l) => /^\s*([A-Za-z][A-Za-z .]{1,25})\s*[:=]\s*(.+)$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]);
  const fromLabels = labelled.length >= 2 && parseKeyValues(labelled);
  if (fromLabels) return { fields: fromLabels };

  const delimited = parseDelimited(t);
  if (delimited) return { fields: delimited };

  if (/^[A-Za-z0-9\-_]{4,40}$/.test(t)) {
    return {
      fields: { ...emptyFields(), notes: `Badge ID: ${t}` },
      note: 'This QR code only has a badge number, not the visitor\'s name or contact details. Scan their visiting card or type the details.',
    };
  }
  return { fields: parseCardText(t) };
}
