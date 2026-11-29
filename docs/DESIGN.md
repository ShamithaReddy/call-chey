# Call Chey: Round 2 design (read this before writing any code)

Deadline: **30 Nov 2026, 11:59 pm IST.** You can submit only once. Links must stay public and working until 2 Dec. Round 3 (13 Dec finale) continues the same idea.

---

## 0. What Round 2 asks for, and how we meet each point

| # | Requirement (from the brief) | How we meet it | Who checks |
|---|---|---|---|
| 1 | Public GitHub repo | `github.com/<you>/call-chey`, public | You, before submit |
| 2 | `docker-compose.yml` in the repo, app starts with one command | One service, `docker compose up --build` | Run it on a clean machine |
| 3 | A port in compose that shows **our app**, not a default page | `ports: - "3000:3000"`. Node serves the app at `/` | Open `http://localhost:3000` |
| 4 | Starts and shows the main screen **without any secret keys** | Every key is optional. Missing keys show a "key not set" banner on the feature that needs it. Nothing crashes. | Run with no `.env` |
| 5 | `.env.example` with placeholders; app starts without `.env` | We read env vars with defaults. Compose uses `${VAR:-}` so a missing `.env` is fine. | Delete `.env`, start |
| 6 | Our own code, about 300+ lines, not a lightly edited template | ~1,500 lines written by us (server + web + tests) | — |
| 7 | YouTube demo, public or unlisted, **≤ 3 minutes**, product working | Screen recording of the phone + real vendor phones ringing | Check length < 3:00 |
| 8 | Pitch deck PDF ≤ 10 MB / 30 pages. **Text is read, not images.** Must cover: problem and solution, who it's for and how many, what it depends on (voice tools, models, services) and what happens if they get costly or stop, launch plan | Text-heavy deck, one section per required point (section 13) | Read it as plain text |
| 9 | Voice-first: end users give input by voice | The whole main flow runs by voice. Buttons are only backups. | — |
| 10 | Live link (optional, small bonus) | Deploy the same Docker image to Render or Railway if time allows | Open it on a phone |
| 11 | Form fields | Build: **extension of Round 1 idea**. Name: **Call Chey**. Theme: **Everyday access for all** (see decision D3). State: yours. | — |

**Important:** if `docker compose up` fails, nothing else gets looked at. That test happens on a clean machine before we submit, not after.

---

## 1. What we are building, in one paragraph

**Call Chey** is a phone-first app. You say what local service you need, in Telugu, Hindi, English or a mix. It confirms what it heard, finds nearby vendors on Google Maps, **phones up to 4 of them at the same time** using an AI voice agent that speaks the vendor's language, asks for prices, bargains a little, and then tells you the quotes side by side. You say which one you want, and it makes a confirmation call and gives you a WhatsApp summary.

**One core flow, end to end.** The brief says "One core flow that works end to end. Not a full product."

### Not in Round 2 (finale material)
- Accounts, login, payments
- "Book again" and booking history
- Vendor-side app or vendor sign-up
- Changing the request *while* calls are running (we show it in the design; we build it at the finale)
- A native Android build (see decision D1)

---

## 2. The user and the journey

**Primary user:** Lakshmi, 58, in Kukatpally, Hyderabad. Speaks Telugu, understands Hindi, types slowly. Her son lives in Bengaluru and usually makes these calls for her.

**Her story (this is exactly what the demo video shows):**
1. She opens Call Chey and taps the big mic.
2. She says: *"Repu sayantram Kukatpally lo 50 mandiki tent and veg catering kavali, budget 40 thousand lopu."*
3. The app replies in Telugu, showing chips on screen: "Tent and veg catering, 50 people, tomorrow evening, Kukatpally, under ₹40,000. Shall I start calling?"
4. She says *"avunu"* (yes).
5. Four vendor cards appear. Phones ring. Each card shows ringing, then talking, then the quote.
6. About 2–3 minutes later, the app says (in Telugu): "Three replied. Cheapest is Sri Sai Tents at ₹32,000 with plates, but setup only by 6 pm. Book it?"
7. She says *"rendo vaadini book chey"* (book the second one).
8. The app reads it back, she says yes, it calls that vendor to confirm, and shows a summary with a WhatsApp button.

**Golden rule:** the app never agrees to a price or a booking without the user's spoken yes.

---

