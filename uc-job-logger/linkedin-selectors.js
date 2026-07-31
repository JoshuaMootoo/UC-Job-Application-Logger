// ─── LinkedIn Job Page Extraction ─────────────────────────────────────────
// Reads the job title, company and canonical URL straight out of a rendered
// LinkedIn job page (linkedin.com/jobs/view/...). Used two ways:
//   1. Loaded directly as a content script alongside linkedin-content.js,
//      which calls extractLinkedInJobInfo() on the page you're viewing.
//   2. Injected on demand by background.js into a hidden background tab when
//      you paste a link into the popup, so the parsing logic only lives here
//      once instead of being duplicated in both flows.
//
// LinkedIn's current job page layout doesn't use a real <h1> for the title —
// it's a plain <p> with only auto-generated/hashed class names, so there's
// no stable class or tag to select it by directly. If extraction starts
// coming back empty, open a /jobs/view/ page, inspect the job title element
// and the company link near it in DevTools, and update the logic below.

function extractLinkedInJobInfo() {
  // The company name is normally rendered as a link to /company/... near the title.
  const companyLink = document.querySelector('a[href*="/company/"]');
  let   company      = (companyLink?.textContent || '').trim();

  let jobTitle = '';

  // Try 1: some LinkedIn layouts still use a real <h1> for the title,
  // somewhere in the same "top card" section as the company link.
  let node = companyLink?.parentElement;
  for (let i = 0; i < 10 && node && !jobTitle; i++) {
    jobTitle = (node.querySelector('h1')?.textContent || '').trim();
    node = node.parentElement;
  }

  // Try 2: the current layout has no heading tag at all — the title is a
  // plain <p> immediately before the "<location> · <posted> · <n> applicants"
  // line. That line's wording is stable even though its classes aren't, so
  // find it by text and take the paragraph right before it.
  if (!jobTitle) {
    let scope = companyLink?.parentElement;
    let metaP = null;
    for (let i = 0; i < 10 && scope && !metaP; i++) {
      metaP = Array.from(scope.querySelectorAll('p'))
        .find(p => /\bago\b/i.test(p.textContent) && /applicant/i.test(p.textContent));
      if (!metaP) scope = scope.parentElement;
    }
    if (metaP) {
      const paragraphs = Array.from(scope.querySelectorAll('p'));
      const idx = paragraphs.indexOf(metaP);
      if (idx > 0) jobTitle = paragraphs[idx - 1].textContent.trim();
    }
  }

  // Try 3: the page's first <h1>, whatever that turns out to be.
  if (!jobTitle) {
    jobTitle = (document.querySelector('h1')?.textContent || '').trim();
  }

  // Try 4: parse the tab title if either field is still missing. LinkedIn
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
