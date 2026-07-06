// content.js
// Runs in the context of the LinkedIn page the user is already logged into.
// Reads only what's already rendered in the DOM (visible to the user).
// Does NOT log in, does NOT make network requests to LinkedIn, does NOT
// auto-scroll/paginate on its own.
//
// LinkedIn's class names are hashed/obfuscated and change frequently
// (e.g. "b532df19", "_0f41423d"), so this scans using stable markers instead:
//   - [data-testid="expandable-text-box"]  -> the post's text content
//   - <h2>Feed post</h2>                    -> present once per post (a11y label)
//   - a[href^="mailto:"]                    -> recruiter email links directly

const RECENT_TIME_REGEX = /\b(\d{1,2})\s?(m|h)\b/i; // e.g. "45m", "3h"
const ONE_DAY_REGEX = /\b1\s?d\b/i; // "1d" — edge of 24h, still included

function isRecent(text) {
  if (!text) return false;
  if (RECENT_TIME_REGEX.test(text)) return true;
  if (ONE_DAY_REGEX.test(text)) return true;
  return false;
}

function findPostContainer(textNode) {
  // Walk up from the post-text span until we find the ancestor that also
  // contains the "Feed post" accessibility h2 — that's the full post wrapper.
  let el = textNode;
  for (let i = 0; i < 15 && el; i++) {
    const h2 = el.querySelector && el.querySelector("h2");
    if (h2 && /feed post/i.test(h2.innerText || "")) {
      return el;
    }
    el = el.parentElement;
  }
  // Fallback: just use a few levels up from the text node
  let fallback = textNode;
  for (let i = 0; i < 6 && fallback.parentElement; i++) {
    fallback = fallback.parentElement;
  }
  return fallback;
}

function extractTimestamp(container) {
  // LinkedIn shows timestamps like "2d •", "3h •", "45m •" near the author info.
  const fullText = container.innerText || "";
  const match = fullText.match(/\b(\d{1,2})\s?(m|h|d)\s?•/i);
  return match ? match[0] : "";
}

function extractAuthor(container) {
  const profileLink = container.querySelector('a[href*="/in/"], a[href*="/company/"]');
  if (profileLink) {
    const nameEl = profileLink.querySelector("span");
    const text = (nameEl ? nameEl.innerText : profileLink.innerText || "").trim();
    return text.split("\n")[0] || "Unknown";
  }
  return "Unknown";
}

function extractEmails(container) {
  const emails = new Set();

  // Primary: real mailto links (most reliable)
  container.querySelectorAll('a[href^="mailto:"]').forEach((a) => {
    const email = a.getAttribute("href").replace(/^mailto:/i, "").split("?")[0].trim();
    if (email) emails.add(email);
  });

  // Fallback: plain-text emails inside the post text itself
  const textEl = container.querySelector('[data-testid="expandable-text-box"]');
  const text = textEl ? textEl.innerText : "";
  const found = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  found.forEach((e) => emails.add(e));

  return [...emails];
}

function extractPosts(keywords) {
  const results = [];
  const seenContainers = new Set();

  const textNodes = document.querySelectorAll('[data-testid="expandable-text-box"]');

  textNodes.forEach((textNode) => {
    const container = findPostContainer(textNode);
    if (!container || seenContainers.has(container)) return;
    seenContainers.add(container);

    const text = textNode.innerText || "";
    if (!text) return;

    const lowerText = text.toLowerCase();
    const matchesKeywords = keywords.every((kw) => lowerText.includes(kw.toLowerCase()));
    if (!matchesKeywords) return;

    const timeText = extractTimestamp(container);
    if (!isRecent(timeText)) return;

    const author = extractAuthor(container);
    const emails = extractEmails(container);

    results.push({
      author,
      timeText,
      text: text.slice(0, 500),
      emails,
      url: window.location.href,
    });
  });

  return results;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "SCAN_POSTS") {
    const results = extractPosts(msg.keywords || ["java developer", "contract"]);
    sendResponse({ posts: results });
  }
  return true; // keep channel open for async response
});