## 3. Screens (6), what they look like, and what's said

The app is one page with 6 "stages". Mobile layout, 360–430 px wide, big text (18 px minimum), high contrast, one main action per screen.

### 3.1 Home
```
┌──────────────────────────────┐
│ 📍 Kukatpally            (?) │  ← area chip (from GPS); say "not here, Miyapur" to change
│                              │
│     What do you need?        │
│                              │
│          ┌──────┐            │
│          │  🎤  │            │  ← big mic (120 px). Tap to talk. Auto-stops after 2 s of silence
│          └──────┘            │
│  "Try: plumber tomorrow      │  ← rotating example, changes every 4 s (Telugu / English)
│   morning, tap leaking"      │
│                              │
│ ┌──────────┐ ┌──────────┐    │
│ │ Tent &   │ │  Tempo   │    │  ← 4 tiles. Tapping one starts listening with
│ │ catering │ │          │    │     that service already filled in
│ ├──────────┤ ├──────────┤    │
│ │ Plumber  │ │ Painter  │    │
│ └──────────┘ └──────────┘    │
│                              │
│ [ ▶ Watch a sample run ]     │  ← only shows when keys are missing (section 9)
└──────────────────────────────┘
```
**While the user is talking:** the mic turns red, a waveform moves, and their words appear live under it. Live captions come from the browser's built-in speech recognition, for display only. The final, accurate transcript comes from Sarvam.

**First visit only:** after the first tap, the app speaks one line in Telugu: "I'll call nearby vendors for you, get prices, and I'll never book without asking you."

**If calls are already running** (the user left and came back), a card at the top says "Calling 3 of 4 · tap to open".

### 3.2 Read-back (confirm what we heard)
```
┌──────────────────────────────┐
│ I heard:                     │
│ [Tent & veg catering] [50 ✎] │  ← chips. Tap one to change it by voice
│ [Tomorrow 6 pm] [Kukatpally] │
│ [Under ₹40,000]              │
│                              │
│ 🔊 "...Shall I start calling?"│
│                              │
│ [  Yes, start calling  ]     │  ← backup button. Normal path: say "yes / avunu / haan"
│          🎤 (listening)      │  ← mic opens on its own after the app finishes speaking
└──────────────────────────────┘
```
- **Correction** ("no, 60 people"): only that chip changes, and the app reads back again.
- **Missing info**: one question at a time, e.g. "What time should the tent be ready?"
- **Required fields:** all services need *area* and *when*. Catering also needs *headcount* and *veg/non-veg*. Tempo also needs *destination*. The **code** decides what's missing (not the AI), so it's predictable.

### 3.3 Calling
```
┌──────────────────────────────┐
│ Calling 4 vendors…   [■ Stop]│
│ ┌──────────────────────────┐ │
│ │ Sri Sai Tents  ★4.3 1.2km│ │
│ │ ● Talking · Telugu       │ │  ← status: ringing / talking / wrapping up /
│ │ "50 plates, 32,000 with…"│ │     quote / no answer / needs you
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Ganesh Caterers ★4.0 2km │ │
│ │ ○ No answer · retrying   │ │
│ └──────────────────────────┘ │
│  … 2 more cards              │
└──────────────────────────────┘
```
- Statuses update every ~3 seconds.
- "Needs you" (the vendor wants to talk to a real person) shows a **tap to call** button that opens the phone dialer.
- Saying **"stop" / "aapu" / "ruko"** at any time stops everything.

### 3.4 Results
```
┌──────────────────────────────┐
│ 1. Sri Sai Tents   ₹32,000   │
│    plates incl. · setup by 6 │  ← "catch" shown in orange
│ 2. Laxmi Decorators ₹35,500  │
│    incl. transport + GST     │
│ ⚠ Ganesh: 40 people only,    │  ← smaller package or other date: separate, labelled
│   ₹28,000                    │
│ – Balaji: "come and see"     │  ← no fixed price, at the bottom
│ 🔊 "Three replied. Cheapest…"│
│ 🎤 "book the second one"     │
└──────────────────────────────┘
```

### 3.5 Confirm
The app reads back the vendor, price and time and waits for a clear yes. Then it places a **confirmation call** to that vendor.

### 3.6 Summary
Vendor name, phone (tap to call), agreed price, time, and a **Share on WhatsApp** button (a `wa.me` link with prefilled text). Plus "Start a new request".

