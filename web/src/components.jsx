// Small shared UI pieces.
import React from 'react';

export function MicButton({ state, onClick, disabled, size = 'big' }) {
  const label = { idle: 'Tap to talk', listening: 'Listening… tap to stop', thinking: 'Thinking…', speaking: 'Speaking… talk to interrupt' }[state];
  return (
    <button
      className={`mic mic-${size} mic-${state}`}
      onClick={onClick}
      disabled={disabled || state === 'thinking'}
      aria-label={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z" />
        <path d="M19 11a7 7 0 0 1-14 0M12 18v3" fill="none" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {size === 'big' && <span className="mic-label">{label}</span>}
    </button>
  );
}

export function Waveform({ level }) {
  const bars = [0.5, 0.8, 1, 0.8, 0.5];
  const h = Math.min(1, level * 9);
  return (
    <div className="wave" aria-hidden="true">
      {bars.map((b, i) => (
        <span key={i} style={{ transform: `scaleY(${0.15 + h * b})` }} />
      ))}
    </div>
  );
}

export function Banner({ tone = 'info', children }) {
  return <div className={`banner banner-${tone}`}>{children}</div>;
}

export function Chip({ label, value, onTap, flagged }) {
  return (
    <button className={`chip ${value ? '' : 'chip-missing'} ${flagged ? 'chip-flagged' : ''}`} onClick={onTap}>
      <span className="chip-label">{label}</span>
      <span className="chip-value">{value || 'missing'}</span>
    </button>
  );
}

const STATUS_TEXT = {
  queued: 'Waiting for a free line…',
  ringing: 'Ringing…',
  talking: 'Talking',
  wrapping_up: 'Finishing call…',
  reading: 'Reading the quote…',
  retrying: 'No answer, will retry once',
  no_answer: 'No answer',
  failed: 'Call failed',
  quoted: 'Quote received',
  alt_offer: 'Different offer',
  no_price: 'No fixed price',
  needs_you: 'Wants to talk to you',
  unavailable: 'Not available',
  declined: 'Declined',
  confirmed: 'Confirmed',
  not_confirmed: 'Did not confirm',
};

export function statusText(s) {
  return STATUS_TEXT[s] ?? s;
}

export function VendorMeta({ vendor }) {
  return (
    <span className="meta">
      {vendor.rating ? `★ ${vendor.rating}` : 'No rating'}
      {vendor.distanceKm != null ? ` · ${vendor.distanceKm} km` : ''}
    </span>
  );
}

export function rupees(n) {
  return n == null ? '' : `₹${Number(n).toLocaleString('en-IN')}`;
}
