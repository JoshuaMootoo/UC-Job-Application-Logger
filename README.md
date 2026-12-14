# UC Job Application Logger

A Chrome extension that reads your job applications from a Google Sheet and
injects a floating panel into Universal Credit journal pages so you can
copy field values or auto-fill the journal entry form with one click. It also
lets you log a job straight from LinkedIn, Indeed or Reed — either with a button
while you're viewing the listing, or by pasting a link into the toolbar popup.

---

## File structure

```
uc-job-logger/
├── manifest.json         Chrome extension manifest (MV3)
├── config.js             Your Sheet ID, API key and Apps Script URL
├── selectors.js           UC form field IDs (update if the form changes)
├── content.js             Injected into UC pages — panel logic and auto-fill
├── panel.html             UC floating panel markup (loaded into a shadow DOM)
├── panel.css              UC panel styles (scoped inside the shadow DOM)
├── linkedin-selectors.js  Reads job title/company/URL off a rendered LinkedIn job page
├── linkedin-content.js    Injected into LinkedIn job pages — "Add to Job Logger" button
├── linkedin-panel.html    LinkedIn button markup (loaded into a shadow DOM)
├── linkedin-panel.css     LinkedIn button styles (scoped inside the shadow DOM)
├── indeed-selectors.js    Reads job title/company/URL off a rendered Indeed job page
├── indeed-content.js      Injected into Indeed job pages — "Add to Job Logger" button
├── indeed-panel.html      Indeed button markup (loaded into a shadow DOM)
├── indeed-panel.css       Indeed button styles (scoped inside the shadow DOM)
├── reed-selectors.js      Reads job details off a Reed job page or search-result card
├── reed-content.js        Injected into Reed pages — "Add to Job Logger" buttons
├── reed-panel.html        Reed button markup (loaded into a shadow DOM)
├── reed-panel.css         Reed button styles (scoped inside the shadow DOM)
├── popup.html             Toolbar popup — paste a LinkedIn, Indeed or Reed link from anywhere
├── popup.js               Popup logic — triggers the background-tab scrape and saves
├── popup.css              Popup styles
├── background.js          Service worker — writes to Sheets and scrapes pasted links
├── sheets.js              Google Sheets API v4 helper (fetch + write + append)
├── apps-script.js         Paste into your Sheet's Apps Script — writes/appends rows
└── icons/                 Extension icons at 16 / 48 / 128 px
```

---

## Setup

### 1. Get a Google Sheets API key

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (or select an existing one).
3. In the left sidebar, go to **APIs & Services → Library**.
4. Search for **Google Sheets API** and click **Enable**.
5. Go to **APIs & Services → Credentials** and click **Create Credentials → API key**.
6. Copy the generated key.
7. *(Optional but recommended)* Click the key, then under **API restrictions**
   restrict it to **Google Sheets API** only, and under **Application restrictions**
   add your Chrome extension ID once you know it.

### 2. Make your Google Sheet publicly readable

1. Open your Google Sheet.
2. Click **Share** (top-right).
3. Under **General access**, change **Restricted** to **Anyone with the link**.
4. Set the role to **Viewer**.
5. Click **Done**.

No OAuth flow is required — the API key plus the public sheet is enough.

### 3. Configure the extension

Open `uc-job-logger/config.js` and replace the two placeholder values:

```js
const SHEET_ID = 'YOUR_SHEET_ID_HERE';  // ← the long ID in your sheet URL
const API_KEY  = 'YOUR_API_KEY_HERE';   // ← the key from step 1
```

Your Sheet ID is the string between `/d/` and `/edit` in the sheet URL:

```
https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms/edit
                                        ↑ this part is the Sheet ID ↑
```

If your data is on a tab other than the default **Sheet1**, also update:

```js
const SHEET_TAB = 'Sheet1';  // ← change to your actual tab name
```

### 4. Google Sheet column layout

The extension expects columns in this exact order:

| Column | Content | Example |
|--------|---------|---------|
| A | Date Applied | `21/04/2026` |
| B | Employer or Agency | `Acme Ltd` |
| C | Job Title | `Software Engineer` |
| D | Job URL | `https://example.com/job/123` |
| E | Status (Applied / Successful / Unsuccessful) | `Applied` |
| F | Added To UC Site (`TRUE` once auto-filled and submitted) | `TRUE` |
| G | Outcome Updated (`TRUE` once Successful/Unsuccessful is set on the UC site) | `TRUE` |
| H | Date Posted — when the listing was posted; informational only, never read by the UC auto-fill | `1 week ago` |

