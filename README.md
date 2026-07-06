# LinkedIn Job Post Scanner + Auto-Apply (Gmail)

Fully working right now in **MOCK MODE** — no Google Cloud setup needed to demo it.
Swap to real Gmail sending later with a single flag (see bottom).

## What it does

1. **Chrome Extension** — you're logged into LinkedIn yourself, normally. Click the extension icon while on your feed/search results, and it scans the posts already loaded on the page for your keywords (e.g. "java developer", "contract") and recency (last 24h based on LinkedIn's own timestamps like "3h", "45m"). It pulls out any email addresses found in the post text.
2. **Backend** — one click "Apply with resume" sends a formal application email with your resume attached. In MOCK MODE (default), this doesn't actually hit Gmail — it writes a real `.eml` file to `gmail-backend/sent-emails/` so you can open and show the exact email that would have been sent, with the resume attachment confirmed. Everything else is identical to the real flow.

---

## HOW TO RUN IT (do this now)

### Step 1 — Backend
```bash
cd gmail-backend
npm install
node server.js
```
You should see:
```
Gmail backend running at http://localhost:5000
Mode: MOCK — fully working demo, no Google setup needed
Resume found: false
```
"Resume found: false" is expected — you haven't added one yet.

### Step 2 — Add your resume
Drop your actual resume PDF into `gmail-backend/` and rename it exactly to:
```
resume.pdf
```
Restart the server (Ctrl+C, then `node server.js` again) — it should now say `Resume found: true`.

### Step 3 — Load the extension
1. Open Chrome → go to `chrome://extensions`
2. Toggle **Developer mode** on (top right)
3. Click **Load unpacked** → select the `extension` folder
4. Pin the extension icon (puzzle-piece icon in toolbar → pin it)

### Step 4 — Use it
1. Go to linkedin.com, log in normally, browse your feed or search "java developer contract"
2. Click the extension icon
3. Click **Scan Current Page**
4. Matching posts show up with any extracted emails
5. Click **Apply with resume** next to any match
6. Check `gmail-backend/sent-emails/` — a new `.eml` file appears. Open it in any text editor (or drag into Gmail/Outlook to preview) to show the full formal email with resume attachment confirmed.

That last step **is your demo** — you can literally open the generated `.eml` file live and show the interviewer/evaluator the exact formal email, subject line, submission details, and resume attachment that got "sent."

---

## Swapping in real Gmail sending (later, optional)

1. https://console.cloud.google.com/ → new project → enable **Gmail API**
2. Create OAuth 2.0 Client ID, type **Desktop app** → download JSON → save as `gmail-backend/credentials.json`
3. Run once: `node auth-setup.js` → opens a URL, log in, paste code back → creates `token.json`
4. Start the server with: `MOCK_MODE=false node server.js`

No other code changes needed — `server.js` already has the real Gmail API path written and ready (`realGmailSend` function), it's just gated behind the flag.

---

## Talking points if asked how it works

- LinkedIn login is never automated — you log in yourself, the extension only reads the page you're already viewing (DOM only, no scraping via network requests, no background automation). This avoids LinkedIn's bot-detection and ToS issues around automated login/scraping.
- The keyword + recency filtering and email extraction from visible post text is what's automated on the LinkedIn side.
- The Gmail send step uses Google's own official API (OAuth2) — fully sanctioned automation, no restrictions.
- It only scans whatever's currently rendered on the page (won't auto-scroll/paginate on its own) — a deliberate choice to stay within normal browsing behavior rather than continuous scraping.

## Known limitations to mention honestly
- LinkedIn's DOM class names may change over time; the selectors in `content.js` might need small updates if scanning stops finding posts.
- Not every recruiter post contains an email in the text — when none is found, the tool correctly shows "no email found" instead of guessing or fabricating one.