---

## 4. System architecture (the big picture)

```
 ┌────────────────────┐        HTTPS         ┌──────────────────────────────┐
 │  Phone browser     │  ───────────────────▶│  Our Node server (Docker)    │
 │  (the web app,     │  audio, JSON         │  port 3000                   │
 │  installable PWA)  │◀───────────────────  │                              │
 │                    │  JSON + live events  │  • serves the web app        │
 │  mic, speaker,     │  (Server-Sent Events)│  • /api/* endpoints          │
 │  GPS               │                      │  • call manager (polling)    │
 └────────────────────┘                      └──────┬───────┬───────┬───────┘
                                                    │       │       │
                    ┌───────────────────────────────┘       │       └──────────────────┐
                    ▼                                       ▼                          ▼
     ┌─────────────────────────┐          ┌──────────────────────────┐   ┌─────────────────────────┐
     │ Sarvam AI               │          │ Google Places API        │   │ Bolna (voice agent)     │
     │ • speech → text         │          │ • "tent house near       │   │ • places the real phone │
     │   (saaras:v4, codemix)  │          │    Kukatpally" → names,  │   │   call                  │
     │ • text → speech         │          │    ratings, phone numbers│   │ • talks to the vendor   │
     │   (bulbul:v3)           │          │ • reverse geocode (area) │   │   using our prompt      │
     │ • LLM (sarvam-105b)     │          └──────────────────────────┘   │ • returns transcript    │
     └─────────────────────────┘                                         └───────────┬─────────────┘
                                                                                     │ phone network
                                                                                     ▼
                                                                          ┌─────────────────────┐
                                                                          │ Vendor's phone      │
                                                                          └─────────────────────┘
```

**How to read this as a junior engineer:**
- The **browser** only does three things: records your voice, plays the app's voice, and draws the screens. It never holds API keys.
- The **Node server** is the brain. Every outside service is called from here, because that's where the keys live.
- **Sarvam** turns speech into text and text back into speech, and its LLM understands what you meant.
- **Google Places** finds real vendors near you, with phone numbers.
- **Bolna** is a ready-made "AI phone caller". We give it a prompt and the vendor's number, and it handles the live conversation on the phone line. We don't build real-time phone audio ourselves, because that would take days.
- The server **polls** Bolna every 3 seconds for each call's status and pushes updates to the browser using **Server-Sent Events (SSE)**: a simple one-way live stream over normal HTTP.

**Why these choices (senior reasoning):**
| Choice | Why | Alternative we rejected |
|---|---|---|
| Web app (PWA) served by Node in Docker | Docker requirement + phone demo + one codebase. Installs on the Android home screen, full screen, mic works. | Expo/React Native: can't be "opened on a port" by judges, and it's slower to build. Planned for the finale. |
| Bolna for calls | Built for India, handles the phone line, interruptions and voice. One HTTP call starts a call. | Twilio Media Streams + our own speech-to-text/LLM/text-to-speech loop: 2–3 days of work. |
| Sarvam for speech + LLM | Best Indian-language speech; `codemix` mode handles Telugu+English in one sentence. One key covers listening, speaking and thinking. | Whisper/OpenAI: weaker on Telugu, more keys. |
| SSE, not WebSockets | One-way updates are all we need; works through any proxy; no extra library. | WebSockets: more moving parts. |
| Polling Bolna (+ optional webhook) | Works on localhost with no public URL. Webhooks need a public URL. | Webhook-only: breaks on judges' machines. |
| In-memory store + one JSON file | One core flow, a few requests. No database to set up in Docker. | Postgres: overkill for Round 2. |

---

## 5. Repository layout

