/**
 * DrillRig — copy the nightly encrypted database backup from GitHub to Google Drive.
 *
 * Runs in the owner's own Google account (script.google.com), every morning: finds the newest
 * "drillrig-db-<date>" artifact of the "Daily database backup" workflow, downloads it and saves it in
 * the Drive folder "DrillRig backups". Keeps the last 60; older ones go to the Drive bin.
 * The file is still encrypted (AES-256); it opens only with BACKUP_PASSPHRASE.
 *
 * Set up once:
 *  1. script.google.com → New project → paste this file → Save.
 *  2. GitHub → Settings → Developer settings → Fine-grained tokens → Generate:
 *     repository maniraja5599/borewell-management only, permission "Actions: Read-only", 1 year.
 *  3. In the script: Project settings (⚙) → Script properties → add GITHUB_TOKEN = that token.
 *  4. Run "backupNow" once (allow the Drive + external request permissions) → check the folder.
 *  5. Run "installDailyTrigger" once → it then runs every day 6–7 AM.
 */
const REPO = 'maniraja5599/borewell-management';
const PREFIX = 'drillrig-db-';
const FOLDER = 'DrillRig backups';
const KEEP = 60;

function backupNow() {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Add GITHUB_TOKEN in Project settings → Script properties');
  const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

  const list = JSON.parse(UrlFetchApp.fetch(
    'https://api.github.com/repos/' + REPO + '/actions/artifacts?per_page=30', { headers: head }).getContentText());
  const arts = (list.artifacts || [])
    .filter(function (a) { return a.name.indexOf(PREFIX) === 0 && !a.expired; })
    .sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
  if (!arts.length) throw new Error('No backup found on GitHub yet');
  const art = arts[0];

  const folder = getFolder_();
  const name = art.name + '.zip';
  if (folder.getFilesByName(name).hasNext()) { Logger.log('Already saved: ' + name); return; }

  // GitHub answers with a short-lived download link; follow it ourselves (no token on that request).
  const r = UrlFetchApp.fetch(art.archive_download_url, { headers: head, followRedirects: false, muteHttpExceptions: true });
  const loc = r.getHeaders()['Location'] || r.getHeaders()['location'];
  const blob = loc ? UrlFetchApp.fetch(loc).getBlob() : r.getBlob();
  if (!blob.getBytes().length) throw new Error('Empty download for ' + art.name);
  folder.createFile(blob.setName(name));
  Logger.log('Saved ' + name + ' (' + Math.round(blob.getBytes().length / 1024) + ' KB)');

  // Keep the newest KEEP files.
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(PREFIX) === 0) files.push(f); }
  files.sort(function (a, b) { return b.getName().localeCompare(a.getName()); });
  files.slice(KEEP).forEach(function (f) { f.setTrashed(true); });
}

function getFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}

function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(t);
  });
  // GitHub makes the backup at ~2:30 AM IST; copy it in the morning.
  ScriptApp.newTrigger('backupNow').timeBased().everyDays(1).atHour(6).inTimezone('Asia/Kolkata').create();
  Logger.log('Daily copy set for 6–7 AM');
}
