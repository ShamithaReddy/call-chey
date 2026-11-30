// The conversation engine: listen → understand → speak → listen, plus calling and booking.
// Screens are in screens.jsx; this file holds the state machine:
//   home → readback → calling → results → confirm → summary
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { Mic, watchForBargeIn } from './voice/recorder.js';
import { Player } from './voice/player.js';
import { startCaptions } from './voice/captions.js';
import { Banner, Controls, TypeBox } from './components.jsx';
import { Shell, useFramed } from './Shell.jsx';
import { Panel } from './Panel.jsx';
import { buildFrames, chosenEntry } from './sampleScript.js';
import { Home, Readback, Calling, Results, Confirm, Summary } from './screens.jsx';

// First visit: who we are and the promise. Every later conversation: a short greeting.
const INTRO_TE = 'నమస్కారం, నేను Call Chey. మీ కోసం దగ్గరలోని వెండర్లకు కాల్ చేసి ధరలు అడుగుతాను. మీరు ఒప్పుకోకుండా ఏదీ బుక్ చేయను. మీకు ఏం కావాలో చెప్పండి.';
const GREET_TE = 'నమస్కారం! మీకు ఏ సర్వీస్ కావాలో చెప్పండి.';
const TILE_TE = 'సరే. ఎప్పుడు, ఏ ఏరియాలో కావాలో చెప్పండి.';
const SETTINGS_KEY = 'cc_settings';
const DEFAULT_SETTINGS = { voice: true, handsFree: true, typing: false, callMode: 'parallel' };
function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
// Browser live captions fight MediaRecorder for the mic on Android, so they're desktop-only.
const CAPTIONS_OK = !/Android/i.test(navigator.userAgent);

function useStateRef(initial) {
  const [value, setValue] = useState(initial);
  const ref = useRef(initial);
  const set = useCallback((v) => {
    ref.current = typeof v === 'function' ? v(ref.current) : v;
    setValue(ref.current);
  }, []);
  return [value, set, ref];
}

