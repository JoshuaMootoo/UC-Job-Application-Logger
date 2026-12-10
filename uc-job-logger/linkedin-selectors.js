// ─── LinkedIn Job Page Extraction ─────────────────────────────────────────
// Reads the job title, company and canonical URL straight out of a rendered
// LinkedIn job page — either a dedicated linkedin.com/jobs/view/... page, or
// the split search-results view (linkedin.com/jobs/search.../
// jobs/search-results/...) where a results list and a job detail pane are
// both on screen at once. Used two ways:
//   1. Loaded directly as a content script alongside linkedin-content.js,
//      which calls extractLinkedInJobInfo() on the page you're viewing.
//   2. Injected on demand by background.js into a hidden background tab when
//      you paste a link into the popup, so the parsing logic only lives here
//      once instead of being duplicated in both flows.
//
// LinkedIn's current job page layout doesn't use a real <h1> for the title —
// it's a plain <p> with only auto-generated/hashed class names, so there's
// no stable class or tag to select it by directly. If extraction starts
// coming back empty, open a job page, inspect the job title element and the
// company link near it in DevTools, and update the logic below.

// Finds the company link for the job currently being viewed. On the
// search-results split view, the page has both a results LIST and a detail
// PANE at once — each list item also links to a company, so a plain
// page-wide query would grab whichever job happens to be listed first
// instead of the one open in the detail pane. Scope to the detail pane
// container when one is present; fall back to a page-wide search (correct
// on a dedicated /jobs/view/ page, which has no competing list) otherwise.
function findLinkedInCompanyLink() {
  const detailPane = document.querySelector(
    '[class*="jobs-details" i], [class*="job-details" i], [data-testid*="job-details" i]'
  );
  return detailPane?.querySelector('a[href*="/company/"]')
      || document.querySelector('a[href*="/company/"]');
}

