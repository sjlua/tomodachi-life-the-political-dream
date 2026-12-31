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
