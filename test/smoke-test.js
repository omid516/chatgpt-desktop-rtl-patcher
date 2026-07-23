'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const asar = require('../lib/asar');
const { inject } = require('../lib/injector');
const { createBackup, verifyBackup } = require('../lib/backup');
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
    assert.ok(css.includes('--font-sans: "Vazirmatn RTL Patch"'));
    assert.ok(css.includes('data:font/woff2;base64,'));
    assert.ok(css.includes('sans-serif !important;'));
    assert.ok(css.includes('ui-monospace') && css.includes('monospace !important;'));
    assert.ok(css.includes(':where(ul, ol)'));
    assert.ok(css.includes('direction: rtl;'));
    for (const weight of WEIGHTS) {
      assert.ok(fs.existsSync(path.join(verify, 'rtl-patch-assets', 'vazirmatn',
        `vazirmatn-arabic-${weight}-normal.woff2`)));
    }
    fs.copyFileSync(archive, restored);
    assert.equal(sha256(restored), originalHash, 'sample restore must reproduce original ASAR');

    const fakeApp = path.join(root, 'FakeChatGPT.app');
    const fakeResources = path.join(fakeApp, 'Contents', 'Resources');
    const fakePlist = path.join(fakeApp, 'Contents', 'Info.plist');
    const fakeAsar = path.join(fakeResources, 'app.asar');
    const missingBackupRoot = path.join(root, 'new', 'nested', 'backups');
    fs.mkdirSync(fakeResources, { recursive: true });
    fs.copyFileSync(archive, fakeAsar);
    fs.writeFileSync(fakePlist, '<?xml version="1.0"?><plist version="1.0"><dict/></plist>');
    assert.equal(fs.existsSync(missingBackupRoot), false);
    const backup = createBackup({
      appPath: fakeApp,
      asarPath: fakeAsar,
      plistPath: fakePlist,
      version: 'test'
    }, { root: missingBackupRoot });
    assert.ok(fs.existsSync(path.join(backup.directory, 'manifest.json')));
    assert.equal(verifyBackup(backup.directory).original.appAsarSha256, sha256(fakeAsar));

    console.log('Smoke test passed: extraction, CSS injection, idempotency, fonts, repack, marker, backup parent creation, and restore.');
  } finally {
    removeIfExists(root);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
