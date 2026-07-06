/**
 * Gmail Application Sender Backend
 *
 * TWO MODES:
 *  - MOCK_MODE = true  (default): No Google setup needed. Fully working right now.
 *                       "Sends" by writing a real .eml file to sent-emails/ and
 *                       returning success — good enough to demo the full flow.
 *  - MOCK_MODE = false: Uses the real Gmail API (OAuth2). Requires credentials.json
 *                       + token.json (see auth-setup.js). Swap this in later —
 *                       no other code changes needed.
 *
 * Run: npm install && npm start
 */

const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json());

// Allow the Chrome extension to call this local server
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

const PORT = 5000;
const MOCK_MODE = process.env.MOCK_MODE !== "false"; // true unless explicitly disabled

const TOKEN_PATH = path.join(__dirname, "token.json");
const CREDENTIALS_PATH = path.join(__dirname, "credentials.json");
const RESUME_PATH = path.join(__dirname, "resume.pdf");
const SENT_DIR = path.join(__dirname, "sent-emails");

const CANDIDATE_NAME = process.env.CANDIDATE_NAME || "Abhinav Kumar";
const CANDIDATE_PHONE = process.env.CANDIDATE_PHONE || "+91-XXXXXXXXXX";
const CANDIDATE_EMAIL = process.env.CANDIDATE_EMAIL || "abhinavk.connect@gmail.com";

if (!fs.existsSync(SENT_DIR)) fs.mkdirSync(SENT_DIR);

function buildEmailBody({ jobPostText }) {
  const subject = `Application for Java Developer (Contract) Role`;
  const bodyText = `Dear Hiring Team,

I came across your recent post regarding a Java Developer (Contract) opening and would like to formally submit my application for consideration.

Please find my resume attached, which outlines my relevant experience and technical background.

I would welcome the opportunity to discuss how my skills align with your requirements. Please let me know if you need any additional information or documents to proceed with my application.

Submission Details:
- Candidate Name: ${CANDIDATE_NAME}
- Contact Email: ${CANDIDATE_EMAIL}
- Contact Phone: ${CANDIDATE_PHONE}
- Position Referenced: Java Developer (Contract)

Referenced post excerpt:
"${(jobPostText || "").slice(0, 200)}..."

Thank you for your time and consideration. I look forward to hearing from you.

Best regards,
${CANDIDATE_NAME}
`;
  return { subject, bodyText };
}

// ---------- MOCK SEND (works right now, no setup) ----------
function mockSend({ recruiterEmail, subject, bodyText }) {
  const hasResume = fs.existsSync(RESUME_PATH);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `${timestamp}_${recruiterEmail.replace(/[@.]/g, "_")}.eml`;
  const filePath = path.join(SENT_DIR, filename);

  const emlContent = [
    `To: ${recruiterEmail}`,
    `From: ${CANDIDATE_EMAIL}`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Attachment: ${hasResume ? "resume.pdf (attached)" : "NO RESUME FOUND at " + RESUME_PATH}`,
    "",
    bodyText,
  ].join("\r\n");

  fs.writeFileSync(filePath, emlContent);
  console.log(`[MOCK MODE] Email saved: ${filePath}`);
  console.log(`[MOCK MODE] Would send to: ${recruiterEmail}`);
  console.log(`[MOCK MODE] Resume attached: ${hasResume}`);

  return { messageId: `mock_${timestamp}`, savedTo: filePath, resumeAttached: hasResume };
}

// ---------- REAL GMAIL SEND (swap in later) ----------
async function realGmailSend({ recruiterEmail, subject, bodyText }) {
  const { google } = require("googleapis");

  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error("credentials.json not found. See README for Google Cloud setup steps.");
  }
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error("token.json not found. Run `npm run auth` once first.");
  }
  if (!fs.existsSync(RESUME_PATH)) {
    throw new Error("resume.pdf not found in gmail-backend/ folder.");
  }

  const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
  const { client_secret, client_id, redirect_uris } = credentials.installed;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
  oAuth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH)));

  const gmail = google.gmail({ version: "v1", auth: oAuth2Client });

  const boundary = "boundary_" + Date.now();
  const attachmentData = fs.readFileSync(RESUME_PATH).toString("base64");
  const message = [
    `To: ${recruiterEmail}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    bodyText,
    "",
    `--${boundary}`,
    `Content-Type: application/pdf; name="resume.pdf"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="resume.pdf"`,
    "",
    attachmentData,
    `--${boundary}--`,
  ].join("\r\n");

  const raw = Buffer.from(message)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const result = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw },
  });

  return { messageId: result.data.id };
}

// ---------- ROUTES ----------
app.post("/send-application", async (req, res) => {
  try {
    const { recruiterEmail, jobPostText, author } = req.body;

    if (!recruiterEmail) {
      return res.status(400).json({ success: false, error: "No recruiter email provided" });
    }

    const { subject, bodyText } = buildEmailBody({ jobPostText });

    const result = MOCK_MODE
      ? mockSend({ recruiterEmail, subject, bodyText })
      : await realGmailSend({ recruiterEmail, subject, bodyText });

    res.json({ success: true, mode: MOCK_MODE ? "mock" : "real", ...result });
  } catch (err) {
    console.error("Send failed:", err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    mode: MOCK_MODE ? "MOCK (no Google setup needed)" : "REAL Gmail API",
    resumeFound: fs.existsSync(RESUME_PATH),
  });
});

app.listen(PORT, () => {
  console.log(`\nGmail backend running at http://localhost:${PORT}`);
  console.log(`Mode: ${MOCK_MODE ? "MOCK — fully working demo, no Google setup needed" : "REAL Gmail API"}`);
  console.log(`Resume found: ${fs.existsSync(RESUME_PATH)}`);
  console.log(`Sent emails will be saved to: ${SENT_DIR}\n`);
});