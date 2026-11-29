// The six screens. They only draw; all logic lives in App.jsx.
import React, { useEffect, useState } from 'react';
import { Banner, Chip, Icon, MicButton, VendorMeta, Waveform, initials, rupees, statusText } from './components.jsx';

const EXAMPLES = [
  'Try: “plumber tomorrow morning, kitchen tap leaking”',
  'Try: “Repu sayantram 50 mandiki catering kavali”',
  'Try: “tempo from Kukatpally to Gachibowli on Sunday”',
  'Try: “painter for a 2BHK next week, budget 15 thousand”',
];

export const TILES = [
  { label: 'Tent & catering', te: 'టెంట్ & క్యాటరింగ్', service: 'tent and catering', category: 'catering', icon: 'tent' },
  { label: 'Tempo / shifting', te: 'టెంపో / షిఫ్టింగ్', service: 'tempo for shifting', category: 'tempo', icon: 'truck' },
  { label: 'Plumber', te: 'ప్లంబర్', service: 'plumber', category: 'plumber', icon: 'wrench' },
  { label: 'Painter', te: 'పెయింటర్', service: 'painter', category: 'painter', icon: 'brush' },
];

function Heard({ heard, live }) {
  if (!heard && !live) return null;
  return <p className="heard">“{live || heard}”</p>;
}

export function Home({ area, micState, level, heard, live, onMic, onTile, activeRequest, onResume, showSample, onSample, beckon }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % EXAMPLES.length), 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className="screen home">
      <div className="area"><Icon name="pin" /> {area || 'Say your area, e.g. “in Kukatpally”'}</div>
      {activeRequest && (
        <button className="resume" onClick={onResume}>
          {activeRequest} · tap to open
        </button>
      )}
      <h1>What do you need?<span className="bi">మీకు ఏం కావాలి?</span></h1>
      <div className="mic-stage">
        {beckon && micState === 'idle' && (
          <span className="tap-bubble" aria-hidden="true">
            Tap and speak
            <small>నొక్కి మాట్లాడండి</small>
          </span>
        )}
        <MicButton state={micState} onClick={onMic} target="mic" beckon={beckon} />
      </div>
      {micState === 'listening' ? <Waveform level={level} /> : <p className="example">{EXAMPLES[i]}</p>}
      <Heard heard={heard} live={live} />
      <div className="tiles">
        {TILES.map((t) => (
          <button key={t.label} className="tile" onClick={() => onTile(t)}>
            <Icon name={t.icon} className="tile-icon" />
            {t.label}
            <span className="bi">{t.te}</span>
          </button>
        ))}
      </div>
      <ul className="trust" aria-label="Our promises">
        <li><Icon name="shield" /> Never books or pays anyone without your OK</li>
        <li><Icon name="lock" /> Your name and number are never shared with vendors</li>
        <li><Icon name="doc" /> Every call is saved, so you can read exactly what was said</li>
      </ul>
      {showSample && (
        <button className="link-button" onClick={onSample}>
          Watch a sample run (no keys needed)
        </button>
      )}
    </section>
  );
}

