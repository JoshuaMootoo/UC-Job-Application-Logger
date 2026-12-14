// ─── Reed Job Page Extraction ─────────────────────────────────────────────
// Reads the job title, company, canonical URL and posted date out of a
// rendered reed.co.uk job page (www.reed.co.uk/jobs/<slug>/<id>). Used two
// ways:
//   1. Loaded directly as a content script alongside reed-content.js, which
//      calls extractReedJobInfo() on the page you're viewing.
//   2. extractReedCardInfo() reads the same details off a single
//      search-results card, for the per-card buttons on search pages.
//   3. Injected on demand by background.js into a hidden background tab when
//      you paste a link into the popup.
//
// Reed embeds a schema.org JobPosting JSON-LD block on job pages (for Google
// Jobs), which is far more stable than its CSS classes, so that's read
// first. The DOM selectors below are only a fallback — if extraction starts
// coming back empty, inspect the job title / company name in DevTools and
// update them.

// Matches a Reed job-detail path and captures its numeric job id. A
// function rather than a const: background.js may inject this file into a
// tab where the content script already loaded it, and redeclaring a const
// would throw.
function reedJobPath() {
  return /^\/jobs\/[^/]+\/(\d+)/;
}

function getReedJobId(url = location.href) {
  try {
    return new URL(url).pathname.match(reedJobPath())?.[1] || '';
  } catch {
    return '';
  }
}

function extractReedJobInfo() {
  const jobId   = getReedJobId();
  const posting = findReedJobPosting(jobId);

  let jobTitle = cleanText(posting?.title);
  let company  = cleanText(posting?.hiringOrganization?.name);
  let datePosted = formatReedDate(posting?.datePosted);

  if (!jobTitle) {
    jobTitle =
      cleanText(document.querySelector('[data-qa="job-title"]')?.textContent) ||
      cleanText(document.querySelector('h1')?.textContent);
  }

  if (!company) {
    const companyEl = findReedCompanyEl();
    company = cleanText(companyEl?.textContent);
  }

  // Last-resort fallback for company: Reed's header line reads
  // "Posted <date> by <Company>".
  if (!company) {
    const match = document.body.innerText.match(/Posted\s+.+?\s+by\s+([^\n]+)/i);
    if (match) company = cleanText(match[1]);
  }

  // Fallback for title: the tab title starts with the job title.
  if (!jobTitle) {
    const match = document.title.match(/^(.*?)\s+(?:-|\||job\b)/i);
    if (match) jobTitle = cleanText(match[1]);
  }

  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const jobUrl    = cleanReedUrl(canonical && getReedJobId(canonical) === jobId ? canonical : location.href);

  return { jobTitle, company, jobUrl, datePosted };
}

// Finds the job page's own company-name element (also used by
// reed-content.js to decide where to put the button). Skips anything inside
// a search-result / similar-jobs card, which have their own buttons.
function findReedCompanyEl() {
  const selectors = [
    '[data-qa="job-posted-by"] a',
    '[data-qa="company-name-link"]',
    '[data-qa="recruiter-name"]',
    '[itemprop="hiringOrganization"] [itemprop="name"]',
  ];
  for (const sel of selectors) {
    const el = Array.from(document.querySelectorAll(sel)).find(e => !isInReedJobCard(e));
    if (el) return el;
  }
  return null;
}

// ─── Search-results cards ─────────────────────────────────────────────────
// On search pages each result is a card shaped like:
//   <h2><a data-qa="job-card-title" href="/jobs/<slug>/<id>">Title</a></h2>
//   <div data-qa="job-posted-by">1 hr ago by <a href="...">Company</a></div>
//   ... <a data-qa="company-name-link" data-company="Company">...</a>

function isInReedJobCard(el) {
  return !!el.closest('[class*="jobCard"], [data-qa="job-card"]');
}

function findReedCardTitleLinks() {
  return Array.from(document.querySelectorAll('a[data-qa="job-card-title"]'));
}

// Smallest ancestor of a card's title link that also holds its
// "posted by" line — i.e. that one card's header, never the whole list.
function findReedCardRoot(titleLink) {
  let el = titleLink.parentElement;
  while (el && el !== document.body) {
    if (el.querySelector('[data-qa="job-posted-by"]')) return el;
    el = el.parentElement;
  }
  return titleLink.parentElement;
}

function extractReedCardInfo(titleLink) {
  const root     = findReedCardRoot(titleLink);
  const postedBy = root.querySelector('[data-qa="job-posted-by"]');
  const card     = titleLink.closest('[class*="jobCard"]') || root;

  const jobTitle = cleanText(titleLink.getAttribute('title') || titleLink.textContent);
  const company  =
    cleanText(postedBy?.querySelector('a')?.textContent) ||
    cleanText(card.querySelector('[data-qa="company-name-link"]')?.dataset.company);

  // "1 hr ago by Company" → "1 hr ago"
  const postedText = cleanText(postedBy?.textContent);
  const datePosted = postedText.includes(' by ') ? postedText.split(' by ')[0].trim() : '';

  return { jobTitle, company, jobUrl: cleanReedUrl(titleLink.href), datePosted };
}

// Returns the JobPosting object from the page's JSON-LD, or null. Reed's
// site navigates between jobs client-side, so if the posting carries a URL
// that points at a different job id, it's ignored as stale.
function findReedJobPosting(jobId) {
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try { data = JSON.parse(script.textContent); } catch { continue; }

    const items = [].concat(data, data?.['@graph'] || []);
    for (const item of items) {
      const type = [].concat(item?.['@type'] || []);
      if (!type.includes('JobPosting')) continue;

      const postingId = item.url ? getReedJobId(item.url) : '';
      if (jobId && postingId && postingId !== jobId) continue;
      return item;
    }
  }
  return null;
}

// JSON-LD dates are ISO (2026-12-14 or 2026-12-14T09:00:00) — convert to the
// DD/MM/YYYY format the rest of the sheet uses.
function formatReedDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// Keeps just /jobs/<slug>/<id>, dropping search/tracking query parameters.
function cleanReedUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(reedJobPath());
    return m ? `https://www.reed.co.uk${m[0]}` : u.origin + u.pathname;
  } catch {
    return url;
  }
}

function cleanText(s) {
  const div = document.createElement('div');
  div.innerHTML = String(s || '');           // JSON-LD values can contain HTML entities
  return div.textContent.replace(/\s+/g, ' ').trim();
}
