'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { walk } = require('./utils');
const { MARKER, css: buildCss } = require('../patches/rtl');
const { installFont, fontCss } = require('../patches/vazirmatn');

function scoreCss(file, content) {
  let score = Math.min(content.length / 100000, 20);
  if (/assets|renderer|main|index|app/i.test(path.basename(file))) score += 20;
  if (/\.markdown|\.prose|contenteditable|data-message|--font|tailwind/i.test(content)) score += 40;
  if (/sourceMappingURL/.test(content)) score += 5;
  return score;
}

function candidateCss(root) {
  return walk(root, file => file.endsWith('.css')).map(file => {
    const content = fs.readFileSync(file, 'utf8');
    return { file, score: scoreCss(file, content), patched: content.includes(MARKER), size: content.length };
  }).sort((a, b) => b.score - a.score || b.size - a.size);
}

function candidateJs(root) {
  const evidence = /createRoot|ReactDOM|document\.documentElement|document\.head|insertCSS|webFrame/;
  return walk(root, file => file.endsWith('.js')).map(file => {
    const content = fs.readFileSync(file, 'utf8');
    const matches = content.match(new RegExp(evidence.source, 'g'));
    return { file, score: (matches || []).length, patched: content.includes(MARKER) };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score);
}

function inject(root, options = {}) {
  const fonts = installFont(root, options.fontSource);
  const cssCandidates = candidateCss(root);
  const already = cssCandidates.find(item => item.patched);
  if (already) return { changed: [], fonts: fonts.installed, alreadyPatched: true, method: 'css' };
  const target = cssCandidates[0];
  if (target) {
    const original = fs.readFileSync(target.file, 'utf8');
    let fontBase = path.relative(path.dirname(target.file), path.join(root, fonts.destinationRelative));
    fontBase = fontBase.split(path.sep).join('/');
    if (!fontBase.startsWith('.')) fontBase = `./${fontBase}`;
    const installedDirectory = path.join(root, fonts.destinationRelative);
    fs.writeFileSync(target.file, original + buildCss(fontCss(fontBase, installedDirectory)), 'utf8');
    return { changed: [path.relative(root, target.file)], fonts: fonts.installed, alreadyPatched: false, method: 'css' };
  }
  const jsTarget = candidateJs(root)[0];
  if (!jsTarget) throw new Error('No credible renderer CSS or JavaScript injection target found');
  const installedDirectory = path.join(root, fonts.destinationRelative);
  const payload = `\n/* ${MARKER} */\n(()=>{if(document.getElementById("${MARKER}"))return;const s=document.createElement("style");s.id="${MARKER}";s.textContent=${JSON.stringify(buildCss(fontCss('./rtl-patch-assets/vazirmatn', installedDirectory)))};document.head.appendChild(s)})();\n`;
  fs.appendFileSync(jsTarget.file, payload);
  return { changed: [path.relative(root, jsTarget.file)], fonts: fonts.installed, alreadyPatched: false, method: 'javascript-fallback' };
}

module.exports = { candidateCss, candidateJs, inject };