export function Readback({ slots, missing, say, micState, level, heard, live, onMic, onConfirm, budgetFlag, callMode, onCallMode }) {
  const show = (v) => (v == null ? null : String(v));
  const chips = [
    ['Service', show(slots.service), true],
    ['When', show(slots.when), true],
    ['Area', show(slots.area), true],
    ['People', show(slots.headcount), ['catering', 'tent'].includes(slots.category)],
    ['Food', slots.food ? (slots.food === 'veg' ? 'Veg' : 'Non-veg') : null, slots.category === 'catering'],
    ['To', show(slots.destination), slots.category === 'tempo'],
    ['Budget', slots.budget ? `Under ${rupees(slots.budget)}` : slots.noBudget ? 'No fixed budget' : null, true],
  ].filter(([, , relevant]) => relevant);

  return (
    <section className="screen">
      <h2>I heard<span className="bi">నేను విన్నది</span></h2>
      <div className="chips">
        {chips.map(([label, value]) => (
          <Chip key={label} label={label} value={value} flagged={label === 'Budget' && budgetFlag} onTap={onMic} />
        ))}
      </div>
      {budgetFlag && <Banner tone="warn">Please check the budget: I heard {rupees(slots.budget)}.</Banner>}
      {slots.later && <Banner tone="info">Next after this: {slots.later}</Banner>}
      {say && <p className="say">{say}</p>}
      <Heard heard={heard} live={live} />
      <div className="mode" role="radiogroup" aria-label="How to call">
        <span className="mode-label">How should I call?</span>
        <div className="seg">
          <button role="radio" aria-checked={callMode !== 'sequential'} onClick={() => onCallMode('parallel')}>
            <b>All at once</b>
            <small>Faster · one summary</small>
          </button>
          <button role="radio" aria-checked={callMode === 'sequential'} onClick={() => onCallMode('sequential')}>
            <b>One by one</b>
            <small>You decide after each call</small>
          </button>
        </div>
      </div>
      <div className="row">
        <MicButton state={micState} onClick={onMic} size="small" />
        {micState === 'listening' && <Waveform level={level} />}
        <button className="primary" disabled={missing.length > 0} onClick={onConfirm} data-target="start">
          {missing.length ? 'Answer the question first' : 'Yes, start calling'}
        </button>
      </div>
      <p className="hint">Say “yes” to start, or say what to change (“no, 60 people”). Tap a chip to correct it.</p>
    </section>
  );
}

const LIVE = ['ringing', 'talking', 'wrapping_up', 'reading'];
const STEPS = [
  ['queued', 'Waiting'],
  ['ringing', 'Ringing'],
  ['talking', 'Talking'],
  ['reading', 'Reading quote'],
  ['done', 'Done'],
];

function stepIndex(status) {
  if (status === 'queued' || status === 'retrying') return 0;
  if (status === 'ringing') return 1;
  if (status === 'talking') return 2;
  if (status === 'wrapping_up' || status === 'reading') return 3;
  return 4;
}