```
call-chey/
├── docker-compose.yml        one service "app", port 3000:3000, env vars all optional
├── Dockerfile                stage 1: build web (Vite). stage 2: Node runs server + serves web/dist
├── .env.example              every variable with placeholder values (section 10)
├── .dockerignore / .gitignore  .env is ignored. Never commit keys.
├── README.md                 what it is, 1-command start, keys, test mode, architecture picture
│
├── server/                   Node 20, Express. Plain JavaScript (ES modules)
│   ├── package.json
│   ├── src/
│   │   ├── index.js          starts Express, mounts routes, serves web/dist, SPA fallback
│   │   ├── config.js         reads env vars, exposes keyStatus() → which features work
│   │   ├── routes.js         all /api/* handlers (thin: validate input → call a module)
│   │   ├── store.js          in-memory requests + calls-today file (data/calls-today.json)
│   │   ├── sarvam.js         transcribe(), speak(), chat()  → Sarvam REST
│   │   ├── llm.js            chatJSON(): calls the LLM, forces a JSON answer, retries once
│   │   ├── understand.js     utterance + current state → intent + slot updates + reply text
│   │   ├── slots.js          required fields per service, missingFields(), read-back text
│   │   ├── numbers.js        "40 thousand", "1.5 lakh", "nalabhai velu", "chalis hazaar" → 40000
│   │   ├── places.js         searchVendors(), reverseGeocode() → Google
│   │   ├── rules.js          calling hours, max vendors, no repeat in a day, test-number override
│   │   ├── bolna.js          startCall(), getExecution()  → Bolna REST
│   │   ├── callManager.js    runs 4 calls in parallel, polls, retries, emits events
│   │   ├── extract.js        transcript → quote JSON (price, inclusions, catch, status)
│   │   ├── rank.js           orders quotes into results
│   │   ├── events.js         SSE helper: subscribe(requestId), emit(requestId, event)
│   │   └── sample.js         recorded sample run, replayed when keys are missing (labelled)
│   └── test/
│       ├── numbers.test.js   node --test
│       ├── slots.test.js
│       └── rank.test.js
│
├── web/                      React 18 + Vite. No UI library: own CSS, big touch targets
│   ├── package.json
│   ├── index.html
│   ├── public/manifest.webmanifest, icon-192.png, icon-512.png   (installable)
│   └── src/
│       ├── main.jsx
│       ├── App.jsx           stage state machine: home → readback → calling → results → confirm → summary
│       ├── api.js            fetch wrappers + openEvents(requestId) (SSE)
│       ├── voice/
│       │   ├── recorder.js   MediaRecorder + silence detection (2 s auto-stop, 8 s no-speech)
│       │   ├── player.js     plays TTS audio; pause/resume for barge-in
│       │   ├── bargeIn.js    listens while app speaks; 400 ms of speech → interrupt
│       │   └── captions.js   browser live captions (display only)
│       ├── screens/Home.jsx, Readback.jsx, Calling.jsx, Results.jsx, Confirm.jsx, Summary.jsx
│       ├── components/MicButton.jsx, Waveform.jsx, Chip.jsx, VendorCard.jsx, KeyBanner.jsx
│       └── styles.css
│
├── bolna/
│   └── agent-prompt.md       the vendor-call agent prompt we paste into the Bolna dashboard
│
└── docs/
    ├── DESIGN.md             this file
    ├── demo-script.md        3-minute video script
    └── deck.md               deck text → exported to PDF
```

---

## 6. Backend in detail

### 6.1 Data model (what we keep in memory)

```js
Request {
  id: "req_8f3k",                 // short random id
  createdAt, language: "te-IN",   // language the user last spoke
  slots: {
    service: "tent and veg catering",
    category: "catering",         // catering | tempo | plumber | painter | electrician | other
    when: "tomorrow 6 pm",        // as the user said it (plus whenISO if the LLM is sure)
    area: "Kukatpally",
    destination: null,            // tempo only
    headcount: 50,
    food: "veg",                  // veg | nonveg | null
    budget: 40000,                // rupees, integer
    details: ""                   // anything else ("tap is leaking")
  },
  location: { lat, lng } | null,  // from browser GPS, used to bias the Places search
  status: "draft" | "calling" | "results" | "booking" | "booked" | "stopped",
  vendors: [Vendor], calls: [Call], chosenVendorId: null, booking: null
}

Vendor { id, placeId, name, rating, ratingCount, address, distanceKm,
         phone /* E.164, e.g. +9198... */, calledPhone /* = phone, or a test number in test mode */ }

Call {
  vendorId, executionId,          // Bolna's id
  mode: "quote" | "confirm",
  bolnaStatus: "ringing" | ...,   // raw status from Bolna
  uiStatus: "ringing" | "talking" | "wrapping_up" | "quoted" | "no_answer" | "needs_you" | "failed",
  attempts: 1, transcript: "", recordingUrl: null,
  quote: Quote | null
}

Quote {                           // produced by extract.js from the transcript
  outcome: "quoted" | "no_fixed_price" | "unavailable" | "needs_user" | "declined" | "alt_offer",
  totalPrice: 32000 | null,       // always the TOTAL incl. transport/labour/GST if the vendor said so
  includes: ["plates", "tent"], excludes: ["GST"],
  catch: "setup only by 6 pm" | null,
  altOffer: "40 people only for 28,000" | null,
  priceChanged: false,
  vendorQuestion: "which function hall?" | null,
  vendorLanguage: "te"
}
```

