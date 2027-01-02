/* The Political Dream storage schema and migration.
   Pure classic script: no DOM and no localStorage access, so the
   same file runs from file:// in the browser and in Node tests.
   The app still owns reading and writing browser storage. */
(function (root, factory) {
  var storage = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = storage;
  }
  if (root) root.TLPLStorage = storage;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var APP_ID = 'the-political-dream';
  var SCHEMA_VERSION = 2;
  var STATE_FORMAT_VERSION = 1;
  var COLLECTIONS = [
    'islanders', 'parties', 'elections', 'referendums', 'polls',
    'retirements', 'endedOffices', 'transfers', 'appointments',
    'governmentTransfers', 'governmentRetirements',
    'dissolvedGovernments', 'appointmentStories'
  ];
  var MAPS = ['officialNotes', 'officeRenames'];

  /**
   * @typedef {Object} SaveEnvelope
   * @property {number} schemaVersion
   * @property {string} exportedAt
   * @property {string} appId
   * @property {Object} state
   */

  /**
   * @typedef {Object} MigrationWarning
   * @property {string} code
   * @property {string} message
   * @property {string} [path]
   */

  function isRecord(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function warning(list, code, message, path) {
    var entry = { code: code, message: message };
    if (path) entry.path = path;
    list.push(entry);
  }

  function looksLikeState(value) {
    return isRecord(value) && (
      typeof value.islandName === 'string' ||
      Array.isArray(value.islanders) ||
      Array.isArray(value.elections)
    );
  }

  function validateState(state) {
    var errors = [];
    if (!isRecord(state)) return ['Save state must be a JSON object.'];
    if (!looksLikeState(state)) {
      errors.push('Save state needs an island name or islander list.');
    }
    COLLECTIONS.forEach(function (key) {
      if (typeof state[key] !== 'undefined' && !Array.isArray(state[key])) {
        errors.push(key + ' must be a list.');
      }
    });
    if (Number(state.formatVersion) > STATE_FORMAT_VERSION) {
      errors.push('This data file was made by a newer version of the app.');
    }
    return errors;
  }

  function countOccurrences(value, target, path, found) {
    if (Array.isArray(value)) {
      value.forEach(function (entry, index) {
        countOccurrences(entry, target, path + '[' + index + ']', found);
      });
      return;
    }
    if (isRecord(value)) {
      Object.keys(value).forEach(function (key) {
        if (key === target) found.push(path + '.' + key);
        countOccurrences(value[key], target, path + '.' + key, found);
      });
      return;
    }
    if (value === target) found.push(path);
  }

  /* Historical party ids are identities in counted snapshots, poll
     snapshots and preserved swing rows. Without an explicit mapping
     supplied by a future migration, rewriting one to a current party
     would invent history, so migrateSave flags and preserves them. */
  function flagLegacyPartyIds(state, warnings) {
    var current = Object.create(null);
    (state.parties || []).forEach(function (party) {
      if (isRecord(party) && typeof party.id === 'string') {
        current[party.id] = true;
      }
    });
    var references = Object.create(null);
    function collect(value) {
      if (Array.isArray(value)) {
        value.forEach(collect);
        return;
      }
      if (!isRecord(value)) return;
      Object.keys(value).forEach(function (key) {
        if ((key === 'partyId' || key === 'partyKey' ||
            key === 'ministerPartyKey' || key === 'presidentPartyKey') &&
            typeof value[key] === 'string' && value[key] &&
            !current[value[key]] &&
            value[key].indexOf('independent') !== 0) {
          references[value[key]] = (references[value[key]] || 0) + 1;
        }
        if (key === 'swing' && isRecord(value[key])) {
          Object.keys(value[key]).forEach(function (partyId) {
            if (!current[partyId] && partyId !== '__independents__') {
              references[partyId] = (references[partyId] || 0) + 1;
            }
          });
        }
        collect(value[key]);
      });
    }
    collect(state);
    Object.keys(references).sort().forEach(function (partyId) {
      warning(warnings, 'legacy-party-id-preserved',
        'Historical party reference ' + partyId + ' appears ' +
        references[partyId] + ' time(s) and was preserved as recorded. ' +
        'It was not remapped to a current party.',
        partyId);
    });
    return references;
  }

  function normaliseConvertedElections(state, warnings) {
    (state.elections || []).forEach(function (election) {
      if (!isRecord(election) || election.convertedFromSeats !== true) return;
      var audit = isRecord(election.historicalAudit)
        ? election.historicalAudit : {};
      var next = {
        kind: 'converted-from-seats',
        source: 'legacy-seat-election',
        preserved: true,
        seatResultCount: Array.isArray(election.convertedSeatResults)
          ? election.convertedSeatResults.length : 0
      };
      var changed = Object.keys(next).some(function (key) {
        return audit[key] !== next[key];
      });
      election.historicalAudit = Object.assign({}, audit, next);
      if (changed) {
        warning(warnings, 'converted-election-audit',
          (election.name || 'A converted election') +
          ' now carries explicit converted-from-seats audit metadata. ' +
          'Its recorded result was not changed.',
          'elections.' + (election.id || ''));
      }
    });
  }

  function reconcileActiveElection(state, warnings) {
    var elections = Array.isArray(state.elections) ? state.elections : [];
    var exists = elections.some(function (election) {
      return isRecord(election) && election.id === state.activeElectionId;
    });
    if (exists) return;
    var previous = state.activeElectionId;
    state.activeElectionId = elections.length && isRecord(elections[0])
      ? elections[0].id : null;
    if (previous) {
      warning(warnings, 'active-election-reconciled',
        'The saved active election no longer exists, so the first ' +
        'remaining election was selected instead.',
        'activeElectionId');
    }
  }

  /**
   * Migrate a raw state object or a versioned export envelope.
   * The input is cloned. Counted records are not recalculated.
   * @param {Object} raw
   * @returns {{state:Object,warnings:MigrationWarning[],repairs:string[],sourceSchemaVersion:number}}
   */
  function migrateSave(raw) {
    if (!isRecord(raw)) {
      throw new Error('The selected file must contain a JSON object.');
    }
    var warnings = [];
    var sourceSchemaVersion = 1;
    var state;
    if (isRecord(raw.state) &&
        (raw.appId === APP_ID || typeof raw.schemaVersion !== 'undefined')) {
      if (raw.appId && raw.appId !== APP_ID) {
        throw new Error('That file does not look like Political Dream data.');
      }
      sourceSchemaVersion = Number(raw.schemaVersion) || 1;
      if (sourceSchemaVersion > SCHEMA_VERSION) {
        throw new Error('This data file was made by a newer version of the app.');
      }
      state = clone(raw.state);
    } else {
      state = clone(raw);
    }
    var errors = validateState(state);
    if (errors.length) throw new Error(errors[0]);
    COLLECTIONS.forEach(function (key) {
      if (typeof state[key] === 'undefined' || state[key] === null) {
        state[key] = [];
      }
    });
    MAPS.forEach(function (key) {
      if (!isRecord(state[key])) {
        if (typeof state[key] !== 'undefined') {
          warning(warnings, 'map-reset',
            key + ' was not an object, so it was reset.', key);
        }
        state[key] = {};
      }
    });
    state.formatVersion = STATE_FORMAT_VERSION;
    reconcileActiveElection(state, warnings);
    normaliseConvertedElections(state, warnings);
    flagLegacyPartyIds(state, warnings);
    return {
      state: state,
      warnings: warnings,
      repairs: warnings.map(function (entry) { return entry.message; }),
      sourceSchemaVersion: sourceSchemaVersion
    };
  }

  /* One-click repair is the same non-destructive migration pass.
     It never deletes historical references or recalculates results. */
  function repairSave(raw) {
    return migrateSave(raw);
  }

  /**
   * @param {Object} state
   * @param {Date} [date]
   * @returns {SaveEnvelope}
   */
  function exportEnvelope(state, date) {
    var errors = validateState(state);
    if (errors.length) throw new Error(errors[0]);
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: (date || new Date()).toISOString(),
      appId: APP_ID,
      state: clone(state)
    };
  }

  return {
    APP_ID: APP_ID,
    SCHEMA_VERSION: SCHEMA_VERSION,
    STATE_FORMAT_VERSION: STATE_FORMAT_VERSION,
    validateState: validateState,
    migrateSave: migrateSave,
    repairSave: repairSave,
    exportEnvelope: exportEnvelope,
    _countOccurrences: countOccurrences
  };
});
