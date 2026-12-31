'use strict';
/* Synthetic beta Phase 0 tests. No real save data. */
const test = require('node:test');
const assert = require('node:assert/strict');
const betaSave = require('../beta/js/save.js');
const betaHome = require('../beta/js/home.js');
const core = require('../core.js');

function fakeStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    map
  };
}

const synthetic = {
  islandName: 'Synthetic Island',
  islanders: [{ id: 'a', name: 'Ana' }],
  parties: [],
  elections: [{ id: 'e1', name: 'Synthetic Election' }],
  referendums: [],
  polls: [],
  activeElectionId: 'e1',
  formatVersion: 1
};

test('backup offer gates writes until answered', () => {
  const store = fakeStorage({ 'tlpl-v1': JSON.stringify(synthetic) });
  const guard = betaSave.createSaveGuard(store);
  const loaded = guard.load();
  assert.equal(loaded.readOnly, false);
  assert.equal(guard.backupOfferNeeded(), true);
  assert.equal(guard.writesEnabled(), false);
  assert.throws(() => guard.write(loaded.state), /backup step/);
  guard.markBackupOffered();
  assert.equal(guard.writesEnabled(), true);
  assert.equal(guard.write(loaded.state), true);
  assert.equal(store.map.get('tlpl-v1-backup-beta'),
    JSON.stringify(synthetic));
});

test('newer schema is read-only', () => {
  const store = fakeStorage({
    'tlpl-v1': JSON.stringify({
      schemaVersion: 99, appId: 'the-political-dream',
      state: synthetic
    })
  });
  const guard = betaSave.createSaveGuard(store);
  const loaded = guard.load();
  assert.equal(loaded.readOnly, true);
  assert.throws(() => guard.write(synthetic), /read-only/);
});

test('informational warnings do not block', () => {
  assert.deepEqual(betaSave.blockingWarnings([
    { code: 'legacy-party-id-preserved', message: 'kept' },
    { code: 'converted-election-audit', message: 'audit' }
  ]), []);
  assert.equal(betaSave.blockingWarnings([
    { code: 'map-reset', message: 'reset' }
  ]).length, 1);
});

test('occurrence order matches main', () => {
  const items = [
    { id: 'old-created-counted-late', createdAt: 1, countedAt: 100 },
    { id: 'new-created-counted-early', createdAt: 50, countedAt: 60 },
    { id: 'uncounted', createdAt: 80, countedAt: null }
  ];
  assert.deepEqual(
    betaHome.sortByOccurrence(items).map((item) => item.id),
    ['old-created-counted-late', 'uncounted',
      'new-created-counted-early']);
});

test('vote subtitles', () => {
  assert.match(betaHome.electionSub(
    { kind: 'cabinet', candidateCount: 4, createdAt: 1 }, core),
    /President and government · 4 candidates/);
  assert.match(betaHome.referendumSub(
    { result: { yes: 24, no: 24 }, countedAt: 1 }, core),
    /24 Yes, 24 No/);
});