export default function App() {
  const mic = useRef(new Mic());
  const player = useRef(new Player());
  const closeEvents = useRef(null);
  const lastQuestion = useRef(null);
  const repeats = useRef(0);
  const unclear = useRef(0);
  const location = useRef(null);
  const requestId = useRef(null);
  const chosen = useRef(null);
  // Bumped whenever the user stops the conversation, so any listen/speak already in flight
  // is ignored instead of carrying on by itself.
  const session = useRef(0);
  const greeted = useRef(false); // a conversation opens with a spoken greeting, once
  const greetAudio = useRef({}); // preloaded so the greeting plays the moment the mic is tapped

  const [status, setStatus] = useState(null);
  const [stage, setStage, stageRef] = useStateRef('home');
  const [slots, setSlots, slotsRef] = useStateRef({});
  const [missing, setMissing] = useState([]);
  const [, setLanguage, languageRef] = useStateRef('en-IN');
  const [micState, setMicState] = useState('idle');
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState('');
  const [live, setLive] = useState('');
  const [say, setSay] = useState('');
  const [area, setArea] = useState('');
  const [error, setError] = useState('');
  const [budgetFlag, setBudgetFlag] = useState(false);
  const [vendors, setVendors, vendorsRef] = useStateRef([]);
  const [calls, setCalls] = useState([]);
  const [callMessage, setCallMessage] = useState('');
  const [testMode, setTestMode] = useState(false);
  const [results, setResults, resultsRef] = useStateRef(null);
  const [booking, setBooking] = useState(null);
  const [step, setStep, stepRef] = useStateRef(null); // one-by-one mode: the check-in after a call
  const [sample, setSample, sampleRef] = useStateRef(false);
  const [settings, setSettings, settingsRef] = useStateRef(loadSettings());
  // Clickable sample run: { mode, idx, chosenId }. Nothing advances on its own.
  const [demo, setDemo, demoRef] = useStateRef(null);
  const [pausedDemo, setPausedDemo] = useState(null); // where the sample run was when the user went live
  const [toast, setToast] = useState(null);
  const [turns, setTurns] = useState([]); // what the user said and how it was understood (demo panel)
  const framed = useFramed();
  const notified = useRef(new Set());

  // Green banner in the app + vibration + a phone notification if the app is in the background.
  function notify(key, title, body) {
    if (notified.current.has(key)) return; // the event stream replays history on reconnect
    notified.current.add(key);
    setToast({ title, body });
    setTimeout(() => setToast((t) => (t?.title === title ? null : t)), 5000);
    navigator.vibrate?.(150);
    try {
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/icon.svg', tag: key });
      }
    } catch {
      /* some browsers only allow notifications from a service worker */
    }
  }

  function askNotificationPermission() {
    try {
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    } catch {
      /* not supported */
    }
  }
  const statusRef = useRef(null);

  // Voice on/off (the app speaking), hands-free on/off (mic opens by itself after a question),
  // and type instead (for a noisy place, a meeting, or anyone who can't speak right now).
  function setSetting(key, value) {
    const next = { ...settingsRef.current, [key]: value };
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
    api.log('setting', { [key]: value });
  }

  function toggleSetting(key) {
    const next = { ...settingsRef.current, [key]: !settingsRef.current[key] };
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      /* private mode: setting lasts for this visit only */
    }
    if (key === 'voice' && !next.voice) player.current.stop();
    if ((key === 'handsFree' && !next.handsFree) || (key === 'typing' && next.typing)) mic.current.stop();
    api.log('setting', { [key]: next[key] });
  }

  useEffect(() => {
    api.status().then((s) => {
      statusRef.current = s;
      setStatus(s);
      if (s.voiceReady) {
        for (const text of [INTRO_TE, GREET_TE, TILE_TE]) {
          api.speak(text, 'te-IN').then((b) => { greetAudio.current[text] = b; }).catch(() => {});
        }
      }
      // /?sample opens the sample run straight away (handy for judges without keys).
      if (new URLSearchParams(window.location.search).has('sample')) startDemo();
    }).catch(() => {
      // No server (static hosting, e.g. the public demo link): run the clickable sample only.
      const s = { voiceReady: false, callsReady: false, keys: {}, demoOnly: true };
      statusRef.current = s;
      setStatus(s);
      startDemo();
    });
    return () => closeEvents.current?.();
  }, []);

  useEffect(() => {
    api.log('stage', { stage });
  }, [stage]);

  // Sample run: bring the button to tap into view inside the phone.
  useEffect(() => {
    if (!demo) return;
    const focus = buildFrames(demo.mode)[demo.idx]?.focus;
    if (!focus || focus === 'next') {
      // A new step with nothing to tap in the phone: show it from the top.
      document.querySelector('.screen-scroll')?.scrollTo({ top: 0 });
      return;
    }
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-target="${focus}"]`);
      if (!el) return;
      const box = el.closest('.screen-scroll');
      if (!box) return el.scrollIntoView({ block: 'center', behavior: 'smooth' }); // real phone: scroll the page
      // Inside the phone frame: scroll only the phone's screen, never the whole page.
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      box.scrollBy({ top: r.top - b.top - b.height / 2 + r.height / 2, behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(t);
  }, [demo]);

  const voiceReady = () => Boolean(statusRef.current?.voiceReady) && !sampleRef.current;

  // ---------- microphone ----------

  async function ensureMic() {
    if (mic.current.ready) return true;
    try {
      await mic.current.init();
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? 'Please allow the microphone to talk to Call Chey, or turn on Type.' : e.message);
      api.log('mic_error', { name: e.name, message: e.message });
      return false;
    }
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        location.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        api.area(location.current.lat, location.current.lng).then((d) => d.area && setArea(d.area)).catch(() => {});
      },
      () => {},
      { timeout: 8000, maximumAge: 600000 },
    );
    return true;
  }

  async function listen() {
    setMicState('listening');
    setLive('');
    const stopCaptions = CAPTIONS_OK ? startCaptions(languageRef.current, setLive) : () => {};
    let last = 0;
    const result = await mic.current.record({
      onLevel: (l) => {
        const now = performance.now();
        if (now - last > 80) {
          last = now;
          setLevel(l);
        }
      },
    });
    stopCaptions();
    setLevel(0);
    return result;
  }

  // ---------- speaking (with barge-in) ----------

  async function speak(text, { pace = 1, listenAfter = false, language, preloaded } = {}) {
    if (!text) return;
    const my = session.current;
    setSay(text);
    if (!voiceReady()) {
      setMicState('idle');
      return;
    }
    if (listenAfter) lastQuestion.current = text;
    const autoListen = listenAfter && settingsRef.current.handsFree && !settingsRef.current.typing;
    if (!settingsRef.current.voice) {
      // App voice is off: the reply is shown on screen only.
      if (autoListen) return turn();
      setMicState('idle');
      return;
    }
    setMicState('speaking');
    let blob;
    try {
      blob = preloaded ?? (await api.speak(text, language ?? languageRef.current, pace));
      if (my !== session.current) return;
    } catch (e) {
      setError(e.key ? `Voice is off: ${e.key} is not set.` : `Could not speak: ${e.message}`);
      setMicState('idle');
      return;
    }

    let interrupted = false;
    let stopWatch = () => {};
    const arm = () => {
      stopWatch = watchForBargeIn(mic.current, async () => {
        interrupted = true;
        api.log('barge_in', { stage: stageRef.current });
        player.current.pause();
        const handled = await onBargeIn();
        if (handled === 'resume') {
          interrupted = false;
          setMicState('speaking');
          player.current.resume();
          arm();
        }
      });
    };
    if (mic.current.ready) arm();
    const how = await player.current.play(blob);
    stopWatch();
    if (interrupted || how === 'stopped' || my !== session.current) return;
    if (autoListen) await turn();
    else setMicState('idle');
  }

  /** The user talked over the app. Returns "resume" if it was just "hmm / ok / avunu". */
  async function onBargeIn() {
    const my = session.current;
    const { blob, reason } = await listen();
    if (my !== session.current) return 'handled';
    if (reason === 'cancelled') {
      player.current.stop();
      setMicState('idle');
      return 'handled';
    }
    if (!blob) return 'resume';
    setMicState('thinking');
    try {
      const r = await api.understand(blob, conversationState(true));
      if (my !== session.current) return 'handled';
      if (r.intent === 'backchannel') return 'resume';
      player.current.stop();
      await handleResult(r);
      return 'handled';
    } catch (e) {
      showError(e);
      return 'resume';
    }
  }

  // ---------- one conversational turn ----------

  function conversationState(duringPlayback = false) {
    const s = stepRef.current;
    if (s && stageRef.current === 'calling') {
      return {
        stage: 'step',
        slots: slotsRef.current,
        language: languageRef.current,
        duringPlayback,
        options: [{ name: s.last.vendor.name, priceText: s.last.priceText, canBook: s.canBook }],
      };
    }
    return {
      stage: stageRef.current,
      slots: slotsRef.current,
      language: languageRef.current,
      duringPlayback,
      options: (resultsRef.current?.ranked ?? []).map((e) => ({ name: e.vendor.name, priceText: e.priceText })),
    };
  }

  async function turn() {
    const my = session.current;
    const { blob, reason } = await listen();
    if (my !== session.current) return; // stopped while listening: drop what was recorded
    if (reason === 'cancelled') {
      // The user tapped the mic again before speaking: stop quietly, no "it's noisy", no repeat.
      repeats.current = 0;
      setMicState('idle');
      return;
    }
    if (!blob) {
      api.log('no_speech', { stage: stageRef.current, repeated: repeats.current });
      // 8 s of silence: repeat the question once, slower; then wait for a tap.
      if (lastQuestion.current && repeats.current < 1) {
        repeats.current += 1;
        return speak(lastQuestion.current, { pace: 0.85, listenAfter: true });
      }
      repeats.current = 0;
      setMicState('idle');
      return;
    }
    repeats.current = 0;
    setMicState('thinking');
    try {
      const r = await api.understand(blob, conversationState());
      if (my !== session.current) return;
      await handleResult(r);
    } catch (e) {
      showError(e);
      setMicState('idle');
    }
  }

  /** The Stop button: ends listening and speaking right now. Calls already placed keep going. */
  function stopTalking() {
    session.current += 1;
    player.current.stop();
    mic.current.stop();
    setMicState('idle');
    setLive('');
    setLevel(0);
    api.log('stop_talking', { stage: stageRef.current });
  }

  async function handleResult(r) {
    setTurns((t) => [...t.slice(-11), { heard: r.transcript, intent: r.intent, language: r.language }]);
    setHeard(r.transcript ?? '');
    setLive('');
    if (r.language) setLanguage(r.language);
    setError('');

    if (r.intent === 'stop') return stopEverything(r.say);
    if (r.intent === 'wait') {
      // Pause: say "sure" and stop listening; the user taps the mic to carry on. Nothing is lost.
      api.log('wait', { stage: stageRef.current });
      return speak(r.say);
    }
    if (r.intent === 'unclear') {
      api.log('unclear', { stage: stageRef.current });
      unclear.current += 1;
      if (unclear.current <= 2) return speak(r.say, { listenAfter: true });
      unclear.current = 0;
      setSay('Still hard to hear. Tap a chip or the mic and try again.');
      return setMicState('idle');
    }
    unclear.current = 0;

    const current = stageRef.current;
    if (stepRef.current && current === 'calling') {
      if (r.intent === 'book_current') return bookFromStep(r.say);
      if (r.intent === 'next_vendor') return nextFromStep(r.say);
      if (r.intent === 'show_results') return finishFromStep(r.say);
      return speak(r.say, { listenAfter: true });
    }
    if (current === 'home' || current === 'readback') {
      setSlots(r.slots);
      setMissing(r.missing ?? []);
      setBudgetFlag(Boolean(r.budgetFlag));
      if (current === 'home') setStage('readback');
      if (r.intent === 'confirm' && current === 'readback' && !(r.missing ?? []).length) {
        speak(r.say);
        return startCalling();
      }
      return speak(r.say, { listenAfter: true });
    }

    if (current === 'results') {
      if (r.intent === 'more_vendors') {
        speak(r.say);
        return callMore();
      }
      if (r.intent === 'change_request') {
        setStage('readback');
        return speak(r.say, { listenAfter: true });
      }
      if (r.intent === 'choose_vendor' && r.choiceIndex) {
        chosen.current = resultsRef.current.ranked[r.choiceIndex - 1];
        setStage('confirm');
      }
      return speak(r.say, { listenAfter: true });
    }

    if (current === 'confirm') {
      if (r.intent === 'confirm') {
        speak(r.say);
        return book();
      }
      if (r.intent === 'deny') setStage('results');
      return speak(r.say, { listenAfter: true });
    }
  }

  function showError(e) {
    setError(e.key ? `${e.key} is not set on the server.` : e.message);
  }

  // ---------- calls ----------

  function openEvents(id) {
    closeEvents.current?.();
    closeEvents.current = api.events(id, {
      status: (d) => {
        setCallMessage(d.message);
        if (d.status === 'calling') setStep(null);
      },
      step: (st) => {
        setStep(st);
        notify(`${id}:step:${st.last.vendor.id}`, st.canBook ? `${st.last.vendor.name}: ${st.last.priceText}` : `${st.last.vendor.name}: no price`, `Call ${st.done} of ${st.total} done`);
        speak(st.say, { listenAfter: true });
      },
      vendors: (d) => {
        setVendors(d.vendors);
        setTestMode(Boolean(d.testMode));
      },
      call: (c) => {
        const name = vendorsRef.current.find((v) => v.id === c.vendorId)?.name ?? 'Vendor';
        const k = `${id}:${c.vendorId}:${c.mode}`;
        if (c.uiStatus === 'talking') notify(`${k}:talking`, `${name} picked up`, 'Lakshmi is asking for the price.');
        if (c.uiStatus === 'quoted' && c.quote?.totalPrice) {
          notify(`${k}:quoted`, `Quote from ${name}`, `₹${c.quote.totalPrice.toLocaleString('en-IN')}${c.quote.catch ? ` · ${c.quote.catch}` : ''}`);
        }
        if (c.uiStatus === 'needs_you') notify(`${k}:needs`, `${name} wants to talk to you`, 'Tap the card to call them.');
        if (c.uiStatus === 'confirmed') notify(`${k}:confirmed`, `${name} confirmed`, 'Your booking is confirmed.');
        setCalls((prev) => {
          const i = prev.findIndex((p) => p.vendorId === c.vendorId && p.mode === c.mode);
          if (i === -1) return [...prev, c];
          const next = [...prev];
          next[i] = c;
          return next;
        });
      },
      results: (res) => {
        setStep(null);
        notify(`${id}:results`, 'All calls done', res.ranked.length ? `${res.ranked.length} quotes ready to compare` : 'No clear prices this time');
        setResults(res);
        setStage('results');
        speak(res.say, { listenAfter: true });
      },
      booking: (b) => {
        setBooking(b);
        if (b.status === 'calling') return;
        setStage(b.status === 'confirmed' ? 'summary' : 'results');
        speak(b.say);
      },
      failed: (d) => {
        setError(d.key ? `${d.key} is not set on the server.` : d.message);
        setStage('readback');
      },
      stopped: (d) => setCallMessage(d.message),
    });
  }

  async function startCalling() {
    if (demoRef.current) return demoAction('start');
    setError('');
    askNotificationPermission();
    setStage('calling');
    setVendors([]);
    setCalls([]);
    setResults(null);
    setCallMessage('Finding vendors near you…');
    try {
      const { id } = await api.createRequest({
        slots: slotsRef.current,
        location: location.current,
        language: languageRef.current,
        callMode: settingsRef.current.callMode,
      });
      requestId.current = id;
      openEvents(id);
      await api.start(id);
    } catch (e) {
      showError(e);
      setStage('readback');
    }
  }

  // ---------- one-by-one mode ----------

  async function bookFromStep(text) {
    if (demoRef.current) return demoAction('stepBook');
    const s = stepRef.current;
    if (!s?.canBook) return;
    chosen.current = s.last;
    setStep(null);
    setStage('confirm');
    if (text) speak(text, { listenAfter: true });
    else setSay('');
  }

  async function nextFromStep(text) {
    if (demoRef.current) return demoAction('stepNext');
    if (text) speak(text);
    setStep(null);
    try {
      await api.next(requestId.current);
    } catch (e) {
      showError(e);
    }
  }

  async function finishFromStep(text) {
    if (demoRef.current) return demoAction('stepAll');
    if (text) speak(text);
    setStep(null);
    try {
      await api.finish(requestId.current);
    } catch (e) {
      showError(e);
    }
  }

  async function callMore() {
    if (demoRef.current) return;
    setError('');
    try {
      setStage('calling');
      setCallMessage('Calling more vendors…');
      await api.more(requestId.current);
    } catch (e) {
      showError(e);
      setStage('results');
    }
  }

  function changeRequest() {
    setStage('readback');
    setSay('Tell me what to change, like the area, the time or the budget.');
  }

  async function book() {
    if (demoRef.current) return demoAction('book');
    if (!chosen.current) return;
    setStage('confirm');
    try {
      await api.book(requestId.current, chosen.current.vendor.id);
    } catch (e) {
      showError(e);
    }
  }

  function stopEverything(text) {
    if (demoRef.current) return demoJump('ask');
    api.log('stop', { stage: stageRef.current, by: text ? 'voice' : 'button' });
    session.current += 1;
    player.current.stop();
    mic.current.stop();
    if (stageRef.current === 'calling' && requestId.current) {
      api
        .stop(requestId.current)
        .then((r) => r?.message && setToast({ title: 'Stopped', body: r.message }))
        .catch(() => {});
      setStage('readback');
    }
    setMicState('idle');
    if (text) setSay(text);
  }

  // ---------- typing instead of talking ----------

  async function onType(text) {
    const clean = text.trim();
    if (!clean) return;
    setError('');
    if (!statusRef.current?.voiceReady) {
      setError('SARVAM_API_KEY is not set on the server. You can watch the sample run instead.');
      return;
    }
    player.current.stop();
    setMicState('thinking');
    try {
      const r = await api.understand(null, conversationState(), clean);
      await handleResult(r);
    } catch (e) {
      showError(e);
      setMicState('idle');
    }
  }

  // ---------- buttons ----------

  async function onMic() {
    if (demoRef.current) return demoAction('mic');
    setError('');
    if (micState === 'listening') return mic.current.stop();
    if (micState === 'speaking') return stopTalking();
    if (!statusRef.current?.voiceReady) {
      setError('Voice is off: SARVAM_API_KEY is not set on the server. You can watch the sample run instead.');
      return;
    }
    if (!(await ensureMic())) return;
    if (stageRef.current === 'home' && !greeted.current) {
      greeted.current = true;
      let firstVisit = false;
      try {
        firstVisit = !localStorage.getItem('cc_intro');
        localStorage.setItem('cc_intro', '1');
      } catch {
        /* private mode */
      }
      const text = firstVisit ? INTRO_TE : GREET_TE;
      setLanguage('te-IN');
      return speak(text, { listenAfter: true, language: 'te-IN', preloaded: greetAudio.current[text] });
    }
    return turn();
  }

  async function onTile(tile) {
    if (demoRef.current) return demoAction('mic');
    setError('');
    setSlots({ service: tile.service, category: tile.category });
    greeted.current = true; // the tile already says what they need, so ask for the details instead of greeting
    if (!statusRef.current?.voiceReady) {
      setError('Voice is off: SARVAM_API_KEY is not set on the server. You can watch the sample run instead.');
      return;
    }
    if (!(await ensureMic())) return;
    setLanguage('te-IN');
    speak(TILE_TE, { listenAfter: true, language: 'te-IN', preloaded: greetAudio.current[TILE_TE] });
  }

  function onChoose(vendorId) {
    if (demoRef.current) return demoAction('choose', vendorId);
    chosen.current = resultsRef.current.ranked.find((e) => e.vendor.id === vendorId);
    setStage('confirm');
    setSay('');
  }

  // ---------- clickable sample run ----------

  const demoFrames = (d = demoRef.current) => (d ? buildFrames(d.mode) : []);

  function applyFrame(frame, d) {
    const pickId = d.chosenId;
    let pick = chosenEntry(frame);
    let booking = frame.booking;
    let toast = frame.toast;
    let sayText = frame.say;
    if (pickId && pick && pickId !== pick.vendor.id && frame.results) {
      // The user tapped "Book this" on a different vendor: follow their choice.
      const other = [...frame.results.ranked, ...frame.results.alternatives].find((e) => e.vendor.id === pickId);
      if (other) {
        const swap = (t) => t?.replaceAll(pick.vendor.name, other.vendor.name).replaceAll('₹32,000', other.priceText);
        booking = booking && { ...booking, vendor: other.vendor, price: other.quote.totalPrice, say: swap(booking.say) };
        toast = toast && { ...toast, title: swap(toast.title) };
        sayText = swap(sayText);
        pick = other;
      }
    }
    player.current.stop();
    setSample(true);
    setTestMode(false);
    setError('');
    setStage(frame.stage);
    setSlots(frame.slots);
    setMissing(frame.missing);
    setHeard(frame.heard);
    setSay(sayText);
    setVendors(frame.vendors);
    setCalls(frame.calls);
    setResults(frame.results);
    setStep(frame.step);
    setBooking(booking);
    setCallMessage(frame.callMessage);
    setTurns(frame.turns);
    setToast(toast);
    chosen.current = pick;
    setMicState('idle');
  }

  function demoGo(idx, patch = {}) {
    const d = { ...demoRef.current, ...patch, idx };
    const frames = demoFrames(d);
    if (idx < 0 || idx >= frames.length) return;
    setDemo(d);
    applyFrame(frames[idx], d);
    api.log('sample_step', { mode: d.mode, frame: frames[idx].id });
  }

  function demoJump(id, patch) {
    const d = { ...demoRef.current, ...patch };
    const idx = demoFrames(d).findIndex((f) => f.id === id);
    if (idx >= 0) demoGo(idx, patch);
  }

  /** Taps inside the phone during the sample run. */
  function demoAction(action, arg) {
    const d = demoRef.current;
    const frame = demoFrames(d)[d.idx];
    const target = frame.on?.[action];
    const patch = action === 'choose' ? { chosenId: arg } : action === 'stepBook' ? { chosenId: frame.step?.last?.vendor?.id } : {};
    if (target) return demoJump(target, patch);
    return demoGo(d.idx + 1, patch); // taps that just move the story forward
  }

  /** Leave the sample for the real app at any step, remembering the step to come back to. */
  function tryLive() {
    setPausedDemo(demoRef.current);
    reset();
    setTimeout(() => document.querySelector('[data-target="mic"]')?.focus(), 50);
  }

  function resumeDemo() {
    const d = pausedDemo;
    if (!d) return;
    setPausedDemo(null);
    reset();
    setDemo(d);
    applyFrame(demoFrames(d)[d.idx], d);
  }

  function startDemo(mode = settingsRef.current.callMode) {
    setPausedDemo(null);
    reset();
    const d = { mode: mode === 'sequential' ? 'sequential' : 'parallel', idx: 0, chosenId: null };
    setDemo(d);
    applyFrame(demoFrames(d)[0], d);
  }

  function demoMode(mode) {
    const d = demoRef.current;
    const currentId = demoFrames(d)[d.idx]?.id;
    const next = { ...d, mode, chosenId: null };
    const ids = demoFrames(next).map((f) => f.id);
    demoJump(ids.includes(currentId) && ['ask', 'confirm-request'].includes(currentId) ? currentId : 'confirm-request', { mode, chosenId: null });
  }

  /** After a booking: start the second service the user asked for ("catering and electrician"). */
  function startLater() {
    const later = slotsRef.current.later;
    const keep = { when: slotsRef.current.when, area: slotsRef.current.area };
    reset();
    setSlots({ ...keep, service: later });
    setStage('readback');
    setMissing(['budget']);
    speak(`Now the ${later}. What is your budget for this? You can also say no budget.`, { listenAfter: true });
  }

  function reset() {
    closeEvents.current?.();
    player.current.stop();
    requestId.current = null;
    chosen.current = null;
    lastQuestion.current = null;
    setSlots({});
    setMissing([]);
    setVendors([]);
    setCalls([]);
    setResults(null);
    setBooking(null);
    setStep(null);
    setSay('');
    setHeard('');
    setSample(false);
    setTurns([]);
    greeted.current = false;
    setToast(null);
    setError('');
    setDemo(null);
    setStage('home');
    setMicState('idle');
  }

  // ---------- render ----------

  const voiceProps = { micState, level, heard, live, onMic };
  const demoFocus = demo ? demoFrames(demo)[demo.idx]?.focus : null;

  const panel = (
    <Panel
      stage={stage}
      status={status}
      sample={sample}
      testMode={testMode}
      slots={slots}
      missing={missing}
      turns={turns}
      vendors={vendors}
      calls={calls}
      results={results}
      step={step}
      callMode={settings.callMode}
      demo={demo ? { ...demo, frames: demoFrames(demo) } : null}
      onSample={() => startDemo()}
      onReset={() => (demoRef.current ? startDemo(demoRef.current.mode) : reset())}
      onExitDemo={tryLive}
      pausedDemo={pausedDemo ? { idx: pausedDemo.idx, total: demoFrames(pausedDemo).length, mode: pausedDemo.mode } : null}
      onResumeDemo={resumeDemo}
      onDemoNext={() => demoGo(demoRef.current.idx + 1)}
      onDemoBack={() => demoGo(demoRef.current.idx - 1)}
      onDemoJump={(id) => demoJump(id)}
      onDemoMode={(m) => {
        setSetting('callMode', m);
        demoMode(m);
      }}
    />
  );

  return (
    <Shell framed={framed} panel={panel}>
    <main className={`app ${framed ? 'app-framed' : ''}`} data-demo-focus={demoFocus || undefined}>
      <header className="top">
        <button className="brand" onClick={reset}>Call Chey</button>
        {sample && <span className="badge">{framed ? 'Sample run' : 'Sample run · example data, not live'}</span>}
      </header>
      <Controls settings={settings} onToggle={toggleSetting} />
      {toast && (
        <div className="toast" role="status">
          <span className="toast-app">
            <img src="/icon.svg" alt="" /> Call Chey · now
          </span>
          <strong>{toast.title}</strong>
          <span>{toast.body}</span>
        </div>
      )}

      {status && !status.voiceReady && !sample && <Banner tone="warn">Voice is off: key not set (SARVAM_API_KEY).</Banner>}
      {status && status.voiceReady && !status.callsReady && !sample && (
        <Banner tone="warn">Calling is off: key not set (GOOGLE_MAPS_API_KEY / BOLNA_API_KEY / BOLNA_AGENT_ID).</Banner>
      )}
      {error && <Banner tone="error">{error}</Banner>}

      {stage === 'home' && (
        <Home
          {...voiceProps}
          area={area}
          onTile={onTile}
          activeRequest={null}
          beckon={demo ? demoFocus === 'mic' : turns.length === 0}
          showSample={status ? !status.callsReady || !status.voiceReady : false}
          onSample={() => startDemo()}
        />
      )}
      {stage === 'readback' && (
        <Readback
          {...voiceProps}
          slots={slots}
          missing={missing}
          say={say}
          budgetFlag={budgetFlag}
          onConfirm={startCalling}
          callMode={settings.callMode}
          onCallMode={(m) => {
            setSetting('callMode', m);
            if (demoRef.current) demoMode(m);
          }}
        />
      )}
      {stage === 'calling' && (
        <Calling
          vendors={vendors}
          calls={calls}
          message={callMessage}
          testMode={testMode}
          onStop={() => stopEverything()}
          step={step}
          onBookStep={() => bookFromStep()}
          onNextStep={() => nextFromStep()}
          onFinishStep={() => finishFromStep()}
        />
      )}
      {stage === 'results' && results && (
        <Results {...voiceProps} results={results} say={say} onChoose={onChoose} onMore={callMore} onChange={changeRequest} />
      )}
      {stage === 'confirm' && chosen.current && (
        <Confirm
          {...voiceProps}
          entry={chosen.current}
          say={say}
          booking={booking}
          onYes={book}
          onNo={() => (demoRef.current ? demoAction('no') : setStage('results'))}
        />
      )}
      {stage === 'summary' && booking && <Summary booking={booking} slots={slots} onNew={reset} onLater={startLater} />}
      {micState !== 'idle' && (
        <div className="stopbar" role="region" aria-label="Conversation controls">
          <span className="stopbar-state">
            {micState === 'listening' ? 'Listening…' : micState === 'speaking' ? 'Speaking…' : 'Thinking…'}
          </span>
          <button className="stopbar-btn" onClick={stopTalking}>■ Stop</button>
        </div>
      )}
      {settings.typing && ['home', 'readback', 'results', 'confirm'].includes(stage) && (
        <TypeBox busy={micState === 'thinking'} onSend={onType} />
      )}
    </main>
    </Shell>
  );
}
