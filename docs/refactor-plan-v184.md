# Refactor plan mapped to v183

Base: local v183 app parts, app.css v194, core.js v31. Live v182 is not
the base. The v184 candidate keeps classic scripts in explicit order so
`file://` keeps working. No ES module switch is made in Phases 1 to 3.

## Phase 1: storage hardening

- `storage.js` is a pure classic script and Node module. It owns the
  export envelope, validation, `migrateSave(raw)`, and `repairSave(raw)`.
- Save data and automatic backups export
  `{schemaVersion, exportedAt, appId, state}`.
- Load data and browser storage accept both the envelope and older raw
  state objects. Browser storage itself stays as raw state, so an older
  tab is not handed a shape it cannot read.
- Migration clones its input, reconciles a dangling `activeElectionId`,
  adds explicit `historicalAudit` metadata to converted seat elections,
  and returns plain warnings. Counted results are never recalculated.
- Historical party references with no current party are flagged and
  preserved. They are identities inside counted and poll snapshots, so
  remapping them to a current party without a proven mapping would
  invent history.
- Private save fixtures are git-ignored. Repo tests use the small
  synthetic fixture in `tests/fixtures/`.

## Phase 2: domain extraction

- `core.js` remains the established pure counting and scoring model.
- `domain.js` is a pure classic script and Node module. It owns election
  and referendum ballot generation orchestration and exposes tallying,
  legacy seat conversion, hypothetical final-two counting, and poll math.
- `app-officials.js` now supplies current state inputs to the domain
  functions instead of carrying the generation loops itself.
- Domain code has no DOM or `localStorage` access.

## Phase 3: state store

- `store.js` is a pure classic script and Node module with subscribers
  and named transitions: `replaceState`, `openElection`, `castBallots`,
  `tallyElection`, and `archiveSnapshot`.
- Integrated paths: import and boot state replacement, election and
  referendum ballot setting, conducted poll archiving, count completion,
  and active-election opening.
- Remaining direct mutation is deliberate for this phase: renderers,
  form editors, officials and government actions, party and resident
  editors, referendum counting, deletion paths, and normalisation still
  mutate the shared state object directly. They should move one screen
  at a time only where a transition makes the behaviour clearer.

## Phase 4: CSS split and foldable layout

- Tokens are extracted to `css/tokens.css`, the former base sheet is
  `css/base.css`, and foldable rules live in `css/components.css`.
  The large established component sheet remains `app.css` for now.
- Move renderers toward event delegation and keyed updates one page at
  a time, preserving scroll, focus, open sections, and unsaved text.
- An HTTP-only ES module switch remains a separate decision because it
  would break opening `index.html` from `file://`.

## File map

- `index.html`: loads core, storage, domain, store, then the 12 app
  parts in their existing order, all version pinned.
- `app-foundation.js`: binds the new namespaces, checks them before
  touching state, creates the store, and keeps it synced with `state`.
- `app-state.js`: ballot setters use `castBallots`; stored saves pass
  through `migrateSave`; backups use the export envelope.
- `app.js`: Save data exports the envelope; Load data migrates either
  shape and surfaces migration warnings with normalisation warnings.
- `app-officials.js`: ballot generation delegates to `domain.js`.
- `app-main-polling.js`: conducted polls use `archiveSnapshot`.
- `app-election.js`: count completion uses `tallyElection` and
  `openElection`.
- `tests/refactor.test.js`: Node built-in test runner, synthetic data.
