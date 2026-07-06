const BACKEND_URL = "http://localhost:5000"; // your Gmail backend, see gmail-backend/

document.getElementById("navBtn").addEventListener("click", async () => {
  const status = document.getElementById("status");
  const keywordsRaw = document.getElementById("keywords").value;
  const keywords = keywordsRaw.split(",").map((k) => k.trim()).filter(Boolean);
  const query = encodeURIComponent(keywords.join(" "));
  const url = `https://www.linkedin.com/search/results/content/?keywords=${query}&origin=GLOBAL_SEARCH_HEADER`;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.update(tab.id, { url });
  status.textContent = "Navigating to LinkedIn search results... reopen popup and click Scan once the page loads.";
});

document.getElementById("scanBtn").addEventListener("click", async () => {
  const status = document.getElementById("status");
  const resultsDiv = document.getElementById("results");
  resultsDiv.innerHTML = "";
  status.textContent = "Scanning currently loaded posts...";

  const keywordsRaw = document.getElementById("keywords").value;
  const keywords = keywordsRaw.split(",").map((k) => k.trim()).filter(Boolean);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab.url.includes("linkedin.com")) {
    status.textContent = "Open LinkedIn (feed or search results) first.";
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "SCAN_POSTS", keywords }, (response) => {
    if (chrome.runtime.lastError) {
      status.textContent = "Error: reload the LinkedIn tab and try again.";
      return;
    }
    const posts = response?.posts || [];
    status.textContent = `Found ${posts.length} matching post(s) in last 24h.`;

    posts.forEach((post, idx) => {
      const div = document.createElement("div");
      div.className = "post";
      const emailHtml = post.emails.length
        ? `<span class="email">${post.emails.join(", ")}</span>`
        : `<span class="no-email">No email found in post text</span>`;

      div.innerHTML = `
        <div class="meta">${post.author} • ${post.timeText}</div>
        <div>${post.text.slice(0, 150)}${post.text.length > 150 ? "..." : ""}</div>
        <div style="margin-top:4px;">${emailHtml}</div>
        ${
          post.emails.length
            ? `<button class="apply-btn" data-idx="${idx}">Apply with resume</button>`
            : ""
        }
      `;
      resultsDiv.appendChild(div);

      if (post.emails.length) {
        div.querySelector(".apply-btn").addEventListener("click", async () => {
          div.querySelector(".apply-btn").textContent = "Sending...";
          try {
            const res = await fetch(`${BACKEND_URL}/send-application`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                recruiterEmail: post.emails[0],
                jobPostText: post.text,
                author: post.author,
              }),
            });
            const data = await res.json();
            div.querySelector(".apply-btn").textContent = data.success
              ? "Sent ✓"
              : "Failed - see backend logs";
          } catch (e) {
            div.querySelector(".apply-btn").textContent = "Backend not running";
          }
        });
      }
    });
  });
});
