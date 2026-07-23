'use strict';

const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

function run(command, args) {
  return spawnSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function isChatGPTRunning(appPath) {
  const result = run('/usr/bin/pgrep', ['-f', `${appPath}/Contents/MacOS/`]);
  if (result.status === 0) return true;
  const fallback = run('/usr/bin/pgrep', ['-x', 'ChatGPT']);
  return fallback.status === 0;
}

function freeDiskBytes(targetPath) {
  const result = run('/bin/df', ['-Pk', targetPath]);
  if (result.status !== 0) throw new Error(`df failed: ${result.stderr.trim()}`);
  const lines = result.stdout.trim().split('\n');
  const fields = lines[lines.length - 1].trim().split(/\s+/);
  return Number(fields[3]) * 1024;
}

function canWrite(file) {
  try {
    fs.accessSync(file, fs.constants.W_OK);
    fs.accessSync(require('node:path').dirname(file), fs.constants.W_OK);
    return true;
  } catch { return false; }
}

function codesign(appPath) {
  const result = run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', appPath]);
  if (result.status !== 0) throw new Error(`codesign failed: ${result.stderr.trim()}`);
}

function verifySignature(appPath) {
  const result = run('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  return { ok: result.status === 0, message: (result.stderr || result.stdout).trim() };
}

module.exports = { isChatGPTRunning, freeDiskBytes, canWrite, codesign, verifySignature };
