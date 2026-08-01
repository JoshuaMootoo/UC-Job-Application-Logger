// ─── UC Job Logger — Indeed Content Script ────────────────────────────────
// Injected into uk.indeed.com/viewjob and uk.indeed.com/jobs pages (the
// latter covers the split search-results/detail-pane view) at document_idle.
// Loaded after: config.js → indeed-selectors.js → sheets.js → this file.
//
// Shows a small "+ Add to Job Logger" button inline, right next to the
// company name on the page. Clicking it reads the job title/company/URL
// straight from the page (extractIndeedJobInfo, in indeed-selectors.js) and
// appends a row to the sheet — no auto-fill involved, this only logs that
// you found the listing.

(async () => {
  const styleHref     = chrome.runtime.getURL('indeed-panel.css');
  const panelHtmlText = await fetch(chrome.runtime.getURL('indeed-panel.html')).then(r => r.text());

  // Tracks the company-name element the button is currently attached next
  // to, so we can tell when Indeed has swapped in a different job (the
  // split search/detail view updates the pane without a full page reload).
  let lastCompanyEl = null;

  function findCompanyEl() {
    return document.querySelector('[data-testid="inlineHeader-companyName"]') ||
           document.querySelector('[data-testid="jobsearch-CompanyInfoContainer"] a') ||
           document.querySelector('[data-testid="jobsearch-CompanyInfoContainer"]');
  }

  function attachButton(companyEl) {
    document.getElementById('uc-job-logger-idl-host')?.remove();

    const host = document.createElement('span');
    host.id = 'uc-job-logger-idl-host';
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

    companyEl.insertAdjacentElement('afterend', host);

    const addBtn   = shadow.getElementById('idl-add-btn');
    const statusEl = shadow.getElementById('idl-status');

    addBtn.addEventListener('click', async () => {
      const info = extractIndeedJobInfo();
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
  }

  // Indeed's split search/detail view swaps in a new job (including a
  // brand-new company-name element) without reloading the page, so this
  // content script only runs once per browser session. Poll for a new
  // company element and re-attach the button next to it whenever the
  // visible job changes.
  function tick() {
    const companyEl = findCompanyEl();
    if (companyEl && companyEl !== lastCompanyEl) {
      lastCompanyEl = companyEl;
      attachButton(companyEl);
    }
  }
  tick();
  setInterval(tick, 1000);
})();
