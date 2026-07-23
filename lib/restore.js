'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { backupRoot, sha256, exists } = require('./utils');
const { verifyBackup } = require('./backup');
const macos = require('./macos');

function latestBackup() {
  const root = backupRoot();
  if (!exists(root)) throw new Error('No backup directory exists');
  const entries = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && exists(path.join(root, entry.name, 'manifest.json')))
    .map(entry => path.join(root, entry.name)).sort().reverse();
  if (!entries.length) throw new Error('No valid backup candidates found');
  return entries[0];
}

function restore(app, requestedBackup) {
  if (app.running) throw new Error('ChatGPT is running. Quit it completely before restore.');
  if (!app.writable) throw new Error(`Application is not writable. Restore with an administrator-owned workflow; this tool never runs sudo automatically.`);
  const directory = requestedBackup ? path.resolve(requestedBackup) : latestBackup();
  const manifest = verifyBackup(directory);
  if (path.resolve(manifest.appPath) !== path.resolve(app.appPath)) throw new Error('Backup belongs to a different application path');
  const asarSource = path.join(directory, 'app.asar');
  const plistSource = path.join(directory, 'Info.plist');
  const currentAsar = `${app.asarPath}.rtl-restore-current`;
  const currentPlist = `${app.plistPath}.rtl-restore-current`;
  fs.copyFileSync(app.asarPath, currentAsar, fs.constants.COPYFILE_EXCL);
  fs.copyFileSync(app.plistPath, currentPlist, fs.constants.COPYFILE_EXCL);
  try {
    fs.copyFileSync(asarSource, app.asarPath);
    fs.copyFileSync(plistSource, app.plistPath);
    if (sha256(app.asarPath) !== manifest.original.appAsarSha256 ||
        sha256(app.plistPath) !== manifest.original.infoPlistSha256) throw new Error('Restore checksum verification failed');
    macos.codesign(app.appPath);
    const signature = macos.verifySignature(app.appPath);
    if (!signature.ok) throw new Error(`Restored app signature verification failed: ${signature.message}`);
    return { directory, manifest };
  } catch (error) {
    fs.copyFileSync(currentAsar, app.asarPath);
    fs.copyFileSync(currentPlist, app.plistPath);
    try { macos.codesign(app.appPath); } catch (signError) {
      error.message += `; restore rollback signing also failed: ${signError.message}`;
    }
    throw error;
  } finally {
    fs.rmSync(currentAsar, { force: true });
    fs.rmSync(currentPlist, { force: true });
  }
}

module.exports = { latestBackup, restore };
