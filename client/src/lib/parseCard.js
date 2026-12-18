// Turns the raw text read from a visiting card into lead fields.
// OCR is never perfect, so every result is shown in an editable form before saving.

export const emptyFields = () => ({
  name: '', designation: '', company: '', mobile: '', phone: '',
  email: '', website: '', linkedin: '', address: '',
});

const EMAIL = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const LINKEDIN = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s,;]+/gi;
const WEBSITE = /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|in|net|org|io|co|biz|info|ai|tech|global|ae|sa|qa|om|bh|kw|uk|us|me|app|dev|store|online|site|world|asia|eu|de)(?:\.[a-z]{2})?\b(?:\/[^\s,;]*)?/gi;
const PHONE = /(?:\+|\b00)?\(?\d[\d\s\-().]{6,}\d/g;
// "Mob:", "Tel.", "E-mail -" written in front of a number, email or website
const LABEL = /\b(?:tel|telephone|ph|phone|mob|mobile|cell|fax|email|e-mail|mail|web|website|whatsapp|wa|off|office|direct|board|hp|m|t|f|e|w|p|o)\s*[:.\-]*\s*(?=[+(\d]|[A-Za-z0-9._%+-]+\s?@|www\.|https?:)/gi;

export const STRONG_COMPANY = /\b(?:pvt|private|ltd|limited|llp|llc|inc|corp|corporation|gmbh|fze|fzco|fzc|plc|w\.?l\.?l)\b/i;
export const COMPANY = /\b(?:company|co\.|technologies|technology|tech|solutions|systems|industries|industry|enterprises?|group|services|consultants|consultancy|consulting|international|global|engineering|engineers|infra|infrastructure|associates|traders|trading|exports?|imports?|labs?|studios?|agency|foundation|pharma|pharmaceuticals?|motors|builders|developers|constructions?|projects|ventures|holdings|logistics|software|networks|media|hospital|clinic|bank|institute|university|college|establishment|tours|travels?|hotels?|realty|estates|chemicals|textiles|foods|electricals?|automation|design|interiors|architects)\b/i;
export const DESIGNATION = /\b(?:ceo|cto|cfo|coo|cmo|cio|founder|co-founder|cofounder|director|manager|mgr|head|lead|engineer|executive|exec|officer|president|vice|vp|avp|svp|partner|proprietor|owner|chairman|chairperson|consultant|architect|designer|developer|analyst|specialist|coordinator|supervisor|associate|assistant|advisor|adviser|representative|sales|marketing|business development|bdm|bde|gm|agm|dgm|md|principal|incharge|in-charge|administrator|admin|accountant|technician|trainee|intern|secretary|managing|hr|purchase|procurement|operations|chief|leader|team lead)\b/i;
const ADDRESS = /\b(?:road|rd|street|lane|marg|nagar|floor|flr|bldg|building|tower|plot|sector|near|opp|behind|park|estate|complex|chowk|society|apartments?|block|phase|po box|p\.?\s?o\.?\s?box|suite|avenue|ave|highway|hwy|colony|village|taluka|dist|district|midc|industrial|gala|shop no|office no|unit no|wing|bazar|bazaar|market|mumbai|delhi|new delhi|pune|bangalore|bengaluru|chennai|hyderabad|kolkata|ahmedabad|surat|jaipur|lucknow|thane|navi mumbai|noida|gurgaon|gurugram|nagpur|indore|nashik|maharashtra|gujarat|karnataka|india|dubai|abu dhabi|sharjah|riyadh|jeddah|makkah|mecca|madinah|medina|dammam|doha|muscat|uae|saudi|ksa)\b|\b\d{3}\s?\d{3}\b/i;
const MOBILE_LABEL = /\b(?:m|mob|mobile|cell|whatsapp|wa|hp)\b/i;
const PHONE_LABEL = /\b(?:t|tel|telephone|ph|phone|o|off|office|landline|board|direct)\b/i;
const FAX_LABEL = /\bfax\b|\bf\s*[:.]/i;
const FREE_MAIL = /^(?:gmail|yahoo|ymail|hotmail|outlook|live|rediffmail|rediff|icloud|me|aol|proton|protonmail|zoho|mail|gmx)\./i;
// Exhibition badges: words that belong to the event, not to the visitor
const BADGE = /\b(?:visitor|visitors|delegate|delegates|exhibitor|exhibitors|trade visitor|business visitor)\b/i;
const EVENT_WORDS = /\b(?:visitor|visitors|delegate|delegates|exhibitor|exhibitors|expo|exposition|exhibition|edition|organi[sz]er|organi[sz]ed|sponsor|sponsors|sponsored|partner|partners|badge|entry|pass|hall|stall|booth|conference|summit|congress|fair|venue|centre|center|working for health|technology partner|media partner|powered by|www)\b/i;
// Words that only an event prints; two or more lines with them means a badge even if "VISITOR" was not read
const EVENT_STRONG = /\b(?:expo|exposition|exhibition|edition|organi[sz]er|organi[sz]ed by|sponsor|sponsors|technology partner|media partner|conference|summit|congress)\b/i;
const DATE_OR_VENUE = /\b(?:20\d\d|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|centre|center|venue|exhibition)\b/i;

const uniq = (arr) => [...new Set(arr.filter(Boolean))];
const words = (s) => s.split(/\s+/).filter(Boolean);
const has = (re, s) => {
  re.lastIndex = 0;
  return re.test(s);
};

function cleanLine(line) {
  return line
    .replace(/[|¦_~`•●■►«»“”‘’"<>{}[\]©®™=$#^]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[^A-Za-z0-9+(@]+|[^A-Za-z0-9).]+$/g, '')
    // a stray lowercase letter at either end is OCR noise from a logo or the card edge
    .replace(/^[a-z]\s+(?=[A-Z])/, '')
    .replace(/(?<=[A-Za-z]{2})\s+[a-z]$/, '')
    .trim()
    // "ga ERPA CHANDU", "XS ZOULTE ROUTEX": a 1-2 letter scrap in front of a line of capitals
    .replace(/^[A-Za-z]{1,2}\s+(?=(?:[A-Z]{3,}[\s.&-]*){2,}$)/, '');
}

/** OCR often produces noise like "@ % ~" or "EE EE IEER" from logos and lines; drop those. */
function isNoise(line) {
  if (line.length < 2) return true;
  const alnum = (line.match(/[A-Za-z0-9]/g) || []).length;
  if (alnum / line.length < 0.6) return true;
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length >= 6 && !/[aeiouy]/i.test(letters); // no vowels: not real words
}

/** How much a line looks like a person's name (higher is better). */
function nameScore(line) {
  const w = words(line);
  if (/\d/.test(line) || w.length < 1 || w.length > 5 || line.length > 40) return -Infinity;
  const longWords = w.filter((x) => x.replace(/[^A-Za-z]/g, '').length >= 3);
  if (!longWords.length) return -Infinity;
  let score = 0;
  if (w.length >= 2 && w.length <= 4) score += 4;
  if (/^[A-Za-z.'\- ]+$/.test(line)) score += 2;
  else score -= 4;
  const isTitle = w.every((x) => /^[A-Z][a-z'’-]+\.?$|^[A-Z]\.?$/.test(x));
  if (isTitle || line === line.toUpperCase()) score += 3;
  // single letters without a dot ("Y J", "f ZOULTE") are usually OCR noise, initials have dots
  score -= w.filter((x) => /^[A-Za-z]$/.test(x)).length * 3;
  return score;
}

export function titleCase(s) {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Split a run of digits that is really two numbers printed side by side. */
function splitNumbers(raw) {
  const d = raw.replace(/\D/g, '');
  if (d.length >= 8 && d.length <= 15) return [raw.trim()];
  if (d.length === 20) return [d.slice(0, 10), d.slice(10)];
  if (d.length === 24 && d.startsWith('91')) return [`+${d.slice(0, 12)}`, `+${d.slice(12)}`];
  return [];
}

export function looksLikeMobile(number) {
  let d = number.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) return true; // India
  if (/^(?:9665|9715|9745|9689|9737)\d{7,8}$/.test(d) || /^05\d{8}$/.test(d)) return true; // Gulf
  return false;
}

function extractPhones(lines) {
  const mobiles = [];
  const phones = [];
  for (const line of lines) {
    const found = line.match(PHONE) || [];
    for (const raw of found) {
      for (const number of splitNumbers(raw)) {
        const before = line.slice(0, Math.max(0, line.indexOf(raw))).slice(-12);
        if (has(FAX_LABEL, before)) phones.push(`${number} (fax)`);
        else if (has(MOBILE_LABEL, before)) mobiles.push(number);
        else if (has(PHONE_LABEL, before)) phones.push(number);
        else (looksLikeMobile(number) ? mobiles : phones).push(number);
      }
    }
  }
  return { mobiles: uniq(mobiles), phones: uniq(phones) };
}

function domainCompany(email, website) {
  const domain = (email.split('@')[1] || website.replace(/^https?:\/\//, '').replace(/^www\./, '')).toLowerCase();
  if (!domain || FREE_MAIL.test(domain)) return '';
  const label = domain.split('.')[0];
  return label.length > 2 ? titleCase(label.replace(/-/g, ' ')) : label.toUpperCase();
}

export function parseCardText(text) {
  const out = emptyFields();
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => !isNoise(l));
  const all = lines.join('\n');

  const emails = uniq((all.match(EMAIL) || []).map((e) => e.replace(/\s/g, '').toLowerCase()));
  const linkedins = uniq(all.match(LINKEDIN) || []);
  const withoutMail = all.replace(EMAIL, ' ').replace(LINKEDIN, ' ');
  const websites = uniq(
    (withoutMail.match(WEBSITE) || [])
      .map((w) => w.toLowerCase().replace(/[.)]+$/, ''))
      .filter((w) => !/^\d/.test(w))
  );

  // Phones are read from the text with emails/websites removed so their digits don't confuse things
  const phoneLines = lines.map((l) => l.replace(EMAIL, ' ').replace(LINKEDIN, ' ').replace(WEBSITE, ' '));
  const { mobiles, phones } = extractPhones(phoneLines);

  out.email = emails.join(', ');
  out.linkedin = linkedins[0] || '';
  out.website = websites[0] || '';
  out.mobile = mobiles.join(', ');
  out.phone = phones.join(', ');

  // Whatever is left on each line after removing contact details is name/company/title/address
  const textLines = [];
  lines.forEach((line) => {
    const rest = cleanLine(
      line
        .replace(LABEL, ' ')
        .replace(EMAIL, ' ')
        .replace(LINKEDIN, ' ')
        .replace(WEBSITE, ' ')
        .replace(PHONE, (m) => (splitNumbers(m).length ? ' ' : m))
    );
    if ((rest.match(/[A-Za-z]/g) || []).length >= 2) textLines.push(rest);
  });

  // Exhibition badge: the visitor's name and company are printed below the event's dates and venue,
  // and the website / address on the badge belong to the event, not the visitor.
  const isBadge = has(BADGE, all) || lines.filter((l) => has(EVENT_STRONG, l)).length >= 2;
  let start = 0;
  if (isBadge) {
    textLines.forEach((line, i) => {
      if (has(DATE_OR_VENUE, line) && i < textLines.length - 1) start = i + 1;
    });
    const emailDomain = (emails[0] || '').split('@')[1] || '';
    if (!emailDomain || !out.website.includes(emailDomain.split('.')[0])) out.website = '';
  }

  const designations = [];
  const companies = [];
  const addresses = [];
  const candidates = [];
  textLines.forEach((line, i) => {
    const hasDigits = /\d/.test(line);
    if (isBadge && (i < start || (has(EVENT_WORDS, line) && !has(STRONG_COMPANY, line)))) return;
    if (has(STRONG_COMPANY, line)) companies.push(line);
    else if (!hasDigits && has(DESIGNATION, line) && words(line).length <= 7) designations.push({ line, i });
    else if (has(ADDRESS, line) || (hasDigits && line.length > 12)) addresses.push(line);
    else if (has(COMPANY, line)) companies.push(line);
    else candidates.push({ line, i });
  });

  // Pick the most name-like line
  const emailLocal = (emails[0] || '').split('@')[0].replace(/[^a-z]/g, '');
  let best = null;
  let bestScore = -Infinity;
  for (const c of candidates) {
    const w = words(c.line);
    let score = nameScore(c.line);
    if (score === -Infinity) continue;
    score += Math.max(0, 6 - (c.i - start)); // names are near the top (of the visitor block on a badge)
    if (emailLocal) {
      const parts = w.map((x) => x.toLowerCase().replace(/[^a-z]/g, '')).filter((x) => x.length > 2);
      if (parts.some((x) => emailLocal.includes(x))) score += 8;
    }
    if (designations.some((d) => d.i === c.i + 1)) score += 5; // title printed just under the name
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  if (best) {
    out.name = best.line === best.line.toUpperCase() ? titleCase(best.line) : best.line;
  }

  // Company: a line with a company word, else a leftover heading (often the logo text), else the email domain
  if (companies.length) {
    out.company = companies[0];
  } else {
    // On a badge the company is printed right after the name
    const pool = isBadge && best ? candidates.filter((c) => c.i > best.i) : candidates;
    // Of the next two lines, take the cleaner one (badges often print the company twice)
    const [leftover] = pool
      .filter((c) => c !== best && words(c.line).length <= 6 && !/\d/.test(c.line) && nameScore(c.line) > -Infinity)
      .slice(0, 2)
      .sort((a, b) => nameScore(b.line) - nameScore(a.line));
    out.company = leftover ? leftover.line : domainCompany(out.email, out.website);
  }

  out.designation = designations.slice(0, 2).map((d) => d.line).join(', ');
  out.address = isBadge ? '' : addresses.join(', ');
  return out;
}
