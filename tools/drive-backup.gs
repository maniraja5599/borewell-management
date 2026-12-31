/**
 * DrillRig — copy the nightly encrypted database backup from GitHub to Google Drive.
 *
 * Runs in the owner's own Google account (script.google.com), every morning: finds the
 * "drillrig-db-<date>" artifacts of the "Daily database backup" workflow and saves every day that is
 * not yet in the Drive folder "DrillRig backups" (so a missed morning comes the next day by itself).
 * Keeps the last 60; older ones go to the Drive bin.
 * The file is still encrypted (AES-256); it opens only with BACKUP_PASSPHRASE.
 *
 * Set up once:
 *  1. script.google.com → New project → paste this file → Save.
 *  2. GitHub → Settings → Developer settings → Fine-grained tokens → Generate:
 *     repository maniraja5599/borewell-management only, permission "Actions: Read-only", 1 year.
 *  3. In the script: Project settings (⚙) → Script properties → add GITHUB_TOKEN = that token.
 *  4. Run "backupNow" once (allow the Drive + external request permissions) → check the folder.
 *  5. Run "installDailyTrigger" once → it then runs every day 9–10 AM.
 */
const REPO = 'maniraja5599/borewell-management';
const PREFIX = 'drillrig-db-';
const FOLDER = 'DrillRig backups';
const KEEP = 60;

function backupNow() {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Add GITHUB_TOKEN in Project settings → Script properties');
  const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

  const list = JSON.parse(fetch_(
    'https://api.github.com/repos/' + REPO + '/actions/artifacts?per_page=100', { headers: head }).getContentText());
  const seen = {};
  const arts = (list.artifacts || [])
    .filter(function (a) { return a.name.indexOf(PREFIX) === 0 && !a.expired; })
    .sort(function (a, b) { return b.created_at.localeCompare(a.created_at); })
    // Run twice on one day: only the newest of that day.
    .filter(function (a) { if (seen[a.name]) return false; seen[a.name] = true; return true; });
  if (!arts.length) throw new Error('No backup found on GitHub yet');

  const folder = getFolder_();
  const missing = arts.filter(function (a) { return !folder.getFilesByName(a.name + '.zip').hasNext(); });
  if (!missing.length) { Logger.log('Already saved: ' + arts[0].name + '.zip'); return; }
  // Newest first: if the time runs out, the most useful one is already safe.
  missing.forEach(function (art) { saveOne_(art, folder, head); });

  // Keep the newest KEEP files.
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(PREFIX) === 0) files.push(f); }
  files.sort(function (a, b) { return b.getName().localeCompare(a.getName()); });
  files.slice(KEEP).forEach(function (f) { f.setTrashed(true); });
}

function saveOne_(art, folder, head) {
  // GitHub answers with a short-lived download link; follow it ourselves (no token on that request).
  const r = fetch_(art.archive_download_url, { headers: head, followRedirects: false });
  const loc = r.getHeaders()['Location'] || r.getHeaders()['location'];
  const blob = loc ? fetch_(loc, {}).getBlob() : r.getBlob();
  const size = blob.getBytes().length;
  if (!size) throw new Error('Empty download for ' + art.name);
  folder.createFile(blob.setName(art.name + '.zip'));
  Logger.log('Saved ' + art.name + '.zip (' + Math.round(size / 1024) + ' KB)');
}

/** Google sometimes cannot reach GitHub for a minute ("Address unavailable", 31 Dec 2026): try 4 times. */
function fetch_(url, opts) {
  const o = { muteHttpExceptions: true };
  Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
  let last;
  for (let n = 0; n < 4; n++) {
    if (n) Utilities.sleep(n * 15000);
    try {
      const r = UrlFetchApp.fetch(url, o);
      const code = r.getResponseCode();
      if (code < 400) return r;
      last = new Error('GitHub answered ' + code);
      if (code === 401 || code === 404) break; // token ended or no right: trying again does not help
    } catch (e) { last = e; }
  }
  throw last;
}

function getFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}

function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(t);
  });
  // GitHub's backup is ready between 6 and 8 AM IST (its timer runs late); copy it after that.
  ScriptApp.newTrigger('backupNow').timeBased().everyDays(1).atHour(9).inTimezone('Asia/Kolkata').create();
  Logger.log('Daily copy set for 9–10 AM');
}
