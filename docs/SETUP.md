# Call Chey: account and key setup (do this while the code is being built)

Do the steps in order. Each step ends with a **✅ Check**. Don't move on until the check passes.

Keep one note open (Apple Notes is fine) called **"Call Chey keys"**, and paste every key and id into it as you go. At the end, you'll copy them into a `.env` file.

> **Golden rule:** never paste a key into GitHub, Slack, WhatsApp or a screenshot. Keys go only in your private note and in the `.env` file. `.env` is already in `.gitignore`, so git ignores it.

Estimated time: about 60–90 minutes in total. Steps 1, 2 and 6 are quick; steps 3, 4 and 5 take longest.

---

## Step 1: Docker Compose (5 min)

Your Mac runs Docker through **Colima** (installed with Homebrew). The `docker compose` command is missing, and the judges use exactly that command, so we need it to test.

1. Open **Terminal**.
2. Install the Compose plugin:
   ```bash
   brew install docker-compose
   ```
3. Tell Docker where Homebrew keeps its plugins. Open (or create) the Docker config file:
   ```bash
   mkdir -p ~/.docker && open -e ~/.docker/config.json 2>/dev/null || (echo '{}' > ~/.docker/config.json && open -e ~/.docker/config.json)
   ```
   Make sure the file contains a `cliPluginsExtraDirs` entry. If the file only has `{}`, replace it with:
   ```json
   {
     "cliPluginsExtraDirs": ["/opt/homebrew/lib/docker/cli-plugins"]
   }
   ```
   If the file already has other settings, add the `"cliPluginsExtraDirs": [...]` line inside the existing `{ }` (watch the commas). Save and close.
4. Make sure Colima (the engine that runs Docker) is running:
   ```bash
   colima status || colima start --cpu 4 --memory 6
   ```

✅ **Check:**
```bash
docker compose version
```
It should print something like `Docker Compose version v2.x.x`. If it says "unknown command", step 3 didn't save correctly. Open the file again.

---

## Step 2: GitHub repository (3 min)

You're already logged in to the GitHub CLI as `shamitharegenti`.

1. Go to **https://github.com/new**
2. Repository name: **`call-chey`**
3. Description: `Voice-first agent that calls local vendors for quotes. India Runs on Voice (Scaler x Wispr Flow).`
4. Select **Public**. (The rules require public.)
5. **Do not** tick "Add a README", ".gitignore" or "license". The project already has them, and an empty repo avoids merge conflicts.
6. Click **Create repository**.

