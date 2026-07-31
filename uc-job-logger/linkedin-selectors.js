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
  const titleEl  = document.querySelector('h1');
  let   jobTitle = (titleEl?.textContent || '').trim();

  // The company name is normally rendered as a link to /company/... near the title.
  const companyLink = document.querySelector('a[href*="/company/"]');
  let   company      = (companyLink?.textContent || '').trim();

  // Fallback: the tab title is formatted "Company hiring Job Title in Location | LinkedIn".
  if (!company || !jobTitle) {
    const match = document.title.match(/^(.*?)\s+hiring\s+(.*?)\s+in\s+/i);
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