test('shell glue classes are styled, icons sized in buttons', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(
    require('node:path').join(__dirname, '..', 'beta/css/components.css'),
    'utf8');
  for (const cls of ['beta-brand', 'beta-brand-copy', 'beta-brand-eyebrow',
    'beta-brand-name', 'beta-nav', 'beta-rail-note', 'beta-current-link',
    'beta-footer', 'more-heading', 'more-note', 'more-action',
    'theme-group', 'beta-warnings', 'nav-icon', 'vote-btn', 'empty-card']) {
    assert.match(css, new RegExp('\\.' + cls + '[\\s,{]'), cls);
  }
  assert.match(css, /\.btn svg[\s\S]*?width: var\(--icon-md\)/);
  assert.match(css, /\.beta-brand \{[\s\S]*?text-decoration: none/);
  assert.match(css, /\.more-heading \{[\s\S]*?margin-top: var\(--space-4\)/);
  assert.match(css, /\.see-more \{ text-align: center; \}/);
});

test('density pass: manage grid, stacks, heading clearance', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(
    path.join(__dirname, '..', 'beta/css/components.css'), 'utf8');
  const tokens = fs.readFileSync(
    path.join(__dirname, '..', 'beta/css/tokens.css'), 'utf8');
  assert.match(tokens, /--pad-card: 20px/);
  assert.match(css, /\.manage-copy \{ min-width: 120px; \}/);
  assert.match(css, /\.manage-title \{[\s\S]*?word-break: normal/);
  assert.doesNotMatch(css.slice(css.indexOf('Density pass')),
    /manage-grid \{ grid-template-columns: repeat\([34]/);
  assert.match(css, /\.section-title \{[\s\S]*?line-height: 1\.25/);
});


test('monochrome surfaces, colour only as accent', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const tokens = read('beta/css/tokens.css');
  const components = read('beta/css/components.css');
  const base = read('beta/css/base.css');
  /* Every surface token is neutral grey in both themes. */
  const surfaceTokens = ['--bg', '--bg-deep', '--surface',
    '--surface-raised', '--surface-sunken', '--surface-hover',
    '--ink', '--ink-muted', '--ink-faint', '--line',
    '--line-strong', '--accent-soft', '--focus-tint', '--sky',
    '--sky-soft', '--nav-surface'];
  for (const name of surfaceTokens) {
    const values = [...tokens.matchAll(
      new RegExp(name + ': #([0-9a-f]{6});', 'g'))]
      .map((m) => m[1]);
    assert.equal(values.length, 2, name + ' light and dark');
    for (const hex of values) {
      assert.equal(hex.slice(0, 2), hex.slice(2, 4), name + ' ' + hex);
      assert.equal(hex.slice(2, 4), hex.slice(4, 6), name + ' ' + hex);
    }
  }
  /* Hero has no tint gradient; party colour stays strong. */
  assert.doesNotMatch(components, /linear-gradient/);
  assert.match(components,
    /\.island-hero \{[\s\S]*?background: var\(--surface\);/);
  assert.match(components,
    /\.party-band \{[\s\S]*?background: var\(--party-colour/);
  assert.match(components,
    /\.vote-row-icon\.has-party \{[\s\S]*?border-color: var\(--party-colour/);
  /* Accents remain: green primary, Beta marker. */
  assert.match(tokens, /--accent-ink: #0b6e00;/);
  assert.match(components, /\.beta-marker \{[\s\S]*?var\(--sun-soft\)/);
  /* No literal colour outside tokens. */
  assert.doesNotMatch(components + base, /#[0-9a-f]{3,8}\b/i);
});

test('icons present and every reference resolves', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const index = read('beta/index.html');
  const home = read('beta/js/home.js');
  const css = read('beta/css/components.css');
  const symbols = new Set([...index.matchAll(/<symbol id="icon-([a-z-]+)"/g)]
    .map((m) => m[1]));
  for (const name of ['home', 'vote', 'flag', 'book', 'dots',
    'download', 'upload', 'users', 'crown', 'chart',
    'chevron-right', 'sun', 'moon', 'monitor', 'scale',
    'external']) {
    assert.ok(symbols.has(name), 'sprite ' + name);
  }
  /* Every static use resolves; nav appears in rail and bottom nav. */
  const uses = [...index.matchAll(/<use href="#icon-([a-z-]+)"/g)]
    .map((m) => m[1]);
  assert.ok(uses.length >= 20, 'icon uses ' + uses.length);
  for (const name of uses) assert.ok(symbols.has(name), 'use ' + name);
  for (const name of ['home', 'vote', 'flag', 'book', 'dots']) {
    assert.ok(uses.filter((u) => u === name).length >= 2,
      name + ' in rail and bottom nav');
  }
  /* Appearance, Save/Load, brand mark. */
  for (const name of ['sun', 'moon', 'monitor', 'download', 'upload']) {
    assert.ok(uses.includes(name), 'more sheet ' + name);
  }
  assert.match(index, /beta-brand[\s\S]*?<img src="\.\.\/logo\.png"/);
  /* Dynamic home icons resolve too: manage, chevron, rows. */
  const dynamic = [...home.matchAll(/iconTile\('([a-z-]+)'/g)]
    .map((m) => m[1]);
  for (const name of dynamic) {
    assert.ok(symbols.has(name), 'home icon ' + name);
  }
  for (const name of ['users', 'flag', 'crown', 'book', 'chart']) {
    assert.ok(home.includes("'" + name + "'"), 'manage icon ' + name);
    assert.ok(symbols.has(name), 'manage sprite ' + name);
  }
  assert.match(home, /icon\('chevron-right'/);
  assert.doesNotMatch(home, /manage-chevron', '›'/);
  /* Sized 20-24px, currentColor. */
  assert.match(css, /\.icon \{[\s\S]*?width: var\(--icon-md\);[\s\S]*?color: currentColor;/);
  assert.match(css, /\.nav-destination \.nav-icon \{[\s\S]*?width: var\(--icon-lg\);/);
  assert.match(css, /\.manage-icon \.icon \{[\s\S]*?width: var\(--icon-lg\);/);
  assert.match(css, /\.vote-row-icon \{[\s\S]*?width: 40px;/);
});

test('informational warnings hidden, no raw ids shown', () => {
  const shown = betaSave.displayWarnings([
    { code: 'legacy-party-id-preserved',
      message: 'Historical party id pmxec78abg2vr appears 96 times' },
    { code: 'legacy-party-id-preserved',
      message: 'Historical party id pmxg4pwpqkvbf appears 95 times' },
    { code: 'legacy-party-id-preserved',
      message: 'Historical party id pmxg4xulrav0b appears 12 times' },
    { code: 'converted-election-audit',
      message: 'Converted election emyauje18esi6 audited' }
  ]);
  assert.deepEqual(shown, []);
  const blocking = betaSave.displayWarnings([
    { code: 'map-reset', message: 'map pmxec78abg2vr reset' },
    { code: 'something-new', message: 'raw pmxg4pwpqkvbf detail' },
    { code: 'another-new', message: 'raw pmxg4xulrav0b detail' }
  ]);
  assert.deepEqual(blocking, [
    'Some saved map settings could not be read.',
    'This save needs attention before beta can write to it.'
  ]);
  assert.doesNotMatch(blocking.join(' '), /pmx[a-z0-9]+/);
});

test('see more anchor maths and expanded persistence', () => {
  /* Toggle moved down 120px in the rerender: scroll down 120. */
  assert.equal(betaHome.anchoredScrollY(800, 300, 420), 920);
  /* Toggle unmoved: scroll unchanged. */
  assert.equal(betaHome.anchoredScrollY(800, 300, 300), 800);
  /* Never negative. */
  assert.equal(betaHome.anchoredScrollY(50, 300, 100), 0);
  assert.deepEqual(
    betaHome.parseExpanded('{"elections":true,"referendums":false}'),
    { elections: true, referendums: false });
  assert.deepEqual(betaHome.parseExpanded('not json'),
    { elections: false, referendums: false });
  assert.deepEqual(betaHome.parseExpanded(null),
    { elections: false, referendums: false });
  assert.deepEqual(
    betaHome.parseExpanded('{"elections":"yes","other":true}'),
    { elections: false, referendums: false });

  const fs = require('node:fs');
  const path = require('node:path');
  const boot = fs.readFileSync(
    path.join(__dirname, '..', 'beta/js/boot.js'), 'utf8');
  const home = fs.readFileSync(
    path.join(__dirname, '..', 'beta/js/home.js'), 'utf8');
  const base = fs.readFileSync(
    path.join(__dirname, '..', 'beta/css/base.css'), 'utf8');
  assert.match(home, /data-list-toggle/);
  assert.match(home, /getBoundingClientRect/);
  assert.match(boot, /anchoredScrollY/);
  assert.match(boot, /behavior: 'instant'/);
  assert.match(boot, /focus\(\{ preventScroll: true \}\)/);
  assert.match(boot, /sessionStorage\.setItem\(EXPANDED_KEY/);
  assert.match(boot, /back_forward/);
  assert.match(base, /overflow-anchor: none/);
});
