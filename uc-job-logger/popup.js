// ─── Add-job-from-LinkedIn popup ───────────────────────────────────────────
// Lets you paste a LinkedIn job link from anywhere (not just while browsing
// LinkedIn) and log it to the sheet. Fetching the URL directly would get
// redirected to a generic LinkedIn search page instead of the real posting,
// so "Fetch" asks background.js to open the link in a hidden tab (using your
// real logged-in session) and read the rendered page instead.

const linkInput     = document.getElementById('link-input');
const fetchBtn      = document.getElementById('fetch-btn');
const fields        = document.getElementById('fields');
const employerInput = document.getElementById('employer-input');
const jobTitleInput = document.getElementById('jobtitle-input');
const saveBtn       = document.getElementById('save-btn');
const statusMsg     = document.getElementById('status-msg');

let currentJobUrl = '';

fetchBtn.addEventListener('click', async () => {
  const url = linkInput.value.trim();
  if (!isLinkedInJobUrl(url)) {
    setStatus('Paste a linkedin.com/jobs/... link', true);
    return;
  }

  fetchBtn.disabled = true;
  setStatus('Opening job page…');
  try {
    const info = await scrapeLinkedInJob(url);
    currentJobUrl = info.jobUrl || url;
    employerInput.value = info.company  || '';
    jobTitleInput.value = info.jobTitle || '';
    fields.classList.remove('hidden');
    setStatus(info.company || info.jobTitle ? 'Review and save' : 'Could not auto-detect — fill in manually');
  } catch (err) {
    currentJobUrl = url;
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
    await appendApplicationRow(employer, jobTitle, currentJobUrl);
    setStatus('Added to sheet ✓');
    linkInput.value = '';
    employerInput.value = '';
    jobTitleInput.value = '';
    currentJobUrl = '';
    fields.classList.add('hidden');
  } catch (err) {
    setStatus(`Save failed: ${err.message}`, true);
  } finally {
    saveBtn.disabled = false;
  }
});

function isLinkedInJobUrl(url) {
  try {
    const u = new URL(url);
    return /(^|\.)linkedin\.com$/.test(u.hostname) && u.pathname.includes('/jobs/');
  } catch {
    return false;
  }
}

// Delegates to background.js, which opens the URL in a hidden tab (so it
// loads with the user's real LinkedIn session) and reads the rendered page.
function scrapeLinkedInJob(url) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: 'scrapeLinkedInJob', url }, response => {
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
