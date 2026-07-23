'use strict';

const fs = require('node:fs');
const path = require('node:path');

const WEIGHTS = [400, 500, 600, 700];

function sourceDirectory() {
  return path.dirname(require.resolve('@fontsource/vazirmatn/package.json'));
}

function installFont(extractedRoot, overrideSource) {
  const source = overrideSource || sourceDirectory();
  const destinationRelative = path.join('rtl-patch-assets', 'vazirmatn');
  const destination = path.join(extractedRoot, destinationRelative);
  fs.mkdirSync(destination, { recursive: true });
  const installed = [];
  for (const weight of WEIGHTS) {
    const filename = `vazirmatn-arabic-${weight}-normal.woff2`;
    const from = path.join(source, 'files', filename);
    if (!fs.existsSync(from)) throw new Error(`Required font file missing: ${from}`);
    fs.copyFileSync(from, path.join(destination, filename));
    installed.push(path.join(destinationRelative, filename));
  }
  return { installed, destinationRelative };
}

function fontCss(urlBase, installedDirectory) {
  return WEIGHTS.map(weight => {
    const filename = `vazirmatn-arabic-${weight}-normal.woff2`;
    const source = installedDirectory
      ? `url("data:font/woff2;base64,${fs.readFileSync(path.join(installedDirectory, filename)).toString('base64')}") format("woff2")`
      : `url("${urlBase}/${filename}") format("woff2")`;
    return `@font-face {
  font-family: "Vazirmatn RTL Patch";
  font-style: normal;
  font-display: swap;
  font-weight: ${weight};
  src: ${source};
}`;
  }).join('\n');
}

module.exports = { installFont, fontCss, WEIGHTS };
