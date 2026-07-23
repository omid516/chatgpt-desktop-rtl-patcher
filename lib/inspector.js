'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const asar = require('./asar');
const { candidateCss, candidateJs } = require('./injector');
const { MARKER } = require('../patches/rtl');
const { removeIfExists } = require('./utils');

function inspect(app) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-rtl-inspect-'));
  try {
    asar.extract(app.asarPath, temp);
    const css = candidateCss(temp);
    const js = candidateJs(temp);
    const all = require('./utils').walk(temp);
    const patchPresent = all.some(file => {
      if (!/\.(css|js)$/.test(file)) return false;
      return fs.readFileSync(file, 'utf8').includes(MARKER);
    });
    return {
      jsCount: all.filter(file => file.endsWith('.js')).length,
      cssCount: all.filter(file => file.endsWith('.css')).length,
      patchPresent,
      cssCandidates: css.slice(0, 5).map(item => path.relative(temp, item.file)),
      jsCandidates: js.slice(0, 3).map(item => path.relative(temp, item.file))
    };
  } finally { removeIfExists(temp); }
}

module.exports = { inspect };
