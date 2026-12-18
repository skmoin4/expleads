/** First number from a field like "+91 98200 12345, 022 2345 6789". */
export function firstNumber(value) {
  return String(value || '').split(',')[0].replace(/\(fax\)/i, '').trim();
}

export function telLink(value) {
  return `tel:${firstNumber(value).replace(/[^\d+]/g, '')}`;
}

/** WhatsApp link; 10-digit Indian numbers get the +91 country code. */
export function whatsappLink(value) {
  let d = firstNumber(value).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}`;
}

export function mailLink(value) {
  return `mailto:${String(value || '').split(',')[0].trim()}`;
}

export function websiteLink(value) {
  const v = String(value || '').trim();
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

const esc = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

export function buildVCard(lead) {
  const parts = String(lead.name || '').trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop() : '';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(lead.name || lead.company)}`,
    `N:${esc(last)};${esc(parts.join(' '))};;;`,
  ];
  if (lead.company) lines.push(`ORG:${esc(lead.company)}`);
  if (lead.designation) lines.push(`TITLE:${esc(lead.designation)}`);
  String(lead.mobile || '').split(',').filter((n) => n.trim()).forEach((n) => lines.push(`TEL;TYPE=CELL:${n.trim()}`));
  String(lead.phone || '').split(',').filter((n) => n.trim()).forEach((n) => {
    lines.push(/fax/i.test(n) ? `TEL;TYPE=FAX:${n.replace(/\(fax\)/i, '').trim()}` : `TEL;TYPE=WORK:${n.trim()}`);
  });
  String(lead.email || '').split(',').filter((e) => e.trim()).forEach((e) => lines.push(`EMAIL;TYPE=WORK:${e.trim()}`));
  if (lead.website) lines.push(`URL:${lead.website}`);
  if (lead.linkedin) lines.push(`X-SOCIALPROFILE;TYPE=linkedin:${lead.linkedin}`);
  if (lead.address) lines.push(`ADR;TYPE=WORK:;;${esc(lead.address)};;;;`);
  const note = [lead.event && `Met at ${lead.event}`, lead.notes].filter(Boolean).join(' - ');
  if (note) lines.push(`NOTE:${esc(note)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

/** Downloads a .vcf file; on phones this opens "Add to contacts". */
export function saveToContacts(lead) {
  const blob = new Blob([buildVCard(lead)], { type: 'text/vcard' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(lead.name || lead.company || 'contact').replace(/[^\w\s-]/g, '').trim() || 'contact'}.vcf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function initials(name) {
  return String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}
