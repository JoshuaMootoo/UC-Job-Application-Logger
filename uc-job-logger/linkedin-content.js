// ─── UC Job Logger — LinkedIn Content Script ──────────────────────────────
// Injected into linkedin.com/jobs/view/* pages at document_idle.
// Loaded after: config.js → linkedin-selectors.js → sheets.js → this file.
//
// Shows a small floating "+ Add to Job Logger" button. Clicking it reads the
// job title/company/URL straight from the page (extractLinkedInJobInfo, in
// linkedin-selectors.js) and appends a row to the sheet — no auto-fill
// involved, this only logs that you found the listing.

(async () => {
  if (document.getElementById('uc-job-logger-li-host')) return;

  // ── Shadow DOM host ─────────────────────────────────────────────────────
  const host = document.createElement('div');
  host.id = 'uc-job-logger-li-host';
  Object.assign(host.style, {
    position:   'fixed',
    bottom:     '20px',
    right:      '20px',
    zIndex:     '2147483647',
    lineHeight: 'initial',
    fontFamily: 'initial',
  });
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  const styleLink = document.createElement('link');
  styleLink.rel  = 'stylesheet';
  styleLink.href = chrome.runtime.getURL('linkedin-panel.css');
  shadow.appendChild(styleLink);

  const panelHtml = await fetch(chrome.runtime.getURL('linkedin-panel.html')).then(r => r.text());
  const tpl = document.createElement('div');
  tpl.innerHTML = panelHtml.trim();
  shadow.appendChild(tpl.firstElementChild);

  const addBtn   = shadow.getElementById('li-add-btn');
  const statusEl = shadow.getElementById('li-status');

  // ── Add to sheet ────────────────────────────────────────────────────────
  addBtn.addEventListener('click', async () => {
    const info = extractLinkedInJobInfo();
    if (!info.jobTitle && !info.company) {
      setStatus('Could not read this job — try again in a moment', true);
      return;
    }

    addBtn.disabled = true;
    setStatus('Saving…');
    try {
      await appendApplicationRow(info.company, info.jobTitle, info.jobUrl);
      addBtn.textContent = '✓ Added';
      setStatus('Saved to sheet');
    } catch (err) {
      addBtn.disabled = false;
      setStatus(`Save failed: ${err.message}`, true);
    }
  });

  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle('error', isError);
  }

  // ── Reset on job navigation ─────────────────────────────────────────────
  // LinkedIn is a single-page app — clicking through job listings changes
  // the URL without reloading the page, so this content script only runs
  // once per browser session. Poll the URL to detect when the visible job
  // changes and reset the button so it doesn't still say "Added" for a
  // different job.
  let lastUrl = null;
  function resetForCurrentJob() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    addBtn.disabled    = false;
    addBtn.textContent = '+ Add to Job Logger';
    setStatus('');
  }
  resetForCurrentJob();
  setInterval(resetForCurrentJob, 1000);
})();
