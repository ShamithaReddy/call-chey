// Small shared UI pieces.
import React, { useState } from 'react';

export function MicButton({ state, onClick, disabled, size = 'big', target, beckon = false }) {
  const label = { idle: 'Tap to talk', listening: 'Listening… tap when done', thinking: 'Thinking…', speaking: 'Speaking… tap to quiet' }[state];
  return (
    <button
      className={`mic mic-${size} mic-${state} ${beckon && state === 'idle' ? 'beckon' : ''}`}
      data-target={target}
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
  skipped: 'Not called',
  bad_line: 'Echo on the line',
  not_confirmed: 'Did not confirm',
};

export function statusText(s) {
  return STATUS_TEXT[s] ?? s;
}

export function VendorMeta({ vendor, address = false }) {
  return (
    <span className="vmeta">
      <span>
        {vendor.rating ? `Google ★ ${vendor.rating}${vendor.ratingCount ? ` (${vendor.ratingCount} reviews)` : ''}` : 'No Google rating yet'}
        {vendor.distanceKm != null ? ` · ${vendor.distanceKm} km` : ''}
      </span>
      {address && vendor.address && <span className="addr">{vendor.address}</span>}
    </span>
  );
}

export function rupees(n) {
  return n == null ? '' : `₹${Number(n).toLocaleString('en-IN')}`;
}

/** Three toggles at the top of every screen. */
export function Controls({ settings, onToggle }) {
  const items = [
    { key: 'voice', on: ['speaker', 'Voice on'], off: ['mute', 'Voice off'], hint: 'The app speaks its replies' },
    { key: 'handsFree', on: ['mic', 'Hands-free'], off: ['hand', 'Tap to talk'], hint: 'Mic opens by itself after a question' },
    { key: 'typing', on: ['keyboard', 'Typing'], off: ['keyboard', 'Type'], hint: 'Type instead of speaking' },
  ];
  return (
    <div className="controls" role="group" aria-label="Voice settings">
      {items.map((it) => (
        <button
          key={it.key}
          className={`toggle ${settings[it.key] ? 'toggle-on' : ''}`}
          aria-pressed={Boolean(settings[it.key])}
          title={it.hint}
          onClick={() => onToggle(it.key)}
        >
          <Icon name={(settings[it.key] ? it.on : it.off)[0]} /> {(settings[it.key] ? it.on : it.off)[1]}
        </button>
      ))}
    </div>
  );
}

/** Text box for when speaking isn't possible. Same flow, same server, just typed. */
export function TypeBox({ onSend, busy }) {
  const [text, setText] = useState('');
  return (
    <form
      className="typebox"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(text);
        setText('');
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type here, e.g. catering for 50 tomorrow in Kukatpally"
        aria-label="Type your message"
        disabled={busy}
      />
      <button className="primary" type="submit" disabled={busy || !text.trim()}>Send</button>
    </form>
  );
}

/** Simple line icons (no emoji): look like a utility, render the same on every phone. */
const PATHS = {
  tent: 'M3 20h18M12 4 3 20M12 4l9 16M12 4v16M9 20l3-5 3 5',
  truck: 'M2 7h11v9H2zM13 10h4l3 3v3h-7M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.4-.6-.6-2.4z',
  brush: 'M18 3l3 3-9 9-3-3zM9 12l-4 4c-1 1-1 3-3 4 3 0 5-1 6-2l3-3',
  pin: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  check: 'M4 12l5 5L20 6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M9.5 12h6M9.5 16h6',
  speaker: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6',
  hand: 'M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7 6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.6-1.5L8 15',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  stop: 'M7 7h10v10H7z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.9z',
};

export function Icon({ name, className = 'icon', title }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" role={title ? 'img' : 'presentation'} aria-label={title}>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function initials(name = '') {
  return name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '•';
}
