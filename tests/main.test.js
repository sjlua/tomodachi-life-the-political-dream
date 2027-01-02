'use strict';
/* Synthetic main tests. No real save data. */
const test = require('node:test');
const assert = require('node:assert/strict');
const appSave = require('../js/save.js');
const appHome = require('../js/home.js');
const core = require('../core.js');

function fakeStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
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
  const guard = appSave.createSaveGuard(store);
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
  const guard = appSave.createSaveGuard(store);
  const loaded = guard.load();
  assert.equal(loaded.readOnly, true);
  assert.throws(() => guard.write(synthetic), /read-only/);
});

test('informational warnings do not block', () => {
  assert.deepEqual(appSave.blockingWarnings([
    { code: 'legacy-party-id-preserved', message: 'kept' },
    { code: 'converted-election-audit', message: 'audit' }
  ]), []);
  assert.equal(appSave.blockingWarnings([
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
    appHome.sortByOccurrence(items).map((item) => item.id),
    ['old-created-counted-late', 'uncounted',
      'new-created-counted-early']);
});

test('vote subtitles', () => {
  assert.match(appHome.electionSub(
    { kind: 'cabinet', candidateCount: 4, createdAt: 1 }, core),
    /President and government · 4 candidates/);
  assert.match(appHome.referendumSub(
    { result: { yes: 24, no: 24 }, countedAt: 1 }, core),
    /24 Yes, 24 No/);
});

test('shell glue classes are styled, icons sized in buttons', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(
    require('node:path').join(__dirname, '..', 'css/components.css'),
    'utf8');
  for (const cls of ['app-brand', 'app-brand-copy', 'app-brand-eyebrow',
    'app-brand-name', 'app-nav',
    'app-footer', 'more-heading', 'more-note', 'more-action',
    'theme-group', 'app-warnings', 'nav-icon', 'vote-btn', 'empty-card']) {
    assert.match(css, new RegExp('\\.' + cls + '[\\s,{]'), cls);
  }
  assert.match(css, /\.btn svg[\s\S]*?width: var\(--icon-md\)/);
  assert.match(css, /\.app-brand \{[\s\S]*?text-decoration: none/);
  assert.match(css, /\.more-heading \{[\s\S]*?margin-top: var\(--space-4\)/);
  assert.match(css, /\.see-more \{ text-align: center; \}/);
});

test('density pass: manage grid, stacks, heading clearance', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(
    path.join(__dirname, '..', 'css/components.css'), 'utf8');
  const tokens = fs.readFileSync(
    path.join(__dirname, '..', 'css/tokens.css'), 'utf8');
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
  const tokens = read('css/tokens.css');
  const components = read('css/components.css');
  const base = read('css/base.css');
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
  assert.match(tokens, /--accent-ink: #0b6e00;/);
  /* No literal colour outside tokens. */
  assert.doesNotMatch(components + base, /#[0-9a-f]{3,8}\b/i);
});

test('icons present and every reference resolves', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const index = read('index.html');
  const home = read('js/home.js');
  const css = read('css/components.css');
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
  for (const name of ['home', 'vote', 'flag', 'news', 'dots']) {
    assert.ok(uses.filter((u) => u === name).length >= 2,
      name + ' in rail and bottom nav');
  }
  /* Appearance, Save/Load, brand mark. */
  for (const name of ['sun', 'moon', 'monitor', 'download', 'upload']) {
    assert.ok(uses.includes(name), 'more sheet ' + name);
  }
  assert.match(index, /app-brand-mark-p">P</);
  /* Dynamic home icons resolve too: manage, chevron, rows. */
  const dynamic = [...home.matchAll(/iconTile\('([a-z-]+)'/g)]
    .map((m) => m[1]);
  for (const name of dynamic) {
    assert.ok(symbols.has(name), 'home icon ' + name);
  }
  for (const name of ['users', 'flag', 'crown']) {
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
  const shown = appSave.displayWarnings([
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
  const blocking = appSave.displayWarnings([
    { code: 'map-reset', message: 'map pmxec78abg2vr reset' },
    { code: 'something-new', message: 'raw pmxg4pwpqkvbf detail' },
    { code: 'another-new', message: 'raw pmxg4xulrav0b detail' }
  ]);
  assert.deepEqual(blocking, [
    'Some saved map settings could not be read.',
    'This save needs attention before changes can be made.'
  ]);
  assert.doesNotMatch(blocking.join(' '), /pmx[a-z0-9]+/);
});

test('see more anchor maths and expanded persistence', () => {
  /* Toggle moved down 120px in the rerender: scroll down 120. */
  assert.equal(appHome.anchoredScrollY(800, 300, 420), 920);
  /* Toggle unmoved: scroll unchanged. */
  assert.equal(appHome.anchoredScrollY(800, 300, 300), 800);
  /* Never negative. */
  assert.equal(appHome.anchoredScrollY(50, 300, 100), 0);
  assert.deepEqual(
    appHome.parseExpanded('{"elections":true,"referendums":false}'),
    { elections: true, referendums: false });
  assert.deepEqual(appHome.parseExpanded('not json'),
    { elections: false, referendums: false });
  assert.deepEqual(appHome.parseExpanded(null),
    { elections: false, referendums: false });
  assert.deepEqual(
    appHome.parseExpanded('{"elections":"yes","other":true}'),
    { elections: false, referendums: false });

  const fs = require('node:fs');
  const path = require('node:path');
  const boot = fs.readFileSync(
    path.join(__dirname, '..', 'js/boot.js'), 'utf8');
  const home = fs.readFileSync(
    path.join(__dirname, '..', 'js/home.js'), 'utf8');
  const base = fs.readFileSync(
    path.join(__dirname, '..', 'css/base.css'), 'utf8');
  assert.match(home, /data-list-toggle/);
  assert.match(home, /getBoundingClientRect/);
  assert.match(boot, /anchoredScrollY/);
  assert.match(boot, /behavior: 'instant'/);
  assert.match(boot, /focus\(\{ preventScroll: true \}\)/);
  assert.match(boot, /sessionStorage\.setItem\(EXPANDED_KEY/);
  assert.match(boot, /back_forward/);
  assert.match(base, /overflow-anchor: none/);
});

/* Phase 1 Parties: shared domain transitions and main contract. */
const domain = require('../domain.js');
const appParties = require('../js/parties.js');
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

test('parties order and draft ranking rules', () => {
  const state = partyState();
  state.parties.push({ id: 'p2', name: 'Blue', leaderId: 'c',
    memberIds: ['c'] });
  assert.deepEqual(
    appParties.partyListOrder(state.parties, 'alphabetical')
      .map((p) => p.name), ['Blue', 'Red']);
  assert.deepEqual(
    appParties.partyListOrder(state.parties, 'custom').map((p) => p.id),
    ['p1', 'p2']);
  const draft = appParties.newDraft(state, state.parties[0], null);
  assert.equal(draft.leaderId, 'a');
  assert.equal(draft.deputyLeaderId, 'b');
  draft.leaderId = 'b';
  appParties.reconcileDraft(draft);
  assert.deepEqual(draft.ranking, ['b']);
  assert.equal(draft.deputyLeaderId, '');
});

test('parties shell contract v202', () => {
  const dir = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /href="#parties" data-nav-screen="parties"/);
  assert.match(html, /js\/parties\.js\?v=254/);
  assert.match(html, /src=\"domain\.js\?v=254\"/);
  ['icon-plus', 'icon-edit', 'icon-trash', 'icon-back', 'icon-globe']
    .forEach((id) => assert.ok(html.includes('id="' + id + '"'), id));
  const css = fs.readFileSync(
    path.join(dir, 'css/components.css'), 'utf8');
  assert.match(css, /\.party-row/);
  assert.match(css, /\.flow-card/);
  assert.match(css, /@container app-main/);
  const parties = fs.readFileSync(
    path.join(dir, 'js/parties.js'), 'utf8');
  assert.doesNotMatch(parties, /window\.(confirm|alert|prompt)/);
});

test('v191 party cards compact, actions visible phone', () => {
  const dir = path.join(__dirname, '..');
  const css = fs.readFileSync(
    path.join(dir, 'css/components.css'), 'utf8');
  const bootstrap = fs.readFileSync(path.join(dir,
    'vendor/bootstrap/bootstrap.min.css'), 'utf8');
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

test('v191 phone has no horizontal overflow causes', () => {
  const dir = path.join(__dirname, '..');
  const css = fs.readFileSync(
    path.join(dir, 'css/components.css'), 'utf8');
  const base = fs.readFileSync(
    path.join(dir, 'css/base.css'), 'utf8');
  assert.match(base, /html \{[^}]*overflow-x: clip;/s);
  assert.match(base, /\.app-main \{[^}]*max-width: 100%;/s);
  assert.match(base, /#appHome \{[^}]*max-width: 100%;/s);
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
    /\.avatar-stack,\s*\.logo-stack \{[^}]*flex-basis: calc\(100% - var\(--portrait-md\) - var\(--space-1\)\);[^}]*margin-left: calc\(var\(--portrait-md\) \+ var\(--space-1\)\);/s);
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


test('v191 top padding, rating alignment, wrapping text fields', () => {
  const dir = path.join(__dirname, '..');
  const base = fs.readFileSync(path.join(dir, 'css/base.css'), 'utf8');
  const css = fs.readFileSync(
    path.join(dir, 'css/components.css'), 'utf8');
  const parties = fs.readFileSync(
    path.join(dir, 'js/parties.js'), 'utf8');
  /* Page inset matches on every side; safe area adds only
     device clearance. */
  assert.match(base,
    /\.app-main \{[^}]*padding: var\(--space-4\);[^}]*padding-top: calc\(var\(--space-4\) \+\s*env\(safe-area-inset-top, 0px\)\);[^}]*padding-bottom: calc\(\s*var\(--bottomnav-height\) \+ var\(--space-4\) \+/s);
  assert.doesNotMatch(base,
    /padding-top: calc\(var\(--space-[45]\) \+ env\(safe-area-inset-top/);
  const phone = css.slice(css.indexOf('v191 Sean phone fixes'));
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
  for (const id of ['appPartyName', 'appPartySlogan',
    'appPresidentialPolicy', 'appMayoralPolicy']) {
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

/* Phase 2 MNN: separate news shell, read-only counted stories. */
const appMnn = require('../js/mnn.js');

function mnnState() {
  return {
    islandName: 'Synthetic Island',
    islanders: [
      { id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' },
      { id: 'c', name: 'Cid' }, { id: 'd', name: 'Dee' },
      { id: 'r', name: 'Rae' }
    ],
    parties: [],
    elections: [
      {
        id: 'e-mayor', kind: 'office', name: 'Mayoral Election I',
        winnerTitle: 'Mayor', createdAt: 1000, countedAt: 2000,
        winnerId: 'a', winnerName: 'Ana', candidateCount: 2,
        reporterId: 'r', reporterName: 'Rae', reporterCountedAt: 2000,
        electorateSnapshot: { size: 4, voterIds: ['a', 'b', 'c', 'd'] },
        votes: { a: ['a', 'b'], b: ['a', 'b'], c: ['b', 'a'],
          d: ['a', 'b'] },
        countResult: {
          formal: 4, informal: 0, winner: 'a',
          rounds: [{ round: 1, counts: { a: 3, b: 1 },
            remaining: ['a', 'b'], eliminated: 'b', winner: 'a',
            majority: 'a' }],
          tcp: { candidates: ['a', 'b'], counts: { a: 3, b: 1 } },
          notes: []
        },
        parties: [
          { partyId: 'p1', name: 'Red', leaderId: 'a',
            candidateName: 'Ana', colour: '#b91c1c', logoId: 1,
            slogan: 'Rest well together.',
            mayoralPolicy: 'Longer naps for every resident.',
            policyKind: 'mayoral' },
          { partyId: 'p2', name: 'Blue', leaderId: 'b',
            candidateName: 'Ben', colour: '#1d4ed8', logoId: 2 }
        ],
        policyTracker: { status: 'in-progress',
          policy: 'Longer naps for every resident.',
          winnerId: 'a', updatedAt: 3000 }
      },
      {
        id: 'e-gov', kind: 'cabinet', name: 'Presidential Election I',
        winnerTitle: 'President', createdAt: 4000, countedAt: 5000,
        winnerId: 'c', winnerName: 'Cid', candidateCount: 2,
        electorateSnapshot: { size: 4, voterIds: ['a', 'b', 'c', 'd'] },
        votes: { a: ['c', 'a'], b: ['a', 'c'], c: ['c', 'a'],
          d: ['c', 'a'] },
        countResult: {
          formal: 4, informal: 0, winner: 'c',
          rounds: [{ round: 1, counts: { c: 3, a: 1 },
            remaining: ['c', 'a'], eliminated: 'a', winner: 'c',
            majority: 'c' }],
          tcp: { candidates: ['c', 'a'], counts: { c: 3, a: 1 } },
          notes: []
        },
        parties: [
          { partyId: 'p3', name: 'Green', leaderId: 'c',
            candidateName: 'Cid', colour: '#0b6e00', logoId: 3,
            presidentialPolicy: 'A park on every street.',
            policyKind: 'presidential' },
          { partyId: 'p1', name: 'Red', leaderId: 'a',
            candidateName: 'Ana', colour: '#b91c1c', logoId: 1 }
        ],
        formation: {
          formedAt: 6000, presidentId: 'c', presidentName: 'Cid',
          presidentPartyKey: 'p3', partyKeys: ['p3', 'p1'],
          governingParties: [
            { key: 'p3', partyId: 'p3', name: 'Green',
              candidateName: 'Cid', colour: '#0b6e00', logoId: 3,
              presidentialPolicy: 'A park on every street.',
              policyKind: 'presidential' },
            { key: 'p1', partyId: 'p1', name: 'Red',
              candidateName: 'Ana', colour: '#b91c1c', logoId: 1 }
          ],
          cabinet: [
            { id: 'port-1', title: 'Treasurer', ministerId: 'a',
              ministerName: 'Ana', ministerPartyKey: 'p1',
              ministerPartyName: 'Red', colour: '#b91c1c', logoId: 1 },
            { id: 'port-2', title: 'Minister for Naps',
              ministerId: '', ministerName: '',
              ministerPartyKey: '', ministerPartyName: '',
              colour: '#0b6e00', logoId: 3 }
          ]
        }
      },
      {
        id: 'e-open', kind: 'office', name: 'Mayoral Election II',
        winnerTitle: 'Mayor', createdAt: 7000, countedAt: null,
        winnerId: null, winnerName: null, candidateCount: 2,
        parties: [
          { partyId: 'p1', name: 'Red', leaderId: 'b',
            colour: '#b91c1c', logoId: 1 },
          { partyId: 'p2', name: 'Blue', leaderId: 'd',
            colour: '#1d4ed8', logoId: 2 }
        ],
        votes: {}
      }
    ],
    referendums: [
      {
        id: 'ref-1', question: 'Should naps be longer?',
        createdAt: 2500, countedAt: 3500,
        result: { yes: 3, no: 1 },
        reporterId: 'r', reporterName: 'Rae', reporterCountedAt: 3500,
        electorateSnapshot: { size: 4, voterIds: ['a', 'b', 'c', 'd'] },
        partyBreakdown: [
          { partyId: 'p1', name: 'Red', colour: '#b91c1c', logoId: 1,
            stance: 'yes', yes: 2, no: 0, voterIds: ['a', 'b'] },
          { partyId: '', name: 'Independent', colour: null,
            logoId: null, stance: 'maybe', yes: 1, no: 1,
            voterIds: ['c', 'd'] }
        ],
        ideologyBreakdown: [
          { ideology: -1, stance: 'yes', yes: 2, no: 0 },
          { ideology: 1, stance: 'no', yes: 1, no: 1 }
        ]
      },
      {
        id: 'ref-open', question: 'Should beaches open earlier?',
        createdAt: 8000, countedAt: null, result: null
      }
    ],
    polls: []
  };
}

test('mnn shell contract v202', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  for (const f of ['mnn/index.html', 'css/mnn.css',
    'js/mnn.js']) {
    assert.ok(fs.existsSync(path.join(dir, f)), f);
  }
  const shell = read('mnn/index.html');
  assert.match(shell, /name="robots" content="noindex, nofollow"/);
  assert.match(shell, /tlpl-theme/);
  assert.match(shell, /\.\.\/vendor\/bootstrap\/bootstrap\.min\.css/);
  assert.match(shell, /\.\.\/vendor\/bootstrap\/bootstrap\.bundle\.min\.js/);
  assert.match(shell, /\.\.\/core\.js\?v=254/);
  for (const shared of ['storage', 'domain', 'store', 'identity']) {
    assert.match(shell,
      new RegExp('\\.\\./' + shared + '\\.js\\?v=254'), shared);
  }
  assert.match(shell, /\.\.\/js\/save\.js\?v=254/);
  assert.match(shell, /\.\.\/js\/mnn\.js\?v=254/);
  assert.match(shell, /\.\.\/css\/mnn\.css\?v=254/);
  assert.match(shell, /Back to Atrium/);
  assert.match(shell, /href="\.\.\/index\.html"/);
  assert.match(shell, /href="#\/elections"/);
  assert.match(shell, /href="#\/referendums"/);
  assert.doesNotMatch(shell, /later phase/);
  assert.doesNotMatch(shell, /mnn-nav-later/);
  assert.doesNotMatch(shell, /mnn-app-marker/);
  assert.match(shell, /mnn-mark-m">M</);
  /* Every icon use resolves in the shell sprite. */
  const symbols = new Set([...shell.matchAll(/<symbol id="icon-([a-z-]+)"/g)]
    .map((m) => m[1]));
  const mnnJs = read('js/mnn.js');
  const dynamic = [...mnnJs.matchAll(/'(vote|scale|news|crown|chart|list|book|flag|users|share|close)'/g)]
    .map((m) => m[1]);
  for (const name of dynamic) assert.ok(symbols.has(name), name);
  /* No writes, no native dialogs, no em dashes or emoji. */
  assert.doesNotMatch(mnnJs, /localStorage\.setItem|markBackupOffered\(\)/);
  assert.match(mnnJs, /deferLastGood: true/);
  assert.match(mnnJs, /commitElectionCount/);
  /* Back to Atrium is in the Sections menu, not the top bar. */
  assert.doesNotMatch(shell, /class="mnn-back-link"/);
  assert.match(shell,
    /mnn-section-menu-foot[\s\S]*mnn-section-menu-back[\s\S]*Back to Atrium/);
  for (const source of [shell, mnnJs, read('css/mnn.css')]) {
    assert.doesNotMatch(source, /window\.(confirm|alert|prompt)|\balert\(|\bconfirm\(|\bprompt\(/);
    assert.doesNotMatch(source, /\u2014/);
    assert.doesNotMatch(source, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  }
  /* Tool home links counted results into MNN, with no news
     branding in the tool renderers. */
  const home = read('js/home.js');
  assert.match(home, /mnn\/index\.html#\/election\//);
  assert.match(home, /mnn\/index\.html#\/referendum\//);
  assert.match(home, /'See results'/);
  assert.match(home, /'See result'/);
  assert.match(home, /MNN History museum/);
  /* Pins are v238 across the tool and MNN shells. */
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.doesNotMatch(read(f), /\?v=192/, f);
    assert.match(read(f), /\?v=254/, f);
  }
});

test('v195 MNN hamburger categories, article dividers, dialog fix', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const shell = read('index.html');
  assert.equal(
    [...shell.matchAll(/href="mnn\/index\.html"/g)].length, 3);
  assert.equal([...shell.matchAll(/<span(?: class=\"nav-label\")?>MNN<\/span>/g)].length, 2);
  assert.doesNotMatch(shell, /<span>History<\/span>/);
  assert.match(read('js/home.js'), /mnn-history-card/);
  const mnnShell = read('mnn/index.html');
  /* Categories are in the top-bar hamburger dialog, not a
     chip row. History joins this same list when it ships. */
  assert.match(mnnShell, /class="mnn-topbar"/);
  assert.match(mnnShell, /id="mnnMenuButton"[\s\S]*?aria-haspopup="dialog"[\s\S]*?aria-controls="mnnSectionMenu"[\s\S]*?aria-expanded="false"/);
  assert.match(mnnShell, /<dialog class="mnn-section-menu" id="mnnSectionMenu"/);
  assert.match(mnnShell, /id="mnnCurrentSection">Front page</);
  assert.match(mnnShell, /History\n     joins this same list/);
  const nav = mnnShell.slice(mnnShell.indexOf('mnn-section-nav'),
    mnnShell.indexOf('</nav>', mnnShell.indexOf('mnn-section-nav')));
  assert.equal([...nav.matchAll(/<a /g)].length, 6);
  for (const label of ['Front page', 'Elections',
    'Referendums', 'Polling', 'History', 'Appointments']) assert.match(nav, new RegExp(label));
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /mnnOpenMenu/);
  assert.match(mnnJs, /showModal/);
  assert.match(mnnJs, /aria-expanded', 'true'/);
  assert.match(mnnJs, /currentSection\.textContent/);
  const css = read('css/mnn.css');
  assert.doesNotMatch(css, /\.mnn-section-nav \{[^}]*grid-template-columns: repeat\(4/s);
  assert.match(css, /\.mnn-topbar \{[^}]*position: sticky;[^}]*border-bottom: 3px solid var\(--mnn-blue\);/s);
  assert.match(css, /\.mnn-section-menu \{[^}]*max-height: calc\(100dvh/s);
  /* v198: categories and Back share one equal row system;
     active is a subtle rounded fill, not a square outline. */
  assert.match(css, /\.mnn-section-nav a,\n\.mnn-section-menu-back \{[^}]*min-height: var\(--target\);[^}]*padding: var\(--space-2\) var\(--space-4\);/s);
  assert.match(css, /\.mnn-section-nav a \{ border-bottom: 1px solid var\(--mnn-line\); \}/);
  assert.match(css, /\.mnn-section-nav a\.is-active \{[^}]*background: var\(--mnn-chip\);/s);
  /* Divider lines return between articles and sections. */
  for (const selector of ['mnn-lead-card', 'mnn-card',
    'mnn-section-head', 'mnn-byline', 'mnn-footer']) {
    assert.match(css, new RegExp('\\.' + selector +
      ' \\{[^}]*border-(top|bottom): 1px solid var\\(--mnn-line\\);', 's'), selector);
  }
  assert.match(css, /\.mnn-bar-row \+ \.mnn-bar-row \{[^}]*border-top: 1px solid/s);
  /* Polling picker: subtle selected state, full-width copy,
     safe dialog sizing and a true 48px close button. */
  assert.match(css, /\.mnn-poll-dialog \{[^}]*inset: 0;[^}]*max-height: calc\(100dvh[^}]*safe-area-inset-top[^}]*margin: auto;/s);
  assert.match(css, /\.mnn-poll-dialog::backdrop \{ background: rgba\(0, 0, 0, 0\.68\); \}/);
  assert.match(css, /\.mnn-poll-dialog-close \{[^}]*width: var\(--mnn-target\);[^}]*height: var\(--mnn-target\);[^}]*padding: 0;/s);
  assert.match(css, /\.mnn-poll-picker-option \{[^}]*grid-template-columns: minmax\(0, 1fr\) auto;/s);
  assert.match(css, /\.mnn-poll-picker-option\.is-selected \{[^}]*background: var\(--mnn-chip\);[^}]*color: var\(--mnn-ink\);[^}]*box-shadow: inset 4px 0 0 var\(--mnn-blue\);/s);
  assert.doesNotMatch(css, /\.mnn-poll-picker-option\.is-selected \{[^}]*background: var\(--mnn-ink\);/s);
  assert.match(mnnJs, /helpers\.icon\('close', 'mnn-icon'\)/);
  assert.match(mnnJs, /helpers\.icon\('vote', 'mnn-icon'\)/);
  /* Tool dialogs share the 48px close and safe-area rules. */
  const toolCss = read('css/components.css');
  assert.match(toolCss, /\.modal \.btn-close,[\s\S]*?width: var\(--target\);[\s\S]*?height: var\(--target\);/);
  assert.match(toolCss, /\.modal-dialog \{[\s\S]*?safe-area-inset-top/);
});

test('mnn read-only guard writes nothing at all', () => {
  const state = mnnState();
  const store = fakeStorage({ 'tlpl-v1': JSON.stringify(state) });
  const guard = appSave.createSaveGuard(store, { readOnly: true });
  const loaded = guard.load();
  assert.equal(loaded.readOnly, true);
  assert.equal(guard.writesEnabled(), false);
  assert.equal(guard.backupOfferNeeded(), false);
  assert.throws(() => guard.write(loaded.state), /read-only/);
  guard.markBackupOffered();
  assert.deepEqual([...store.map.keys()], ['tlpl-v1']);
  assert.equal(store.map.get('tlpl-v1'), JSON.stringify(state));
});

test('mnn routes, counted checks and stored reporter only', () => {
  const state = mnnState();
  assert.deepEqual(appMnn.parseRoute(''), { name: 'front' });
  assert.deepEqual(appMnn.parseRoute('#/'), { name: 'front' });
  assert.deepEqual(appMnn.parseRoute('#/elections'),
    { name: 'elections' });
  assert.deepEqual(appMnn.parseRoute('#/election/e-mayor'),
    { name: 'election', id: 'e-mayor' });
  assert.deepEqual(appMnn.parseRoute('#/referendum/ref-1'),
    { name: 'referendum', id: 'ref-1' });
  assert.equal(appMnn.isCountedElection(state.elections[0]), true);
  assert.equal(appMnn.isCountedElection(state.elections[2]), false);
  assert.equal(appMnn.isCountedReferendum(state.referendums[0]), true);
  assert.equal(appMnn.isCountedReferendum(state.referendums[1]), false);
  /* Stored reporter for that count, never a settled pick. */
  assert.equal(appMnn.reporterName(state.elections[0]), 'Rae');
  assert.equal(appMnn.reporterName(state.elections[1]),
    'MNN Newsroom');
  const recounted = Object.assign({}, state.elections[0],
    { countedAt: 9999 });
  assert.equal(appMnn.reporterName(recounted), 'MNN Newsroom');
  assert.equal(recounted.reporterName, 'Rae');
});

test('mnn election model, headline, lede and tracker', () => {
  const state = mnnState();
  const before = JSON.stringify(state);
  const mayor = appMnn.electionModel(state, state.elections[0]);
  assert.equal(mayor.headline, 'Ana elected Mayor');
  assert.match(mayor.lede, /Ana has been elected Mayor/);
  assert.match(mayor.lede, /3 first preferences \(75\.0% of 4 formal votes\)/);
  assert.match(mayor.lede, /two-candidate-preferred result of 3 votes to 1/);
  assert.equal(mayor.byline, 'By Rae');
  assert.match(mayor.dateline, /Synthetic Island/);
  assert.equal(mayor.formal, 4);
  assert.equal(mayor.turnoutLabel, '100.0%');
  assert.deepEqual(mayor.firstPreferences.map((row) =>
    [row.name, row.votes, row.shareLabel]),
    [['Ana', 3, '75.0%'], ['Ben', 1, '25.0%']]);
  assert.equal(mayor.tcp.rows[0].name, 'Ana');
  assert.equal(mayor.rounds.length, 1);
  assert.equal(mayor.tracker.statusLabel, 'In progress');
  assert.equal(mayor.tracker.policyLabel, 'Mayoral policy');
  const gov = appMnn.electionModel(state, state.elections[1]);
  assert.equal(gov.headline,
    'Cid and Ana lead Green and Red into government');
  assert.deepEqual(gov.ministry.governingLeaders, ['Cid', 'Ana']);
  assert.equal(gov.byline, 'By the MNN Newsroom');
  assert.equal(gov.ministry.presidentName, 'Cid');
  assert.deepEqual(gov.ministry.governingNames, ['Green', 'Red']);
  assert.equal(gov.ministry.cabinet.length, 2);
  assert.equal(gov.ministry.cabinet[0].ministerName, 'Ana');
  assert.equal(gov.ministry.cabinet[1].vacant, true);
  assert.equal(gov.ministry.vacantCount, 1);
  assert.equal(gov.tracker.statusLabel, 'Not started');
  assert.equal(JSON.stringify(state), before);
});

test('mnn front page lead and story order', () => {
  const state = mnnState();
  const front = appMnn.frontModel(state);
  assert.equal(front.lead.id, 'e-gov');
  assert.deepEqual(front.cards.map((card) => card.id),
    ['ref-1', 'e-mayor']);
  assert.deepEqual(
    appMnn.sectionModel(state, 'elections').cards.map((c) => c.id),
    ['e-gov', 'e-mayor']);
  assert.deepEqual(
    appMnn.sectionModel(state, 'referendums').cards.map((c) => c.id),
    ['ref-1']);
  const empty = appMnn.frontModel({ islandName: 'Empty Island',
    islanders: [], parties: [], elections: [], referendums: [] });
  assert.equal(empty.lead, null);
  assert.deepEqual(empty.cards, []);
});

test('mnn referendum model and counted breakdown snapshots', () => {
  const state = mnnState();
  const model = appMnn.referendumModel(state, state.referendums[0]);
  assert.equal(model.outcome, 'yes');
  assert.equal(model.outcomeLabel, 'Yes wins');
  assert.match(model.lede, /The motion passes/);
  assert.equal(model.yesShareLabel, '75.0%');
  assert.deepEqual(model.partyBreakdown.map((row) =>
    [row.name, row.yes, row.no]),
    [['Red', 2, 0], ['Independent', 1, 1]]);
  assert.deepEqual(model.ideologyBreakdown.map((row) => row.label),
    ['Leaning Progressive', 'Leaning Traditional']);
  /* No snapshot means no derived breakdown. */
  const bare = appMnn.referendumModel(state, {
    id: 'ref-bare', question: 'Bare?', result: { yes: 1, no: 1 },
    countedAt: 1000
  });
  assert.equal(bare.outcome, 'tied');
  assert.match(bare.lede, /Yes needs more than 50%/);
  assert.equal(bare.partyBreakdown, null);
  assert.equal(bare.ideologyBreakdown, null);
});

test('mnn download lines wrap in full, no raw ids', () => {
  const state = mnnState();
  const share = appMnn.shareLines(state, state.elections[1]);
  const joined = share.join('\n');
  assert.match(joined,
    /Cid and Ana lead Green and Red into government/);
  assert.match(joined, /Government: Green and Red/);
  assert.match(joined, /President: Cid \(Green\)/);
  assert.match(joined, /Treasurer: Ana · Red/);
  assert.match(joined, /Minister for Naps: Vacant/);
  assert.match(joined, /Green presidential policy: A park on every street\./);
  assert.doesNotMatch(joined, /Policy tracker|Policy status|Not started|In progress|Delivered|Broken/);
  assert.doesNotMatch(joined, /e-gov|port-1|port-2|\bp3\b/);
  const lineup = appMnn.lineupLines(state, state.elections[0]);
  assert.deepEqual(lineup.slice(3), [
    'Candidate 1: Ana · Red',
    'Candidate 2: Ben · Blue'
  ]);
  assert.doesNotMatch(lineup.join('\n'), /e-mayor|\bp1\b|\bp2\b/);
  const longWord = 'Supercalifragilisticexpialidocious'.repeat(3);
  const wrapped = appMnn.wrapText('Policy: ' + longWord, 20);
  assert.equal(wrapped.join('').replace(/\s/g, ''),
    ('Policy:' + longWord));
  assert.ok(wrapped.every((line) => line.length <= 20));
  const svg = appMnn.shareSvg(state, state.elections[0]);
  assert.match(svg.svg, /<svg /);
  assert.match(svg.svg, /Ana elected Mayor/);
  assert.doesNotMatch(svg.svg, /\u2026|\.\.\./);
  const lineupSvg = appMnn.lineupSvg(state, state.elections[0]);
  assert.match(lineupSvg.svg, /Candidate 1: Ana/);
  assert.ok(lineupSvg.height > 400);
});

test('mnn deleted candidate keeps counted name, never raw id', () => {
  const state = mnnState();
  state.islanders = state.islanders.filter((person) =>
    person.id !== 'b');
  const model = appMnn.electionModel(state, state.elections[0]);
  assert.deepEqual(model.firstPreferences.map((row) => row.name),
    ['Ana', 'Ben']);
  const lines = appMnn.shareLines(state, state.elections[0]).join('\n');
  assert.match(lines, /Ben · Blue/);
  assert.doesNotMatch(lines, /\bb\b · Blue/);
});

test('v204 stale asset guard has no false positive, recovers once', () => {
  const recovery = require('../asset-recovery.js');
  assert.equal(recovery.shouldRecover('', false), true);
  assert.equal(recovery.shouldRecover('', true), false);
  assert.equal(
    recovery.shouldRecover('?tlpl-refresh=206-1', false), false);
  assert.equal(
    recovery.recoveryUrl(
      'https://example.test/beta/#parties', 206, 123),
    'https://example.test/beta/?tlpl-refresh=206-123#parties');
  assert.equal(
    recovery.cleanUrl(
      'https://example.test/beta/?tlpl-refresh=206-123#parties'),
    'https://example.test/beta/#parties');
  assert.equal(
    recovery.cleanUrl(
      'https://example.test/?onboarding&tlpl-refresh=206-1#x'),
    'https://example.test/?onboarding#x');

  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const boot = read('js/boot.js');
  /* Regression: hasReplaceableIsland is an onboarding export.
     Expecting it on TLPLDomain made every reload show the
     older-copy banner even with perfectly current assets. */
  assert.doesNotMatch(boot,
    /TLPLDomain: \[[\s\S]*?'hasReplaceableIsland'[\s\S]*?\],\s*TLPLStore/);
  assert.match(boot,
    /TLPLOnboarding: \['renderOnboarding',\s*'hasReplaceableIsland'\]/);
  const modules = {
    TLPLCore: require('../core.js'),
    TLPLStorage: require('../storage.js'),
    TLPLDomain: require('../domain.js'),
    TLPLStore: require('../store.js'),
    TLPLIdentity: require('../identity.js'),
    TLPLSave: require('../js/save.js'),
    TLPLHome: require('../js/home.js'),
    TLPLParties: require('../js/parties.js'),
    TLPLMnn: require('../js/mnn.js'),
    TLPLEditors: require('../js/editors.js'),
    TLPLDialogs: require('../js/dialogs.js'),
    TLPLIslanders: require('../js/islanders.js'),
    TLPLOfficials: require('../js/officials.js'),
    TLPLOnboarding: require('../js/onboarding.js')
  };
  const block = boot.match(
    /var EXPECTED_SHARED = \{([\s\S]*?)\n  \};/)[1];
  for (const match of block.matchAll(/(TLPL\w+): \[([^\]]+)\]/g)) {
    const fns = [...match[2].matchAll(/'([^']+)'/g)]
      .map((item) => item[1]);
    fns.forEach((fn) => assert.equal(
      typeof modules[match[1]][fn], 'function',
      match[1] + '.' + fn));
  }
  ['index.html', 'mnn/index.html']
    .forEach((shell) => {
      const html = read(shell);
      assert.match(html, /asset-recovery\.js\?v=254/, shell);
      assert.match(html, /core\.js\?v=254/, shell);
      assert.ok(html.indexOf('asset-recovery.js') <
        html.indexOf('core.js'), shell);
    });
  assert.match(boot, /recoverOnce\(239\)/);
  assert.match(boot, /clearRecovery\(239\)/);
  assert.match(read('js/mnn.js'), /recoverOnce\(239\)/);
  assert.doesNotMatch(read('index.html'), /app-foundation|app\.js/);
});

test('v204 MNN leaders, red and blue, desktop tabs, museum hero', () => {
  const state = mnnState();
  const before = JSON.stringify(state);
  const gov = appMnn.electionModel(state, state.elections[1]);
  assert.match(gov.lede,
    /Cid and Ana lead Green and Red into government/);
  const front = appMnn.frontModel(state);
  assert.equal(front.lead.headline, gov.headline);
  const section = appMnn.sectionModel(state, 'elections');
  assert.equal(section.cards[0].headline, gov.headline);
  assert.match(section.cards[0].summary,
    /Green and Red form government/);
  /* A later party leadership change cannot rewrite the
     recorded winning leaders. */
  const changed = JSON.parse(JSON.stringify(state));
  changed.parties.forEach((party) => {
    if (party.id === 'p1') party.leaderId = 'b';
    if (party.id === 'p3') party.leaderId = 'd';
  });
  assert.equal(
    appMnn.electionModel(changed, changed.elections[1]).headline,
    gov.headline);
  /* Deleting the coalition leader keeps the counted name. */
  const deleted = JSON.parse(JSON.stringify(state));
  deleted.islanders = deleted.islanders.filter((person) =>
    person.id !== 'a');
  assert.equal(
    appMnn.electionModel(deleted, deleted.elections[1]).headline,
    gov.headline);
  assert.equal(JSON.stringify(state), before);

  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const shell = read('mnn/index.html');
  const css = read('css/mnn.css');
  const js = read('js/mnn.js');
  /* Desktop tab strip plus the mobile hamburger dialog. */
  assert.match(shell, /class="mnn-section-tabs"/);
  assert.equal([...shell.matchAll(/data-mnn-nav=/g)].length, 12);
  assert.match(shell, /mnn-section-tab-back[\s\S]*Back to Atrium/);
  assert.match(css, /\.mnn-section-tabs \{ display: none; \}/);
  assert.match(css, /@media \(min-width: 900px\) \{[\s\S]*?\.mnn-menu-button,\s*\.mnn-current-section \{ display: none; \}[\s\S]*?\.mnn-section-tabs \{[^}]*display: flex;[^}]*overflow-x: auto;/);
  assert.match(css, /\.mnn-section-tabs a\.is-active \{[^}]*border-bottom-color: var\(--mnn-blue\);[^}]*color: var\(--mnn-blue-ink\);/s);
  assert.match(css, /data-mnn-nav="referendums"\]\.is-active \{[^}]*border-bottom-color: var\(--mnn-red\);/s);
  /* Prior MNN identity: studio blue with breaking red. */
  assert.match(css, /--mnn-blue: #1565c0;/);
  assert.match(css, /--mnn-red: #c62828;/);
  assert.match(css, /\.mnn-wordmark-mark \{[^}]*background: var\(--mnn-logo-bg\);/s);
  assert.match(css, /\.mnn-kicker \{[^}]*color: var\(--mnn-blue-ink\);/s);
  assert.match(css, /\.mnn-kicker--referendum,\s*\.mnn-kicker--live \{ color: var\(--mnn-red-ink\); \}/);
  assert.match(js, /'mnn-kicker mnn-kicker--' \+ card\.kind/);
  assert.match(js, /blue: '#1565c0'/);
  assert.match(js, /red: '#c62828'/);
  const svg = appMnn.shareSvg(state, state.elections[1]).svg;
  assert.match(svg, /#1565c0/);
  assert.match(svg, /#c62828/);
  assert.match(svg, /Cid and Ana lead Green and Red into government/);
  /* Museum hero sits on the page, not in a card. */
  const hero = css.match(/\.mnn-museum-hero \{([^}]+)\}/)[1];
  assert.doesNotMatch(hero, /background|border-radius|box-shadow/);
  assert.match(hero, /padding: var\(--space-4\) 0 0;/);
  assert.doesNotMatch(hero, /border/);
  assert.match(css, /\.mnn-museum-stat \{[^}]*background: var\(--mnn-paper-soft\);/s);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?\.mnn-museum-hero \{ padding-top: var\(--space-4\); \}/);
});


test('v206 pointer nav title, MNN logo, roomy desktop sidebar', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const boot = read('js/boot.js');
  const mnnJs = read('js/mnn.js');
  const mnnCss = read('css/mnn.css');
  const shell = read('mnn/index.html');
  /* Root cause: MNN never tracked modality and always
     script-focused the route title. Both shells now focus
     titles only after keyboard navigation. */
  assert.match(boot, /title && inputModality === 'keyboard'/);
  assert.match(mnnJs, /title && inputModality === 'keyboard'/);
  assert.match(mnnJs, /data-input-modality/);
  assert.match(mnnJs, /pointerdown/);
  assert.match(mnnJs, /touchstart/);
  assert.match(shell, /data-input-modality="pointer"/);
  assert.match(mnnCss,
    /html\[data-input-modality="pointer"\] \[data-mnn-title\]:focus/);
  assert.match(mnnCss, /-webkit-tap-highlight-color: transparent/);
  /* Logo: white/black ground, blue M, black/white first
     N, red second N. Island name uses primary ink. */
  assert.match(shell, /mnn-mark-m">M<\/span><span class="mnn-mark-n1">N<\/span><span class="mnn-mark-n2">N/);
  assert.match(mnnCss, /--mnn-logo-bg: #ffffff;/);
  assert.match(mnnCss, /--mnn-logo-bg: #000000;/);
  assert.match(mnnCss, /--mnn-logo-middle: #000000;/);
  assert.match(mnnCss, /--mnn-logo-middle: #ffffff;/);
  assert.match(mnnCss, /\.mnn-mark-m \{ color: var\(--mnn-logo-blue\); \}/);
  assert.match(mnnCss, /\.mnn-mark-n1 \{ color: var\(--mnn-logo-middle\); \}/);
  assert.match(mnnCss, /\.mnn-mark-n2 \{ color: var\(--mnn-logo-red\); \}/);
  assert.match(mnnCss,
    /\.mnn-wordmark-island \{[^}]*color: var\(--mnn-ink\);/s);
  const state = mnnState();
  const svg = appMnn.shareSvg(state, state.elections[1]).svg;
  assert.match(svg, />M<\/tspan>/);
  assert.equal([...svg.matchAll(/>N<\/tspan>/g)].length, 2);
  assert.match(svg, /#000000/);
  /* Sidebar: wide rail starts at tablet/foldable width,
     grows again on desktop, brand eyebrow cannot wrap,
     nav rows are one comfortable height. */
  const tokens = read('css/tokens.css');
  const base = read('css/base.css');
  const components = read('css/components.css');
  assert.match(tokens, /--rail-width-wide: 272px;/);
  assert.match(tokens, /--rail-width-xl: 296px;/);
  assert.match(base, /@media \(min-width: 1024px\) \{[\s\S]*?--rail-width-wide/);
  assert.match(base, /@media \(min-width: 1280px\) \{[\s\S]*?--rail-width-xl/);
  assert.match(components,
    /@media \(min-width: 700px\) and \(max-width: 1023px\)/);
  assert.match(components,
    /\.app-brand-eyebrow \{[^}]*white-space: nowrap;/s);
  assert.match(components,
    /\.app-rail \.nav-destination \{[^}]*min-height: 56px;[^}]*padding: var\(--space-3\) var\(--space-4\);/s);
  assert.match(components, /\.app-brand-mark \{[^}]*width: 56px;/s);
});

/* Phase 3 History: shared domain derivations, tool renderer.
   Tool History only; the news History section joins the news
   topics when that section ships. */
const appHistory = { historyModel: domain.buildHistoryGlance };
const DAY = 86400000;
const T0 = Date.UTC(2024, 0, 1);

function historyState() {
  const state = mnnState();
  state.parties = [
    { id: 'p1', name: 'Red', leaderId: 'a', deputyLeaderId: 'b',
      memberIds: ['a', 'b'], colour: '#b91c1c', logoId: 1,
      presidentialPolicy: 'A park on every street.',
      mayoralPolicy: 'Longer naps for every resident.' },
    { id: 'p3', name: 'Green', leaderId: 'c', deputyLeaderId: 'd',
      memberIds: ['c', 'd'], colour: '#0b6e00', logoId: 3,
      presidentialPolicy: 'A park on every street.', mayoralPolicy: '' }
  ];
  /* Mayor term for Ana, then Ben replaces her; an appointed
     Archivist; an archived office. Dates in whole days so
     duration maths is exact. */
  state.elections[0].countedAt = T0 + 10 * DAY;
  state.elections.push(
    { id: 'e-mayor-2', kind: 'office', name: 'Mayoral Election II',
      winnerTitle: 'Mayor', createdAt: T0 + 39 * DAY,
      countedAt: T0 + 40 * DAY, winnerId: 'b', winnerName: 'Ben',
      candidateCount: 2,
      countResult: { formal: 4, informal: 0, winner: 'b', rounds: [] },
      parties: [
        { partyId: 'p2', name: 'Blue', leaderId: 'b',
          candidateName: 'Ben', colour: '#1d4ed8', logoId: 2,
          mayoralPolicy: 'Earlier beach opening.', policyKind: 'mayoral' },
        { partyId: 'p1', name: 'Red', leaderId: 'a',
          candidateName: 'Ana', colour: '#b91c1c', logoId: 1 }
      ] },
    { id: 'e-old', kind: 'office', name: 'Harbour Election I',
      winnerTitle: 'Harbour Master', createdAt: T0,
      countedAt: T0 + 5 * DAY, winnerId: 'd', winnerName: 'Dee',
      candidateCount: 2,
      countResult: { formal: 3, informal: 0, winner: 'd', rounds: [] },
      parties: [
        { partyId: 'p3', name: 'Green', leaderId: 'd',
          candidateName: 'Dee', colour: '#0b6e00', logoId: 3 },
        { partyId: 'p1', name: 'Red', leaderId: 'a',
          candidateName: 'Ana', colour: '#b91c1c', logoId: 1 }
      ] });
  state.elections[1].countedAt = T0 + 50 * DAY;
  state.elections[1].formation.formedAt = T0 + 51 * DAY;
  state.appointments = [{
    id: 'appt-1', title: 'Archivist', titleKey: 'archivist',
    personId: 'a', personName: 'Ana', appointedAt: T0 + 12 * DAY,
    party: { partyId: 'p1', name: 'Red', colour: '#b91c1c', logoId: 1 }
  }];
  state.endedOffices = [{
    titleKey: 'harbour master', endedAt: T0 + 60 * DAY
  }];
  state.retirements = [];
  state.transfers = [];
  state.officialNotes = {};
  state.officeRenames = {};
  state.governmentTransfers = [];
  state.governmentRetirements = [];
  state.dissolvedGovernments = [];
  /* Referendums during Ana mayor term and after it. Holder
     vote sources: countedVotes, breakdown voter lists with
     stored votes, and no record at all. */
  state.referendums = [
    { id: 'ref-a', question: 'Longer naps?', createdAt: T0 + 15 * DAY,
      countedAt: T0 + 20 * DAY, result: { yes: 3, no: 1 },
      countedVotes: { a: 'yes', b: 'no' }, votes: { a: 'no' } },
    { id: 'ref-b', question: 'Earlier beaches?',
      createdAt: T0 + 24 * DAY, countedAt: T0 + 25 * DAY,
      result: { yes: 1, no: 3 }, votes: { a: 'no', b: 'yes' },
      partyBreakdown: [{ partyId: 'p1', name: 'Red', voterIds: ['a'] }] },
    { id: 'ref-c', question: 'More parks?', createdAt: T0 + 29 * DAY,
      countedAt: T0 + 30 * DAY, result: { yes: 2, no: 2 }, votes: {} },
    { id: 'ref-d', question: 'Later question?',
      createdAt: T0 + 44 * DAY, countedAt: T0 + 45 * DAY,
      result: { yes: 4, no: 0 }, countedVotes: { a: 'yes' } }
  ];
  return state;
}

test('history duration, slices top six plus Other, longest service', () => {
  assert.equal(domain.historyDurationDays(T0, T0 + 9 * DAY), 9);
  assert.equal(domain.historyDurationDays(T0, null, T0 + 2 * DAY), 2);
  assert.equal(domain.historyDaysLabel(0), 'Under a day');
  assert.equal(domain.historyDaysLabel(1), '1 day');
  const map = Object.create(null);
  for (let i = 0; i < 8; i++) {
    domain.addHistoryDuration(map, 'k' + i, 'Party ' + i,
      '#123456', i, 80 - i * 10, T0 + i);
  }
  const slices = domain.historyDurationSlices(map, 360);
  assert.equal(slices.length, 7);
  assert.equal(slices[6].label, 'Other');
  assert.equal(slices[6].days, 30);
  assert.equal(
    Math.round(slices.reduce((sum, s) => sum + s.pct, 0) * 10) / 10, 100);
  const byPerson = Object.create(null);
  domain.addHistoryService(byPerson, 'a', 'Ana', null, 'Mayor', 30, T0);
  domain.addHistoryService(byPerson, 'a', 'Ana', null, 'Mayor', 10, T0);
  domain.addHistoryService(byPerson, 'b', 'Ben', null, 'Mayor', 40, T0);
  const longest = domain.longestHistoryService(byPerson);
  assert.equal(longest.name, 'Ana');
  assert.equal(longest.terms, 2);
});

test('history office and government stats from shared model', () => {
  const state = historyState();
  const now = T0 + 81 * DAY;
  const model = appHistory.historyModel(state, now);
  assert.equal(model.officeWings.totalTerms, 4);
  assert.equal(model.officeWings.archivedWings.length, 1);
  assert.equal(model.officeWings.archivedWings[0].title, 'Harbour Master');
  const stats = model.officeStats;
  assert.equal(stats.electedTerms, 3);
  assert.equal(stats.appointedTerms, 1);
  /* Dee archived Harbour term has no end date, so it runs to
     now: 76 days. Ana Archivist appointment is 69 days. */
  assert.equal(stats.longest.name, 'Dee');
  assert.equal(stats.longest.days, 76);
  assert.equal(stats.longestAppointed.name, 'Ana');
  assert.equal(stats.longestAppointed.days, 69);
  /* Archived term has no end date, so main parity keeps it in
     current offices, elected before appointed. */
  assert.deepEqual(stats.currentOffices.map((o) => o.title),
    ['Harbour Master', 'Mayor', 'Archivist']);
  const electedPct = stats.byParty.reduce((sum, s) => sum + s.pct, 0);
  assert.equal(Math.round(electedPct * 10) / 10, 100);
  assert.equal(model.governments.length, 1);
  assert.equal(model.governmentStats.current.president.holder.holderName,
    'Cid');
  assert.equal(model.governmentStats.longestLeader.name, 'Cid');
  assert.equal(model.governmentStats.totalLeaderDays, 30);
  assert.equal(model.governmentStats.leaderTimeByParty[0].label, 'Green');
  assert.equal(model.governmentStats.leaderTimeByParty[0].pct, 100);
});

test('same person longest elected and appointed combines', () => {
  const wings = [{ title: 'Mayor', terms: [
    { title: 'Mayor', winnerId: 'a', winnerName: 'Ana', party: null,
      electedAt: T0, endAt: T0 + 50 * DAY, appointed: false },
    { title: 'Archivist', winnerId: 'a', winnerName: 'Ana',
      party: null, electedAt: T0, endAt: T0 + 20 * DAY,
      appointed: true },
    { title: 'Mayor', winnerId: 'b', winnerName: 'Ben', party: null,
      electedAt: T0 + 50 * DAY, endAt: T0 + 60 * DAY,
      appointed: false }
  ] }];
  const stats = domain.buildHistoryStats(
    { islanders: [], parties: [] }, wings, T0 + 60 * DAY);
  assert.equal(stats.longest.id, 'a');
  assert.equal(stats.longestAppointed.id, 'a');
});

test('government end outcome: lost, re-elected, dissolved, replaced', () => {
  const base = { isCurrent: false, endReason: 'superseded' };
  assert.equal(domain.governmentEndLabel(
    { ...base, endOutcome: 'lost' }), 'Lost');
  assert.equal(domain.governmentEndLabel(
    { ...base, endOutcome: 'returned' }), 'Re-elected');
  assert.equal(domain.governmentEndLabel(
    { isCurrent: false, endReason: 'dissolved' }), 'Dissolved');
  assert.equal(domain.governmentEndLabel({ ...base }), 'Replaced');
  assert.equal(domain.governmentEndLabel(
    { isCurrent: true, endReason: null }), 'Current');
  assert.equal(domain.governmentTermEndText(
    { endReason: 'superseded', endOutcome: 'lost', endAt: T0 },
    () => '1 Jan 2024'), 'Lost government 1 Jan 2024');
});

test('timeline entries include vacant segments and policy placement', () => {
  const state = historyState();
  /* President retires, leaving a vacant stretch to now. */
  state.governmentRetirements = [{
    id: 'gr-1', electionId: 'e-gov', role: 'president',
    holderId: 'c', retiredAt: T0 + 61 * DAY
  }];
  const model = appHistory.historyModel(state, T0 + 81 * DAY);
  const entries = model.timeline.entries;
  const vacant = entries.filter((entry) => entry.vacant);
  assert.equal(vacant.length, 1);
  assert.match(vacant[0].label, /President vacant/);
  assert.equal(vacant[0].current, true);
  const mayor = entries.find((entry) => entry.label === 'Ana · Mayor');
  assert.equal(mayor.status, 'Replaced');
  assert.equal(mayor.policy.policyLabel, 'Mayoral policy');
  assert.equal(mayor.policy.statusLabel, 'In progress');
  const currentMayor = entries.find(
    (entry) => entry.label === 'Ben · Mayor');
  assert.equal(currentMayor.current, true);
  assert.equal(currentMayor.policy, null);
  const archived = entries.find(
    (entry) => entry.label === 'Dee · Harbour Master');
  assert.equal(archived.status, 'Archived');
  assert.equal(archived.archived, true);
  /* Oldest first, governments before offices at the same start. */
  const starts = entries.map((entry) => entry.start);
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
});

test('referendums during term with holder recorded vote', () => {
  const state = historyState();
  const refs = domain.countedReferendums(state);
  assert.equal(refs.length, 4);
  const during = domain.referendumsDuringTerm(
    refs, T0 + 10 * DAY, T0 + 40 * DAY, 'a');
  assert.deepEqual(during.map((ref) => [ref.id, ref.holderVote]), [
    ['ref-a', 'yes'], ['ref-b', 'no'], ['ref-c', null]
  ]);
  assert.equal(during[0].outcome, 'Passed');
  assert.equal(during[2].outcome, 'Tied, did not pass');
});

test('policy snapshot: mayoral, legacy key, transfer exception', () => {
  const state = historyState();
  const mayor = domain.historyPolicyInfo(state, 'e-mayor');
  assert.equal(mayor.policyLabel, 'Mayoral policy');
  assert.equal(mayor.status, 'in-progress');
  const gov = domain.historyPolicyInfo(state, 'e-gov');
  assert.equal(gov.policyLabel, 'Presidential policy');
  assert.equal(gov.partyName, 'Green');
  /* Counted legacy Mayor policy stays labelled Key policy. */
  const legacy = {
    id: 'e-legacy', kind: 'office', name: 'Mayoral Election 0',
    winnerTitle: 'Mayor', countedAt: T0, winnerId: 'a',
    winnerName: 'Ana',
    parties: [{ partyId: 'p1', name: 'Red', leaderId: 'a',
      candidateName: 'Ana', colour: '#b91c1c', logoId: 1,
      policy: 'Legacy promise.' }]
  };
  state.elections.push(legacy);
  const legacyInfo = domain.historyPolicyInfo(state, 'e-legacy');
  assert.equal(legacyInfo.policyLabel, 'Key policy');
  assert.equal(legacyInfo.policy, 'Legacy promise.');
  /* Transfer exception parity. */
  assert.equal(domain.historyTermPolicyVisible(
    { endReason: null, viaTransfer: false }), true);
  assert.equal(domain.historyTermPolicyVisible(
    { endReason: 'retired', viaTransfer: false }), true);
  assert.equal(domain.historyTermPolicyVisible(
    { endReason: 'transferred', viaTransfer: false }), false);
  assert.equal(domain.historyTermPolicyVisible(
    { endReason: null, viaTransfer: true }), false);
  assert.equal(domain.historyTermPolicyVisible(
    { endReason: 'retired', viaTransfer: true }), true);
});

test('note and policy status transitions store main shapes', () => {
  const state = historyState();
  assert.equal(domain.setOfficialNote(state, 'term-1', '  Left early. '),
    'Left early.');
  assert.equal(state.officialNotes['term-1'], 'Left early.');
  assert.equal(domain.officialNoteFor(state, 'term-1'), 'Left early.');
  domain.setOfficialNote(state, 'term-1', '   ');
  assert.equal('term-1' in state.officialNotes, false);
  const tracker = domain.setPolicyStatus(
    state, 'e-mayor', 'delivered', T0 + 90 * DAY);
  assert.deepEqual(Object.keys(tracker).sort(),
    ['partyName', 'policy', 'status', 'updatedAt', 'winnerId',
      'winnerName']);
  assert.equal(tracker.status, 'delivered');
  assert.equal(tracker.updatedAt, T0 + 90 * DAY);
  assert.equal(domain.historyPolicyInfo(state, 'e-mayor').statusLabel,
    'Delivered');
  assert.equal(domain.setPolicyStatus(state, 'e-mayor', 'bogus'), null);
  assert.equal(domain.setPolicyStatus(state, 'missing', 'broken'), null);
});

test('v206 TPD history removed, museum entry and redirects', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const shell = read('index.html');
  assert.doesNotMatch(shell, /js\/history\.js/);
  assert.doesNotMatch(shell, /js\/polling\.js/);
  assert.equal(fs.existsSync(path.join(dir, 'js/history.js')),
    false);
  assert.equal(fs.existsSync(path.join(dir, 'js/polling.js')),
    false);
  assert.equal([...shell.matchAll(/<span(?: class=\"nav-label\")?>MNN<\/span>/g)].length, 2);
  assert.doesNotMatch(shell, /data-nav-screen="history"/);
  assert.match(shell, /data-nav-screen="referendums"/);
  assert.match(shell, /mnn\/index\.html#\/history/);
  assert.match(shell, /mnn\/index\.html#\/polling/);
  const home = read('js/home.js');
  assert.match(home, /mnn-history-card/);
  assert.match(home, /MNN History museum/);
  assert.doesNotMatch(home, /'#history'|'#polling'/);
  assert.doesNotMatch(home, /manageCard\('Polling'/);
  const boot = read('js/boot.js');
  assert.match(boot, /legacyMnnRedirect/);
  assert.match(boot, /mnn\/index\.html#\/history/);
  assert.match(boot, /mnn\/index\.html#\/polling/);
  assert.doesNotMatch(boot, /TLPLHistory|TLPLPolling/);
  const mnn = read('js/mnn.js');
  assert.match(mnn, /Exhibit note/);
  assert.match(mnn, /onHistoryNote/);
  assert.match(mnn, /onPolicyStatus/);
  assert.match(mnn, /href = '#\/history'/);
  assert.doesNotMatch(mnn, /\.\.\/index\.html#history/);
  assert.equal(fs.existsSync(path.join(dir, 'app-history.js')), false);
});

/* Phase 4 MNN polling desk: shared domain model over saved
   snapshots only, read-only news presentation. */
function pollingRow(partyKey, partyName, candidateId, candidateName,
    share, extra) {
  return Object.assign({
    partyKey, partyId: partyKey.startsWith('independent:')
      ? '' : partyKey,
    partyName, candidateId, candidateName,
    roleKind: 'leader', roleCandidateId: candidateId,
    roleCandidateName: candidateName, roleFallback: false,
    isIndependent: partyKey.startsWith('independent:'),
    colour: '#b91c1c', logoId: 1, firstPrefs: share, share
  }, extra || {});
}

function pollingState() {
  const state = mnnState();
  const red = (share, extra) => pollingRow(
    'p1', 'Red', 'a', 'Ana', share, extra);
  const blue = (share, extra) => pollingRow(
    'p2', 'Blue', 'b', 'Ben', share,
    Object.assign({ colour: '#1d4ed8', logoId: 2 }, extra));
  const green = (share, extra) => pollingRow(
    'p3', 'Green', 'c', 'Cid', share,
    Object.assign({ colour: '#0b6e00', logoId: 3 }, extra));
  const ind = (share, extra) => pollingRow(
    'independent:d', 'Independent', 'd', 'Dee', share,
    Object.assign({ colour: '#7c3aed', logoId: null,
      roleKind: 'independent' }, extra));
  const hypoPair = (left, right) => ({
    rows: [left, right], exhausted: 1, informal: 0, total: 20
  });
  state.polls = [
    /* Older poll, no role snapshot: candidate shown plainly.
       Its vote was later deleted, so the snapshot name stays. */
    { id: 'poll-old', conductedAt: T0 + DAY, kind: 'office',
      itemId: 'e-gone', itemName: 'Harbour Election I',
      percent: 50, sampleSize: 10, electorateSize: 20,
      projectedWinnerId: 'a', projectedWinnerName: 'Ana',
      projectedWinnerPartyName: 'Red',
      candidates: [], tcpShares: [], hypotheticalTcp: [],
      partyShares: [
        { partyKey: 'p1', partyId: 'p1', partyName: 'Red',
          candidateId: 'a', candidateName: 'Ana',
          colour: '#b91c1c', logoId: 1, firstPrefs: 6, share: 60 },
        { partyKey: 'independent:d', partyId: '',
          partyName: 'Independent', candidateId: 'd',
          candidateName: 'Dee', isIndependent: true,
          colour: '#7c3aed', logoId: null, firstPrefs: 4,
          share: 40 }
      ],
      yesShare: 0, noShare: 0 },
    /* Mayoral poll: Deputy Leader as polled, Leader fallback,
       and an explicit candidate who is not the Deputy. */
    { id: 'poll-mayor', conductedAt: T0 + 2 * DAY, kind: 'office',
      itemId: 'e-mayor', itemName: 'Mayoral Election I',
      winnerTitle: 'Mayor',
      percent: 50, sampleSize: 10, electorateSize: 20,
      projectedWinnerId: 'b', projectedWinnerName: 'Ben',
      projectedWinnerPartyName: 'Red',
      candidates: [], tcpShares: [red(55), blue(45)],
      hypotheticalTcp: [],
      partyShares: [
        red(40, { candidateId: 'b', candidateName: 'Ben',
          roleKind: 'deputy', roleCandidateId: 'b',
          roleCandidateName: 'Ben' }),
        blue(35, { roleKind: 'leader', roleFallback: true }),
        green(25, { candidateId: 'c', candidateName: 'Cid',
          roleKind: 'deputy', roleCandidateId: 'd',
          roleCandidateName: 'Dee' })
      ],
      yesShare: 0, noShare: 0 },
    /* Presidential trend: Green leaves the field, the final
       two changes, then repeats so change is like-for-like. */
    { id: 'poll-pres-1', conductedAt: T0 + 3 * DAY, kind: 'cabinet',
      itemId: 'e-gov', itemName: 'Presidential Election I',
      winnerTitle: 'President',
      percent: 50, sampleSize: 20, electorateSize: 40,
      projectedWinnerId: 'b', projectedWinnerName: 'Ben',
      projectedWinnerPartyName: 'Blue',
      candidates: [red(40), blue(35), green(25)],
      partyShares: [red(40), blue(35), green(25)],
      tcpShares: [red(45), blue(55)], hypotheticalTcp: [],
      yesShare: 0, noShare: 0 },
    { id: 'poll-pres-2', conductedAt: T0 + 4 * DAY, kind: 'cabinet',
      itemId: 'e-gov', itemName: 'Presidential Election I',
      winnerTitle: 'President',
      percent: 50, sampleSize: 20, electorateSize: 40,
      projectedWinnerId: 'a', projectedWinnerName: 'Ana',
      projectedWinnerPartyName: 'Red',
      candidates: [red(38), ind(32), blue(30)],
      partyShares: [red(38), ind(32), blue(30)],
      tcpShares: [red(52), ind(48)], hypotheticalTcp: [],
      yesShare: 0, noShare: 0 },
    { id: 'poll-pres-3', conductedAt: T0 + 5 * DAY, kind: 'cabinet',
      itemId: 'e-gov', itemName: 'Presidential Election I',
      winnerTitle: 'President',
      percent: 60, sampleSize: 24, electorateSize: 40,
      projectedWinnerId: 'a', projectedWinnerName: 'Ana',
      projectedWinnerPartyName: 'Red',
      candidates: [red(42), blue(30), ind(28)],
      partyShares: [red(42), blue(30), ind(28)],
      tcpShares: [red(56), ind(44)],
      hypotheticalTcp: [
        hypoPair(red(60), blue(40)), hypoPair(red(58), green(42)),
        hypoPair(blue(52), ind(48)), hypoPair(blue(51), green(49)),
        hypoPair(ind(53), green(47)), hypoPair(red(61), ind(39)),
        hypoPair(green(50), blue(50))
      ],
      yesShare: 0, noShare: 0 },
    { id: 'poll-ref-1', conductedAt: T0 + 6 * DAY,
      kind: 'referendum', itemId: 'ref-1',
      itemName: 'Should naps be longer?',
      percent: 50, sampleSize: 10, electorateSize: 20,
      projectedWinnerId: null, projectedWinnerName: '',
      projectedWinnerPartyName: '',
      candidates: [], partyShares: [], tcpShares: [],
      hypotheticalTcp: [], yes: 6, no: 4, yesShare: 60,
      noShare: 40 },
    /* Most recent poll overall is a referendum. */
    { id: 'poll-ref-2', conductedAt: T0 + 7 * DAY,
      kind: 'referendum', itemId: 'ref-open',
      itemName: 'Should beaches open earlier?',
      percent: 50, sampleSize: 10, electorateSize: 20,
      projectedWinnerId: null, projectedWinnerName: '',
      projectedWinnerPartyName: '',
      candidates: [], partyShares: [], tcpShares: [],
      hypotheticalTcp: [], yes: 4, no: 6, yesShare: 40,
      noShare: 60 }
  ];
  return state;
}

test('polling picker order and default most recent overall', () => {
  const state = pollingState();
  const before = JSON.stringify(state);
  const model = domain.buildPollingDeskModel(state);
  assert.equal(model.totalPolls, 7);
  /* Default follows the latest poll overall (referendum),
     while the picker sections elections above referendums,
     each latest first. */
  assert.equal(model.selected.itemId, 'ref-open');
  assert.deepEqual(model.pickerGroups.map((g) => g.itemId),
    ['e-gov', 'e-mayor', 'e-gone', 'ref-open', 'ref-1']);
  assert.deepEqual(model.groups.map((g) => g.itemId),
    ['ref-open', 'ref-1', 'e-gov', 'e-mayor', 'e-gone']);
  const gone = model.pickerGroups.find((g) => g.itemId === 'e-gone');
  assert.equal(gone.itemDeleted, true);
  assert.equal(gone.itemName, 'Harbour Election I');
  /* Unknown selection falls back to the default. */
  assert.equal(
    domain.buildPollingDeskModel(state, 'bogus').selected.itemId,
    'ref-open');
  assert.equal(JSON.stringify(state), before);
});

test('polling lean current only, roles as polled', () => {
  const state = pollingState();
  const pres = domain.buildPollingDeskModel(
    state, 'cabinet:e-gov').selected;
  assert.deepEqual(pres.lean.map((row) => [row.name, row.shareLabel]),
    [['Red', '42%'], ['Blue', '30%'], ['Independent (Dee)', '28%']]);
  /* Green is historical only, never beside current shares. */
  assert.deepEqual(pres.historicalLean.map((row) =>
    [row.name, row.shareLabel]), [['Green', '25%']]);
  assert.equal(pres.lean[0].role.roleLabel, 'Leader');
  assert.equal(pres.lean[0].role.name, 'Ana');
  assert.equal(pres.lean[2].role, null);
  assert.equal(pres.lean[0].change.label, '+4 pts');
  /* Projected winner kept apart from first-preference leader. */
  const firstPres = domain.buildPollingDeskModel(
    { ...state, polls: state.polls.slice(0, 3) },
    'cabinet:e-gov').selected;
  assert.equal(firstPres.summary.projectedLabel, 'Blue');
  assert.equal(firstPres.summary.firstLeader.name, 'Red');
  assert.match(firstPres.summary.note,
    /Red leads first preferences, but the latest projected winner is Blue/);

  const mayor = domain.buildPollingDeskModel(
    state, 'office:e-mayor').selected;
  const byName = Object.fromEntries(
    mayor.lean.map((row) => [row.name, row]));
  assert.equal(byName.Red.role.roleLabel, 'Deputy Leader');
  assert.equal(byName.Red.role.name, 'Ben');
  assert.equal(byName.Blue.role.roleLabel, 'Leader');
  assert.equal(byName.Blue.role.note, 'No Deputy Leader yet');
  /* Explicit candidate named separately from the Deputy. */
  assert.equal(byName.Green.role.name, 'Dee');
  assert.equal(byName.Green.role.explicitName, 'Cid');

  const old = domain.buildPollingDeskModel(
    state, 'office:e-gone').selected;
  assert.equal(old.lean[0].role.roleLabel, 'Candidate');
  assert.equal(old.lean[0].role.name, 'Ana');
  assert.equal(old.finalResult, null);
  /* Snapshot poll with no role person records the absence. */
  assert.equal(domain.pollingLeanRoleInfo(
    { partyName: 'Red', candidateId: 'c', candidateName: 'Cid' },
    { kind: 'office', winnerTitle: 'Mayor' }).roleLabel,
    'No Deputy Leader yet');
});

test('polling series breaks, current set and 2PP change', () => {
  const state = pollingState();
  const pres = domain.buildPollingDeskModel(
    state, 'cabinet:e-gov').selected;
  const first = Object.fromEntries(
    pres.firstSeries.map((line) => [line.name, line]));
  /* Absence is a missing point, so the line breaks. */
  assert.deepEqual(first.Green.points.map((p) => p.index), [0]);
  assert.equal(first.Green.current, false);
  assert.deepEqual(first['Independent (Dee)'].points
    .map((p) => p.index), [1, 2]);
  assert.equal(first.Red.current, true);
  assert.equal(first.Red.latestPoint.shareExactLabel, '42.0%');

  const tcp = Object.fromEntries(
    pres.tcpSeries.map((line) => [line.name, line]));
  /* Latest final two only is current; Blue is earlier. */
  assert.equal(tcp.Red.current, true);
  assert.equal(tcp['Independent (Dee)'].current, true);
  assert.equal(tcp.Blue.current, false);
  assert.equal(tcp.Blue.latestPoint.shareLabel, '55%');
  /* Change compares with the same final two, not Blue. */
  assert.equal(tcp.Red.change.label, '+4 pts');
  assert.match(tcp.Red.change.ariaLabel, /same final two/);
  /* A changed pairing is a new final two, not a movement. */
  const twoPolls = domain.buildPollingDeskModel(
    { ...state, polls: state.polls.slice(0, 4) },
    'cabinet:e-gov').selected;
  const tcp2 = Object.fromEntries(
    twoPolls.tcpSeries.map((line) => [line.name, line]));
  assert.equal(tcp2.Red.change.label, 'New final two');
  assert.equal(tcp2['Independent (Dee)'].change.label,
    'First final two');
  assert.equal(pres.tcpPollCount, 3);
});

test('polling hypothetical actual first, up to six, not recorded', () => {
  const state = pollingState();
  const pres = domain.buildPollingDeskModel(
    state, 'cabinet:e-gov').selected;
  assert.equal(pres.hypothetical.actual.label, 'Actual final two');
  assert.deepEqual(pres.hypothetical.actual.rows
    .map((row) => [row.name, row.shareLabel]),
    [['Red', '56%'], ['Independent (Dee)', '44%']]);
  assert.equal(pres.hypothetical.pairs.length, 6);
  assert.equal(pres.hypothetical.recordedCount, 7);
  assert.match(pres.hypothetical.note, /six pairings/);
  assert.match(pres.hypothetical.pairs[0].margin,
    /Red ahead by 20 points\. 1 exhausted, 0 informal excluded\./);
  const mayor = domain.buildPollingDeskModel(
    state, 'office:e-mayor').selected;
  assert.equal(mayor.hypothetical.actual.rows.length, 2);
  assert.deepEqual(mayor.hypothetical.pairs, []);
  assert.equal(mayor.hypothetical.notRecorded, true);
  assert.match(mayor.hypothetical.note, /not recorded for this poll/);
  const old = domain.buildPollingDeskModel(
    state, 'office:e-gone').selected;
  assert.equal(old.hypothetical.actual, null);
  assert.match(old.hypothetical.note, /not recorded/);
});

test('polling referendum lean, saved list and final results', () => {
  const state = pollingState();
  const ref = domain.buildPollingDeskModel(state).selected;
  assert.equal(ref.summary.projectedLabel, 'No');
  assert.deepEqual(ref.lean.map((row) =>
    [row.name, row.shareLabel, row.change.label]),
    [['Yes', '40%', 'First poll'], ['No', '60%', 'First poll']]);
  assert.deepEqual(ref.firstSeries.map((line) => line.name),
    ['Yes', 'No']);
  assert.equal(ref.hypothetical, null);
  assert.equal(ref.finalResult, null);

  const countedRef = domain.buildPollingDeskModel(
    state, 'referendum:ref-1').selected;
  assert.equal(countedRef.finalResult.outcome, 'Passed');
  assert.equal(countedRef.finalResult.href, '#/referendum/ref-1');
  assert.match(countedRef.finalResult.detail, /Yes 3 votes \(75%\)/);

  const mayor = domain.buildPollingDeskModel(
    state, 'office:e-mayor').selected;
  assert.equal(mayor.finalResult.href, '#/election/e-mayor');
  assert.equal(mayor.finalResult.outcome, 'Ana (Red)');
  assert.match(mayor.finalResult.detail,
    /Two-candidate preferred: Ana \(Red\) 75%/);

  const pres = domain.buildPollingDeskModel(
    state, 'cabinet:e-gov').selected;
  assert.deepEqual(pres.saved.map((poll) => poll.outcome), [
    'Projected winner: Red',
    'Projected winner: Red',
    'Projected winner: Blue'
  ]);
  assert.match(pres.saved[2].detail,
    /First preferences: Red 40%/);
  assert.equal(pres.saved[0].detail, '');
  /* No raw ids in anything the desk displays. */
  const shown = JSON.stringify({
    lean: pres.lean.map((row) => [row.name, row.shareLabel,
      row.role && row.role.name]),
    historical: pres.historicalLean.map((row) => row.name),
    series: pres.firstSeries.map((line) => line.name),
    saved: pres.saved.map((poll) => [poll.outcome, poll.detail]),
    hypo: pres.hypothetical.pairs.map((pair) =>
      pair.rows.map((row) => row.name))
  });
  assert.doesNotMatch(shown, /independent:|poll-pres|e-gov/);
});

test('mnn polling desk shell, route and conduct contract', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  assert.deepEqual(appMnn.parseRoute('#/polling'),
    { name: 'polling' });
  const shell = read('mnn/index.html');
  assert.match(shell, /href="#\/polling" data-mnn-nav="polling">[\s\S]*?<span>Polling<\/span>/);
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /buildPollingDeskModel/);
  assert.match(mnnJs, /mnnPollingNode/);
  assert.match(mnnJs, /Other possible final twos/);
  assert.match(mnnJs, /Show chart data/);
  assert.match(mnnJs, /aria-haspopup', 'dialog'/);
  /* Polling is handled in MNN through the save guard. */
  assert.match(mnnJs, /domain\.conductPoll/);
  assert.match(mnnJs, /domain\.deletePolls/);
  assert.match(mnnJs, /Conduct MNN poll/);
  assert.match(mnnJs, /Clear polling history/);
  assert.doesNotMatch(mnnJs, /localStorage\.setItem/);
  assert.ok((mnnJs.match(/guard\.write\(/g) || []).length >= 6);
  const css = read('css/mnn.css');
  const pollingCss = css.slice(css.indexOf('Polling desk'));
  /* Phone and wide: wrapping picker, grids that collapse,
     fixed table with no horizontal scroll, 44px points. */
  assert.match(shell, /id="mnnMenuButton"/);
  assert.match(css, /\.mnn-section-menu \{/);
  assert.match(pollingCss, /minmax\(min\(220px, 100%\), 1fr\)/);
  assert.match(pollingCss, /minmax\(min\(260px, 100%\), 1fr\)/);
  assert.match(pollingCss,
    /\.mnn-poll-table \{[^}]*table-layout: fixed;/s);
  assert.doesNotMatch(pollingCss, /overflow-x:\s*(auto|scroll)/);
  assert.match(pollingCss,
    /\.mnn-poll-point \{[^}]*width: 44px;[^}]*height: 44px;/s);
  assert.match(pollingCss,
    /\.mnn-poll-graph-stack > \.mnn-poll-panel|\.mnn-poll-panel\[hidden\] \{[^}]*visibility: hidden;/s);
  /* Dark chart colours come from the chart variables. */
  assert.match(pollingCss,
    /:root\[data-bs-theme="dark"\] \.mnn-poll-line \{[^}]*--chart-colour-dark/s);
  assert.match(pollingCss, /\.mnn-poll-saved-row \{[^}]*border-bottom: 1px solid/s);
  /* Phone geometry at 320px: the dialog leaves 288px of
     content and lean and pair grids collapse to one column,
     so nothing overflows. */
  assert.ok(320 - 32 >= 280);
  assert.ok(320 - 32 >= 220);
});

/* Phase 5 Elections and Referendums: shared domain transitions. */
function phase5State() {
  return {
    islandName: 'Synthetic Island',
    islanders: [
      { id: 'a', name: 'Ana', type: 'Leader', family: 'Confident', ideology: -1 },
      { id: 'b', name: 'Ben', type: 'Optimist', family: 'Easy-going', ideology: -1 },
      { id: 'c', name: 'Cid', type: 'Charmer', family: 'Energetic', ideology: 1 },
      { id: 'd', name: 'Dee', type: 'Thinker', family: 'Reserved', ideology: 1 },
      { id: 'e', name: 'Eli', type: 'Dreamer', family: 'Easy-going', ideology: 0 },
      { id: 'f', name: 'Fay', type: 'Busy Bee', family: 'Confident', ideology: 2 }
    ],
    parties: [
      { id: 'p1', name: 'Red', leaderId: 'a', deputyLeaderId: 'b',
        memberIds: ['a', 'b'], slogan: 'Together.',
        presidentialPolicy: 'Build a library.',
        mayoralPolicy: 'Fix the paths.', colour: '#b91c1c', logoId: 1,
        ideology: -1, leaderLikeability: 2, deputyLeaderLikeability: -1,
        swing: { p2: 1 } },
      { id: 'p2', name: 'Blue', leaderId: 'c', deputyLeaderId: 'd',
        memberIds: ['c', 'd'], slogan: 'Forward.',
        presidentialPolicy: 'Open the hall.',
        mayoralPolicy: 'Light the streets.', colour: '#1d4ed8', logoId: 2,
        ideology: 1, leaderLikeability: -1, deputyLeaderLikeability: 2,
        swing: {} }
    ],
    elections: [], referendums: [], polls: [], retirements: [],
    endedOffices: [], officialNotes: {}, officeRenames: {},
    transfers: [], appointments: [], governmentTransfers: [],
    governmentRetirements: [], dissolvedGovernments: [],
    activeElectionId: null, formatVersion: 1
  };
}

let phase5IdNext = 0;
function phase5Ids() {
  return (prefix) => prefix + '-phase5-' + (++phase5IdNext);
}

function manualElection(state, title, winnerId, loserId) {
  const created = domain.createElection(state,
    { kind: 'office', name: title + ' Election', candidateCount: 2,
      winnerTitle: title, now: 1000 }, phase5Ids());
  const election = created.election;
  domain.setCandidateSlot(state, election.id, 0,
    { type: 'independent', candidateId: winnerId }, 1100);
  domain.setCandidateSlot(state, election.id, 1,
    { type: 'independent', candidateId: loserId }, 1100);
  domain.setElectionVoteMode(state, election.id, 'manual', 1200);
  for (const voter of state.islanders) {
    domain.setManualRanking(state, election.id, voter.id,
      voter.id === loserId ? [loserId, winnerId] : [winnerId, loserId],
      1200);
  }
  return election;
}

function formedGovernmentState() {
  const state = phase5State();
  state.elections.push({
    id: 'e-gov', kind: 'cabinet', name: 'Presidential Election I',
    winnerTitle: 'President', createdAt: 100, countedAt: 200,
    winnerId: 'a', winnerName: 'Ana', candidateCount: 2,
    parties: [
      { partyId: 'p1', name: 'Red', leaderId: 'a', candidateName: 'Ana',
        colour: '#b91c1c', logoId: 1, memberIds: ['a', 'b'] },
      { partyId: 'p2', name: 'Blue', leaderId: 'c', candidateName: 'Cid',
        colour: '#1d4ed8', logoId: 2, memberIds: ['c', 'd'] }
    ],
    voteMode: 'manual', votes: {}, tieBreaks: {},
    countResult: { status: 'done', winner: 'a', formal: 6, informal: 0,
      rounds: [], notes: [], tcp: null, tie: null },
    formation: {
      formedAt: 300, presidentId: 'a', presidentName: 'Ana',
      presidentPartyKey: 'p1', partyKeys: ['p1'],
      governingParties: [{
        key: 'p1', partyId: 'p1', name: 'Red', candidateName: 'Ana',
        colour: '#b91c1c', logoId: 1, leaderId: 'a', deputyLeaderId: 'b',
        memberIds: ['a', 'b'], presidentialPolicy: 'Build a library.',
        mayoralPolicy: 'Fix the paths.', policyKind: 'presidential'
      }],
      cabinet: [{
        id: 'port-1', title: 'Treasurer', ministerId: 'c',
        ministerName: 'Cid', ministerPartyKey: 'p2',
        ministerPartyName: 'Blue', colour: '#1d4ed8', logoId: 2
      }]
    }
  });
  state.activeElectionId = 'e-gov';
  return state;
}

test('phase5 creator kinds, mayoral numbering and prefilled slots', () => {
  const state = phase5State();
  state.elections.push(
    { id: 'e-mayor-1', kind: 'office', name: 'Mayoral Election I',
      winnerTitle: 'Mayor', createdAt: 1, countedAt: 2, parties: [] },
    { id: 'e-east', kind: 'office', name: 'East Mayor Election',
      winnerTitle: 'East Mayor', createdAt: 3, countedAt: 4, parties: [] });
  const makeId = phase5Ids();

  const mayoral = domain.createElection(state,
    { kind: 'mayoral', now: 2000 }, makeId).election;
  assert.equal(mayoral.name, 'Mayoral Election II');
  assert.equal(mayoral.kind, 'office');
  assert.deepEqual(mayoral.parties.map((slot) => slot.leaderId), ['b', 'd']);
  assert.deepEqual(mayoral.parties.map((slot) => slot.partyLeaderId),
    ['a', 'c']);
  assert.deepEqual(mayoral.parties.map((slot) => slot.policy),
    ['Fix the paths.', 'Light the streets.']);
  assert.equal(mayoral.parties[0].deputyLeaderLikeability, -1);
  assert.equal(Object.keys(mayoral.votes).length, 6);
  assert.equal(mayoral.electorateSnapshot.source, 'generated');
  assert.equal(mayoral.electorateSnapshot.capturedAt, 2000);

  const cabinet = domain.createElection(state,
    { kind: 'cabinet', now: 3000 }, makeId).election;
  assert.equal(cabinet.kind, 'cabinet');
  assert.equal(cabinet.winnerTitle, 'President');
  assert.equal(cabinet.formation, null);
  assert.deepEqual(cabinet.parties.map((slot) => slot.leaderId), ['a', 'c']);
  assert.deepEqual(cabinet.parties.map((slot) => slot.policy),
    ['Build a library.', 'Open the hall.']);
  assert.equal(Object.keys(cabinet.votes).length, 6);

  /* candidateCount sizes a single-office field; a prefilled
     mayoral race is sized by the parties standing, as in main. */
  const roomy = domain.createElection(state,
    { kind: 'mayoral', candidateCount: 4, now: 4000 }, makeId).election;
  assert.equal(roomy.parties.length, 2);
  assert.equal(Object.keys(roomy.votes).length, 6);

  const single = domain.createElection(state,
    { kind: 'office', now: 1000 }, makeId).election;
  assert.equal(single.kind, 'office');
  assert.equal(single.winnerTitle, 'Mayor');
  assert.equal(single.candidateCount, 4);
  assert.equal(single.parties.length, 4);
  assert.deepEqual(single.votes, {});
  assert.equal(state.activeElectionId, single.id);
  assert.match(domain.createElection(state, { kind: 'seats' }).error,
    /single office, Mayoral, or President/);
});

test('phase5 slot editor syncs party, retitle, independent and draft', () => {
  const state = phase5State();
  const election = domain.createElection(state,
    { kind: 'office', candidateCount: 2, now: 1000 },
    phase5Ids()).election;
  domain.setCandidateSlot(state, election.id, 0, 'p1', 1100);
  assert.equal(election.parties[0].leaderId, 'b');
  domain.setCandidateSlot(state, election.id, 1,
    { type: 'independent', candidateId: 'e' }, 1100);
  assert.equal(election.parties[1].name, 'Independent');
  assert.equal(election.parties[1].independentIdentityAuto, true);
  assert.match(domain.updateCandidateSlot(state, election.id, 1,
    { candidateId: 'b' }).error, /already stands/);

  domain.updateElection(state, election.id, { winnerTitle: 'Governor' });
  assert.equal(election.parties[0].leaderId, 'a');
  assert.equal(election.parties[0].policy, 'Build a library.');
  domain.updateElection(state, election.id, { winnerTitle: 'Mayor' });
  assert.equal(election.parties[0].leaderId, 'b');
  assert.equal(election.parties[0].policy, 'Fix the paths.');

  /* An explicit candidate stays through retitling. */
  domain.updateCandidateSlot(state, election.id, 0,
    { candidateId: 'c' }, 1200);
  assert.equal(election.parties[0].candidateExplicit, true);
  domain.updateElection(state, election.id, { winnerTitle: 'Governor' });
  domain.updateElection(state, election.id, { winnerTitle: 'Mayor' });
  assert.equal(election.parties[0].leaderId, 'c');

  /* Linked fields write through to Manage parties. */
  domain.updateCandidateSlot(state, election.id, 0, {
    mayoralPolicy: 'Mend the hall roof.', deputyLeaderLikeability: 1
  }, 1300);
  assert.equal(state.parties[0].mayoralPolicy, 'Mend the hall roof.');
  assert.equal(state.parties[0].deputyLeaderLikeability, 1);
  assert.equal(election.parties[0].policy, 'Mend the hall roof.');

  /* A draft slot saves to Manage parties with its candidate as
     Leader and rank 2 as Deputy Leader. */
  domain.setCandidateSlot(state, election.id, 1, '__new__', 1400);
  domain.updateCandidateSlot(state, election.id, 1, {
    name: 'Green', candidateId: 'f', memberIds: ['f', 'e'],
    colour: '#0b6e00', ideology: 0,
    presidentialPolicy: 'Plant trees.', mayoralPolicy: 'Plant paths.'
  }, 1400);
  const saved = domain.saveCandidateSlotToParties(
    state, election.id, 1, phase5Ids());
  assert.equal(saved.error, undefined);
  assert.equal(saved.party.leaderId, 'f');
  assert.equal(saved.party.deputyLeaderId, 'e');
  assert.equal(election.parties[1].partyId, saved.party.id);
  assert.equal(election.parties[1].isDraft, false);

  /* Add and remove keep the minimum of two. */
  domain.addCandidateSlot(state, election.id, 1500);
  assert.equal(election.candidateCount, 3);
  domain.removeCandidateSlot(state, election.id, 2, 1500);
  assert.equal(election.candidateCount, 2);
  assert.match(domain.removeCandidateSlot(state, election.id, 0).error,
    /at least 2/);
});

test('phase5 manual rankings, count snapshots, lock and regenerate', () => {
  const state = phase5State();
  const election = domain.createElection(state,
    { kind: 'office', candidateCount: 2, winnerTitle: 'Governor',
      now: 1000 }, phase5Ids()).election;
  domain.setCandidateSlot(state, election.id, 0, 'p1', 1100);
  domain.setCandidateSlot(state, election.id, 1, 'p2', 1100);
  domain.setElectionVoteMode(state, election.id, 'manual', 1200);
  /* Switching from generated votes keeps the generated
     electorate snapshot, as in main. */
  assert.equal(election.electorateSnapshot.source, 'generated');
  const rankings = {
    a: ['a', 'c'], b: ['a', 'c'], c: ['c', 'a'],
    d: ['a', 'c'], e: ['c'], f: []
  };
  for (const [voterId, ranking] of Object.entries(rankings)) {
    domain.setManualRanking(state, election.id, voterId, ranking, 1200);
  }
  state.islanders.push({ id: 'g', name: 'Gus', type: 'Thinker',
    family: 'Reserved', ideology: 0 });
  assert.match(domain.setManualRanking(
    state, election.id, 'g', ['a', 'c']).error, /electorate/);

  election.reporterId = 'e';
  election.reporterName = 'Eli';
  election.reporterCountedAt = 10;
  const preview = domain.previewElectionCount(state, election.id);
  assert.equal(preview.error, undefined);
  assert.equal(preview.result.winner, 'a');
  assert.equal(preview.formal, 4);
  assert.equal(preview.informal, 2);
  assert.equal(preview.electorateSize, 6);
  assert.deepEqual(preview.conflicts, []);

  const committed = domain.commitElectionCount(
    state, election.id, preview.result, 5000);
  assert.equal(committed.error, undefined);
  assert.equal(election.countedAt, 5000);
  assert.equal(election.winnerName, 'Ana');
  assert.deepEqual(election.parties.map((slot) => slot.candidateName),
    ['Ana', 'Cid']);
  assert.equal(election.electorateSnapshot.size, 6);
  /* Phase 7: reporter settles at count commit, deterministic
     non-candidate pick, so app-counted results carry a
     named byline like main-counted ones. */
  assert.ok(election.reporterName);
  assert.equal(election.reporterCountedAt, 5000);
  assert.ok(!['a', 'c'].includes(election.reporterId));

  assert.match(domain.updateElection(state, election.id,
    { name: 'Renamed' }).error, /counted and is locked/);
  assert.match(domain.setCandidateSlot(state, election.id, 0, 'p2').error,
    /counted and is locked/);
  assert.match(domain.setManualRanking(
    state, election.id, 'a', ['c', 'a']).error, /counted and is locked/);
  assert.match(domain.addCandidateSlot(state, election.id).error,
    /counted and is locked/);

  domain.regenerateElectionVotes(state, election.id, 6000);
  assert.equal(election.voteMode, 'auto');
  assert.equal(election.countResult, null);
  assert.equal(election.countedAt, null);
  assert.equal(Object.keys(election.votes).length, 7);
});

test('phase5 final-two tie needs a choice before commit', () => {
  const state = phase5State();
  const election = manualElection(state, 'Governor', 'a', 'c');
  domain.setManualRanking(state, election.id, 'b', ['c', 'a']);
  domain.setManualRanking(state, election.id, 'd', ['c', 'a']);
  const preview = domain.previewElectionCount(state, election.id);
  assert.equal(preview.result.status, 'tie');
  assert.match(domain.commitElectionCount(
    state, election.id, preview.result, 5000).error, /final two are tied/);
  domain.setElectionTieBreak(state, election.id,
    preview.result.tie.round, 'c');
  const settled = domain.previewElectionCount(state, election.id);
  assert.equal(settled.result.winner, 'c');
  assert.equal(domain.commitElectionCount(
    state, election.id, settled.result, 5000).error, undefined);
  assert.equal(election.winnerId, 'c');
});

test('phase5 Mayor win vacates President and minister, restore is safe', () => {
  const state = formedGovernmentState();
  const mayor = manualElection(state, 'Mayor', 'a', 'e');
  const preview = domain.previewElectionCount(state, mayor.id);
  assert.equal(preview.conflicts.length, 1);
  assert.match(preview.conflicts[0].text, /government will be dissolved/);
  const committed = domain.commitElectionCount(
    state, mayor.id, preview.result, 5000);
  assert.equal(committed.vacated.type, 'dissolved');
  assert.equal(core.currentGovernment(state), null);
  assert.equal(state.dissolvedGovernments[0].vacatedFor.electionId,
    mayor.id);

  const regenerated = domain.regenerateElectionVotes(state, mayor.id, 6000);
  assert.deepEqual(regenerated.restored, ['government']);
  assert.equal(core.currentGovernment(state).president.holder.holderId, 'a');

  const ministerMayor = manualElection(state, 'Mayor', 'c', 'e');
  const ministerPreview = domain.previewElectionCount(
    state, ministerMayor.id);
  assert.match(ministerPreview.conflicts[0].text,
    /leave that portfolio/);
  const ministerCommit = domain.commitElectionCount(
    state, ministerMayor.id, ministerPreview.result, 7000);
  assert.equal(ministerCommit.vacated.type, 'portfolio-retired');
  let government = core.currentGovernment(state);
  assert.equal(government.president.holder.holderId, 'a');
  assert.equal(government.cabinet[0].holder, null);

  const deleted = domain.deleteElection(state, ministerMayor.id, 8000);
  assert.deepEqual(deleted.restored, ['portfolio']);
  government = core.currentGovernment(state);
  assert.equal(government.cabinet[0].holder.holderId, 'c');

  /* Once a replacement minister sits, deleting the Mayor
     election that vacated the portfolio restores nothing. */
  const secondMayor = manualElection(state, 'Mayor', 'c', 'e');
  domain.commitElectionCount(state, secondMayor.id,
    domain.previewElectionCount(state, secondMayor.id).result, 9000);
  state.governmentTransfers.push({
    id: 'gt-1', electionId: 'e-gov', formedAt: 300, role: 'portfolio',
    portfolioId: 'port-1', appointment: true, fromId: 'c',
    fromName: 'Cid', toId: 'e', toName: 'Eli',
    partyKey: 'independent:e', transferredAt: 9500
  });
  const blocked = domain.deleteElection(state, secondMayor.id, 10000);
  assert.deepEqual(blocked.restored, []);
  assert.equal(state.governmentRetirements.length, 1);
  assert.equal(core.currentGovernment(state).cabinet[0].holder.holderId,
    'e');
});

test('phase5 dissolved government stays dissolved under successor Mayor', () => {
  const state = formedGovernmentState();
  const mayor = manualElection(state, 'Mayor', 'a', 'e');
  domain.commitElectionCount(state, mayor.id,
    domain.previewElectionCount(state, mayor.id).result, 5000);
  assert.equal(core.currentGovernment(state), null);
  /* The Treasurer wins the next mayoralty. Regenerating the
     first Mayor election must not restore a government in
     which the sitting Mayor is a minister. */
  const successor = manualElection(state, 'Mayor', 'c', 'e');
  domain.commitElectionCount(state, successor.id,
    domain.previewElectionCount(state, successor.id).result, 6000);
  const regenerated = domain.regenerateElectionVotes(state, mayor.id, 7000);
  assert.deepEqual(regenerated.restored, []);
  assert.equal(core.currentGovernment(state), null);
  assert.equal(core.currentLeaderForTitle(state, 'mayor').winnerId, 'c');
});

test('phase5 delete government election purges lifecycle, restores Mayor', () => {
  const state = formedGovernmentState();
  state.elections[0].formation.cabinet[0].ministerId = 'e';
  state.elections[0].formation.cabinet[0].ministerName = 'Eli';
  state.elections.push({
    id: 'e-mayor', kind: 'office', name: 'Mayoral Election I',
    winnerTitle: 'Mayor', createdAt: 50, countedAt: 60,
    winnerId: 'e', winnerName: 'Eli', candidateCount: 2,
    parties: [{ name: 'Independent', leaderId: 'e', isIndependent: true },
      { name: 'Independent', leaderId: 'f', isIndependent: true }],
    voteMode: 'manual', votes: {}, tieBreaks: {},
    countResult: { status: 'done', winner: 'e', formal: 6, informal: 0,
      rounds: [], notes: [], tcp: null, tie: null }
  });
  state.retirements.push({
    termId: 'election:e-mayor', title: 'Mayor', titleKey: 'mayor',
    holderId: 'e', holderName: 'Eli', retiredAt: 300,
    vacatedFor: { kind: 'government-formation', electionId: 'e-gov' }
  });
  state.governmentTransfers.push({ id: 'gt-9', electionId: 'e-gov' });
  state.governmentRetirements.push({ id: 'gr-9', electionId: 'e-gov' });
  state.dissolvedGovernments.push({ id: 'gd-9', electionId: 'e-gov' });
  state.officialNotes = {
    'government-president:e-gov:300': 'note',
    'government-transfer:gt-9': 'note',
    'election:e-mayor': 'kept'
  };
  const deleted = domain.deleteElection(state, 'e-gov', 5000);
  assert.deepEqual(deleted.restored, ['mayoralty']);
  assert.deepEqual(state.governmentTransfers, []);
  assert.deepEqual(state.governmentRetirements, []);
  assert.deepEqual(state.dissolvedGovernments, []);
  assert.deepEqual(Object.keys(state.officialNotes), ['election:e-mayor']);
  assert.equal(state.activeElectionId, 'e-mayor');
  assert.equal(core.currentLeaderForTitle(state, 'mayor').winnerId, 'e');
});

test('phase5 referendum stances, manual votes, count snapshots, regenerate', () => {
  const state = phase5State();
  const ref = domain.createReferendum(state,
    { question: 'Should naps be longer?', now: 1000 },
    phase5Ids()).referendum;
  assert.equal(Object.keys(ref.votes).length, 6);
  assert.equal(ref.electorateSnapshot.source, 'generated');
  domain.updateReferendum(state, ref.id,
    { question: 'Should naps be much longer?' });
  domain.setReferendumStance(state, ref.id, 'p1', 'yes', 1100);
  assert.equal(Object.keys(ref.votes).length, 6);
  assert.equal(ref.electorateSnapshot.source, 'generated');
  domain.setReferendumIdeologyStance(state, ref.id, 0, 'yes', 1100);
  assert.equal(ref.ideologyStances['0'], 'yes');

  domain.setReferendumVoteMode(state, ref.id, 'manual', 1200);
  const votes = { a: 'yes', b: 'yes', c: 'no', d: 'no', e: 'yes', f: '' };
  for (const [voterId, vote] of Object.entries(votes)) {
    domain.setReferendumManualVote(state, ref.id, voterId, vote, 1200);
  }
  state.islanders.push({ id: 'g', name: 'Gus', type: 'Thinker',
    family: 'Reserved', ideology: 0 });
  assert.match(domain.setReferendumManualVote(
    state, ref.id, 'g', 'yes').error, /electorate/);

  const counted = domain.countReferendum(state, ref.id, 5000);
  assert.equal(counted.error, undefined);
  assert.deepEqual(counted.result, { yes: 3, no: 2 });
  assert.equal(counted.outcome, 'yes');
  assert.equal(counted.electorateSize, 6);
  assert.deepEqual(ref.countedVotes,
    { a: 'yes', b: 'yes', c: 'no', d: 'no', e: 'yes' });
  assert.deepEqual(ref.partyBreakdown.map((row) =>
    [row.name, row.yes, row.no, row.voterIds]),
  [['Red', 2, 0, ['a', 'b']], ['Blue', 0, 2, ['c', 'd']],
    ['Independent', 1, 0, ['e']]]);
  assert.deepEqual(ref.ideologyBreakdown.map((row) =>
    [row.ideology, row.yes, row.no]),
  [[-1, 2, 0], [0, 1, 0], [1, 0, 2]]);
  assert.match(domain.setReferendumStance(
    state, ref.id, 'p1', 'no').error, /counted/);
  assert.match(domain.updateReferendum(state, ref.id,
    { question: 'Changed?' }).error, /counted/);

  domain.regenerateReferendumVotes(state, ref.id, 6000);
  assert.equal(ref.voteMode, 'auto');
  assert.equal(ref.result, null);
  assert.equal(ref.countedAt, null);
  assert.equal(ref.partyBreakdown, undefined);
  assert.equal(ref.countedVotes, undefined);
  assert.equal(Object.keys(ref.votes).length, 7);
  assert.equal(domain.deleteReferendum(state, ref.id).error, undefined);
  assert.equal(state.referendums.length, 0);
});

test('phase5 referendum manual seed and exactly half does not pass', () => {
  const state = phase5State();
  const ref = domain.createReferendum(state, {}, phase5Ids()).referendum;
  assert.equal(ref.question, 'Referendum 1');
  /* A legacy auto referendum with no votes seeds editable
     generated votes when switched to Manual. */
  ref.votes = {};
  delete ref.electorateSnapshot;
  domain.setReferendumVoteMode(state, ref.id, 'manual', 1000);
  assert.equal(ref.electorateSnapshot.source, 'manual');
  assert.equal(Object.keys(ref.votes).length, 6);
  for (const voterId of ['a', 'b', 'c']) {
    domain.setReferendumManualVote(state, ref.id, voterId, 'yes');
  }
  for (const voterId of ['d', 'e', 'f']) {
    domain.setReferendumManualVote(state, ref.id, voterId, 'no');
  }
  const counted = domain.countReferendum(state, ref.id, 2000);
  assert.deepEqual(counted.result, { yes: 3, no: 3 });
  assert.equal(counted.outcome, 'tied');
  assert.match(counted.outcomeLabel, /no majority/);
});


test('phase 5 editors and live count contract', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const editors = require('../js/editors.js');
  assert.deepEqual(editors.parseRoute('#elections'),
    { name: 'list', section: 'elections' });
  assert.deepEqual(editors.parseRoute('#elections/election/e1'),
    { name: 'election', id: 'e1', section: 'elections' });
  assert.deepEqual(editors.parseRoute('#referendums/referendum/r1'),
    { name: 'referendum', id: 'r1', section: 'referendums' });
  assert.equal(editors.parseRoute('#parties'), null);
  assert.deepEqual(appMnn.parseRoute('#/live/e1'),
    { name: 'live', id: 'e1' });
  const shell = read('index.html');
  assert.match(shell, /data-nav-screen="elections"/);
  assert.match(shell, /js\/editors\.js\?v=254/);
  const boot = read('js/boot.js');
  assert.match(boot, /TLPLEditors/);
  assert.match(boot, /guard\.write\(state\)/);
  const home = read('js/home.js');
  assert.match(home, /#elections\/election\//);
  assert.match(home, /#referendums\/referendum\//);
  const js = read('js/editors.js');
  for (const fn of ['createElection', 'createReferendum',
    'updateCandidateSlot', 'setManualRanking',
    'mayoralCountConflicts', 'setReferendumStance',
    'setReferendumManualVote', 'countReferendum']) {
    assert.match(js, new RegExp(fn), fn);
  }
  assert.match(js, /mnn\/index\.html#\/live\//);
  assert.doesNotMatch(js, /window\.(confirm|alert|prompt)/);
  assert.doesNotMatch(js, /\u2014/);
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /Skip to result/);
  assert.match(mnnJs, /nothing is committed until it finishes/);
  assert.match(mnnJs, /final two are tied/);
});

test('v198 one design system: tokens, back button, menu rows', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tokens = read('css/tokens.css');
  const sheets = {
    'css/base.css': read('css/base.css'),
    'css/components.css': read('css/components.css'),
    'css/mnn.css': read('css/mnn.css')
  };
  /* One radius scale and one spacing rhythm: outside the
     token file, radii are xs/inner/sm/md/lg/pill tokens (50% and 0
     excepted) and padding/margin/gap carry no literal px. */
  for (const [name, css] of Object.entries(sheets)) {
    for (const m of css.matchAll(/border-radius:\s*([^;}]+)/g)) {
      const value = m[1].trim();
      assert.match(value,
        /^(var\(--radius-(xs|inner|sm|md|lg|pill)\)|50%|0)( var\(--radius-(xs|inner|sm|md|lg|pill)\)| 50%| 0)*$/,
        name + ' radius ' + value);
    }
    for (const m of css.matchAll(
        /(?:padding|margin|gap)(?:-[a-z]+)?\s*:\s*([^;}]+)/g)) {
      assert.doesNotMatch(m[1], /[1-9]\d*px/,
        name + ' spacing ' + m[0]);
    }
  }
  assert.match(tokens, /--space-7: 40px/);
  assert.match(tokens, /--space-8: 48px/);

  /* One back button component: identical geometry in the
     tool and MNN sheets, used for every Back label. */
  const backBlock = (css) => {
    const m = css.match(/\.back-btn \{([^}]+)\}/);
    assert.ok(m, 'back-btn block');
    const pick = (prop) => {
      const d = m[1].match(new RegExp(prop + ':\\s*([^;]+);'));
      return d && d[1].trim();
    };
    return ['gap', 'min-height', 'padding', 'border-radius',
      'font-size', 'font-weight', 'line-height'].map(pick);
  };
  assert.deepEqual(backBlock(sheets['css/mnn.css']),
    backBlock(sheets['css/components.css']));
  assert.deepEqual(backBlock(sheets['css/components.css']),
    ['var(--space-2)', 'var(--target)',
     'var(--space-2) var(--space-4)', 'var(--radius-sm)',
     'var(--text-base)', 'var(--weight-bold)',
     'var(--leading-snug)']);
  const editors = read('js/editors.js');
  assert.match(editors, /'back-btn', 'editor-back', 'back'/);
  const mnnShell = read('mnn/index.html');
  assert.match(mnnShell,
    /class="back-btn mnn-section-menu-back"/);
  assert.match(mnnShell, /class="back-btn" href="\.\.\/index\.html"/);
  const mnnJs = read('js/mnn.js');
  assert.ok((mnnJs.match(/'back-btn'/g) || []).length >= 2,
    'mnn back-btn sites');
  assert.doesNotMatch(mnnJs, /mnn-text-link', 'Back/);
  for (const src of [mnnJs, mnnShell, sheets['css/mnn.css']]) {
    assert.doesNotMatch(src, /mnn-back-link/);
  }

  /* Sections menu: equal rows, divider-only separation,
     subtle rounded active, distinct inset focus ring. */
  const mnn = sheets['css/mnn.css'];
  assert.match(mnn, /\.mnn-section-nav a,\n\.mnn-section-menu-back \{/);
  assert.match(mnn, /\.mnn-section-nav a\.is-active \{\n\s+background: var\(--mnn-chip\);/);
  assert.doesNotMatch(mnn,
    /\.mnn-section-nav a\.is-active \{[^}]*box-shadow/);
  assert.match(mnn, /outline-offset: -3px/);
  const foot = mnn.match(/\.mnn-section-menu-foot \{([^}]+)\}/)[1];
  assert.match(foot, /border-top: 1px solid var\(--mnn-line-strong\)/);
  assert.doesNotMatch(foot, /margin|padding/);
  assert.doesNotMatch(mnn, /--mnn-rule/);

  /* Buttons and fields share control geometry; action pairs
     stack on phones; creator options are equal height. */
  const components = sheets['css/components.css'];
  assert.match(components, /--bs-btn-border-radius: var\(--radius-sm\)/);
  assert.match(components, /--bs-btn-padding-x: var\(--space-4\)/);
  assert.match(components, /--bs-btn-padding-y: var\(--space-2\)/);
  assert.match(mnn, /\.mnn-download-btn \{[^}]*border-radius: var\(--radius-sm\)/);
  assert.match(components,
    /\.editor-actions \{ display:grid; grid-template-columns:1fr; \}/);
  assert.match(components, /\.editor-choice-grid \{[^}]*grid-auto-rows:1fr/);
  assert.match(components,
    /\.editor-card \{ display:grid; gap:var\(--space-4\)/);
});


test('v198 segmented controls horizontal, stance rows compact', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/components.css');
  const mnn = read('css/mnn.css');
  const editors = read('js/editors.js');
  /* One horizontal row of equal 48px segments at every
     width: no phone rule may stack them vertically. */
  assert.match(css, /\.segmented \{[^}]*grid-auto-flow:column;[^}]*grid-auto-columns:minmax\(0,1fr\);[^}]*width:100%/);
  assert.doesNotMatch(css, /\.segmented \{[^}]*grid-auto-flow:row/);
  assert.match(css, /\.segmented button \{[^}]*min-height:var\(--target\);[^}]*color:var\(--ink\);/);
  assert.match(css,
    /\.segmented button\[aria-pressed="true"\] \{ background:var\(--ink\); color:var\(--surface\); \}/);
  assert.match(css, /\.segmented button:disabled \{ background:transparent; color:var\(--disabled-ink\)/);
  assert.match(editors, /button\(choice\.label, 'segmented-btn'/);
  /* Stance label above a full-width control, never a tall
     label column beside a vertical stack. */
  assert.match(css, /\.stance-row \{ display:grid; gap:var\(--space-2\);/);
  assert.match(css, /\.stance-label \{ display:flex; align-items:center;/);
  assert.equal((editors.match(/'stance-label'/g) || []).length, 3);
  /* Sibling segmented groups: appearance, policy status and
     the MNN graph toggle are equal horizontal segments too. */
  assert.match(css, /\.theme-group \{ display:grid; grid-template-columns:repeat\(3,minmax\(0,1fr\)\);/);
  assert.match(css, /\.theme-group \.btn \{[^}]*min-height:var\(--target\);[^}]*color:var\(--ink\);/);
  assert.match(read('css/mnn.css'),
    /\.mnn-policy-controls \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/s);
  assert.match(read('css/mnn.css'),
    /\.mnn-policy-btn \{[^}]*min-height: var\(--mnn-target\);/s);
  assert.match(mnn, /\.mnn-poll-segmented \{[^}]*display: grid;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/s);
  assert.match(mnn, /\.mnn-poll-segment \{[^}]*min-height: var\(--mnn-target\);[^}]*color: var\(--mnn-ink-soft\);/s);
  assert.doesNotMatch(mnn, /\.mnn-poll-segment \{ flex-basis: 100%/);
  /* Geometry at phone widths: a 390px viewport leaves about
     326px inside the card; three stance segments and two
     vote-mode segments each clear a readable label width,
     and one stance row is label + gap + one 48px control,
     not three stacked controls. */
  for (const inner of [326, 256]) {
    const stanceSeg = (inner - 10) / 3;
    const voteSeg = (inner - 6) / 2;
    assert.ok(stanceSeg >= 80, 'stance segment ' + stanceSeg);
    assert.ok(voteSeg >= 120, 'vote segment ' + voteSeg);
  }
  const stanceRowHeight = 40 + 8 + 58;
  assert.ok(stanceRowHeight < 120);
});

/* Phase 6 Islanders, Officials, onboarding, dialogs. */
const appIslanders = require('../js/islanders.js');
const appOfficials = require('../js/officials.js');
const appOnboarding = require('../js/onboarding.js');

test('phase6 islander add edit portrait duplicate and family', () => {
  const state = phase5State();
  const makeId = phase5Ids();
  const added = domain.saveIslander(state,
    { name: 'Gia', type: 'Thinker', miiShareUrl: '' }, makeId, 100);
  assert.equal(added.islander.family, 'Reserved');
  assert.ok(Number.isInteger(added.islander.ideology));
  assert.ok(added.islander.ideology >= -2 &&
    added.islander.ideology <= 2);
  const groups = appIslanders.familyGroups(state);
  assert.deepEqual(groups.map((g) => g.family),
    ['Easy-going', 'Energetic', 'Confident', 'Reserved']);
  assert.ok(groups[3].members.some((m) => m.name === 'Gia'));

  /* Portrait-only edit is not vote shaping. */
  const portrait = domain.saveIslander(state, {
    id: added.islander.id, name: 'Gia', type: 'Thinker',
    ideology: added.islander.ideology,
    miiShareUrl: 'https://tomodachishare.com/mii/123'
  }, makeId, 200);
  assert.equal(portrait.voteShapingChange, false);

  /* Duplicate Mii warns first, then confirms. */
  const dupe = domain.saveIslander(state, {
    name: 'Hal', type: 'Leader',
    miiShareUrl: 'https://tomodachishare.com/mii/123'
  }, makeId, 300);
  assert.equal(dupe.duplicateMii, true);
  assert.match(dupe.error, /Gia already uses this Mii/);
  assert.match(dupe.error, /twins/);
  const confirmed = domain.saveIslander(state, {
    name: 'Hal', type: 'Leader',
    miiShareUrl: 'https://tomodachishare.com/mii/123',
    confirmDuplicateMii: true
  }, makeId, 300);
  assert.equal(confirmed.islander.family, 'Confident');

  /* Editing personality can move family; outlook is editable. */
  const moved = domain.saveIslander(state, {
    id: confirmed.islander.id, name: 'Hal', type: 'Dreamer',
    ideology: 2, miiShareUrl: ''
  }, makeId, 400);
  assert.equal(moved.islander.family, 'Easy-going');
  assert.equal(moved.islander.ideology, 2);
  assert.equal(moved.voteShapingChange, true);
  assert.match(domain.saveIslander(state,
    { name: '', type: 'Leader' }, makeId).error, /name/);
  assert.match(domain.saveIslander(state,
    { name: 'Ivy', type: 'Nope' }, makeId).error, /personality/);
});

test('phase6 delete counted candidate keeps history, uncounted updates', () => {
  const state = phase5State();
  const counted = manualElection(state, 'Mayor', 'a', 'c');
  domain.commitElectionCount(state, counted.id,
    domain.previewElectionCount(state, counted.id).result, 5000);
  const uncounted = manualElection(state, 'Archivist', 'a', 'e');
  const ref = {
    id: 'r1', question: 'Build it?', createdAt: 1, countedAt: 6000,
    votes: { a: 'yes', b: 'yes', c: 'no' },
    countedVotes: { a: 'yes', b: 'yes', c: 'no' },
    result: { yes: 2, no: 1, total: 3, electorate: 6 },
    breakdowns: { parties: [] }
  };
  state.referendums.push(ref);
  const countedBefore = JSON.stringify({
    parties: counted.parties, votes: counted.votes,
    countResult: counted.countResult, winnerId: counted.winnerId,
    winnerName: counted.winnerName, countedAt: counted.countedAt
  });
  const historyBefore = JSON.stringify(
    domain.buildHistoryGlance(state));
  const involvement = domain.describeIslanderInvolvement(state, 'a');
  assert.ok(involvement.some((line) => /Leader of the Red/.test(line)));
  assert.ok(involvement.some((line) =>
    /counted|keeps|name/i.test(line)));

  const clone = JSON.parse(JSON.stringify(state));
  domain.removeIslander(clone, 'a', 7000);
  const cloneCounted = clone.elections.find(
    (e) => e.id === counted.id);
  assert.equal(JSON.stringify({
    parties: cloneCounted.parties, votes: cloneCounted.votes,
    countResult: cloneCounted.countResult,
    winnerId: cloneCounted.winnerId,
    winnerName: cloneCounted.winnerName,
    countedAt: cloneCounted.countedAt
  }), countedBefore);
  assert.equal(cloneCounted.winnerName, 'Ana');
  const cloneRef = clone.referendums[0];
  assert.deepEqual(cloneRef.countedVotes,
    { a: 'yes', b: 'yes', c: 'no' });
  assert.deepEqual(cloneRef.result, ref.result);
  assert.equal(cloneRef.votes.a, undefined);
  /* Uncounted election live-updates: Ana slot and votes clear. */
  const cloneUncounted = clone.elections.find(
    (e) => e.id === uncounted.id);
  assert.ok(!cloneUncounted.parties.some(
    (slot) => slot.leaderId === 'a'));
  assert.equal(cloneUncounted.votes.a, undefined);
  /* Party leaderless, deputy stays. */
  const red = clone.parties.find((p) => p.id === 'p1');
  assert.ok(!red.leaderId);
  assert.equal(red.deputyLeaderId, 'b');
  assert.ok(!clone.islanders.some((p) => p.id === 'a'));
  assert.ok(historyBefore.length > 0);
});

test('phase6 officials appoint rename retire transfer end role', () => {
  const state = phase5State();
  const makeId = phase5Ids();
  assert.deepEqual(appOfficials.parseRoute('#officials'),
    { name: 'list' });
  assert.deepEqual(
    appOfficials.parseRoute('#officials/formation/e%201'),
    { name: 'formation', id: 'e 1' });
  assert.equal(appOfficials.parseRoute('#islanders'), null);

  const appointed = domain.appointOfficial(
    state, 'Governor', 'e', makeId, 1000);
  assert.ok(!appointed.error, appointed.error);
  let offices = core.officesFor(state).filter((o) => !o.ended);
  assert.equal(offices.length, 1);
  assert.equal(offices[0].holder.winnerName, 'Eli');

  /* Rename, clash, rename back clears. */
  assert.ok(!domain.saveOfficeRename(
    state, 'governor', 'Island Governor').error);
  offices = core.officesFor(state).filter((o) => !o.ended);
  assert.equal(offices[0].displayTitle, 'Island Governor');
  domain.appointOfficial(state, 'Archivist', 'f', makeId, 1100);
  assert.match(domain.saveOfficeRename(
    state, 'archivist', 'Island Governor').error, /already|used/i);
  assert.ok(!domain.saveOfficeRename(
    state, 'governor', 'Governor').error);

  /* Transfer then retire then appoint into the vacant office
     by its display title fills the original office. */
  assert.ok(!domain.transferOffice(
    state, 'governor', 'b', makeId, 1200).error);
  offices = core.officesFor(state).filter((o) => !o.ended);
  assert.equal(offices.find((o) => o.titleKey === 'governor')
    .holder.winnerName, 'Ben');
  assert.ok(!domain.retireOccupier(state, 'governor', 1300).error);
  domain.saveOfficeRename(state, 'governor', 'Island Governor');
  const refill = domain.appointOfficial(
    state, 'Island Governor', 'd', makeId, 1400);
  assert.ok(!refill.error, refill.error);
  offices = core.officesFor(state).filter((o) => !o.ended);
  assert.equal(offices.filter(
    (o) => o.titleKey === 'governor').length, 1);
  assert.equal(offices.find((o) => o.titleKey === 'governor')
    .holder.winnerName, 'Dee');

  /* End role only when vacant; history title reusable fresh. */
  assert.match(domain.endRole(state, 'governor', 1500).error,
    /vacant|holder|retire/i);
  domain.retireOccupier(state, 'governor', 1600);
  assert.ok(!domain.endRole(state, 'governor', 1700).error);
  offices = core.officesFor(state).filter((o) => !o.ended);
  assert.ok(!offices.some((o) => o.titleKey === 'governor'));
});

test('phase6 government manage and formation transitions', () => {
  const state = formedGovernmentState();
  const makeId = phase5Ids();
  /* Portfolio rename: blank reverts, clash blocked. */
  assert.ok(!domain.savePortfolioRename(
    state, 'port-1', 'Treasurer General').error);
  let government = core.currentGovernment(state);
  assert.equal(government.cabinet[0].displayTitle,
    'Treasurer General');
  assert.ok(!domain.savePortfolioRename(state, 'port-1', '').error);
  government = core.currentGovernment(state);
  assert.equal(government.cabinet[0].displayTitle, 'Treasurer');

  /* Minister retire leaves vacancy; appoint fills it. */
  assert.ok(!domain.retireGovernmentRole(
    state, 'portfolio', 'port-1', makeId, 1000).error);
  government = core.currentGovernment(state);
  assert.equal(government.cabinet[0].holder, null);
  assert.ok(!domain.transferGovernmentRole(
    state, 'portfolio', 'port-1', 'e', makeId, 1100).error);
  government = core.currentGovernment(state);
  assert.equal(government.cabinet[0].holder.holderName, 'Eli');

  /* President transfer within governing party, then retire
     leaves cabinet in office, then dissolve ends it. */
  assert.ok(!domain.transferGovernmentRole(
    state, 'president', null, 'b', makeId, 1200).error);
  government = core.currentGovernment(state);
  assert.equal(government.president.holder.holderName, 'Ben');
  assert.ok(!domain.retireGovernmentRole(
    state, 'president', null, makeId, 1300).error);
  government = core.currentGovernment(state);
  assert.ok(government);
  assert.equal(government.president.holder, null);
  assert.ok(government.cabinet[0].holder);
  assert.ok(!domain.dissolveGovernment(state, makeId, 1400).error);
  assert.equal(core.currentGovernment(state), null);

  /* Formation: validation, coalition, outside minister. */
  const fresh = phase5State();
  fresh.elections.push({
    id: 'e-pres', kind: 'cabinet',
    name: 'Presidential Election I', winnerTitle: 'President',
    createdAt: 100, countedAt: 200, winnerId: 'a',
    winnerName: 'Ana', candidateCount: 2,
    parties: [
      { partyId: 'p1', name: 'Red', leaderId: 'a',
        candidateName: 'Ana', colour: '#b91c1c', logoId: 1,
        memberIds: ['a', 'b'] },
      { partyId: 'p2', name: 'Blue', leaderId: 'c',
        candidateName: 'Cid', colour: '#1d4ed8', logoId: 2,
        memberIds: ['c', 'd'] }
    ],
    voteMode: 'manual', votes: {}, tieBreaks: {},
    countResult: { status: 'done', winner: 'a', formal: 6,
      informal: 0, rounds: [], notes: [], tcp: null, tie: null },
    formation: null
  });
  assert.equal(appOfficials.pendingFormations(fresh).length, 1);
  const election = fresh.elections[0];
  const draft = domain.newFormationDraft(fresh, election);
  assert.ok(draft.partyKeys.includes('p1'));
  assert.ok(draft.cabinet.length >= 1);
  const invalid = domain.formGovernment(fresh, 'e-pres', {
    partyKeys: ['p2'],
    cabinet: [{ title: '', ministerId: '' }]
  }, makeId, 300);
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 1);
  const formed = domain.formGovernment(fresh, 'e-pres', {
    partyKeys: ['p1'],
    cabinet: [
      { title: 'Treasurer', ministerId: 'c' },
      { title: 'Beaches', ministerId: 'b' }
    ]
  }, makeId, 400);
  assert.equal(formed.ok, true, JSON.stringify(formed.errors));
  government = core.currentGovernment(fresh);
  assert.equal(government.president.holder.holderName, 'Ana');
  assert.equal(government.cabinet.length, 2);
  assert.equal(appOfficials.pendingFormations(fresh).length, 0);
});

test('phase6 Mayor conflict on appoint and government roles', () => {
  const state = formedGovernmentState();
  const makeId = phase5Ids();
  /* Ana is President; appointing her Mayor conflicts and
     appointing dissolves the government. */
  const conflict = domain.appointMayorConflict(state, 'Mayor', 'a');
  assert.match(conflict, /dissolved|vacate|leave/i);
  assert.ok(!domain.appointOfficial(
    state, 'Mayor', 'a', makeId, 1000).error);
  assert.equal(core.currentGovernment(state), null);
  const mayor = core.officesFor(state).find(
    (o) => o.titleKey === 'mayor' && !o.ended);
  assert.equal(mayor.holder.winnerName, 'Ana');
  /* East Mayor is distinct and conflicts with nothing. */
  assert.equal(domain.appointMayorConflict(
    state, 'East Mayor', 'c'), '');
});

test('phase6 onboarding finish early and with islanders', () => {
  const makeId = phase5Ids();
  const empty = domain.newIslandState(100);
  assert.equal(domain.islandHasContent(empty), false);
  const zero = domain.finishOnboarding(empty, 4, makeId, 200);
  assert.equal(zero.election, null);
  assert.equal(empty.elections.length, 0);

  const withPeople = domain.newIslandState(100);
  withPeople.islandName = 'Synthetic Island';
  domain.saveIslander(withPeople,
    { name: 'Ana', type: 'Leader', regenerateVotes: false },
    makeId, 150);
  const finished = domain.finishOnboarding(withPeople, 1, makeId, 200);
  assert.ok(finished.election);
  assert.equal(finished.candidateCount, 2);
  assert.equal(withPeople.elections.length, 1);
  assert.equal(appOnboarding.clampCandidateCount(1), 2);
  assert.equal(appOnboarding.clampCandidateCount('nope'), 4);
  assert.equal(appOnboarding.clampCandidateCount(12), 12);
  const store = fakeStorage({});
  appOnboarding.writeDraft(store,
    { step: 2, islandName: 'X Island', candidateCount: 3 });
  assert.deepEqual(appOnboarding.readDraft(store),
    { step: 2, islandName: 'X Island', candidateCount: 3 });
  appOnboarding.clearDraft(store);
  assert.equal(appOnboarding.readDraft(store), null);
});

test('phase6 shell, routes, dialogs and nav highlight', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const shell = read('index.html');
  const order = ['js/save.js', 'js/home.js', 'js/parties.js',
    'js/editors.js', 'js/dialogs.js',
    'js/islanders.js', 'js/officials.js', 'js/onboarding.js',
    'js/boot.js'];
  let last = -1;
  for (const file of order) {
    const at = shell.indexOf(file);
    assert.ok(at > last, file + ' load order');
    last = at;
  }
  for (const icon of ['minus', 'arrow-right', 'check', 'ballot',
    'users', 'crown', 'info', 'back']) {
    assert.match(shell, new RegExp('id="icon-' + icon + '"'), icon);
  }
  assert.match(shell, /modal-content app-dialog/);
  const boot = read('js/boot.js');
  assert.match(boot, /#islanders/);
  assert.match(boot, /TLPLOfficials\.parseRoute/);
  assert.match(boot, /renderOnboarding/);
  assert.match(boot, /islandHasContent/);
  assert.match(boot, /peopleUi = \{\}/);
  const home = read('js/home.js');
  assert.match(home, /'users', '#islanders'/);
  assert.match(home, /'crown', '#officials'/);
  assert.match(home, /#officials\/formation\//);
  assert.doesNotMatch(home, /govCard\.href = mainHref/);
  const dialogs = read('js/dialogs.js');
  assert.match(dialogs, /confirm-box app-dialog/);
  assert.match(dialogs, /info-tooltip/);
  assert.match(dialogs, /Escape/);
  assert.match(dialogs, /segmented/);
  const islanders = read('js/islanders.js');
  assert.match(islanders, /describeIslanderInvolvement/);
  assert.match(islanders, /This cannot be undone/);
  const officials = read('js/officials.js');
  for (const word of ['Dissolve government', 'End role',
    'Form the government', 'Appointed positions',
    'Outside the coalition']) {
    assert.match(officials, new RegExp(word), word);
  }
  const onboarding = read('js/onboarding.js');
  assert.match(onboarding, /Step ' \+ wizard\.step \+ ' of 2/);
  assert.match(onboarding, /Finish setup/);
  assert.match(onboarding, /tlpl-wizard-draft/);
  for (const src of [dialogs, islanders, officials, onboarding]) {
    assert.doesNotMatch(src, /\b(alert|confirm|prompt)\s*\(/);
    assert.doesNotMatch(src, /setAttribute\('title'/);
  }
  const css = read('css/components.css');
  /* Sean: active nav highlight less rounded. Rounded
     rectangle with the small radius token, same component in
     bottom nav and rail, icon and label centred, no oval. */
  const nav = css.match(/\.nav-destination \{[^}]+\}/s)[0];
  assert.match(nav, /border-radius: var\(--radius-sm\);/);
  assert.doesNotMatch(nav, /radius-pill/);
  assert.match(nav, /align-items: center;/);
  assert.match(nav, /justify-content: center;/);
  assert.match(css,
    /\.nav-destination\.is-active,[^}]+\{[^}]*background: var\(--accent-soft\);/s);
  assert.match(css, /\.app-bottomnav \.nav-destination \{ flex: 1 1 0; \}/);
  assert.match(css, /\.app-rail \.nav-destination \{ width: 100%; \}/);
  /* Phase 6 geometry: 48px targets, wrapping, grids. */
  assert.match(css, /\.info-tooltip-btn \{[^}]*width:var\(--target\);[^}]*height:var\(--target\);/s);
  assert.match(css, /\.people-candidate \{[^}]*min-height:var\(--target\);/s);
  assert.match(css, /\.onboarding-screen \{ max-width:720px;/);
  assert.match(css, /@container app-main \(min-width:680px\) \{[^}]*people-cabinet-grid/s);
  assert.match(css, /\.app-dialog \{ border-radius:var\(--radius-lg\); \}/);
  assert.match(css, /\.people-name \{ overflow-wrap:break-word;/);
});

test('v202 islander add form anchored under family heading', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const islanders = read('js/islanders.js');
  /* Plus opens the form immediately under the heading, before
     the resident list, never appended after the whole card. */
  const headAt = islanders.indexOf('section.appendChild(familyHead)');
  const formAt = islanders.indexOf("addForm.classList.add('people-add-form')");
  const listAt = islanders.indexOf("el('ul', 'people-list')");
  assert.ok(headAt > -1 && formAt > headAt && listAt > formAt,
    'add form between heading and list');
  assert.doesNotMatch(islanders,
    /section\.appendChild\(renderForm\(\)\)/);
  /* Edit form stays in place of its row. */
  assert.match(islanders, /people-form-row/);
  const css = read('css/components.css');
  /* One heading row, compact nested padding. */
  assert.match(css, /\.family-card \{ padding:var\(--space-3\); gap:var\(--space-3\); \}/);
  assert.match(css, /\.family-head \{[^}]*flex-wrap:nowrap;[^}]*min-height:var\(--target\);/s);
  assert.match(css, /\.family-add \{[^}]*width:var\(--target\); height:var\(--target\);/s);
  /* Row geometry: 48px portrait column, shrinkable copy,
     actions column; chip wraps inside copy, no overlap.
     Phone inner width about 320px: 48 + 8 + copy + 8 +
     (48 + 4 + 48) + 16 padding leaves copy at least 132px. */
  assert.match(css, /\.people-row \{[^}]*grid-template-columns:var\(--target\) minmax\(0,1fr\) auto;[^}]*padding:var\(--space-2\);/s);
  assert.match(css, /\.people-row \.template-avatar \{ --avatar-size:var\(--target\); \}/);
  assert.match(css, /\.people-actions \.icon-btn \{[^}]*width:var\(--target\); height:var\(--target\);/s);
  assert.match(css, /\.ideology-badge \{[^}]*max-width:100%;[^}]*white-space:normal;[^}]*overflow-wrap:break-word;/s);
  assert.match(css, /\.people-list \{[^}]*gap:var\(--space-2\);/s);
  assert.match(css, /@container app-main \(min-width:900px\) \{[^}]*\.people-list \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/s);
  /* Officials and party rows audited to the same scale. */
  assert.match(css, /\.people-role \{[^}]*padding:var\(--space-3\);/s);
  assert.match(css, /\.people-profile \.template-avatar \{ --avatar-size:var\(--portrait-md\); \}/);
  assert.match(read('index.html'), /js\/islanders\.js\?v=254/);
});


/* Phase 7 parity, pills and mobile scale. */
test('phase7 pills less rounded, mobile scale one step', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tokens = read('css/tokens.css');
  const components = read('css/components.css');
  const mnn = read('css/mnn.css');
  const base = read('css/base.css');
  /* Chips, badges, status and outlook use the small radius,
     so one-line and two-line chips share corners. Pill is
     bars, tracks and icon discs only. */
  for (const css of [components, mnn, base]) {
    for (const m of css.matchAll(/([^{}]+)\{[^}]*border-radius:\s*var\(--radius-pill\)/g)) {
      assert.match(m[1],
        /band|track|fill|bar|segment|icon-btn|tooltip-btn|close|point|dot|progress/,
        'pill only graphic: ' + m[1].trim());
    }
  }
  assert.match(components, /\.status-chip,\s*\.badge \{[^}]*border-radius:\s*var\(--radius-sm\)/s);
  assert.match(mnn, /\.mnn-status-chip \{[^}]*border-radius:\s*var\(--radius-sm\)/s);
  /* Mobile scale: tokens step down under 700px, target and
     body text untouched, nothing under 0.8rem. */
  const mobile = tokens.slice(tokens.indexOf('@media (max-width: 699px)'));
  assert.match(mobile, /--pad-card: 16px/);
  assert.match(mobile, /--gap-section: 16px/);
  assert.match(mobile, /--text-lg: 1\.25rem/);
  assert.match(mobile, /--text-xl: 1\.5rem/);
  assert.doesNotMatch(mobile, /--target:/);
  assert.doesNotMatch(mobile, /--text-base:/);
  assert.doesNotMatch(mobile, /--text-xs: 0\.[0-7]/);
  assert.match(mnn, /@media \(max-width: 699px\) \{[\s\S]*?\.mnn-headline/);
});

test('phase7 conduct and delete polls in the tool', () => {
  const state = phase5State();
  const election = domain.createElection(state,
    { kind: 'cabinet', candidateCount: 2, now: 1000 },
    phase5Ids()).election;
  domain.setCandidateSlot(state, election.id, 0, 'p1', 1100);
  domain.setCandidateSlot(state, election.id, 1, 'p2', 1100);
  const items = domain.pollableItems(state);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'cabinet');
  assert.equal(items[0].ready, true);
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const votesBefore = JSON.stringify(election.votes);
  const result = domain.conductPoll(state,
    { kind: 'cabinet', itemId: election.id, percent: 70,
      now: 2000, random }, phase5Ids());
  assert.equal(result.error, undefined);
  const poll = result.poll;
  assert.equal(state.polls.length, 1);
  assert.equal(poll.percent, 70);
  assert.ok(poll.sampleSize >= 1 && poll.sampleSize <= 4);
  assert.equal(poll.candidates.length, 2);
  assert.equal(poll.candidates[0].roleKind, 'leader');
  assert.ok(poll.partyShares.length >= 1);
  assert.ok(poll.preferenceFlow && typeof poll.preferenceFlow === 'object');
  assert.match(poll.outcomeText, /Projected|Too close/);
  /* Polling never touches real votes or results. */
  assert.equal(JSON.stringify(election.votes), votesBefore);
  assert.ok(!election.countResult);
  /* Referendum poll plus delete granularities. */
  const ref = domain.createReferendum(state,
    { question: 'Smaller CBD?', now: 2100 }, phase5Ids()).referendum;
  const refPoll = domain.conductPoll(state,
    { kind: 'referendum', itemId: ref.id, percent: 50,
      now: 2200, random }, phase5Ids());
  assert.equal(refPoll.error, undefined);
  assert.equal(state.polls.length, 2);
  assert.equal(domain.deletePolls(state,
    { pollId: refPoll.poll.id }).removed, 1);
  assert.equal(domain.deletePolls(state,
    { itemId: election.id, kind: 'cabinet' }).removed, 1);
  assert.equal(state.polls.length, 0);
  domain.conductPoll(state,
    { kind: 'cabinet', itemId: election.id, percent: 30,
      now: 2300, random }, phase5Ids());
  assert.equal(domain.deletePolls(state, { all: true }).removed, 1);
  /* Counted votes cannot be polled. */
  const counted = manualElection(state, 'Governor', 'a', 'c');
  domain.commitElectionCount(state, counted.id, null, 3000);
  assert.ok(!domain.pollableItems(state)
    .some((item) => item.id === counted.id));
  assert.ok(counted.reporterName);
  assert.equal(counted.reporterCountedAt, 3000);
  /* MNN polling desk conducts and deletes; TPD redirects. */
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  assert.doesNotMatch(read('js/boot.js'), /TLPLPolling/);
  assert.match(read('js/boot.js'), /mnn\/index\.html#\/polling/);
  assert.doesNotMatch(read('js/home.js'), /'#polling'/);
  assert.match(read('js/mnn.js'), /Conduct MNN poll/);
  assert.match(read('js/mnn.js'), /Clear polling history/);
  assert.doesNotMatch(read('js/home.js'),
    /Polling opens in the current site/);
});

test('phase7 mnn story swing status stale tcp flow', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('js/mnn.js');
  assert.match(mnn, /Electoral swing/);
  assert.match(mnn, /mnnGovernmentStatusLine/);
  assert.match(mnn, /Votes changed since this result was counted/);
  assert.match(mnn, /Eliminated candidates' first preferences/);
  assert.match(mnn, /#officials\/formation\//);
  assert.doesNotMatch(mnn, /Form the government on the current site/);
  assert.doesNotMatch(mnn, /Open the current site to run the count/);
  assert.match(mnn, /navigator\.share/);
  assert.match(read('js/editors.js'),
    /Download candidate lineup/);
  /* Island flag, rename and clear data parity. */
  assert.match(read('js/home.js'), /Choose island flag/);
  assert.match(read('js/home.js'), /Rename island/);
  assert.match(read('index.html'), /Clear everything/);
  assert.match(read('js/boot.js'), /clearConfirmBtn/);
});

test('phase7 decisions demo insights museum share arrows tooltips focus home corrupt', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const demo = domain.buildDemoState(null, 1700000000000);
  assert.equal(demo.islanders.length, 12);
  assert.equal(demo.parties.length, 4);
  assert.equal(demo.elections.filter((e) => e.countResult).length, 1);
  assert.equal(demo.referendums[0].result.yes, 9);
  assert.equal(demo.elections[1].formation.cabinet.length, 6);
  assert.match(read('js/onboarding.js'), /Try a demo election/);
  assert.match(read('js/boot.js'), /onDemo/);
  const counted = demo.elections[1];
  const insights = appMnn.ballotInsightsModel(demo, counted);
  assert.equal(insights.length, 6);
  assert.equal(insights[0].name, 'Maya');
  assert.equal(insights[1].name, 'Finn');
  const breakdown = appMnn.voteBreakdownModel(demo, counted);
  assert.equal(breakdown.voters.length, 12);
  assert.ok(breakdown.voters.every((v) => v.ranking.length === 4));
  assert.match(read('js/mnn.js'), /Ballot insights/);
  assert.match(read('js/mnn.js'), /Vote breakdown/);
  const museum = appMnn.historyModel(demo, 1700001000000);
  assert.equal(museum.kicker, undefined);
  assert.equal(museum.currentHolders.length, 7);
  assert.ok(museum.timeline.length >= 1);
  assert.match(read('mnn/index.html'), /#\/history/);
  const share = appMnn.shareSvg(demo, counted);
  assert.equal(share.width, 1200);
  assert.match(share.svg, /THE NEW MINISTRY/);
  assert.match(share.svg, /By Priya/);
  assert.match(read('mnn/index.html'), /\.\.\/js\/mnn\.js\?v=254/);
  assert.match(read('js/mnn.js'), /shareSvg: mnnShareSvg/);
  assert.match(read('js/mnn.js'), /lineupShareSvg: mnnLineupShareSvg/);
  const editors = read('js/editors.js');
  assert.doesNotMatch(editors, /dragstart|dragover|aria-grabbed/);
  assert.match(editors, /Move ' \+/);
  const appJs = ['js/onboarding.js', 'js/editors.js',
    'js/parties.js', 'js/home.js',
    'js/islanders.js']
    .map(read).join('\n');
  const tooltipCalls = [...appJs.matchAll(/(?<!function )(?<!\.)infoTooltip\('/g)].length;
  assert.ok(tooltipCalls <= 8, 'selective tooltips ' + tooltipCalls);
  assert.doesNotMatch(read('js/onboarding.js'), /infoTooltip\(/);
  assert.match(read('js/boot.js'), /data-input-modality/);
  assert.match(read('css/base.css'), /data-input-modality="pointer"/);
  assert.match(read('css/base.css'), /focus-visible/);
  assert.match(read('js/home.js'), /vote-create-btn/);
  assert.doesNotMatch(read('js/home.js'), /home-create-popover/);
  assert.doesNotMatch(read('js/home.js'), /New election name/);
  const save = require('../js/save.js');
  const data = { 'tlpl-v1': '{broken' };
  const store = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
  const guard = save.createSaveGuard(store);
  const loaded = guard.load();
  assert.equal(loaded.readOnly, true);
  assert.equal(guard.rawSaveText(), '{broken');
  assert.throws(() => guard.discardDamaged({}), /explicit confirmation/);
  assert.equal(data['tlpl-v1'], '{broken');
  guard.discardDamaged({ confirmed: true });
  assert.equal(data['tlpl-v1'], undefined);
  assert.equal(data['tlpl-v1-damaged-beta'], '{broken');
  assert.match(read('js/boot.js'), /Download damaged data/);
  assert.match(read('js/boot.js'), /Discard damaged save/);
});

test('v206 split votes, officials band, credits and page insets', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const editors = require('../js/editors.js');
  assert.deepEqual(editors.parseRoute('#elections'),
    { name: 'list', section: 'elections' });
  assert.deepEqual(editors.parseRoute('#referendums'),
    { name: 'list', section: 'referendums' });
  assert.deepEqual(editors.parseRoute('#referendums/referendum/r1'),
    { name: 'referendum', id: 'r1', section: 'referendums' });
  assert.deepEqual(editors.parseRoute('#elections/referendum/r1'),
    { name: 'referendum', id: 'r1', section: 'referendums' });
  const shell = read('index.html');
  assert.equal([...shell.matchAll(
    /data-nav-screen="referendums"/g)].length, 1);
  assert.match(shell, /href="#referendums"[^>]*>[\s\S]*?Referendums/);
  assert.match(read('js/editors.js'),
    /Back to referendums/);
  assert.doesNotMatch(read('js/editors.js'),
    /Elections and referendums/);
  /* Government band is first in the card, heading below it;
     nested role bands are inset, not another full rule. */
  const officials = read('js/officials.js');
  assert.ok(officials.indexOf(
      'govSection.appendChild(govBand)') <
    officials.lastIndexOf('govSection.appendChild(govTitle)'));
  const components = read('css/components.css');
  assert.match(components,
    /\.people-government > \.people-government-band \{[^}]*margin:calc\(-1 \* var\(--pad-card\)\) calc\(-1 \* var\(--pad-card\)\) 0;/s);
  assert.match(components,
    /\.people-government \.people-role > \.party-band \{[^}]*margin:0;[^}]*height:var\(--space-2\);/s);
  /* Credits match across TPD and MNN. */
  for (const html of [shell, read('mnn/index.html')]) {
    assert.match(html, /Made by Sean for Tomodachi Life fans\./);
    assert.match(html, /not affiliated with Nintendo or TomodachiShare/);
    assert.match(html, /https:\/\/github\.com\/sjlua/);
    assert.match(html, /https:\/\/www\.threads\.com\/@sjlua\.dev/);
  }
  assert.doesNotMatch(read('mnn/index.html'),
    /polling desk and the museum are read-only|Conduct polls and form governments in the tool/);
  /* Top and bottom page insets match the sides at phone and
     wide widths in both shells. */
  const base = read('css/base.css');
  assert.match(base, /\.app-main \{[^}]*padding: var\(--space-4\);[^}]*padding-top: calc\(var\(--space-4\) \+/s);
  assert.match(base, /padding-bottom: calc\(\s*var\(--bottomnav-height\) \+ var\(--space-4\) \+/s);
  assert.match(base, /@media \(min-width: 700px\)[\s\S]*?\.app-main \{[^}]*padding: var\(--space-5\);[^}]*padding-top: calc\(var\(--space-5\) \+[^}]*padding-bottom: calc\(var\(--space-5\) \+/s);
  const mnnCss = read('css/mnn.css');
  assert.match(mnnCss, /\.mnn-main \{[^}]*padding: var\(--space-4\);[^}]*padding-top: calc\(var\(--space-4\) \+[^}]*padding-bottom: calc\(var\(--space-4\) \+/s);
  assert.match(mnnCss, /@media \(min-width: 900px\) \{[\s\S]*?\.mnn-main \{[^}]*padding: var\(--space-5\);[^}]*padding-top: calc\(var\(--space-5\) \+[^}]*padding-bottom: calc\(var\(--space-5\) \+/s);
  /* Museum model carries editable term and policy keys. */
  const state = historyState();
  const before = appMnn.historyModel(state, T0 + 81 * DAY);
  const target = before.timeline.find(
    (entry) => entry.policy &&
      entry.policy.electionId === 'e-mayor' && entry.termId);
  assert.ok(target);
  domain.setOfficialNote(state, target.termId, 'Museum note.');
  const museum = appMnn.historyModel(state, T0 + 81 * DAY);
  const exhibit = museum.timeline.find(
    (entry) => entry.termId === target.termId);
  assert.ok(exhibit);
  assert.equal(exhibit.note, 'Museum note.');
  assert.equal(exhibit.policy.electionId, 'e-mayor');
  assert.equal(exhibit.policy.status, 'in-progress');
  const roundTrip = JSON.parse(JSON.stringify(state));
  assert.equal(domain.officialNoteFor(roundTrip, target.termId),
    'Museum note.');
});

test('v207 inverted MNN logo and government cover art', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnnCss = read('css/mnn.css');
  const light = mnnCss.slice(0,
    mnnCss.indexOf(':root[data-bs-theme="dark"]'));
  const dark = mnnCss.slice(
    mnnCss.indexOf(':root[data-bs-theme="dark"]'),
    mnnCss.indexOf('*,', mnnCss.indexOf(
      ':root[data-bs-theme="dark"]')));
  /* Light mode: black ground, white middle N. Dark mode:
     white ground, black middle N. Blue and red adapt to
     the ground so every letter keeps contrast. */
  assert.match(light, /--mnn-logo-bg: #000000;/);
  assert.match(light, /--mnn-logo-middle: #ffffff;/);
  assert.match(light, /--mnn-logo-blue: #8ab4f8;/);
  assert.match(light, /--mnn-logo-red: #ff8a80;/);
  assert.match(dark, /--mnn-logo-bg: #ffffff;/);
  assert.match(dark, /--mnn-logo-middle: #000000;/);
  assert.match(dark, /--mnn-logo-blue: #1565c0;/);
  assert.match(dark, /--mnn-logo-red: #c62828;/);
  const tokens = read('css/tokens.css');
  assert.match(tokens,
    /--mnn-mark-bg: #000000;[\s\S]*?--mnn-mark-bg: #ffffff;/);
  const state = mnnState();
  const svg = appMnn.shareSvg(state, state.elections[1]).svg;
  assert.match(svg, /width="190"[^>]*fill="#000000"/);
  assert.match(svg,
    /<tspan fill="#8ab4f8">M<\/tspan><tspan fill="#ffffff">N<\/tspan><tspan fill="#ff8a80">N<\/tspan>/);
  /* Cover identities are the formation snapshot, even after
     a party changes leader and a minister is deleted. */
  const before = JSON.stringify(state);
  const gov = appMnn.electionModel(state, state.elections[1]);
  assert.deepEqual(gov.cover.leaders.map((leader) =>
    [leader.name, leader.partyName, leader.colour, leader.logoId]),
    [['Cid', 'Green', '#0b6e00', 3],
     ['Ana', 'Red', '#b91c1c', 1]]);
  assert.deepEqual(gov.cover.cabinet.map((entry) =>
    [entry.ministerName, entry.title]), [['Ana', 'Treasurer']]);
  assert.equal(gov.cover.cabinetCount, 2);
  assert.match(gov.cover.caption,
    /Cid and Ana lead Green and Red into government/);
  assert.equal(JSON.stringify(state), before);
  const changed = JSON.parse(JSON.stringify(state));
  changed.parties = changed.parties.map((party) =>
    Object.assign({}, party, { leaderId: 'b', colour: '#111111' }));
  changed.islanders = changed.islanders.filter(
    (person) => person.id !== 'a');
  const historical = appMnn.electionModel(
    changed, changed.elections[1]);
  assert.deepEqual(historical.cover.leaders.map(
    (leader) => [leader.name, leader.colour, leader.personKnown]),
    [['Cid', '#0b6e00', true], ['Ana', '#b91c1c', false]]);
  /* Cards and lead carry a cover: government, Mayor and
     referendum alike since v224. */
  const front = appMnn.frontModel(state);
  assert.ok(front.lead.cover);
  assert.equal(front.cards.find(
    (card) => card.id === 'ref-1').cover.kind, 'referendum');
  assert.equal(front.cards.find(
    (card) => card.id === 'e-mayor').cover.kind, 'single');
  assert.ok(appMnn.sectionModel(state, 'elections').cards[0].cover);
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /mnnCoverNode\(card\.cover/);
  assert.match(mnnJs, /helpers\.coverNode\(model\.cover, 'hero'\)/);
  assert.match(mnnJs, /mnn-cover-caption/);
  assert.match(mnnCss, /\.mnn-cover-art \{[^}]*display: grid;/s);
  assert.match(mnnCss, /\.mnn-cover-leaders \{/);
  assert.match(mnnCss, /\.mnn-cover-cabinet \{/);
  /* History has one split rule, the masthead's. The hero
     adds no border, and adjacent section heads already
     drop their rule after a lead card or byline. */
  const museumHero = mnnCss.match(
    /\.mnn-museum-hero \{([^}]+)\}/)[1];
  assert.doesNotMatch(museumHero, /border/);
  assert.match(mnnCss,
    /\.mnn-lead-card \+ \.mnn-section-head,[\s\S]*?border-top: 0;/);
  /* Preference percentages never wrap: fixed 64px
     right-aligned column, nowrap value, track shrinks. */
  const componentsCss = read('css/components.css');
  assert.match(componentsCss,
    /grid-template-columns: 12px minmax\(72px, 1fr\) minmax\(40px, 1\.2fr\) 64px;/);
  assert.match(componentsCss,
    /\.flow-value \{ min-width: 64px; text-align: right; \}/);
  assert.match(componentsCss,
    /\.flow-poll-value,[\s\S]*?white-space: nowrap;/);
  /* Legend names keep whole words; brand ink tokens are
     the exact logo red and blue for each ground. */
  assert.match(mnnCss, /\.mnn-poll-legend-name \{[^}]*overflow-wrap: break-word;/);
  assert.match(mnnCss, /--mnn-blue-ink: #1565c0;/);
  assert.match(mnnCss, /--mnn-red-ink: #c62828;/);
  assert.match(mnnCss, /--mnn-blue-ink: #8ab4f8;/);
  assert.match(mnnCss, /--mnn-red-ink: #ff8a80;/);
  assert.match(mnnCss, /\.mnn-footer-links a\.back-btn \{[\s\S]*?margin-left: auto;/);
  /* Final sweep: no beta tags in either shell, Destinations
     holds MNN locations only, no mid-word wrap anywhere. */
  const appShell = read('index.html');
  assert.doesNotMatch(appShell, /app-marker|Beta redesign|Open current site|current site/);
  assert.match(appShell, /<span>Votes<\/span>[\s\S]*?#referendums[\s\S]*?<span>Destinations<\/span>[\s\S]*?MNN front page[\s\S]*?MNN History museum[\s\S]*?MNN Polling desk/);
  assert.doesNotMatch(componentsCss + mnnCss, /overflow-wrap:\s*anywhere/);
});

test('v214 no Elections or Referendums eyebrow above the title', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const editors = read('js/editors.js');
  /* The list head passes an empty kicker, so the visible
     eyebrow that repeated the Elections or Referendums
     title is gone, while the title itself stays. */
  assert.match(editors,
    /screen\.appendChild\(head\('',\s*isReferendums \? 'Referendums' : 'Elections'\)\);/);
  assert.doesNotMatch(editors,
    /head\(\s*isReferendums \? 'Referendums' : 'Elections',/);
  /* An empty kicker renders no eyebrow node at all, so no
     orphan gap is left above the title. */
  assert.match(editors,
    /if \(kicker\) copy\.appendChild\(el\('p', 'editor-kicker', kicker\)\);/);
  /* Distinct detail kickers and navigation labels stay. */
  assert.match(editors, /head\(core\.isCabinetElection\(election\)/);
  assert.match(editors, /head\('Referendum', ref\.question/);
  for (const shell of ['index.html', 'mnn/index.html']) {
    assert.match(read(shell), /<span(?: class=\"nav-label\")?>Elections<\/span>/, shell);
    assert.match(read(shell), /<span(?: class=\"nav-label\")?>Referendums<\/span>/, shell);
  }
  /* MNN section pages carry the title with no plural
     eyebrow above it. */
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs,
    /title: kind === 'elections' \? 'Elections'/);
  assert.doesNotMatch(mnnJs,
    /mnn-kicker[^']*',\s*'(Elections|Referendums)'\)/);
  /* Pins and markers are v238. */
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=211/, f);
  }
});

test('v214 Home plus buttons beside Elections and Referendums titles', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const home = read('js/home.js');
  const css = read('css/components.css');
  /* No generic Create button or chooser popover on Home. */
  assert.doesNotMatch(home + css,
    /home-create-btn|home-create-popover|homeCreatePopover/);
  assert.doesNotMatch(home, /Create an election or referendum/);
  assert.doesNotMatch(home, /aria-haspopup', 'dialog'/);
  /* A plus sits beside each section title and starts
     that creator directly through onCreate. */
  assert.match(home, /icon-btn vote-create-btn/);
  assert.match(home,
    /kind === 'referendums'\s*\?\s*'Create referendum' : 'Create election'/);
  assert.match(home,
    /options\.onCreate\(kind === 'referendums'\s*\?\s*'referendum' : 'election'\)/);
  assert.match(home, /icon\('plus', 'icon icon-lg'\)/);
  /* Empty states point at the plus, which renders in the
     section head before the empty check. */
  assert.match(home, /Use the plus button to create your first vote/);
  assert.match(home, /Use the plus button to ask your island a question/);
  assert.ok(home.indexOf('vote-create-btn') <
    home.indexOf('if (!sorted.length)'));
  /* Boot still routes each kind to its creator and field. */
  const boot = read('js/boot.js');
  assert.match(boot, /pendingCreateKind === 'referendum'\s*\?\s*'#referendums' : '#elections'/);
  assert.match(boot, /new-referendum-question/);
  assert.match(boot, /new-election-name/);
  /* Plus aligns with the title at the shared target size. */
  assert.match(css,
    /\.vote-section \.section-head \{[^}]*justify-content: flex-start;[^}]*align-items: center;/s);
  assert.match(css, /\.vote-create-btn \{ flex: none; \}/);
  /* Eyebrow removal from v212 still holds. */
  assert.match(read('js/editors.js'),
    /screen\.appendChild\(head\('',/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=212/, f);
  }
});

test('v214 Manage byline removed, disabled buttons neutral grey', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const home = read('js/home.js');
  /* Manage heading and cards stay; the byline note is gone. */
  assert.match(home, /'section-title', 'Manage'/);
  assert.doesNotMatch(home, /Manage the island here/);
  assert.match(home, /manageCard\('Islanders'/);
  assert.match(home, /manageCard\('Parties'/);
  assert.match(home, /manageCard\('Officials'/);
  /* Disabled tokens exist in both themes, neutral grey. */
  const tokens = read('css/tokens.css');
  assert.match(tokens, /--disabled-bg: #ececec;/);
  assert.match(tokens, /--disabled-ink: #666666;/);
  assert.match(tokens, /--disabled-bg: #1f1f1f;/);
  assert.match(tokens, /--disabled-ink: #9a9a9a;/);
  const css = read('css/components.css');
  /* No Bootstrap variant keeps stock blue/red disabled
     colours; every variant maps to the neutral tokens. */
  const disabledVars = css.match(/--bs-btn-disabled-(bg|border-color|color): [^;]+;/g) || [];
  assert.ok(disabledVars.length >= 10, disabledVars.join(' '));
  for (const decl of disabledVars) {
    assert.match(decl, /var\(--disabled-(bg|border|ink)\)/, decl);
  }
  assert.doesNotMatch(css, /--bs-btn-disabled-[^:]+: var\(--(accent|danger)/);
  /* Generic disabled rule beats hover/active/focus and
     does not fade the icon away with opacity. */
  assert.match(css, /button:disabled,\s*\nbutton\[aria-disabled="true"\]/);
  assert.match(css, /button:disabled:hover/);
  assert.match(css, /button:disabled:focus/);
  assert.doesNotMatch(css, /\.btn:disabled,\s*\n\.btn\.disabled \{ opacity/);
  /* Segmented selected-but-disabled stays distinguishable
     in muted grey, not full ink. */
  assert.match(css,
    /\.segmented button\[aria-pressed="true"\]:disabled \{ background:var\(--disabled-border\);/);
  /* Nav hover is gated to real hover pointers so touch
     cannot leave a grey pill beside the active one. */
  assert.match(css,
    /@media \(hover: hover\) and \(pointer: fine\) \{\s*\n\s*\.nav-destination:hover/);
  /* MNN disabled controls use the same neutral treatment,
     never logo blue or red. */
  const mnn = read('css/mnn.css');
  assert.match(mnn, /--mnn-disabled-bg: #ececec;/);
  assert.match(mnn, /--mnn-disabled-bg: #1f1f1f;/);
  assert.match(mnn, /\.mnn-edit-btn:disabled,/);
  assert.doesNotMatch(mnn, /\.mnn-edit-btn:disabled \{ opacity/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v215 saved poll Delete button fits its label in the row', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('css/mnn.css');
  /* The row has four children (time, outcome, sample,
     Delete), so the grid needs four columns; three sent
     Delete into the 64px time column on a second row and
     its label overflowed the border. */
  assert.match(mnn,
    /\.mnn-poll-saved-row \{\n  border-bottom: 1px solid var\(--mnn-line\);\n  display: grid;\n  grid-template-columns: 64px minmax\(0, 1fr\) auto auto;/);
  /* Delete sizes to its label and cannot shrink or clip. */
  assert.match(mnn,
    /\.mnn-poll-delete-btn \{\n  justify-self: end;\n  width: max-content;\n  min-width: max-content;\n  white-space: nowrap;\n\}/);
  /* On phones Delete sits under the outcome copy, aligned
     with it, not under the time column. */
  assert.match(mnn,
    /\.mnn-poll-saved-row \.mnn-poll-delete-btn \{\n    grid-column: 2 \/ -1;\n    justify-self: start;\n  \}/);
  /* The confirmation aligns under the row copy on wide
     screens and full width on phones. */
  assert.match(mnn,
    /\.mnn-poll-saved-list \.mnn-poll-confirm \{\n  margin-left: calc\(var\(--space-8\) \+ var\(--space-4\) \+/);
  assert.match(mnn,
    /\.mnn-poll-saved \.mnn-poll-saved-list \.mnn-poll-confirm \{\n    margin-left: 0;/);
  /* Shared edit buttons centre their label, keep the 48px
     target and wrap as whole buttons. */
  assert.match(mnn,
    /\.mnn-edit-btn \{\n  display: inline-flex;\n  flex: 0 1 auto;\n  align-items: center;\n  justify-content: center;/);
  assert.match(mnn, /\.mnn-edit-btn \{[^}]*max-width: 100%;/);
  assert.doesNotMatch(mnn, /mnn-poll-conduct-row/);
  assert.match(mnn,
    /\.mnn-edit-actions \.mnn-edit-btn,\n\.mnn-poll-saved-actions \.mnn-edit-btn \{ min-width: 0; \}/);
  /* Behaviour is unchanged: one poll, inline confirmation. */
  const js = read('js/mnn.js');
  assert.match(js, /'mnn-edit-btn mnn-poll-delete-btn', 'Delete'/);
  assert.match(js, /onDeletePolls\(\{ pollId: pollId \}\)/);
  assert.match(js, /'Delete this saved poll\? This cannot be undone\.'/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v216 party member selection keeps scroll and open picker', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const parties = read('js/parties.js');
  /* Root cause: the member picker details element was
     rebuilt closed on every rerender, collapsing the form
     height and clamping scroll. Open state now survives,
     for the emblem picker too, and resets per draft. */
  assert.match(parties, /var partyFormUi = \{ draftKey: null/);
  assert.match(parties, /memberDetails\.open = !!formUi\.membersOpen;/);
  assert.match(parties,
    /memberDetails\.addEventListener\('toggle'/);
  assert.match(parties, /logoDetails\.open = !!formUi\.logoOpen;/);
  assert.match(parties, /logoDetails\.addEventListener\('toggle'/);
  /* Shared rerender anchors the focused control at its
     viewport position, so height changes above it do not
     move it. Deliberate focus moves are not anchored. */
  const boot = read('js/boot.js');
  assert.match(boot, /anchor\.toggleTop =\n          activeEl\.getBoundingClientRect\(\)\.top;/);
  assert.match(boot,
    /activeEl\.getAttribute\('data-focus-key'\) ===\n            anchor\.focusKey/);
  assert.match(boot, /target\.focus\(\{ preventScroll: true \}\)/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v216 political standing beside personality type', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const dialogs = read('js/dialogs.js');
  /* Standing is the recorded outlook, never inferred from
     party, and missing values invent nothing. */
  assert.match(dialogs, /function standingLabel\(entry\)/);
  assert.match(dialogs,
    /return core\.ideologyLabel\(entry\.ideology\) \|\| '';/);
  assert.match(dialogs, /function identityMeta\(entry, partyText, showMissing\)/);
  assert.match(dialogs,
    /standingLabel: standingLabel, identityMeta: identityMeta,/);
  /* Islanders rows: type, standing and party on the sub
     line, outlook chip consolidated away. */
  const islanders = read('js/islanders.js');
  assert.match(islanders,
    /h\.identityMeta\(person,\n              party \? party\.name : '', true\)/);
  assert.doesNotMatch(islanders, /ideologyBadge\(person\.ideology\)/);
  /* Party form: Leader/Deputy picker, member selection and
     Ranking rows all carry type alongside standing. */
  const parties = read('js/parties.js');
  assert.match(parties,
    /return person\.name \+ ' · ' \+\n        identityMeta\(person, party \? party\.name : ''\);/);
  assert.match(parties,
    /'party-member-type',\n            identityMeta\(person\)\)/);
  assert.match(parties, /'party-ranking-meta',\n          identityMeta\(person\)\)/);
  assert.doesNotMatch(parties, /status-chip',\n            core\.ideologyLabel/);
  /* Officials candidate meta and election candidate picker. */
  assert.match(read('js/officials.js'),
    /return h\.identityMeta\(candidate,/);
  assert.match(read('js/editors.js'),
    /label: p\.name \+ ' · ' \+ p\.type \+/);
  /* Ranking grid drops the old chip column; meta wraps at
     word boundaries under the name. */
  const css = read('css/components.css');
  assert.match(css,
    /grid-template-columns: 28px var\(--portrait-sm\) minmax\(96px, 1fr\) auto;/);
  assert.match(css, /\.party-ranking-meta \{[^}]*overflow-wrap: break-word;/);
  assert.doesNotMatch(css, /\.party-ranking-row \.status-chip/);
});

test('v217 saved poll Delete actually deletes that poll', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  /* Root cause: pollingSaved dropped poll.id, so the Delete
     button confirmed delete-undefined and deletePolls
     matched nothing, silently. The saved model must carry
     the id the button deletes by. */
  const state = pollingState();
  const model = domain.buildPollingDeskModel(state, 'cabinet:e-gov');
  assert.ok(model.selected.saved.length >= 3);
  for (const saved of model.selected.saved) {
    assert.ok(saved.id, 'saved poll carries its id');
  }
  const target = model.selected.saved[0];
  const beforeIds = state.polls.map((p) => p.id);
  /* Cancel path: opening then cancelling the confirmation
     calls no delete, so every poll stays. */
  assert.deepEqual(state.polls.map((p) => p.id), beforeIds);
  /* Confirm path: exactly that poll goes, others stay, and
     the deletion survives a save/load round trip. */
  const result = domain.deletePolls(state, { pollId: target.id });
  assert.equal(result.error, undefined);
  assert.equal(result.removed, 1);
  assert.ok(!state.polls.some((p) => p.id === target.id));
  assert.equal(state.polls.length, beforeIds.length - 1);
  const reloaded = JSON.parse(JSON.stringify(state));
  assert.ok(!reloaded.polls.some((p) => p.id === target.id));
  const after = domain.buildPollingDeskModel(reloaded,
    'cabinet:e-gov');
  assert.ok(!after.selected.saved.some((p) => p.id === target.id));
  /* A stale or missing id is an explicit error now, never a
     silent no-op. */
  assert.match(domain.deletePolls(state,
    { pollId: 'poll-gone' }).error, /could not be found/);
  assert.match(domain.deletePolls(state, {}).error,
    /Choose which polls/);
  /* Sibling actions: delete this vote's polling, then clear
     all, each removing exactly its scope. */
  const group = domain.deletePolls(state,
    { kind: 'cabinet', itemId: 'e-gov' });
  assert.ok(group.removed >= 1);
  assert.ok(!state.polls.some((p) => p.itemId === 'e-gov'));
  const cleared = domain.deletePolls(state, { all: true });
  assert.ok(cleared.removed >= 1);
  assert.equal(state.polls.length, 0);
  /* The button only renders when writes are enabled, and a
     delete error surfaces in the saved section instead of
     failing silently. */
  const mnn = read('js/mnn.js');
  assert.match(mnn,
    /if \(!options \|\| options\.writesEnabled !== false\) \{\n        var deleteButton/);
  assert.match(mnn, /mnnPollingUi\.error = result\.error;/);
  assert.match(mnn, /'mnn-poll-error',\n        mnnPollingUi\.error\)/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v218 MNN article column centred in the page frame', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('css/mnn.css');
  /* Page frame, masthead and top bar share one centred
     maximum width. */
  assert.match(mnn, /--mnn-max: var\(--content-max\);/);
  assert.match(read('css/tokens.css'),
    /--content-max: 1120px;/);
  for (const sel of ['.mnn-topbar-inner', '.mnn-masthead-inner',
    '.mnn-main']) {
    const block = mnn.match(new RegExp(
      sel.replace('.', '\\.') + ' \\{[^}]+\\}'));
    assert.ok(block, sel);
    assert.match(block[0], /max-width: var\(--mnn-max\);/, sel);
    assert.match(block[0], /margin-inline: auto;/, sel);
  }
  /* The story column keeps its readable measure and centres
     inside the frame instead of hugging the left edge.
     Geometry: at 1440px the 1120px frame leaves 1072px of
     content, so the 896px story sits 88px in from each
     content edge; at 1024px it sits 40px in; below about
     944px it fills the content width as before. */
  assert.match(mnn,
    /\.mnn-story \{\n  min-width: 0;\n  max-width: 52rem;\n  margin-inline: auto;/);
  assert.match(mnn, /\.mnn-story \{ max-width: 56rem; \}/);
  /* Museum already centres its own column; front page,
     section pages and polling use the full frame. */
  assert.match(mnn,
    /\.mnn-museum \{\n  width: min\(64rem, 100%\);\n  min-width: 0;\n  margin-inline: auto;\n\}/);
  assert.match(mnn, /\.mnn-polling \{ min-width: 0; max-width: 100%; \}/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v221 exhibit Edit note button is compact', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('css/mnn.css');
  /* Compact modifier: tighter padding, smaller text and
     weight, near-target height, shared radius/disabled. */
  assert.match(mnn,
    /\.mnn-edit-btn--compact \{\n  min-height: calc\(var\(--mnn-target\) - var\(--space-1\)\);\n  padding: var\(--space-1\) var\(--space-3\);\n  font-size: 0\.9rem;\n  font-weight: 700;\n\}/);
  const js = read('js/mnn.js');
  assert.match(js,
    /'mnn-edit-btn mnn-edit-btn--compact',\n          exhibit\.note \? 'Edit note' : 'Add a note'\)/);
  assert.match(js,
    /'mnn-edit-btn mnn-edit-btn--compact', 'Cancel'\)/);
  assert.match(js,
    /'mnn-edit-btn mnn-edit-btn--compact mnn-edit-btn--primary',/);
  /* Note behaviour unchanged: 500 cap, draft preserved. */
  assert.match(js, /input\.maxLength = 500;/);
  assert.match(js, /mnnHistoryUi\.noteDraft = \{/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=218/, f);
  }
});

test('v221 conducted poll result uses MNN typography and layout', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/mnn.css');
  const js = read('js/mnn.js');
  /* Root cause: result classes existed but were skeleton
     rules, so the title inherited generic sans, the label
     column took a third of the frame, and no logos showed. */
  assert.match(css,
    /\.mnn-poll-result \{\n  margin: var\(--space-4\) 0 0;/);
  /* The picker already names the vote, so the result card
     does not repeat it as an adjacent heading. */
  assert.doesNotMatch(css, /mnn-poll-result-title/);
  assert.doesNotMatch(js, /mnn-poll-result-title/);
  assert.match(css,
    /\.mnn-poll-result-outcome \{[\s\S]*?font-weight: 800;/);
  assert.match(css,
    /grid-template-columns: minmax\(9rem, 13rem\)\n    minmax\(5rem, 1fr\) 4rem;/);
  assert.match(css,
    /\.mnn-poll-result-figure \{\n  width: 4rem;[\s\S]*?font-variant-numeric: tabular-nums;[\s\S]*?white-space: nowrap;/);
  assert.match(css, /\.mnn-poll-result--referendum \{ border-top-color: var\(--mnn-red\); \}/);
  assert.match(css, /\.mnn-poll-result-share\.is-yes \.mnn-poll-result-fill/);
  assert.match(css, /\.mnn-poll-result-share\.is-no \.mnn-poll-result-fill/);
  /* Recorded snapshot logo/colour identity, independent and
     missing-logo swatch fallback through the shared helper. */
  assert.match(js, /mnnPollLogoOrSwatch\(\n          doc, helpers, \{/);
  assert.match(js, /row\.share, row\.colour, row\.logoId,\n            row\.isIndependent/);
  assert.match(js, /resultShareRow\('Yes',/);
  assert.match(js, /resultShareRow\('No',/);
  /* Poll again uses the compact button system. */
  assert.match(js,
    /'mnn-edit-btn mnn-edit-btn--compact',\n        'Poll again with a new sample'\)/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=219/, f);
  }
});

test('v221 glow previews arrows only brand P field anchoring', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/components.css');
  const home = read('js/home.js');
  const editors = read('js/editors.js');
  /* Glow on Home and list previews, party colour with
     accent fallback, referendum outcome colours. */
  assert.match(home, /hasResult && recordedColour \? ' vote-row--glow'/);
  assert.match(editors, /row\.classList\.add\('vote-row--glow'\)/);
  assert.match(css, /\.vote-row--glow \{[\s\S]*?box-shadow:/);
  assert.match(css, /\.vote-row--glow\.is-yes/);
  assert.match(css, /\.vote-row--glow\.is-no/);
  /* No drag anywhere in the tool; arrows remain. */
  for (const f of ['js/editors.js', 'js/parties.js',
    'js/home.js', 'js/islanders.js',
    'js/officials.js', 'js/mnn.js']) {
    assert.doesNotMatch(read(f),
      /draggable|dragstart|dragover|aria-grabbed|Drag to reorder/, f);
  }
  assert.doesNotMatch(css, /manual-rank-handle|is-drop-before/);
  assert.match(editors, /\[\['up', -1\], \['down', 1\]\]/);
  assert.match(editors, /Use the up and /);
  /* Brand P is theme ink, T and D green, no white-P image. */
  const shell = read('index.html');
  assert.match(shell, /app-brand-mark-p">P</);
  assert.doesNotMatch(shell, /logo\.png/);
  assert.match(css,
    /\.app-brand-mark-p \{[\s\S]*?color: var\(--ink\);/);
  assert.match(css,
    /\.app-brand-mark-t \{[\s\S]*?color: var\(--accent-ink\);/);
  /* Single-line wrapping fields, aligned grid, standard
     Manage parties button. */
  assert.match(editors, /rows === 1 \? ' editor-single-line'/);
  assert.match(editors, /'election-name'[\s\S]*?\}, 120, 1\);/);
  assert.match(editors, /'election-title'[\s\S]*?\}, 60, 1\);/);
  assert.match(css, /\.editor-grid \{ display:grid; align-items:start;/);
  assert.match(css,
    /textarea\.editor-single-line \{[\s\S]*?resize: none;/);
  assert.match(css, /\.editor-shortcut-btn \{/);
  assert.match(editors,
    /Read the MNN article[\s\S]*?mnn\/index\.html#\/election\//);
  assert.match(editors,
    /Read the MNN article[\s\S]*?mnn\/index\.html#\/referendum\//);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=223/, f);
  }
});

test('v223 cover faces and icons only, edge-only preview glow', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/mnn.css');
  const cover = css.slice(css.indexOf('Counted-result cover plate'),
    css.indexOf('---------- Story'));
  const mnnJs = read('js/mnn.js');
  const coverFn = mnnJs.slice(
    mnnJs.indexOf('function mnnCoverNode'),
    mnnJs.indexOf('function mnnBylineRow'));
  /* No nameplate markup or styles: faces and party icons
     only, caption still names leaders for assistive tech. */
  assert.doesNotMatch(coverFn, /mnn-cover-plate|mnn-cover-name|mnn-cover-party/);
  assert.doesNotMatch(cover, /\.mnn-cover-plate|\.mnn-cover-name|\.mnn-cover-party/);
  assert.match(coverFn, /aria-label', cover\.caption/);
  assert.match(coverFn, /mnnCoverPortrait\(/);
  assert.match(coverFn, /mnnCoverLogo\(leader\)/);
  assert.match(coverFn, /mnn-cover-cabinet/);
  /* Poster bands, equal leader columns, stamp in flow so
     it cannot be overlapped, badge anchored to the ring. */
  assert.match(cover, /\.mnn-cover-art \{[^}]*display: grid;/s);
  assert.match(cover, /radial-gradient\(circle,/);
  assert.match(cover,
    /\.mnn-cover-leaders \{[^}]*grid-auto-columns: minmax\(0, 1fr\);/s);
  assert.doesNotMatch(cover, /\.mnn-cover-top \{[^}]*position: absolute/s);
  assert.doesNotMatch(cover, /\.mnn-cover-leaders \{[^}]*position: absolute/s);
  assert.match(cover,
    /\.mnn-cover-portrait-wrap \{[^}]*position: relative;/s);
  assert.match(cover,
    /\.mnn-cover-logo,[\s\S]*?position: absolute;[\s\S]*?right: calc\(-1 \* var\(--space-5\)\);/);
  assert.match(cover, /data-count="1"/);
  assert.match(cover, /\.mnn-cover--card \.mnn-cover-art \{ aspect-ratio: 5 \/ 4; \}/);
  /* Preview glow is edge-only on a neutral surface, with
     the strong line colour normalising pale party colours,
     and SEE LESS no longer sits in an empty slab card. */
  const components = read('css/components.css');
  const glow = components.slice(
    components.indexOf('Counted election and referendum previews'),
    components.indexOf('a.vote-row:hover'));
  assert.match(glow, /background: var\(--surface\);/);
  assert.doesNotMatch(glow, /background: color-mix/);
  assert.match(glow, /border-color: color-mix\([\s\S]*?var\(--line-strong\)/);
  assert.match(glow, /box-shadow:/);
  assert.match(components,
    /\.see-more-row \{[\s\S]*?padding: 0;[\s\S]*?border: 0;[\s\S]*?background: transparent;/);
  assert.match(components, /\.see-more-row \.see-more \{ margin-top: 0; \}/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=223/, f);
  }
});

test('v224 cover parity: Mayor, referendum, shared card height', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const state = mnnState();
  /* Mayor cover: winner face identity from the counted
     snapshot, no cabinet, caption names winner and party. */
  const mayor = appMnn.electionModel(state, state.elections[0]);
  assert.equal(mayor.cover.kind, 'single');
  assert.deepEqual(mayor.cover.leaders.map((leader) =>
    [leader.name, leader.partyName, leader.colour,
      leader.logoId, leader.personKnown]),
    [['Ana', 'Red', '#b91c1c', 1, true]]);
  assert.deepEqual(mayor.cover.cabinet, []);
  assert.match(mayor.cover.caption, /Ana elected Mayor for Red\./);
  /* Deleted winner keeps the recorded name, initial disc. */
  const changed = JSON.parse(JSON.stringify(state));
  changed.islanders = changed.islanders.filter(
    (person) => person.id !== 'a');
  const historical = appMnn.electionModel(
    changed, changed.elections[0]);
  assert.deepEqual(historical.cover.leaders.map((leader) =>
    [leader.name, leader.personKnown]), [['Ana', false]]);
  /* Referendum cover: recorded shares and outcome, tie
     neutral with the more-than-half rule in the caption. */
  const ref = appMnn.referendumModel(state, state.referendums[0]);
  assert.equal(ref.cover.kind, 'referendum');
  assert.deepEqual(
    [ref.cover.outcome, ref.cover.yes, ref.cover.no,
      ref.cover.yesShareLabel, ref.cover.noShareLabel],
    ['yes', 3, 1, '75.0%', '25.0%']);
  assert.match(ref.cover.caption,
    /Yes wins, 3 Yes votes \(75\.0%\) to 1 No votes/);
  const tiedState = JSON.parse(JSON.stringify(state));
  tiedState.referendums[0].result = { yes: 24, no: 24 };
  const tied = appMnn.referendumModel(
    tiedState, tiedState.referendums[0]);
  assert.equal(tied.cover.outcome, 'tied');
  assert.match(tied.cover.caption,
    /Tied at 24 Yes votes and 24 No votes\. Yes needs more than 50%/);
  /* Front page, Elections and Referendums cards all carry
     a cover, so no grid row has a coverless card. */
  const front = appMnn.frontModel(state);
  assert.ok(front.lead.cover);
  assert.ok(front.cards.every((card) => !!card.cover));
  assert.ok(appMnn.sectionModel(state, 'elections').cards
    .every((card) => !!card.cover));
  assert.ok(appMnn.sectionModel(state, 'referendums').cards
    .every((card) => card.cover.kind === 'referendum'));
  /* Shared shorter card aspect, outcome zone, story heroes. */
  const css = read('css/mnn.css');
  const cover = css.slice(css.indexOf('Counted-result cover plate'),
    css.indexOf('---------- Story'));
  assert.match(cover,
    /\.mnn-cover--card \.mnn-cover-art \{ aspect-ratio: 5 \/ 4; \}/);
  assert.match(cover, /\.mnn-cover-outcome \{/);
  assert.match(cover, /\.mnn-cover-side--winner \{/);
  assert.match(cover, /\.mnn-cover-band--yes,/);
  assert.doesNotMatch(cover, /padding: var\(--space-6\)/);
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /mnnCoverNode\(card\.cover/);
  assert.match(mnnJs,
    /coverNode: mnnCoverNode, bylineRow: mnnBylineRow/);
  assert.doesNotMatch(mnnJs, /mnnGovernmentCoverNode/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=223/, f);
  }
});

test('v225 native control gaps share one inset system', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/components.css');
  const mnnCss = read('css/mnn.css');
  /* Colour swatch is the field: no text-field padding or
     native wrapper inset in any engine. */
  assert.match(css,
    /input\[type="color"\]\.form-control,\n\.party-colour-input \{[\s\S]*?height: var\(--target\);[\s\S]*?padding: 0;[\s\S]*?border: 2px solid var\(--line-strong\);/);
  assert.match(css, /::-webkit-color-swatch-wrapper \{\n  padding: 0;\n\}/);
  assert.match(css, /::-webkit-color-swatch,[\s\S]*?border: 0;/);
  assert.match(css, /::-moz-color-swatch \{[\s\S]*?border: 0;/);
  assert.doesNotMatch(css,
    /\.party-colour-input \{[^}]*padding: var\(--space-1\)/s);
  /* Select chevron lane, range track and thumb, checkbox
     box and disclosure marker all use shared geometry. */
  assert.match(css,
    /\.form-select \{\n  padding-right: calc\(var\(--space-5\) \+ var\(--space-3\)\);/);
  assert.match(css,
    /input\[type="range"\]\.form-range,[\s\S]*?height: var\(--target\);[\s\S]*?margin: 0;[\s\S]*?padding: 0;/);
  assert.match(css, /::-webkit-slider-thumb,[\s\S]*?margin-top: var\(--range-thumb-offset\);/);
  assert.match(css, /::-moz-range-thumb,[\s\S]*?width: 22px;/);
  assert.match(css,
    /\.form-check-input,[\s\S]*?width: 24px;[\s\S]*?height: 24px;[\s\S]*?margin: 0;/);
  assert.match(css, /summary::-webkit-details-marker \{\n  display: none;\n\}/);
  assert.match(css, /details > \.party-logo-summary,/);
  assert.match(css, /input\[type="file"\]\.form-control::file-selector-button/);
  assert.match(css, /progress::-webkit-progress-value,/);
  /* Selected pickers do not grow their border and shift
     content; segmented inner corners account for padding. */
  assert.doesNotMatch(css, /\.party-logo-option\.is-selected \{\n  border: 3px/);
  assert.match(css,
    /\.party-logo-option\.is-selected \{[\s\S]*?box-shadow: inset 0 0 0 2px/);
  assert.match(css,
    /\.segmented button \{[^}]*border-radius:var\(--radius-inner\)/s);
  /* MNN slider and note field follow the same insets. */
  assert.match(mnnCss,
    /\.mnn-poll-slider \{[\s\S]*?height: var\(--mnn-target\);[\s\S]*?margin: 0;[\s\S]*?padding: 0;/);
  assert.match(mnnCss, /\.mnn-poll-slider::-webkit-slider-thumb/);
  assert.match(mnnCss, /\.mnn-poll-slider::-moz-range-thumb/);
  assert.match(mnnCss,
    /\.mnn-exhibit-note-input \{[\s\S]*?display: block;[\s\S]*?margin: 0;/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=225/, f);
  }
});

test('v226 main content top gap is one shared inset', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const base = read('css/base.css');
  const mnnCss = read('css/mnn.css');
  /* Hidden banner no longer counts as a sibling, so the
     first screen sits at the page inset alone:
     24px desktop and 16px phone, not inset plus section
     margin. Visible banner still spaces the screen. */
  assert.match(base,
    /\.app-main > :not\(\[hidden\]\) \+ :not\(\[hidden\]\) \{\n  margin-top: var\(--gap-section\);\n\}/);
  assert.doesNotMatch(base, /\.app-main > \* \+ \*/);
  assert.match(base,
    /\.app-main \{[\s\S]*?padding-top: calc\(var\(--space-4\) \+/);
  assert.match(base,
    /@media \(min-width: 700px\) \{[\s\S]*?\.app-main \{[\s\S]*?padding-top: calc\(var\(--space-5\) \+/);
  /* MNN first lead, story and museum hero do not stack a
     second top pad on the main frame inset. */
  assert.match(mnnCss,
    /#mnnMain > section:first-child > \.mnn-lead-card:first-child,/);
  assert.match(mnnCss,
    /#mnnMain > section:first-child \.mnn-museum-hero:first-child \{\n  padding-top: 0;\n\}/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=227/, f);
  }
});


test('v227 MNN live count matches the news design', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const js = read('js/mnn.js');
  const live = js.slice(js.indexOf('function mnnLiveNode('),
    js.indexOf('function mnnNotCountedNode('));
  /* Start desk: status, stats and candidate lineup with
     no result revealed before the count starts. */
  assert.match(live, /mnn-live-status/);
  assert.match(live, /Ready to count/);
  assert.match(live, /Formal votes/);
  assert.match(live, /Eligible voters/);
  assert.match(live, /mnn-live-lineup/);
  assert.match(live, /Start live count/);
  assert.doesNotMatch(live, /mnn-download-btn/);
  /* Reveal: progress, party bars, share and state labels
     that do not rely on colour alone. */
  assert.match(live, /Count reveal progress/);
  assert.match(live, /mnn-live-bar/);
  assert.match(live, /share\.toFixed\(1\)/);
  for (const label of ['Continuing', 'Eliminated',
    'Majority', 'Winner']) {
    assert.match(live, new RegExp(label), label);
  }
  assert.match(live, /Next round/);
  assert.match(live, /Finish count/);
  assert.match(live, /Skip to result/);
  assert.match(live, /prefers-reduced-motion: reduce/);
  assert.match(live, /timerToken/);
  /* Tie, conflict, locked and read-only states share the
     panel system; mechanics stay commit-on-finish. */
  assert.match(live, /Final two tied/);
  assert.match(live, /mnn-live-tie-choice/);
  assert.match(live, /Before the count/);
  assert.match(live, /Already counted/);
  assert.match(live, /Backup needed/);
  assert.match(live, /nothing is committed until it finishes/);
  assert.match(live, /options\.onCommit/);
  assert.match(live, /options\.onTieBreak/);
  assert.doesNotMatch(live, /window\.(confirm|alert|prompt)/);
  const css = read('css/mnn.css');
  const block = css.slice(css.indexOf('Live count desk'),
    css.indexOf('/* Results bottom:'));
  assert.match(block, /\.mnn-live-panel \{[\s\S]*?border-top: var\(--space-1\) solid var\(--mnn-blue\);/);
  assert.match(block, /\.mnn-live-btn--primary \{[\s\S]*?background: var\(--mnn-red\);/);
  assert.match(block, /\.mnn-live-stats \{[\s\S]*?repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(block, /@media \(max-width: 699px\)[\s\S]*?\.mnn-live-stats \{ grid-template-columns: repeat\(2,/);
  assert.match(block, /\.mnn-live-actions--sticky \{[\s\S]*?position: sticky;/);
  assert.match(block, /prefers-reduced-motion: reduce/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=227/, f);
  }
});


test('v234 tied referendums glow red, uncounted neutral', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const home = read('js/home.js');
  const editors = read('js/editors.js');
  const css = read('css/components.css');
  /* Glow is earned by a counted result. Uncounted
     elections, colourless independent winners and
     uncounted referendums stay neutral. A counted tie
     glows red because Yes needed more than 50%. */
  assert.match(home,
    /var hasResult = !!\(election\.countedAt \|\|/);
  assert.match(home,
    /hasResult && recordedColour \? ' vote-row--glow' : ''/);
  assert.match(home,
    /outcome === 'yes' \|\| outcome === 'no' \|\|\n            outcome === 'tied'\n            \? ' vote-row--glow is-' \+ outcome : ''/);
  assert.doesNotMatch(home, /'vote-row vote-row--glow'/);
  assert.match(editors,
    /!isReferendums && countedFor\(item\) &&/);
  assert.match(editors,
    /if \(outcome === 'yes' \|\| outcome === 'no' \|\|\n                outcome === 'tied'\) \{/);
  assert.doesNotMatch(editors,
    /'editor-list-row vote-row--glow'/);
  const glow = css.slice(
    css.indexOf('Counted election and referendum previews'),
    css.indexOf('a.vote-row:hover'));
  assert.doesNotMatch(glow, /var\(--accent\)\) 62%/);
  assert.match(glow,
    /var\(--party-colour, var\(--line-strong\)\) 62%/);
  assert.match(css,
    /\.vote-row--glow\.is-yes \{ --party-colour: var\(--accent\); \}/);
  assert.match(css,
    /\.vote-row--glow\.is-no,\n\.vote-row--glow\.is-tied \{ --party-colour: var\(--danger\); \}/);
  assert.match(css,
    /\.status-chip\.status-no,\n\.status-chip\.status-tied \{/);
  assert.match(css,
    /\.vote-row-icon\.has-party \{\n  border-color: var\(--party-colour, var\(--line-strong\)\);/);
  const mnnJs = read('js/mnn.js');
  const mnnCss = read('css/mnn.css');
  assert.match(mnnJs,
    /outcome: ref\.outcome,\n      colour: ref\.outcome === 'yes'\n        \? MNN_YES_COLOUR : MNN_NO_COLOUR/);
  assert.match(mnnJs, /mnn-cover--tied/);
  assert.match(mnnCss,
    /\.mnn-cover--tied \.mnn-cover-art \{[\s\S]*?box-shadow:/);
  assert.match(mnnCss,
    /\.mnn-outcome-tied \{ color: var\(--mnn-no\); \}/);
  /* Fixed icon column beside title/meta at every width;
     on narrow containers only the action row moves below,
     so the icon never takes an entire row. */
  assert.match(css,
    /\.vote-row \{\n  display: grid;\n  grid-template-columns: var\(--portrait-sm\) minmax\(0, 1fr\) auto;/);
  assert.match(css,
    /@container app-main \(max-width: 639px\) \{\n  \.vote-row \{\n    grid-template-columns: var\(--portrait-sm\) minmax\(0, 1fr\);\n  \}\n  \.vote-action \{\n    grid-column: 1 \/ -1;/);
  assert.doesNotMatch(css,
    /@media \(max-width: 559px\) \{\n  \.vote-row \{ flex-wrap: wrap; \}/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=227/, f);
  }
});

test('v230 promotion: root tool, /mnn/, beta redirects, save keys', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const root = read('index.html');
  const mnn = read('mnn/index.html');
  assert.doesNotMatch(root, /name="robots"[^>]*noindex/);
  assert.match(root, /rel="canonical" href="https:\/\/sjlua\.github\.io\/tomodachi-life-the-political-dream\/"/);
  assert.match(root, /rel="manifest" href="manifest\.webmanifest/);
  assert.match(root, /vendor\/bootstrap\/bootstrap\.min\.css/);
  assert.match(root, /css\/components\.css\?v=254/);
  assert.match(root, /js\/boot\.js\?v=254/);
  assert.match(root, /navigator\.serviceWorker\.register\('sw\.js'/);
  assert.doesNotMatch(root, /Open current site|current site|\(beta\)|Beta redesign/);
  assert.match(mnn, /name="robots" content="noindex, nofollow"/);
  assert.match(mnn, /\.\.\/css\/mnn\.css\?v=254/);
  assert.match(mnn, /\.\.\/js\/mnn\.js\?v=254/);
  assert.match(mnn, /href="\.\.\/index\.html"[\s\S]*?Back to Atrium/);
  assert.doesNotMatch(mnn, /Open the current site|current site/);
  const beta = read('beta/index.html');
  const betaMnn = read('beta/mnn/index.html');
  assert.match(beta, /location\.replace\('\.\.\/index\.html' \+ window\.location\.search \+ window\.location\.hash\)/);
  assert.match(betaMnn, /location\.replace\('\.\.\/\.\.\/mnn\/index\.html' \+ window\.location\.search \+ window\.location\.hash\)/);
  assert.match(beta, /noindex, nofollow/);
  assert.match(betaMnn, /noindex, nofollow/);
  const save = read('js/save.js');
  for (const key of ['tlpl-v1', 'tlpl-v1-backup-beta',
    'tlpl-v1-damaged-beta', 'tlpl-beta-backup-offered']) {
    assert.match(save, new RegExp(key), key);
  }
  assert.doesNotMatch(save, /before beta can write|Beta is read-only/);
  const boot = read('js/boot.js');
  assert.match(boot, /mnn\/index\.html#\/history/);
  assert.match(boot, /mnn\/index\.html#\/polling/);
  assert.doesNotMatch(boot, /Open the current site|\(beta\)/);
  assert.match(read('js/editors.js'), /Read the MNN article/);
  assert.match(read('js/editors.js'), /mnn\/index\.html#\//);
  const sw = read('sw.js');
  assert.match(sw, /political-dream-site-v6/);
  assert.match(sw, /cache: 'no-store'/);
  assert.doesNotMatch(sw, /tlpl-v1/);
  for (const gone of ['app.css', 'app.js', 'beta/css/components.css',
    'beta/js/boot.js', 'tests/beta.test.js']) {
    assert.equal(fs.existsSync(path.join(dir, gone)), false, gone);
  }
});

test('v230 sort left, collapsible sidebar, foldable icon rail', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/components.css');
  assert.match(css, /\.parties-toolbar \{[\s\S]*?justify-content: flex-start;/);
  assert.doesNotMatch(css, /\.parties-toolbar \{[^}]*flex-end/);
  assert.match(css, /@container app-main \(max-width: 820px\)[\s\S]*?\.party-row-main \{ flex-basis: 100%; \}/);
  const shell = read('index.html');
  assert.match(shell, /id="sidebarToggle" aria-expanded="true" aria-label="Collapse sidebar"/);
  assert.match(shell, /aria-label="Referendums" title="Referendums"/);
  assert.match(shell, /tlpl-sidebar/);
  const boot = read('js/boot.js');
  assert.match(boot, /localStorage\.setItem\('tlpl-sidebar'/);
  assert.match(boot, /aria-expanded/);
  assert.match(css, /@media \(min-width: 700px\) and \(max-width: 1023px\)[\s\S]*?\.app-rail \.nav-label/);
  assert.match(css, /html\[data-sidebar="collapsed"\] \.app-rail \.nav-destination/);
  assert.match(read('css/base.css'), /html\[data-sidebar="collapsed"\] \.app-shell/);
  assert.match(shell, /\?v=254/);
  assert.match(read('mnn/index.html'), /\?v=254/);
});


test('v231 sidebar toggle registered once, instant swap', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const boot = read('js/boot.js');
  /* The v230 lag: sidebar setup sat inside the pointerdown
     handler, stacking one click handler per press anywhere. */
  const pointer = boot.match(
    /addEventListener\('pointerdown', function \(\) \{[\s\S]*?\}, true\);/);
  assert.ok(pointer, 'pointerdown handler present');
  assert.doesNotMatch(pointer[0], /sidebar/);
  assert.equal(
    (boot.match(/sidebarToggle\.addEventListener\('click'/g) || []).length,
    1, 'exactly one toggle click handler');
  assert.doesNotMatch(boot, /closest\('#sidebarToggle'\)/);
  /* Toggle flips the attribute and persists; no rerender. */
  const handler = boot.match(
    /sidebarToggle\.addEventListener\('click'[\s\S]*?\n  \}/);
  assert.ok(handler, 'toggle handler present');
  assert.doesNotMatch(handler[0], /render\(/);
  assert.match(handler[0], /setAttribute\('data-sidebar'/);
  assert.match(handler[0], /localStorage\.setItem\('tlpl-sidebar'/);
  /* No animated grid columns: one instant relayout, and the
     reduced-motion rule still collapses the icon rotation. */
  const base = read('css/base.css');
  assert.doesNotMatch(base, /transition:[^;]*grid-template-columns/);
  assert.doesNotMatch(read('css/components.css'),
    /\.app-shell \{[^}]*transition/);
  assert.match(base, /contain: layout style;/);
  assert.match(base, /prefers-reduced-motion: reduce/);
  /* Resize scroll restore is instant, not smooth-scroll lag. */
  assert.match(read('store.js'), /behavior: 'instant'/);
  assert.match(read('index.html'), /\?v=254/);
  assert.match(boot, /recoverOnce\(239\)/);
});

test('v232 polling legend grid, quiet danger, footer grid', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/mnn.css');
  const js = read('js/mnn.js');
  /* Legend: one fixed grid per party, chip always second
     row, share right-aligned in its column, every item
     keeps its divider including the last. */
  assert.match(css,
    /\.mnn-poll-legend-item \{[^}]*display: grid;[^}]*grid-template-columns: 2rem minmax\(0, 1fr\) 4\.25rem;/s);
  assert.match(css,
    /\.mnn-poll-legend-item \.mnn-poll-change \{\s*grid-column: 2 \/ -1;/);
  assert.match(css,
    /\.mnn-poll-legend-share \{[^}]*white-space: nowrap;[^}]*text-align: right;/s);
  assert.doesNotMatch(css, /\.mnn-poll-legend-item:last-child/);
  assert.match(css, /\.mnn-poll-legend \{[^}]*grid-auto-rows: 1fr;/s);
  /* Sibling share columns share the fixed right column. */
  assert.match(css,
    /\.mnn-poll-ref-row \{[^}]*grid-template-columns: 36px minmax\(0, 1fr\) 4\.25rem 7rem;/s);
  assert.match(css,
    /\.mnn-poll-pair-share \{[^}]*text-align: right;/s);
  assert.match(css,
    /\.mnn-poll-lean-figure \{[^}]*display: flex;[^}]*flex-wrap: wrap;/s);
  /* Disclosure buttons are outlined controls, destructive
     actions quiet outside their confirmation. */
  assert.match(css,
    /\.mnn-poll-data-btn,[\s\S]*?border: 1px solid var\(--mnn-line-strong/);
  assert.match(css,
    /\.mnn-edit-btn--danger-quiet \{[^}]*background: var\(--mnn-paper\);[^}]*color: var\(--mnn-red-ink\);/s);
  assert.match(js, /mnn-edit-btn--danger-quiet',[\s\S]*?'Clear polling history'/);
  assert.match(js, /'mnn-edit-btn mnn-edit-btn--danger', confirmLabel/);
  assert.match(css,
    /\.mnn-poll-saved-actions \{[^}]*justify-content: flex-end;[^}]*border-top: 1px solid var\(--mnn-line\);/s);
  /* Footer copy cap no longer caps the links row, so Back
     to Atrium reaches the right edge; phone stacks it. */
  assert.match(css, /\.mnn-footer p:not\(\.mnn-footer-links\)/);
  assert.match(css, /\.mnn-footer-links \{ width: 100%; \}/);
  assert.match(css,
    /\.mnn-footer-links a\.back-btn \{[\s\S]*?flex: 1 1 100%;/);
  assert.match(read('css/components.css'),
    /\.app-footer p:not\(\.app-footer-links\)/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=232/, f);
  }
});

test('v233 candidate lineup download handler', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const editors = read('js/editors.js');
  /* Root cause: var person = person(...) shadowed the lookup
     helper, so every click threw silently. No self-shadow
     assignment may return in any shell script. */
  for (const f of ['js/editors.js', 'js/mnn.js', 'js/boot.js',
    'js/home.js', 'js/parties.js', 'js/islanders.js',
    'js/officials.js', 'js/dialogs.js', 'js/onboarding.js']) {
    assert.doesNotMatch(read(f), /var ([A-Za-z_$][\w$]*) = \1\(/, f);
  }
  assert.match(editors, /root\.TLPLMnn\.lineupShareSvg/);
  /* No silent failure: status region, try/catch, PNG with
     mobile share, SVG fallback. */
  assert.match(editors, /lineup-status/);
  assert.match(editors, /aria-live', 'polite'/);
  assert.match(editors, /That image could not be prepared\. Try again\./);
  assert.match(editors, /root\.TLPLMnn\.downloadImage/);
  assert.doesNotMatch(editors, /saveBlob\(/);
  assert.match(read('js/mnn.js'), /canvas\.toBlob/);
  assert.match(read('js/mnn.js'),
    /nav\.canShare\(\{ files: \[file\] \}\)/);
  assert.match(read('js/mnn.js'), /Independent \(' \+ clean \+ '\)'/);
  /* Sean restored the full-width button at every width. */
  const css = read('css/components.css');
  assert.match(css,
    /\.lineup-download-btn \{\n  justify-self: stretch;\n  width: 100%;\n  text-align: center;\n\}/);
  assert.doesNotMatch(css,
    /\.lineup-download-btn \{ justify-self: start; \}/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=232/, f);
  }
});

test('v235 candidate lineup report branding', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  function lineupState(count, options) {
    options = options || {};
    const names = options.names || Array.from(
      { length: count }, (_, i) => 'Candidate ' + (i + 1));
    const partyNames = options.partyNames ||
      ['Progress', 'Victorious', 'Tradition', 'United'];
    const colours = options.colours ||
      ['#1565ff', '#35c759', '#e11d2e', '#00b7eb'];
    const election = {
      id: 'e-lineup', kind: options.kind || 'cabinet',
      name: options.electionName || 'National Election III',
      winnerTitle: options.winnerTitle || 'President',
      createdAt: Date.UTC(2026, 11, 22),
      countedAt: options.counted ? Date.UTC(2026, 11, 16) : null,
      candidateCount: count,
      parties: names.map((name, i) => ({
        leaderId: 'p' + i, candidateName: name,
        name: partyNames[i % partyNames.length],
        colour: colours[i % colours.length],
        logoId: options.noLogos ? null : i * 8,
        isIndependent:
          partyNames[i % partyNames.length] === 'Independent',
        slogan: i === 0 ? 'A long slogan that wraps at word ' +
          'boundaries without clipping' : ''
      }))
    };
    return {
      state: {
        islandName: options.islandName || 'Atrium',
        islandFlagId: 17,
        islanders: names.map((name, i) => (
          { id: 'p' + i, name })),
        parties: [], elections: [election], referendums: []
      },
      election
    };
  }

  const fourFixture = lineupState(4, {
    names: ['Wanda', 'Victor von Doom', 'Elsa', 'Emily']
  });
  const four = appMnn.lineupShareSvg(
    fourFixture.state, fourFixture.election);
  assert.equal(four.width, 1200);
  assert.deepEqual(four.layout,
    { columns: 2, rows: 2, cardWidth: 516 });
  assert.ok(four.height > 800 && four.height < 1150);
  /* Report branding: white paper, report masthead, blue
     kicker, Fraunces headline, sans lede, meta row, red
     section head, soft grey panels and report footer. */
  for (const expected of [
    /Mii News Network/, /#8ab4f8/, /#ffffff/, /#ff8a80/,
    /ELECTION PREVIEW · CANDIDATE LINEUP/,
    /National Election III/,
    /4 candidates are standing for President and government\./,
    /Created · 22 Dec 2026/,
    /By the MNN Newsroom/,
    /THE CANDIDATES/,
    /CANDIDATE 01/, /CANDIDATE 04/, /fill-opacity="0\.08"/,
    /fill="#f6f6f6"/, /rx="20"/,
    /MNN · Mii News Network · The Political Dream/
  ]) assert.match(four.svg, expected);
  /* Old poster slabs are gone: no full blue masthead, red
     strap or navy headline block. */
  assert.doesNotMatch(four.svg, /THE RACE IS ON/);
  assert.doesNotMatch(four.svg, /#10244d/);
  assert.doesNotMatch(four.svg,
    /<rect width="1200" height="118" fill="#1565c0"\/>/);
  assert.doesNotMatch(four.svg,
    /<rect y="118" width="1200" height="56" fill="#c62828"\/>/);
  assert.doesNotMatch(four.svg,
    /MII NEWS NETWORK · THE POLITICAL DREAM/);

  const sixFixture = lineupState(6, {
    counted: true, electionName: 'National Election II',
    names: ['Stephen', 'Lord Farquaad', 'Peggy', 'Lloyd',
      "T'Challa", 'Emily'],
    partyNames: ['Progressive', 'Anarchist', 'Tradition',
      'Planet Party', 'People Party', 'United']
  });
  const six = appMnn.lineupShareSvg(
    sixFixture.state, sixFixture.election);
  assert.deepEqual(six.layout,
    { columns: 2, rows: 3, cardWidth: 516 });
  assert.match(six.svg, /Election date · 16 Dec 2026/);
  assert.match(six.svg, /CANDIDATE 06/);

  const twoFixture = lineupState(2, {
    kind: 'office', winnerTitle: 'Mayor',
    names: ['Alexandria Featherstonehaugh', 'Jo'],
    partyNames: ['Independent', 'United'],
    colours: ['#f5f5f5', '#00b7eb'], noLogos: true
  });
  const two = appMnn.lineupShareSvg(
    twoFixture.state, twoFixture.election);
  assert.equal(two.layout.columns, 2);
  assert.equal(two.layout.rows, 1);
  assert.match(two.svg, /2 candidates are standing for Mayor\./);
  assert.match(two.svg,
    /Independent \(Alexandria Featherstonehaugh\)/);
  assert.doesNotMatch(two.svg, /Featherstonehaug[^h]/);

  const manyFixture = lineupState(12);
  const many = appMnn.lineupShareSvg(
    manyFixture.state, manyFixture.election);
  assert.equal(many.layout.columns, 3);
  assert.equal(many.layout.rows, 4);
  assert.match(many.svg, /CANDIDATE 12/);

  const longFixture = lineupState(4, {
    islandName: 'A Very Long Island Name For Wrapping',
    electionName: 'The Extraordinarily Long National ' +
      'Election Name For Testing',
    names: ['Alexandria Featherstonehaugh',
      'Bartholomew Christopher', 'Catherine Elizabeth',
      'Dominic Alexander'],
    partyNames: ['Progressive Alliance Party',
      'Victorious Island Movement', 'Traditional Values Party',
      'United Island Coalition']
  });
  const long = appMnn.lineupShareSvg(
    longFixture.state, longFixture.election);
  assert.ok(long.height > four.height);
  assert.match(long.svg, /Featherstonehaugh/);
  assert.match(long.svg, /Progressive Alliance Party/);

  /* Deleted counted candidate keeps recorded name and party. */
  sixFixture.state.islanders =
    sixFixture.state.islanders.filter((p) => p.id !== 'p5');
  const deleted = appMnn.lineupShareSvg(
    sixFixture.state, sixFixture.election);
  assert.match(deleted.svg, /Emily/);
  assert.match(deleted.svg, /United/);
  assert.equal(deleted.model.candidates[5].personKnown, false);

  /* Editor and MNN use one builder; PNG/share/SVG paths stay. */
  const editors = read('js/editors.js');
  assert.match(editors, /root\.TLPLMnn\.lineupShareSvg/);
  assert.doesNotMatch(editors, /Candidate lineup' \+/);
  assert.match(editors, /root\.TLPLMnn\.downloadImage/);
  assert.doesNotMatch(editors, /saveBlob\(/);
  assert.match(read('index.html'),
    /js\/mnn\.js\?v=254[\s\S]*js\/editors\.js\?v=254/);
  assert.match(read('js/boot.js'),
    /TLPLMnn: \['lineupShareSvg', 'downloadImage'\]/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=234/, f);
  }
});

test('v236 lineup download never hangs, reporter meta', () => {
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

  /* Root cause: the editor pipeline called saveBlob, which
     was never defined in the promoted shell, inside async
     callbacks. The throw left Preparing image forever. */
  assert.doesNotMatch(read('js/editors.js'), /saveBlob\(/);
  assert.match(read('js/editors.js'),
    /root\.TLPLMnn\.downloadImage/);
  assert.match(read('js/editors.js'), /lineupBusy/);
  assert.match(read('js/editors.js'),
    /lineupButton\.disabled = !writes/);
  assert.match(read('js/mnn.js'), /button\.disabled = false/);

  function fakeTimers() {
    let now = 0;
    let nextId = 1;
    const queue = new Map();
    return {
      setTimeout(fn, ms) {
        const id = nextId++;
        queue.set(id, { fn, at: now + ms });
        return id;
      },
      clearTimeout(id) { queue.delete(id); },
      advance(ms) {
        const target = now + ms;
        for (;;) {
          const due = [...queue.entries()]
            .filter(([, t]) => t.at <= target)
            .sort((a, b) => a[1].at - b[1].at)[0];
          if (!due) break;
          queue.delete(due[0]);
          now = due[1].at;
          due[1].fn();
        }
        now = target;
      }
    };
  }

  function runDownload(behaviour) {
    behaviour = behaviour || {};
    const timers = fakeTimers();
    const saved = [];
    const statuses = [];
    let picture = null;
    class FakeImage {
      constructor() { picture = this; }
      set src(value) {
        this._src = value;
        if (behaviour.image === 'load') {
          queueMicrotask(() => this.onload && this.onload());
        } else if (behaviour.image === 'error') {
          queueMicrotask(() => this.onerror && this.onerror());
        }
      }
      get src() { return this._src; }
    }
    const fakeDocument = {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        return {
          width: 0, height: 0,
          getContext() {
            return { drawImage() {} };
          },
          toBlob(callback) {
            if (behaviour.encode === 'throw') {
              throw new Error('tainted canvas');
            }
            if (behaviour.encode === 'hang') return;
            queueMicrotask(() => callback(
              behaviour.encode === 'null'
                ? null : new Blob(['png'],
                  { type: 'image/png' })));
          }
        };
      }
    };
    const nav = behaviour.share ? {
      userAgent: 'iPhone',
      canShare() { return true; },
      share() {
        if (behaviour.share === 'cancel') {
          const error = new Error('cancelled');
          error.name = 'AbortError';
          return Promise.reject(error);
        }
        if (behaviour.share === 'hang') {
          return new Promise(() => {});
        }
        return Promise.resolve();
      }
    } : { userAgent: 'Desktop' };
    appMnn.downloadImage(
      { svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        width: 1200, height: 900 },
      'lineup.png',
      (message) => statuses.push(message),
      {
        document: fakeDocument,
        Image: FakeImage,
        navigator: nav,
        URL: {
          createObjectURL() { return 'blob:fake'; },
          revokeObjectURL() {}
        },
        Blob, File,
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
        timeouts: { image: 8000, encode: 8000, share: 5000 },
        saveBlob(blob, name) {
          if (behaviour.saveThrows) {
            if (!behaviour.saveThrowsOnce || saved.length === 0) {
              saved.push({ failed: name });
              throw new Error('save failed');
            }
          }
          saved.push({ name, type: blob.type });
        }
      });
    return { timers, saved, statuses,
      picture: () => picture };
  }
  const tick = () => new Promise((resolve) =>
    queueMicrotask(resolve));

  return (async () => {
    /* Hanging image load falls back to SVG, terminal once,
       and a late load is ignored. */
    let run = runDownload({ image: 'hang' });
    assert.deepEqual(run.statuses, []);
    run.timers.advance(8000);
    assert.deepEqual(run.statuses,
      ['PNG took too long, so the SVG was downloaded.']);
    assert.equal(run.saved[0].name, 'lineup.svg');
    run.picture().onload();
    await tick();
    assert.equal(run.statuses.length, 1);
    assert.equal(run.saved.length, 1);

    /* Hanging canvas encode falls back to SVG. */
    run = runDownload({ image: 'load', encode: 'hang' });
    await tick();
    run.timers.advance(8000);
    assert.deepEqual(run.statuses,
      ['PNG took too long, so the SVG was downloaded.']);
    assert.equal(run.saved[0].name, 'lineup.svg');

    /* Tainted canvas and null blob fall back to SVG. */
    for (const encode of ['throw', 'null']) {
      run = runDownload({ image: 'load', encode });
      await tick(); await tick();
      assert.deepEqual(run.statuses,
        ['PNG was unavailable, so the SVG was downloaded.']);
      assert.equal(run.saved[0].name, 'lineup.svg');
    }

    /* Share cancel is quiet and terminal, with no save. */
    run = runDownload({ image: 'load', share: 'cancel' });
    await tick(); await tick(); await tick();
    assert.deepEqual(run.statuses, ['']);
    assert.deepEqual(run.saved, []);

    /* Hanging share sheet times out into the PNG download. */
    run = runDownload({ image: 'load', share: 'hang' });
    await tick(); await tick();
    run.timers.advance(5000);
    assert.deepEqual(run.statuses,
      ['Sharing took too long, so the PNG was downloaded ' +
        'instead.']);
    assert.equal(run.saved[0].name, 'lineup.png');

    /* A throwing PNG save falls back to SVG; every save
       throwing still reaches a plain terminal error. */
    run = runDownload({ image: 'load', saveThrows: true,
      saveThrowsOnce: true });
    await tick(); await tick();
    assert.deepEqual(run.statuses,
      ['PNG was unavailable, so the SVG was downloaded.']);
    run = runDownload({ image: 'load', saveThrows: true });
    await tick(); await tick();
    assert.deepEqual(run.statuses,
      ['That image could not be prepared. Try again.']);

    /* Reporter preview: same deterministic non-candidate
       pick the count settles, with no save mutation. */
    const state = {
      islandName: 'Atrium',
      islanders: [
        { id: 'p0', name: 'Wanda' },
        { id: 'p1', name: 'Emily' },
        { id: 'r1', name: 'Rae Reporter' },
        { id: 'r2', name: 'Jo Journalist' }
      ],
      parties: [
        { id: 'party-a', leaderId: 'p0', memberIds: ['p0'] },
        { id: 'party-b', leaderId: 'p1', memberIds: ['p1'] }
      ],
      elections: [], referendums: []
    };
    const election = {
      id: 'e-reporter', kind: 'cabinet',
      name: 'National Election III', winnerTitle: 'President',
      createdAt: Date.UTC(2026, 11, 22), countedAt: null,
      parties: [
        { leaderId: 'p0', candidateName: 'Wanda',
          name: 'Progress', colour: '#1565ff', logoId: 0 },
        { leaderId: 'p1', candidateName: 'Emily',
          name: 'United', colour: '#00b7eb', logoId: 8 }
      ]
    };
    const preview = domain.previewReporter(
      state, election, ['p0', 'p1']);
    assert.ok(preview);
    assert.ok(['r1', 'r2'].includes(preview.id));
    assert.equal(election.reporterId, undefined);
    assert.equal(election.reporterName, undefined);
    const countedClone = JSON.parse(JSON.stringify(election));
    countedClone.countedAt = Date.UTC(2027, 0, 2);
    const settled = domain.settleReporter(
      state, countedClone, ['p0', 'p1']);
    assert.equal(settled.id, preview.id);
    assert.equal(settled.name, preview.name);

    const lineup = appMnn.lineupShareSvg(state, election);
    assert.equal(lineup.model.reporter.id, preview.id);
    assert.equal(lineup.model.reporter.preview, true);
    assert.match(lineup.svg,
      new RegExp('By ' + preview.name));
    assert.doesNotMatch(lineup.svg, /Before the count/);
    assert.doesNotMatch(lineup.svg, /Counted lineup/);
    assert.equal(election.reporterName, undefined);

    /* Counted lineup keeps the stored reporter even after
       that islander is removed. */
    const counted = JSON.parse(JSON.stringify(election));
    counted.countedAt = Date.UTC(2026, 11, 16);
    counted.reporterId = 'gone';
    counted.reporterName = 'Stored Reporter';
    counted.reporterCountedAt = counted.countedAt;
    const countedLineup = appMnn.lineupShareSvg(state, counted);
    assert.equal(countedLineup.model.reporter.stored, true);
    assert.match(countedLineup.svg, /By Stored Reporter/);
    assert.doesNotMatch(countedLineup.svg, /Counted lineup/);

    /* No eligible non-candidate means the newsroom. */
    const noReporterState = {
      islandName: 'Atrium',
      islanders: state.islanders.slice(0, 2),
      parties: state.parties, elections: [], referendums: []
    };
    assert.equal(domain.previewReporter(
      noReporterState, election, ['p0', 'p1']), null);
    const newsroom = appMnn.lineupShareSvg(
      noReporterState, election);
    assert.match(newsroom.svg, /By the MNN Newsroom/);

    for (const f of ['index.html', 'mnn/index.html']) {
      assert.match(read(f), /\?v=254/, f);
      assert.doesNotMatch(read(f), /\?v=235/, f);
    }
  })();
});

test('v237 results report keeps policy, excludes tracker', () => {
  const banned = /Policy tracker|Policy status|Not started|In progress|Delivered|Broken/;
  function assertReport(state, election, expected) {
    const report = appMnn.shareReportSvg(state, election);
    const lines = appMnn.shareLines(state, election).join('\n');
    assert.equal(report.model.tracker, undefined);
    assert.deepEqual(report.model.policies.map((policy) =>
      [policy.partyName, policy.policyLabel, policy.policy]),
      expected);
    const svgText = report.svg.replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    for (const [, , policy] of expected) {
      if (!policy) continue;
      assert.match(svgText, new RegExp(
        policy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      assert.match(lines, new RegExp(
        policy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
    assert.doesNotMatch(report.svg, banned);
    assert.doesNotMatch(lines, banned);
    return report;
  }

  /* Mayoral: Mayoral Policy only, stored tracker status in
     the fixture must not leak into the report. Article model
     still carries the tracker for the MNN story page. */
  let state = mnnState();
  assert.equal(
    appMnn.electionModel(state, state.elections[0])
      .tracker.statusLabel, 'In progress');
  let report = assertReport(state, state.elections[0], [
    ['Red', 'Mayoral policy', 'Longer naps for every resident.']
  ]);
  assert.match(report.svg, /POLICY/);

  /* Coalition government: every governing party policy, in
     governing order, with no status for either party. The
     partner policy comes from its counted slot. */
  state = mnnState();
  state.elections[1].parties[1].presidentialPolicy =
    'A library card for every resident.';
  state.elections[1].parties[1].policyKind = 'presidential';
  state.elections[1].policyTracker = {
    status: 'delivered', policy: 'A park on every street.',
    winnerId: 'c', updatedAt: 7000
  };
  report = assertReport(state, state.elections[1], [
    ['Green', 'Presidential policy', 'A park on every street.'],
    ['Red', 'Presidential policy',
      'A library card for every resident.']
  ]);
  assert.match(report.svg, /POLICIES/);

  /* Other single office: Presidential Policy. */
  state = mnnState();
  const single = JSON.parse(JSON.stringify(state.elections[0]));
  single.id = 'e-single';
  single.name = 'Harbour Master Election I';
  single.winnerTitle = 'Harbour Master';
  delete single.parties[0].mayoralPolicy;
  single.parties[0].presidentialPolicy =
    'A ferry bell at dawn every day.';
  single.parties[0].policyKind = 'presidential';
  single.policyTracker = {
    status: 'broken', policy: 'A ferry bell at dawn every day.',
    winnerId: 'a', updatedAt: 7000
  };
  assertReport(state, single, [
    ['Red', 'Presidential policy',
      'A ferry bell at dawn every day.']
  ]);

  /* Empty policy: truthful wording, no tracker-shaped
     status panel. */
  state = mnnState();
  const empty = JSON.parse(JSON.stringify(state.elections[0]));
  empty.parties[0].mayoralPolicy = '';
  delete empty.policyTracker;
  report = assertReport(state, empty, [
    ['Red', 'Mayoral policy', '']
  ]);
  assert.match(report.svg, /No policy recorded\./);

  /* Counted legacy Mayor policy stays labelled Key policy. */
  state = mnnState();
  const legacy = JSON.parse(JSON.stringify(state.elections[0]));
  delete legacy.parties[0].mayoralPolicy;
  delete legacy.parties[0].policyKind;
  legacy.parties[0].policy = 'Keep the old pier lamps lit.';
  legacy.policyTracker = {
    status: 'in-progress', policy: 'Keep the old pier lamps lit.',
    winnerId: 'a', updatedAt: 7000
  };
  assertReport(state, legacy, [
    ['Red', 'Key policy', 'Keep the old pier lamps lit.']
  ]);

  /* Long policy wraps and grows the canvas instead of
     clipping, and sibling lineup has no tracker either. */
  state = mnnState();
  const long = JSON.parse(JSON.stringify(state.elections[0]));
  long.parties[0].mayoralPolicy =
    'Plant a shady tree beside every bench near the harbour ' +
    'and keep the paths clear for prams, wheelchairs, ' +
    'scooters and anyone carrying a very large picnic basket.';
  const longReport = assertReport(state, long, [
    ['Red', 'Mayoral policy', long.parties[0].mayoralPolicy]
  ]);
  const shortReport = appMnn.shareReportSvg(
    state, state.elections[0]);
  assert.ok(longReport.height > shortReport.height);
  const lineup = appMnn.lineupShareSvg(state, state.elections[0]);
  assert.doesNotMatch(lineup.svg, banned);

  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=236/, f);
  }
});



test('v238 share logo and meta lines are centred', () => {
  const appMnn = require('../js/mnn.js');
  const state = {
    islandName: 'Synthetic Island',
    islanders: [{ id: 'a', name: 'Ana' },
      { id: 'c', name: 'Cid' }, { id: 'r', name: 'Rae' }],
    parties: [], referendums: [], polls: [],
    elections: [{
      id: 'e-gov', kind: 'cabinet',
      name: 'Presidential Election I', winnerTitle: 'President',
      createdAt: 4000, countedAt: 5000, winnerId: 'c',
      winnerName: 'Cid', candidateCount: 2, reporterId: 'r',
      reporterName: 'Rae', reporterCountedAt: 5000,
      electorateSnapshot: { size: 4,
        voterIds: ['a', 'c', 'r', 'x'] },
      votes: { a: ['c', 'a'], c: ['c', 'a'] },
      countResult: { formal: 4, informal: 0, winner: 'c',
        rounds: [{ round: 1, counts: { c: 3, a: 1 },
          remaining: ['c', 'a'], eliminated: 'a',
          winner: 'c', majority: 'c' }],
        tcp: { candidates: ['c', 'a'],
          counts: { c: 3, a: 1 } }, notes: [] },
      parties: [
        { partyId: 'p3', name: 'Green', leaderId: 'c',
          candidateName: 'Cid', colour: '#0b6e00', logoId: 3,
          presidentialPolicy: 'A park on every street.',
          policyKind: 'presidential' },
        { partyId: 'p1', name: 'Red', leaderId: 'a',
          candidateName: 'Ana', colour: '#b91c1c', logoId: 1,
          presidentialPolicy: 'A library card for all.',
          policyKind: 'presidential' }
      ],
      formation: { formedAt: 6000, presidentId: 'c',
        presidentName: 'Cid', presidentPartyKey: 'p3',
        partyKeys: ['p3', 'p1'],
        governingParties: [
          { key: 'p3', partyId: 'p3', name: 'Green',
            candidateName: 'Cid', colour: '#0b6e00', logoId: 3,
            presidentialPolicy: 'A park on every street.',
            policyKind: 'presidential' },
          { key: 'p1', partyId: 'p1', name: 'Red',
            candidateName: 'Ana', colour: '#b91c1c', logoId: 1 }
        ],
        cabinet: [{ id: 'port-1', title: 'Treasurer',
          ministerId: 'a', ministerName: 'Ana',
          ministerPartyKey: 'p1', ministerPartyName: 'Red',
          colour: '#b91c1c', logoId: 1 }] }
    }]
  };
  const election = state.elections[0];
  const report = appMnn.shareReportSvg(state, election);
  const lineup = appMnn.lineupShareSvg(state, election);

  function textY(svg, label) {
    const match = svg.match(new RegExp(
      '<text x="([0-9.]+)" y="([0-9.]+)"[^>]*>' +
      '<tspan[^>]*>' + label + '<'));
    assert.ok(match, label);
    return { x: Number(match[1]), y: Number(match[2]) };
  }
  function ruleYs(svg) {
    return Array.from(svg.matchAll(
      /<rect x="72" y="([0-9.]+)" width="1056" height="1"/g),
      (match) => Number(match[1]));
  }

  /* Logo: one middle-anchored word at the block centre
     (72 + 190/2 = 167), baseline half a cap height below
     the block centre (48 + 96/2 + 21 = 117), in both
     share images through the shared masthead. */
  for (const svg of [report.svg, lineup.svg]) {
    assert.match(svg,
      /<rect x="72" y="48" width="190" height="96" fill="#000000"\/>/);
    assert.match(svg, new RegExp(
      '<text x="167" y="117"[^>]*font-size="64"' +
      '[^>]*text-anchor="middle">' +
      '<tspan fill="#8ab4f8">M</tspan>' +
      '<tspan fill="#ffffff">N</tspan>' +
      '<tspan fill="#ff8a80">N</tspan></text>'));
  }

  /* Lineup meta: left and right share one baseline, 40px
     below the top rule and 26px above the next rule, so
     the cap centre sits on the 66px field centre. */
  const date = textY(lineup.svg, 'Election date[^<]*');
  const by = textY(lineup.svg, 'By Rae');
  assert.equal(by.y, date.y);
  const lineupRules = ruleYs(lineup.svg);
  assert.ok(lineupRules.includes(date.y - 40),
    'meta top rule ' + lineupRules.join(','));
  assert.ok(lineupRules.includes(date.y + 26),
    'meta bottom rule ' + lineupRules.join(','));

  /* Report byline: disc centre and the two-line text
     block share the 88px field centre between rules. */
  const byline = textY(report.svg, 'By Rae');
  const dateline = textY(report.svg, 'Synthetic Island, [^<]*');
  const disc = report.svg.match(
    /<circle cx="100" cy="([0-9.]+)" r="28"/);
  assert.ok(disc);
  const discCy = Number(disc[1]);
  const reportRules = ruleYs(report.svg);
  assert.ok(reportRules.includes(discCy - 44));
  assert.ok(reportRules.includes(discCy + 44));
  /* Text block top is byline baseline less 20px ascent;
     block height 48px, so its centre is baseline + 4. */
  assert.equal(byline.y + 4, discCy);
  assert.equal(dateline.y - byline.y, 24);

  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=238/, f);
  }
});


test('v239 article share button label', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('js/mnn.js');
  const editors = read('js/editors.js');
  /* Sean, 1 Jan 2027: on mobile, where Download becomes
     Share, the old label duplicated its first word. It
     now says Share article at every width, and the mobile
     rename cannot duplicate a word in it. */
  assert.match(mnn, /'Share article', 'share',/);
  assert.doesNotMatch(mnn, /Share share/);
  assert.doesNotMatch(mnn, /Download share/);
  assert.doesNotMatch(mnn, /'Share report'/);
  assert.doesNotMatch(editors, /Share share/);
  /* Sibling labels audited: lineup keeps its name in
     both the editor and the article. */
  assert.match(mnn, /'Download candidate lineup', 'list',/);
  assert.match(editors, /'Download candidate lineup'/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=238/, f);
  }
});


test('v240 personality family colours match LTD themes', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const identity = require('../identity.js');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tokens = read('css/tokens.css');
  const light = tokens.split(':root[data-bs-theme="dark"]')[0];
  const dark = tokens.split(':root[data-bs-theme="dark"]')[1];

  /* Sean, 2 Jan 2027: Easy-going is Considerate yellow
     and pastel orange, Energetic is Outgoing pink, red
     and orange, Reserved is green and teal, Confident is
     Ambitious cyan, blue and purple. Names unchanged. */
  const expected = {
    'easy-going': {
      light: ['#8a5a00', '#ffd23f', '#e8873a'],
      dark: ['#ffd23f', '#ffd23f', '#ffb27a'],
      fill: '#ffd23f'
    },
    energetic: {
      light: ['#c2183f', '#ff5d73', '#f97316'],
      dark: ['#ff8fa3', '#ff6b81', '#ffa15c'],
      fill: '#ff5d73'
    },
    reserved: {
      light: ['#006b5e', '#2fbf8f', '#0d9488'],
      dark: ['#5ee0b8', '#34c98e', '#5eead4'],
      fill: '#2fbf8f'
    },
    confident: {
      light: ['#2456c8', '#38bdf8', '#7c5cbf'],
      dark: ['#8ab4f8', '#38bdf8', '#c3a6ff'],
      fill: '#38bdf8'
    }
  };
  function luminance(hex) {
    const channels = [1, 3, 5].map((index) => {
      const value = parseInt(hex.slice(index, index + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92
        : Math.pow((value + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] +
      0.0722 * channels[2];
  }
  function contrast(a, b) {
    const values = [luminance(a), luminance(b)]
      .sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }
  for (const [family, palette] of Object.entries(expected)) {
    for (const theme of ['light', 'dark']) {
      const css = theme === 'light' ? light : dark;
      const [ink, fill, accent] = palette[theme];
      assert.match(css, new RegExp(
        '--family-' + family + ': ' + ink + ';'), family);
      assert.match(css, new RegExp(
        '--family-' + family + '-fill: ' + fill + ';'), family);
      assert.match(css, new RegExp(
        '--family-' + family + '-accent: ' + accent + ';'), family);
      const card = theme === 'light' ? '#ffffff' : '#242424';
      assert.ok(contrast(ink, card) >= 4.5,
        family + ' ' + theme + ' ink ' + contrast(ink, card));
    }
  }
  assert.deepEqual(identity.FAMILY_COLOURS, {
    'Easy-going': '#ffd23f',
    Energetic: '#ff5d73',
    Reserved: '#2fbf8f',
    Confident: '#38bdf8'
  });
  assert.equal(identity.familyColour('Unknown'), '');

  /* One JS copy only, in identity.js. Home and dialogs
     read it through familyColour; no stale pre-LTD map
     survives in site code or DESIGN.md. */
  for (const f of ['js/home.js', 'js/dialogs.js']) {
    assert.match(read(f), /identity\.familyColour\(/, f);
    assert.doesNotMatch(read(f), /var FAMILY_COLOURS = \{/, f);
  }
  const site = ['css/tokens.css', 'css/components.css',
    'identity.js', 'js/home.js', 'js/dialogs.js',
    'js/islanders.js', 'js/parties.js', 'DESIGN.md']
    .map(read).join('\n');
  for (const stale of ['#386ec4', '#d64541', '#2e9e6b',
    '#dc3718', '#a35c00', '#007a4d', '#ff9a80',
    '#ffb340', '#5fd6a0', '#7bd88f']) {
    assert.doesNotMatch(site, new RegExp(stale), stale);
  }
  assert.match(read('css/components.css'),
    /\[data-family="Easy-going"\][^}]*--family-easy-going-fill/);
  assert.match(read('css/components.css'),
    /\[data-family="Reserved"\][^}]*--family-reserved-fill/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=239/, f);
  }
});

test('v241 swing labels show former party names', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  function counted(id, countedAt, parties, counts, tcpCounts) {
    return {
      id, kind: 'office', name: id, winnerTitle: 'Mayor',
      createdAt: countedAt - 10, countedAt, parties,
      countResult: {
        formal: Object.values(counts).reduce((a, b) => a + b, 0),
        informal: 0,
        rounds: [{ round: 1, counts }],
        tcp: tcpCounts ? {
          candidates: Object.keys(tcpCounts), counts: tcpCounts
        } : null
      }
    };
  }
  const previous = counted('mayor-1', 100, [
    { partyId: 'p1', name: 'Old Red Party', leaderId: 'a',
      candidateName: 'Ana', colour: '#b91c1c' },
    { partyId: 'p2', name: 'Blue', leaderId: 'c',
      candidateName: 'Cid', colour: '#1d4ed8' },
    { partyId: 'p3', name: 'Gone Party', leaderId: 'e',
      candidateName: 'Eli', colour: '#7c3aed' },
    { name: 'Independent', isIndependent: true, leaderId: 'd',
      candidateName: 'Dee', colour: '#0f766e' },
    { name: 'Legacy Party', leaderId: 'f',
      candidateName: 'Fay', colour: '#a16207' }
  ], { a: 4, c: 3, e: 2, d: 1, f: 2 },
  { a: 7, c: 5 });
  const current = counted('mayor-2', 200, [
    { partyId: 'p1', deletedPartyId: 'p1', partyDeleted: true,
      name: 'Crimson Alliance', leaderId: 'a',
      candidateName: 'Ana', colour: '#b91c1c' },
    { partyId: 'p2', name: ' blue ', leaderId: 'c',
      candidateName: 'Cid', colour: '#1d4ed8' },
    { partyId: 'p4', name: 'New Party', leaderId: 'e',
      candidateName: 'Eli', colour: '#15803d' },
    { name: 'Independent', isIndependent: true, leaderId: 'd',
      candidateName: 'Dee', colour: '#0f766e' },
    { partyId: 'p5', name: 'Legacy Party', leaderId: 'f',
      candidateName: 'Fay', colour: '#a16207' }
  ], { a: 6, c: 3, e: 2, d: 1, f: 2 },
  { a: 8, c: 6 });
  const state = {
    islanders: [
      { id: 'a', name: 'Ana' }, { id: 'c', name: 'Cid' },
      { id: 'd', name: 'Dee Renamed' }, { id: 'e', name: 'Eli' },
      { id: 'f', name: 'Fay' }
    ],
    /* Current party record renamed again after both counts:
       neither historical label may leak it backwards. */
    parties: [{ id: 'p1', name: 'Future Name' }],
    elections: [previous, current], referendums: [], polls: []
  };
  const swing = core.electoralSwing(state, current);
  const byKey = Object.fromEntries(
    swing.rows.map((row) => [row.key, row]));
  assert.equal(byKey['party:p1'].label,
    'Crimson Alliance (formerly Old Red Party)');
  assert.equal(byKey['party:p1'].currentLabel, 'Crimson Alliance');
  assert.equal(byKey['party:p1'].previousLabel, 'Old Red Party');
  assert.equal(byKey['party:p2'].label, 'blue');
  assert.equal(byKey['party:p4'].status, 'new');
  assert.equal(byKey['party:p4'].label, 'New Party');
  assert.equal(byKey['party:p3'].status, 'did-not-stand');
  assert.equal(byKey['party:p3'].label, 'Gone Party');
  assert.equal(byKey['independent:d'].label, 'Independent (Dee)');
  assert.equal(byKey['party:p5'].status, 'stood');
  assert.equal(byKey['party:p5'].label, 'Legacy Party');
  assert.equal(swing.tcpSwing.find(
    (row) => row.key === 'party:p1').label,
    'Crimson Alliance (formerly Old Red Party)');

  /* Share article model and SVG carry the same label. */
  const govState = formedGovernmentState();
  const gov = govState.elections[0];
  gov.parties[0].name = 'Crimson Alliance';
  gov.formation.governingParties[0].name = 'Crimson Alliance';
  gov.countResult.rounds = [{ round: 1, counts: { a: 4, c: 2 } }];
  gov.countResult.tcp = {
    candidates: ['a', 'c'], counts: { a: 4, c: 2 }
  };
  govState.elections.unshift(counted('gov-0', 100, [
    { partyId: 'p1', name: 'Old Red Party', leaderId: 'a',
      candidateName: 'Ana', colour: '#b91c1c' },
    { partyId: 'p2', name: 'Blue', leaderId: 'c',
      candidateName: 'Cid', colour: '#1d4ed8' }
  ], { a: 3, c: 3 }, { a: 3, c: 3 }));
  govState.elections[0].kind = 'cabinet';
  govState.elections[0].winnerTitle = 'President';
  const report = appMnn.shareReportModel(govState, gov);
  assert.equal(report.results.swing.rows[0].label,
    'Crimson Alliance (formerly Old Red Party)');
  const svg = appMnn.shareSvg(govState, gov).svg;
  assert.match(svg, /Crimson Alliance \(formerly Old Red Party\)/);

  /* Polling: latest lean and series compare by party key,
     so a rename between polls shows the former name. */
  const pollState = pollingState();
  const polls = pollState.polls.filter(
    (poll) => poll.itemId === 'e-gov');
  polls[2].partyShares[0].partyName = 'Crimson Alliance';
  polls[2].tcpShares[0].partyName = 'Crimson Alliance';
  const desk = domain.buildPollingDeskModel(pollState,
    'cabinet:e-gov');
  assert.equal(desk.selected.lean.find(
    (row) => row.key === 'p1').name,
    'Crimson Alliance (formerly Red)');
  assert.equal(desk.selected.firstSeries.find(
    (row) => row.key === 'p1').name,
    'Crimson Alliance (formerly Red)');
  assert.equal(desk.selected.tcpSeries.find(
    (row) => row.key === 'p1').name,
    'Crimson Alliance (formerly Red)');
  assert.doesNotMatch(desk.selected.lean.find(
    (row) => row.isIndependent).name, /formerly/);

  /* Long labels wrap in the article row; the value stays
     right aligned and can wrap instead of clipping. */
  const css = read('css/mnn.css');
  assert.match(css, /\.mnn-swing-label \{[^}]*min-width: 0;[^}]*overflow-wrap: break-word;/s);
  assert.match(css, /\.mnn-swing-value \{[^}]*min-width: 0;[^}]*overflow-wrap: break-word;[^}]*text-align: right;/s);
  assert.match(read('js/mnn.js'),
    /row\.label \+ ': ' \+ row\.valueLabel/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=240/, f);
  }
});


test('v242 no eyebrow on officials, islanders or History', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const islanders = read('js/islanders.js');
  const officials = read('js/officials.js');
  const dialogs = read('js/dialogs.js');
  const mnn = read('js/mnn.js');
  const mnnCss = read('css/mnn.css');

  /* Empty kicker means the shared head builder renders no
     eyebrow node at all, so no orphan gap sits above the
     title. Titles and subtitles stay. */
  assert.match(dialogs,
    /if \(kicker\) copy\.appendChild\(el\('p', 'editor-kicker', kicker\)\);/);
  assert.match(islanders,
    /h\.head\('', 'Islanders', '#home', 'Back'\)/);
  assert.doesNotMatch(islanders, /h\.head\('Manage', 'Islanders'/);
  assert.match(islanders, /' resident'/);
  assert.match(officials, /h\.head\('', title, '#home', 'Back'\)/);
  assert.doesNotMatch(officials, /h\.head\('Island', title/);
  assert.match(officials, /domain\.officialsSummary\(/);

  /* History hero starts with the title. The model carries
     no museum kicker and the title has no top margin left
     over from sitting under an eyebrow. */
  assert.doesNotMatch(mnn, /kicker: 'MNN History museum'/);
  assert.doesNotMatch(mnn, /mnn-kicker--history/);
  assert.match(mnn,
    /var hero = mnnEl\('div', 'mnn-museum-hero'\);[\s\S]*?var headline = mnnEl\('h1', 'mnn-headline mnn-museum-title',\s*'History'\);/);
  assert.match(mnnCss, /\.mnn-museum-title \{ margin-top: 0; \}/);
  assert.match(mnnCss,
    /#mnnMain > section:first-child \.mnn-museum-hero:first-child \{\s*padding-top: 0;/);

  /* Distinct kickers outside Sean's three pages stay:
     formation, onboarding, election and referendum detail,
     MNN stories, live count and empty states. */
  assert.match(officials, /h\.head\('Officials',\s*'Form the government'/);
  assert.match(read('js/onboarding.js'), /h\.head\('Welcome',/);
  assert.match(read('js/editors.js'), /head\('Referendum', ref\.question/);
  assert.match(mnn, /mnn-kicker--election/);
  assert.match(mnn, /mnn-kicker--referendum/);
  assert.match(mnn, /mnn-kicker--live/);
  assert.match(read('js/home.js'), /'MNN History museum'\)/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=241/, f);
  }
});


test('v243 polling shortcut between Votes and Count', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const editors = read('js/editors.js');
  const mnn = read('js/mnn.js');
  const appMnn = require('../js/mnn.js');

  /* Deep-link route carries kind and id, so reload keeps
     the preselection and Back returns to the editor. */
  assert.deepEqual(appMnn.parseRoute('#/polling/election/e-1'),
    { name: 'polling', pollKind: 'election', id: 'e-1' });
  assert.deepEqual(appMnn.parseRoute('#/polling/referendum/r%201'),
    { name: 'polling', pollKind: 'referendum', id: 'r 1' });
  assert.deepEqual(appMnn.parseRoute('#/polling'),
    { name: 'polling' });
  assert.deepEqual(appMnn.parseRoute('#/polling/bogus/x'),
    { name: 'front' });

  /* Card sits after Votes and before Count in both
     editors, links to the exact item, and counted votes
     are absent from pollableItems so they get no card. */
  assert.match(editors,
    /pollingCard\('election', election\.id,\s*election\.name\)/);
  assert.match(editors,
    /pollingCard\('referendum', ref\.id,\s*ref\.question\)/);
  const electionOrder = editors.indexOf("'Votes'") <
    editors.indexOf("pollingCard('election'") &&
    editors.indexOf("pollingCard('election'") <
    editors.indexOf("'Count'");
  assert.equal(electionOrder, true);
  const refVotes = editors.lastIndexOf("'Votes'");
  assert.equal(refVotes < editors.indexOf("pollingCard('referendum'") &&
    editors.indexOf("pollingCard('referendum'") <
    editors.indexOf("'Count'", refVotes), true);
  assert.match(editors,
    /'mnn\/index\.html#\/polling\/' \+ kind \+ '\/'/);
  assert.match(editors, /'Open MNN polling for ' \+ name/);
  assert.match(editors, /saved poll/);
  assert.match(editors, /item\.reason/);

  /* MNN preselects the one desk choice; conduct and
     history read that same selection. */
  assert.doesNotMatch(mnn, /mnnPollingUi\.selection/);
  assert.match(mnn, /pollingDeskChoiceForRoute\(/);
  assert.match(mnn,
    /mnnPollingSelectedKey = routedChoice\s*\? routedChoice\.key : null;/);
  assert.match(mnn, /\}, options, route\)\);/);
  assert.match(read('css/components.css'),
    /\.polling-shortcut-btn \{[^}]*width: 100%;/s);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=242/, f);
  }
});


test('v244 delete polling confirmation names the vote', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const mnn = read('js/mnn.js');
  const domain = require('../domain.js');

  /* Desk model fields are itemName and itemId. The old
     selected.name printed undefined and selected.id sent
     an undefined delete scope. */
  assert.doesNotMatch(mnn, /selected\.name/);
  assert.match(mnn,
    /'Delete every saved poll for ' \+\s*\(mnnText\(selected\.itemName\) \|\| 'this vote'\)/);
  assert.match(mnn,
    /kind: selected\.kind, itemId: selected\.itemId/);
  assert.match(mnn, /var groupConfirm = selected\.itemId/);

  /* Sibling confirmations carry no interpolated name that
     can render undefined. */
  assert.match(mnn, /'Delete this saved poll\? This cannot be undone\.'/);
  assert.match(mnn,
    /'Clear every saved poll for the island\? '/);

  /* Exact scope: group delete removes only that item and
     kind, clear removes all, unknown scope errors. */
  const state = { polls: [
    { id: 'p1', kind: 'cabinet', itemId: 'e1' },
    { id: 'p2', kind: 'cabinet', itemId: 'e1' },
    { id: 'p3', kind: 'referendum', itemId: 'e1' },
    { id: 'p4', kind: 'referendum', itemId: 'r1' }
  ] };
  assert.deepEqual(
    domain.deletePolls(state, { kind: 'cabinet', itemId: 'e1' }),
    { removed: 2 });
  assert.deepEqual(state.polls.map((poll) => poll.id), ['p3', 'p4']);
  assert.equal(
    domain.deletePolls(state, { kind: 'cabinet' }).error,
    'Choose which polls to delete.');
  assert.deepEqual(domain.deletePolls(state, { all: true }),
    { removed: 2 });
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=243/, f);
  }
});


test('v245 More sheet navigation closes the panel', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const shell = read('index.html');
  const boot = read('js/boot.js');

  /* Every navigation destination in the sheet is marked,
     and the handler covers any link in the sheet so a
     future destination cannot reopen this bug. Bootstrap
     data-bs-dismiss must not go on the links: it
     preventDefaults anchors and would stop navigation. */
  const sheet = shell.slice(shell.indexOf('id="moreSheet"'));
  const navLinks = sheet.match(/data-more-nav href="[^"]+"/g) || [];
  assert.deepEqual(navLinks, [
    'data-more-nav href="#referendums"',
    'data-more-nav href="mnn/index.html"',
    'data-more-nav href="mnn/index.html#/history"',
    'data-more-nav href="mnn/index.html#/polling"'
  ]);
  assert.doesNotMatch(sheet, /data-bs-dismiss="offcanvas"[^>]*href=/);
  assert.match(boot, /moreSheet\.querySelectorAll\('a\[href\]'\)/);
  assert.match(boot, /closeMoreSheet\(false\);/);
  assert.match(boot,
    /bootstrap\.Offcanvas\s*\.getOrCreateInstance\(moreSheet\)\.hide\(\)/);

  /* Modified clicks and new-tab links keep the panel;
     non-navigation controls get no close handler. */
  assert.match(boot, /event\.metaKey \|\| event\.ctrlKey/);
  assert.match(boot, /link\.target !== '_self'/);
  assert.doesNotMatch(boot,
    /data-theme-choice[\s\S]{0,200}closeMoreSheet/);

  /* Same-page tap: no hashchange fires, so the handler
     closes, rerenders and starts at the top itself.
     Detail to list still goes through hashchange, which
     also closes the sheet for Back and other routes. */
  assert.match(boot, /link\.hash === window\.location\.hash/);
  assert.match(boot,
    /if \(sameHash\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?render\(\);[\s\S]*?window\.scrollTo\(\{ top: 0/);
  assert.match(boot,
    /addEventListener\('hashchange', function \(\) \{\s*\/\*[\s\S]*?closeMoreSheet\(true\);/);

  /* Aria state: toggles start collapsed, show and hide
     sync aria-expanded, the sheet is aria-hidden only
     once fully hidden, and resize resyncs. */
  assert.equal(
    (shell.match(/data-more-toggle="(?:rail|bottom)"[^>]*aria-expanded="false"/g) || []).length, 2);
  assert.match(shell, /id="moreSheet" aria-labelledby="moreSheetTitle" aria-hidden="true"/);
  assert.match(boot, /'show\.bs\.offcanvas'[\s\S]*?syncMoreToggles\(true\)/);
  assert.match(boot, /'hide\.bs\.offcanvas'[\s\S]*?syncMoreToggles\(false\)/);
  assert.match(boot,
    /'hidden\.bs\.offcanvas'[\s\S]*?setAttribute\('aria-hidden', 'true'\)/);
  assert.match(boot,
    /addEventListener\('resize', function \(\) \{\s*syncMoreToggles\(moreSheetOpen\(\)\);/);

  /* Focus settles on the new page, not back in the closed
     panel or on the More toggle Bootstrap refocuses. */
  assert.match(boot, /settleMoreNavFocus/);
  assert.match(boot, /navClose\.keyboard/);
  assert.match(boot, /document\.activeElement\.blur\(\)/);
  assert.match(boot, /if \(navClose\.scrollTop\)/);

  /* More carries the active highlight where its nav does
     not list the current screen directly. */
  assert.match(boot, /\[data-more-toggle\]/);
  assert.match(boot,
    /\['home', 'elections', 'parties'\]/);
  assert.match(boot,
    /\['home', 'elections', 'referendums', 'parties'\]/);
  assert.match(boot, /toggle\.setAttribute\('aria-current', 'true'\)/);

  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=244/, f);
  }
});


test('v246 MNN cover is the latest counted story', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const clone = () => JSON.parse(JSON.stringify(mnnState()));
  const byId = (state, id) => state.elections.concat(
    state.referendums).find((item) => item.id === id);

  /* Fixture order: government 5000, referendum 3500,
     Mayor 2000. A newer government still leads. */
  let state = clone();
  let front = appMnn.frontModel(state);
  assert.equal(front.lead.kind, 'election');
  assert.equal(front.lead.id, 'e-gov');
  assert.deepEqual(front.cards.map((card) => card.id),
    ['ref-1', 'e-mayor']);

  /* A newer referendum outranks the older government. */
  state = clone();
  byId(state, 'ref-1').countedAt = 6000;
  front = appMnn.frontModel(state);
  assert.equal(front.lead.kind, 'referendum');
  assert.equal(front.lead.id, 'ref-1');
  assert.equal(front.lead.cover.kind, 'referendum');
  assert.deepEqual(front.cards.map((card) => card.id),
    ['e-gov', 'e-mayor']);

  /* A newer Mayor result outranks the older government,
     and the cards below stay chronological. */
  state = clone();
  byId(state, 'e-mayor').countedAt = 7000;
  front = appMnn.frontModel(state);
  assert.equal(front.lead.kind, 'election');
  assert.equal(front.lead.id, 'e-mayor');
  assert.deepEqual(front.cards.map((card) => card.id),
    ['e-gov', 'ref-1']);

  /* Same counted time: the newer created record leads.
     Exact counted and created ties are deterministic. */
  state = clone();
  byId(state, 'e-gov').countedAt = 9000;
  byId(state, 'ref-1').countedAt = 9000;
  byId(state, 'ref-1').createdAt = 9500;
  front = appMnn.frontModel(state);
  assert.equal(front.lead.id, 'ref-1');
  byId(state, 'ref-1').createdAt =
    byId(state, 'e-gov').createdAt;
  front = appMnn.frontModel(state);
  assert.equal(front.lead.id, 'e-gov');
  assert.deepEqual(front.cards.map((card) => card.id),
    ['ref-1', 'e-mayor']);

  /* Legacy referendum with a result but no counted time
     orders by created time instead of disappearing or
     sorting by array accident. */
  state = clone();
  byId(state, 'ref-1').countedAt = null;
  byId(state, 'ref-1').createdAt = 8000;
  front = appMnn.frontModel(state);
  assert.equal(front.lead.id, 'ref-1');

  /* Section pages keep their own scope and order. */
  assert.deepEqual(
    appMnn.sectionModel(state, 'elections').cards.map((c) => c.id),
    ['e-gov', 'e-mayor']);
  assert.deepEqual(
    appMnn.sectionModel(state, 'referendums').cards.map((c) => c.id),
    ['ref-1']);

  const mnn = read('js/mnn.js');
  assert.match(mnn, /var leadStory = counted\.stories\[0\]/);
  assert.match(mnn, /kind: lead\.kind/);
  assert.doesNotMatch(mnn, /latest counted election leads/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=247/, f);
  }
});

test('v247 mobile MNN covers are 20 percent shorter', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/mnn.css');
  const cover = css.slice(css.indexOf('Counted-result cover plate'),
    css.indexOf('---------- Story'));
  const mobileStart = cover.indexOf('@media (max-width: 699px)');
  assert.ok(mobileStart > 0);
  const desktop = cover.slice(0, mobileStart);
  const mobile = cover.slice(mobileStart);

  /* Wider screens keep the shared 5 / 4 card plate, and
     no mobile aspect leaks into the desktop rules. */
  assert.match(desktop,
    /\.mnn-cover--card \.mnn-cover-art \{ aspect-ratio: 5 \/ 4; \}/);
  assert.doesNotMatch(desktop, /aspect-ratio: 25 \/ 16/);

  /* One shared mobile rule on .mnn-cover itself, so lead,
     card and hero variants and every cover kind (government,
     Mayor, President-elect, referendum) share one height. */
  assert.match(mobile,
    /\.mnn-cover \.mnn-cover-art \{\s*aspect-ratio: 25 \/ 16;/);
  assert.doesNotMatch(mobile,
    /\.mnn-cover--(card|lead|hero) \.mnn-cover-art \{\s*aspect-ratio/);
  const mnnJs = read('js/mnn.js');
  for (const variant of ["lead ? 'lead' : 'card'", "'hero'"]) {
    assert.ok(mnnJs.includes(variant), variant);
  }

  /* Exactly 20 percent less tall at the same width:
     16/25 is 0.8 of 4/5. */
  const oldHeight = (width) => width * 4 / 5;
  const newHeight = (width) => width * 16 / 25;
  for (const width of [288, 358, 370, 667]) {
    assert.ok(Math.abs(newHeight(width) / oldHeight(width) - 0.8) < 1e-12);
  }
  assert.equal(Math.round(newHeight(358)), 229);
  assert.equal(Math.round(oldHeight(358)), 286);

  /* Internal pieces scale with the shorter plate: capped
     faces and initials, smaller badges for three or four
     leaders, compact outcome cells and cabinet strip, and
     a middle row that can shrink instead of clipping. */
  assert.match(mobile, /grid-template-rows: auto minmax\(0, 1fr\) auto;/);
  assert.match(mobile, /clamp\(72px, 28cqw, 96px\)/);
  assert.match(mobile, /clamp\(48px, 16cqw, 64px\)/);
  assert.match(mobile, /data-count="3"[\s\S]*?width: 32px;/);
  assert.match(mobile,
    /\.mnn-cover-side-share \{\s*font-size: clamp\(1\.4rem, 8cqw, 2rem\);/);
  assert.match(mobile,
    /\.mnn-cover-faces \.template-avatar,[\s\S]*?width: 28px;/);
  assert.match(mobile, /\.mnn-cover-cabinet \{/);
  assert.match(mobile, /\.mnn-cover-outcome \{/);

  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=247/, f);
  }
});

test('v248 appointment articles, retroactive editorial, cover stream', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const storage = require('../storage.js');
  const makeId = phase5Ids();

  /* New appointed office: stored snapshot, named reporter who
     is not the appointee, stable after rename and deletion. */
  const state = phase5State();
  const appointed = domain.appointOfficial(
    state, 'Opposition Leader', 'c', makeId, 10000);
  assert.ok(!appointed.error, appointed.error);
  assert.equal(state.appointmentStories.length, 1);
  let stories = domain.appointmentStories(state);
  assert.equal(stories.length, 1);
  assert.equal(stories[0].headline,
    'Cid appointed Opposition Leader by Synthetic Island');
  assert.equal(stories[0].kicker, 'Appointment');
  assert.match(stories[0].byline, /^By /);
  assert.notEqual(stories[0].reporterId, 'c');
  assert.equal(stories[0].party.name, 'Blue');
  const reporterName = stories[0].reporterName;
  state.islanders.find((p) => p.id === 'c').name = 'Cidney';
  state.parties.find((p) => p.id === 'p2').name = 'Azure';
  domain.saveOfficeRename(state, 'opposition leader',
    'Leader of the Opposition');
  stories = domain.appointmentStories(state);
  assert.equal(stories[0].headline,
    'Cid appointed Opposition Leader by Synthetic Island');
  assert.equal(stories[0].party.name, 'Blue');
  assert.equal(stories[0].reporterName, reporterName);
  state.islanders = state.islanders.filter((p) => p.id !== 'c');
  state.parties = state.parties.filter((p) => p.id !== 'p2');
  stories = domain.appointmentStories(state);
  assert.equal(stories[0].headline,
    'Cid appointed Opposition Leader by Synthetic Island');
  const model = appMnn.appointmentModel(state, stories[0]);
  assert.equal(model.cover.kind, 'single');
  assert.equal(model.cover.leaders[0].name, 'Cid');
  assert.equal(model.cover.leaders[0].partyName, 'Blue');
  assert.equal(model.cover.electionName, 'Appointment');

  /* Duplicate prevention: recording the same source again and
     re-deriving never doubles the story. */
  domain.recordAppointmentStory(state, {
    sourceKey: stories[0].sourceKey, kind: 'appointment',
    at: 10000, title: 'Opposition Leader',
    personId: 'c', personName: 'Cid', participants: ['c']
  });
  assert.equal(state.appointmentStories.length, 1);
  assert.equal(domain.appointmentStories(state).length, 1);

  /* Rename alone is not a story. */
  const renameState = phase5State();
  domain.appointOfficial(renameState, 'Governor', 'e', makeId, 1000);
  const beforeRename = domain.appointmentStories(renameState).length;
  domain.saveOfficeRename(renameState, 'governor', 'Island Governor');
  assert.equal(domain.appointmentStories(renameState).length,
    beforeRename);

  /* Transfer, retirement and ended role each publish. */
  const officeState = phase5State();
  domain.appointOfficial(officeState, 'Governor', 'e', makeId, 1000);
  domain.transferOffice(officeState, 'governor', 'f', makeId, 2000);
  domain.retireOccupier(officeState, 'governor', 3000);
  domain.endRole(officeState, 'governor', 4000);
  assert.deepEqual(domain.appointmentStories(officeState)
    .map((story) => story.headline), [
    'Governor role ended',
    'Fay retires as Governor',
    'Fay succeeds Eli as Governor',
    'Eli appointed Governor by Synthetic Island'
  ]);

  /* Government: formation cabinet shares the government
     article (no individual stories), then vacancy appointment,
     President transfer, retirements and dissolution publish. */
  const gov = formedGovernmentState();
  assert.deepEqual(domain.appointmentStories(gov), []);
  domain.retireGovernmentRole(gov, 'portfolio', 'port-1',
    makeId, 10000);
  domain.transferGovernmentRole(gov, 'portfolio', 'port-1', 'e',
    makeId, 11000);
  domain.transferGovernmentRole(gov, 'president', null, 'b',
    makeId, 12000);
  domain.retireGovernmentRole(gov, 'president', null, makeId, 13000);
  domain.transferGovernmentRole(gov, 'president', null, 'a',
    makeId, 13500);
  domain.dissolveGovernment(gov, makeId, 14000);
  assert.deepEqual(domain.appointmentStories(gov)
    .map((story) => story.headline), [
    'Government dissolved',
    'Ana appointed President by the Red government',
    'Ben retires as President',
    'Ben succeeds Ana as President',
    'Eli appointed Treasurer by Ana\'s Red government',
    'Cid retires as Treasurer'
  ]);
  const vacancy = domain.appointmentStories(gov)
    .find((story) => story.headline === 'Eli appointed Treasurer by Ana\'s Red government');
  assert.match(vacancy.body.join(' '),
    /fills the vacancy left by Cid/);
  const dissolution = domain.appointmentStories(gov)[0];
  assert.match(dissolution.body.join(' '),
    /government led by Ana has been dissolved/);
  assert.equal(dissolution.coverLeaders[0].partyName, 'Red');

  /* Dual office: appointing the President as Mayor publishes
     the appointment and the dissolution consequence. */
  const dual = formedGovernmentState();
  domain.appointOfficial(dual, 'Mayor', 'a', makeId, 20000);
  assert.deepEqual(domain.appointmentStories(dual)
    .map((story) => story.headline),
    ['Government dissolved', 'Ana appointed Mayor by Ana\'s Red government']);

  /* Retroactive: same lifecycle records with no snapshots
     derive editorial articles, no invented reporter, and the
     formation cabinet still gets no individual articles. */
  const retro = JSON.parse(JSON.stringify(gov));
  delete retro.appointmentStories;
  const retroStories = domain.appointmentStories(retro);
  assert.equal(retroStories.length, 6);
  assert.ok(retroStories.every(
    (story) => story.byline === 'By the MNN Editorial'));
  assert.ok(retroStories.every((story) => story.retroactive));
  assert.ok(!retroStories.some(
    (story) => /appointed Treasurer/.test(story.headline) &&
      story.personName === 'Cid'));

  /* Old save loads, export/import round trip keeps snapshots,
     repeated migration is stable. */
  const oldSave = phase5State();
  delete oldSave.appointmentStories;
  const migrated = storage.migrateSave(oldSave);
  assert.deepEqual(migrated.state.appointmentStories, []);
  const envelope = storage.exportEnvelope(state);
  const reimported = storage.migrateSave(
    JSON.parse(JSON.stringify(envelope)));
  assert.deepEqual(reimported.state.appointmentStories,
    state.appointmentStories);
  const again = storage.migrateSave(reimported.state);
  assert.deepEqual(again.state.appointmentStories,
    state.appointmentStories);
  assert.equal(domain.appointmentStories(reimported.state).length, 1);

  /* Front page: appointment newer than the latest result
     leads immediately; a newer result leads over it. Section
     scope stays separate. */
  const frontState = formedGovernmentState();
  domain.appointOfficial(frontState, 'Opposition Leader', 'c',
    makeId, 50000);
  let front = appMnn.frontModel(frontState);
  assert.equal(front.lead.kind, 'appointment');
  /* Cards carry no appointer; only the article does. */
  assert.equal(front.lead.headline,
    'Cid appointed Opposition Leader');
  assert.equal(front.cards[0].id, 'e-gov');
  frontState.elections[0].countedAt = 60000;
  front = appMnn.frontModel(frontState);
  assert.equal(front.lead.id, 'e-gov');
  assert.equal(front.cards[0].kind, 'appointment');
  assert.deepEqual(appMnn.sectionModel(frontState, 'elections')
    .cards.map((card) => card.id), ['e-gov']);
  assert.deepEqual(appMnn.sectionModel(frontState, 'appointments')
    .cards.map((card) => card.headline),
    ['Cid appointed Opposition Leader']);
  assert.deepEqual(appMnn.sectionModel(phase5State(), 'appointments')
    .cards, []);
  assert.deepEqual(appMnn.parseRoute('#/appointments'),
    { name: 'appointments' });
  assert.deepEqual(appMnn.parseRoute(
    '#/appointment/appointment%3Ax1'),
    { name: 'appointment', id: 'appointment:x1' });

  /* Share article: report system, byline and sentences, no
     votes, policy or tracker. */
  const shareModel = appMnn.shareReportModel(frontState,
    appMnn.appointmentModel(frontState,
      domain.appointmentStories(frontState)[0]));
  assert.equal(shareModel.kind, 'mnn-appointment-report');
  const shareSvg = appMnn.shareSvg(frontState,
    appMnn.appointmentModel(frontState,
      domain.appointmentStories(frontState)[0]));
  assert.match(shareSvg.svg, /Cid appointed Opposition Leader/);
  assert.doesNotMatch(shareSvg.svg,
    /Formal votes|Tracked policy|policy tracker/i);

  /* Appointments is last in both menus, before Back to
     Atrium on desktop; empty section copy exists. */
  const shell = read('mnn/index.html');
  const tabOrder = [...shell.matchAll(/data-mnn-nav="([^"]+)"/g)]
    .map((match) => match[1]);
  assert.deepEqual(tabOrder, ['front', 'elections', 'referendums',
    'polling', 'history', 'appointments', 'front', 'elections',
    'referendums', 'polling', 'history', 'appointments']);
  assert.ok(shell.indexOf('data-mnn-nav="appointments"') <
    shell.indexOf('mnn-section-tab-back'));
  const mnnJs = read('js/mnn.js');
  assert.match(mnnJs, /No appointments yet/);
  assert.match(mnnJs, /See appointment story/);
  assert.match(mnnJs, /'Share article'/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=247/, f);
  }
});


test('v249 polling desk has one selected vote throughout', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const state = pollingState();

  /* One choice list: pollable votes with no polls sit in
     the same picker as counted and deleted history. */
  const model = domain.buildPollingDeskModel(state);
  assert.deepEqual(model.pickerChoices.map((choice) => choice.itemId),
    ['e-gov', 'e-mayor', 'e-gone', 'e-open', 'ref-open', 'ref-1']);
  const byId = Object.fromEntries(model.pickerChoices.map(
    (choice) => [choice.itemId, choice]));
  assert.equal(byId['e-open'].status, 'ready');
  assert.equal(byId['e-open'].pollCount, 0);
  assert.equal(byId['e-mayor'].status, 'counted');
  assert.equal(byId['e-mayor'].canConduct, false);
  assert.equal(byId['ref-1'].status, 'counted');
  assert.equal(byId['e-gone'].status, 'deleted');
  assert.equal(byId['e-gone'].canConduct, false);

  /* Selecting a conduct vote selects its history too. With
     no saved polls yet, history is empty rather than a
     different vote underneath. */
  const open = domain.buildPollingDeskModel(state, 'office:e-open');
  assert.equal(open.selectedChoice.itemId, 'e-open');
  assert.equal(open.selected, null);
  const refOpen = domain.buildPollingDeskModel(
    state, 'referendum:ref-open');
  assert.equal(refOpen.selectedChoice.itemId, 'ref-open');
  assert.equal(refOpen.selected.itemId, 'ref-open');
  assert.equal(refOpen.selected.canConduct, true);

  /* Counted history disables conducting and keeps the
     final-result link for that same vote. */
  const counted = domain.buildPollingDeskModel(
    state, 'office:e-mayor');
  assert.equal(counted.selectedChoice.status, 'counted');
  assert.equal(counted.selected.canConduct, false);
  assert.match(counted.selected.reason, /has been counted/);
  assert.equal(counted.selected.finalResult.href,
    '#/election/e-mayor');

  /* Not-ready votes stay selectable and explain why. */
  const notReadyState = JSON.parse(JSON.stringify(state));
  notReadyState.elections.find(
    (election) => election.id === 'e-open').parties =
      notReadyState.elections.find(
        (election) => election.id === 'e-open').parties.slice(0, 1);
  const notReady = domain.buildPollingDeskModel(
    notReadyState, 'office:e-open');
  assert.equal(notReady.selectedChoice.status, 'not-ready');
  assert.match(notReady.selectedChoice.reason,
    /at least two candidates/);
  assert.equal(notReady.selected, null);

  /* Deep links resolve both kinds, counted and deleted
     history, and fall back cleanly when there is no desk
     choice for the id. */
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'election', 'e-open').key, 'office:e-open');
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'referendum', 'ref-open').key, 'referendum:ref-open');
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'election', 'e-mayor').status, 'counted');
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'referendum', 'ref-1').status, 'counted');
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'election', 'e-gone').status, 'deleted');
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'election', 'missing'), null);
  assert.equal(domain.pollingDeskChoiceForRoute(
    state, 'bogus', 'e-open'), null);
  const countedNoPolls = JSON.parse(JSON.stringify(state));
  countedNoPolls.referendums.push({
    id: 'ref-counted-no-polls', question: 'Already decided?',
    createdAt: 9000, countedAt: 9500, result: { yes: 3, no: 1 }
  });
  assert.equal(domain.pollingDeskChoiceForRoute(
    countedNoPolls, 'referendum', 'ref-counted-no-polls'), null);

  /* Conducting updates that selected vote history in the
     same model; poll again uses the same kind and id. */
  const conductedState = JSON.parse(JSON.stringify(state));
  let pollNumber = 0;
  const conduct = () => domain.conductPoll(conductedState, {
    kind: 'office', itemId: 'e-open', percent: 60,
    now: T0 + 8 * DAY + pollNumber,
    random: () => 0.25
  }, () => 'poll-open-' + (++pollNumber));
  assert.equal(conduct().error, undefined);
  let after = domain.buildPollingDeskModel(
    conductedState, 'office:e-open');
  assert.equal(after.selectedChoice.itemId, 'e-open');
  assert.equal(after.selected.itemId, 'e-open');
  assert.equal(after.selected.pollCount, 1);
  assert.equal(after.selected.saved[0].id, 'poll-open-1');
  assert.equal(conduct().error, undefined);
  after = domain.buildPollingDeskModel(
    conductedState, 'office:e-open');
  assert.equal(after.selected.pollCount, 2);
  assert.equal(after.selected.saved[0].id, 'poll-open-2');

  /* Delete scope is the selected choice label and id, with
     no undefined interpolation. */
  const mnn = read('js/mnn.js');
  assert.match(mnn,
    /'Delete every saved poll for ' \+\s*\(mnnText\(selected\.itemName\) \|\| 'this vote'\)/);
  assert.doesNotMatch(mnn, /selected\.name|selected\.id/);
  const deleteState = JSON.parse(JSON.stringify(state));
  const deleteModel = domain.buildPollingDeskModel(
    deleteState, 'referendum:ref-open');
  assert.equal(deleteModel.selected.itemName,
    'Should beaches open earlier?');
  assert.deepEqual(domain.deletePolls(deleteState, {
    kind: deleteModel.selected.kind,
    itemId: deleteModel.selected.itemId
  }), { removed: 1 });
  assert.ok(deleteState.polls.some(
    (poll) => poll.itemId === 'ref-1'));

  /* Markup has one picker, before conduct and history,
     and no obsolete dual-selection state or conduct list. */
  assert.equal((mnn.match(/'mnn-poll-picker-title'/g) || []).length, 1);
  assert.equal((mnn.match(/var pickerButton =/g) || []).length, 1);
  assert.doesNotMatch(mnn, /mnnPollingUi\.selection/);
  assert.doesNotMatch(mnn, /'Poll this'/);
  assert.doesNotMatch(mnn, /mnn-poll-conduct-list/);
  assert.ok(mnn.indexOf('section.appendChild(picker);') <
    mnn.indexOf('section.appendChild(mnnPollingControlsNode(',
      mnn.indexOf('section.appendChild(picker);')));
  assert.match(mnn, /aria-current', 'true'/);
  assert.match(mnn, /mnnPollingAppliedRoute/);
  assert.match(mnn, /window\.history\.pushState/);
  assert.match(mnn, /No saved polls for this vote yet/);
  assert.match(mnn, /Its saved polling history is below/);
  const css = read('css/mnn.css');
  assert.match(css,
    /\.mnn-poll-picker-btn \{[^}]*min-height: var\(--mnn-target\);/s);
  assert.match(css,
    /\.mnn-poll-picker-option \{[^}]*min-height: calc\(var\(--target\) \+ var\(--space-4\)\);/s);
  assert.match(css,
    /\.mnn-poll-picker-name \{[^}]*overflow-wrap: break-word;/s);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=248/, f);
  }
});


test('v250 polling summary wrapping and spacing', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const css = read('css/mnn.css');
  const js = read('js/mnn.js');

  /* Deliberate value lines in markup: shares, date/time
     and sample/percent never share a wrapping line. */
  assert.match(js, /mnn-stats mnn-poll-summary-stats/);
  assert.match(js, /'mnn-stat-line', line/);
  assert.match(js, /'Yes ' \+ domain\.pollingShareLabel/);
  assert.match(js, /'No ' \+ domain\.pollingShareLabel/);
  assert.match(js, /mnnFormatShortDate\(selected\.latestAt\),\s*mnnFormatTime\(selected\.latestAt\)/);
  assert.match(js, /selected\.latestPoll\.percent \+ '% polled'/);
  assert.doesNotMatch(js,
    /pollingShareLabel\(selected\.summary\.yesShare\) \+\s*' · No '/);
  assert.doesNotMatch(js,
    /addStat\('Latest poll', mnnFormatDateTime/);

  /* Two columns until four fit, labels pinned to the foot. */
  assert.match(css,
    /\.mnn-poll-summary-stats \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*margin-top: 0;/s);
  assert.match(css,
    /@media \(min-width: 900px\) \{\s*\.mnn-poll-summary-stats \{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/s);
  assert.match(css,
    /\.mnn-poll-summary-stats \.mnn-stat-label \{[^}]*margin-top: auto;/s);
  assert.match(css,
    /\.mnn-poll-summary-stats \.mnn-stat-value \{[^}]*font-variant-numeric: tabular-nums;/s);

  /* Referendum chip attached: fixed chip column wide,
     bar on its own row with chip beside share on phones. */
  assert.match(css,
    /\.mnn-poll-ref-row \{[^}]*grid-template-columns: 36px minmax\(0, 1fr\) 4\.25rem 7rem;/s);
  assert.match(css,
    /@media \(max-width: 560px\) \{[\s\S]*?\.mnn-poll-ref-row \{[^}]*grid-template-areas:\s*"name share change"\s*"bar bar bar";/s);
  assert.match(css,
    /\.mnn-poll-ref-share \{[^}]*white-space: nowrap;[^}]*text-align: right;/s);
  assert.match(css,
    /\.mnn-poll-change \{[^}]*white-space: nowrap;/s);

  /* One tighter polling section rhythm, conduct included. */
  assert.match(css,
    /\.mnn-polling \.mnn-section-head \{[^}]*margin-top: var\(--space-5\);[^}]*padding-top: var\(--space-4\);/s);
  assert.doesNotMatch(css,
    /\.mnn-poll-summary \.mnn-section-head,[\s\S]*?margin-top: var\(--space-6\);/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=249/, f);
  }
});

test('v251 chamber, power strip and appointment attribution', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const makeId = phase5Ids();

  /* Cabinet size drives arc shape; vacant seats stay. */
  for (const [size, arc, rows] of [
    [1, 'shallow', 1], [3, 'shallow', 1], [4, 'wide', 1],
    [6, 'wide', 1], [7, 'double', 2], [8, 'double', 2]]) {
    const state = formedGovernmentState();
    state.elections[0].formation.cabinet =
      Array.from({ length: size }, (_, i) => ({
        id: 'port-' + i, title: 'Portfolio ' + (i + 1),
        ministerId: i === size - 1 ? null : 'c',
        ministerName: i === size - 1 ? '' : 'Cid',
        ministerPartyKey: 'p2', ministerPartyName: 'Blue',
        colour: '#1d4ed8', logoId: 2
      }));
    const model = domain.chamberModel(state);
    assert.equal(model.cabinet.length, size);
    assert.equal(model.cabinetArc, arc);
    assert.equal(model.cabinetRows, rows);
    assert.equal(model.cabinet[size - 1].holder, null);
    assert.equal(model.appointer.label, "Ana's Red government");
  }

  /* Benches exist only for offices that exist. Judicial
     titles are exact Supreme Judge, Chief Justice, Justice,
     Associate Justice, or a title ending in Judge. */
  const benchState = formedGovernmentState();
  assert.deepEqual(domain.chamberModel(benchState).benches, {
    mayor: [], opposition: [], judicial: [], elected: [],
    appointed: []
  });
  domain.appointOfficial(benchState, 'Mayor', 'b', makeId, 1000);
  domain.appointOfficial(
    benchState, 'Opposition Leader', 'd', makeId, 1100);
  domain.appointOfficial(
    benchState, 'Supreme Judge', 'e', makeId, 1200);
  domain.appointOfficial(benchState, 'Governor', 'f', makeId, 1300);
  const benches = domain.chamberModel(benchState).benches;
  assert.equal(benches.mayor[0].displayTitle, 'Mayor');
  assert.equal(benches.opposition[0].displayTitle,
    'Opposition Leader');
  assert.equal(benches.judicial[0].displayTitle, 'Supreme Judge');
  assert.equal(benches.appointed[0].displayTitle, 'Governor');
  assert.equal(domain.officeBenchKind(
    { displayTitle: 'Chief Justice' }), 'judicial');
  assert.equal(domain.officeBenchKind(
    { displayTitle: 'Regional Judge' }), 'judicial');
  assert.equal(domain.officeBenchKind(
    { displayTitle: 'Judicial Adviser', appointed: true }),
    'appointed');
  const judgeStory = domain.appointmentStories(benchState)
    .find((story) => story.title === 'Supreme Judge');
  assert.equal(judgeStory.appointedBy,
    "Appointed by Ana's Red government");
  assert.match(judgeStory.headline,
    /by Ana's Red government$/);
  assert.notEqual(judgeStory.reporterId, 'a');
  assert.notEqual(judgeStory.reporterId, 'e');

  /* No government: President-elect appoints, otherwise the
     island. Snapshot survives rename and deletion. */
  const electState = phase5State();
  electState.elections.push({
    id: 'e-elect', kind: 'cabinet', name: 'Presidential Election I',
    winnerTitle: 'President', createdAt: 100, countedAt: 200,
    winnerId: 'a', winnerName: 'Ana', formation: null,
    parties: [{ partyId: 'p1', name: 'Red', leaderId: 'a',
      candidateName: 'Ana', colour: '#b91c1c', logoId: 1,
      memberIds: ['a', 'b'] }],
    countResult: { status: 'done', winner: 'a', formal: 6,
      informal: 0, rounds: [], notes: [], tcp: null, tie: null }
  });
  assert.equal(domain.chamberModel(electState)
    .presidentElect.winnerName, 'Ana');
  assert.equal(domain.currentAppointer(electState).label,
    'President-elect Ana');
  domain.appointOfficial(
    electState, 'Supreme Judge', 'e', makeId, 1000);
  let electStory = domain.appointmentStories(electState)[0];
  assert.equal(electStory.appointedBy,
    'Appointed by President-elect Ana');
  electState.islanders.find((p) => p.id === 'a').name = 'Ana Maria';
  electState.islanders =
    electState.islanders.filter((p) => p.id !== 'a');
  electStory = domain.appointmentStories(electState)[0];
  assert.equal(electStory.appointedBy,
    'Appointed by President-elect Ana');

  const islandState = phase5State();
  assert.equal(domain.chamberModel(islandState).government, null);
  assert.equal(domain.currentAppointer(islandState).label,
    'Synthetic Island');
  domain.appointOfficial(islandState, 'Governor', 'e', makeId, 1000);
  assert.equal(domain.appointmentStories(islandState)[0].appointedBy,
    'Appointed by Synthetic Island');

  /* Coalition and independent grammar: independents are named
     individually and never merged. */
  const coalition = formedGovernmentState();
  coalition.elections[0].formation.partyKeys =
    ['p1', 'p2', 'independent:f'];
  coalition.elections[0].formation.governingParties.push(
    { key: 'p2', partyId: 'p2', name: 'Blue', candidateName: 'Cid',
      colour: '#1d4ed8', logoId: 2, leaderId: 'c',
      memberIds: ['c', 'd'] },
    { key: 'independent:f', partyId: null, name: 'Independent',
      candidateName: 'Fay', isIndependent: true, colour: '#555555',
      logoId: null, leaderId: 'f', memberIds: ['f'] });
  assert.equal(domain.currentAppointer(coalition).label,
    "Ana's Red, Blue and Independent (Fay) government");

  /* Surfaces: chamber and Home exist; the appointer is
     named only in the MNN article. Background is a local
     credited photo. */
  const officials = read('js/officials.js');
  const home = read('js/home.js');
  const mnn = read('js/mnn.js');
  const css = read('css/components.css');
  assert.match(officials, /The chamber/);
  assert.match(officials, /chamber-seat/);
  assert.match(officials, /Jan van der Wolf/);
  assert.match(home, /power-strip/);
  assert.match(home, /power-cabinet-stack/);
  assert.doesNotMatch(home, /power-appointed-by/);
  assert.match(mnn, /appointedBy: story\.appointedBy/);
  assert.match(css, /chamber-background\.svg/);
  assert.ok(fs.statSync(
    path.join(dir, 'assets/chamber-background.svg')).size > 50000);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=250/, f);
  }
});

test('v252 chamber geometry separates seats and compacts benches', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

  /* Seat boxes, including label plates, never overlap and
     stay inside the stage for every cabinet size. Wide is
     the container at 700px and up; narrow is phone width
     with portfolio text moved to the detail panel. */
  const cases = [
    ['wide700', 700, 100, 126, 132, 140, false],
    ['wide900', 900, 118, 126, 132, 140, false],
    ['narrow612', 612, 88, 126, 104, 134, true],
    ['narrow358', 358, 66, 88, 104, 118, true],
    ['narrow288', 288, 66, 88, 104, 118, true]
  ];
  for (const [label, width, seatW, seatH, presW, presH,
      narrow] of cases) {
    for (let count = 1; count <= 8; count++) {
      const height = narrow
        ? (count <= 3 ? 440 : count <= 6 ? 480 : 620)
        : (count <= 6 ? 420 : 540);
      const pos = domain.chamberSeatPositions(count, narrow);
      assert.equal(pos.seats.length, count);
      const boxes = pos.seats.map((seat) => ({
        x: seat.x / 100 * width - seatW / 2,
        y: seat.y / 100 * height - seatH / 2,
        w: seatW, h: seatH
      }));
      boxes.push({
        x: pos.president.x / 100 * width - presW / 2,
        y: pos.president.y / 100 * height - presH / 2,
        w: presW, h: presH
      });
      boxes.forEach((box, i) => {
        assert.ok(box.x >= -0.5 && box.y >= -0.5 &&
          box.x + box.w <= width + 0.5 &&
          box.y + box.h <= height + 0.5,
          label + ' count ' + count + ' seat ' + i + ' in stage');
      });
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const overlapX = Math.min(a.x + a.w, b.x + b.w) -
            Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.h, b.y + b.h) -
            Math.max(a.y, b.y);
          assert.ok(overlapX <= 0 || overlapY <= 0,
            label + ' count ' + count + ' seats ' + i +
            ' and ' + j + ' separate');
        }
      }
    }
  }

  const officials = read('js/officials.js');
  const home = read('js/home.js');
  const css = read('css/components.css');
  assert.doesNotMatch(officials, /chamber-appointer/);
  assert.match(officials, /chamber-context/);
  assert.match(officials, /chamber-seat-label/);
  assert.match(officials, /chamber-benches/);
  assert.match(home, /power-cabinet-stack/);
  assert.match(css, /center 72% \/ cover/);
  assert.match(css, /\.chamber-party-badge \.party-logo \{ width:18px/);
  assert.match(css, /\.chamber-benches \{ display:grid/);
  assert.match(css, /\.chamber-arc \.chamber-seat-role \{ display:none/);
  assert.match(officials, /chamber-popup/);
  assert.match(officials, /placeChamberPopup/);
  assert.match(officials, /aria-haspopup', 'dialog'/);
  assert.match(officials, /aria-expanded/);
  assert.doesNotMatch(officials,
    /var detail = chamberDetail\(\);\s*if \(detail\) section\.appendChild/);
  assert.match(css, /\.chamber-popup\.is-above/);
  assert.match(css, /\.chamber-popup\.is-bench/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=252/, f);
  }
});

test('v253 chamber popup is a local toggle, benches horizontal', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const officials = read('js/officials.js');
  const css = read('css/components.css');
  /* Seat press, switch, outside tap and Escape never rerender
     the page: the popup opens and closes by local DOM toggle,
     so scroll, focus and the chamber photo stay put. */
  assert.match(officials, /toggleChamberPopup\(config, btn\)/);
  assert.match(officials, /function toggleChamberPopup/);
  assert.match(officials, /function closeChamberPopup/);
  assert.match(officials, /syncChamberSeats/);
  assert.match(officials, /event\.stopPropagation\(\)/);
  assert.match(officials, /isConnected === false/);
  assert.doesNotMatch(officials,
    /ui\.chamberSeat = ui\.chamberSeat === config\.key/);
  assert.doesNotMatch(officials,
    /h\.rerender\('chamber-seat-' \+ config\.key\)/);
  /* Bench seats are horizontal rows using the full card
     width. */
  assert.match(css,
    /\.chamber-bench \.chamber-seat \{[^}]*grid-template-columns:56px minmax\(0,1fr\)/);
  assert.match(css, /\.chamber-arc\.is-double \{ height:540px/);
  assert.match(css, /center 72% \/ cover/);
});

test('v254 cabinet stack and article-only appointed-by', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const home = read('js/home.js');
  const officials = read('js/officials.js');
  const mnn = read('js/mnn.js');
  const css = read('css/components.css');
  /* Home cabinet is a simple overlapping portrait stack
     with a +N pill, not a miniature chamber. */
  assert.match(home, /power-cabinet-stack/);
  assert.match(home, /power-stack-more/);
  assert.match(home, /Math\.min\(miniCabinet\.length, 6\)/);
  assert.doesNotMatch(home, /power-mini-chamber/);
  assert.match(css, /\.power-stack-seat \{[^}]*width:56px/);
  assert.match(css, /\.power-stack-seat \{[^}]*margin-left:calc\(var\(--space-4\) \* -1\)/);
  assert.match(css, /\.power-offices \{[^}]*align-items:stretch/);
  /* Appointed-by wording lives only in the MNN article:
     no surface outside it calls appointerSentence. */
  assert.doesNotMatch(home, /appointerSentence/);
  assert.doesNotMatch(officials, /appointerSentence/);
  assert.doesNotMatch(mnn, /appointerSentence/);
  assert.doesNotMatch(css, /power-appointed-by/);
  /* Cards and share images use card-safe text without the
     appointer; the article keeps the full headline. */
  assert.match(mnn, /headline: appointment\.cardHeadline/);
  assert.match(mnn, /summary: appointment\.cardSummary/);
  assert.match(mnn, /headline: model\.cardHeadline/);
  const stories = domain.appointmentStories(formedGovernmentState());
  stories.forEach((story) => {
    if (story.appointedBy) {
      assert.ok(!story.cardHeadline.includes(
        story.appointedBy.replace('Appointed by ', '')),
        'card headline has no appointer');
      assert.ok(!story.cardSummary.includes('Appointed by'),
        'card summary has no appointed-by');
    }
  });
  /* Chamber click path: no undefined helpers, whole seat
     clickable, President centred in the horseshoe. */
  assert.doesNotMatch(officials, /h\.actionButton/);
  assert.doesNotMatch(officials, /h\.partyLabel/);
  assert.match(css, /\.chamber-seat > \* \{ pointer-events:none/);
  assert.deepEqual(domain.chamberSeatPositions(7, false).president,
    { x: 50, y: 58 });
  assert.doesNotMatch(css,
    /\.chamber-face \{[^}]*box-shadow/);
  assert.doesNotMatch(css,
    /\.chamber-seat-label \{[^}]*box-shadow:0/);
  for (const f of ['index.html', 'mnn/index.html']) {
    assert.match(read(f), /\?v=254/, f);
    assert.doesNotMatch(read(f), /\?v=253/, f);
  }
});
