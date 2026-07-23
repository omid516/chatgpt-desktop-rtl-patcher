'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

function exists(target) {
  try { fs.accessSync(target); return true; } catch { return false; }
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytes;
    while ((bytes = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytes));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function walk(root, predicate = () => true) {
  const results = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(absolute);
      else if (entry.isFile() && predicate(absolute)) results.push(absolute);
    }
  }
  return results;
}

function backupRoot() {
  return path.join(os.homedir(), 'Library', 'Application Support',
    'chatgpt-desktop-rtl-patcher', 'backups');
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function formatBytes(bytes) {
  const units = ['B', 'KiB', 'MiB', 'GiB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${value.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

function removeIfExists(target) {
  if (exists(target)) fs.rmSync(target, { recursive: true, force: true });
}

module.exports = { exists, sha256, walk, backupRoot, timestamp, formatBytes, removeIfExists };
