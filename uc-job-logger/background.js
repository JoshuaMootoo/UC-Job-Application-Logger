// ─── Background Service Worker ──────────────────────────────────────────────
// Receives writeCell/appendRow messages from content scripts and the popup,
// and POSTs them to the Google Apps Script web app, which updates the sheet.
// The background worker is used because content scripts cannot make
// cross-origin fetch requests.
//
// Also handles scrapeLinkedInJob: opens a pasted LinkedIn job URL in a
// background tab (so it loads with the user's real logged-in session —
// a plain fetch() gets redirected to a generic search page instead of the
// actual posting), reads the rendered page, then closes the tab.

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'writeCell') {
    postToAppsScript({ sheetTab: message.sheetTab, sheetRow: message.sheetRow, column: message.column, value: message.value }, message.appsScriptUrl)
      .then(() => sendResponse({ ok: true }))
      .catch(err => sendResponse({ error: err.message }));
    return true; // keeps the channel open for the async response
  }

  if (message.action === 'appendRow') {
    postToAppsScript({ action: 'appendRow', sheetTab: message.sheetTab, values: message.values }, message.appsScriptUrl)
      .then(json => sendResponse({ ok: true, row: json.row }))
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.action === 'scrapeLinkedInJob') {
    scrapeLinkedInJob(message.url)
      .then(info => sendResponse({ ok: true, info }))
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }
});

async function postToAppsScript(payload, appsScriptUrl) {
  if (!appsScriptUrl || appsScriptUrl === 'YOUR_APPS_SCRIPT_URL_HERE') {
    throw new Error('APPS_SCRIPT_URL not configured in config.js');
  }

  const res = await fetch(appsScriptUrl, {
    method:   'POST',
    redirect: 'follow', // Apps Script web apps redirect to script.googleusercontent.com
    headers:  { 'Content-Type': 'application/json' },
    body:     JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Apps Script responded ${res.status}`);
  }

  const json = await res.json().catch(() => ({}));
  if (json.error) throw new Error(json.error);
  return json;
}

// Opens `url` in a hidden background tab, waits for it to render, runs
// extractLinkedInJobInfo() (defined in linkedin-selectors.js) inside it, then
// closes the tab and returns the extracted { jobTitle, company, jobUrl }.
async function scrapeLinkedInJob(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await waitForTabLoad(tab.id);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files:  ['linkedin-selectors.js'],
    });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func:   () => extractLinkedInJobInfo(),
    });
    return result;
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

// Resolves once the tab finishes loading. LinkedIn renders job details
// client-side after the page "completes", so we wait a little longer on
// top of the load event before reading the DOM.
function waitForTabLoad(tabId, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('Timed out waiting for the LinkedIn page to load'));
    }, timeoutMs);

    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(resolve, 1500);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}
