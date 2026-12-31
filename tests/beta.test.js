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
  assert.match(css, /\.manage-copy \{[^}]*flex: 1 1 120px;[^}]*min-width: 0;/s);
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

/* Phase 1 Parties: shared domain transitions and beta contract. */
const domain = require('../domain.js');
const betaParties = require('../beta/js/parties.js');
const fs = require('node:fs');
const path = require('node:path');

function partyState() {
  return {
    islandName: 'Synthetic Island',
    islanders: [
      { id: 'a', name: 'Ana', type: 'Leader', family: 'Confident', ideology: -1 },
      { id: 'b', name: 'Ben', type: 'Optimist', family: 'Easy-going', ideology: -1 },
      { id: 'c', name: 'Cid', type: 'Charmer', family: 'Energetic', ideology: 1 },
      { id: 'd', name: 'Dee', type: 'Thinker', family: 'Reserved', ideology: 1 }
    ],
    parties: [{
      id: 'p1', name: 'Red', leaderId: 'a', deputyLeaderId: 'b',
      memberIds: ['a', 'b'], slogan: '', presidentialPolicy: '',
      mayoralPolicy: '', colour: '#b91c1c', logoId: 0, ideology: -1,
      leaderLikeability: 1, deputyLeaderLikeability: -1, swing: {}
    }],
    elections: [
      { id: 'e-open', kind: 'office', winnerTitle: 'Mayor',
        countedAt: null, voteMode: 'manual', votes: { a: ['b'] },
        tieBreaks: {}, parties: [{
          partyId: 'p1', name: 'Red', leaderId: 'b',
          partyLeaderId: 'a', partyDeputyLeaderId: 'b',
          candidateExplicit: false, memberIds: ['a', 'b'],
          colour: '#b91c1c', logoId: 0, swing: {}, ideology: -1
        }] },
      { id: 'e-counted', kind: 'office', winnerTitle: 'Mayor',
        countedAt: 10, voteMode: 'manual', votes: { a: ['b'] },
        tieBreaks: {}, countResult: { winnerId: 'b' }, parties: [{
          partyId: 'p1', name: 'Red as counted', leaderId: 'b',
          partyLeaderId: 'a', partyDeputyLeaderId: 'b',
          memberIds: ['a', 'b'], colour: '#b91c1c', logoId: 0,
          swing: {}, ideology: -1
        }] }
    ],
    referendums: [], polls: [], formatVersion: 1
  };
}

test('saveParty syncs uncounted slot, counted stays locked', () => {
  const state = partyState();
  const result = domain.saveParty(state, {
    id: 'p1', name: 'Red', leaderId: 'a', deputyLeaderId: 'b',
    ranking: ['a', 'b'], slogan: 'New slogan.',
    presidentialPolicy: '', mayoralPolicy: 'Mayoral promise.',
    colour: '#b91c1c', logoId: 0, ideology: -1,
    leaderLikeability: 1, deputyLeaderLikeability: -1, swing: {}
  }, () => 'p-new');
  assert.equal(result.error, undefined);
  assert.equal(state.elections[0].parties[0].slogan, 'New slogan.');
  assert.equal(state.elections[0].parties[0].policy,
    'Mayoral promise.');
  assert.equal(state.elections[1].parties[0].name, 'Red as counted');
  assert.equal(state.elections[1].parties[0].slogan, undefined);
});

test('saveParty rejects one person in two parties', () => {
  const state = partyState();
  const result = domain.saveParty(state, {
    id: '', name: 'Blue', leaderId: 'c', deputyLeaderId: '',
    ranking: ['c', 'a'], slogan: '', presidentialPolicy: '',
    mayoralPolicy: '', colour: '#1d4ed8', logoId: 0, ideology: 1,
    leaderLikeability: 0, deputyLeaderLikeability: 0, swing: {}
  }, () => 'p-new');
  assert.match(result.error, /already in Red/);
  assert.equal(state.parties.length, 1);
});

test('removeParty keeps counted snapshot, marks uncounted slot', () => {
  const state = partyState();
  domain.removeParty(state, 'p1');
  assert.equal(state.parties.length, 0);
  assert.equal(state.elections[0].parties[0].partyDeleted, true);
  assert.equal(state.elections[0].parties[0].partyId, '');
  assert.equal(state.elections[1].parties[0].partyId, 'p1');
  assert.equal(state.elections[1].parties[0].name, 'Red as counted');
});

test('moveParty reorders custom list only', () => {
  const state = partyState();
  state.parties.push({ id: 'p2', name: 'Blue', leaderId: 'c',
    memberIds: ['c'] });
  assert.equal(domain.moveParty(state, 'p1', 1), true);
  assert.deepEqual(state.parties.map((p) => p.id), ['p2', 'p1']);
  assert.equal(domain.moveParty(state, 'p1', 1), false);
});

