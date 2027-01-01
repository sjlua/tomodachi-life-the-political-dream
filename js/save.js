/* Save safeguards. This module is the only tool code allowed
   to write the save: one backup offer before writes, rolling
   last-good copy, schema guard, and writes of raw state only.
   The legacy backup key names are retained so an existing
   rolling copy and answered backup offer carry over.
   Classic script, Node-testable with a fake storage object. */
(function (root, factory) {
  var storage = root && root.TLPLStorage;
  if (!storage && typeof module !== 'undefined' && module.exports) {
    try { storage = require('../storage.js'); } catch (e) { storage = null; }
  }
  var save = factory(storage || {});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = save;
  }
  if (root) root.TLPLSave = save;
})(typeof window !== 'undefined' ? window : null, function (storage) {
  'use strict';

  var BACKUP_OFFER_VERSION = 1;
  var KEYS = {
    save: 'tlpl-v1',
    theme: 'tlpl-theme',
    multiLeadership: 'tlpl-multi-leadership',
    lastGood: 'tlpl-v1-backup-beta',
    damaged: 'tlpl-v1-damaged-beta',
    backupOffered: 'tlpl-beta-backup-offered'
  };
  /* Warnings that describe history preserved as recorded. These
     never block writing: Sean's real save carries legacy party
     references inside counted snapshots, and treating those as
     damage would lock the tool out of its own island. Anything else
     migrateSave reports opens the tool read-only. */
  var INFORMATIONAL_WARNINGS = {
    'legacy-party-id-preserved': true,
    'converted-election-audit': true
  };

  function blockingWarnings(warnings) {
    return (warnings || []).filter(function (entry) {
      return !INFORMATIONAL_WARNINGS[entry.code];
    });
  }

  /* What the user may see. Informational migration notes are
     hidden entirely: they describe history kept as recorded and
     their raw messages carry internal record IDs that mean
     nothing to a reader. Only blocking, actionable warnings are
     shown, in plain language written here, never the raw
     migration message. */
  var PLAIN_WARNING_MESSAGES = {
    'active-election-reconciled':
      'The open election no longer exists, so it was cleared.',
    'map-reset':
      'Some saved map settings could not be read.'
  };

  function displayWarnings(warnings) {
    var seen = {};
    var messages = [];
    blockingWarnings(warnings).forEach(function (entry) {
      var message = PLAIN_WARNING_MESSAGES[entry.code] ||
        'This save needs attention before changes can be made.';
      if (!seen[message]) {
        seen[message] = true;
        messages.push(message);
      }
    });
    return messages;
  }

  /* Options: readOnly true makes a guard that never writes at
     all, not even the rolling last-good copy. The MNN section
     reads counted results through this mode, so opening a story
     cannot change the save, settle a reporter, or touch any
     other key. The tool shell uses the default writing guard. */
  function createSaveGuard(store, options) {
    var neverWrite = !!(options && options.readOnly);
    var deferLastGood = !!(options && options.deferLastGood);
    var readOnly = neverWrite;
    var readOnlyReason = '';
    var writesEnabled = false;
    var warnings = [];
    /* Set when the stored save cannot be used safely: damaged
       JSON, a migration refusal (for example a newer schema),
       or blocking warnings. While set, the guard is read-only
       and the raw save is never overwritten. Only an explicit
       confirmed discard clears it. */
    var emergency = null;

    function rawSave() {
      try { return store.getItem(KEYS.save); } catch (e) { return null; }
    }

    function backupOfferNeeded() {
      if (neverWrite || !rawSave()) return false;
      try {
        return store.getItem(KEYS.backupOffered) !== String(BACKUP_OFFER_VERSION);
      } catch (e) { return false; }
    }

    function markBackupOffered() {
      if (neverWrite) { writesEnabled = false; return; }
      try { store.setItem(KEYS.backupOffered, String(BACKUP_OFFER_VERSION)); }
      catch (e) { /* private mode: offer again next visit */ }
      writesEnabled = !readOnly;
    }

    function keepLastGood() {
      if (neverWrite) return;
      var raw = rawSave();
      if (!raw) return;
      try {
        JSON.parse(raw);
        store.setItem(KEYS.lastGood, raw);
      } catch (e) { /* never overwrite last-good with damage */ }
    }

    /* Load and migrate. Returns {state, warnings, readOnly,
       reason, hasSave}. A load failure never writes anything. */
    function load() {
      var raw = rawSave();
      if (!raw) {
        writesEnabled = !neverWrite;
        return { state: null, warnings: [], readOnly: neverWrite,
          reason: '', hasSave: false, emergency: null };
      }
      var parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        readOnly = true;
        readOnlyReason = 'Your saved island data could not be read, ' +
          'so this page is read-only. Nothing has been changed.';
        emergency = { kind: 'damaged', reason: readOnlyReason };
        return { state: null, warnings: [], readOnly: true,
          reason: readOnlyReason, hasSave: true,
          emergency: emergencyInfo() };
      }
      var migrated;
      try {
        migrated = storage.migrateSave(parsed);
      } catch (e) {
        readOnly = true;
        readOnlyReason = (e && e.message ? e.message + ' ' : '') +
          'This page is read-only so nothing is overwritten.';
        emergency = { kind: 'unusable', reason: readOnlyReason };
        return { state: null, warnings: [], readOnly: true,
          reason: readOnlyReason, hasSave: true,
          emergency: emergencyInfo() };
      }
      warnings = migrated.warnings || [];
      var blocking = blockingWarnings(warnings);
      if (blocking.length) {
        readOnly = true;
        readOnlyReason = 'This page is read-only so nothing is ' +
          'overwritten. ' + displayWarnings(warnings)[0];
        emergency = { kind: 'blocking', reason: readOnlyReason };
      } else if (neverWrite) {
        readOnlyReason = '';
      }
      /* A blocking save must not replace the rolling last-good
         copy: that copy may be the only readable island left. */
      if (!deferLastGood && !emergency) keepLastGood();
      writesEnabled = !readOnly && !backupOfferNeeded();
      return { state: migrated.state, warnings: warnings,
        readOnly: readOnly, reason: readOnlyReason, hasSave: true,
        emergency: emergencyInfo() };
    }

    /* The only write path. State is stored raw, exactly as main
       stores it, so the save needs no conversion. */
    function write(state) {
      if (readOnly) throw new Error(readOnlyReason || 'This page is read-only.');
      if (!writesEnabled) {
        throw new Error('Finish the backup step before making changes.');
      }
      var errors = storage.validateState(state);
      if (errors.length) throw new Error(errors[0]);
      keepLastGood();
      store.setItem(KEYS.save, JSON.stringify(state));
      return true;
    }

    function exportText(state) {
      return JSON.stringify(storage.exportEnvelope(state), null, 2);
    }

    /* Emergency access to the untouched stored save, for the
       download and discard panel. Raw text is returned exactly
       as stored, never re-serialised. */
    function emergencyInfo() {
      if (!emergency) return null;
      return { kind: emergency.kind, reason: emergency.reason,
        hasRaw: rawSave() !== null };
    }

    function rawSaveText() {
      return emergency ? rawSave() : null;
    }

    function damagedFilename(date) {
      var stamp = (date || new Date()).toISOString().slice(0, 10);
      var ext = emergency && emergency.kind === 'damaged'
        ? 'txt' : 'json';
      return 'political-dream-damaged-save-' + stamp + '.' + ext;
    }

    /* Explicit discard only. The raw bytes are first copied to
       a quarantine key and the rolling last-good backup is left
       untouched, so discarding can never destroy the only
       copies. The main save key alone is removed, which puts
       the next load on the fresh-island onboarding path. */
    function discardDamaged(options) {
      if (neverWrite) {
        throw new Error('This view cannot change your save.');
      }
      if (!emergency) {
        throw new Error('There is no damaged save to discard.');
      }
      if (!options || options.confirmed !== true) {
        throw new Error('Discarding needs explicit confirmation.');
      }
      var raw = rawSave();
      if (raw !== null) store.setItem(KEYS.damaged, raw);
      store.removeItem(KEYS.save);
      emergency = null;
      warnings = [];
      readOnly = false;
      readOnlyReason = '';
      writesEnabled = true;
      return true;
    }

    return {
      load: load,
      write: write,
      exportText: exportText,
      emergencyInfo: emergencyInfo,
      rawSaveText: rawSaveText,
      damagedFilename: damagedFilename,
      discardDamaged: discardDamaged,
      backupOfferNeeded: backupOfferNeeded,
      markBackupOffered: markBackupOffered,
      isReadOnly: function () { return readOnly; },
      writesEnabled: function () { return writesEnabled && !readOnly; },
      warnings: function () { return warnings.slice(); }
    };
  }

  return {
    BACKUP_OFFER_VERSION: BACKUP_OFFER_VERSION,
    KEYS: KEYS,
    blockingWarnings: blockingWarnings,
    displayWarnings: displayWarnings,
    createSaveGuard: createSaveGuard
  };
});
