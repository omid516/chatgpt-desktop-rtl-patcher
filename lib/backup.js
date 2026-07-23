'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { backupRoot, timestamp, sha256 } = require('./utils');
const pkg = require('../package.json');

function createBackup(app, options = {}) {
  const root = options.root || backupRoot();
  fs.mkdirSync(root, { recursive: true });
  const directory = path.join(root, timestamp());
  fs.mkdirSync(directory, { recursive: false });
  const files = [
    { name: 'app.asar', source: app.asarPath },
    { name: 'Info.plist', source: app.plistPath }
  ];
  for (const file of files) fs.copyFileSync(file.source, path.join(directory, file.name), fs.constants.COPYFILE_EXCL);
  const manifest = {
    createdAt: new Date().toISOString(),
    appPath: app.appPath,
    chatgptVersion: app.version,
    patcherVersion: pkg.version,
    original: {
      appAsarSha256: sha256(app.asarPath),
      infoPlistSha256: sha256(app.plistPath)
    },
    files: files.map(file => file.name)
  };
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n',
    { encoding: 'utf8', flag: 'wx' });
  verifyBackup(directory);
  return { directory, manifest };
}

function verifyBackup(directory) {
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (sha256(path.join(directory, 'app.asar')) !== manifest.original.appAsarSha256) throw new Error('Backup app.asar checksum mismatch');
  if (sha256(path.join(directory, 'Info.plist')) !== manifest.original.infoPlistSha256) throw new Error('Backup Info.plist checksum mismatch');
  return manifest;
}

module.exports = { createBackup, verifyBackup };
