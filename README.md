# Call Chey

**Say what you need. Call Chey phones nearby vendors for you, gets quotes, and books the one you pick, all by voice.**

Built for *India Runs on Voice* (Scaler × Wispr Flow), theme **Everyday access for all**.

In Indian cities, most local services (tent and catering, tempo for shifting, plumbers, painters) still run on phone calls. No prices online, so you call 5–6 people, repeat yourself, and guess who's fair. It's hardest for older people and anyone who can't type comfortably.

With Call Chey you speak once, in Telugu, Hindi, English or a mix:

> "Repu sayantram Kukatpally lo 50 mandiki tent and veg catering kavali, budget 40 thousand lopu."

1. It reads back what it heard as chips and asks only what's missing.
2. It finds nearby vendors on Google Maps and **calls up to 4 of them at the same time**, in the vendor's language.
3. The calling agent asks for the total price, checks for hidden charges, bargains once, and never agrees to anything for you.
4. You hear the quotes side by side in your language and say "book the second one".
5. It calls that vendor to confirm and gives you a WhatsApp summary.

## Run it (one command)

```bash
docker compose up --build
```
Open **http://localhost:3000**.

- **No keys needed to start.** Without keys the main screen still loads, features show "key not set", and **▶ Watch a sample run** (or **http://localhost:3000/?sample**) replays the full flow with example data, clearly labelled as not live.
- To use real voice and real calls, copy `.env.example` to `.env`, fill in the keys, and run the command again.

| Variable | What it enables |
|---|---|
| `SARVAM_API_KEY` | Speech-to-text (saaras:v4, code-mix), text-to-speech (bulbul:v3), LLM |
| `GOOGLE_MAPS_API_KEY` | Vendor search (Places API New) and area name (Geocoding API) |
| `BOLNA_API_KEY`, `BOLNA_AGENT_ID` | Real outbound phone calls. Agent prompts: [`bolna/lakshmi-prompt-en.md`](bolna/lakshmi-prompt-en.md) and [`bolna/lakshmi-prompt-hi.md`](bolna/lakshmi-prompt-hi.md) |
| `TEST_VENDOR_NUMBERS` | **Test mode**: calls go to these numbers instead of real shops |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Optional: any OpenAI-style LLM instead of Sarvam's |

Full setup steps: [`docs/SETUP.md`](docs/SETUP.md). Design: [`docs/DESIGN.md`](docs/DESIGN.md).

Phones only allow the microphone on https. To try it on your phone, run `cloudflared tunnel --url http://localhost:3000` and open the https link.

## How it works

```
Phone (web app, installable) ──▶ Node server (Docker, :3000) ──▶ Sarvam: listen, speak, understand
     mic · speaker · GPS          keys live here only        ──▶ Google Places: vendors + phone numbers
                                  live updates over SSE       ──▶ Bolna: real AI phone calls ──▶ vendor
```

- **Voice in the app:** tap once and talk. It stops by itself after 2 s of silence. You can interrupt the app while it's speaking (400 ms of clear speech); "hmm / ok / avunu" doesn't count as an interruption. Saying "stop / aapu / ruko" stops everything. If you go quiet for 8 s, it repeats the question once, slower. It always replies in the language you last spoke.
- **Understanding:** Sarvam transcribes mixed Telugu/Hindi/English. An LLM extracts the details. **Code** (not the LLM) decides what's still missing, so the flow is predictable. A deterministic parser double-checks amounts ("40 thousand", "1.5 lakh", "chalis hazaar", "nalabhai velu").
- **Calling rules (enforced in code):** 9 am to 8 pm only, at most 4 vendors per request, never the same number twice a day, and the agent says it's an assistant.
- **Quotes:** each finished call's transcript is turned into a structured quote (total, inclusions, extra charges, catch, alternative offer). Results are ranked: within budget first, cheapest first, ties by rating, then distance.

## Project layout

```
server/   Node + Express API (understand, speak, vendors, calls, live events) + tests
web/      React + Vite mobile web app (installable PWA)
bolna/    the vendor-calling agent's prompt
docs/     design, setup guide
```

Run the tests: `cd server && npm install && npm test`

## Built with

Sarvam AI · Bolna · Google Places API · React · Node.js · Docker. Built hands-free with Wispr Flow.
