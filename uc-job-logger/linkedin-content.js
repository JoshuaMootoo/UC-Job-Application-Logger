// ─── UC Job Logger — LinkedIn Content Script ──────────────────────────────
// Injected into linkedin.com job pages at document_idle — both a dedicated
// /jobs/view/... page and the split search-results view (list + detail
// pane at once).
// Loaded after: config.js → linkedin-selectors.js → sheets.js → this file.
//
// Shows a small "+ Add to Job Logger" button inline, right next to the
// company name on the page. Clicking it reads the job title/company/URL
// straight from the page (extractLinkedInJobInfo, in linkedin-selectors.js)
// and appends a row to the sheet — no auto-fill involved, this only logs
// that you found the listing.

(async () => {
  const styleHref     = chrome.runtime.getURL('linkedin-panel.css');
  const panelHtmlText = await fetch(chrome.runtime.getURL('linkedin-panel.html')).then(r => r.text());

  // Tracks the company-name link the button is currently attached next to,
  // so we can tell when LinkedIn has swapped in a different job.
  let lastCompanyLink = null;

  function attachButton(companyLink) {
    document.getElementById('uc-job-logger-li-host')?.remove();

    const host = document.createElement('span');
    host.id = 'uc-job-logger-li-host';
    Object.assign(host.style, {
      display:       'inline-flex',
      verticalAlign: 'middle',
      marginLeft:    '10px',
      lineHeight:    'initial',
      fontFamily:    'initial',
    });

    const shadow = host.attachShadow({ mode: 'open' });

    const styleLink = document.createElement('link');
    styleLink.rel  = 'stylesheet';
    styleLink.href = styleHref;
    shadow.appendChild(styleLink);

    const tpl = document.createElement('div');
    tpl.innerHTML = panelHtmlText.trim();
    shadow.appendChild(tpl.firstElementChild);

    companyLink.insertAdjacentElement('afterend', host);

    const addBtn   = shadow.getElementById('li-add-btn');
    const statusEl = shadow.getElementById('li-status');

    addBtn.addEventListener('click', async () => {
      const info = extractLinkedInJobInfo();
      if (!info.jobTitle && !info.company) {
        setStatus('Could not read this job — try again in a moment', true);
        return;
      }

      addBtn.disabled = true;
      setStatus('Saving…');
      try {
        await appendApplicationRow(info.company, info.jobTitle, info.jobUrl, info.datePosted);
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
  }

  // LinkedIn is a single-page app — clicking through job listings swaps in a
  // new top card (including a brand-new company-name link node) without
  // reloading the page, so this content script only runs once per browser
  // session. Poll for a new company link (findLinkedInCompanyLink, in
  // linkedin-selectors.js, scopes to the detail pane on the search-results
  // split view so it doesn't pick up a job from the results list instead)
  // and re-attach the button next to it whenever the visible job changes.
  function tick() {
    const companyLink = findLinkedInCompanyLink();
    if (companyLink && companyLink !== lastCompanyLink) {
      lastCompanyLink = companyLink;
      attachButton(companyLink);
    }
  }
  tick();
  setInterval(tick, 1000);
})();