Row 1 should be a header row — it is skipped automatically.

Rows added via the LinkedIn/Indeed/Reed button/popup set column A to the date you
added the listing — edit it later if the date you actually apply differs.
Column H is filled in automatically for LinkedIn (parsed from the listing's
"posted X ago" text) and Reed (the exact date, e.g. `10/12/2026`, from a job
page; the "1 hr ago" text when added from a search-results card). Indeed
doesn't support this yet, so it's left blank there.

### 5. Load the extension in Chrome

1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked**.
4. Select the `uc-job-logger/` folder (the one that contains `manifest.json`).
5. The extension will appear in your extensions list. Pin it to the toolbar
   if you like (click the puzzle-piece icon → pin UC Job Logger).

---

## Using the extension

1. Navigate to any page on `*.universal-credit.service.gov.uk`.
2. A **Job Logger** panel appears in the bottom-right corner.
3. The panel fetches your last 10 applications from Google Sheets.
4. For each application you can:
   - Click **Copy** next to any field to copy just that value to your clipboard.
   - Click **Auto-fill form** to populate all UC journal fields at once.
5. Click the **−** button to collapse the panel; it remembers the state.
6. Click **↻** to re-fetch the sheet (useful after you add a new row).

---

## Adding a job from LinkedIn, Indeed or Reed

There are two ways to log a job you found on LinkedIn, Indeed or Reed — a new row
is appended with today's date, the company, job title and link (plus, for
LinkedIn, when the listing was posted — see column H above).

**While viewing the listing:**

1. Open any `linkedin.com/jobs/view/...` page, a LinkedIn job search page
   (`linkedin.com/jobs/search/...` or `.../search-results/...`), or a
   `uk.indeed.com/viewjob...` page, or a `reed.co.uk/jobs/<title>/<id>` page.
2. A **+ Add to Job Logger** button appears inline, right next to the company name.
3. Click it — it reads the job title/company straight off the page and adds
   a row to your sheet. The button flips to **✓ Added**; it resets
   automatically if you click through to a different listing.

On Reed search results (`reed.co.uk/jobs/...-jobs-in-...`) every result card
gets its own button next to the company name, so you can log a job without
opening it.

On the LinkedIn/Indeed search-results split view (a results list next to a
job detail pane), the button reads whichever job is currently open in the
detail pane, not the list.

**From anywhere, by pasting a link:**

1. Click the extension's icon in the toolbar.
2. Paste a LinkedIn, Indeed or Reed job URL and click **Fetch**.
3. The extension briefly opens the link in a background tab (using your
   real logged-in session/cookies — a plain background fetch gets
   blocked/redirected on both sites instead of returning the real posting,
   so this is the reliable way) then closes it and fills in the Company / Job
   title fields.
4. Check the fields (edit them if anything looks off) and click **Add to sheet**.

---

## Updating selectors if the UC form changes

The UC journal form field IDs are stored in `selectors.js`. If auto-fill
stops working after a GOV.UK update, follow these steps:

1. Open the UC journal entry page in Chrome.
2. Press **F12** to open DevTools.
3. Click the **inspector cursor** (top-left of DevTools, or `Ctrl+Shift+C`).
4. Click on the field that is no longer being filled.
5. In the **Elements** panel, find the `id="..."` attribute on the highlighted
   `<input>` or `<textarea>`. For example: `id="id-jobTitle"`.
6. Open `selectors.js` and update the corresponding property value
   (no leading `#`):

```js
const SELECTORS = {
  jobTitle:   'id-jobTitle',         // ← update this if it changes
  employer:   'id-employer',
  dayInput:   'id-applicationDate.day',
  monthInput: 'id-applicationDate.month',
  yearInput:  'id-applicationDate.year',
  notes:      'id-notes',
};
```

7. Go back to `chrome://extensions` and click the **reload** icon (↻) on the
   extension card, then refresh the UC page.

---

## Updating LinkedIn/Indeed extraction if it stops working

Both sites' markup changes over time, which can break the job title/company
extraction. Each site's logic lives in one file, used by both its on-page
button and the popup:

**LinkedIn (`linkedin-selectors.js`):**