### 6.2 Request lifecycle (state machine)

```
draft ──(user says yes on read-back)──▶ calling ──(all calls finished)──▶ results
  ▲                                       │                                  │
  │ correction                            │ "stop"                           │ "book the 2nd one" + yes
  └───────────────────────────────────────▼                                  ▼
                                       stopped                           booking ──▶ booked
```

### 6.3 Call lifecycle (for each vendor)

Bolna's statuses map to what we show:

| Bolna status | Our UI status |
|---|---|
| scheduled, prepared, queued, initiated, ringing | ringing |
| in-progress | talking |
| call-disconnected | wrapping_up (data still finalizing, keep polling) |
| completed | run extract.js → quoted / needs_you / no_fixed_price / … |
| no-answer, busy | no_answer → **retry once after 20 s**, never twice |
| failed, canceled, stopped, error, balance-low | failed (balance-low also shows a clear message) |

When every call is final, the request becomes `results` and we send the ranked list plus a spoken summary.

### 6.4 API endpoints

All JSON unless noted. Every endpoint that needs a missing key returns `503 {"error":"key_not_set","key":"SARVAM_API_KEY"}`, and the UI shows a banner.

| Method & path | Body | Returns | Notes |
|---|---|---|---|
| `GET /api/status` | – | `{keys:{sarvam:true, places:false, bolna:false}, testMode:true}` | UI uses this to show banners / sample button |
| `POST /api/understand` | multipart: `audio` (webm), `state` (JSON: stage, slots, lastQuestion, results) | `{transcript, language, intent, slots, missing, say, choiceIndex}` | The heart of the voice flow (6.5) |
| `POST /api/speak` | `{text, language, pace}` | `audio/mpeg` bytes | Sarvam text-to-speech; `pace 0.85` for repeats |
| `GET /api/area?lat&lng` | – | `{area:"Kukatpally"}` | Google reverse geocode |
| `POST /api/requests` | `{slots, location, language}` | `{id}` | creates a draft |
| `POST /api/requests/:id/start` | – | `{vendors:[…]}` | Places search → rules → starts calls |
| `GET /api/requests/:id/events` | – | SSE stream | events in 6.6 |
| `POST /api/requests/:id/stop` | – | `{ok:true}` | stops polling, marks stopped |
| `POST /api/requests/:id/book` | `{vendorId}` | `{ok:true}` | starts the confirmation call |
| `POST /api/sample` | – | `{id}` | starts the recorded sample replay (no keys needed) |
| `POST /api/webhooks/bolna` | Bolna payload | `200` | optional, only when deployed publicly |

### 6.5 How `/api/understand` works (step by step)

1. **Speech → text:** send the audio to Sarvam `speech-to-text` with `model=saaras:v4`, `mode=codemix`, `language_code=unknown`. We get `transcript` + `language_code` (e.g. `te-IN`).
2. **Fast checks in code (no AI needed):**
   - Stop words (`stop, aapu, aagu, ruko, bas`) → `intent: "stop"`.
   - Backchannels alone (`hmm, ok, avunu?, haan, sare, accha`) during barge-in → `intent: "backchannel"` (the client resumes speaking).
   - Empty or very short transcript → `intent: "unclear"` → "It's a bit noisy, can you say that again?"
3. **LLM step** (`llm.chatJSON`): we send the transcript, the current stage and the current slots, and ask for **only JSON**:
   `{intent: new_request|correction|confirm|deny|choose_vendor|question|other, slotUpdates:{…}, choiceIndex: 2|null}`
4. **Numbers safety net:** `numbers.js` re-reads amounts from the transcript. If the LLM's budget disagrees with a clearly parsed number, we trust the parser and flag it in the read-back.
5. **Code decides what's missing** (`slots.missingFields`) and builds the next question.
6. **Reply text:** a second, small LLM call writes the reply in the user's language (`te-IN`, `hi-IN` or `en-IN`) from an English template. Templates keep it predictable; the LLM only translates and makes it sound natural.
7. Return everything. The client shows chips, then speaks `say`.

