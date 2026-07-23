'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const asar = require('../lib/asar');
const { inject } = require('../lib/injector');
const { MARKER } = require('../patches/rtl');
const { WEIGHTS } = require('../patches/vazirmatn');
const { sha256, removeIfExists } = require('../lib/utils');

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-patcher-test-'));
  try {
    const source = path.join(root, 'source');
    const extracted = path.join(root, 'extracted');
    const restored = path.join(root, 'restored.asar');
    const archive = path.join(root, 'sample.asar');
    const patchedArchive = path.join(root, 'patched.asar');
    const fakeFont = path.join(root, 'font');
    fs.mkdirSync(path.join(source, 'renderer', 'assets'), { recursive: true });
    fs.mkdirSync(path.join(fakeFont, 'files'), { recursive: true });
    fs.writeFileSync(path.join(source, 'renderer', 'assets', 'main.css'), '.markdown{color:#222}');
    fs.writeFileSync(path.join(source, 'renderer', 'main.js'), 'createRoot(document.getElementById("root"));');
    for (const weight of WEIGHTS) {
      fs.writeFileSync(path.join(fakeFont, 'files', `vazirmatn-arabic-${weight}-normal.woff2`), `fake-${weight}`);
    }
    await asar.pack(source, archive);
    const originalHash = sha256(archive);
    asar.extract(archive, extracted);
    const first = inject(extracted, { fontSource: fakeFont });
    assert.equal(first.alreadyPatched, false);
    assert.equal(first.method, 'css');
    const second = inject(extracted, { fontSource: fakeFont });
    assert.equal(second.alreadyPatched, true, 'second injection must be idempotent');
    await asar.pack(extracted, patchedArchive);
    const verify = path.join(root, 'verify');
    asar.extract(patchedArchive, verify);
    const css = fs.readFileSync(path.join(verify, 'renderer', 'assets', 'main.css'), 'utf8');
    assert.ok(css.includes(MARKER));
    for (const weight of WEIGHTS) {
      assert.ok(fs.existsSync(path.join(verify, 'rtl-patch-assets', 'vazirmatn',
        `vazirmatn-arabic-${weight}-normal.woff2`)));
    }
    fs.copyFileSync(archive, restored);
    assert.equal(sha256(restored), originalHash, 'sample restore must reproduce original ASAR');
    console.log('Smoke test passed: extraction, CSS injection, idempotency, fonts, repack, marker, and restore.');
  } finally {
    removeIfExists(root);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
