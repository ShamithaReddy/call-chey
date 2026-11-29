// The panel beside the phone: everything a judge needs to follow the demo at a glance.
import React from 'react';
import { rupees, statusText } from './components.jsx';

const STAGES = {
  home: ['Ask', 'The user says what they need, in Telugu, Hindi, English or a mix.'],
  readback: ['Confirm', 'The app reads back what it understood and asks only what is missing.'],
  calling: ['Calling', 'Lakshmi, the calling assistant, phones nearby vendors and asks for the total price.'],
  results: ['Quotes', 'Quotes side by side. The user picks one by voice.'],
  confirm: ['Book', 'Read back the choice, then a confirmation call to the vendor.'],
  summary: ['Booked', 'Vendor confirmed. Details ready to share on WhatsApp.'],
};
const ORDER = ['home', 'readback', 'calling', 'results', 'confirm', 'summary'];

const FIELDS = [
  ['service', 'Service'],
  ['when', 'When'],
  ['area', 'Area'],
  ['headcount', 'People'],
  ['food', 'Food'],
  ['budget', 'Budget'],
];
const FOOD = { veg: 'Veg', nonveg: 'Non-veg', both: 'Veg + non-veg' };

function fieldValue(slots, key) {
  if (key === 'budget') return slots.budget ? rupees(slots.budget) : slots.noBudget ? 'No budget' : null;
  if (key === 'food') return slots.food ? FOOD[slots.food] : null;
  return slots[key] ?? null;
}

