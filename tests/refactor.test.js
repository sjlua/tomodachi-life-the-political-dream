'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const storage = require('../storage.js');
const domain = require('../domain.js');
const storeModule = require('../store.js');

const fixture = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'synthetic-save.json'), 'utf8'));

test('migrateSave reconciles active election and preserves legacy ids', () => {
  const migrated = storage.migrateSave(fixture);
  assert.equal(migrated.state.activeElectionId, 'e1');
  assert.equal(migrated.state.parties[0].swing['legacy-party'], 1);
  assert.equal(migrated.state.elections[0].historicalAudit.kind,
    'converted-from-seats');
  assert.ok(migrated.warnings.some((entry) =>
    entry.code === 'legacy-party-id-preserved'));
  const second = storage.migrateSave(migrated.state);
  assert.deepEqual(second.state, migrated.state);
});

test('export envelope round-trips through migrateSave', () => {
  const envelope = storage.exportEnvelope(fixture,
    new Date('2026-12-31T00:00:00.000Z'));
  assert.equal(envelope.appId, 'the-political-dream');
  assert.equal(envelope.schemaVersion, storage.SCHEMA_VERSION);
  assert.equal(storage.migrateSave(envelope).state.islandName,
    'Synthetic Island');
});

test('domain tallies referendums and polls without DOM access', () => {
  assert.deepEqual(domain.tallyReferendum({
    votes: { a: 'yes', b: 'no', c: 'yes' }
  }), { yes: 2, no: 1, outcome: 'yes', label: 'Yes wins' });
  assert.equal(domain.pollMath(50, 54, [40, 60]).sampleSize, 27);
});

test('store transitions notify subscribers', () => {
  const state = { elections: [{ id: 'e1' }], referendums: [], polls: [] };
  const store = storeModule.createStore(state);
  const seen = [];
  store.subscribe((next, event) => seen.push(event.type));
  store.openElection('e1');
  store.castBallots('election', 'e1', { a: ['a'] }, 'manual');
  store.tallyElection('e1', { winner: 'a' }, 123);
  store.archiveSnapshot('polls', { id: 'poll-1' });
  assert.deepEqual(seen, [
    'openElection', 'castBallots', 'tallyElection', 'archiveSnapshot'
  ]);
  assert.equal(state.activeElectionId, 'e1');
  assert.equal(state.polls.length, 1);
});

test('UI selection and scroll stay out of persisted state', () => {
  const state = { elections: [{ id: 'e1' }], referendums: [], polls: [] };
  const store = storeModule.createStore(state);
  store.setUiSelection({
    selectedElectionId: 'e1',
    selectedReferendumId: 'r1',
    activeTab: 'election'
  });
  store.captureViewport(12, 345);
  assert.deepEqual(store.getUiState(), {
    selectedElectionId: 'e1',
    selectedReferendumId: 'r1',
    activeTab: 'election',
    scrollX: 12,
    scrollY: 345
  });
  assert.equal('selectedElectionId' in state, false);
  assert.equal('scrollY' in state, false);
});

test('resize preserver debounces and restores scroll', async () => {
  const state = { elections: [], referendums: [], polls: [] };
  const store = storeModule.createStore(state);
  const listeners = {};
  const calls = [];
  const win = {
    scrollX: 0,
    scrollY: 222,
    document: { documentElement: {} },
    addEventListener(name, fn) { listeners[name] = fn; },
    removeEventListener(name) { delete listeners[name]; },
    scrollTo(options) { calls.push([options.left, options.top, options.behavior]); }
  };
  const preserver = storeModule.createResizePreserver(win, store, 1);
  win.scrollY = 0;
  listeners.resize();
  listeners.resize();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(calls, [[0, 222, 'instant']]);
  preserver.disconnect();
});

test('promoted CSS split and container layout are present', () => {
  const tokens = fs.readFileSync(path.join(__dirname, '..', 'css', 'tokens.css'), 'utf8');
  const base = fs.readFileSync(path.join(__dirname, '..', 'css', 'base.css'), 'utf8');
  const components = fs.readFileSync(path.join(__dirname, '..', 'css', 'components.css'), 'utf8');
  assert.match(tokens, /--bg:/);
  assert.match(base, /font-family:/);
  assert.match(components, /100dvh/);
  assert.match(components, /safe-area-inset-bottom/);
  assert.match(base, /container-name: app-main/);
  assert.match(components, /@container app-main/);
});
