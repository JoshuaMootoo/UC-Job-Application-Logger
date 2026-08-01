// ─── Indeed Job Page Extraction ───────────────────────────────────────────
// Reads the job title, company and canonical URL straight out of a rendered
// Indeed job page (uk.indeed.com/viewjob or the split-view /jobs page). Used
// two ways:
//   1. Loaded directly as a content script alongside indeed-content.js,
//      which calls extractIndeedJobInfo() on the page you're viewing.
//   2. Injected on demand by background.js into a hidden background tab when
//      you paste a link into the popup, so the parsing logic only lives here
//      once instead of being duplicated in both flows.
//
// Indeed's markup can shift over time, though it tends to use more stable
// data-testid attributes than hashed CSS classes. If extraction starts
// coming back empty, open a job page, inspect the job title and company name
// elements in DevTools, and update the selectors below.

function extractIndeedJobInfo() {
  const companyEl =
    document.querySelector('[data-testid="inlineHeader-companyName"]') ||
    document.querySelector('[data-testid="jobsearch-CompanyInfoContainer"] a') ||
    document.querySelector('[data-testid="jobsearch-CompanyInfoContainer"]');
  let company = (companyEl?.textContent || '').trim();

  let jobTitle =
    (document.querySelector('h1[data-testid="jobsearch-JobInfoHeader-title"]')?.textContent || '').trim() ||
    (document.querySelector('.jobsearch-JobInfoHeader-title')?.textContent || '').trim() ||
    (document.querySelector('h1')?.textContent || '').trim();

  // Fallback: the tab title is formatted "Job Title - Location - Indeed.com".
  if (!jobTitle) {
    const match = document.title.match(/^(.*?)\s+-\s+.*-\s*Indeed/i);
    if (match) jobTitle = match[1].trim();
  }

  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const jobUrl    = cleanIndeedUrl(canonical || location.href);

  return { jobTitle, company, jobUrl };
}

// Keeps only the job key (?jk=...) — that's all that's needed to identify
// an Indeed listing, and strips referral/tracking parameters.
function cleanIndeedUrl(url) {
  try {
    const u  = new URL(url);
    const jk = u.searchParams.get('jk') || u.searchParams.get('vjk');
    return jk ? `${u.origin}/viewjob?jk=${jk}` : u.origin + u.pathname;
  } catch {
    return url;
  }
}