### 6.6 Live events (SSE) the browser receives

```
event: vendors      data: {vendors:[...]}                       // after Places search
event: call         data: {vendorId, uiStatus, snippet}         // every status change
event: quote        data: {vendorId, quote}                     // after extraction
event: results      data: {ranked:[...], alternatives:[...], noPrice:[...], say:"..."}
event: booking      data: {vendorId, status:"calling"|"confirmed"|"failed", say}
event: error        data: {message}
event: sample       data: {}                                    // marks a recorded replay
```

### 6.7 Calling rules (`rules.js`), enforced in code, not in the prompt

- Only **9 am to 8 pm IST** (skipped in test mode).
- **Max 4 vendors** per request (hard cap 6, including "call 3 more").
- **Never call the same real number twice in a day**, remembered in `data/calls-today.json`.
- **Test mode:** if `TEST_VENDOR_NUMBERS` is set (comma-separated), the real vendors from Places are still shown, but the calls go to these numbers instead (your teammates). The UI shows a "Test mode" badge. **We use this for all development**, so no real shopkeeper is bothered while we test.

### 6.8 Getting a quote out of a transcript (`extract.js`)

Bolna returns a transcript like:
```
assistant: Namaskaram, I'm an assistant calling for a customer...
user: 50 mandiki plates tho kalipi 32,000 avuthundi
...
```
We send it to the LLM with a strict instruction to fill the `Quote` shape (6.1). Rules:
- per-plate × headcount must be turned into a total (the agent already confirms it on the call)
- if the vendor said "plus GST", put GST in `excludes`
- if it's a smaller package or another date → `outcome: "alt_offer"`
- if the vendor asked for a real person → `outcome: "needs_user"`

Then `numbers.js` double-checks `totalPrice` against numbers that appear in the transcript.

### 6.9 Ranking (`rank.js`)
1. `quoted` within budget, cheapest first. Ties broken by rating, then distance.
2. `quoted` over budget, cheapest first.
3. `alt_offer`, shown separately with a ⚠ label.
4. `no_fixed_price` / `needs_user` / `unavailable` / `no_answer` at the bottom.

Then the spoken summary is built from the top result: count, cheapest price, inclusions, catch.

---

## 7. Voice on the phone (client) in detail

| Behaviour | How it works |
|---|---|
| Tap to talk | `getUserMedia` mic → `MediaRecorder` (webm/opus). Tap again or 2 s of silence stops it. |
| Silence detection | Web Audio `AnalyserNode` measures loudness (RMS) every 50 ms. Below the threshold for 2 s after speech = done. |
| Live captions | `webkitSpeechRecognition` (Chrome on Android) with interim results, display only. If unsupported, we show the waveform only. |
| Hands-free after a question | After the app asks something, the mic opens on its own. |
| 8 s no speech | Repeat the question once at `pace 0.85`. If still silent, close the mic and show the button. |
| Barge-in | While the app speaks, a light mic monitor runs. **400 ms of clear speech** above a noise-adapted threshold → pause the app's voice immediately and record. |
| Backchannel | If that interruption turns out to be just "hmm / ok / avunu", resume the app's voice from where it paused. |
| Stop words | "stop / aapu / ruko" → stop speaking, stop listening, stop all calls. |
| Reply language | Always the language Sarvam detected in the user's last sentence (te-IN / hi-IN / en-IN). |
| HTTPS | Browsers only allow the mic on `https` or `localhost`. Phone testing uses the deployed link or a tunnel (`cloudflared`). |

---

## 8. The vendor-call agent (Bolna)