✅ **Check:** the page shows "Quick setup" with a URL like `https://github.com/shamitharegenti/call-chey.git`. Paste the URL into your note. (I'll push the code there only when you tell me to.)

---

## Step 3: Sarvam AI key (10 min): listening, speaking, understanding

Sarvam gives us Indian-language speech-to-text (with Telugu+English mixing), text-to-speech, and an LLM, all with one key.

1. Go to **https://dashboard.sarvam.ai** and sign up (Google sign-in is fine).
2. Look for **API Keys** in the left sidebar (it may be under a "Developers" or "Settings" menu).
3. Click **Create new key** (or similar), name it `call-chey`, and copy it.
   - The key is usually shown **only once**. Paste it into your note right away as `SARVAM_API_KEY=...`
4. Look for **Billing / Credits / Usage** and note how many free credits you have. If it's zero, add a small amount (₹500 is plenty for building and the demo).

✅ **Check:** in Terminal, replace `YOUR_KEY` and run:
```bash
curl -s https://api.sarvam.ai/text-to-speech \
  -H "api-subscription-key: YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text":"Namaskaram, Call Chey ki swagatham","language_code":"te-IN","model":"bulbul:v3"}' | head -c 200
```
You should see JSON starting with `{"request_id":...,"audios":["UklGR...`. That long string is audio. If you see `403` or `invalid key`, copy the key again.

---

## Step 4: Google Cloud key (20–30 min): finding vendors and their phone numbers

We use two Google APIs: **Places API (New)** to find "tent house near Kukatpally" with phone numbers, and **Geocoding API** to turn your GPS location into an area name like "Kukatpally".

### 4a. Create a project
1. Go to **https://console.cloud.google.com** and sign in.
2. At the top, click the **project picker** (next to the Google Cloud logo), then **New Project**.
3. Name: `call-chey`. Click **Create**. Wait about 20 seconds, then select the new project from the picker.

### 4b. Turn on billing (required, even for the free allowance)
1. Left menu (☰) → **Billing**.
2. If asked, **Link a billing account** → **Create billing account** → add your card.
   - Google gives a monthly free allowance for Maps APIs. Our usage (a few dozen searches) should stay inside it. The phone-number field is in a higher-priced tier, so don't run searches in a loop.
3. Optional but smart: Billing → **Budgets & alerts** → **Create budget** → amount **₹500** → alerts at 50%, 90% and 100%. You'll get an email if anything goes wrong.

### 4c. Enable the two APIs
1. Left menu → **APIs & Services** → **Library**.
2. Search **"Places API (New)"**. Open it and click **Enable**. Make sure it says *(New)*, not the old "Places API".
3. Go back to Library, search **"Geocoding API"**, and click **Enable**.

### 4d. Create and restrict the key
1. **APIs & Services** → **Credentials** → **+ Create credentials** → **API key**.
2. Copy the key into your note as `GOOGLE_MAPS_API_KEY=...`
3. Click **Edit API key** (or the key's name) to restrict it:
   - **Application restrictions:** leave as **None** for now. (Our server calls Google, not the browser. When we deploy, you can switch to IP restriction.)
   - **API restrictions:** choose **Restrict key** and tick only **Places API (New)** and **Geocoding API**.
   - Click **Save**. It can take up to 5 minutes to apply.

✅ **Check:** replace `YOUR_KEY` and run:
```bash
curl -s -X POST 'https://places.googleapis.com/v1/places:searchText' \
  -H 'Content-Type: application/json' \
  -H 'X-Goog-Api-Key: YOUR_KEY' \
  -H 'X-Goog-FieldMask: places.displayName,places.nationalPhoneNumber,places.rating' \
  -d '{"textQuery":"tent house near Kukatpally Hyderabad","pageSize":3,"regionCode":"IN"}'
```
You should see 3 places with `displayName` and `nationalPhoneNumber`. Common errors:
- `PERMISSION_DENIED ... has not been used in project`: the API isn't enabled yet. Redo 4c and wait 2 minutes.
- `API_KEY_INVALID`: copy the key again.
- `BILLING_DISABLED`: redo 4b.

---

## Step 5: Bolna (20–30 min): the AI that makes the phone calls

Bolna runs the actual phone conversation with the vendor. We create **one agent**, give it our prompt, and our server starts calls through Bolna's API.

### 5a. Account and money
1. Go to **https://platform.bolna.ai** (or the "Login / Get started" button on bolna.ai) and sign up.
2. Find the **Wallet / Billing** page and **add credit**. Calls use wallet credit. ₹500–1,000 is enough for testing plus the demo.
3. Check whether your account has a **default phone number** for outbound calls (look for "Phone numbers" or "Telephony"). Note what it shows.

### 5b. Create the agent
1. Click **Create agent** (or "New agent"). Name it: **Call Chey Vendor Caller**.
2. **Prompt:** open `bolna/agent-prompt.md` from the project (I'm writing it now) and paste the whole prompt into the agent's prompt / system prompt box.
   - The prompt uses variables like `{mode}`, `{vendor_name}`, `{requirement}`. Bolna fills them in from our server on each call. The dashboard should detect them automatically.
3. **Welcome / first message:** set it to: `Namaskaram, I'm an assistant calling for a customer about {requirement}. Is this {vendor_name}?`
4. **Language and voice:** choose **Telugu** if available, otherwise **Hindi**, and pick a natural Indian voice. If Bolna lets you choose the transcriber or voice provider, pick **Sarvam** for Indian languages.
5. **Conversation settings** (names may differ slightly):
   - Interruptions / barge-in: **ON** (the vendor can talk over the agent)
   - Endpointing / wait before replying: about **700 ms**
   - Hang up after silence: about **10 seconds**
   - Max call duration: **3 minutes**
6. **Save** the agent.
7. Copy the **Agent ID**. It's a long id like `3f2a1b...-....`, usually shown on the agent page or in the browser URL. Paste it into your note as `BOLNA_AGENT_ID=...`

### 5c. API key
1. Go to **Developers → API Keys** (left sidebar or account menu).
2. **Create** a key, copy it, and paste it into your note as `BOLNA_API_KEY=...`

### 5d. First test call, to your own phone
1. On the agent page, use **Test call / Call me / Make a call**, enter **your own number** with `+91`, and fill the variables with sample values (e.g. requirement = "tent for 50 people tomorrow").
2. Pick up and act like a tent vendor. Quote a price, say "plus GST", and see what it does.

✅ **Check (from Terminal):** replace the three values and run:
```bash
curl -s https://api.bolna.ai/call \
  -H "Authorization: Bearer YOUR_BOLNA_KEY" \
  -H "Content-Type: application/json" \
  -d '{"agent_id":"YOUR_AGENT_ID","recipient_phone_number":"+91YOURNUMBER","user_data":{"mode":"quote","vendor_name":"Test Tents","requirement":"tent and veg catering for 50 people","when":"tomorrow evening","area":"Kukatpally","budget":"40000","language_hint":"Telugu"}}'
```
Your phone should ring within about 20 seconds, and Terminal prints `{"message":"done","status":"queued","execution_id":"..."}`.
- If the call never comes, or you get an error about the number or provider: Bolna's docs say Indian caller numbers need extra registration. Message Bolna support or check their telephony page. **Tell me right away**, so I can switch you to the Twilio route.

---

## Step 6: Test vendors (5 min)

While we build, the app calls **these numbers instead of real shops** (test mode). Ask 3–4 friends or teammates who are free tomorrow afternoon. Ideally:
- one speaks **Telugu** and bargains
- one speaks **Hindi** and asks for an advance payment
- one **doesn't pick up** the first time
- one says "**come and see, can't say on phone**"

Write their numbers in your note on one line, **with +91 and no spaces**, separated by commas:
```
TEST_VENDOR_NUMBERS=+919800000001,+919800000002,+919800000003,+919800000004
```

---

## Step 7: Put the keys into `.env` (2 min)

Once I've created the project files:
```bash
cd ~/Desktop/call-chey
cp .env.example .env
open -e .env
```
Replace each placeholder with the value from your note, then save. **Never commit this file.**

✅ **Check:**
```bash
git check-ignore .env
```
It should print `.env`, which means git will ignore it.

---

## Step 8: HTTPS link to test on your phone (5 min, needed tomorrow)

Phone browsers only allow the microphone on **https** pages. While the app runs on your Mac, we create a temporary public https link:
```bash
brew install cloudflared
# after the app is running on port 3000:
cloudflared tunnel --url http://localhost:3000
```
It prints a link like `https://random-words.trycloudflare.com`. Open it on your phone in Chrome → ⋮ menu → **Add to Home screen**.

---

## Step 9: For submission day

- **YouTube:** make sure you can upload. youtube.com → your avatar → **Create a channel** if you don't have one. Upload the demo as **Unlisted** (not Private; private gets rejected).
- **Live link (optional):** we may deploy to Render. If you want that bonus, sign up at **https://render.com** with GitHub.

---

## Your final note should look like this

```
GitHub repo: https://github.com/shamitharegenti/call-chey
SARVAM_API_KEY=sk_...
GOOGLE_MAPS_API_KEY=AIza...
BOLNA_API_KEY=bn-...
BOLNA_AGENT_ID=3f2a...
TEST_VENDOR_NUMBERS=+91...,+91...,+91...
```
When you have it, tell me: **"keys are in .env"**. I'll then run the full flow against the real services.