1. Open a `linkedin.com/jobs/view/...` page and press **F12**.
2. Use the inspector cursor to click the job title and the company name link.
3. Compare what you see against `extractLinkedInJobInfo()` in
   `linkedin-selectors.js` — it tries an `<h1>` near the company link first,
   then falls back to the paragraph right before the "posted · applicants"
   line (LinkedIn's current layout has no heading tag for the title at all) —
   and update whichever step no longer matches. If the button picks up the
   wrong job on the search-results split view, check `findLinkedInCompanyLink()`
   in the same file — it scopes to a container matching `[class*="job-details"]`
   / `[class*="jobs-details"]` to prefer the detail pane over the results list.
   The same "posted · applicants" line is also where column H's Date Posted
   is pulled from — it picks out whichever segment of that line contains the
   word "ago", so it only needs updating if LinkedIn changes that wording.
4. Reload the extension in `chrome://extensions` and refresh the LinkedIn page.

**Indeed (`indeed-selectors.js`):**

1. Open a `uk.indeed.com/viewjob?jk=...` page and press **F12**.
2. Use the inspector cursor to click the job title and the company name.
3. Compare what you see against `extractIndeedJobInfo()` in
   `indeed-selectors.js` (currently: `[data-testid="jobsearch-JobInfoHeader-title"]`
   for the title and `[data-testid="inlineHeader-companyName"]` for the
   company) and update the selectors.
4. Reload the extension in `chrome://extensions` and refresh the Indeed page.

**Reed (`reed-selectors.js`):**

1. On a job page, `extractReedJobInfo()` reads the schema.org `JobPosting`
   JSON-LD block Reed embeds for Google Jobs (title, company, date posted),
   falling back to `<h1>` and `[data-qa="job-posted-by"] a` if it's missing.
2. On search results, `extractReedCardInfo()` reads each card's
   `a[data-qa="job-card-title"]` and `[data-qa="job-posted-by"]` line.
3. If either breaks, inspect those elements in DevTools and update the
   selectors, then reload the extension.

If you already had `apps-script.js` deployed from before the LinkedIn/Indeed
feature was added, paste the updated file back into your Sheet's Apps Script
editor and create a new deployment (**Deploy → Manage deployments → edit →
New version**) so it picks up the row-append support — otherwise "Add to
sheet" will fail.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| Panel does not appear | Extension not loaded, or wrong URL pattern | Check `chrome://extensions` → ensure enabled; confirm you are on `*.universal-credit.service.gov.uk` |
| "Sheets API returned 403" | API key wrong or sheet not public | Re-check steps 1–3 above |
| "Sheets API returned 404" | Wrong `SHEET_ID` or `SHEET_TAB` | Double-check `config.js` values |
| Auto-fill fills 0 fields | Form field IDs have changed | Follow "Updating selectors" above |
| Copied value is empty | Data missing in that sheet cell | Check the sheet row |
| LinkedIn/Indeed button/popup fields come back empty | Site markup changed, or you're not logged in to that site in this Chrome profile | Log in to the site; follow "Updating LinkedIn/Indeed extraction" above |
| Popup "Fetch" times out | The job page took too long to load, or the link isn't a job page | Re-check the URL is a `linkedin.com/jobs/view/...`, `uk.indeed.com/viewjob...` or `reed.co.uk/jobs/<title>/<id>` link and try again |
| "Add to sheet" fails after upgrading | Apps Script deployment predates the appendRow support | Redeploy `apps-script.js` — see "Updating LinkedIn/Indeed extraction" above |

---

## Permissions used

| Permission | Why |
|------------|-----|
| `storage` | Remembers whether the panel is collapsed |
| `scripting` | Lets the background worker read job details out of a background LinkedIn/Indeed tab when you paste a link into the popup |
| Host permission: `*.universal-credit.service.gov.uk` | Allows the content script to run and lets the panel read the UC page DOM for auto-fill |
| Host permission: `sheets.googleapis.com` | Allows `fetch()` calls to the Sheets API v4 |
| Host permission: `linkedin.com` | Lets the "Add to Job Logger" button run on job pages, and lets the background worker open/read a pasted link |
| Host permission: `uk.indeed.com` | Lets the "Add to Job Logger" button run on job pages, and lets the background worker open/read a pasted link |
| Host permission: `reed.co.uk` | Lets the "Add to Job Logger" buttons run on job and search pages, and lets the background worker open/read a pasted link |
