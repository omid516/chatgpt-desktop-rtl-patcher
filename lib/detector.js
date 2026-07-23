'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const plist = require('plist');
const { exists } = require('./utils');
const macos = require('./macos');

function resolveApp(customPath) {
  const candidates = customPath
    ? [path.resolve(customPath)]
    : ['/Applications/ChatGPT.app', path.join(os.homedir(), 'Applications', 'ChatGPT.app')];
  const appPath = candidates.find(exists);
  if (!appPath) throw new Error(`ChatGPT.app not found. Checked: ${candidates.join(', ')}`);
  const resourcesPath = path.join(appPath, 'Contents', 'Resources');
  const asarPath = path.join(resourcesPath, 'app.asar');
  const plistPath = path.join(appPath, 'Contents', 'Info.plist');
  for (const [label, target] of [['Resources directory', resourcesPath], ['app.asar', asarPath], ['Info.plist', plistPath]]) {
    if (!exists(target)) throw new Error(`${label} not found: ${target}`);
  }
  const info = plist.parse(fs.readFileSync(plistPath, 'utf8'));
  return {
    appPath, resourcesPath, asarPath, plistPath, info,
    version: info.CFBundleShortVersionString || info.CFBundleVersion || 'unknown',
    asarSize: fs.statSync(asarPath).size,
    running: macos.isChatGPTRunning(appPath),
    writable: macos.canWrite(asarPath) && macos.canWrite(plistPath),
    freeBytes: macos.freeDiskBytes(resourcesPath)
  };
}

module.exports = { resolveApp };
