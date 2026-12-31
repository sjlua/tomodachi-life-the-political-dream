/* Beta save safeguards. Beta and main share the same save keys,
   so a beta write changes the real island. This module is the
   only beta code allowed to write the save: backup offer on
   first visit per beta version, rolling last-good copy, schema
   guard, and writes of raw state in main's format only.
   Classic script, Node-testable with a fake storage object. */
(function (root, factory) {
  var storage = root && root.TLPLStorage;
  if (!storage && typeof module !== 'undefined' && module.exports) {
    try { storage = require('../../storage.js'); } catch (e) { storage = null; }
  }
  var save = factory(storage || {});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = save;
  }
  if (root) root.TLPLBetaSave = save;
})(typeof window !== 'undefined' ? window : null, function (storage) {
  'use strict';

  var BETA_VERSION = 1;
  var KEYS = {
    save: 'tlpl-v1',
    theme: 'tlpl-theme',
    multiLeadership: 'tlpl-multi-leadership',
    lastGood: 'tlpl-v1-backup-beta',
    backupOffered: 'tlpl-beta-backup-offered'
  };
  /* Warnings that describe history preserved as recorded. These
     never block writing: Sean's real save carries legacy party
     references inside counted snapshots, and treating those as
     damage would lock beta out of its own island. Anything else
     migrateSave reports opens beta read-only. */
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
        'This save needs attention before beta can write to it.';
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

    function rawSave() {
      try { return store.getItem(KEYS.save); } catch (e) { return null; }
    }

    function backupOfferNeeded() {
      if (neverWrite || !rawSave()) return false;
      try {
        return store.getItem(KEYS.backupOffered) !== String(BETA_VERSION);
      } catch (e) { return false; }
    }

    function markBackupOffered() {
      if (neverWrite) { writesEnabled = false; return; }
      try { store.setItem(KEYS.backupOffered, String(BETA_VERSION)); }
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
          reason: '', hasSave: false };
      }
      var parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        readOnly = true;
        readOnlyReason = 'Your saved island data could not be read, ' +
          'so beta is read-only. Nothing has been changed.';
        return { state: null, warnings: [], readOnly: true,
          reason: readOnlyReason, hasSave: true };
      }
      var migrated;
      try {
        migrated = storage.migrateSave(parsed);
      } catch (e) {
        readOnly = true;
        readOnlyReason = (e && e.message ? e.message + ' ' : '') +
          'Beta is read-only so nothing is overwritten.';
        return { state: null, warnings: [], readOnly: true,
          reason: readOnlyReason, hasSave: true };
      }
      warnings = migrated.warnings || [];
      var blocking = blockingWarnings(warnings);
      if (blocking.length) {
        readOnly = true;
        readOnlyReason = 'Beta is read-only so nothing is ' +
          'overwritten. ' + displayWarnings(warnings)[0];
      } else if (neverWrite) {
        readOnlyReason = '';
      }
      if (!deferLastGood) keepLastGood();
      writesEnabled = !readOnly && !backupOfferNeeded();
      return { state: migrated.state, warnings: warnings,
        readOnly: readOnly, reason: readOnlyReason, hasSave: true };
    }

    /* The only write path. State is stored raw, exactly as main
       stores it, so main reads a beta save with no conversion. */
    function write(state) {
      if (readOnly) throw new Error(readOnlyReason || 'Beta is read-only.');
      if (!writesEnabled) {
        throw new Error('Finish the backup step before beta writes.');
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

    return {
      load: load,
      write: write,
      exportText: exportText,
      backupOfferNeeded: backupOfferNeeded,
      markBackupOffered: markBackupOffered,
      isReadOnly: function () { return readOnly; },
      writesEnabled: function () { return writesEnabled && !readOnly; },
      warnings: function () { return warnings.slice(); }
    };
  }

  return {
    BETA_VERSION: BETA_VERSION,
    KEYS: KEYS,
    blockingWarnings: blockingWarnings,
    displayWarnings: displayWarnings,
    createSaveGuard: createSaveGuard
  };
});
