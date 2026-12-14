// ─── UC Job Logger — Reed Content Script ──────────────────────────────────
// Injected into www.reed.co.uk/jobs* pages at document_idle.
// Loaded after: config.js → reed-selectors.js → sheets.js → this file.
//
// Adds a small "+ Add to Job Logger" button in two places:
//   • On a job page (/jobs/<slug>/<id>): next to the company name. Reads the
//     job via extractReedJobInfo().
//   • On search results: next to the company name on every result card.
//     Reads that card via extractReedCardInfo(), so you can log a job
//     without opening it.
// Clicking either appends a row to the sheet.
//
// Reed navigates and loads more results client-side, so this polls once a
// second for new cards and for a change of job page.

(async () => {
  const styleHref     = chrome.runtime.getURL('reed-panel.css');
  const panelHtmlText = await fetch(chrome.runtime.getURL('reed-panel.html')).then(r => r.text());

  const PAGE_HOST_ID = 'uc-job-logger-rdl-host';
  const CARD_HOST_CLASS = 'uc-job-logger-rdl-card-host';

  // Builds the shadow-DOM button and inserts it after `anchorEl`. `getInfo`
  // is called on click so the details are read fresh at that moment.
  function createButton(anchorEl, getInfo, { id, className } = {}) {
    const host = document.createElement('span');
    if (id)        host.id = id;
    if (className) host.className = className;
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

    anchorEl.insertAdjacentElement('afterend', host);

    const addBtn   = shadow.getElementById('rdl-add-btn');
    const statusEl = shadow.getElementById('rdl-status');

    // Stop the click reaching Reed's card handlers (which open the job).
    host.addEventListener('click', e => e.stopPropagation());

    addBtn.addEventListener('click', async e => {
      e.preventDefault();
      const info = getInfo();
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

    return host;
  }

  // ── Job page button ────────────────────────────────────────────────────
  let lastJobId    = '';
  let lastAnchorEl = null;

  // Prefer the company name; fall back to the job title so the button still
  // shows up if Reed's company markup changes.
  function findPageAnchorEl() {
    return findReedCompanyEl() ||
           document.querySelector('[data-qa="job-title"]') ||
           document.querySelector('h1');
  }

  function tickJobPage() {
    const jobId = getReedJobId();
    if (!jobId) {
      document.getElementById(PAGE_HOST_ID)?.remove();
      lastJobId = '';
      lastAnchorEl = null;
      return;
    }

    const anchorEl = findPageAnchorEl();
    if (anchorEl && (jobId !== lastJobId || anchorEl !== lastAnchorEl ||
                     !document.getElementById(PAGE_HOST_ID))) {
      document.getElementById(PAGE_HOST_ID)?.remove();
      lastJobId    = jobId;
      lastAnchorEl = anchorEl;
      createButton(anchorEl, extractReedJobInfo, { id: PAGE_HOST_ID });
    }
  }

  // ── Search-result card buttons ─────────────────────────────────────────
  function tickCards() {
    for (const titleLink of findReedCardTitleLinks()) {
      const root = findReedCardRoot(titleLink);
      if (root.querySelector(`.${CARD_HOST_CLASS}`)) continue;

      const anchorEl = root.querySelector('[data-qa="job-posted-by"] a') ||
                       root.querySelector('[data-qa="job-posted-by"]') ||
                       titleLink;
      createButton(anchorEl, () => extractReedCardInfo(titleLink), { className: CARD_HOST_CLASS });
    }
  }

  function tick() {
    tickJobPage();
    tickCards();
  }
  tick();
  setInterval(tick, 1000);
})();
