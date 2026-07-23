#!/usr/bin/env node
'use strict';

const readline = require('node:readline');
const { resolveApp } = require('./lib/detector');
const { inspect } = require('./lib/inspector');
const { patch } = require('./lib/patcher');
const { restore } = require('./lib/restore');
const { formatBytes } = require('./lib/utils');
const log = require('./lib/logger');

function parseArgs(argv) {
  const options = { yes: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (['--check', '--dry-run', '--patch', '--restore'].includes(arg)) options.action = arg.slice(2);
    else if (arg === '--yes') options.yes = true;
    else if (arg === '--app' || arg === '--backup') {
      if (!argv[i + 1]) throw new Error(`${arg} requires a path`);
      options[arg.slice(2)] = argv[++i];
    } else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function usage() {
  console.log(`Usage:
  node index.js --check [--app "/path/ChatGPT.app"]
  node index.js --dry-run [--app "/path/ChatGPT.app"]
  node index.js --patch [--yes] [--app "/path/ChatGPT.app"]
  node index.js --restore [--backup "/path/to/backup"] [--app "/path/ChatGPT.app"]`);
}

function confirm(question) {
  if (!process.stdin.isTTY) return Promise.resolve(false);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(`${question} [y/N] `, answer => {
    rl.close();
    resolve(/^y(es)?$/i.test(answer.trim()));
  }));
}

function report(app, details) {
  const required = Math.max(app.asarSize * 4, 500 * 1024 * 1024);
  log.field('Application', app.appPath);
  log.field('Resources', app.resourcesPath);
  log.field('ASAR', app.asarPath);
  log.field('Version', app.version);
  log.field('ASAR size', formatBytes(app.asarSize));
  log.field('JavaScript files', details.jsCount);
  log.field('CSS files', details.cssCount);
  log.field('Previous patch', details.patchPresent ? 'yes' : 'no');
  log.field('CSS candidates', details.cssCandidates.join(', ') || 'none');
  log.field('JS fallback candidates', details.jsCandidates.join(', ') || 'none');
  log.field('Estimated free space needed', formatBytes(required));
  log.field('Available space', formatBytes(app.freeBytes));
  log.field('ChatGPT running', app.running ? 'yes' : 'no');
  log.field('Writable', app.writable ? 'yes' : 'no');
  if (!app.writable) {
    log.warn('No files will be changed. Prefer copying ChatGPT.app to ~/Applications and pass that path with --app.');
    log.warn(`If you intentionally want to change ownership in place, review and run manually: sudo chown -R "$(id -un)":staff "${app.appPath}"`);
  }
  const possible = !app.running && app.writable && app.freeBytes >= required && !details.patchPresent &&
    (details.cssCandidates.length > 0 || details.jsCandidates.length > 0);
  log.field('Patch possible now', possible ? 'yes' : 'no');
  return possible;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.action) { usage(); return options.help ? 0 : 1; }
  const app = resolveApp(options.app);
  if (options.action === 'check' || options.action === 'dry-run') {
    log.info(options.action === 'dry-run' ? 'Performing read-only dry run…' : 'Checking installation…');
    const details = inspect(app);
    const possible = report(app, details);
    return possible ? 0 : 2;
  }
  if (options.action === 'patch') {
    log.warn('ChatGPT Desktop will be modified and its official signature replaced by a local ad-hoc signature.');
    log.warn('A ChatGPT update may remove the patch. A versioned backup will be created first.');
    if (!options.yes && !(await confirm('Continue with patching?'))) {
      log.info('Cancelled; no files were changed.');
      return 0;
    }
    const result = await patch(app);
    log.ok(`Patch complete. Backup: ${result.backup}`);
    log.field('Changed files', result.injection.changed.join(', '));
    log.field('ASAR SHA256', result.newHash);
    log.field('ElectronAsarIntegrity updated', result.integrityUpdated ? 'yes' : 'not present');
    return 0;
  }
  if (options.action === 'restore') {
    const result = restore(app, options.backup);
    log.ok(`Restored and verified backup: ${result.directory}`);
    return 0;
  }
  return 1;
}

main().then(code => { process.exitCode = code; }).catch(error => {
  log.error(error.message);
  process.exitCode = 1;
});
