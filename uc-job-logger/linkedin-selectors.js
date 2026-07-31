// ─── LinkedIn Job Page Extraction ─────────────────────────────────────────
// Reads the job title, company and canonical URL straight out of a rendered
// LinkedIn job page (linkedin.com/jobs/view/...). Used two ways:
//   1. Loaded directly as a content script alongside linkedin-content.js,
//      which calls extractLinkedInJobInfo() on the page you're viewing.
//   2. Injected on demand by background.js into a hidden background tab when
//      you paste a link into the popup, so the parsing logic only lives here
//      once instead of being duplicated in both flows.
//
// LinkedIn's markup/class names shift over time. If extraction starts coming
// back empty, open a /jobs/view/ page, inspect the job title heading and the
// company link near it in DevTools, and update the selectors below.

function extractLinkedInJobInfo() {
  // The company name is normally rendered as a link to /company/... near the title.
  const companyLink = document.querySelector('a[href*="/company/"]');
  let   company      = (companyLink?.textContent || '').trim();

  // The job title lives in an <h1> within the same "top card" section as the
  // company link. document.querySelector('h1') alone isn't reliable — LinkedIn
  // has other (often hidden/nav) <h1> elements earlier in the page that aren't
  // the job title — so walk up from the company link to find the nearest
  // ancestor that actually contains one.
  let jobTitle = '';
  let node = companyLink?.parentElement;
  for (let i = 0; i < 8 && node && !jobTitle; i++) {
    jobTitle = (node.querySelector('h1')?.textContent || '').trim();
    node = node.parentElement;
  }
  if (!jobTitle) {
    jobTitle = (document.querySelector('h1')?.textContent || '').trim();
  }

  // Fallback: parse the tab title if either field is still missing. LinkedIn
  // has used a couple of different title formats over time.
  if (!company || !jobTitle) {
    const title = document.title;
    let match = title.match(/^(.*?)\s+hiring\s+(.*?)\s+in\s+/i);            // "Company hiring Job Title in Location | LinkedIn"
    if (!match) match = title.match(/^(.*?)\s+-\s+(.*?)\s*\|\s*LinkedIn/i); // "Job Title - Company | LinkedIn"
    if (match) {
      company  = company  || match[1].trim();
      jobTitle = jobTitle || match[2].trim();
    }
  }

  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const jobUrl    = cleanLinkedInUrl(canonical || location.href);

  return { jobTitle, company, jobUrl };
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