function extractLinkedInJobInfo() {
  const companyLink = findLinkedInCompanyLink();
  let   company      = (companyLink?.textContent || '').trim();

  // Find the "<location> · <posted> · <n> applicants" paragraph once — it's
  // used both as a title-fallback anchor below and to pull out the "posted"
  // text (e.g. "1 week ago") for the sheet's Date Posted column.
  let metaP      = null;
  let metaScope  = companyLink?.parentElement;
  for (let i = 0; i < 10 && metaScope && !metaP; i++) {
    metaP = Array.from(metaScope.querySelectorAll('p'))
      .find(isLinkedInMetaLine);
    if (!metaP) metaScope = metaScope.parentElement;
  }

  let jobTitle = '';

  // Try 1: some LinkedIn layouts still use a real <h1> for the title,
  // somewhere in the same "top card" section as the company link.
  let node = companyLink?.parentElement;
  for (let i = 0; i < 10 && node && !jobTitle; i++) {
    jobTitle = (node.querySelector('h1')?.textContent || '').trim();
    node = node.parentElement;
  }

  // Try 2: the current layout has no heading tag at all — the title is a
  // plain <p> immediately before the metaP line found above. That line's
  // wording is stable even though its classes aren't.
  // Walks back past any empty <p>s or one that's just the company name.
  if (!jobTitle && metaP) {
    const paragraphs = Array.from(metaScope.querySelectorAll('p'));
    for (let i = paragraphs.indexOf(metaP) - 1; i >= 0 && !jobTitle; i--) {
      const text = paragraphs[i].textContent.trim();
      if (text && text !== company) jobTitle = text;
    }
  }

  // Try 2a: no meta line found at all — take the first <p> that comes after
  // the company link in the top card (the title sits just below it), as
  // long as it isn't the company name or a "·"-separated info line.
  if (!jobTitle && companyLink) {
    let scope = companyLink.parentElement;
    for (let i = 0; i < 6 && scope && !jobTitle; i++) {
      const next = Array.from(scope.querySelectorAll('p')).find(p => {
        const text = p.textContent.trim();
        return text
            && text !== company
            && !text.includes('·')
            && !isLinkedInMetaLine(p)
            && (companyLink.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      if (next) jobTitle = next.textContent.trim();
      scope = scope.parentElement;
    }
  }

  // Try 2b: the title in the top card is usually a link to the job itself
  // (/jobs/view/<id>). On the split search view, match the open job's id
  // (?currentJobId=...) so we don't grab a different job from the list.
  if (!jobTitle) {
    const jobId = new URL(location.href).searchParams.get('currentJobId')
               || (location.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1];
    const detailPane = document.querySelector(
      '[class*="jobs-details" i], [class*="job-details" i], [data-testid*="job-details" i]'
    );
    const candidates = [
      jobId && detailPane?.querySelector(`a[href*="/jobs/view/${jobId}"]`),
      detailPane?.querySelector('a[href*="/jobs/view/"]'),
      jobId && document.querySelector(`a[href*="/jobs/view/${jobId}"]`),
    ];
    for (const a of candidates) {
      const text = (a?.textContent || '').trim();
      if (text) { jobTitle = text; break; }
    }
  }

  // Try 3: the page's first <h1>, whatever that turns out to be.
  if (!jobTitle) {
    jobTitle = (document.querySelector('h1')?.textContent || '').trim();
  }

  // Try 4: parse the tab title if either field is still missing. LinkedIn
  // has used a few formats over time; the current "|" one is tried first,
  // because job titles themselves often contain " - " (e.g. "Specialist -
  // Days") which the older dash format would split on.
  if (!company || !jobTitle) {
    const title = document.title.replace(/^\(\d+\)\s*/, ''); // drop "(3) " notification count
    let m;
    if ((m = title.match(/^(.*)\s*\|\s*(.*?)\s*\|\s*LinkedIn\s*$/i))) {     // "Job Title | Company | LinkedIn"
      jobTitle = jobTitle || m[1].trim();
      company  = company  || m[2].trim();
    } else if ((m = title.match(/^(.*?)\s+hiring\s+(.*?)\s+in\s+/i))) {      // "Company hiring Job Title in Location | LinkedIn"
      company  = company  || m[1].trim();
      jobTitle = jobTitle || m[2].trim();
    } else if ((m = title.match(/^(.*)\s+-\s+(.*?)\s*\|\s*LinkedIn/i))) {    // "Job Title - Company | LinkedIn"
      jobTitle = jobTitle || m[1].trim();
      company  = company  || m[2].trim();
    }
  }

  // A "Verified job" listing renders the title twice in the DOM — once with
  // a "(Verified job)" suffix for screen readers, once plainly for display —
  // and textContent picks up both. Strip the annotation and collapse an
  // exact repeat so the sheet gets a clean title either way.
  jobTitle = cleanLinkedInJobTitle(jobTitle);

  // Date Posted: metaP's text is "<location> · <posted> · <n> applicants" —
  // pick out the one segment that actually says "ago" rather than splitting
  // on "·" (which would also catch the location/applicant-count segments).
  let datePosted = '';
  if (metaP) {
    const segments = Array.from(metaP.querySelectorAll('span'))
      .map(s => s.textContent.trim())
      .filter(Boolean);
    datePosted = segments.find(s => /\bago\b/i.test(s)) || '';
  }

  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const jobUrl    = cleanLinkedInUrl(canonical || location.href);

  return { jobTitle, company, jobUrl, datePosted };
}

// True for the "<location> · <posted> · <n> applicants" line under the
// title. LinkedIn words this a few ways ("50 applicants", "Over 100 people
// clicked apply") and doesn't always show the "posted X ago" part, so any
// one of those is enough.
function isLinkedInMetaLine(p) {
  const text = p.textContent;
  return /applicant|clicked apply/i.test(text)
      || (/\bago\b/i.test(text) && text.includes('·'));
}

// Strips all query/tracking parameters from a LinkedIn job URL — the numeric
// job ID in the path is all that's needed to identify the listing.
function cleanLinkedInUrl(url) {
  try {
    const u = new URL(url);
    return u.origin + u.pathname;
  } catch {
    return url;
  }
}

// Removes the "(Verified job)" screen-reader annotation and collapses an
// exact back-to-back repeat of the title (both artifacts of LinkedIn
// rendering a verified listing's title twice in the DOM).
function cleanLinkedInJobTitle(title) {
  let t = title.replace(/\s*\(Verified job\)\s*/gi, ' ').trim();
  const dedup = t.match(/^(.+?)\s*\1$/);
  if (dedup) t = dedup[1];
  return t.trim();
}