We create **one agent** in the Bolna dashboard. Its prompt lives in `bolna/agent-prompt.md` (in git, so it's reviewable). We start each call with `user_data` variables:

| Variable | Example |
|---|---|
| `mode` | `quote` or `confirm` |
| `vendor_name` | Sri Sai Tents |
| `requirement` | tent and veg catering for 50 people |
| `when` | tomorrow evening, ready by 6 pm |
| `area` | Kukatpally |
| `budget` | 40000 |
| `counter_floor` | 34000 (never go below 85% of their quote; the agent computes it from the quote) |
| `agreed_price` | (confirm mode only) 32000 |
| `language_hint` | Telugu |

**Prompt rules (summary):** introduce yourself as an assistant calling for a customer. State the need. Ask for the **total** price and what's included. Convert per-plate quotes to a total and confirm it. Always ask "including transport, labour and GST?". If over budget, counter **once**, never more than 15% below. Never invent another vendor's price. **Never agree to a booking, advance or UPI payment in quote mode** ("the customer will confirm and call back"). If asked something unknown, say you'll check. If they want a real person, politely end and note it. Speak the vendor's language. Keep it under 2 minutes.

Bolna settings: interruptions on (the vendor can talk over the agent), wait about 700 ms of silence before replying, end the call on silence.

---

## 9. Running without keys (judges will start it this way)

- `GET /api/status` tells the UI which keys exist.
- Home still renders fully. The mic shows a small banner: **"Sarvam key not set: voice is off."**
- A button **"▶ Watch a sample run"** replays a recorded run (real transcripts from our own test calls, saved in `server/src/sample.js`) through the exact same screens. Every screen in the replay shows a **"Sample run · recorded, not live"** label. We never present it as live.
- With keys, the sample button hides and everything is real.

---

## 10. Docker, environment and deployment

### docker-compose.yml (shape)
```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      SARVAM_API_KEY: ${SARVAM_API_KEY:-}
      GOOGLE_MAPS_API_KEY: ${GOOGLE_MAPS_API_KEY:-}
      BOLNA_API_KEY: ${BOLNA_API_KEY:-}
      BOLNA_AGENT_ID: ${BOLNA_AGENT_ID:-}
      BOLNA_FROM_NUMBER: ${BOLNA_FROM_NUMBER:-}
      TEST_VENDOR_NUMBERS: ${TEST_VENDOR_NUMBERS:-}
      LLM_BASE_URL: ${LLM_BASE_URL:-}
      LLM_API_KEY: ${LLM_API_KEY:-}
      LLM_MODEL: ${LLM_MODEL:-}
```
`${VAR:-}` means "use the value from `.env` if it exists, otherwise empty". So no `.env` = still starts.

### Environment variables
| Variable | Needed for | Without it |
|---|---|---|
| `SARVAM_API_KEY` | listening, speaking, LLM | voice off, sample run available |
| `GOOGLE_MAPS_API_KEY` | vendor search + area name | "key not set" on calling |
| `BOLNA_API_KEY`, `BOLNA_AGENT_ID` | real calls | "key not set" on calling |
| `BOLNA_FROM_NUMBER` | caller id (optional) | Bolna's default number |
| `TEST_VENDOR_NUMBERS` | test mode | real vendor numbers are called |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | optional other LLM (any OpenAI-style API) | Sarvam's LLM is used |

### Dockerfile (two stages)
1. `node:20-alpine` → `npm ci` + `vite build` in `web/` → `web/dist`
2. `node:20-alpine` → copy `server/` + `web/dist` → `npm ci --omit=dev` → `node src/index.js`

### Live link (optional bonus)
Same image on Render or Railway (free tier), keys set in their dashboard, HTTPS included, which also fixes the phone mic. Bolna webhooks can point there too.

---

## 11. Testing plan

| Level | What | When |
|---|---|---|
| Unit (`node --test`) | `numbers.js` (Telugu/Hindi/English amounts), `slots.js` (missing fields), `rank.js` (order, ties) | while building |
| API by hand | `curl` each endpoint with and without keys | after the backend |
| Voice | 10 utterances each in Telugu, English and a mix; one noisy (TV on) | afternoon |
| Calls (test mode) | 4 teammates: one bargains, one doesn't pick up, one asks for advance, one says "come and see" | afternoon |
| Clean start | fresh clone → no `.env` → `docker compose up --build` → open :3000 | before recording and before submit |

---

## 12. Demo video (≤ 3:00), script outline

| Time | Shot |
|---|---|
| 0:00–0:15 | The problem in one line + the phone with JustDial's "call for price" |
| 0:15–0:40 | Lakshmi's request spoken in Telugu+English, live captions, read-back chips, one correction ("no, 60 people") |
| 0:40–1:50 | 4 cards, **real phones ringing** (split screen with teammates' phones), one bargain, one no-answer, one "come and see" |
| 1:50–2:20 | Results spoken in Telugu, "rendo vaadini book chey", confirmation call |
| 2:20–2:40 | One barge-in moment + "aapu" stopping things |
| 2:40–3:00 | WhatsApp summary + one line on who pays (vendors, per lead) |

---

## 13. Pitch deck (text-first PDF, ~10 slides)

1. **Problem:** local services are phone-only; calling 5–6 vendors per job; no price transparency; hardest for older and non-typing users.
2. **Solution:** Call Chey: speak once, an agent calls vendors in their language, you pick by voice.
3. **Who it's for, and how many:** urban households (sourced figures, with sources written out as text), first city Hyderabad, plus small vendors on the other side.
4. **How it works:** the flow in 6 steps (text).
5. **Why voice is essential:** vendors only work on phone calls; users describe needs faster by talking.
6. **What it depends on and the risks:** Sarvam, Bolna (+ telephony provider), Google Places, LLM. For each: cost per use, what happens if it gets costly or goes down, and our fallback (e.g. Sarvam → Google/Whisper speech-to-text; Bolna → Twilio + our own pipeline; Places → Ola Maps/Mappls).
7. **Cost per request:** rough per-call cost × 4 calls + speech + Places (worked out once we see real prices on our test runs).
8. **Business model:** vendor pays per qualified lead; later, B2B daily-rate calling for shops and restaurants.
9. **Launch plan:** Hyderabad pilot in 2 areas, 200 families, the metrics from Round 1, vendor opt-out, WhatsApp communities and RWAs to reach first users.
10. **Risks and what we'll do:** vendors not trusting AI calls (disclosure, one fixed number, opt-out), regulation (calls only on real requests, business numbers only).

---

## 14. Timeline (about 24 hours)

| Time (30 Nov) | Work | Done when |
|---|---|---|
| Now → 1 am | Create accounts and keys (Sarvam, Google Cloud with Places + Geocoding, Bolna with wallet credit), install Docker Compose, create the GitHub repo | keys in `.env`, `docker compose version` works |
| 9 am → 12 pm | Server skeleton, config/status, Sarvam listen/speak, `/api/understand`, numbers/slots + tests; web Home + Read-back with real voice | speaking a request shows correct chips |
| 12 pm → 3 pm | Places search, rules, Bolna agent + prompt, call manager, SSE, Calling + Results screens | 4 test phones ring and quotes appear |
| 3 pm → 5 pm | Booking call, Summary, barge-in, stop words, 8 s repeat, error states, sample run | full flow runs twice in a row |
| 5 pm → 6:30 pm | Clean-machine Docker test, README, optional deploy | fresh clone starts with no keys |
| 6:30 pm → 8:30 pm | Record and edit the video, write the deck, export PDF | video < 3:00 uploaded unlisted, PDF < 10 MB |
| 8:30 pm → 10 pm | Final check, submit (before 10 pm, leaving 2 hours of buffer for a bounce-back) | "verified" email/state |

---

## 15. Risks and fallbacks

| Risk | Fallback |
|---|---|
| Bolna trial can't dial Indian numbers / no credit | Add wallet credit tonight. If blocked, connect Twilio inside Bolna and verify teammates' numbers. |
| Sarvam slow or down during recording | Re-record. Keep the sample run as a backup in the repo. |
| Places returns vendors without phone numbers | Ask for 8 results, keep those with numbers. Test mode doesn't depend on this. |
| Mic doesn't work on the phone | Must be HTTPS: use the deployed link or a `cloudflared` tunnel. |
| `docker compose up` fails on judges' machines | Clean-machine test. Pin versions. Nothing native to compile. |
| Running out of time | Cut, in this order: barge-in polish → live captions → confirmation call (show the "book" step only) → the 4th vendor. **Never cut:** voice in, real calls, results by voice. |

---

## 16. Decisions you need to make

- **D1. Web app (PWA) now, native Android at the finale?** Recommended: yes (section 4 explains why).
- **D2. Bolna as the calling platform?** Recommended: yes. Needs wallet credit tonight.
- **D3. Theme:** "Everyday access for all" (main user: families and elders) vs "Livelihoods and small business" (vendors). Recommended: **Everyday access for all**.
- **D4. Team:** who's on it, so we can split work (e.g. one person on web screens, one on server/calls, one on deck + video).
- **D5. Test phones:** 3–4 people available tomorrow afternoon to act as vendors (one of them speaking Telugu, one Hindi).
