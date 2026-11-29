// Small shared UI pieces.
import React, { useState } from 'react';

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
  skipped: 'Not called',
  bad_line: 'Echo on the line',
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

/** Three toggles at the top of every screen. */
export function Controls({ settings, onToggle }) {
  const items = [
    { key: 'voice', on: '🔊 Voice on', off: '🔇 Voice off', hint: 'The app speaks its replies' },
    { key: 'handsFree', on: '🎙 Hands-free', off: '✋ Tap to talk', hint: 'Mic opens by itself after a question' },
    { key: 'typing', on: '⌨️ Typing', off: '⌨️ Type', hint: 'Type instead of speaking' },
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
          {settings[it.key] ? it.on : it.off}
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
