import { api } from '../api.js';
import { initials, mailLink, saveToContacts, telLink, timeAgo, whatsappLink } from '../lib/contact.js';
import Icon from './Icon.jsx';

const STATUS_LABEL = { contacted: 'Contacted', meeting: 'Meeting', won: 'Won', lost: 'Lost' };

export default function LeadCard({ lead, onOpen, compact = false }) {
  const number = lead.mobile || lead.phone;
  const stop = (e) => e.stopPropagation();

  return (
    <article className="lead-card" onClick={() => onOpen(lead)}>
      <div className="lead-main">
        {lead.hasImage ? (
          <img className="lead-thumb" src={api.imageUrl(lead)} alt="" loading="lazy" />
        ) : (
          <div className="lead-avatar">{initials(lead.name || lead.company)}</div>
        )}
        <div className="lead-info">
          <div className="lead-name">
            {lead.name || lead.company || 'No name'}
            <span className={`badge badge-${lead.interest}`}>{lead.interest}</span>
            {STATUS_LABEL[lead.status] && <span className="badge badge-status">{STATUS_LABEL[lead.status]}</span>}
          </div>
          <div className="lead-sub">{[lead.designation, lead.name ? lead.company : ''].filter(Boolean).join(' · ')}</div>
          <div className="lead-meta">
            {timeAgo(lead.createdAt)}
            {lead.capturedBy && ` · by ${lead.capturedBy}`}
            {!compact && lead.event && ` · ${lead.event}`}
          </div>
        </div>
      </div>

      {!compact && (
        <div className="lead-actions" onClick={stop}>
          {number && (
            <a className="action" href={telLink(number)}>
              <Icon name="phone" size={16} />
              Call
            </a>
          )}
          {number && (
            <a className="action action-wa" href={whatsappLink(number)} target="_blank" rel="noreferrer">
              <Icon name="chat" size={16} />
              WhatsApp
            </a>
          )}
          {lead.email && (
            <a className="action" href={mailLink(lead.email)}>
              <Icon name="mail" size={16} />
              Email
            </a>
          )}
          <button className="action" onClick={() => saveToContacts(lead)} aria-label="Save to phone contacts">
            <Icon name="userPlus" size={16} />
            Save
          </button>
        </div>
      )}
    </article>
  );
}
