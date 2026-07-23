'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const plist = require('plist');
const asar = require('./asar');
const macos = require('./macos');
const { createBackup } = require('./backup');
const { inject } = require('./injector');
const { MARKER } = require('../patches/rtl');
const { sha256, walk, removeIfExists } = require('./utils');

function updateAsarIntegrity(info, newHash) {
  const integrity = info.ElectronAsarIntegrity;
  if (!integrity || typeof integrity !== 'object') return false;
  const entry = integrity['Resources/app.asar'] || integrity['app.asar'];
  if (!entry || typeof entry !== 'object') return false;
  entry.algorithm = 'SHA256';
  entry.hash = newHash;
  return true;
}

async function patch(app) {
  if (app.running) throw new Error('ChatGPT is running. Quit it completely before patching.');
  if (!app.writable) throw new Error('ChatGPT.app is not writable. This tool will not invoke sudo automatically.');
  const required = Math.max(app.asarSize * 4, 1024 * 1024 * 500);
  if (app.freeBytes < required) throw new Error(`Insufficient disk space: need about ${Math.ceil(required / 1024 / 1024)} MiB`);
  const backup = createBackup(app);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-rtl-patch-'));
  const extracted = path.join(temp, 'extracted');
  const patched = path.join(app.resourcesPath, 'app.asar.patched');
  let replacementStarted = false;
  try {
    fs.mkdirSync(extracted);
    asar.extract(app.asarPath, extracted);
    const injection = inject(extracted);
    if (injection.alreadyPatched) throw new Error('This app already contains the RTL patch');
    await asar.pack(extracted, patched);
    const entries = asar.list(patched);
    if (!entries.length || fs.statSync(patched).size < 1024) throw new Error('Patched ASAR has an invalid size or file list');
    const verificationDir = path.join(temp, 'verification');
    fs.mkdirSync(verificationDir);
    asar.extract(patched, verificationDir);
    const files = walk(verificationDir);
    const markerFound = files.some(file => /\.(css|js)$/.test(file) && fs.readFileSync(file, 'utf8').includes(MARKER));
    if (!markerFound) throw new Error('Patch marker missing from rebuilt ASAR');
    for (const font of injection.fonts) {
      if (!fs.existsSync(path.join(verificationDir, font))) throw new Error(`Font missing from rebuilt ASAR: ${font}`);
    }
    const newHash = sha256(patched);
    const info = plist.parse(fs.readFileSync(app.plistPath, 'utf8'));
    const integrityUpdated = updateAsarIntegrity(info, newHash);
    replacementStarted = true;
    fs.renameSync(patched, app.asarPath);
    if (integrityUpdated) fs.writeFileSync(app.plistPath, plist.build(info));
    macos.codesign(app.appPath);
    const signature = macos.verifySignature(app.appPath);
    if (!signature.ok) throw new Error(`Signature verification failed: ${signature.message}`);
    return { backup: backup.directory, injection, newHash, integrityUpdated };
  } catch (error) {
    if (replacementStarted) {
      fs.copyFileSync(path.join(backup.directory, 'app.asar'), app.asarPath);
      fs.copyFileSync(path.join(backup.directory, 'Info.plist'), app.plistPath);
      try { macos.codesign(app.appPath); } catch (signError) {
        error.message += `; rollback signing also failed: ${signError.message}`;
      }
    }
    throw error;
  } finally {
    removeIfExists(patched);
    removeIfExists(temp);
  }
}

module.exports = { patch, updateAsarIntegrity };