function Card({ title, children, className = '' }) {
  return (
    <section className={`pcard ${className}`}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

export function Panel({ stage, status, sample, testMode, slots, missing, turns, vendors, calls, results, step, callMode, onSample, onReset, demo, onExitDemo, onDemoNext, onDemoBack, onDemoJump, onDemoMode, pausedDemo, onResumeDemo }) {
  const [label, note] = STAGES[stage] ?? STAGES.home;
  const quoteCalls = (calls ?? []).filter((c) => c.mode !== 'confirm');
  return (
    <>
      <Card className="hero">
        <p className="p-kicker">India Runs on Voice · Everyday access</p>
        <h1 className="p-title">Call Chey</h1>
        <p className="p-meta">Say what you need, in your language. Our calling assistant phones nearby vendors, gets real quotes, and books only the one you choose.</p>
        <div className="tags">
          <span>Voice-first</span>
          <span>Telugu · Hindi · English</span>
          <span>Real phone calls</span>
        </div>
      </Card>

      {demo ? (
        <DemoCards demo={demo} onNext={onDemoNext} onBack={onDemoBack} onJump={onDemoJump} onMode={onDemoMode} onReset={onReset} onExit={onExitDemo} liveReady={Boolean(status?.voiceReady)} />
      ) : (
        <Card title="On screen now">
          <ol className="flow">
            {ORDER.map((k) => (
              <li key={k} className={k === stage ? 'on' : ORDER.indexOf(k) < ORDER.indexOf(stage) ? 'done' : ''}>
                {STAGES[k][0]}
              </li>
            ))}
          </ol>
          <p className="now-name">{label}</p>
          <p className="now-note">{note}</p>
          <p className="now-note muted">Calling mode: <b>{callMode === 'sequential' ? 'One by one' : 'All at once'}</b></p>
          <div className="prow-btns">
            {pausedDemo ? (
              <button className="pbtn dark" onClick={onResumeDemo}>
                ← Back to the sample run (step {pausedDemo.idx + 1} of {pausedDemo.total})
              </button>
            ) : (
              <button className="pbtn dark" onClick={onSample}>Try the sample run</button>
            )}
            <button className="pbtn" onClick={onReset}>Start over</button>
          </div>
          {pausedDemo && <p className="p-step">You're live now. The sample run is paused where you left it.</p>}
        </Card>
      )}

      <Card title="What the app understood">
        <div className="pfields">
          {FIELDS.map(([key, name]) => {
            const value = fieldValue(slots ?? {}, key);
            const needed = (missing ?? []).includes(key);
            return (
              <div key={key} className={`pf ${value ? 'ok' : needed ? 'need' : ''}`}>
                <span>{name}</span>
                <b>{value ?? (needed ? 'asking…' : '—')}</b>
              </div>
            );
          })}
        </div>
        {slots?.later && <p className="now-note">Next after this: <b>{slots.later}</b></p>}
        {turns?.length > 0 && (
          <ul className="turns">
            {turns.slice(-4).reverse().map((t, i) => (
              <li key={i}>
                <q>{t.heard || '…'}</q>
                <span className="turn-meta">{t.language} · {t.intent.replace(/_/g, ' ')}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Calls">
        {!quoteCalls.length && <p className="p-empty">Calls and what each vendor said show up here.</p>}
        <ul className="pcalls">
          {(vendors ?? []).map((v) => {
            const c = quoteCalls.find((x) => x.vendorId === v.id);
            if (!c) return null;
            return (
              <li key={v.id} className={`pc st-${c.uiStatus}`}>
                <div className="pc-top">
                  <b>{v.name}</b>
                  <span className="pc-st">
                    <i />
                    {statusText(c.uiStatus)}
                    {c.quote?.totalPrice ? ` · ${rupees(c.quote.totalPrice)}` : c.livePrice ? ` · heard ${rupees(c.livePrice)}` : ''}
                  </span>
                </div>
                {c.lines?.length > 0 && (
                  <div className="caps">
                    {c.lines.map((l, i) => (
                      <p key={i} className={`cap ${l.who}`}>
                        <b>{l.who === 'vendor' ? 'Vendor' : 'Lakshmi'}</b>
                        {l.text}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {step && <p className="now-note">Waiting for the user: book <b>{step.last.vendor.name}</b>, call the next vendor, or show all.</p>}
        {results && <p className="now-note"><b>{results.ranked.length}</b> quote{results.ranked.length === 1 ? '' : 's'} ready.</p>}
      </Card>

      <Card title="Setup">
        <div className="keys">
          <span className={status?.keys?.sarvam ? 'on' : ''}>Voice (Sarvam)</span>
          <span className={status?.keys?.google ? 'on' : ''}>Vendor search (Google)</span>
          <span className={status?.keys?.bolna ? 'on' : ''}>Calls (Bolna)</span>
          {testMode && <span className="warn">Test mode: calls go to test phones</span>}
        </div>
        <ul className="notes">
          <li>Calling rules live in code: 9 am to 8 pm, at most 4 vendors, never the same number twice a day.</li>
          <li>Lakshmi tells every vendor she is an assistant, never agrees to a payment, and bargains once at most.</li>
          <li>On a real phone the app opens full screen; this frame is only for the demo.</li>
        </ul>
      </Card>
    </>
  );
}

/** Sample run controls, in the same spirit as a design review panel: what's on screen, what to try, jump anywhere. */
function DemoCards({ demo, onNext, onBack, onJump, onMode, onReset, onExit, liveReady }) {
  const frame = demo.frames[demo.idx];
  const last = demo.idx === demo.frames.length - 1;
  return (
    <>
      <Card title="On screen now" className="now">
        <p className="now-name">{frame.name}</p>
        <span className="tag">Sample run · example data, not live</span>
        <p className="now-note">{frame.note}</p>
        <p className="x-try"><b>{last ? 'Next:' : 'Try:'}</b> {last ? 'Start the sample again, or try it live with your own voice.' : frame.tip}</p>
        <div className="prow-btns">
          <button className="pbtn" onClick={onBack} disabled={demo.idx === 0}>← Back</button>
          {last ? (
            <>
              <button className="pbtn" onClick={onReset}>↺ Start again</button>
              <button className="pbtn dark coach" onClick={onExit}>Try it live →</button>
            </>
          ) : (
            <>
              <button className={`pbtn dark ${frame.focus === 'next' ? 'coach' : ''}`} onClick={onNext}>Next step →</button>
              <button className="pbtn live" onClick={onExit} title="Leave the sample here and use the real app. You can come back to this step.">
                Try it live
              </button>
            </>
          )}
        </div>
        {last && !liveReady && <p className="p-step">Live mode needs the API keys in .env (see README). Without them you can replay the sample.</p>}
        <p className="p-step">Step {demo.idx + 1} of {demo.frames.length}</p>
      </Card>

      <Card title="Jump to a state">
        <div className="jumps">
          {demo.frames.map((f, i) => (
            <button key={f.id} aria-current={i === demo.idx} onClick={() => onJump(f.id)}>
              <span className="jdot" />
              {f.label}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Try a scenario">
        <span className="ctrl-label">Calling mode</span>
        <div className="pseg">
          <button aria-pressed={demo.mode !== 'sequential'} onClick={() => onMode('parallel')}>All at once</button>
          <button aria-pressed={demo.mode === 'sequential'} onClick={() => onMode('sequential')}>One by one</button>
        </div>
        <div className="prow-btns">
          <button className="pbtn" onClick={onReset}>Start over</button>
          <button className="pbtn" onClick={onExit}>Try it live (pause sample)</button>
        </div>
      </Card>
    </>
  );
}