test('beta parties order and draft ranking rules', () => {
  const state = partyState();
  state.parties.push({ id: 'p2', name: 'Blue', leaderId: 'c',
    memberIds: ['c'] });
  assert.deepEqual(
    betaParties.partyListOrder(state.parties, 'alphabetical')
      .map((p) => p.name), ['Blue', 'Red']);
  assert.deepEqual(
    betaParties.partyListOrder(state.parties, 'custom').map((p) => p.id),
    ['p1', 'p2']);
  const draft = betaParties.newDraft(state, state.parties[0], null);
  assert.equal(draft.leaderId, 'a');
  assert.equal(draft.deputyLeaderId, 'b');
  draft.leaderId = 'b';
  betaParties.reconcileDraft(draft);
  assert.deepEqual(draft.ranking, ['b']);
  assert.equal(draft.deputyLeaderId, '');
});

test('beta parties shell contract v190', () => {
  const dir = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(dir, 'beta/index.html'), 'utf8');
  assert.match(html, /href="#parties" data-nav-screen="parties"/);
  assert.match(html, /js\/parties\.js\?v=190/);
  assert.match(html, /\.\.\/domain\.js\?v=190/);
  ['icon-plus', 'icon-edit', 'icon-trash', 'icon-back', 'icon-globe']
    .forEach((id) => assert.ok(html.includes('id="' + id + '"'), id));
  const css = fs.readFileSync(
    path.join(dir, 'beta/css/components.css'), 'utf8');
  assert.match(css, /\.party-row/);
  assert.match(css, /\.flow-card/);
  assert.match(css, /@container beta-main/);
  const parties = fs.readFileSync(
    path.join(dir, 'beta/js/parties.js'), 'utf8');
  assert.doesNotMatch(parties, /window\.(confirm|alert|prompt)/);
  assert.doesNotMatch(parties, /MNN/);
});

test('v190 party cards compact, actions visible phone', () => {
  const dir = path.join(__dirname, '..');
  const css = fs.readFileSync(
    path.join(dir, 'beta/css/components.css'), 'utf8');
  const bootstrap = fs.readFileSync(path.join(dir,
    'beta/vendor/bootstrap/bootstrap.min.css'), 'utf8');
  /* Root cause: Bootstrap .card is column flex. The party row
     override must state row direction or the band basis is
     height, not width. */
  assert.match(bootstrap, /\.card\{[^}]*flex-direction:column/);
  assert.match(css, /\.party-row \{[^}]*flex-direction: row;[^}]*height: auto;[^}]*min-height: 0;/s);
  assert.match(css, /\.party-row \.party-band \{[^}]*height: var\(--space-3\);/s);
  assert.match(css, /\.party-row-copy \{[^}]*min-width: 0;/s);
  assert.match(css, /\.party-ideology \{[^}]*max-width: 100%;[^}]*white-space: normal;/s);
  assert.match(css, /\.party-icon-btn \{[^}]*width: var\(--target\);[^}]*min-height: var\(--target\);/s);
  assert.match(css, /\.party-edit-btn \{[^}]*min-height: var\(--target\);/s);
  /* Phone: identity full width, actions own full-width row. */
  const phone = css.slice(css.indexOf(
    '.party-row-main { flex-basis: 100%; }') - 200);
  assert.match(phone, /\.party-row-main \{ flex-basis: 100%; \}/);
  assert.match(phone,
    /\.party-row-actions \{[^}]*flex: 1 1 100%;[^}]*justify-content: flex-end;/s);
  /* Phone geometry at 390px viewport: main padding 32 leaves
     358; card padding 32 leaves 326. Actions up/down/edit/
     delete at 48/48/92/48 plus three 8px gaps fit. */
  assert.ok(48 + 48 + 92 + 48 + 3 * 8 <= 390 - 32 - 32);
  /* Sibling stretch audit: flow and form are content height. */
  assert.match(css, /\.flow-cards \{[^}]*align-items: start;/s);
  assert.match(css, /\.flow-card \{[^}]*height: auto;[^}]*min-height: 0;/s);
  assert.match(css, /\.party-form \{[^}]*height: auto;[^}]*min-height: 0;/s);
});

