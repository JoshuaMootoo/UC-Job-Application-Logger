// ─── Add-job-from-LinkedIn/Indeed/Reed popup ─────────────────────────────────
// Lets you paste a LinkedIn, Indeed or Reed job link from anywhere (not just while
// browsing that site) and log it to the sheet. Fetching the URL directly
// would get blocked/redirected instead of returning the real posting, so
// "Fetch" asks background.js to open the link in a hidden tab (using your
// real session/cookies) and read the rendered page instead.

const linkInput     = document.getElementById('link-input');
const fetchBtn      = document.getElementById('fetch-btn');
const fields        = document.getElementById('fields');
const employerInput = document.getElementById('employer-input');
const jobTitleInput = document.getElementById('jobtitle-input');
const saveBtn       = document.getElementById('save-btn');
const statusMsg     = document.getElementById('status-msg');

let currentJobUrl    = '';
let currentDatePosted = '';

fetchBtn.addEventListener('click', async () => {
  const url  = linkInput.value.trim();
  const site = detectSite(url);
  if (!site) {
    setStatus('Paste a LinkedIn, Indeed or reed.co.uk job link', true);
    return;
  }

  fetchBtn.disabled = true;
  setStatus('Opening job page…');
  try {
    const info = await scrapeJobPage(url, site);
    currentJobUrl      = info.jobUrl || url;
    currentDatePosted  = info.datePosted || '';
    employerInput.value = info.company  || '';
    jobTitleInput.value = info.jobTitle || '';
    fields.classList.remove('hidden');
    setStatus(info.company || info.jobTitle ? 'Review and save' : 'Could not auto-detect — fill in manually');
  } catch (err) {
    currentJobUrl     = url;
    currentDatePosted = '';
    fields.classList.remove('hidden');
    setStatus(`${err.message} — fill in manually`, true);
  } finally {
    fetchBtn.disabled = false;
  }
});

saveBtn.addEventListener('click', async () => {
  const employer = employerInput.value.trim();
  const jobTitle = jobTitleInput.value.trim();
  if (!employer && !jobTitle) {
    setStatus('Enter a company or job title', true);
    return;
  }

  saveBtn.disabled = true;
  setStatus('Saving…');
  try {
    await appendApplicationRow(employer, jobTitle, currentJobUrl, currentDatePosted);
    setStatus('Added to sheet ✓');
    linkInput.value = '';
    employerInput.value = '';
    jobTitleInput.value = '';
    currentJobUrl     = '';
    currentDatePosted = '';
    fields.classList.add('hidden');
  } catch (err) {
    setStatus(`Save failed: ${err.message}`, true);
  } finally {
    saveBtn.disabled = false;
  }
});

// Identifies which site a pasted URL belongs to, so the right extraction
// logic gets injected into the background tab. Returns null if none match.
function detectSite(url) {
  try {
    const u = new URL(url);
    if (/(^|\.)linkedin\.com$/.test(u.hostname) && u.pathname.includes('/jobs/')) {
      return { selectorsFile: 'linkedin-selectors.js', extractFnName: 'extractLinkedInJobInfo' };
    }
    if (/(^|\.)indeed\.com$/.test(u.hostname) && (u.pathname.includes('/viewjob') || u.pathname.includes('/jobs'))) {
      return { selectorsFile: 'indeed-selectors.js', extractFnName: 'extractIndeedJobInfo' };
    }
    if (/(^|\.)reed\.co\.uk$/.test(u.hostname) && /^\/jobs\/[^/]+\/\d+/.test(u.pathname)) {
      return { selectorsFile: 'reed-selectors.js', extractFnName: 'extractReedJobInfo' };
    }
    return null;
  } catch {
    return null;
  }
}

// Delegates to background.js, which opens the URL in a hidden tab (so it
// loads with the user's real session) and reads the rendered page.
function scrapeJobPage(url, { selectorsFile, extractFnName }) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: 'scrapeJobPage', url, selectorsFile, extractFnName }, response => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response.info);
      }
    });
  });
}

function setStatus(message, isError = false) {
  statusMsg.textContent = message;
  statusMsg.classList.toggle('error', isError);
}