function maskPhone(phone) {
  return phone ? `…${String(phone).replace(/\D/g, '').slice(-4)}` : '';
}

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function clock(fromIso, now) {
  if (!fromIso) return '';
  const s = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Conversation({ lines, max }) {
  if (!lines?.length) return null;
  const shown = max ? lines.slice(-max) : lines;
  return (
    <div className="convo">
      {shown.map((l, i) => (
        <p key={i} className={`bubble bubble-${l.who}`}>
          <span className="bubble-who">{l.who === 'vendor' ? 'Vendor' : 'Lakshmi'}</span>
          {l.text}
        </p>
      ))}
    </div>
  );
}

/** A call that is ringing or in progress: calm, like the phone's own call screen. */
function LiveCallCard({ vendor, call, testMode, now }) {
  const talking = call.uiStatus === 'talking';
  return (
    <article className="live-call" aria-live="polite">
      <div className="live-head">
        <span className="avatar" aria-hidden="true">{initials(vendor.name)}</span>
        <span className="live-who">
          <strong className="live-name">{vendor.name}</strong>
          <span className="live-sub">
            {maskPhone(vendor.calledPhone)}{testMode ? ' · your test phone' : ''} · Lakshmi is asking the price
          </span>
        </span>
        <span className={`live-state ${talking ? 'on' : ''}`}>
          {talking ? <><span className="rec" title="Call is recorded" /> <span className="live-clock">{clock(call.connectedAt, now)}</span></> : call.uiStatus === 'ringing' ? 'Ringing…' : 'Finishing…'}
        </span>
      </div>
      {call.livePrice ? <span className="live-price">Price heard: {rupees(call.livePrice)}</span> : null}
      {call.lines?.length ? (
        <Conversation lines={call.lines} max={4} />
      ) : (
        talking && <p className="live-wait">The full conversation appears here as soon as the call ends.</p>
      )}
    </article>
  );
}

export function Calling({ vendors, calls, message, testMode, onStop, step, onBookStep, onNextStep, onFinishStep }) {
  const now = useNow();
  const callFor = (id) => calls.find((c) => c.vendorId === id && c.mode !== 'confirm') ?? { uiStatus: 'queued' };
  const done = vendors.filter((v) => callFor(v.id).done).length;
  const live = vendors.filter((v) => LIVE.includes(callFor(v.id).uiStatus));
  return (
    <section className="screen">
      <div className="row space">
        <h2>{vendors.length ? `Calling ${vendors.length} vendor${vendors.length > 1 ? 's' : ''}` : message || 'Finding vendors…'}<span className="bi">వెండర్లకు కాల్ చేస్తున్నాం</span></h2>
        <button className="stop" onClick={onStop}>■ Stop</button>
      </div>
      {testMode && <Banner tone="warn">Test mode: calls go to your test phones, not the shops.</Banner>}
      {vendors.length > 0 && <p className="hint">{done} of {vendors.length} finished</p>}

      {step && (
        <article className="checkin" aria-live="polite">
          <span className="checkin-k">Call {step.done} of {step.total} done</span>
          <strong>{step.last.vendor.name}</strong>
          <span className="checkin-price">{step.canBook ? step.last.priceText : 'No price given'}</span>
          {step.last.quote?.catch && <span className="catch">⚠ {step.last.quote.catch}</span>}
          <div className="checkin-btns">
            {step.canBook && <button className="primary" onClick={onBookStep} data-target="book-step">Book this</button>}
            <button className="secondary" onClick={onNextStep} data-target="call-next">Call next vendor</button>
            <button className="link-button" onClick={onFinishStep} data-target="show-all">Show all quotes</button>
          </div>
        </article>
      )}

      {live.map((v) => (
        <LiveCallCard key={v.id} vendor={v} call={callFor(v.id)} testMode={testMode} now={now} />
      ))}

      <div className="cards">
        {vendors.map((v) => {
          const c = callFor(v.id);
          const step = stepIndex(c.uiStatus);
          return (
            <article key={v.id} className={`card status-${c.uiStatus}`}>
              <div className="row space">
                <strong>{v.name}</strong>
                <VendorMeta vendor={v} />
              </div>
              <ol className="steps" aria-label="Call progress">
                {STEPS.map(([key, label], i) => (
                  <li key={key} className={i < step ? 'step-done' : i === step ? 'step-now' : ''}>{label}</li>
                ))}
              </ol>
              <div className="status">
                <span className="dot" /> {statusText(c.uiStatus)}
                {c.quote?.totalPrice ? ` · ${rupees(c.quote.totalPrice)}` : c.livePrice ? ` · heard ${rupees(c.livePrice)}` : ''}
              </div>
              {!LIVE.includes(c.uiStatus) && c.snippet && <p className="snippet">“{c.snippet}”</p>}
              {c.uiStatus === 'needs_you' && (
                <a className="secondary" href={`tel:${v.phone}`}><Icon name="phone" /> Call them yourself</a>
              )}
              {c.error && <p className="error-text">{c.error}</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function Results({ results, say, micState, level, heard, live, onMic, onChoose, onMore, onChange }) {
  return (
    <section className="screen">
      <h2>{results.ranked.length ? 'Quotes' : 'No clear prices yet'}<span className="bi">{results.ranked.length ? 'ధరలు' : 'ఇంకా ధరలు రాలేదు'}</span></h2>
      {say && <p className="say">{say}</p>}
      {!results.ranked.length && (
        <div className="row">
          <button className="primary" onClick={onMore}>Call 3 more</button>
          <button className="secondary" onClick={onChange}>Change request</button>
        </div>
      )}
      <ol className="results">
        {results.ranked.map((e, i) => (
          <li key={e.vendor.id} className="result">
            <div className="row space">
              <strong>{i + 1}. {e.vendor.name}</strong>
              <span className="price">{e.priceText}</span>
            </div>
            <VendorMeta vendor={e.vendor} address />
            {e.quote.includes?.length > 0 && <p>Includes {e.quote.includes.join(', ')}</p>}
            {e.quote.catch && <p className="catch">⚠ {e.quote.catch}</p>}
            {e.overBudget && <p className="catch">Over your budget</p>}
            {e.quote.unverifiedPrice && <p className="catch">Price not clearly heard, check with them</p>}
            {e.lines?.length > 0 && (
              <details className="convo-toggle">
                <summary>See the conversation{e.durationSec ? ` (${Math.round(e.durationSec)} s)` : ''}</summary>
                <Conversation lines={e.lines} />
              </details>
            )}
            <button className="secondary" onClick={() => onChoose(e.vendor.id)} data-target={i === 0 ? 'book-first' : undefined}>Book this</button>
          </li>
        ))}
      </ol>
      {results.alternatives.length > 0 && (
        <div className="others">
          {results.alternatives.map((e) => (
            <p key={e.vendor.id}>⚠ {e.vendor.name}: {e.quote.altOffer}{e.quote.totalPrice ? `, ${rupees(e.quote.totalPrice)}` : ''}</p>
          ))}
        </div>
      )}
      {results.others.length > 0 && (
        <div className="others muted">
          {results.others.map((e) => (
            <p key={e.vendor.id}>– {e.vendor.name}: {e.quote?.catch || statusText(e.uiStatus)}</p>
          ))}
        </div>
      )}
      <Heard heard={heard} live={live} />
      <div className="row">
        <MicButton state={micState} onClick={onMic} size="small" />
        {micState === 'listening' && <Waveform level={level} />}
        <span className="hint">{results.ranked.length ? 'Say “book the first one” or “call more”' : 'Say “yes, call more” or “no”'}</span>
      </div>
    </section>
  );
}

export function Confirm({ entry, say, micState, level, onMic, onYes, onNo, booking }) {
  const calling = booking?.status === 'calling';
  return (
    <section className="screen">
      <h2>{calling ? 'Confirming with the vendor…' : 'Book this?'}</h2>
      <article className="card">
        <strong>{entry.vendor.name}</strong>
        <p className="price">{entry.priceText}</p>
        <VendorMeta vendor={entry.vendor} />
      </article>
      {say && <p className="say">{say}</p>}
      {!calling && (
        <div className="row">
          <MicButton state={micState} onClick={onMic} size="small" />
          {micState === 'listening' && <Waveform level={level} />}
          <button className="primary" onClick={onYes} data-target="yes-book">Yes, book</button>
          <button className="secondary" onClick={onNo}>No</button>
        </div>
      )}
      {calling && <p className="hint">The assistant is calling {entry.vendor.name} to confirm the price and time.</p>}
    </section>
  );
}

export function Summary({ booking, slots, onNew, onLater }) {
  const ok = booking.status === 'confirmed';
  const text = `Booked via Call Chey: ${booking.vendor.name}, ${rupees(booking.price)}. ${slots.service ?? ''}, ${slots.when ?? ''}, ${slots.area ?? ''}. Vendor phone: ${booking.vendor.phone}`;
  return (
    <section className="screen">
      <h2 className={ok ? 'done-banner' : ''}>{ok && <Icon name="check" />}{ok ? 'Booked' : 'Not confirmed'}</h2>
      <article className="card">
        <strong>{booking.vendor.name}</strong>
        <p className="price">{rupees(booking.price)}</p>
        <p>{slots.service}, {slots.when}, {slots.area}</p>
        <a className="secondary" href={`tel:${booking.vendor.phone}`}><Icon name="phone" /> {booking.vendor.phone}</a>
      </article>
      {booking.say && <p className="say">{booking.say}</p>}
      {ok && (
        <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" data-target="whatsapp">
          Share on WhatsApp
        </a>
      )}
      {slots.later && (
        <button className="primary" onClick={onLater}>Next: find a {slots.later} →</button>
      )}
      <button className="link-button" onClick={onNew}>Start a new request</button>
    </section>
  );
}