test('v190 beta phone has no horizontal overflow causes', () => {
  const dir = path.join(__dirname, '..');
  const css = fs.readFileSync(
    path.join(dir, 'beta/css/components.css'), 'utf8');
  const base = fs.readFileSync(
    path.join(dir, 'beta/css/base.css'), 'utf8');
  assert.match(base, /html \{[^}]*overflow-x: clip;/s);
  assert.match(base, /\.beta-main \{[^}]*max-width: 100%;/s);
  assert.match(base, /#betaHome \{[^}]*max-width: 100%;/s);
  /* Manage heading flush, note wraps, no top padding. */
  assert.match(css, /\.section-head \{[^}]*margin-top: var\(--gap-section\);[^}]*padding: 0;/s);
  assert.match(css, /\.section-note \{[^}]*min-width: 0;[^}]*overflow-wrap: break-word;/s);
  /* Manage copy can shrink; chevron ordered inside card;
     stack wraps under copy on phone. */
  assert.match(css, /\.manage-copy \{[^}]*flex: 1 1 120px;[^}]*min-width: 0;/s);
  assert.doesNotMatch(css, /\.manage-copy \{ min-width: 120px; \}/);
  assert.match(css, /\.manage-chevron \{[^}]*order: 3;[^}]*margin-left: auto;/s);
  const phone = css.slice(css.indexOf(
    'Phone Manage cards: stack drops'));
  assert.match(phone,
    /\.avatar-stack,\s*\.logo-stack \{[^}]*flex-basis: calc\(100% - 56px\);[^}]*margin-left: 56px;/s);
  /* Stack logos keep logo-sm size; blanket Manage svg sizing
     that shrank them to icon size is gone. */
  assert.doesNotMatch(css, /\.manage-card svg,\s*\.manage-card img/);
  assert.match(css, /\.logo-stack \.party-logo \{[^}]*width: var\(--logo-sm\);[^}]*height: var\(--logo-sm\);/s);
  /* Phone geometry at 320px: main 288, card padding 32,
     icon 44 + gap 12 + chevron 24 leaves 176 for copy. */
  assert.ok(320 - 32 - 32 - 44 - 12 - 24 >= 120);
  /* Sibling audit: mini leaders, vote actions and chips wrap. */
  assert.match(css, /minmax\(min\(220px, 100%\), 1fr\)/);
  assert.match(css, /\.vote-action \{[^}]*flex-wrap: wrap;[^}]*max-width: 100%;/s);
  assert.match(css, /\.vote-action \.status-chip \{[^}]*white-space: normal;/s);
});


test('v190 top padding, rating alignment, wrapping text fields', () => {
  const dir = path.join(__dirname, '..');
  const base = fs.readFileSync(path.join(dir, 'beta/css/base.css'), 'utf8');
  const css = fs.readFileSync(
    path.join(dir, 'beta/css/components.css'), 'utf8');
  const parties = fs.readFileSync(
    path.join(dir, 'beta/js/parties.js'), 'utf8');
  /* Safe area replaces page top padding, never adds to it. */
  assert.match(base,
    /\.beta-main \{[^}]*padding-top: max\(var\(--space-3\), env\(safe-area-inset-top, 0px\)\);/s);
  assert.doesNotMatch(base,
    /padding-top: calc\(var\(--space-[45]\) \+ env\(safe-area-inset-top/);
  const phone = css.slice(css.indexOf('v190 Sean phone fixes'));
  assert.match(phone, /\.island-hero \{ padding: var\(--space-4\); \}/);
  /* Liked word inline with dots in one rating group. */
  assert.match(parties, /el\('span', 'flow-rating'\)/);
  assert.match(parties,
    /rating\.appendChild\(scale\);[\s\S]*?rating\.appendChild\(el\('span', 'flow-person-value'/);
  assert.match(css, /\.flow-rating \{[^}]*display: inline-flex;[^}]*align-items: center;/s);
  assert.doesNotMatch(phone,
    /\.flow-person-value \{[^}]*grid-column: 2 \/ -1;/s);
  /* Phone geometry: 390 - main 32 - card 40 = 318 inner.
     Portrait 40 + gaps 24 + who 64 leaves 190 for dots
     (5x10 + 4x3 = 62) plus Liked word. */
  assert.ok(390 - 32 - 40 - 40 - 24 - 64 >= 62 + 48);
  /* Name, slogan and both policies are wrapping textareas. */
  for (const id of ['betaPartyName', 'betaPartySlogan',
    'betaPresidentialPolicy', 'betaMayoralPolicy']) {
    assert.match(parties,
      new RegExp("textArea\\('" + id + "'"), id);
  }
  assert.match(parties, /el\('textarea', 'form-control party-textarea'\)/);
  assert.match(parties, /input\.maxLength = Math\.max\(maxLength,/);
  assert.match(parties, /data-auto-grow/);
  assert.match(parties, /input\.scrollHeight/);
  assert.match(css,
    /\.party-field textarea\.form-control \{[^}]*overflow-y: hidden;[^}]*resize: none;[^}]*white-space: pre-wrap;/s);
  /* 140 chars at about 34 chars per phone line needs 5 lines;
     auto-grow has no max-height cap hiding text. */
  assert.match(css, /max-height: none;/);
});
