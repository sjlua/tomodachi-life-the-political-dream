/* MNN, the news section of The Political Dream shell.
   A separate destination with its own editorial design: it
   publishes counted election and referendum results as stories,
   saved poll snapshots on the polling desk, and the History
   museum of governments and office holders.
   Stories are read-only. Polling actions and museum exhibit
   notes and policy corrections write through the save guard.
   The live count route is
   the one exception: it previews a count, reveals it round by
   round, and commits through the shared domain transition and
   save guard only when the reveal finishes. It never settles
   a reporter and never changes a counted result: the
   byline is the stored reporterName for that count, or the
   MNN Newsroom when none was stored. Counted names, colours
   and breakdowns come from the snapshots recorded at count
   time, so later renames and deletions do not rewrite a story.
   Classic script, Node-testable pure models plus DOM rendering. */
(function (root, factory) {
  var core = root && root.TLPLCore;
  var domain = root && root.TLPLDomain;
  var identity = root && root.TLPLIdentity;
  if (typeof module !== 'undefined' && module.exports) {
    if (!core) { try { core = require('../core.js'); } catch (e) { core = null; } }
    if (!domain) { try { domain = require('../domain.js'); } catch (e) { domain = null; } }
    if (!identity) { try { identity = require('../identity.js'); } catch (e) { identity = null; } }
  }
  var mnn = factory(root || {}, core || {}, domain || {}, identity || {});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = mnn;
  }
  if (root) root.TLPLMnn = mnn;
})(typeof window !== 'undefined' ? window : null,
function (root, core, domain, identity) {
  'use strict';

  var MNN_DEFAULT_COLOUR = '#0f766e';
  var MNN_YES_COLOUR = '#0b6e00';
  var MNN_NO_COLOUR = '#b3261e';
  var MNN_POLICY_STATUSES = {
    'not-started': 'Not started',
    'in-progress': 'In progress',
    'delivered': 'Delivered',
    'broken': 'Broken'
  };

  function mnnText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function mnnNumber(value) {
    var number = Number(value);
    return isFinite(number) ? number : 0;
  }

  function mnnColour(value) {
    return /^#[0-9a-f]{6}$/i.test(value || '')
      ? value : MNN_DEFAULT_COLOUR;
  }

  function mnnFormatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function mnnFormatShortDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function mnnPercent(part, total) {
    return total > 0 ? (part / total * 100) : 0;
  }

  function mnnPercentLabel(part, total) {
    return mnnPercent(part, total).toFixed(1) + '%';
  }

  function mnnJoinNames(names) {
    var clean = (names || []).filter(Boolean);
    if (clean.length <= 1) return clean[0] || '';
    return clean.slice(0, -1).join(', ') + ' and ' +
      clean[clean.length - 1];
  }

  function mnnIslandName(state) {
    return mnnText(state && state.islandName) || 'Your island';
  }

  function mnnIslanderById(state, id) {
    var found = null;
    ((state && state.islanders) || []).forEach(function (person) {
      if (person.id === id) found = person;
    });
    return found;
  }

  /* Hash routing. Front page, section lists, the History
     museum, and one story per counted election or referendum.
     Unknown hashes fall back to the front page rather than a
     blank screen. */
  function mnnParseRoute(hash) {
    var clean = String(hash || '').replace(/^#/, '');
    if (!clean || clean === '/') return { name: 'front' };
    var parts = clean.split('/').filter(function (part) {
      return part !== '';
    });
    if (parts.length === 1 && parts[0] === 'elections') {
      return { name: 'elections' };
    }
    if (parts.length === 1 && parts[0] === 'referendums') {
      return { name: 'referendums' };
    }
    if (parts.length === 1 && parts[0] === 'polling') {
      return { name: 'polling' };
    }
    /* Polling deep link from an editor shortcut:
       #/polling/election/<id> preselects that vote on the
       desk. The hash carries the selection, so reload
       keeps it and Back returns to the editor. */
    if (parts.length === 3 && parts[0] === 'polling' &&
        (parts[1] === 'election' || parts[1] === 'referendum')) {
      var pollId = parts[2];
      try { pollId = decodeURIComponent(parts[2]); }
      catch (e) { pollId = parts[2]; }
      return { name: 'polling', pollKind: parts[1], id: pollId };
    }
    if (parts.length === 1 && parts[0] === 'history') {
      return { name: 'history' };
    }
    if (parts.length === 1 && parts[0] === 'appointments') {
      return { name: 'appointments' };
    }
    if (parts.length === 2 &&
        (parts[0] === 'election' || parts[0] === 'referendum' ||
        parts[0] === 'appointment' || parts[0] === 'live')) {
      var id = parts[1];
      try { id = decodeURIComponent(parts[1]); } catch (e) { id = parts[1]; }
      return { name: parts[0], id: id };
    }
    return { name: 'front' };
  }

  function mnnElectionHref(election) {
    return '#/election/' + encodeURIComponent(election.id);
  }

  function mnnReferendumHref(ref) {
    return '#/referendum/' + encodeURIComponent(ref.id);
  }

  /* A story exists once a result is counted and recorded. A
     President and government count before formation is a story
     too, with the cabinet still to be announced. A converted
     legacy government has a formation and counted date but no
     presidential count, and is a story with no invented votes. */
  function mnnIsCountedElection(election) {
    if (!election || !election.countedAt) return false;
    return !!(election.winnerName || election.winnerId ||
      election.formation ||
      (election.countResult && election.countResult.winner));
  }

  function mnnIsCountedReferendum(ref) {
    return !!(ref && ref.result &&
      typeof ref.result.yes === 'number' &&
      typeof ref.result.no === 'number');
  }

  /* Stored reporter only. MNN never picks or settles one, so a
     result counted before bylines were stored, or recounted
     since, is credited to the newsroom. */
  function mnnReporterName(item) {
    if (item && mnnText(item.reporterName) &&
        item.reporterCountedAt === item.countedAt) {
      return mnnText(item.reporterName);
    }
    return 'MNN Newsroom';
  }

  function mnnByline(item) {
    var name = mnnReporterName(item);
    return name === 'MNN Newsroom'
      ? 'By the MNN Newsroom' : 'By ' + name;
  }

  function mnnDateline(state, item) {
    var date = mnnFormatDate(item && item.countedAt);
    var island = mnnIslandName(state);
    return date ? island + ', ' + date : island;
  }

  function mnnOccurrenceAt(item) {
    return (item && (item.countedAt || item.createdAt)) || 0;
  }

  function mnnSortByOccurrence(items) {
    return (items || []).map(function (item, index) {
      return { item: item, index: index };
    }).sort(function (a, b) {
      return mnnOccurrenceAt(b.item) - mnnOccurrenceAt(a.item) ||
        ((b.item.createdAt || 0) - (a.item.createdAt || 0)) ||
        (a.index - b.index);
    }).map(function (entry) { return entry.item; });
  }

  function mnnIsCabinet(election) {
    if (core.isCabinetElection) return core.isCabinetElection(election);
    return !!election && election.kind === 'cabinet';
  }

  function mnnIsIndependentSlot(slot) {
    if (core.isIndependentSlot) return core.isIndependentSlot(slot);
    if (!slot || slot.partyId || slot.partyDeleted) return false;
    return slot.isIndependent === true || slot.name === 'Independent';
  }

  function mnnIndependentName(name) {
    var clean = mnnText(name);
    return clean ? 'Independent (' + clean + ')' : 'Independent';
  }

  /* Party display name from a counted snapshot. A specific
     independent is always named, never a bare Independent and
     never a raw record id. */
  function mnnPartyDisplayName(snapshot, personName) {
    if (!snapshot) return mnnIndependentName(personName);
    var raw = mnnText(snapshot.partyName || snapshot.name);
    var key = String(snapshot.key || snapshot.partyKey || '');
    var independent = !!snapshot.isIndependent ||
      key.indexOf('independent:') === 0 || raw === 'Independent' ||
      (!snapshot.partyId && !snapshot.deletedPartyId && !raw);
    if (!independent) return raw || 'Unnamed party';
    return mnnIndependentName(personName ||
      snapshot.candidateName || snapshot.winnerName || '');
  }

  function mnnSlotPartyName(slot, candidateName) {
    if (mnnIsIndependentSlot(slot)) {
      return mnnIndependentName(candidateName ||
        (slot && slot.candidateName) || '');
    }
    if (slot && mnnText(slot.name) && slot.name !== 'Independent') {
      return mnnText(slot.name);
    }
    return mnnIndependentName(candidateName ||
      (slot && slot.candidateName) || '');
  }

  function mnnCandidateSlots(election) {
    var slots = (election && election.parties) || [];
    var count = typeof election.candidateCount === 'number'
      ? election.candidateCount : slots.length;
    return slots.slice(0, Math.max(0, count));
  }

  /* Candidate rows from the counted slot snapshots: recorded
     name first, then the live resident for older counts with
     no snapshot, then the recorded winner name. A deleted
     candidate keeps their counted name; an id is never shown. */
  function mnnCandidateRows(state, election) {
    return mnnCandidateSlots(election).map(function (slot, index) {
      var person = slot.leaderId
        ? mnnIslanderById(state, slot.leaderId) : null;
      var name = mnnText(slot.candidateName) ||
        (person ? person.name : '') ||
        (slot.leaderId && slot.leaderId === election.winnerId
          ? mnnText(election.winnerName) : '') ||
        'Candidate';
      return {
        number: index + 1,
        id: slot.leaderId || '',
        name: name,
        person: person || (slot.leaderId
          ? { id: slot.leaderId, name: name } : null),
        personKnown: !!person,
        partyName: mnnSlotPartyName(slot, name),
        colour: mnnColour(slot.colour),
        logoId: typeof slot.logoId === 'number' ? slot.logoId : null,
        isIndependent: mnnIsIndependentSlot(slot),
        slogan: mnnText(slot.slogan),
        slot: slot
      };
    });
  }

  function mnnWinnerRow(state, election, rows) {
    var winnerId = election.winnerId ||
      (election.countResult && election.countResult.winner) || '';
    var found = null;
    (rows || []).forEach(function (row) {
      if (winnerId && row.id === winnerId) found = row;
    });
    if (found) return found;
    if (election.formation && election.formation.presidentId) {
      (rows || []).forEach(function (row) {
        if (row.id === election.formation.presidentId) found = row;
      });
      if (found) return found;
    }
    return null;
  }

  function mnnWinnerName(election, winnerRow) {
    return mnnText(election.winnerName) ||
      (winnerRow ? winnerRow.name : '') ||
      (election.formation
        ? mnnText(election.formation.presidentName) : '') ||
      'The winner';
  }

  function mnnElectorateSize(item, cast) {
    var snapshot = item && item.electorateSnapshot;
    if (snapshot && typeof snapshot.size === 'number' &&
        snapshot.size > 0) {
      return Math.max(cast, Math.floor(snapshot.size));
    }
    return null;
  }

  /* Two-candidate-preferred figures. Recorded figures stand.
     Older counts that stopped at a majority carry none, so the
     final two is reconstructed from the stored ballots only
     when they reproduce the recorded formal total, first
     preferences and winner exactly. Otherwise no figures are
     shown rather than figures that may not belong to the count. */
  function mnnResultWithTcp(state, election) {
    var result = election && election.countResult;
    if (!result) return null;
    if (result.tcp && Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      return result;
    }
    var rows = mnnCandidateRows(state, election);
    var candidateIds = rows.map(function (row) { return row.id; })
      .filter(Boolean);
    if (candidateIds.length < 2 || !(mnnNumber(result.formal) > 0) ||
        !core.countPreferential || !core.isFormalBallot) {
      return result;
    }
    var snapshot = election.electorateSnapshot;
    var voterIds = snapshot && Array.isArray(snapshot.voterIds)
      ? snapshot.voterIds : Object.keys(election.votes || {});
    var ballots = voterIds.map(function (voterId) {
      return (election.votes || {})[voterId];
    }).filter(function (ballot) { return Array.isArray(ballot); });
    var formalBallots = ballots.filter(function (ballot) {
      return core.isFormalBallot(ballot, candidateIds);
    });
    if (formalBallots.length !== mnnNumber(result.formal)) {
      return result;
    }
    var recordedFirst = result.rounds && result.rounds[0] &&
      result.rounds[0].counts;
    if (recordedFirst) {
      var firstPrefs = {};
      candidateIds.forEach(function (id) { firstPrefs[id] = 0; });
      formalBallots.forEach(function (ballot) {
        firstPrefs[ballot[0]] += 1;
      });
      var matches = candidateIds.every(function (id) {
        return (recordedFirst[id] || 0) === firstPrefs[id];
      });
      if (!matches) return result;
    }
    var key = 'lot|' + candidateIds.join(',') + '|' +
      formalBallots.map(function (ballot) {
        return ballot.join('>');
      }).join(';');
    var draw = 0;
    var recount = core.countPreferential(
      formalBallots, candidateIds, {}, null, {
        eliminationTieByLot: true,
        randomFn: function () {
          draw += 1;
          return core.seededRandom
            ? core.seededRandom(key + '|' + draw) : Math.random();
        }
      });
    var copy = {};
    Object.keys(result).forEach(function (name) {
      copy[name] = result[name];
    });
    if (recount.tcp && recount.winner === result.winner) {
      copy.tcp = recount.tcp;
      copy.tcpComputed = true;
      return copy;
    }
    if (recount.status === 'tie' && recount.tie &&
        recount.tie.final &&
        recount.tie.candidates.indexOf(result.winner) !== -1) {
      copy.tcp = {
        candidates: recount.tie.candidates.slice(),
        counts: Object.assign({}, recount.tie.counts)
      };
      copy.tcpComputed = true;
      return copy;
    }
    return result;
  }

  function mnnScrubNote(note, rows) {
    var text = String(note || '');
    (rows || []).forEach(function (row) {
      if (row.id && text.indexOf(row.id) !== -1) {
        text = text.split(row.id).join(row.name);
      }
    });
    return text;
  }

  function mnnPolicyKind(election) {
    if (domain.electionPolicyKind) {
      return domain.electionPolicyKind(election);
    }
    var title = String((election && election.winnerTitle) || '')
      .trim().toLowerCase();
    return election && election.kind !== 'cabinet' && title === 'mayor'
      ? 'mayoral' : 'presidential';
  }

  function mnnPolicyKindLabel(kind) {
    return kind === 'mayoral' ? 'Mayoral policy'
      : kind === 'key' ? 'Key policy' : 'Presidential policy';
  }

  /* The policy recorded for this election kind on a snapshot.
     A mayoral snapshot never borrows the Presidential Policy,
     and a counted legacy Mayor policy stays labelled Key policy.
     No fallback to the current party record: a counted story
     stays as counted. */
  function mnnSnapshotPolicy(snapshot, election) {
    if (!snapshot) return { text: '', kind: mnnPolicyKind(election) };
    var kind = mnnPolicyKind(election);
    var field = kind === 'mayoral' ? 'mayoralPolicy' : 'presidentialPolicy';
    if (typeof snapshot[field] === 'string' ||
        snapshot.policyKind === 'presidential' ||
        snapshot.policyKind === 'mayoral') {
      var text = typeof snapshot[field] === 'string'
        ? snapshot[field]
        : (kind === 'presidential' &&
            typeof snapshot.policy === 'string' ? snapshot.policy : '');
      return { text: mnnText(text), kind: kind };
    }
    if (typeof snapshot.policy === 'string' && snapshot.policy) {
      return {
        text: mnnText(snapshot.policy),
        kind: kind === 'mayoral' ? 'key' : 'presidential'
      };
    }
    return { text: '', kind: kind };
  }

  function mnnWinningSnapshot(election, winnerRow) {
    if (mnnIsCabinet(election) && election.formation) {
      var governing = election.formation.governingParties || [];
      var found = null;
      governing.forEach(function (party) {
        if (party.key === election.formation.presidentPartyKey) {
          found = party;
        }
      });
      if (found) return found;
    }
    return winnerRow ? winnerRow.slot : null;
  }

  /* Policy tracker, read-only in MNN. The tracked policy is the
     winning snapshot policy for this election; the status is
     the recorded tracker status when it matches that policy
     and winner, otherwise Not started. Updating the status
     stays in the tool, so MNN offers no controls for it. */
  function mnnPolicyTracker(state, election, winnerRow) {
    var snapshot = mnnWinningSnapshot(election, winnerRow);
    if (!snapshot || snapshot.isIndependent ||
        mnnIsIndependentSlot(snapshot)) {
      return null;
    }
    var policy = mnnSnapshotPolicy(snapshot, election);
    var tracker = election.policyTracker &&
      typeof election.policyTracker === 'object'
      ? election.policyTracker : null;
    var winnerId = election.winnerId ||
      (election.formation && election.formation.presidentId) || '';
    var matches = !!(tracker && policy.text &&
      tracker.policy === policy.text &&
      tracker.winnerId === winnerId);
    if (!policy.text && !matches) return null;
    var status = matches && MNN_POLICY_STATUSES[tracker.status]
      ? tracker.status : 'not-started';
    return {
      policy: policy.text,
      policyKind: policy.kind,
      policyLabel: mnnPolicyKindLabel(policy.kind),
      partyName: mnnPartyDisplayName(snapshot,
        mnnWinnerName(election, winnerRow)),
      colour: mnnColour(snapshot.colour),
      status: status,
      statusLabel: MNN_POLICY_STATUSES[status],
      recorded: matches,
      updatedAt: matches ? tracker.updatedAt || null : null
    };
  }

  /* Policies for the downloadable results report. Sean asked
     for the policy itself without the tracker, so this model
     carries no status. A formed government shows every
     governing party policy as recorded for the election; a
     coalition partner falls back to its formation snapshot
     only when the counted slot has no policy text. Other
     results show the winning candidate policy. Empty text is
     kept so the report can say no policy was recorded. */
  function mnnReportPolicies(state, election, winnerRow) {
    function slotForGoverning(party) {
      var key = String(party.key || party.partyKey || '');
      var found = null;
      mnnCandidateSlots(election).forEach(function (slot) {
        var slotKey = String(slot.partyId || slot.deletedPartyId || '');
        if (!found && key && slotKey === key) found = slot;
      });
      return found;
    }
    function entry(snapshot, personName) {
      if (!snapshot) return null;
      var policy = mnnSnapshotPolicy(snapshot, election);
      return {
        partyName: mnnPartyDisplayName(snapshot, personName),
        policy: policy.text,
        policyKind: policy.kind,
        policyLabel: mnnPolicyKindLabel(policy.kind),
        colour: mnnColour(snapshot.colour)
      };
    }
    if (mnnIsCabinet(election) && election.formation &&
        Array.isArray(election.formation.governingParties) &&
        election.formation.governingParties.length) {
      var seen = {};
      var policies = [];
      election.formation.governingParties.forEach(function (party) {
        var key = String(party.key || party.partyKey || party.name || '');
        if (key && seen[key]) return;
        if (key) seen[key] = true;
        var slot = slotForGoverning(party);
        var slotPolicy = slot
          ? mnnSnapshotPolicy(slot, election) : null;
        var snapshot = slotPolicy && slotPolicy.text ? slot : party;
        var personName = party.candidateName || party.leaderName ||
          (slot && slot.candidateName) || '';
        var item = entry(snapshot, personName);
        if (item) policies.push(item);
      });
      if (policies.length) return policies;
    }
    var winning = mnnWinningSnapshot(election, winnerRow);
    var single = entry(winning, mnnWinnerName(election, winnerRow));
    return single ? [single] : [];
  }

  function mnnGovernmentRecord(state, election) {
    if (!core.buildGovernmentHistory || !election.formation) {
      return null;
    }
    var record = null;
    core.buildGovernmentHistory(state).forEach(function (entry) {
      if (entry.electionId === election.id) record = entry;
    });
    return record;
  }

  /* The ministry as it stands for this formation: President,
     governing parties, and each announced portfolio with its
     current holder, or Vacant shown small. An ended government
     keeps its last holders, as the record stands. Before
     formation there is no ministry to announce yet. */
  function mnnMinistryModel(state, election, winnerRow) {
    if (!mnnIsCabinet(election)) return null;
    var winnerName = mnnWinnerName(election, winnerRow);
    if (!election.formation) {
      return {
        formed: false,
        presidentName: winnerName,
        presidentTitle: mnnText(election.winnerTitle) || 'President',
        presidentPartyName: winnerRow ? winnerRow.partyName : '',
        colour: winnerRow ? winnerRow.colour : MNN_DEFAULT_COLOUR,
        governingNames: [],
        governingLeaders: [],
        governingLeaderDetails: [],
        governingHeadlineNames: [],
        announcedCabinet: [],
        cabinet: [],
        vacantCount: 0
      };
    }
    var formation = election.formation;
    var record = mnnGovernmentRecord(state, election);
    var presidentHolder = record
      ? (record.president.holder || record.president.lastHolder)
      : null;
    var presidentName = presidentHolder
      ? presidentHolder.holderName
      : mnnText(formation.presidentName) ||
        (formation.presidentId ? winnerName
          : (mnnText(election.winnerTitle) || 'President') +
            ' to be appointed');
    var presidentParty = presidentHolder ? presidentHolder.party : null;
    if (!presidentParty) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) {
          presidentParty = party;
        }
      });
    }
    var governingParties = record
      ? record.governingParties
      : (formation.governingParties || []);
    /* Winning leaders as recorded at the count or formation,
       never whoever leads a party today. The President comes
       from the formation record, a coalition leader from the
       governing snapshot, the counted candidate row for that
       recorded leader, or the announced cabinet. The live
       resident is only a name lookup for a recorded leader id
       in older saves, so a later leadership change cannot
       rewrite the headline. */
    var candidateRows = mnnCandidateRows(state, election);
    var governingLeaderDetails = governingParties.map(
      function (party) {
        var key = String(party.key || party.partyKey || '');
        var isPresidentParty = !!key &&
          key === formation.presidentPartyKey;
        var leaderId = isPresidentParty
          ? (formation.presidentId || party.leaderId || '')
          : (party.leaderId ||
            (key.indexOf('independent:') === 0
              ? key.slice('independent:'.length) : ''));
        var name = isPresidentParty
          ? (mnnText(formation.presidentName) || winnerName)
          : mnnText(party.leaderName);
        if (!name && leaderId) {
          candidateRows.forEach(function (row) {
            if (row.id === leaderId) name = row.name;
          });
        }
        if (!name && leaderId) {
          (formation.cabinet || []).forEach(function (entry) {
            if (entry.ministerId === leaderId) {
              name = mnnText(entry.ministerName);
            }
          });
        }
        if (!name && !leaderId) name = mnnText(party.candidateName);
        var person = leaderId
          ? mnnIslanderById(state, leaderId) : null;
        if (!name && person) name = person.name;
        if (!leaderId && name) {
          candidateRows.forEach(function (row) {
            if (!leaderId && row.name === name &&
                row.partyName ===
                  mnnPartyDisplayName(party, name)) {
              leaderId = row.id;
              person = mnnIslanderById(state, row.id) || person;
            }
          });
        }
        var independent = !!party.isIndependent ||
          key.indexOf('independent:') === 0;
        return {
          name: name,
          person: person || (leaderId
            ? { id: leaderId, name: name } : null),
          personKnown: !!person,
          partyName: mnnPartyDisplayName(party,
            name || party.candidateName || presidentName),
          colour: mnnColour(party.colour),
          logoId: typeof party.logoId === 'number'
            ? party.logoId : null,
          isIndependent: independent,
          isPresident: isPresidentParty
        };
      });
    var governingLeaders = governingLeaderDetails.map(
      function (leader) { return leader.name; });
    var governingNames = governingParties.map(
      function (party, index) {
        return mnnPartyDisplayName(party,
          governingLeaders[index] || party.candidateName ||
            presidentName);
      });
    var governingHeadlineNames = governingNames.map(
      function (name, index) {
        var party = governingParties[index];
        var independent = !!party.isIndependent ||
          String(party.key || '').indexOf('independent:') === 0;
        return independent && governingLeaders[index]
          ? 'Independent' : name;
      });
    var cabinet = (formation.cabinet || []).map(function (announced) {
      var current = null;
      if (record) {
        record.cabinet.forEach(function (entry) {
          if (entry.portfolioId === announced.id) current = entry;
        });
      }
      var holder = current ? current.holder : null;
      var displayHolder = holder ||
        (record && record.endReason && current
          ? current.lastHolder : null);
      if (!record && announced.ministerId) {
        displayHolder = {
          holderId: announced.ministerId,
          holderName: announced.ministerName || '',
          islander: mnnIslanderById(state, announced.ministerId),
          party: null
        };
      }
      var partyName = displayHolder
        ? (displayHolder.party
            ? mnnPartyDisplayName(displayHolder.party,
                displayHolder.holderName)
            : mnnText(announced.ministerPartyName))
        : '';
      return {
        title: mnnText(announced.title) || 'Portfolio',
        ministerName: displayHolder
          ? displayHolder.holderName : '',
        person: displayHolder
          ? (displayHolder.islander ||
              (displayHolder.holderId
                ? { id: displayHolder.holderId,
                    name: displayHolder.holderName } : null))
          : null,
        partyName: partyName,
        colour: mnnColour(displayHolder && displayHolder.party
          ? displayHolder.party.colour : announced.colour),
        logoId: displayHolder && displayHolder.party &&
          typeof displayHolder.party.logoId === 'number'
          ? displayHolder.party.logoId
          : (typeof announced.logoId === 'number'
              ? announced.logoId : null),
        isIndependent: !!(displayHolder && displayHolder.party &&
          displayHolder.party.isIndependent),
        vacant: !displayHolder,
        announcedName: mnnText(announced.ministerName)
      };
    });
    return {
      formed: true,
      presidentName: presidentName,
      presidentTitle: mnnText(election.winnerTitle) || 'President',
      presidentPerson: presidentHolder
        ? (presidentHolder.islander ||
            (presidentHolder.holderId
              ? { id: presidentHolder.holderId,
                  name: presidentHolder.holderName } : null))
        : (formation.presidentId
            ? (mnnIslanderById(state, formation.presidentId) ||
                { id: formation.presidentId, name: presidentName })
            : null),
      presidentPartyName: presidentParty
        ? mnnPartyDisplayName(presidentParty, presidentName)
        : (winnerRow ? winnerRow.partyName : ''),
      presidentLogoId: presidentParty &&
        typeof presidentParty.logoId === 'number'
        ? presidentParty.logoId : null,
      presidentIndependent: !!(presidentParty &&
        presidentParty.isIndependent),
      colour: mnnColour(presidentParty
        ? presidentParty.colour
        : (winnerRow ? winnerRow.colour : '')),
      governingNames: governingNames,
      governingLeaders: governingLeaders,
      governingLeaderDetails: governingLeaderDetails,
      governingHeadlineNames: governingHeadlineNames,
      announcedCabinet: (formation.cabinet || []).map(
        function (announced) {
          var person = announced.ministerId
            ? mnnIslanderById(state, announced.ministerId)
            : null;
          return {
            title: mnnText(announced.title) || 'Portfolio',
            ministerName: mnnText(announced.ministerName),
            person: person || (announced.ministerId
              ? { id: announced.ministerId,
                  name: mnnText(announced.ministerName) }
              : null),
            personKnown: !!person,
            partyName: mnnText(announced.ministerPartyName),
            colour: mnnColour(announced.colour),
            logoId: typeof announced.logoId === 'number'
              ? announced.logoId : null,
            vacant: !announced.ministerId &&
              !mnnText(announced.ministerName)
          };
        }),
      isCoalition: governingNames.length > 1,
      cabinet: cabinet,
      vacantCount: cabinet.filter(function (entry) {
        return entry.vacant;
      }).length,
      ended: !!(record && record.endReason)
    };
  }

  function mnnHeadlineForElection(state, election) {
    var rows = mnnCandidateRows(state, election);
    var winnerRow = mnnWinnerRow(state, election, rows);
    var winnerName = mnnWinnerName(election, winnerRow);
    var title = mnnText(election.winnerTitle) ||
      (mnnIsCabinet(election) ? 'President' : 'Mayor');
    if (mnnIsCabinet(election) && election.formation) {
      var ministry = mnnMinistryModel(state, election, winnerRow);
      var names = ministry.governingHeadlineNames;
      if (names.length) {
        var leaders = ministry.governingLeaders.filter(Boolean);
        var allLeaders = leaders.length ===
          ministry.governingLeaders.length;
        if (!allLeaders) {
          leaders = [mnnText(election.formation.presidentName) ||
            winnerName].filter(Boolean);
        }
        if (leaders.length) {
          return mnnJoinNames(leaders) +
            (leaders.length > 1 ? ' lead ' : ' leads ') +
            mnnJoinNames(names) + ' into government';
        }
        return mnnJoinNames(ministry.governingNames) +
          (names.length > 1 ? ' form government'
            : ' forms government');
      }
    }
    return winnerName + ' elected ' + title;
  }

  function mnnFormatSwing(swing) {
    if (swing === null || swing === undefined) return '';
    var arrow = swing > 0.05 ? '\u25b2 '
      : (swing < -0.05 ? '\u25bc ' : '');
    return arrow + (swing >= 0 ? '+' : '') + swing.toFixed(1) + ' pp';
  }

  /* Electoral swing since the previous comparable counted
     election, from the shared core model main renders. */
  function mnnSwingModel(state, election) {
    if (!core.electoralSwing) return null;
    var data = core.electoralSwing(state, election);
    if (!data) return null;
    return {
      comparable: !!data.comparable,
      note: data.note || '',
      previousName: data.previous ? data.previous.name : '',
      previousDate: data.previous
        ? mnnFormatShortDate(data.previous.countedAt) : '',
      rows: (data.rows || []).map(function (row) {
        return {
          label: row.label,
          colour: mnnColour(row.colour),
          status: row.status,
          valueLabel: row.status === 'new' ? 'New'
            : row.status === 'did-not-stand' ? 'Did not stand'
            : mnnFormatSwing(row.swing) + ' (' +
              row.previousShare.toFixed(1) + '% to ' +
              row.currentShare.toFixed(1) + '%)'
        };
      }),
      tcpLabel: data.tcpSwing
        ? 'Two-candidate-preferred swing: ' +
          data.tcpSwing.map(function (row) {
            return row.label + ' ' + mnnFormatSwing(row.swing);
          }).join(', ') + '.'
        : ''
    };
  }

  /* What happened to a formed government after the
     announcement, same line main shows under the ministry. */
  function mnnGovernmentStatusLine(state, election) {
    if (!election.formation) return '';
    var record = mnnGovernmentRecord(state, election);
    if (!record) return '';
    if (record.endReason === 'dissolved') {
      return 'This government was dissolved on ' +
        mnnFormatShortDate(record.endAt) + '.';
    }
    if (record.endReason === 'superseded') {
      var outcome = domain.governmentEndOutcome
        ? domain.governmentEndOutcome(record) : '';
      if (outcome === 'lost') {
        return 'This government lost the election and left ' +
          'office on ' + mnnFormatShortDate(record.endAt) + '.';
      }
      if (outcome === 'returned') {
        return 'This government was re-elected and formed ' +
          'again on ' + mnnFormatShortDate(record.endAt) + '.';
      }
      return 'This government was replaced by a new ' +
        'government on ' + mnnFormatShortDate(record.endAt) + '.';
    }
    var president = record.president.holder;
    if (!president) {
      return record.president.terms.length === 0
        ? 'Leader to be appointed. Appoint a ' +
          record.leaderTitle + ' from Officials.'
        : 'The ' + record.leaderTitle + ' role is vacant. ' +
          'Appoint a replacement from Officials.';
    }
    if (president.holderId !== election.formation.presidentId) {
      return president.holderName + ' is now ' +
        record.leaderTitle + ', since ' +
        mnnFormatShortDate(president.startedAt) + '.';
    }
    return '';
  }

  /* Where eliminated candidates' first preferences landed
     between the final two, from the stored ballots. */
  function mnnTcpFlow(state, election, rows, tcp) {
    if (!tcp || tcp.rows.length !== 2) return [];
    var ids = rows.map(function (row) { return row.id; });
    var a = tcp.rows[0], b = tcp.rows[1];
    var flow = {};
    ids.forEach(function (id) {
      flow[id] = { a: 0, b: 0, total: 0 };
    });
    Object.keys(election.votes || {}).forEach(function (voterId) {
      var ballot = election.votes[voterId];
      if (!Array.isArray(ballot) || !ballot.length) return;
      if (core.isFormalBallot &&
          !core.isFormalBallot(ballot, ids)) return;
      var entry = flow[ballot[0]];
      if (!entry) return;
      entry.total += 1;
      if (ballot.indexOf(a.id) < ballot.indexOf(b.id)) entry.a += 1;
      else entry.b += 1;
    });
    return rows.filter(function (row) {
      return row.id !== a.id && row.id !== b.id &&
        flow[row.id] && flow[row.id].total > 0;
    }).map(function (row) {
      var entry = flow[row.id];
      return {
        name: row.name, partyName: row.partyName,
        colour: row.colour, total: entry.total,
        toA: entry.a, toB: entry.b,
        aName: a.name, bName: b.name,
        aColour: a.colour, bColour: b.colour,
        aShare: entry.total ? entry.a / entry.total * 100 : 0
      };
    }).sort(function (x, y) { return y.total - x.total; });
  }

  function mnnDisplayName(state, person) {
    if (!person) return '';
    if (domain.historyDisplayName) {
      return domain.historyDisplayName(state, person) ||
        mnnText(person.name);
    }
    return mnnText(person.name);
  }

  /* Eligible voters for a counted election, from the shared
     domain derivation: the electorate snapshot recorded for
     the count, never later arrivals. Ids stay internal to the
     models below and are never rendered. */
  function mnnEligibleVoterIds(election) {
    var ids = domain.eligibleVoterIdsFor
      ? domain.eligibleVoterIdsFor(election)
      : ((election && election.electorateSnapshot &&
          Array.isArray(election.electorateSnapshot.voterIds))
        ? election.electorateSnapshot.voterIds
        : Object.keys((election && election.votes) || {}));
    var clean = [];
    (ids || []).forEach(function (id) {
      if (typeof id === 'string' && id && clean.indexOf(id) === -1) {
        clean.push(id);
      }
    });
    return clean;
  }

  function mnnCandidateRowById(rows, id) {
    var found = null;
    (rows || []).forEach(function (row) {
      if (id && row.id === id) found = row;
    });
    return found;
  }

  function mnnIsFormalBallot(ballot, candidateIds) {
    if (core.isFormalBallot) {
      return core.isFormalBallot(ballot, candidateIds);
    }
    if (!Array.isArray(ballot) ||
        ballot.length !== candidateIds.length) return false;
    var seen = {};
    for (var i = 0; i < ballot.length; i++) {
      if (!ballot[i] || candidateIds.indexOf(ballot[i]) === -1 ||
          seen[ballot[i]]) return false;
      seen[ballot[i]] = true;
    }
    return true;
  }

  /* Ballot insights, ported from the main results page: six
     factual lines picked from a pool built from the real
     count. Both finalists always appear, ballots that
     transferred to the winner are prioritised in the
     remaining slots, and a seed from the election keeps the
     selection the same on every visit. Candidate names come
     from the counted slot snapshots, so a deleted candidate
     keeps their recorded name. */
  var MNN_REACTION_LINES = {
    won: function (name, votes, formal) {
      return name + ' takes the win with ' + votes + ' of ' +
        formal + (formal === 1 ? ' vote.' : ' votes.');
    },
    second: function (name, votes, winName, winVotes) {
      return name + ' finished second, ' + votes +
        (votes === 1 ? ' vote to ' : ' votes to ') + winName +
        (winVotes ? "'s " + winVotes : '') + '.';
    },
    eliminated: function (name, round, votes) {
      return name + ' was eliminated in round ' + round +
        ' with ' + votes + (votes === 1 ? ' vote.' : ' votes.');
    },
    backedWinner: function (voterName, pickName) {
      return voterName + ' backed ' + pickName +
        ' from the start.';
    },
    votedFirst: function (voterName, pickName) {
      return voterName + ' voted for ' + pickName + ' first.';
    },
    transferred: function (voterName, firstName, winnerName,
        runnerName) {
      return 'After ranking ' + firstName + ' first, ' +
        voterName + "'s ballot transferred to " + winnerName +
        ' ahead of ' + runnerName + '.';
    }
  };

  function mnnBallotInsightsModel(state, election, rows, result) {
    if (!election || !result || !(mnnNumber(result.formal) > 0)) {
      return [];
    }
    rows = rows || mnnCandidateRows(state, election);
    var winnerId = result.winner || election.winnerId || '';
    var winnerRow = mnnCandidateRowById(rows, winnerId);
    if (!winnerId || !winnerRow) return [];
    var runnerId = null;
    if (result.tcp && Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      runnerId = result.tcp.candidates[0] === winnerId
        ? result.tcp.candidates[1] : result.tcp.candidates[0];
    }
    var runnerRow = runnerId
      ? mnnCandidateRowById(rows, runnerId) : null;
    var firstCounts = result.rounds && result.rounds[0] &&
      result.rounds[0].counts ? result.rounds[0].counts : {};
    var rounds = Array.isArray(result.rounds) ? result.rounds : [];
    function candidateFinish(id) {
      if (id === winnerId) {
        return { outcome: 'won', votes: result.tcp &&
          result.tcp.counts ? mnnNumber(result.tcp.counts[id])
          : mnnNumber(firstCounts[id]) };
      }
      if (runnerId && id === runnerId) {
        return { outcome: 'second', votes: result.tcp &&
          result.tcp.counts ? mnnNumber(result.tcp.counts[id])
          : mnnNumber(firstCounts[id]) };
      }
      for (var r = 0; r < rounds.length; r++) {
        if (rounds[r].eliminated === id) {
          return { outcome: 'eliminated',
            round: rounds[r].round,
            votes: mnnNumber((rounds[r].counts || {})[id]) };
        }
      }
      return { outcome: 'eliminated', round: rounds.length,
        votes: mnnNumber(firstCounts[id]) };
    }
    var pool = [];
    rows.forEach(function (row) {
      if (!row.id) return;
      var fin = candidateFinish(row.id);
      var line;
      if (fin.outcome === 'won') {
        line = MNN_REACTION_LINES.won(
          row.name, fin.votes, mnnNumber(result.formal));
      } else if (fin.outcome === 'second') {
        line = MNN_REACTION_LINES.second(row.name, fin.votes,
          winnerRow.name, result.tcp && result.tcp.counts
            ? mnnNumber(result.tcp.counts[winnerId]) : 0);
      } else {
        line = MNN_REACTION_LINES.eliminated(
          row.name, fin.round, fin.votes);
      }
      pool.push({
        id: row.id,
        name: row.name,
        person: row.person,
        partyName: row.partyName,
        colour: row.colour,
        logoId: row.logoId,
        isIndependent: row.isIndependent,
        line: line,
        text: line,
        icon: fin.outcome === 'won' ? 'crown'
          : fin.outcome === 'second' ? 'chart' : 'close',
        kind: fin.outcome === 'won' ? 'winner'
          : fin.outcome === 'second' ? 'runner-up' : 'eliminated',
        kindLabel: fin.outcome === 'won' ? 'Winner'
          : fin.outcome === 'second' ? 'Runner-up' : 'Eliminated'
      });
    });
    var candidateIds = rows.map(function (row) { return row.id; })
      .filter(Boolean);
    var eligible = {};
    mnnEligibleVoterIds(election).forEach(function (id) {
      eligible[id] = true;
    });
    ((state && state.islanders) || []).forEach(function (voter) {
      if (!eligible[voter.id]) return;
      if (candidateIds.indexOf(voter.id) !== -1) return;
      var ranking = (election.votes || {})[voter.id];
      if (!Array.isArray(ranking) || !ranking.length) return;
      var pick = mnnCandidateRowById(rows, ranking[0]);
      if (!pick) return;
      var voterName = mnnDisplayName(state, voter);
      var winnerRank = ranking.indexOf(winnerId);
      var runnerRank = runnerId ? ranking.indexOf(runnerId) : -1;
      var transferredToWinner =
        mnnIsFormalBallot(ranking, candidateIds) &&
        pick.id !== winnerId && winnerRank !== -1 &&
        runnerRank !== -1 && winnerRank < runnerRank;
      var line;
      var kind;
      var kindLabel;
      var icon;
      if (transferredToWinner && runnerRow) {
        line = MNN_REACTION_LINES.transferred(
          voterName, pick.name, winnerRow.name, runnerRow.name);
        kind = 'transfer';
        kindLabel = 'Transfer';
        icon = 'chart';
      } else if (pick.id === winnerId) {
        line = MNN_REACTION_LINES.backedWinner(
          voterName, pick.name);
        kind = 'backed-winner';
        kindLabel = 'First preference';
        icon = 'vote';
      } else {
        line = MNN_REACTION_LINES.votedFirst(
          voterName, pick.name);
        kind = 'first-choice';
        kindLabel = 'First preference';
        icon = 'vote';
      }
      pool.push({
        id: voter.id,
        name: voterName,
        person: voter,
        partyName: '',
        colour: '',
        logoId: null,
        isIndependent: true,
        line: line,
        text: line,
        icon: icon,
        kind: kind,
        kindLabel: kindLabel
      });
    });
    /* Keep results repeatable, show both finalists, and
       prioritise actual transfers before filling any
       remaining slots at random, as the main results page
       does with the same seed. */
    var seedStr = election.id + '|' + (election.countedAt || 0);
    var seed = 0;
    for (var si = 0; si < seedStr.length; si++) {
      seed = ((seed * 31) + seedStr.charCodeAt(si)) >>> 0;
    }
    function seededRandom() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function shuffle(arr) {
      for (var sh = arr.length - 1; sh > 0; sh--) {
        var j = Math.floor(seededRandom() * (sh + 1));
        var tmp = arr[sh];
        arr[sh] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }
    var finalists = pool.filter(function (entry) {
      return entry.id === winnerId ||
        (runnerId && entry.id === runnerId);
    });
    var rest = pool.filter(function (entry) {
      return finalists.indexOf(entry) === -1;
    });
    var transfers = shuffle(rest.filter(function (entry) {
      return entry.kind === 'transfer';
    }));
    var others = shuffle(rest.filter(function (entry) {
      return entry.kind !== 'transfer';
    }));
    var shown = finalists.concat(transfers.slice(0, 4));
    shown = shown.concat(
      others.slice(0, Math.max(0, 6 - shown.length)));
    return shown;
  }

  /* Per-voter vote breakdown, read-only in MNN: every
     eligible voter from the counted electorate snapshot,
     their ranking in order with candidate portraits and
     party names from the counted snapshots, and a plain
     label for a formal, incomplete or informal ballot, or
     for no ballot recorded. A voter who has since left the
     island keeps their ranking as a former resident; no raw
     record id is ever shown. There is no editing and no
     rerun here. */
  function mnnVoteBreakdownModel(state, election, rows, result) {
    if (!election || !result) return null;
    rows = rows || mnnCandidateRows(state, election);
    var candidateIds = rows.map(function (row) { return row.id; })
      .filter(Boolean);
    if (!candidateIds.length) return null;
    var formerCount = 0;
    var voters = mnnEligibleVoterIds(election).map(
      function (voterId) {
        var person = mnnIslanderById(state, voterId);
        var raw = (election.votes || {})[voterId];
        var hasBallot = Array.isArray(raw);
        var rankingIds = [];
        var invalidCount = 0;
        (hasBallot ? raw : []).forEach(function (id) {
          if (candidateIds.indexOf(id) !== -1 &&
              rankingIds.indexOf(id) === -1) {
            rankingIds.push(id);
          } else {
            invalidCount += 1;
          }
        });
        var formal = hasBallot &&
          mnnIsFormalBallot(raw, candidateIds);
        var status;
        var statusLabel;
        var statusDetail;
        if (!hasBallot) {
          status = 'no-ballot';
          statusLabel = 'No ballot recorded';
          statusDetail = 'No ballot was recorded for this ' +
            'eligible voter in this count.';
        } else if (formal) {
          status = 'formal';
          statusLabel = 'Formal ballot';
          statusDetail = '';
        } else if (!invalidCount &&
            rankingIds.length < candidateIds.length) {
          status = 'incomplete';
          statusLabel = 'Incomplete ballot, informal';
          statusDetail = 'This ballot ranked ' +
            rankingIds.length + ' of ' + candidateIds.length +
            ' candidates, so it did not count as formal.';
        } else {
          status = 'informal';
          statusLabel = 'Informal ballot';
          statusDetail = 'This ballot did not count as formal.';
        }
        var name;
        if (person) {
          name = mnnDisplayName(state, person);
        } else {
          formerCount += 1;
          name = 'Former resident ' + formerCount;
        }
        return {
          id: voterId,
          name: name,
          person: person || null,
          formerResident: !person,
          status: status,
          statusLabel: statusLabel,
          statusDetail: statusDetail,
          formal: formal,
          complete: rankingIds.length === candidateIds.length &&
            !invalidCount,
          rankedCount: rankingIds.length,
          candidateCount: candidateIds.length,
          ranking: rankingIds.map(function (id, index) {
            var row = mnnCandidateRowById(rows, id);
            return {
              rank: index + 1,
              candidateId: id,
              name: row.name,
              person: row.person,
              partyName: row.partyName,
              colour: row.colour,
              logoId: row.logoId,
              isIndependent: row.isIndependent
            };
          }),
          unranked: rows.filter(function (row) {
            return row.id && rankingIds.indexOf(row.id) === -1;
          }).map(function (row) {
            return {
              candidateId: row.id,
              name: row.name,
              person: row.person,
              partyName: row.partyName,
              colour: row.colour,
              logoId: row.logoId,
              isIndependent: row.isIndependent
            };
          })
        };
      });
    /* Alphabetical, as the main vote breakdown lists voters,
       with former residents after current residents. */
    voters.sort(function (a, b) {
      if (a.formerResident !== b.formerResident) {
        return a.formerResident ? 1 : -1;
      }
      return a.name.localeCompare(b.name, 'en-AU',
        { sensitivity: 'base' });
    });
    var formalCount = voters.filter(function (voter) {
      return voter.status === 'formal';
    }).length;
    var incompleteCount = voters.filter(function (voter) {
      return voter.status === 'incomplete';
    }).length;
    var informalCount = voters.filter(function (voter) {
      return voter.status === 'informal' ||
        voter.status === 'incomplete';
    }).length;
    var noBallotCount = voters.filter(function (voter) {
      return voter.status === 'no-ballot';
    }).length;
    return {
      eligibleCount: voters.length,
      candidateCount: candidateIds.length,
      formalCount: formalCount,
      informalCount: informalCount,
      incompleteCount: incompleteCount,
      noBallotCount: noBallotCount,
      stale: !!election.resultStale,
      voters: voters
    };
  }


  /* Government cover art model. Every identity comes from
     the formation snapshot: winning leaders, governing party
     colours and emblems, and the cabinet as announced. The
     island flag is the current masthead flag. A deleted
     resident keeps their recorded name with an initial disc
     in the render, never a newly invented portrait. */
  function mnnGovernmentCover(state, election, ministry) {
    if (!ministry || !ministry.formed) return null;
    var leaders = (ministry.governingLeaderDetails || [])
      .filter(function (leader) { return !!leader.name; });
    if (!leaders.length && ministry.presidentName) {
      leaders = [{
        name: ministry.presidentName,
        person: ministry.presidentPerson,
        personKnown: !!(ministry.presidentPerson &&
          ministry.presidentPerson.miiShareUrl !== undefined),
        partyName: ministry.presidentPartyName,
        colour: ministry.colour,
        logoId: ministry.presidentLogoId,
        isIndependent: ministry.presidentIndependent,
        isPresident: true
      }];
    }
    if (!leaders.length) return null;
    var cabinet = (ministry.announcedCabinet || [])
      .filter(function (entry) { return !entry.vacant; });
    return {
      kind: 'government',
      leaders: leaders,
      cabinet: cabinet,
      cabinetCount: (ministry.announcedCabinet || []).length,
      electionName: mnnText(election.name) || 'Election',
      dateLabel: mnnFormatShortDate(
        election.formation && election.formation.formedAt
          ? election.formation.formedAt : election.countedAt),
      islandName: mnnIslandName(state),
      flagIndex: identity.islandFlagIndex
        ? identity.islandFlagIndex(state) : 0,
      caption: mnnJoinNames(leaders.map(function (leader) {
        return leader.name;
      })) + (leaders.length > 1 ? ' lead ' : ' leads ') +
        mnnJoinNames(
        ministry.governingHeadlineNames) +
        ' into government' +
        (cabinet.length
          ? ', with ' + cabinet.length + ' announced ' +
            (cabinet.length === 1 ? 'minister' : 'ministers') +
            ' in the cabinet strip.'
          : '.')
    };
  }


  /* Mayor and other single-office cover: same plate as a
     government cover, winner face and party icon only, no
     cabinet strip. Identity is the counted slot snapshot,
     so a deleted winner keeps their recorded name with an
     initial disc. */
  function mnnSingleCover(state, election, winnerRow, winnerName,
      title) {
    if (!winnerName) return null;
    var leader = {
      name: winnerName,
      person: winnerRow ? winnerRow.person : null,
      personKnown: !!(winnerRow && winnerRow.personKnown),
      partyName: winnerRow ? winnerRow.partyName : '',
      colour: winnerRow ? winnerRow.colour : MNN_DEFAULT_COLOUR,
      logoId: winnerRow ? winnerRow.logoId : null,
      isIndependent: winnerRow ? winnerRow.isIndependent : true
    };
    return {
      kind: 'single',
      leaders: [leader],
      cabinet: [],
      cabinetCount: 0,
      electionName: mnnText(election.name) || 'Election',
      dateLabel: mnnFormatShortDate(election.countedAt),
      islandName: mnnIslandName(state),
      flagIndex: identity.islandFlagIndex
        ? identity.islandFlagIndex(state) : 0,
      caption: winnerName + ' elected ' + title +
        (leader.partyName
          ? (leader.isIndependent
              ? ' as ' + leader.partyName
              : ' for ' + leader.partyName)
          : '') + '.'
    };
  }

  /* Referendum cover: outcome plate in the same system,
     recorded Yes and No shares only, no invented people.
     A tie stays neutral and says Yes needed more than
     half, matching the counted outcome rule. */
  function mnnReferendumCover(state, ref, figures) {
    var caption = figures.outcome === 'tied'
      ? 'Tied at ' + figures.yes + ' Yes votes and ' +
        figures.no + ' No votes. Yes needs more than 50% ' +
        'to pass, so the motion does not pass.'
      : (figures.outcome === 'yes' ? 'Yes wins' : 'No wins') +
        ', ' + (figures.outcome === 'yes'
          ? figures.yes + ' Yes votes (' +
            figures.yesShareLabel + ') to ' + figures.no +
            ' No votes (' + figures.noShareLabel + ').'
          : figures.no + ' No votes (' +
            figures.noShareLabel + ') to ' + figures.yes +
            ' Yes votes (' + figures.yesShareLabel + ').');
    return {
      kind: 'referendum',
      leaders: [],
      cabinet: [],
      cabinetCount: 0,
      electionName: 'Referendum',
      dateLabel: mnnFormatShortDate(ref.countedAt),
      islandName: mnnIslandName(state),
      flagIndex: identity.islandFlagIndex
        ? identity.islandFlagIndex(state) : 0,
      outcome: figures.outcome,
      yes: figures.yes, no: figures.no, total: figures.total,
      yesShare: figures.yesShare, noShare: figures.noShare,
      yesShareLabel: figures.yesShareLabel,
      noShareLabel: figures.noShareLabel,
      caption: caption
    };
  }

  function mnnElectionModel(state, election) {
    var rows = mnnCandidateRows(state, election);
    var winnerRow = mnnWinnerRow(state, election, rows);
    var winnerName = mnnWinnerName(election, winnerRow);
    var title = mnnText(election.winnerTitle) ||
      (mnnIsCabinet(election) ? 'President' : 'Mayor');
    var result = mnnResultWithTcp(state, election);
    var formal = result ? mnnNumber(result.formal) : 0;
    var informal = result ? mnnNumber(result.informal) : 0;
    var cast = formal + informal;
    var electorate = result ? mnnElectorateSize(election, cast) : null;
    var firstCounts = result && result.rounds && result.rounds[0] &&
      result.rounds[0].counts ? result.rounds[0].counts : {};
    var firstPreferences = rows.map(function (row) {
      var votes = mnnNumber(firstCounts[row.id]);
      return {
        id: row.id, name: row.name, person: row.person,
        partyName: row.partyName, colour: row.colour,
        logoId: row.logoId, isIndependent: row.isIndependent,
        votes: votes, share: mnnPercent(votes, formal),
        shareLabel: mnnPercentLabel(votes, formal),
        elected: !!winnerRow && row.id === winnerRow.id
      };
    }).sort(function (a, b) { return b.votes - a.votes; });
    var tcp = null;
    if (result && result.tcp &&
        Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      var tcpRows = result.tcp.candidates.map(function (id) {
        var row = null;
        rows.forEach(function (candidate) {
          if (candidate.id === id) row = candidate;
        });
        return {
          id: id,
          name: row ? row.name : 'Candidate',
          person: row ? row.person : null,
          partyName: row ? row.partyName : '',
          colour: row ? row.colour : MNN_DEFAULT_COLOUR,
          logoId: row ? row.logoId : null,
          isIndependent: row ? row.isIndependent : true,
          votes: mnnNumber(result.tcp.counts[id])
        };
      });
      var tcpTotal = tcpRows[0].votes + tcpRows[1].votes;
      tcpRows.forEach(function (row) {
        row.share = mnnPercent(row.votes, tcpTotal);
        row.shareLabel = mnnPercentLabel(row.votes, tcpTotal);
      });
      tcpRows.sort(function (a, b) { return b.votes - a.votes; });
      tcp = {
        rows: tcpRows, total: tcpTotal,
        computed: !!result.tcpComputed
      };
    }
    var rounds = result && Array.isArray(result.rounds)
      ? result.rounds.map(function (round) {
          var eliminated = null;
          rows.forEach(function (row) {
            if (row.id === round.eliminated) eliminated = row;
          });
          return {
            round: round.round,
            counts: firstPreferences.map(function (candidate) {
              var remaining = !Array.isArray(round.remaining) ||
                round.remaining.indexOf(candidate.id) !== -1;
              return {
                id: candidate.id, name: candidate.name,
                votes: remaining
                  ? mnnNumber((round.counts || {})[candidate.id])
                  : null
              };
            }),
            eliminatedName: eliminated ? eliminated.name : '',
            eliminatedId: round.eliminated || '',
            winner: !!round.winner,
            winnerId: round.winner || '',
            majorityName: round.majority
              ? (rows.filter(function (row) {
                  return row.id === round.majority;
                })[0] || {}).name || '' : ''
          };
        }) : [];
    var ministry = mnnMinistryModel(state, election, winnerRow);
    var tracker = mnnPolicyTracker(state, election, winnerRow);
    var policies = mnnReportPolicies(state, election, winnerRow);
    var winningSnapshot = mnnWinningSnapshot(election, winnerRow);
    var model = {
      kind: 'election',
      id: election.id,
      href: mnnElectionHref(election),
      name: mnnText(election.name) || 'Election',
      kicker: mnnIsCabinet(election)
        ? (election.formation ? 'New government' : 'President-elect')
        : title + ' election result',
      headline: mnnHeadlineForElection(state, election),
      winnerName: winnerName,
      winnerTitle: title,
      winnerPartyName: winnerRow ? winnerRow.partyName : '',
      winnerColour: winnerRow ? winnerRow.colour : MNN_DEFAULT_COLOUR,
      winnerPerson: winnerRow ? winnerRow.person : null,
      winnerLogoId: winnerRow ? winnerRow.logoId : null,
      winnerIndependent: winnerRow ? winnerRow.isIndependent : true,
      slogan: winningSnapshot ? mnnText(winningSnapshot.slogan) : '',
      byline: mnnByline(election),
      reporterName: mnnReporterName(election),
      dateline: mnnDateline(state, election),
      countedAt: election.countedAt || null,
      dateLabel: mnnFormatShortDate(election.countedAt),
      isCabinet: mnnIsCabinet(election),
      formed: !!election.formation,
      converted: !!election.convertedFromSeats,
      candidates: rows,
      firstPreferences: firstPreferences,
      tcp: tcp,
      rounds: rounds,
      notes: result && Array.isArray(result.notes)
        ? result.notes.map(function (note) {
            return mnnScrubNote(note, rows);
          }) : [],
      formal: formal,
      informal: informal,
      cast: cast,
      electorate: electorate,
      turnoutLabel: electorate
        ? mnnPercentLabel(cast, electorate) : '',
      hasCount: !!result && formal > 0,
      ministry: ministry,
      cover: mnnGovernmentCover(state, election, ministry) ||
        mnnSingleCover(state, election, winnerRow, winnerName,
          title),
      governmentStatus: mnnGovernmentStatusLine(state, election),
      swing: mnnSwingModel(state, election),
      tcpFlow: mnnTcpFlow(state, election, rows, tcp),
      ballotInsights: mnnBallotInsightsModel(
        state, election, rows, result),
      voteBreakdown: result && formal > 0
        ? mnnVoteBreakdownModel(state, election, rows, result)
        : null,
      stale: !!election.resultStale,
      tracker: tracker,
      policies: policies,
      lineupComplete: rows.length >= 2 && rows.every(function (row) {
        return !!row.id;
      }) && !election.convertedFromSeats
    };
    model.lede = mnnLedeForElection(state, election, model);
    return model;
  }

  function mnnLedeForElection(state, election, model) {
    model = model || mnnElectionModel(state, election);
    var island = mnnIslandName(state);
    if (model.converted && !model.hasCount) {
      return 'The government from ' + model.name +
        ' was converted from the seat results. The seat winners ' +
        'became the cabinet, with portfolios named from their ' +
        'seats, so the government carried on without a new vote.';
    }
    var opening = model.winnerName + ' has been elected ' +
      model.winnerTitle + ' of ' + island +
      (model.winnerPartyName
        ? ' for ' + model.winnerPartyName : '') +
      ' in ' + model.name + '.';
    var figures = [];
    if (model.hasCount) {
      var winnerFirst = null;
      model.firstPreferences.forEach(function (row) {
        if (row.elected) winnerFirst = row;
      });
      if (winnerFirst) {
        figures.push(winnerFirst.votes + ' first preferences (' +
          winnerFirst.shareLabel + ' of ' + model.formal +
          ' formal votes)');
      }
      if (model.tcp && model.tcp.rows.length === 2) {
        var first = model.tcp.rows[0];
        var second = model.tcp.rows[1];
        figures.push('a two-candidate-preferred result of ' +
          first.votes + ' votes to ' + second.votes +
          ' against ' + second.name + ' (' + first.shareLabel +
          ' to ' + second.shareLabel + ')');
      }
      if (model.electorate) {
        figures.push(model.cast + ' of ' + model.electorate +
          ' ballots cast, a turnout of ' + model.turnoutLabel);
      }
    }
    var lede = opening;
    if (figures.length) {
      lede += ' The count recorded ' + mnnJoinNames(figures) + '.';
    }
    if (model.isCabinet && !model.formed) {
      lede += ' The government is still to be formed, and the ' +
        'cabinet is to be announced.';
    } else if (model.isCabinet && model.ministry) {
      var leaders = model.ministry.governingLeaders.filter(Boolean);
      if (leaders.length !==
          model.ministry.governingLeaders.length) {
        leaders = [model.winnerName].filter(Boolean);
      }
      lede += ' ' + (leaders.length
        ? mnnJoinNames(leaders) +
          (leaders.length > 1 ? ' lead ' : ' leads ') +
          mnnJoinNames(model.ministry.governingHeadlineNames) +
          ' into government'
        : mnnJoinNames(model.ministry.governingNames) +
          (model.ministry.governingNames.length > 1
            ? ' form the government' : ' forms the government')) +
        ', with a cabinet of ' + model.ministry.cabinet.length +
        (model.ministry.cabinet.length === 1
          ? ' portfolio.' : ' portfolios.');
    }
    return lede;
  }

  function mnnReferendumOutcome(ref) {
    if (core.referendumOutcome) return core.referendumOutcome(ref.result);
    if (ref.result.yes > ref.result.no) return 'yes';
    if (ref.result.no > ref.result.yes) return 'no';
    return 'tied';
  }

  function mnnReferendumModel(state, ref) {
    var yes = mnnNumber(ref.result.yes);
    var no = mnnNumber(ref.result.no);
    var total = yes + no;
    var outcome = mnnReferendumOutcome(ref);
    var outcomeLabel = core.referendumOutcomeLabel
      ? core.referendumOutcomeLabel(outcome)
      : (outcome === 'yes' ? 'Yes wins'
          : outcome === 'no' ? 'No wins' : 'Tied - no majority');
    var electorate = mnnElectorateSize(ref, total);
    var question = mnnText(ref.question) || 'Referendum';
    var partyBreakdown = Array.isArray(ref.partyBreakdown)
      ? ref.partyBreakdown.map(function (row) {
          var rowYes = mnnNumber(row.yes);
          var rowNo = mnnNumber(row.no);
          return {
            name: mnnText(row.name) ||
              (row.partyId ? 'Unnamed party' : 'Independent'),
            colour: row.partyId ? mnnColour(row.colour) : '',
            logoId: typeof row.logoId === 'number' ? row.logoId : null,
            stance: row.stance === 'yes' || row.stance === 'no'
              ? row.stance : 'maybe',
            yes: rowYes, no: rowNo,
            yesShare: mnnPercent(rowYes, rowYes + rowNo)
          };
        }) : null;
    var ideologyBreakdown = Array.isArray(ref.ideologyBreakdown) &&
      ref.ideologyBreakdown.length
      ? ref.ideologyBreakdown.map(function (row) {
          var rowYes = mnnNumber(row.yes);
          var rowNo = mnnNumber(row.no);
          return {
            ideology: row.ideology,
            label: core.ideologyLabel
              ? core.ideologyLabel(row.ideology) : '',
            stance: row.stance === 'yes' || row.stance === 'no'
              ? row.stance : 'maybe',
            yes: rowYes, no: rowNo,
            yesShare: mnnPercent(rowYes, rowYes + rowNo)
          };
        }).filter(function (row) { return !!row.label; }) : null;
    var lede = outcome === 'yes'
      ? 'The motion passes. Yes recorded ' + yes + ' votes (' +
        mnnPercentLabel(yes, total) + ') against ' + no +
        (no === 1 ? ' No vote (' : ' No votes (') + mnnPercentLabel(no, total) + ').'
      : outcome === 'no'
        ? 'The motion does not pass. No recorded ' + no +
          (no === 1 ? ' vote (' : ' votes (') + mnnPercentLabel(no, total) +
          ') against ' + yes + (yes === 1 ? ' Yes vote (' : ' Yes votes (') +
          mnnPercentLabel(yes, total) + ').'
        : 'The vote is tied at ' + yes + ' Yes votes and ' + no +
          ' No votes. Yes needs more than 50% to pass, so ' +
          'exactly 50% is not enough.';
    if (electorate) {
      lede += ' ' + total + ' of ' + electorate +
        ' ballots were cast, a turnout of ' +
        mnnPercentLabel(total, electorate) + '.';
    }
    return {
      kind: 'referendum',
      cover: mnnReferendumCover(state, ref, {
        outcome: outcome, yes: yes, no: no, total: total,
        yesShare: mnnPercent(yes, total),
        noShare: mnnPercent(no, total),
        yesShareLabel: mnnPercentLabel(yes, total),
        noShareLabel: mnnPercentLabel(no, total)
      }),
      id: ref.id,
      href: mnnReferendumHref(ref),
      question: question,
      kicker: 'Referendum result',
      headline: question,
      outcome: outcome,
      outcomeLabel: outcomeLabel,
      lede: lede,
      byline: mnnByline(ref),
      reporterName: mnnReporterName(ref),
      dateline: mnnDateline(state, ref),
      countedAt: ref.countedAt || null,
      dateLabel: mnnFormatShortDate(ref.countedAt),
      yes: yes, no: no, total: total,
      yesShare: mnnPercent(yes, total),
      noShare: mnnPercent(no, total),
      yesShareLabel: mnnPercentLabel(yes, total),
      noShareLabel: mnnPercentLabel(no, total),
      electorate: electorate,
      turnoutLabel: electorate
        ? mnnPercentLabel(total, electorate) : '',
      partyBreakdown: partyBreakdown,
      ideologyBreakdown: ideologyBreakdown
    };
  }

  function mnnAppointmentHref(story) {
    return '#/appointment/' + encodeURIComponent(story.id);
  }

  /* Appointment article model. The domain story is already a
     publication snapshot (or a retroactive editorial
     derivation); MNN only presents it. The cover reuses the
     Mayor/single-office plate: face, party icon, party-colour
     band, flag and date, no name plates. A dissolution cover
     carries the governing leaders from the recorded snapshot;
     an ended role carries its last holder. */
  function mnnAppointmentModel(state, story) {
    var leaders = (story.coverLeaders || []).map(function (leader) {
      var person = leader.personId
        ? mnnIslanderById(state, leader.personId) : null;
      return {
        name: leader.name || story.personName || '',
        person: person,
        personKnown: !!person,
        partyName: leader.partyName || '',
        colour: mnnColour(leader.colour),
        logoId: typeof leader.logoId === 'number'
          ? leader.logoId : null,
        isIndependent: !!leader.isIndependent
      };
    }).filter(function (leader) { return leader.name; });
    if (!leaders.length && story.personName) {
      leaders = [{
        name: story.personName,
        person: story.personId
          ? mnnIslanderById(state, story.personId) : null,
        personKnown: !!(story.personId &&
          mnnIslanderById(state, story.personId)),
        partyName: story.party ? story.party.name : '',
        colour: mnnColour(story.party && story.party.colour),
        logoId: story.party && typeof story.party.logoId === 'number'
          ? story.party.logoId : null,
        isIndependent: !!(story.party && story.party.isIndependent)
      }];
    }
    var cover = leaders.length ? {
      kind: 'single',
      leaders: leaders,
      cabinet: [],
      cabinetCount: 0,
      electionName: story.kicker,
      dateLabel: mnnFormatShortDate(story.at),
      islandName: story.islandName || mnnIslandName(state),
      flagIndex: typeof story.flagIndex === 'number'
        ? story.flagIndex
        : (identity.islandFlagIndex
          ? identity.islandFlagIndex(state) : 0),
      caption: story.headline + '. ' + story.summary
    } : null;
    return {
      kind: 'appointment',
      storyKind: story.kind,
      id: story.id,
      href: mnnAppointmentHref(story),
      kicker: story.kicker,
      headline: story.headline,
      lede: story.summary,
      summary: story.summary,
      body: story.body || [story.summary],
      appointer: story.appointer || null,
      appointedBy: story.appointedBy || '',
      title: story.title,
      personId: story.personId,
      personName: story.personName,
      partyName: story.party ? story.party.name : '',
      winnerColour: mnnColour(story.party && story.party.colour),
      byline: story.byline,
      reporterId: story.reporterId || '',
      reporterName: story.reporterName || '',
      editorial: !!story.editorial,
      retroactive: !!story.retroactive,
      dateline: (story.islandName || mnnIslandName(state)) +
        (mnnFormatDate(story.at)
          ? ', ' + mnnFormatDate(story.at) : ''),
      countedAt: story.at,
      at: story.at,
      dateLabel: mnnFormatShortDate(story.at),
      cover: cover,
      leaders: leaders,
      story: story
    };
  }

  function mnnAppointmentStories(state) {
    if (!domain.appointmentStories) return [];
    return domain.appointmentStories(state);
  }

  function mnnStoryCard(state, kind, item) {
    if (kind === 'appointment') {
      var appointment = mnnAppointmentModel(state, item);
      return {
        kind: kind, id: item.id, href: appointment.href,
        kicker: appointment.kicker,
        headline: appointment.headline,
        summary: appointment.summary,
        appointedBy: appointment.appointedBy || '',
        dateLabel: appointment.dateLabel,
        countedAt: appointment.at,
        colour: appointment.winnerColour,
        cover: appointment.cover,
        person: appointment.leaders.length
          ? appointment.leaders[0].person : null,
        logoId: appointment.leaders.length
          ? appointment.leaders[0].logoId : null,
        isIndependent: appointment.leaders.length
          ? appointment.leaders[0].isIndependent : true
      };
    }
    if (kind === 'election') {
      var election = mnnElectionModel(state, item);
      return {
        kind: kind, id: item.id, href: election.href,
        kicker: election.kicker,
        headline: election.headline,
        summary: election.name + ' · ' +
          (election.ministry && election.ministry.formed
            ? mnnJoinNames(election.ministry.governingNames) +
              (election.ministry.governingNames.length > 1
                ? ' form government' : ' forms government')
            : election.winnerName +
              (election.winnerPartyName
                ? ', ' + election.winnerPartyName : '')),
        dateLabel: election.dateLabel,
        countedAt: election.countedAt,
        colour: election.winnerColour,
        cover: election.cover,
        person: election.winnerPerson,
        logoId: election.winnerLogoId,
        isIndependent: election.winnerIndependent
      };
    }
    var ref = mnnReferendumModel(state, item);
    return {
      kind: kind, id: item.id, href: ref.href,
      kicker: ref.kicker,
      headline: ref.question,
      summary: ref.outcomeLabel + ' · ' + ref.yes + ' Yes, ' +
        ref.no + ' No',
      dateLabel: ref.dateLabel,
      countedAt: ref.countedAt,
      outcome: ref.outcome,
      colour: ref.outcome === 'yes'
        ? MNN_YES_COLOUR : MNN_NO_COLOUR,
      cover: ref.cover,
      person: null, logoId: null, isIndependent: true
    };
  }

  function mnnCountedStories(state) {
    var elections = mnnSortByOccurrence(
      ((state && state.elections) || []).filter(
        mnnIsCountedElection));
    var referendums = mnnSortByOccurrence(
      ((state && state.referendums) || []).filter(
        mnnIsCountedReferendum));
    var appointments = mnnAppointmentStories(state);
    var stories = elections.map(function (item, index) {
      return { kind: 'election', item: item, sequence: index };
    }).concat(referendums.map(function (item, index) {
      return { kind: 'referendum', item: item, sequence: index };
    })).concat(appointments.map(function (item) {
      return { kind: 'appointment', item: item,
        sequence: item.sequence };
    }));
    /* One chronological story order across every counted
       result. Counted time decides; a legacy result with no
       counted time falls back to its created time. Exact ties
       keep the newer created record first, then the saved
       occurrence order within each kind, so ordering never
       depends on sort stability or array accident. */
    function storyAt(story) {
      return story.kind === 'appointment'
        ? (story.item.at || 0) : mnnOccurrenceAt(story.item);
    }
    stories.sort(function (a, b) {
      var at = storyAt(b) - storyAt(a);
      if (at) return at;
      /* Same moment: an appointment registered as the
         consequence of a count leads it, then elections
         before referendums, as before. */
      if (a.kind === 'appointment' && b.kind === 'appointment') {
        return b.sequence - a.sequence;
      }
      if (a.kind === 'appointment') return -1;
      if (b.kind === 'appointment') return 1;
      return ((b.item.createdAt || 0) - (a.item.createdAt || 0)) ||
        (a.kind === b.kind
          ? a.sequence - b.sequence
          : (a.kind === 'election' ? -1 : 1));
    });
    return { elections: elections, referendums: referendums,
      appointments: appointments, stories: stories };
  }

  /* Front page: the latest counted story leads, whether it is
     a government election, a single-office or Mayor election,
     or a referendum. Every other counted story follows in the
     same chronological order. The lead is not repeated below. */
  function mnnFrontModel(state) {
    var counted = mnnCountedStories(state);
    var leadStory = counted.stories[0] || null;
    var lead = !leadStory ? null
      : leadStory.kind === 'election'
        ? mnnElectionModel(state, leadStory.item)
        : leadStory.kind === 'appointment'
          ? mnnAppointmentModel(state, leadStory.item)
          : mnnReferendumModel(state, leadStory.item);
    var cards = counted.stories.slice(1).map(function (story) {
      return mnnStoryCard(state, story.kind, story.item);
    });
    return {
      islandName: mnnIslandName(state),
      lead: lead,
      cards: cards,
      electionCount: counted.elections.length,
      referendumCount: counted.referendums.length,
      appointmentCount: counted.appointments.length
    };
  }

  function mnnSectionModel(state, kind) {
    var counted = mnnCountedStories(state);
    var items = kind === 'elections' ? counted.elections
      : kind === 'appointments' ? counted.appointments
      : counted.referendums;
    return {
      islandName: mnnIslandName(state),
      kind: kind,
      title: kind === 'elections' ? 'Elections'
        : kind === 'appointments' ? 'Appointments'
        : 'Referendums',
      cards: items.map(function (item) {
        return mnnStoryCard(state,
          kind === 'elections' ? 'election'
            : kind === 'appointments' ? 'appointment'
            : 'referendum', item);
      })
    };
  }

  /* ---------- History museum model ---------- */

  function mnnHistoryDaysLabel(days) {
    if (domain.historyDaysLabel) {
      return domain.historyDaysLabel(days);
    }
    if (days < 1) return 'Under a day';
    return days + (days === 1 ? ' day' : ' days');
  }

  function mnnHistoryDurationDays(start, end, now) {
    if (domain.historyDurationDays) {
      return domain.historyDurationDays(start, end, now);
    }
    var endAt = end || now;
    return Math.max(0, Math.floor((endAt - start) / 86400000));
  }

  function mnnHistoryPerson(state, id, name) {
    var person = id ? mnnIslanderById(state, id) : null;
    if (person) return person;
    return id && name ? { id: id, name: name } : null;
  }

  /* Party identity for a history snapshot. Government and
     cabinet snapshots carry partyName or name; office term
     parties are counted election slots. Both shared domain
     derivations name a specific independent in full. */
  function mnnHistoryParty(state, party, personName, isSlot) {
    var name;
    if (isSlot && domain.slotPartyDisplayName) {
      name = domain.slotPartyDisplayName(state, party, personName);
    } else if (domain.partyDisplayName) {
      name = domain.partyDisplayName(state, party, personName);
    } else {
      name = mnnPartyDisplayName(party, personName);
    }
    return {
      name: name,
      colour: mnnColour(party && party.colour),
      logoId: party && typeof party.logoId === 'number'
        ? party.logoId : null,
      isIndependent: !!(party && (party.isIndependent ||
        String(party.key || party.partyKey || '')
          .indexOf('independent:') === 0 ||
        mnnIsIndependentSlot(party)))
    };
  }

  function mnnHistoryStoryHref(state, electionId) {
    if (!electionId) return '';
    var election = null;
    ((state && state.elections) || []).forEach(function (item) {
      if (item.id === electionId) election = item;
    });
    var counted = domain.historyIsCountedElectionStory
      ? domain.historyIsCountedElectionStory(election)
      : mnnIsCountedElection(election);
    return counted ? mnnElectionHref(election) : '';
  }

  function mnnHistoryTermStatus(term, government) {
    if (domain.governmentTermEndText) {
      return domain.governmentTermEndText(
        term, mnnFormatShortDate);
    }
    return term.endAt
      ? mnnFormatShortDate(term.endAt) : 'Currently in office';
  }

  /* Cabinet roster for one government, shown once in that
     government final timeline exhibit: every portfolio, its
     holder history in order, and vacant portfolios kept
     small. Names and parties come from the formation
     snapshots, so deleted ministers keep their recorded
     names. */
  function mnnHistoryCabinet(state, government) {
    return (government.cabinet || []).map(function (entry) {
      var terms = (entry.terms || []).map(function (term) {
        var party = mnnHistoryParty(
          state, term.party, term.holderName, false);
        return {
          name: term.islander
            ? mnnDisplayName(state, term.islander)
            : term.holderName,
          person: term.islander ||
            mnnHistoryPerson(state, term.holderId,
              term.holderName),
          partyName: party.name,
          colour: party.colour,
          logoId: party.logoId,
          isIndependent: party.isIndependent,
          startedAt: term.startedAt,
          endAt: term.endAt || null,
          dateLabel: mnnFormatShortDate(term.startedAt) +
            ' to ' + (term.endAt
              ? mnnFormatShortDate(term.endAt) : 'present'),
          statusLabel: mnnHistoryTermStatus(term, government),
          viaAppointment: !!term.viaAppointment,
          appointedBy: term.viaAppointment && domain.appointerForTerm
            ? domain.appointerSentence(
                domain.appointerForTerm(state, term)) : '',
          viaTransfer: !!term.viaTransfer
        };
      });
      var shown = entry.holder || entry.lastHolder ||
        (entry.terms && entry.terms.length
          ? entry.terms[entry.terms.length - 1] : null);
      var shownParty = shown
        ? mnnHistoryParty(state, shown.party,
            shown.holderName, false)
        : { name: '', colour: MNN_DEFAULT_COLOUR,
            logoId: null, isIndependent: true };
      return {
        title: entry.displayTitle || entry.title || 'Portfolio',
        vacant: !entry.holder,
        currentName: entry.holder ? entry.holder.holderName : '',
        lastName: shown ? shown.holderName : '',
        person: shown
          ? (shown.islander || mnnHistoryPerson(
              state, shown.holderId, shown.holderName))
          : null,
        partyName: shownParty.name,
        colour: shownParty.colour,
        logoId: shownParty.logoId,
        isIndependent: shownParty.isIndependent,
        terms: terms
      };
    });
  }

  /* The History museum model, composed from the shared
     domain history derivations the tool History renders:
     buildHistoryGlance for governments, office wings,
     glance statistics and timeline entries, plus the
     counted referendums during each term. Nothing is
     recomputed differently here, so the museum and the
     tool cannot disagree about who held office. */
  function mnnHistoryModel(state, now) {
    var nowAt = typeof now === 'number' && isFinite(now)
      ? now : Date.now();
    var glance = domain.buildHistoryGlance
      ? domain.buildHistoryGlance(state, nowAt)
      : {
          officeWings: { allWings: [], wings: [],
            archivedWings: [], totalTerms: 0,
            totalOfficials: 0, firstElected: null,
            hasAppointedTerms: false },
          governments: core.buildGovernmentHistory
            ? core.buildGovernmentHistory(state) : [],
          governmentStats: null,
          officeStats: null,
          timeline: { entries: [], countedReferendums: [] }
        };
    var governments = glance.governments || [];
    var officeWings = glance.officeWings || {};
    var allWings = officeWings.allWings || [];
    var govStats = glance.governmentStats || null;
    var officeStats = glance.officeStats || null;
    var entries = (glance.timeline &&
      glance.timeline.entries) || [];
    var countedRefs = (glance.timeline &&
      glance.timeline.countedReferendums) || [];
    var islandName = mnnIslandName(state);

    /* Current holders gallery: the sitting government leader
       and cabinet, then every filled elected or appointed
       office. Vacant roles are named once, small, instead of
       taking gallery cards. */
    var currentHolders = [];
    var vacantRoles = [];
    var currentGov = null;
    governments.forEach(function (government) {
      if (government.isCurrent) currentGov = government;
    });
    function addHolder(holder) {
      holder.sinceLabel = holder.since
        ? mnnFormatShortDate(holder.since) : '';
      holder.days = holder.since
        ? mnnHistoryDurationDays(holder.since, null, nowAt) : 0;
      holder.daysLabel = mnnHistoryDaysLabel(holder.days);
      holder.href = mnnHistoryStoryHref(
        state, holder.electionId);
      currentHolders.push(holder);
    }
    if (currentGov) {
      var leader = currentGov.president &&
        currentGov.president.holder;
      if (leader) {
        var leaderParty = mnnHistoryParty(
          state, leader.party, leader.holderName, false);
        addHolder({
          kind: 'Government',
          role: currentGov.leaderTitle,
          name: leader.islander
            ? mnnDisplayName(state, leader.islander)
            : leader.holderName,
          person: leader.islander || mnnHistoryPerson(
            state, leader.holderId, leader.holderName),
          partyName: domain.governingPartyNames
            ? mnnJoinNames(domain.governingPartyNames(
                state, currentGov))
            : leaderParty.name,
          colour: leaderParty.colour,
          logoId: leaderParty.logoId,
          isIndependent: leaderParty.isIndependent,
          since: leader.startedAt,
          electionId: currentGov.electionId,
          appointed: !!leader.viaAppointment,
          appointedBy: leader.viaAppointment &&
              domain.appointerForTerm
            ? domain.appointerSentence(
                domain.appointerForTerm(state, leader)) : '',
          statusLabel: 'Current'
        });
      } else {
        vacantRoles.push(currentGov.leaderTitle);
      }
      (currentGov.cabinet || []).forEach(function (entry) {
        var title = entry.displayTitle || entry.title ||
          'Portfolio';
        if (!entry.holder) {
          vacantRoles.push(title);
          return;
        }
        var party = mnnHistoryParty(state, entry.holder.party,
          entry.holder.holderName, false);
        addHolder({
          kind: 'Cabinet',
          role: title,
          name: entry.holder.islander
            ? mnnDisplayName(state, entry.holder.islander)
            : entry.holder.holderName,
          person: entry.holder.islander || mnnHistoryPerson(
            state, entry.holder.holderId,
            entry.holder.holderName),
          partyName: party.name,
          colour: party.colour,
          logoId: party.logoId,
          isIndependent: party.isIndependent,
          since: entry.holder.startedAt,
          electionId: currentGov.electionId,
          appointed: !!entry.holder.viaAppointment,
          appointedBy: entry.holder.viaAppointment &&
              domain.appointerForTerm
            ? domain.appointerSentence(domain.appointerForTerm(
                state, entry.holder)) : '',
          statusLabel: 'Current'
        });
      });
    }
    var officeHolders = [];
    (officeWings.wings || []).forEach(function (wing) {
      (wing.terms || []).forEach(function (term) {
        if (term.endAt) return;
        var person = term.winnerId
          ? mnnIslanderById(state, term.winnerId) : null;
        var party = mnnHistoryParty(
          state, term.party, term.winnerName, true);
        officeHolders.push({
          kind: term.appointed ? 'Appointed office' : 'Office',
          role: wing.title,
          name: person
            ? mnnDisplayName(state, person) : term.winnerName,
          person: person || mnnHistoryPerson(
            state, term.winnerId, term.winnerName),
          partyName: party.name,
          colour: party.colour,
          logoId: party.logoId,
          isIndependent: party.isIndependent,
          since: term.electedAt,
          electionId: term.electionId || '',
          appointed: !!term.appointed,
          appointedBy: term.appointed && domain.appointerForTerm
            ? domain.appointerSentence(
                domain.appointerForTerm(state, term)) : '',
          statusLabel: 'Current'
        });
      });
    });
    officeHolders.sort(function (a, b) {
      return (a.appointed === b.appointed ? 0
          : a.appointed ? 1 : -1) ||
        a.role.localeCompare(b.role) ||
        a.name.localeCompare(b.name);
    });
    officeHolders.forEach(addHolder);

    /* Longest service records. One person holding more than
       one record gets one card with each record listed, not
       a repeated card per record. */
    var longestByPerson = {};
    var longestOrder = [];
    function addLongest(record, label, isSlot) {
      if (!record || !record.name) return;
      var key = record.id || record.name;
      var party = mnnHistoryParty(
        state, record.party, record.name, isSlot);
      if (!longestByPerson[key]) {
        longestByPerson[key] = {
          id: record.id || '',
          name: record.name,
          person: mnnHistoryPerson(
            state, record.id, record.name),
          colour: party.colour,
          records: []
        };
        longestOrder.push(longestByPerson[key]);
      }
      longestByPerson[key].records.push({
        label: label,
        title: record.title || '',
        partyName: party.name,
        colour: party.colour,
        logoId: party.logoId,
        isIndependent: party.isIndependent,
        days: record.days,
        daysLabel: mnnHistoryDaysLabel(record.days),
        terms: record.terms || 1,
        termsLabel: record.terms > 1
          ? 'across ' + record.terms + ' terms' : ''
      });
    }
    if (govStats) {
      addLongest(govStats.longestLeader,
        'Longest-serving leader', false);
    }
    if (officeStats) {
      addLongest(officeStats.longest,
        'Longest-serving office holder', true);
      addLongest(officeStats.longestAppointed,
        'Longest-serving appointed official', true);
    }

    /* Party time bars from the glance statistics: leader
       time, elected office time and appointed office time,
       each top six parties plus Other as the domain slices
       them. */
    function partyTimeChart(title, slices, totalDays, note) {
      if (!slices || !slices.length) return null;
      return {
        title: title,
        note: note || '',
        totalDays: totalDays || 0,
        totalLabel: mnnHistoryDaysLabel(totalDays || 0),
        slices: slices.map(function (slice) {
          return {
            label: slice.label,
            colour: mnnColour(slice.colour),
            logoId: typeof slice.logoId === 'number'
              ? slice.logoId : null,
            days: slice.days,
            daysLabel: mnnHistoryDaysLabel(slice.days),
            pct: typeof slice.pct === 'number' ? slice.pct : 0,
            pctLabel: (typeof slice.pct === 'number'
              ? slice.pct : 0).toFixed(1) + '%',
            share: totalDays > 0
              ? slice.days / totalDays * 100 : 0
          };
        })
      };
    }
    var partyTime = [];
    if (govStats) {
      var leaderChart = partyTimeChart(
        'Leadership time by party',
        govStats.leaderTimeByParty, govStats.totalLeaderDays,
        'Leader time only. Coalition and vacant time are ' +
        'not counted here.');
      if (leaderChart) partyTime.push(leaderChart);
    }
    if (officeStats && officeStats.electedTerms > 0) {
      var electedChart = partyTimeChart(
        'Elected office time by party',
        officeStats.byParty, officeStats.electedDays, '');
      if (electedChart) partyTime.push(electedChart);
    }
    if (officeStats && officeStats.appointedTerms > 0) {
      var appointedChart = partyTimeChart(
        'Appointed office time by party',
        officeStats.appointedByParty,
        officeStats.appointedDays, '');
      if (appointedChart) partyTime.push(appointedChart);
    }

    /* Timeline exhibits, chronological oldest first, from
       the domain timeline entries: government leader
       segments and office terms, appointed and archived
       included. The cabinet roster rides on the final
       segment of each government so every minister appears
       once in the timeline. */
    var governmentByElection = {};
    governments.forEach(function (government) {
      governmentByElection[government.electionId] = government;
    });
    var finalSegmentByElection = {};
    entries.forEach(function (entry, index) {
      if (entry.kind === 'Government' && entry.electionId) {
        finalSegmentByElection[entry.electionId] = index;
      }
    });
    var minStart = entries.length ? Math.min.apply(null,
      entries.map(function (entry) { return entry.start; })) : 0;
    var maxEnd = entries.length ? Math.max.apply(null,
      entries.map(function (entry) {
        return Math.max(entry.end, entry.start);
      }).concat([nowAt])) : nowAt;
    if (maxEnd - minStart < 86400000) {
      maxEnd = minStart + 86400000;
    }
    var span = Math.max(1, maxEnd - minStart);
    function percentAt(time) {
      return Math.max(0, Math.min(100,
        (time - minStart) / span * 100));
    }
    var timeline = entries.map(function (entry, index) {
      var government = entry.electionId
        ? governmentByElection[entry.electionId] : null;
      var isFinalSegment = entry.kind === 'Government' &&
        finalSegmentByElection[entry.electionId] === index;
      var barLeft = percentAt(entry.start);
      var barWidth = Math.max(2,
        percentAt(Math.max(entry.end, entry.start)) - barLeft);
      if (barLeft + barWidth > 100) barLeft = 100 - barWidth;
      /* Tracked policy rides on the final government
         segment and on office terms. The domain timeline
         attaches it to ended terms; a current holder exhibit
         reads the same tracker here so the museum does not
         hide a live policy. A current office taken by
         transfer waits, as in the tool, so one election
         policy is never shown for two holders. */
      var policyInfo = entry.policy || null;
      if (!policyInfo && entry.electionId &&
          domain.historyPolicyInfo &&
          (isFinalSegment ||
            (entry.current && entry.kind !== 'Government' &&
              String(entry.source || '')
                .indexOf('Took office by transfer') !== 0))) {
        policyInfo = domain.historyPolicyInfo(
          state, entry.electionId);
      }
      var refs = domain.referendumsDuringTerm
        ? domain.referendumsDuringTerm(countedRefs, entry.start,
            entry.current ? nowAt : entry.end, entry.personId)
        : [];
      return {
        id: entry.id,
        index: index,
        kind: entry.kind,
        label: entry.label,
        name: entry.personName || entry.label,
        role: entry.role || '',
        sublabel: entry.sublabel || '',
        detail: entry.detail || '',
        source: entry.source || '',
        appointer: entry.appointer || null,
        appointedBy: entry.appointer && domain.appointerSentence
          ? domain.appointerSentence(entry.appointer) : '',
        start: entry.start,
        end: entry.end,
        current: !!entry.current,
        status: entry.status || '',
        archived: !!entry.archived,
        appointed: entry.kind === 'Appointed office',
        vacant: !!entry.vacant,
        colour: mnnColour(entry.colour),
        person: entry.person || mnnHistoryPerson(
          state, entry.personId, entry.personName),
        personName: entry.personName || '',
        electionId: entry.electionId || '',
        termId: entry.termId || '',
        note: entry.termId && domain.officialNoteFor
          ? domain.officialNoteFor(state, entry.termId) : '',
        href: mnnHistoryStoryHref(state, entry.electionId),
        appointmentHref: (function () {
          var found = '';
          mnnAppointmentStories(state).forEach(function (story) {
            if (!found && entry.termId &&
                story.termId === entry.termId &&
                (story.kind === 'appointment' ||
                  story.kind === 'transfer' ||
                  story.kind === 'government-appointment' ||
                  story.kind === 'government-transfer')) {
              found = mnnAppointmentHref(story);
            }
          });
          return found;
        })(),
        dateLabel: mnnFormatShortDate(entry.start) + ' to ' +
          (entry.current
            ? 'present' : mnnFormatShortDate(entry.end)),
        startLabel: mnnFormatShortDate(entry.start),
        endLabel: entry.current
          ? 'Present' : mnnFormatShortDate(entry.end),
        days: mnnHistoryDurationDays(entry.start,
          entry.current ? null : entry.end, nowAt),
        daysLabel: mnnHistoryDaysLabel(
          mnnHistoryDurationDays(entry.start,
            entry.current ? null : entry.end, nowAt)),
        barLeft: barLeft,
        barWidth: barWidth,
        policy: policyInfo ? {
          electionId: policyInfo.electionId,
          status: policyInfo.status,
          updatedAt: policyInfo.updatedAt,
          partyName: policyInfo.partyName,
          policyLabel: policyInfo.policyLabel,
          policy: policyInfo.policy,
          statusLabel: policyInfo.statusLabel,
          colour: mnnColour(policyInfo.colour),
          electionName: policyInfo.electionName
        } : null,
        cabinet: isFinalSegment && government
          ? mnnHistoryCabinet(state, government) : [],
        governmentName: government && domain.governingPartyNames
          ? mnnJoinNames(domain.governingPartyNames(
              state, government))
          : '',
        referendums: refs.map(function (ref) {
          return {
            id: ref.id,
            question: ref.question,
            href: '#/referendum/' +
              encodeURIComponent(ref.id),
            dateLabel: mnnFormatShortDate(ref.countedAt),
            outcome: ref.outcome,
            chip: ref.chip,
            yes: ref.yes,
            no: ref.no,
            holderVote: ref.holderVote,
            holderVoteLabel: entry.personName
              ? (ref.holderVote
                  ? entry.personName + ' voted ' +
                    (ref.holderVote === 'yes' ? 'Yes' : 'No')
                  : entry.personName + ': vote not recorded')
              : ''
          };
        })
      };
    });

    /* Every official across governments and offices, for the
       hero plaque. Office wings alone would miss cabinet
       ministers who never held an elected office. */
    var officials = {};
    allWings.forEach(function (wing) {
      (wing.terms || []).forEach(function (term) {
        officials[term.winnerId || term.winnerName] = true;
      });
    });
    governments.forEach(function (government) {
      var terms = (government.president
        ? government.president.terms : []).slice();
      (government.cabinet || []).forEach(function (entry) {
        terms = terms.concat(entry.terms || []);
      });
      terms.forEach(function (term) {
        officials[term.holderId || term.holderName] = true;
      });
    });
    var officialCount = Object.keys(officials)
      .filter(Boolean).length;
    var firstAt = entries.length ? minStart
      : (officeWings.firstElected || null);
    var empty = !governments.length &&
      !(officeWings.totalTerms > 0);
    var lede;
    if (empty) {
      lede = 'No officials have been elected or appointed ' +
        'yet on ' + islandName + '. Count an election or ' +
        'form a government and its holders will take their ' +
        'place in the museum.';
    } else {
      var recorded = [];
      if (governments.length) {
        recorded.push(governments.length +
          (governments.length === 1
            ? ' government' : ' governments'));
      }
      if (allWings.length) {
        recorded.push(allWings.length +
          (allWings.length === 1 ? ' office' : ' offices'));
      }
      lede = officialCount +
        (officialCount === 1
          ? ' official has' : ' officials have') +
        ' held office on ' + islandName +
        (firstAt
          ? ', beginning on ' + mnnFormatShortDate(firstAt)
          : '') + '. ' +
        (recorded.length
          ? mnnJoinNames(recorded) +
            (recorded.length === 1 &&
              ((governments.length === 1 && !allWings.length) ||
                (allWings.length === 1 && !governments.length))
              ? ' is' : ' are') +
            ' recorded in the exhibits below.'
          : '');
    }
    return {
      kind: 'history',
      islandName: islandName,
      title: 'History',
      lede: lede,
      empty: empty,
      firstAt: firstAt,
      firstLabel: firstAt ? mnnFormatShortDate(firstAt) : '',
      stats: [
        { value: String(governments.length),
          label: governments.length === 1
            ? 'government' : 'governments' },
        { value: String(officialCount),
          label: officialCount === 1
            ? 'official recorded' : 'officials recorded' },
        { value: String(allWings.length),
          label: allWings.length === 1
            ? 'office' : 'offices' },
        { value: String(currentHolders.length),
          label: 'currently in office' },
        { value: String(timeline.length),
          label: timeline.length === 1
            ? 'timeline exhibit' : 'timeline exhibits' }
      ],
      currentHolders: currentHolders,
      vacantRoles: vacantRoles,
      longest: longestOrder,
      partyTime: partyTime,
      timeline: timeline,
      timelineStartLabel: entries.length
        ? mnnFormatShortDate(minStart) : '',
      timelineEndLabel: entries.length
        ? mnnFormatShortDate(maxEnd) : '',
      governments: governments.slice().reverse().map(
        function (government) {
          return {
            electionId: government.electionId,
            electionName: government.electionName,
            governingNames: domain.governingPartyNames
              ? domain.governingPartyNames(state, government)
              : [],
            leaderTitle: government.leaderTitle,
            formedAt: government.formedAt,
            formedLabel: mnnFormatShortDate(
              government.formedAt),
            endAt: government.endAt || null,
            endLabel: government.endAt
              ? mnnFormatShortDate(government.endAt) : '',
            isCurrent: !!government.isCurrent,
            isCoalition: !!government.isCoalition,
            statusLabel: domain.governmentEndLabel
              ? domain.governmentEndLabel(government)
              : (government.isCurrent ? 'Current' : 'Ended'),
            cabinetCount: (government.cabinet || []).length,
            href: mnnHistoryStoryHref(
              state, government.electionId)
          };
        }),
      offices: allWings.map(function (wing) {
        return {
          title: wing.title,
          archived: !!wing.ended,
          termCount: (wing.terms || []).length,
          appointed: (wing.terms || []).some(function (term) {
            return !!term.appointed;
          })
        };
      }),
      countedReferendums: countedRefs.map(function (ref) {
        return {
          id: ref.id,
          question: ref.question,
          href: '#/referendum/' + encodeURIComponent(ref.id),
          dateLabel: mnnFormatShortDate(ref.countedAt),
          outcome: ref.outcome,
          chip: ref.chip,
          yes: ref.yes,
          no: ref.no
        };
      })
    };
  }

  /* Download text always wraps in full. Names, slogans,
     policies and portfolios are never cut off, and a single
     very long word is broken across lines. */
  function mnnWrapText(value, maxChars) {
    var limit = Math.max(4, maxChars || 40);
    var words = String(value || '').trim().split(/\s+/)
      .filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      while (word.length > limit) {
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      var next = line ? line + ' ' + word : word;
      if (next.length > limit && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    if (!lines.length) lines.push('');
    return lines;
  }

  function mnnShareLinesForModel(state, model) {
    var lines = [
      'MNN · Mii News Network · ' + mnnIslandName(state),
      model.kicker.toUpperCase() + ' · ' + model.name,
      model.headline,
      model.byline + ' · ' + model.dateline,
      model.lede
    ];
    if (model.slogan) {
      lines.push(model.winnerPartyName + ': "' + model.slogan + '"');
    }
    if (model.ministry && model.ministry.formed) {
      lines.push('Government: ' +
        mnnJoinNames(model.ministry.governingNames));
      lines.push('The new ministry');
      lines.push(model.ministry.presidentTitle + ': ' +
        model.ministry.presidentName +
        (model.ministry.presidentPartyName
          ? ' (' + model.ministry.presidentPartyName + ')' : ''));
      model.ministry.cabinet.forEach(function (entry) {
        lines.push(entry.title + ': ' +
          (entry.vacant ? 'Vacant'
            : entry.ministerName +
              (entry.partyName ? ' · ' + entry.partyName : '')));
      });
    } else if (model.ministry) {
      lines.push('Cabinet to be announced');
    }
    if (model.hasCount) {
      lines.push('First preferences');
      model.firstPreferences.forEach(function (row) {
        lines.push(row.name + ' · ' + row.partyName + ' · ' +
          row.votes + (row.votes === 1 ? ' vote' : ' votes') +
          ' · ' + row.shareLabel);
      });
      if (model.tcp) {
        lines.push('Two-candidate preferred');
        model.tcp.rows.forEach(function (row) {
          lines.push(row.name + ' · ' + row.partyName + ' · ' +
            row.votes + (row.votes === 1 ? ' vote' : ' votes') +
            ' · ' + row.shareLabel);
        });
      }
      lines.push(model.formal + ' formal votes · ' +
        model.informal + ' informal votes' +
        (model.electorate
          ? ' · ' + model.cast + ' of ' + model.electorate +
            ' ballots cast · ' + model.turnoutLabel + ' turnout'
          : ''));
    }
    (model.policies || []).forEach(function (policy) {
      lines.push(policy.partyName + ' ' +
        policy.policyLabel.toLowerCase() + ': ' +
        (policy.policy || 'No policy recorded.'));
    });
    return lines;
  }

  function mnnShareLines(state, election) {
    return mnnShareLinesForModel(
      state, mnnElectionModel(state, election));
  }

  function mnnLineupLinesForModel(state, model) {
    var lines = [
      'MNN · Mii News Network · ' + mnnIslandName(state),
      'Candidate lineup · ' + model.name,
      model.winnerTitle + ' · ' + model.candidates.length +
        ' candidates' +
        (model.dateLabel ? ' · ' + model.dateLabel : '')
    ];
    model.candidates.forEach(function (row) {
      lines.push('Candidate ' + row.number + ': ' + row.name +
        ' · ' + row.partyName);
    });
    return lines;
  }

  function mnnLineupLines(state, election) {
    return mnnLineupLinesForModel(
      state, mnnElectionModel(state, election));
  }

  function mnnEscapeSvg(value) {
    return String(value == null ? '' : value)
      .replace(/[&<>"']/g, function (character) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
          '"': '&quot;', "'": '&apos;' }[character];
      });
  }

  /* ---------- Canonical MNN share images ----------
     One editorial design for every MNN share image, in the tool
     and, through the exported model and SVG builders below,
     on the main site too: white paper, the blue, black and red MNN letters
     and island flag in the masthead, a black rule, red
     kickers, Fraunces headlines with a Georgia fallback,
     a plain sans for data, soft grey panels, party colour
     as the accent, and portrait discs with initials where
     a photograph cannot travel inside a self-contained
     SVG. The reporter sits in the byline with a disc, the
     ministry is a president panel over two-column cabinet
     cards, and every name, slogan, policy and portfolio
     wraps in full. The image grows with its content;
     nothing is truncated and no raw record id is shown. */
  var MNN_SHARE_DESIGN = {
    width: 1200,
    margin: 72,
    contentWidth: 1056,
    paper: '#ffffff',
    paperSoft: '#f6f6f6',
    ink: '#171717',
    inkSoft: '#333333',
    muted: '#525252',
    faint: '#666666',
    line: '#d9d9d9',
    track: '#ececec',
    red: '#c62828',
    redInk: '#8f1d17',
    onRed: '#ffffff',
    blue: '#1565c0',
    blueInk: '#0d47a1',
    onBlue: '#ffffff',
    serif: "Fraunces, Georgia, 'Times New Roman', serif",
    sans: "system-ui, -apple-system, 'Segoe UI', Roboto, " +
      'Arial, sans-serif'
  };

  function mnnShareSafeColour(colour) {
    var clean = mnnColour(colour);
    return core.chartSafeColour
      ? core.chartSafeColour(clean, '#ffffff', 4.5) : clean;
  }

  function mnnShareInkOn(colour) {
    return core.inkOn ? core.inkOn(mnnColour(colour)) : '#ffffff';
  }

  function mnnShareInitial(name) {
    var match = String(name || '').match(/[A-Za-z0-9]/);
    return match ? match[0].toUpperCase() : '?';
  }

  function mnnSharePerson(name, person, colour) {
    return {
      name: name || '',
      person: person || null,
      initial: mnnShareInitial(name),
      colour: mnnColour(colour),
      safeColour: mnnShareSafeColour(colour),
      ink: mnnShareInkOn(colour)
    };
  }

  /* Stored reporter only, exactly as the story byline: a
     reporter settled for this count keeps their name and
     disc even if they later leave the island, and a count
     with no stored reporter is credited to the newsroom.
     MNN never picks a reporter for a share image. */
  function mnnShareReporter(state, election, model) {
    var stored = election && mnnText(election.reporterName) &&
      election.reporterCountedAt === election.countedAt;
    var person = stored && election.reporterId
      ? mnnIslanderById(state, election.reporterId) : null;
    var name = stored
      ? mnnText(election.reporterName) : 'MNN Newsroom';
    var reporter = mnnSharePerson(name, person,
      MNN_SHARE_DESIGN.ink);
    reporter.byline = model.byline;
    reporter.dateline = model.dateline;
    reporter.stored = !!stored;
    return reporter;
  }

  function mnnShareReportModel(state, election) {
    if (election && election.kind === 'appointment') {
      return mnnAppointmentShareModel(state, election);
    }
    var model = mnnElectionModel(state, election);
    var winner = mnnSharePerson(model.winnerName,
      model.winnerPerson, model.winnerColour);
    winner.title = model.winnerTitle;
    winner.partyName = model.winnerPartyName;
    winner.logoId = model.winnerLogoId;
    winner.isIndependent = model.winnerIndependent;
    var ministry = null;
    if (model.ministry) {
      var president = mnnSharePerson(
        model.ministry.presidentName,
        model.ministry.presidentPerson, model.ministry.colour);
      president.title = model.ministry.presidentTitle;
      president.partyName = model.ministry.presidentPartyName;
      president.logoId = model.ministry.presidentLogoId;
      president.isIndependent =
        model.ministry.presidentIndependent;
      ministry = {
        formed: model.ministry.formed,
        president: president,
        governingNames: model.ministry.governingNames,
        isCoalition: model.ministry.isCoalition,
        coalitionLabel: model.ministry.isCoalition
          ? 'In coalition: ' +
            mnnJoinNames(model.ministry.governingNames) + '.'
          : '',
        cabinet: model.ministry.cabinet.map(function (entry) {
          var minister = mnnSharePerson(
            entry.vacant ? 'Vacant' : entry.ministerName,
            entry.person, entry.colour);
          minister.title = entry.title;
          minister.partyName = entry.partyName;
          minister.logoId = entry.logoId;
          minister.isIndependent = entry.isIndependent;
          minister.vacant = entry.vacant;
          minister.announcedName = entry.announcedName &&
            entry.announcedName !== entry.ministerName
            ? entry.announcedName : '';
          return minister;
        }),
        vacantCount: model.ministry.vacantCount,
        ended: model.ministry.ended,
        statusLine: model.governmentStatus
      };
    }
    function resultRow(row) {
      var person = mnnSharePerson(row.name, row.person,
        row.colour);
      person.partyName = row.partyName;
      person.logoId = row.logoId;
      person.isIndependent = row.isIndependent;
      person.votes = row.votes;
      person.share = row.share;
      person.shareLabel = row.shareLabel;
      person.elected = !!row.elected;
      return person;
    }
    return {
      kind: 'mnn-share-report',
      design: Object.assign({}, MNN_SHARE_DESIGN),
      width: MNN_SHARE_DESIGN.width,
      islandName: mnnIslandName(state),
      electionName: model.name,
      kicker: model.kicker,
      headline: model.headline,
      lede: model.lede,
      slogan: model.slogan,
      dateLabel: model.dateLabel,
      reporter: mnnShareReporter(state, election, model),
      winner: winner,
      ministry: ministry,
      stale: model.stale,
      results: {
        hasCount: model.hasCount,
        converted: model.converted,
        formal: model.formal,
        informal: model.informal,
        cast: model.cast,
        electorate: model.electorate,
        turnoutLabel: model.turnoutLabel,
        stats: model.hasCount ? [
          { value: String(model.formal), label: 'Formal votes' },
          { value: String(model.informal),
            label: 'Informal votes' },
          { value: model.electorate
              ? model.cast + ' of ' + model.electorate
              : String(model.cast),
            label: 'Ballots cast' },
          { value: model.turnoutLabel || 'Not recorded',
            label: 'Turnout' },
          { value: String(model.candidates.length),
            label: model.candidates.length === 1
              ? 'Candidate' : 'Candidates' },
          { value: String(model.rounds.length),
            label: model.rounds.length === 1
              ? 'Count round' : 'Count rounds' }
        ] : [],
        firstPreferences: model.firstPreferences.map(resultRow),
        tcp: model.tcp ? {
          rows: model.tcp.rows.map(resultRow),
          total: model.tcp.total,
          computed: model.tcp.computed
        } : null,
        swing: model.swing
      },
      policies: (model.policies || []).map(function (policy) {
        return {
          partyName: policy.partyName,
          policyLabel: policy.policyLabel,
          policy: policy.policy,
          colour: policy.colour,
          safeColour: mnnShareSafeColour(policy.colour)
        };
      }),
      lines: mnnShareLinesForModel(state, model)
    };
  }

  /* Lineup byline. A counted lineup keeps the reporter
     settled for that count, stable after rename or removal.
     An uncounted lineup previews the same deterministic
     non-candidate pick the count will settle, without
     writing it to the save. No eligible reporter means the
     newsroom, never an invented person or a candidate. */
  function mnnLineupReporter(state, election, model) {
    var stored = election && election.countedAt &&
      mnnText(election.reporterName) &&
      election.reporterCountedAt === election.countedAt;
    var preview = null;
    if (!stored && election && !election.countedAt &&
        domain && domain.previewReporter) {
      preview = domain.previewReporter(state, election,
        model.candidates.map(function (row) {
          return row.id;
        }).filter(Boolean));
    }
    var name = stored ? mnnText(election.reporterName)
      : preview && preview.name ? preview.name : 'MNN Newsroom';
    var reporterId = stored ? election.reporterId
      : preview ? preview.id : '';
    var person = reporterId
      ? mnnIslanderById(state, reporterId) : null;
    var reporter = mnnSharePerson(name, person,
      MNN_SHARE_DESIGN.ink);
    reporter.id = reporterId || '';
    reporter.byline = name === 'MNN Newsroom'
      ? 'By the MNN Newsroom' : 'By ' + name;
    reporter.stored = !!stored;
    reporter.preview = !!preview;
    return reporter;
  }

  function mnnLineupShareModel(state, election) {
    var model = mnnElectionModel(state, election);
    return {
      kind: 'mnn-candidate-lineup',
      design: Object.assign({}, MNN_SHARE_DESIGN),
      width: MNN_SHARE_DESIGN.width,
      islandName: mnnIslandName(state),
      electionName: model.name,
      winnerTitle: model.winnerTitle,
      isCabinet: model.isCabinet,
      counted: !!election.countedAt,
      dateLabel: model.dateLabel ||
        mnnFormatShortDate(election.createdAt),
      dateKind: model.dateLabel ? 'Election date'
        : (election.createdAt ? 'Created' : ''),
      reporter: mnnLineupReporter(state, election, model),
      candidates: model.candidates.map(function (row) {
        var candidate = mnnSharePerson(
          row.name, row.person, row.colour);
        candidate.number = row.number;
        candidate.partyName = row.partyName;
        candidate.logoId = row.logoId;
        candidate.isIndependent = row.isIndependent;
        candidate.personKnown = row.personKnown;
        candidate.slogan = row.slogan;
        return candidate;
      }),
      lines: mnnLineupLinesForModel(state, model)
    };
  }

  function mnnSvgTextLines(lines, x, y, size, fill, weight,
      anchor, options) {
    options = options || {};
    var lineHeight = options.lineHeight ||
      Math.round(size * 1.25);
    var tspans = lines.map(function (line, index) {
      return '<tspan x="' + x + '" dy="' +
        (index ? lineHeight : 0) + '">' +
        mnnEscapeSvg(line) + '</tspan>';
    }).join('');
    return '<text x="' + x + '" y="' + y + '" fill="' + fill +
      '" font-family="' +
      (options.family || MNN_SHARE_DESIGN.serif) +
      '" font-size="' + size + '" font-weight="' + weight +
      '"' + (options.style
        ? ' font-style="' + options.style + '"' : '') +
      (options.letterSpacing
        ? ' letter-spacing="' + options.letterSpacing + '"'
        : '') +
      ' text-anchor="' + (anchor || 'start') + '">' +
      tspans + '</text>';
  }

  /* Party logo and island flag artwork for share images,
     serialised from the shared identity builders. Browser
     only; without a DOM the report keeps its discs and
     text, so the SVG is still complete in Node tests. */
  function mnnSvgAsset(node, x, y, width, height) {
    if (!node || typeof XMLSerializer === 'undefined') return '';
    try {
      node.setAttribute('x', String(x));
      node.setAttribute('y', String(y));
      node.setAttribute('width', String(width));
      node.setAttribute('height', String(height));
      return new XMLSerializer().serializeToString(node);
    } catch (error) {
      return '';
    }
  }

  function mnnShareFlagAsset(state, x, y, width, height) {
    if (typeof document === 'undefined' || !identity ||
        !identity.createIslandFlag) return '';
    return mnnSvgAsset(identity.createIslandFlag(document,
      identity.islandFlagIndex(state)), x, y, width, height);
  }

  function mnnShareLogoAsset(colour, logoId, isIndependent,
      x, y, size) {
    if (isIndependent || typeof document === 'undefined' ||
        !identity || !identity.createPartyLogo ||
        typeof logoId !== 'number') return '';
    return mnnSvgAsset(identity.createPartyLogo(
      document, mnnColour(colour), logoId), x, y, size, size);
  }

  /* Measured SVG layout helpers. Text is wrapped by width
     at a conservative character estimate for its family,
     so wrapped lines fit their column and the image height
     is exactly its content. */
  function mnnShareWrapForWidth(text, width, size, options) {
    options = options || {};
    var factor = options.family === MNN_SHARE_DESIGN.sans
      ? 0.56 : 0.58;
    if (options.uppercase) factor += 0.06;
    var charWidth = size * factor +
      (options.letterSpacing || 0);
    var chars = Math.max(4, Math.floor(width / charWidth));
    if (!options.preserveWords) return mnnWrapText(text, chars);
    var words = String(text || '').trim().split(/\s+/)
      .filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      var next = line ? line + ' ' + word : word;
      if (line && next.length > chars) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  function mnnShareText(parts, text, x, top, width, size,
      options) {
    options = options || {};
    var lines = mnnShareWrapForWidth(text, width, size, options);
    var lineHeight = options.lineHeight ||
      Math.round(size * (options.family ===
        MNN_SHARE_DESIGN.sans ? 1.32 : 1.18));
    parts.push(mnnSvgTextLines(lines, x,
      Math.round(top + size * 0.92), size,
      options.fill || MNN_SHARE_DESIGN.ink,
      options.weight || 400, options.anchor || 'start', {
        family: options.family || MNN_SHARE_DESIGN.serif,
        style: options.style,
        letterSpacing: options.letterSpacing,
        lineHeight: lineHeight
      }));
    return {
      lines: lines,
      height: (lines.length - 1) * lineHeight +
        Math.round(size * 1.08)
    };
  }

  function mnnShareDisc(parts, person, cx, cy, radius) {
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="' +
      radius + '" fill="' + person.colour + '" stroke="' +
      person.safeColour + '" stroke-width="3"/>');
    parts.push(mnnSvgTextLines([person.initial], cx,
      Math.round(cy + radius * 0.36),
      Math.round(radius * 0.95), person.ink, 800, 'middle', {
        family: MNN_SHARE_DESIGN.sans
      }));
  }

  function mnnShareSectionHead(parts, title, y) {
    var design = MNN_SHARE_DESIGN;
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    var head = mnnShareText(parts, title.toUpperCase(),
      design.margin, y + 18, design.contentWidth, 20, {
        family: design.sans, weight: 800, fill: design.redInk,
        letterSpacing: 2, uppercase: true
      });
    return y + 18 + head.height + 18;
  }

  function mnnShareMasthead(parts, state, islandName) {
    var design = MNN_SHARE_DESIGN;
    var top = 48;
    var textX = design.margin + 214;
    var flagWidth = 108;
    var textWidth = design.width - design.margin - flagWidth -
      24 - textX;
    var network = mnnShareText(parts, 'Mii News Network',
      textX, top + 2, textWidth, 42, { weight: 900 });
    var island = mnnShareText(parts, islandName, textX,
      top + 2 + network.height + 6, textWidth, 24, {
        family: design.sans, weight: 600, fill: design.ink
      });
    var blockHeight = Math.max(96,
      network.height + island.height + 14);
    parts.push('<rect x="' + design.margin + '" y="' + top +
      '" width="190" height="' + blockHeight + '" fill="' +
      '#000000' + '"/>');
    /* Logo letters: blue M, white first N, red second N
       on a black ground, matching the light-mode masthead
       on the white share paper. One text element anchored
       at the block centre, so the whole word is centred
       by its real advance widths in the rendering font,
       not by separately placed letter centres. The
       baseline sits half a cap height (about 42px at
       64px) below the block centre, centring the glyphs
       vertically as well. */
    var logoCentreX = design.margin + 95;
    var logoY = Math.round(top + blockHeight / 2 + 21);
    parts.push('<text x="' + logoCentreX + '" y="' + logoY +
      '" font-family="' + design.serif +
      '" font-size="64" font-weight="900"' +
      ' text-anchor="middle">' +
      '<tspan fill="#8ab4f8">M</tspan>' +
      '<tspan fill="#ffffff">N</tspan>' +
      '<tspan fill="#ff8a80">N</tspan></text>');
    parts.push(mnnShareFlagAsset(state,
      design.width - design.margin - flagWidth, top,
      flagWidth, 72));
    var ruleY = top + blockHeight + 28;
    parts.push('<rect x="' + design.margin + '" y="' + ruleY +
      '" width="' + Math.round(design.contentWidth * 0.72) +
      '" height="5" fill="' + design.blue + '"/>');
    parts.push('<rect x="' +
      (design.margin + Math.round(design.contentWidth * 0.72)) +
      '" y="' + ruleY + '" width="' +
      (design.contentWidth -
        Math.round(design.contentWidth * 0.72)) +
      '" height="5" fill="' + design.red + '"/>');
    return ruleY + 36;
  }

  function mnnShareFooter(parts, islandName, dateLabel, y) {
    var design = MNN_SHARE_DESIGN;
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    var left = mnnShareText(parts,
      'MNN · Mii News Network · The Political Dream',
      design.margin, y + 18, 640, 18, {
        family: design.sans, weight: 700, fill: design.muted
      });
    var rightText = islandName +
      (dateLabel ? ' · ' + dateLabel : '');
    var right = mnnShareText(parts, rightText,
      design.width - design.margin, y + 18, 380, 18, {
        family: design.sans, weight: 600, fill: design.faint,
        anchor: 'end'
      });
    return y + 18 + Math.max(left.height, right.height) + 48;
  }

  function mnnShareSvgDocument(width, height, title, desc,
      parts) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width + '" height="' + height + '" viewBox="0 0 ' +
      width + ' ' + height + '" role="img">' +
      '<title>' + mnnEscapeSvg(title) + '</title>' +
      '<desc>' + mnnEscapeSvg(desc) + '</desc>' +
      '<rect width="' + width + '" height="' + height +
      '" fill="' + MNN_SHARE_DESIGN.paper + '"/>' +
      parts.join('') + '</svg>';
  }

  /* President or winner panel: portrait disc, title, name,
     party and logo, with coalition or cabinet context
     wrapped underneath. */
  function mnnShareLeaderPanel(parts, state, leader, meta, y) {
    var design = MNN_SHARE_DESIGN;
    var x = design.margin;
    var width = design.contentWidth;
    var padding = 28;
    var discRadius = 44;
    var hasLogo = !leader.isIndependent &&
      typeof leader.logoId === 'number';
    var textX = x + padding + discRadius * 2 + 24;
    var textWidth = width - padding * 2 - discRadius * 2 - 24 -
      (hasLogo ? 96 : 0);
    var measured = [];
    var cursor = 0;
    function measure(text, size, options) {
      if (!text) return;
      var lines = mnnShareWrapForWidth(
        text, textWidth, size, options);
      var lineHeight = Math.round(size *
        (options.family === design.sans ? 1.32 : 1.18));
      measured.push({ text: text, size: size,
        options: options, offset: cursor });
      cursor += (lines.length - 1) * lineHeight +
        Math.round(size * 1.08) + (options.gap || 8);
    }
    measure(leader.title.toUpperCase(), 18, {
      family: design.sans, weight: 800,
      fill: design.blueInk, letterSpacing: 2,
      uppercase: true, gap: 6
    });
    measure(leader.name, 42, { weight: 900, gap: 8 });
    measure(leader.partyName, 23, {
      family: design.sans, weight: 700,
      fill: leader.safeColour, gap: 6
    });
    measure(meta, 21, {
      family: design.sans, weight: 400, fill: design.muted,
      gap: 0
    });
    var height = Math.max(discRadius * 2, cursor) + padding * 2;
    parts.push('<rect x="' + x + '" y="' + y + '" width="' +
      width + '" height="' + height + '" rx="20" fill="' +
      design.paperSoft + '"/>');
    parts.push('<rect x="' + x + '" y="' + y +
      '" width="6" height="' + height + '" rx="3" fill="' +
      leader.safeColour + '"/>');
    mnnShareDisc(parts, leader, x + padding + discRadius,
      y + padding + discRadius, discRadius);
    measured.forEach(function (block) {
      mnnShareText(parts, block.text, textX,
        y + padding + block.offset, textWidth, block.size,
        block.options);
    });
    if (hasLogo) {
      parts.push(mnnShareLogoAsset(leader.colour,
        leader.logoId, leader.isIndependent,
        x + width - padding - 72, y + padding, 72));
    }
    return y + height;
  }

  /* Appointment share report: the same masthead, byline,
     leader panel and footer as a result report, with the
     article sentences and no votes, policy or tracker. */
  function mnnAppointmentShareModel(state, model) {
    var leaders = model.leaders.map(function (leader) {
      var person = mnnSharePerson(leader.name, leader.person,
        leader.colour);
      person.title = model.title;
      person.partyName = leader.partyName;
      person.logoId = leader.logoId;
      person.isIndependent = leader.isIndependent;
      return person;
    });
    var reporterPerson = model.reporterId
      ? mnnIslanderById(state, model.reporterId) : null;
    var reporter = mnnSharePerson(
      model.editorial ? 'MNN Editorial' : model.reporterName,
      reporterPerson, MNN_SHARE_DESIGN.ink);
    reporter.byline = model.byline;
    reporter.dateline = model.dateline;
    return {
      kind: 'mnn-appointment-report',
      design: Object.assign({}, MNN_SHARE_DESIGN),
      width: MNN_SHARE_DESIGN.width,
      islandName: model.story.islandName || mnnIslandName(state),
      kicker: model.kicker,
      headline: model.headline,
      lede: model.lede,
      appointedBy: model.appointedBy || '',
      body: model.body.slice(1),
      dateLabel: model.dateLabel,
      reporter: reporter,
      leaders: leaders
    };
  }

  function mnnAppointmentShareSvg(state, model) {
    var report = mnnAppointmentShareModel(state, model);
    var design = MNN_SHARE_DESIGN;
    var parts = [];
    var y = mnnShareMasthead(parts, state, report.islandName);
    var kicker = mnnShareText(parts,
      report.kicker.toUpperCase(),
      design.margin, y, design.contentWidth, 20, {
        family: design.sans, weight: 800,
        fill: design.blueInk, letterSpacing: 2,
        uppercase: true
      });
    y += kicker.height + 14;
    var headline = mnnShareText(parts, report.headline,
      design.margin, y, design.contentWidth, 58, {
        weight: 900, lineHeight: 64
      });
    y += headline.height + 16;
    var lede = mnnShareText(parts, report.lede,
      design.margin, y, design.contentWidth, 27, {
        family: design.sans, weight: 400,
        fill: design.inkSoft
      });
    y += lede.height + 24;
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    var bylineField = 88;
    mnnShareDisc(parts, report.reporter,
      design.margin + 28, y + bylineField / 2, 28);
    var byline = mnnShareText(parts, report.reporter.byline,
      design.margin + 72, y + 18,
      design.contentWidth - 72, 22, {
        family: design.sans, weight: 800
      });
    mnnShareText(parts, report.reporter.dateline,
      design.margin + 72, y + 18 + byline.height + 2,
      design.contentWidth - 72, 20, {
        family: design.sans, weight: 400, fill: design.muted
      });
    y += bylineField;
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    y += 28;
    report.leaders.forEach(function (leader) {
      y = mnnShareLeaderPanel(parts, state, leader, '', y);
      y += 24;
    });
    report.body.forEach(function (sentence) {
      var block = mnnShareText(parts, sentence,
        design.margin, y, design.contentWidth, 25, {
          family: design.sans, weight: 400,
          fill: design.inkSoft
        });
      y += block.height + 18;
    });
    y += 6;
    y = mnnShareFooter(parts, report.islandName,
      report.dateLabel, y);
    return {
      model: report,
      svg: mnnShareSvgDocument(design.width, y,
        report.headline,
        report.reporter.byline + '. ' + report.lede,
        parts)
    };
  }

  function mnnShareReportSvg(state, election) {
    if (election && election.kind === 'appointment') {
      return mnnAppointmentShareSvg(state, election);
    }
    var report = mnnShareReportModel(state, election);
    var design = MNN_SHARE_DESIGN;
    var parts = [];
    var y = mnnShareMasthead(parts, state, report.islandName);
    var kicker = mnnShareText(parts,
      (report.kicker + ' · ' + report.electionName)
        .toUpperCase(),
      design.margin, y, design.contentWidth, 20, {
        family: design.sans, weight: 800,
        fill: design.blueInk, letterSpacing: 2,
        uppercase: true
      });
    y += kicker.height + 14;
    var headline = mnnShareText(parts, report.headline,
      design.margin, y, design.contentWidth, 58, {
        weight: 900, lineHeight: 64
      });
    y += headline.height + 16;
    var lede = mnnShareText(parts, report.lede,
      design.margin, y, design.contentWidth, 27, {
        family: design.sans, weight: 400,
        fill: design.inkSoft
      });
    y += lede.height + 24;

    /* Byline with the reporter disc, between single rules. */
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    /* Explicit field between the rules: the disc and the
       two text lines share the field centre, so neither
       sits high or low against the rules. */
    var bylineLines = mnnShareWrapForWidth(
      report.reporter.byline, design.contentWidth - 72, 22,
      { family: design.sans });
    var datelineLines = mnnShareWrapForWidth(
      report.reporter.dateline, design.contentWidth - 72, 20,
      { family: design.sans });
    var bylineHeight = (bylineLines.length - 1) * 29 + 24;
    var datelineHeight = (datelineLines.length - 1) * 26 + 22;
    var bylineTextHeight = bylineHeight + 2 + datelineHeight;
    var bylineField = Math.max(88, bylineTextHeight + 32);
    var bylineTop = y + Math.round(
      (bylineField - bylineTextHeight) / 2);
    mnnShareDisc(parts, report.reporter,
      design.margin + 28, y + bylineField / 2, 28);
    var byline = mnnShareText(parts, report.reporter.byline,
      design.margin + 72, bylineTop,
      design.contentWidth - 72, 22, {
        family: design.sans, weight: 800
      });
    mnnShareText(parts,
      report.reporter.dateline, design.margin + 72,
      bylineTop + byline.height + 2,
      design.contentWidth - 72, 20, {
        family: design.sans, weight: 400, fill: design.muted
      });
    y += bylineField;
    parts.push('<rect x="' + design.margin + '" y="' + y +
      '" width="' + design.contentWidth +
      '" height="1" fill="' + design.line + '"/>');
    y += 28;

    if (report.stale) {
      var staleText = 'Votes changed since this result was ' +
        'counted. Regenerate the votes from the election ' +
        'page to run it again.';
      var staleLines = mnnShareWrapForWidth(staleText,
        design.contentWidth - 48, 21,
        { family: design.sans });
      var staleHeight = (staleLines.length - 1) * 28 + 23;
      parts.push('<rect x="' + design.margin + '" y="' + y +
        '" width="' + design.contentWidth + '" height="' +
        (staleHeight + 36) + '" rx="12" fill="' +
        design.paperSoft + '"/>');
      mnnShareText(parts, staleText, design.margin + 24,
        y + 18, design.contentWidth - 48, 21, {
          family: design.sans, weight: 700
        });
      y += staleHeight + 36 + 24;
    }
    if (report.slogan) {
      var slogan = mnnShareText(parts,
        report.winner.partyName + ': "' + report.slogan + '"',
        design.margin + 24, y, design.contentWidth - 24, 26, {
          weight: 400, style: 'italic', fill: design.inkSoft
        });
      parts.push('<rect x="' + design.margin + '" y="' + y +
        '" width="5" height="' + slogan.height + '" fill="' +
        report.winner.safeColour + '"/>');
      y += slogan.height + 28;
    }

    if (report.ministry) {
      y = mnnShareSectionHead(parts, 'The new ministry', y);
      y = mnnShareLeaderPanel(parts, state,
        report.ministry.president,
        report.ministry.formed
          ? report.ministry.coalitionLabel
          : 'Cabinet to be announced. The government is ' +
            'still to be formed.',
        y);
      y += 24;
      if (report.ministry.formed &&
          report.ministry.cabinet.length) {
        var columnGap = 24;
        var columnWidth =
          (design.contentWidth - columnGap) / 2;
        for (var i = 0; i < report.ministry.cabinet.length;
            i += 2) {
          var pair = report.ministry.cabinet.slice(i, i + 2);
          var cardHeights = pair.map(function (entry) {
            var innerWidth = columnWidth - 48;
            var titleLines = mnnShareWrapForWidth(
              entry.title.toUpperCase(), innerWidth, 17, {
                family: design.sans, uppercase: true,
                letterSpacing: 1
              });
            var textWidth = innerWidth - 56 - 16;
            var nameLines = mnnShareWrapForWidth(
              entry.name, textWidth, 25, {});
            var partyLines = entry.vacant ? []
              : mnnShareWrapForWidth(entry.partyName,
                  textWidth, 19, { family: design.sans });
            var announcedLines = entry.announcedName
              ? mnnShareWrapForWidth(
                  'Announced: ' + entry.announcedName,
                  innerWidth, 18, { family: design.sans })
              : [];
            return {
              entry: entry,
              titleLines: titleLines,
              nameLines: nameLines,
              partyLines: partyLines,
              announcedLines: announcedLines,
              height: 24 +
                titleLines.length * 22 + 12 +
                Math.max(56,
                  nameLines.length * 30 +
                  partyLines.length * 25) +
                (announcedLines.length
                  ? 8 + announcedLines.length * 24 : 0) + 24
            };
          });
          var rowHeight = Math.max.apply(null,
            cardHeights.map(function (card) {
              return card.height;
            }));
          cardHeights.forEach(function (card, column) {
            var entry = card.entry;
            var x = design.margin +
              column * (columnWidth + columnGap);
            parts.push('<rect x="' + x + '" y="' + y +
              '" width="' + columnWidth + '" height="' +
              rowHeight + '" rx="20" fill="' +
              design.paperSoft + '"/>');
            parts.push('<rect x="' + x + '" y="' + y +
              '" width="6" height="' + rowHeight +
              '" rx="3" fill="' + entry.safeColour + '"/>');
            var innerX = x + 24;
            var innerWidth = columnWidth - 48;
            var title = mnnShareText(parts,
              entry.title.toUpperCase(), innerX, y + 24,
              innerWidth, 17, {
                family: design.sans, weight: 800,
                fill: entry.vacant
                  ? design.faint : entry.safeColour,
                letterSpacing: 1, uppercase: true
              });
            var ministerTop = y + 24 + title.height + 12;
            mnnShareDisc(parts, entry, innerX + 28,
              ministerTop + 28, 28);
            var textX = innerX + 72;
            var textWidth = innerWidth - 72;
            var name = mnnShareText(parts, entry.name, textX,
              ministerTop, textWidth, 25, {
                weight: 700,
                fill: entry.vacant
                  ? design.faint : design.ink
              });
            if (!entry.vacant && entry.partyName) {
              mnnShareText(parts, entry.partyName, textX,
                ministerTop + name.height + 2, textWidth, 19, {
                  family: design.sans, weight: 600,
                  fill: design.muted
                });
            }
            if (entry.announcedName) {
              mnnShareText(parts,
                'Announced: ' + entry.announcedName,
                innerX, y + rowHeight - 24 -
                  card.announcedLines.length * 24,
                innerWidth, 18, {
                  family: design.sans, weight: 400,
                  fill: design.muted
                });
            }
          });
          y += rowHeight + columnGap;
        }
      }
      if (report.ministry.statusLine) {
        var status = mnnShareText(parts,
          report.ministry.statusLine, design.margin, y,
          design.contentWidth, 21, {
            family: design.sans, weight: 400,
            fill: design.muted
          });
        y += status.height + 24;
      }
    } else {
      y = mnnShareLeaderPanel(parts, state, report.winner,
        '', y);
      y += 28;
    }

    if (report.results.hasCount) {
      y = mnnShareSectionHead(parts, 'The count', y);
      var statGap = 16;
      var statWidth = (design.contentWidth - statGap * 2) / 3;
      report.results.stats.forEach(function (stat, index) {
        var column = index % 3;
        var row = Math.floor(index / 3);
        var x = design.margin + column * (statWidth + statGap);
        var top = y + row * 108;
        parts.push('<rect x="' + x + '" y="' + top +
          '" width="' + statWidth + '" height="92" rx="12" ' +
          'fill="' + design.paperSoft + '"/>');
        mnnShareText(parts, stat.value, x + 20, top + 16,
          statWidth - 40, 32, { weight: 900 });
        mnnShareText(parts, stat.label.toUpperCase(),
          x + 20, top + 58, statWidth - 40, 15, {
            family: design.sans, weight: 800,
            fill: design.muted, letterSpacing: 1,
            uppercase: true
          });
      });
      y += Math.ceil(report.results.stats.length / 3) * 108 + 12;

      if (report.results.tcp) {
        y = mnnShareSectionHead(parts,
          'Two-candidate preferred', y);
        var tcpRows = report.results.tcp.rows;
        var leftWidth = design.contentWidth *
          tcpRows[0].share / 100;
        parts.push('<rect x="' + design.margin + '" y="' + y +
          '" width="' + design.contentWidth +
          '" height="34" fill="' + design.track + '"/>');
        parts.push('<rect x="' + design.margin + '" y="' + y +
          '" width="' + leftWidth.toFixed(1) +
          '" height="34" fill="' +
          tcpRows[0].safeColour + '"/>');
        parts.push('<rect x="' +
          (design.margin + leftWidth).toFixed(1) + '" y="' + y +
          '" width="' + (design.contentWidth - leftWidth)
            .toFixed(1) + '" height="34" fill="' +
          tcpRows[1].safeColour + '"/>');
        y += 34 + 18;
        var tcpHeights = tcpRows.map(function (row, index) {
          var columnWidth = (design.contentWidth - 24) / 2;
          var x = design.margin + index * (columnWidth + 24);
          var discCx = index === 0
            ? x + 24 : x + columnWidth - 24;
          mnnShareDisc(parts, row, discCx, y + 24, 24);
          var textX = index === 0
            ? x + 64 : x + columnWidth - 64;
          var textWidth = columnWidth - 64;
          var anchor = index === 0 ? 'start' : 'end';
          var name = mnnShareText(parts, row.name, textX, y,
            textWidth, 25, { weight: 700, anchor: anchor });
          var detail = mnnShareText(parts,
            row.partyName + ' · ' + row.votes +
            (row.votes === 1 ? ' vote' : ' votes') + ' · ' +
            row.shareLabel,
            textX, y + name.height + 2, textWidth, 20, {
              family: design.sans, weight: 600,
              fill: design.muted, anchor: anchor
            });
          return Math.max(48, name.height + detail.height + 2);
        });
        y += Math.max.apply(null, tcpHeights) + 24;
        if (report.results.tcp.computed) {
          var computed = mnnShareText(parts,
            'Calculated from the stored ballots. Preference ' +
            'distribution continued after the majority was ' +
            'reached.',
            design.margin, y, design.contentWidth, 20, {
              family: design.sans, weight: 400,
              fill: design.muted
            });
          y += computed.height + 20;
        }
      }

      y = mnnShareSectionHead(parts, 'First preferences', y);
      report.results.firstPreferences.forEach(function (row) {
        mnnShareDisc(parts, row, design.margin + 24,
          y + 24, 24);
        var name = mnnShareText(parts,
          row.name + (row.elected ? ' · Elected' : ''),
          design.margin + 64, y, 700, 25, { weight: 700 });
        var party = mnnShareText(parts, row.partyName,
          design.margin + 64, y + name.height + 2, 700, 20, {
            family: design.sans, weight: 600,
            fill: design.muted
          });
        var figure = mnnShareText(parts,
          row.votes + (row.votes === 1 ? ' vote' : ' votes') +
          ' · ' + row.shareLabel,
          design.width - design.margin, y, 240, 22, {
            family: design.sans, weight: 800, anchor: 'end'
          });
        var barY = y + Math.max(48,
          name.height + party.height + 2, figure.height) + 12;
        parts.push('<rect x="' + design.margin + '" y="' +
          barY + '" width="' + design.contentWidth +
          '" height="16" fill="' + design.track + '"/>');
        parts.push('<rect x="' + design.margin + '" y="' +
          barY + '" width="' +
          (design.contentWidth * row.share / 100).toFixed(1) +
          '" height="16" fill="' + row.safeColour + '"/>');
        y = barY + 16 + 22;
      });

      if (report.results.swing &&
          report.results.swing.comparable) {
        var swingText = 'Electoral swing since ' +
          report.results.swing.previousName + ' (' +
          report.results.swing.previousDate + '): ' +
          report.results.swing.rows.map(function (row) {
            return row.label + ' ' + row.valueLabel;
          }).join(', ') + '.' +
          (report.results.swing.tcpLabel
            ? ' ' + report.results.swing.tcpLabel : '');
        var swing = mnnShareText(parts, swingText,
          design.margin, y, design.contentWidth, 21, {
            family: design.sans, weight: 400,
            fill: design.muted
          });
        y += swing.height + 24;
      }
    } else if (report.results.converted) {
      var converted = mnnShareText(parts,
        'No presidential vote figures are recorded for ' +
        'this converted government, so none are shown.',
        design.margin, y, design.contentWidth, 21, {
          family: design.sans, weight: 400,
          fill: design.muted
        });
      y += converted.height + 24;
    }

    if (report.policies && report.policies.length) {
      y = mnnShareSectionHead(parts,
        report.policies.length > 1 ? 'Policies' : 'Policy', y);
      report.policies.forEach(function (policy) {
        var policyText = policy.partyName + ' ' +
          policy.policyLabel.toLowerCase() + ': ' +
          (policy.policy || 'No policy recorded.');
        var policyLines = mnnShareWrapForWidth(policyText,
          design.contentWidth - 48, 23,
          { family: design.sans });
        var panelHeight = 24 + 38 + 14 +
          policyLines.length * 30 + 24;
        parts.push('<rect x="' + design.margin + '" y="' + y +
          '" width="' + design.contentWidth + '" height="' +
          panelHeight + '" rx="20" fill="' +
          design.paperSoft + '"/>');
        parts.push('<rect x="' + design.margin + '" y="' + y +
          '" width="6" height="' + panelHeight + '" rx="3" ' +
          'fill="' + policy.safeColour + '"/>');
        mnnShareText(parts, policy.policyLabel,
          design.margin + 24, y + 24,
          design.contentWidth - 48, 24, { weight: 900 });
        mnnShareText(parts, policyText, design.margin + 24,
          y + 76, design.contentWidth - 48, 23, {
            family: design.sans, weight: 400,
            fill: design.inkSoft
          });
        y += panelHeight + 28;
      });
    }

    var height = mnnShareFooter(parts, report.islandName,
      report.dateLabel, y + 12);
    return {
      width: design.width,
      height: height,
      model: report,
      svg: mnnShareSvgDocument(design.width, height,
        report.headline,
        report.lede + ' ' + report.reporter.byline + '.',
        parts)
    };
  }

  /* Candidate lineup share image: a sibling of the MNN
     news report, not the old election poster. It reuses the
     report masthead, blue kicker, Fraunces headline, sans
     lede, red section head, soft grey panels and footer,
     while keeping the filled multi-column field Sean asked
     for. The editor and counted MNN article call this same
     builder. */
  function mnnLineupShareSvg(state, election) {
    var lineup = mnnLineupShareModel(state, election);
    var design = MNN_SHARE_DESIGN;
    var width = design.width;
    var margin = design.margin;
    var contentWidth = design.contentWidth;
    var parts = [];

    function text(value, x, top, textWidth, size, options) {
      options = options || {};
      options.preserveWords = true;
      return mnnShareText(parts, value, x, top, textWidth,
        size, options);
    }
    function fittedSize(value, textWidth, size, family) {
      var factor = family === design.sans ? 0.58 : 0.56;
      var longest = String(value || '').split(/\s+/)
        .reduce(function (max, word) {
          return Math.max(max, word.length);
        }, 0);
      while (size > 18 && longest * size * factor > textWidth) {
        size -= 1;
      }
      return size;
    }

    /* Report masthead: black MNN logo block, Mii News
       Network, island name and flag, then the split
       blue/red rule on white paper. */
    var y = mnnShareMasthead(parts, state, lineup.islandName);
    var kicker = text(
      'ELECTION PREVIEW · CANDIDATE LINEUP',
      margin, y, contentWidth, 20, {
        family: design.sans, weight: 800,
        fill: design.blueInk, letterSpacing: 2,
        uppercase: true
      });
    y += kicker.height + 14;
    var headline = text(lineup.electionName, margin, y,
      contentWidth, 58, { weight: 900, lineHeight: 64 });
    y += headline.height + 16;
    var officeLabel = lineup.isCabinet
      ? lineup.winnerTitle + ' and government'
      : lineup.winnerTitle;
    var count = lineup.candidates.length;
    var lede = text(count + (count === 1
      ? ' candidate is standing for '
      : ' candidates are standing for ') + officeLabel + '.',
      margin, y, contentWidth, 27, {
        family: design.sans, weight: 400,
        fill: design.inkSoft
      });
    y += lede.height + 24;

    /* Report-style meta row between single rules, in place
       of the old red strap. */
    parts.push('<rect x="' + margin + '" y="' + y +
      '" width="' + contentWidth + '" height="1" fill="' +
      design.line + '"/>');
    var dateText = lineup.dateLabel
      ? lineup.dateKind + ' · ' + lineup.dateLabel
      : officeLabel;
    /* Explicit 66px field to the next rule: 22px of air
       above and below the 22px text block puts the cap
       centre on the field centre, left and right alike.
       A wrapped meta line grows the field evenly. */
    var metaLines = Math.max(
      mnnShareWrapForWidth(dateText, 520, 20,
        { family: design.sans }).length,
      mnnShareWrapForWidth(lineup.reporter.byline, 520, 20,
        { family: design.sans }).length);
    var metaTextHeight = (metaLines - 1) * 26 + 22;
    var metaField = metaTextHeight + 44;
    var metaTop = y + Math.round(
      (metaField - metaTextHeight) / 2);
    text(dateText, margin, metaTop, 520, 20, {
      family: design.sans, weight: 800, fill: design.ink
    });
    text(lineup.reporter.byline,
      width - margin, metaTop, 520, 20, {
        family: design.sans, weight: 600,
        fill: design.muted, anchor: 'end'
      });
    y += metaField;
    y = mnnShareSectionHead(parts, 'The candidates', y);

    var columns = count === 3 ? 3
      : count >= 16 ? 4 : count >= 9 ? 3 : 2;
    var gap = 24;
    var cardWidth = (contentWidth - gap * (columns - 1)) /
      columns;
    var emblemSize = columns === 2 ? 84
      : columns === 3 ? 64 : 52;
    var nameSize = columns === 2 ? 34
      : columns === 3 ? 28 : 23;
    var partySize = columns === 2 ? 21
      : columns === 3 ? 19 : 17;
    var eyebrowSize = columns === 2 ? 17
      : columns === 3 ? 15 : 13;
    var sloganSize = columns === 2 ? 19 : 17;
    var rows = 0;

    function measure(candidate, span) {
      var thisWidth = cardWidth * span + gap * (span - 1);
      var textXOffset = 24 + emblemSize + 20;
      var textWidth = thisWidth - textXOffset - 24;
      var thisNameSize = fittedSize(candidate.name, textWidth,
        nameSize, design.serif);
      var nameLines = mnnShareWrapForWidth(candidate.name,
        textWidth, thisNameSize, { preserveWords: true });
      var partyLines = mnnShareWrapForWidth(
        candidate.partyName, textWidth, partySize, {
          family: design.sans, preserveWords: true
        });
      var sloganLines = candidate.slogan
        ? mnnShareWrapForWidth('"' + candidate.slogan + '"',
            textWidth, sloganSize,
            { preserveWords: true }) : [];
      var textHeight = 24 +
        nameLines.length * Math.round(thisNameSize * 1.18) + 6 +
        partyLines.length * Math.round(partySize * 1.3) +
        (sloganLines.length
          ? 8 + sloganLines.length *
            Math.round(sloganSize * 1.3) : 0);
      return {
        candidate: candidate,
        span: span,
        width: thisWidth,
        textXOffset: textXOffset,
        textWidth: textWidth,
        nameSize: thisNameSize,
        height: Math.max(emblemSize + 48, textHeight + 48)
      };
    }

    for (var i = 0; i < count;) {
      var remaining = count - i;
      var rowCount = Math.min(columns, remaining);
      var spans = [];
      if (remaining === 1 && count > 2) {
        rowCount = 1;
        spans = [columns];
      } else {
        for (var s = 0; s < rowCount; s += 1) spans.push(1);
      }
      var measured = spans.map(function (span, offset) {
        return measure(lineup.candidates[i + offset], span);
      });
      var rowHeight = Math.max.apply(null, measured.map(
        function (card) { return card.height; }));
      var x = margin;
      measured.forEach(function (card) {
        var candidate = card.candidate;
        var number = String(candidate.number);
        if (number.length < 2) number = '0' + number;
        parts.push('<title>Candidate ' + candidate.number +
          ': ' + mnnEscapeSvg(candidate.name) + ' · ' +
          mnnEscapeSvg(candidate.partyName) + '</title>');
        /* Report panel: soft grey ground, 20px radius and
           a 6px party-colour accent, as in the ministry
           and leader panels. */
        parts.push('<rect x="' + x + '" y="' + y +
          '" width="' + card.width + '" height="' + rowHeight +
          '" rx="20" fill="' + design.paperSoft + '"/>');
        parts.push('<rect x="' + x + '" y="' + y +
          '" width="6" height="' + rowHeight + '" rx="3" ' +
          'fill="' + candidate.safeColour + '"/>');
        parts.push(mnnSvgTextLines([number],
          x + card.width - 20, y + rowHeight - 18,
          columns === 2 ? 58 : 46, candidate.safeColour,
          900, 'end', { family: design.sans })
          .replace('<text ', '<text fill-opacity="0.08" '));
        var emblemX = x + 24;
        var emblemY = y + Math.round(
          (rowHeight - emblemSize) / 2);
        var logo = typeof candidate.logoId === 'number'
          ? mnnShareLogoAsset(candidate.colour,
              candidate.logoId, false, emblemX, emblemY,
              emblemSize) : '';
        if (logo) {
          parts.push(logo);
        } else {
          parts.push('<rect x="' + emblemX + '" y="' + emblemY +
            '" width="' + emblemSize + '" height="' +
            emblemSize + '" rx="16" fill="' + candidate.colour +
            '" stroke="' + candidate.safeColour +
            '" stroke-width="3"/>');
          parts.push(mnnSvgTextLines([candidate.initial],
            emblemX + emblemSize / 2,
            emblemY + Math.round(emblemSize * 0.68),
            Math.round(emblemSize * 0.52), candidate.ink, 900,
            'middle', { family: design.sans }));
        }
        var textX = x + card.textXOffset;
        var cursor = y + 24;
        text('CANDIDATE ' + number, textX, cursor,
          card.textWidth, eyebrowSize, {
            family: design.sans, weight: 800,
            fill: candidate.safeColour, letterSpacing: 1,
            uppercase: true
          });
        cursor += 28;
        var nameBlock = text(candidate.name, textX, cursor,
          card.textWidth, card.nameSize, {
            weight: 900, fill: design.ink,
            lineHeight: Math.round(card.nameSize * 1.18)
          });
        cursor += nameBlock.height + 6;
        var partyBlock = text(candidate.partyName, textX,
          cursor, card.textWidth, partySize, {
            family: design.sans, weight: 700,
            fill: design.muted,
            lineHeight: Math.round(partySize * 1.3)
          });
        cursor += partyBlock.height;
        if (candidate.slogan) {
          text('"' + candidate.slogan + '"', textX,
            cursor + 8, card.textWidth, sloganSize, {
              weight: 400, style: 'italic',
              fill: design.inkSoft,
              lineHeight: Math.round(sloganSize * 1.3)
            });
        }
        x += card.width + gap;
      });
      y += rowHeight + gap;
      rows += 1;
      i += rowCount;
    }

    var height = mnnShareFooter(parts, lineup.islandName,
      lineup.dateLabel, y + 12);
    return {
      width: width,
      height: height,
      layout: {
        columns: columns,
        rows: rows,
        cardWidth: Math.round(cardWidth)
      },
      model: lineup,
      svg: mnnShareSvgDocument(width, height,
        'Candidate lineup · ' + lineup.electionName,
        lineup.reporter.byline + '. ' +
        lineup.candidates.map(function (candidate) {
          return 'Candidate ' + candidate.number + ': ' +
            candidate.name + ' · ' + candidate.partyName;
        }).join('. '),
        parts)
    };
  }

  /* Compatibility names for the story download buttons and
     existing tests. New callers, including the main site
     unification, should use the share report names above. */
  function mnnShareSvg(state, election) {
    return mnnShareReportSvg(state, election);
  }

  function mnnLineupSvg(state, election) {
    return mnnLineupShareSvg(state, election);
  }

  /* ---------- Polling desk ----------
     One selected vote drives the whole desk: the picker,
     conduct panel, latest lean, charts, hypothetical
     pairings, saved polls, final result and delete scope.
     The pure choice and history model lives in domain.js
     (buildPollingDeskModel); conducting and deleting go
     through the save guard in the boot code. */

  var mnnPollingSelectedKey = null;
  var mnnPollingAppliedRoute = null;
  var mnnPollingGraphMode = 'first-preferences';
  var mnnPollingChartDataOpen = false;
  var mnnPollingSavedOpen = false;

  function mnnPollingModel(state, selectedKey) {
    if (!domain.buildPollingDeskModel) {
      return { totalPolls: 0, latestAt: null, groups: [],
        pickerGroups: [], choices: [], pickerChoices: [],
        selectedChoice: null, selected: null };
    }
    return domain.buildPollingDeskModel(state, selectedKey);
  }

  function mnnPollingChoiceMeta(choice) {
    if (!choice) return '';
    var parts = [choice.sub || choice.kindLabel];
    if (choice.status === 'counted') parts.push('Counted');
    else if (choice.status === 'deleted') parts.push('Deleted');
    else if (choice.status === 'not-ready') {
      parts.push('Not ready to poll');
    }
    parts.push(choice.pollCount
      ? choice.pollCount + (choice.pollCount === 1
          ? ' saved poll' : ' saved polls')
      : 'No saved polls');
    if (choice.pollCount && choice.latestAt) {
      parts.push('Latest ' + mnnFormatShortDate(choice.latestAt));
    }
    return parts.filter(Boolean).join(' · ');
  }

  function mnnPollingRouteHash(choice) {
    if (!choice) return '#/polling';
    return '#/polling/' +
      (choice.kind === 'referendum' ? 'referendum' : 'election') +
      '/' + encodeURIComponent(choice.itemId);
  }

  function mnnPollingWriteRoute(choice, replace) {
    if (typeof window === 'undefined' || !window.history ||
        !window.location) return;
    var hash = mnnPollingRouteHash(choice);
    if (window.location.hash === hash) return;
    try {
      if (replace && window.history.replaceState) {
        window.history.replaceState(null, '', hash);
      } else if (window.history.pushState) {
        window.history.pushState(null, '', hash);
      }
    } catch (e) {
      /* Selection still works in place if history is blocked. */
    }
  }

  function mnnPollingSelectChoice(choice, writeRoute) {
    if (!choice) return;
    var changed = mnnPollingSelectedKey !== choice.key;
    mnnPollingSelectedKey = choice.key;
    if (changed) {
      mnnPollingChartDataOpen = false;
      mnnPollingSavedOpen = false;
      mnnPollingUi.confirm = '';
      mnnPollingUi.error = '';
      if (choice.kind === 'referendum') {
        mnnPollingGraphMode = 'first-preferences';
      }
      /* A result card belongs to the vote just polled, so
         changing vote clears it rather than carrying it
         across to a different history. */
      mnnPollingUi.lastPollId = null;
    }
    if (writeRoute) mnnPollingWriteRoute(choice, false);
  }

  function mnnFormatDateTime(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return mnnFormatShortDate(value) + ' · ' +
      date.toLocaleTimeString('en-AU',
        { hour: 'numeric', minute: '2-digit' });
  }

  function mnnFormatTime(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('en-AU',
      { hour: 'numeric', minute: '2-digit' });
  }

  function mnnFormatDay(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU', {
      weekday: 'short', day: 'numeric', month: 'short',
      year: 'numeric'
    });
  }

  function mnnPollChangeChip(doc, helpers, change) {
    var chip = helpers.el('span',
      'mnn-poll-change is-' + (change ? change.kind : 'new'),
      change ? change.label : 'First poll');
    chip.setAttribute('aria-label',
      change ? change.ariaLabel : 'First poll');
    return chip;
  }

  function mnnPollLogoOrSwatch(doc, helpers, row) {
    if (row && !row.isIndependent) {
      var logo = helpers.logo(row.colour, row.logoId, 'small');
      if (logo) return logo;
    }
    var swatch = helpers.el('span', 'mnn-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    helpers.accent(swatch, row ? row.colour : MNN_DEFAULT_COLOUR);
    return swatch;
  }

  function mnnPollRoleRow(doc, state, helpers, row) {
    var role = row && row.role;
    if (!role) return null;
    var line = helpers.el('div', 'mnn-poll-role');
    if (role.name) {
      var person = role.id ? mnnIslanderById(state, role.id) : null;
      var avatar = helpers.avatar(
        person ? Object.assign({}, person, { name: role.name })
          : { id: role.id || role.name, name: role.name },
        'small', row.colour);
      if (avatar) line.appendChild(avatar);
    }
    var who = helpers.el('span', 'mnn-poll-role-who');
    if (role.name) {
      who.appendChild(helpers.el('span', 'mnn-poll-role-name',
        role.name));
    }
    who.appendChild(helpers.el('span', 'mnn-poll-role-label',
      role.roleLabel + (role.note ? ' · ' + role.note : '')));
    if (role.explicitName) {
      who.appendChild(helpers.el('span', 'mnn-poll-role-candidate',
        'Candidate: ' + role.explicitName));
    }
    line.appendChild(who);
    line.setAttribute('aria-label', role.name
      ? role.name + ', ' + role.roleLabel +
        (role.note ? '. ' + role.note : '') +
        (role.explicitName
          ? '. Candidate in this poll: ' + role.explicitName : '')
      : role.roleLabel + (role.explicitName
          ? '. Candidate in this poll: ' + role.explicitName : ''));
    return line;
  }

  /* Trend chart as a news graphic. Lines join neighbouring
     polls only, so absence breaks the line. Every point is
     also a 44px button with its exact recorded share, and
     the chart data table carries the same figures. */
  function mnnPollChart(doc, helpers, selected, series, isTcp) {
    var ns = 'http://www.w3.org/2000/svg';
    var width = 560;
    var height = 221;
    var left = 36;
    var top = 14;
    var bottom = 32;
    var count = selected.polls.length;
    function endLabel(line) {
      var latest = line.latestPoint;
      if (!latest) return '';
      return line.current ? latest.shareLabel
        : mnnFormatShortDate(latest.conductedAt)
            .replace(/ \d{4}$/, '');
    }
    var right = 52;
    for (var pass = 0; pass < 6; pass++) {
      var candidatePlotW = width - left - right;
      var worst = 0;
      var worstFactor = 1;
      series.forEach(function (line) {
        var latest = line.latestPoint;
        if (!latest) return;
        var fraction = count === 1 ? 0.5
          : latest.index / (count - 1);
        var labelRight = left + candidatePlotW * fraction + 9 +
          endLabel(line).length * 8.6 + 6;
        if (labelRight - width > worst) {
          worst = labelRight - width;
          worstFactor = Math.max(fraction, 0.25);
        }
      });
      if (worst <= 0) break;
      right += Math.ceil(worst / worstFactor);
    }
    var plotW = width - left - right;
    var plotH = height - top - bottom;
    var maxShare = 20;
    series.forEach(function (line) {
      line.points.forEach(function (point) {
        if (point.share > maxShare) maxShare = point.share;
      });
    });
    maxShare = Math.min(100, Math.ceil(maxShare / 10) * 10);
    function xFor(index) {
      return count === 1 ? left + plotW / 2
        : left + plotW * index / (count - 1);
    }
    function yFor(share) {
      return top + plotH * (1 - share / maxShare);
    }
    function svgEl(tag, attrs, parent, text) {
      var node = doc.createElementNS
        ? doc.createElementNS(ns, tag) : doc.createElement(tag);
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, attrs[key]);
      });
      if (text !== undefined) node.textContent = text;
      if (parent) parent.appendChild(node);
      return node;
    }
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      'class': 'mnn-poll-chart', role: 'img',
      'aria-label': (isTcp
        ? 'Two-candidate-preferred trend chart for '
        : 'Trend chart for ') + selected.itemName + '. ' +
        series.map(function (line) {
          var latest = line.latestPoint;
          return line.name + (line.current
            ? ' latest ' : ' last recorded ') +
            (latest ? latest.shareLabel : 'no polls') +
            (line.current ? '' : ' on ' +
              mnnFormatShortDate(latest && latest.conductedAt) +
              (isTcp ? ', not in latest final two'
                : ', not in latest poll'));
        }).join(', ') + '. Full figures are in the chart data table.'
    });
    var tickStep = maxShare <= 60 ? 10 : 20;
    for (var value = 0; value <= maxShare; value += tickStep) {
      var y = yFor(value);
      svgEl('line', {
        x1: left, x2: left + plotW, y1: y, y2: y,
        'class': value === 0 ? 'mnn-poll-axis' : 'mnn-poll-grid'
      }, svg);
      svgEl('text', {
        x: left - 8, y: y + 4, 'text-anchor': 'end',
        'class': 'mnn-poll-chart-label'
      }, svg, value + '%');
    }
    var labelIndexes = count === 1 ? [0]
      : (count === 2 ? [0, 1]
        : [0, Math.floor((count - 1) / 2), count - 1]);
    labelIndexes.forEach(function (index) {
      svgEl('text', {
        x: xFor(index), y: height - 10,
        'text-anchor': index === 0 && count > 1 ? 'start'
          : (index === count - 1 && count > 1 ? 'end' : 'middle'),
        'class': 'mnn-poll-chart-label'
      }, svg, mnnFormatShortDate(selected.polls[index].conductedAt)
        .replace(/ \d{4}$/, ''));
    });
    var pointButtons = [];
    series.forEach(function (line) {
      var segment = [];
      function drawSegment() {
        if (segment.length < 2) return;
        var polyline = svgEl('polyline', {
          points: segment.map(function (point) {
            return xFor(point.index) + ',' + yFor(point.share);
          }).join(' '),
          fill: 'none', 'stroke-width': 2.5,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round',
          'class': 'mnn-poll-line'
        }, svg);
        helpers.accent(polyline, segment[0].colour);
      }
      line.points.forEach(function (point) {
        if (segment.length &&
            point.index !== segment[segment.length - 1].index + 1) {
          drawSegment();
          segment = [];
        }
        segment.push(point);
      });
      drawSegment();
      line.points.forEach(function (point) {
        var dot = svgEl('circle', {
          cx: xFor(point.index), cy: yFor(point.share), r: 4,
          'class': 'mnn-poll-dot'
        }, svg);
        helpers.accent(dot, point.colour);
        svgEl('title', {}, dot, point.name + ': ' +
          point.shareExactLabel + ' on ' +
          mnnFormatShortDate(point.conductedAt));
        pointButtons.push({ line: line, point: point,
          x: xFor(point.index), y: yFor(point.share) });
      });
    });
    var endLabels = series.map(function (line) {
      var latest = line.latestPoint;
      return latest ? {
        colour: latest.colour, historical: !line.current,
        text: endLabel(line), x: xFor(latest.index) + 9,
        y: yFor(latest.share) + 4
      } : null;
    }).filter(Boolean).sort(function (a, b) { return a.y - b.y; });
    endLabels.forEach(function (label, index) {
      label.y = Math.max(top + 10, label.y);
      if (index > 0 && label.y - endLabels[index - 1].y < 16) {
        label.y = endLabels[index - 1].y + 16;
      }
    });
    for (var li = endLabels.length - 1; li >= 0; li--) {
      var maxY = top + plotH + 4;
      if (endLabels[li].y > maxY) endLabels[li].y = maxY;
      if (li > 0 && endLabels[li].y - endLabels[li - 1].y < 16) {
        endLabels[li - 1].y = endLabels[li].y - 16;
      }
    }
    endLabels.forEach(function (label) {
      var text = svgEl('text', {
        x: label.x, y: label.y,
        'class': 'mnn-poll-endlabel' +
          (label.historical ? ' is-historical' : '')
      }, svg, label.text);
      helpers.accent(text, label.colour);
    });

    var wrap = helpers.el('div', 'mnn-poll-chart-wrap');
    wrap.appendChild(svg);
    var tooltip = helpers.el('div', 'mnn-poll-tooltip');
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    wrap.appendChild(tooltip);
    var pinned = null;
    var focused = null;
    function pointTitle(entry) {
      var point = entry.point;
      var label = point.name;
      if (point.candidateName && !point.isIndependent) {
        label += ' (' + point.candidateName + ')';
      }
      return label;
    }
    function hideTooltip() {
      tooltip.hidden = true;
      pinned = null;
      Array.prototype.forEach.call(
        wrap.querySelectorAll('.mnn-poll-point.is-active'),
        function (button) { button.classList.remove('is-active'); });
    }
    function showTooltip(button, entry) {
      Array.prototype.forEach.call(
        wrap.querySelectorAll('.mnn-poll-point.is-active'),
        function (other) { other.classList.remove('is-active'); });
      button.classList.add('is-active');
      tooltip.textContent = '';
      tooltip.appendChild(helpers.el('strong',
        'mnn-poll-tooltip-heading', pointTitle(entry) + ' · ' +
        entry.point.shareExactLabel + (isTcp ? ' 2PP' : '')));
      tooltip.appendChild(helpers.el('span',
        'mnn-poll-tooltip-meta',
        mnnFormatDateTime(entry.point.conductedAt) + ' · Sample ' +
        entry.point.sampleSize + ' of ' +
        entry.point.electorateSize + ' islanders (' +
        entry.point.percent + '% polled)'));
      tooltip.appendChild(helpers.el('span',
        'mnn-poll-tooltip-meta', selected.itemName));
      tooltip.hidden = false;
      var wrapWidth = wrap.clientWidth || width;
      var tipWidth = tooltip.offsetWidth || 240;
      var pointX = entry.x / width * wrapWidth;
      tooltip.style.left = Math.max(4, Math.min(
        pointX - tipWidth / 2, wrapWidth - tipWidth - 4)) + 'px';
      var yPct = entry.y / height * 100;
      tooltip.style.top = yPct + '%';
      tooltip.classList.toggle('is-below', yPct < 34);
    }
    pointButtons.forEach(function (entry) {
      var button = helpers.el('button', 'mnn-poll-point');
      button.type = 'button';
      button.style.left = (entry.x / width * 100) + '%';
      button.style.top = (entry.y / height * 100) + '%';
      helpers.accent(button, entry.point.colour);
      button.setAttribute('aria-label', pointTitle(entry) + ': ' +
        entry.point.shareExactLabel +
        (isTcp ? ' two-candidate-preferred' : '') + ', ' +
        mnnFormatDateTime(entry.point.conductedAt) + ', sample ' +
        entry.point.sampleSize + ' of ' +
        entry.point.electorateSize + ' islanders (' +
        entry.point.percent + '% polled), ' +
        selected.itemName + '.');
      button.addEventListener('mouseenter', function () {
        if (focused && focused !== button) return;
        showTooltip(button, entry);
      });
      button.addEventListener('mouseleave', function () {
        if (pinned !== button && doc.activeElement !== button) {
          hideTooltip();
        }
      });
      button.addEventListener('focus', function () {
        focused = button;
        showTooltip(button, entry);
      });
      button.addEventListener('blur', function () {
        if (focused === button) focused = null;
        if (pinned !== button) hideTooltip();
      });
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        if (pinned === button && !tooltip.hidden) hideTooltip();
        else { pinned = button; showTooltip(button, entry); }
      });
      button.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { hideTooltip(); button.blur(); }
      });
      wrap.appendChild(button);
    });
    wrap.addEventListener('click', hideTooltip);
    return wrap;
  }

  /* Current legend only. Earlier parties sit muted below
     with their last recorded share, never beside current
     shares as if they were one set adding to 100. */
  function mnnPollLegend(doc, helpers, series, isTcp) {
    var wrap = helpers.el('div', 'mnn-poll-legend-wrap');
    var legend = helpers.el('ul', 'mnn-poll-legend');
    legend.setAttribute('aria-label',
      isTcp ? 'Latest final two' : 'Latest poll');
    var historical = [];
    series.forEach(function (line) {
      if (!line.current) { historical.push(line); return; }
      var item = helpers.el('li', 'mnn-poll-legend-item');
      item.appendChild(mnnPollLogoOrSwatch(doc, helpers, line));
      var name = helpers.el('span', 'mnn-poll-legend-name', line.name);
      name.title = line.name;
      item.appendChild(name);
      item.appendChild(helpers.el('span', 'mnn-poll-legend-share',
        line.latestPoint ? line.latestPoint.shareLabel : ''));
      item.appendChild(mnnPollChangeChip(doc, helpers, line.change));
      legend.appendChild(item);
    });
    wrap.appendChild(legend);
    if (historical.length) {
      var history = helpers.el('div', 'mnn-poll-history');
      history.appendChild(helpers.el('p', 'mnn-poll-history-head',
        isTcp ? 'Earlier final-two parties' : 'Earlier in this trend'));
      var list = helpers.el('ul', 'mnn-poll-history-list');
      historical.forEach(function (line) {
        var latest = line.latestPoint;
        var item = helpers.el('li', 'mnn-poll-history-item');
        item.appendChild(mnnPollLogoOrSwatch(doc, helpers, line));
        item.appendChild(helpers.el('span', '',
          line.name + ' last recorded ' +
          (latest ? latest.shareLabel : '') + (latest
            ? ' on ' + mnnFormatShortDate(latest.conductedAt) : '') +
          ' · ' + (isTcp ? 'Not in latest final two'
            : 'Not in latest poll')));
        list.appendChild(item);
      });
      history.appendChild(list);
      wrap.appendChild(history);
    }
    return wrap;
  }

  function mnnPollChartTable(doc, helpers, selected, series, isTcp) {
    var wrap = helpers.el('div', 'mnn-poll-table-wrap');
    wrap.hidden = !mnnPollingChartDataOpen;
    var table = helpers.el('table', 'mnn-poll-table');
    table.appendChild(helpers.el('caption', '',
      (isTcp ? 'Two-candidate-preferred poll shares for '
        : 'Poll shares for ') + selected.itemName));
    var thead = helpers.el('thead');
    var headRow = helpers.el('tr');
    ['Poll date', 'Sample'].concat(series.map(function (line) {
      return line.name;
    })).forEach(function (label) {
      var th = helpers.el('th', '', label);
      th.scope = 'col';
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = helpers.el('tbody');
    selected.polls.forEach(function (poll, index) {
      var tr = helpers.el('tr');
      var dateCell = helpers.el('th', '',
        mnnFormatDateTime(poll.conductedAt));
      dateCell.scope = 'row';
      tr.appendChild(dateCell);
      tr.appendChild(helpers.el('td', '',
        poll.percent + '% · ' + poll.sampleSize + ' of ' +
        poll.electorateSize));
      series.forEach(function (line) {
        var point = null;
        line.points.forEach(function (candidate) {
          if (candidate.index === index) point = candidate;
        });
        var td = helpers.el('td', 'mnn-num', point
          ? point.shareLabel
          : (isTcp
              ? ((poll.tcpShares || []).length === 2
                  ? 'Not in final two' : 'Not recorded')
              : 'Not in poll'));
        if (point) {
          td.title = point.name +
            (point.candidateName && !point.isIndependent
              ? ' (' + point.candidateName + ')' : '') + ': ' +
            point.shareExactLabel + ' on ' +
            mnnFormatDateTime(poll.conductedAt);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function mnnPollPairCard(doc, helpers, pair) {
    var card = helpers.el('article', 'mnn-poll-pair');
    card.appendChild(helpers.el('p', 'mnn-poll-pair-label',
      pair.label));
    pair.rows.forEach(function (row) {
      var line = helpers.el('div', 'mnn-poll-pair-row');
      helpers.accent(line, row.colour);
      line.appendChild(mnnPollLogoOrSwatch(doc, helpers, row));
      var name = helpers.el('span', 'mnn-poll-pair-name', row.name);
      name.title = row.name;
      line.appendChild(name);
      line.appendChild(helpers.el('span', 'mnn-poll-pair-share',
        row.shareLabel));
      var bar = helpers.el('span', 'mnn-poll-pair-bar');
      bar.setAttribute('aria-hidden', 'true');
      var fill = helpers.el('span', 'mnn-poll-pair-fill');
      fill.style.width =
        Math.max(0, Math.min(100, row.share)) + '%';
      bar.appendChild(fill);
      line.appendChild(bar);
      card.appendChild(line);
    });
    if (pair.margin) {
      card.appendChild(helpers.el('p', 'mnn-poll-pair-margin',
        pair.margin));
    }
    return card;
  }

  function mnnPollHypotheticalNode(doc, helpers, selected) {
    var hypo = selected.hypothetical;
    if (!hypo) return null;
    var section = helpers.el('section', 'mnn-poll-hypo');
    section.setAttribute('aria-label',
      'Hypothetical two-candidate-preferred results');
    section.appendChild(helpers.el('h4', 'mnn-poll-hypo-title',
      'Other possible final twos'));
    if (hypo.conductedAt) {
      section.appendChild(helpers.el('p', 'mnn-note',
        'From the poll on ' + mnnFormatDateTime(hypo.conductedAt) +
        ' · Sample ' + hypo.sampleSize + ' of ' +
        hypo.electorateSize +
        ' islanders. Each pairing adds to 100% before rounding.'));
    }
    var cards = helpers.el('div', 'mnn-poll-pair-grid');
    if (hypo.actual) {
      cards.appendChild(mnnPollPairCard(doc, helpers, hypo.actual));
    }
    hypo.pairs.forEach(function (pair) {
      cards.appendChild(mnnPollPairCard(doc, helpers, pair));
    });
    if (cards.childNodes.length) section.appendChild(cards);
    if (hypo.note) {
      section.appendChild(helpers.el('p', 'mnn-note', hypo.note));
    }
    return section;
  }

  var mnnPollingUi = { percent: 30, lastPollId: null,
    confirm: '', error: '' };

  function mnnPollingControlsNode(doc, state, helpers, options,
      choice) {
    var el = helpers.el;
    var writes = !options || options.writesEnabled !== false;
    var section = el('section', 'mnn-poll-conduct');
    section.appendChild(helpers.sectionHead(
      'Conduct a poll', 'chart'));
    if (!choice) {
      section.appendChild(el('p', 'mnn-empty',
        'Nothing to poll yet. Add an election or referendum ' +
        'that has not been counted, and MNN can poll it.'));
      return section;
    }
    if (choice.status === 'counted' ||
        choice.status === 'deleted') {
      section.appendChild(el('p', 'mnn-empty',
        choice.reason + ' Its saved polling history is below.'));
      return section;
    }
    if (!choice.ready) {
      section.appendChild(el('p', 'mnn-empty',
        choice.reason || 'This vote is not ready to poll yet.'));
      if (choice.pollCount) {
        section.appendChild(el('p', 'mnn-note',
          'Its saved polling history is below.'));
      }
      return section;
    }
    section.appendChild(el('p', 'mnn-note',
      'Poll this uncounted vote before it is counted. A poll ' +
      'is a simulation only: it does not change votes, ' +
      'results or offices.'));
    if (mnnPollingUi.error) {
      var error = el('p', 'mnn-poll-error', mnnPollingUi.error);
      error.setAttribute('role', 'alert');
      section.appendChild(error);
    }
    if (choice.ready) {
      var controls = el('div', 'mnn-poll-controls');
      var label = el('label', 'mnn-poll-share-label',
        'Share of islanders polled');
      label.setAttribute('for', 'mnnPollingShare');
      controls.appendChild(label);
      var slider = doc.createElement('input');
      slider.type = 'range';
      slider.id = 'mnnPollingShare';
      slider.className = 'mnn-poll-slider';
      slider.min = '10';
      slider.max = '70';
      slider.step = '10';
      slider.value = String(mnnPollingUi.percent);
      slider.disabled = !writes;
      slider.setAttribute('data-mnn-focus', 'polling-share');
      controls.appendChild(slider);
      function shareText() {
        var count = core.pollSampleSize
          ? core.pollSampleSize(
              state.islanders.length, mnnPollingUi.percent)
          : 0;
        return mnnPollingUi.percent + '%, about ' + count +
          ' of ' + state.islanders.length +
          (state.islanders.length === 1
            ? ' islander.' : ' islanders.');
      }
      var value = el('p', 'mnn-poll-share-value', shareText());
      slider.addEventListener('input', function () {
        mnnPollingUi.percent = Number(slider.value) || 30;
        value.textContent = shareText();
      });
      controls.appendChild(value);
      controls.appendChild(el('p', 'mnn-note',
        'MNN polls between 10% and 70% of islanders, never ' +
        'everyone, so a poll previews the result without ' +
        'revealing it. Smaller samples are less reliable.'));
      var conduct = el('button',
        'mnn-edit-btn mnn-edit-btn--primary',
        'Conduct MNN poll');
      conduct.type = 'button';
      conduct.disabled = !writes;
      conduct.setAttribute('data-mnn-focus', 'poll-conduct');
      conduct.addEventListener('click', function () {
        if (!options || !options.onConductPoll) return;
        var result = options.onConductPoll({
          kind: choice.kind, itemId: choice.itemId,
          percent: mnnPollingUi.percent
        });
        if (result && result.error) {
          mnnPollingUi.error = result.error;
          if (options.rerender) options.rerender('poll-conduct');
          return;
        }
        mnnPollingUi.error = '';
        mnnPollingUi.lastPollId = result && result.poll
          ? result.poll.id : null;
        mnnPollingSelectedKey = choice.key;
        if (options.rerender) options.rerender('poll-again');
      });
      controls.appendChild(conduct);
      section.appendChild(controls);
    }
    var lastPoll = null;
    (state.polls || []).forEach(function (poll) {
      if (poll.id === mnnPollingUi.lastPollId &&
          poll.kind === choice.kind &&
          poll.itemId === choice.itemId) lastPoll = poll;
    });
    if (lastPoll) {
      var resultCard = el('div', 'mnn-poll-result' +
        (lastPoll.kind === 'referendum'
          ? ' mnn-poll-result--referendum' : ''));
      resultCard.setAttribute('aria-live', 'polite');
      resultCard.appendChild(el('p', 'mnn-poll-result-kicker',
        'Latest MNN poll'));
      resultCard.appendChild(el('p', 'mnn-poll-result-outcome',
        lastPoll.outcomeText));
      resultCard.appendChild(el('p', 'mnn-poll-result-meta',
        'MNN polled ' + lastPoll.sampleSize + ' of ' +
        lastPoll.electorateSize + ' islanders (' +
        lastPoll.percent + '%). Saved to polling history.'));
      var resultShares = el('ul', 'mnn-poll-result-shares');
      function resultShareRow(identity, share, colour, logoId,
          isIndependent) {
        var item = el('li', 'mnn-poll-result-share');
        helpers.accent(item, colour);
        var identityNode = el('span',
          'mnn-poll-result-identity');
        identityNode.appendChild(mnnPollLogoOrSwatch(
          doc, helpers, {
            colour: colour, logoId: logoId,
            isIndependent: isIndependent
          }));
        identityNode.appendChild(el('span',
          'mnn-poll-result-name', identity));
        item.appendChild(identityNode);
        var track = el('span', 'mnn-poll-result-track');
        track.setAttribute('aria-hidden', 'true');
        var fill = el('span', 'mnn-poll-result-fill');
        fill.style.width =
          Math.max(0, Math.min(100, share)) + '%';
        track.appendChild(fill);
        item.appendChild(track);
        item.appendChild(el('span', 'mnn-poll-result-figure',
          domain.pollingShareLabel(share)));
        return item;
      }
      if (lastPoll.kind === 'referendum') {
        resultShares.appendChild(resultShareRow('Yes',
          lastPoll.yesShare, null, null, true));
        resultShares.appendChild(resultShareRow('No',
          lastPoll.noShare, null, null, true));
        resultShares.children[0].classList.add('is-yes');
        resultShares.children[1].classList.add('is-no');
      } else {
        (lastPoll.partyShares || []).forEach(function (row) {
          resultShares.appendChild(resultShareRow(
            domain.pollingPartyDisplayName(state, row, lastPoll),
            row.share, row.colour, row.logoId,
            row.isIndependent));
        });
      }
      resultCard.appendChild(resultShares);
      var again = el('button',
        'mnn-edit-btn mnn-edit-btn--compact',
        'Poll again with a new sample');
      again.type = 'button';
      again.disabled = !writes;
      again.setAttribute('data-mnn-focus', 'poll-again');
      again.addEventListener('click', function () {
        if (!options || !options.onConductPoll) return;
        var result = options.onConductPoll({
          kind: choice.kind, itemId: choice.itemId,
          percent: mnnPollingUi.percent
        });
        if (result && result.error) {
          mnnPollingUi.error = result.error;
        } else {
          mnnPollingUi.error = '';
          mnnPollingUi.lastPollId = result && result.poll
            ? result.poll.id : null;
          mnnPollingSelectedKey = choice.key;
        }
        if (options.rerender) options.rerender('poll-again');
      });
      resultCard.appendChild(again);
      section.appendChild(resultCard);
    }
    return section;
  }

  function mnnPollConfirmNode(helpers, options, key, text,
      confirmLabel, focusKey, onConfirm) {
    if (mnnPollingUi.confirm !== key) return null;
    var box = helpers.el('div', 'mnn-poll-confirm');
    box.setAttribute('role', 'alertdialog');
    box.appendChild(helpers.el('p', '', text));
    var actions = helpers.el('div', 'mnn-edit-actions');
    var confirm = helpers.el('button',
      'mnn-edit-btn mnn-edit-btn--danger', confirmLabel);
    confirm.type = 'button';
    confirm.setAttribute('data-mnn-focus', 'confirm-' + key);
    confirm.addEventListener('click', function () {
      mnnPollingUi.confirm = '';
      var result = onConfirm();
      if (result && result.error) {
        mnnPollingUi.error = result.error;
        if (options && options.rerender) {
          options.rerender(focusKey);
        }
      }
    });
    actions.appendChild(confirm);
    var cancel = helpers.el('button', 'mnn-edit-btn', 'Cancel');
    cancel.type = 'button';
    cancel.setAttribute('data-mnn-focus', 'cancel-' + key);
    cancel.addEventListener('click', function () {
      mnnPollingUi.confirm = '';
      if (options && options.rerender) options.rerender(focusKey);
    });
    actions.appendChild(cancel);
    box.appendChild(actions);
    return box;
  }

  function mnnPollingAfterDelete(state, options, preferredFocus) {
    var model = mnnPollingModel(state, mnnPollingSelectedKey);
    var choice = model.selectedChoice;
    var stillSelected = !!choice &&
      choice.key === mnnPollingSelectedKey;
    if (!stillSelected) {
      /* The selected counted or deleted vote only existed
         on the desk through its polls. Fall back cleanly
         and clear its deep link instead of stranding it. */
      mnnPollingSelectedKey = choice ? choice.key : null;
      mnnPollingWriteRoute(null, true);
    }
    var focus = preferredFocus;
    if (!stillSelected) focus = 'polling-picker';
    else if (preferredFocus === 'poll-saved-toggle' &&
        !model.selected) {
      focus = choice.ready ? 'poll-conduct' : 'polling-picker';
    } else if (preferredFocus === 'poll-conduct' &&
        !choice.ready) {
      focus = 'polling-picker';
    }
    if (options && options.rerender) options.rerender(focus);
  }

  function mnnPollingNode(doc, state, helpers, options, route) {
    /* One route, one selected vote. A deep link is applied
       once when its hash arrives; rerenders for conducting,
       deleting or choosing another vote do not let the old
       hash override the current selection. Reload applies
       it again, and Back to another polling hash applies
       that hash. Counted and deleted votes with saved
       polls resolve to their history. Invalid ids and
       counted votes with no saved polls fall back to the
       plain desk default. */
    var routeSignature = route && route.id
      ? route.pollKind + ':' + route.id : '';
    if (routeSignature !== mnnPollingAppliedRoute) {
      mnnPollingAppliedRoute = routeSignature;
      mnnPollingChartDataOpen = false;
      mnnPollingSavedOpen = false;
      mnnPollingUi.confirm = '';
      mnnPollingUi.error = '';
      mnnPollingUi.lastPollId = null;
      if (routeSignature && domain.pollingDeskChoiceForRoute) {
        var routedChoice = domain.pollingDeskChoiceForRoute(
          state, route.pollKind, route.id);
        mnnPollingSelectedKey = routedChoice
          ? routedChoice.key : null;
        if (routedChoice &&
            routedChoice.kind === 'referendum') {
          mnnPollingGraphMode = 'first-preferences';
        }
      } else {
        mnnPollingSelectedKey = null;
      }
    }
    var model = mnnPollingModel(state, mnnPollingSelectedKey);
    var choice = model.selectedChoice;
    var selected = model.selected;
    if (choice) mnnPollingSelectedKey = choice.key;
    var section = helpers.el('section', 'mnn-polling');
    var title = helpers.el('h1', 'mnn-headline', 'Polling desk');
    title.setAttribute('tabindex', '-1');
    title.setAttribute('data-mnn-title', '');
    section.appendChild(title);
    section.appendChild(helpers.el('p', 'mnn-poll-summary-line',
      model.totalPolls
        ? model.totalPolls + (model.totalPolls === 1
            ? ' saved poll' : ' saved polls') + ' · Latest ' +
            mnnFormatDateTime(model.latestAt)
        : 'No saved polls yet.'));
    if (!choice) {
      section.appendChild(mnnPollingControlsNode(
        doc, state, helpers, options, null));
      return section;
    }

    /* The only picker on the desk. It lists pollable
       uncounted votes and every vote with saved polls,
       elections above referendums, latest activity first
       in each section. */
    var picker = helpers.el('div', 'mnn-poll-picker');
    picker.appendChild(helpers.el('h2', 'mnn-poll-picker-title',
      'Election or referendum'));
    var pickerButton = helpers.el('button', 'mnn-poll-picker-btn');
    pickerButton.type = 'button';
    pickerButton.setAttribute('aria-haspopup', 'dialog');
    pickerButton.setAttribute('aria-label',
      'Election or referendum: ' + choice.itemName +
      '. Change vote');
    pickerButton.setAttribute('data-mnn-focus', 'polling-picker');
    var pickerCopy = helpers.el('span', 'mnn-poll-picker-copy');
    pickerCopy.appendChild(helpers.el('span',
      'mnn-poll-picker-name', choice.itemName));
    pickerCopy.appendChild(helpers.el('span',
      'mnn-poll-picker-meta', mnnPollingChoiceMeta(choice)));
    pickerButton.appendChild(pickerCopy);
    var chevron = helpers.icon('back', 'mnn-icon mnn-poll-chevron');
    pickerButton.appendChild(chevron);
    picker.appendChild(pickerButton);
    var dialog = helpers.el('dialog', 'mnn-poll-dialog');
    dialog.setAttribute('aria-labelledby', 'mnnPollDialogTitle');
    var dialogHead = helpers.el('div', 'mnn-poll-dialog-head');
    var dialogTitle = helpers.el('h3', '', 'Choose a vote');
    dialogTitle.id = 'mnnPollDialogTitle';
    dialogHead.appendChild(dialogTitle);
    var dialogClose = helpers.el('button', 'mnn-poll-dialog-close');
    dialogClose.appendChild(helpers.icon('close', 'mnn-icon'));
    dialogClose.type = 'button';
    dialogClose.setAttribute('aria-label', 'Close vote picker');
    dialogHead.appendChild(dialogClose);
    dialog.appendChild(dialogHead);
    var dialogBody = helpers.el('div', 'mnn-poll-dialog-body');
    ['elections', 'referendums'].forEach(function (sectionKey) {
      var choices = model.pickerChoices.filter(function (entry) {
        return sectionKey === 'referendums'
          ? entry.kind === 'referendum'
          : entry.kind !== 'referendum';
      });
      if (!choices.length) return;
      var groupSection = helpers.el('section',
        'mnn-poll-picker-section');
      groupSection.appendChild(helpers.el('h4',
        'mnn-poll-picker-section-title mnn-poll-picker-section-title--' +
          sectionKey,
        sectionKey === 'referendums' ? 'Referendums' : 'Elections'));
      var list = helpers.el('ul', 'mnn-poll-picker-list');
      choices.forEach(function (entry) {
        var isSelected = entry.key === choice.key;
        var item = helpers.el('li');
        var option = helpers.el('button',
          'mnn-poll-picker-option' + (isSelected ? ' is-selected' : ''));
        option.type = 'button';
        if (isSelected) option.setAttribute('aria-current', 'true');
        var copy = helpers.el('span', 'mnn-poll-picker-copy');
        copy.appendChild(helpers.el('span', 'mnn-poll-picker-name',
          entry.itemName));
        copy.appendChild(helpers.el('span', 'mnn-poll-picker-meta',
          mnnPollingChoiceMeta(entry)));
        option.appendChild(copy);
        if (isSelected) {
          var mark = helpers.el('span', 'mnn-poll-picker-mark');
          mark.appendChild(helpers.icon('vote', 'mnn-icon'));
          mark.appendChild(helpers.el('span', '', 'Selected'));
          option.appendChild(mark);
        }
        option.addEventListener('click', function () {
          mnnPollingSelectChoice(entry, true);
          if (dialog.close) dialog.close();
          else dialog.removeAttribute('open');
          if (options && options.rerender) {
            options.rerender('polling-picker');
          }
        });
        item.appendChild(option);
        list.appendChild(item);
      });
      groupSection.appendChild(list);
      dialogBody.appendChild(groupSection);
    });
    dialog.appendChild(dialogBody);
    picker.appendChild(dialog);
    function closeDialog(returnFocus) {
      if (dialog.open && dialog.close) dialog.close();
      else dialog.removeAttribute('open');
      if (returnFocus && pickerButton.focus) {
        pickerButton.focus({ preventScroll: true });
      }
    }
    dialogClose.addEventListener('click', function () {
      closeDialog(true);
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeDialog(true);
    });
    dialog.addEventListener('close', function () {
      if (pickerButton.isConnected && pickerButton.focus) {
        pickerButton.focus({ preventScroll: true });
      }
    });
    pickerButton.addEventListener('click', function () {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
      var current = dialog.querySelector('[aria-current="true"]') ||
        dialog.querySelector('.mnn-poll-picker-option');
      if (current && current.focus) {
        current.focus({ preventScroll: true });
      }
    });
    section.appendChild(picker);
    section.appendChild(mnnPollingControlsNode(
      doc, state, helpers, options, choice));

    if (!selected) {
      var emptyHistory = helpers.el('section', 'mnn-poll-saved');
      emptyHistory.appendChild(helpers.sectionHead(
        'Saved polls', 'list'));
      emptyHistory.appendChild(helpers.el('p', 'mnn-empty',
        choice.ready
          ? 'No saved polls for this vote yet. Conduct a poll ' +
            'above and it will appear here.'
          : 'No saved polls for this vote yet.'));
      if (mnnPollingUi.error) {
        var emptyError = helpers.el('p', 'mnn-poll-error',
          mnnPollingUi.error);
        emptyError.setAttribute('role', 'alert');
        emptyHistory.appendChild(emptyError);
      }
      if (model.totalPolls &&
          (!options || options.writesEnabled !== false)) {
        var emptyActions = helpers.el('div',
          'mnn-poll-saved-actions');
        var emptyClear = helpers.el('button',
          'mnn-edit-btn mnn-edit-btn--danger-quiet',
          'Clear polling history');
        emptyClear.type = 'button';
        emptyClear.setAttribute('data-mnn-focus',
          'poll-clear-all');
        emptyClear.addEventListener('click', function () {
          mnnPollingUi.confirm = 'clear-all';
          if (options && options.rerender) {
            options.rerender('confirm-clear-all');
          }
        });
        emptyActions.appendChild(emptyClear);
        emptyHistory.appendChild(emptyActions);
        var emptyClearConfirm = mnnPollConfirmNode(
          helpers, options, 'clear-all',
          'Clear every saved poll for the island? ' +
            'This cannot be undone.',
          'Clear history', 'poll-clear-all', function () {
            var result = options && options.onDeletePolls
              ? options.onDeletePolls({ all: true }) : null;
            if (result && result.error) return result;
            mnnPollingUi.lastPollId = null;
            mnnPollingAfterDelete(state, options, 'poll-conduct');
          });
        if (emptyClearConfirm) {
          emptyHistory.appendChild(emptyClearConfirm);
        }
      }
      section.appendChild(emptyHistory);
      return section;
    }

    /* Final result above the latest poll once counted, so
       the projection can be compared with the outcome. */
    if (selected.finalResult) {
      var final = selected.finalResult;
      var finalCard = helpers.el('a', 'mnn-poll-final');
      finalCard.href = final.href;
      helpers.accent(finalCard, final.colour);
      finalCard.setAttribute('aria-label',
        (final.kind === 'referendum'
          ? 'View referendum result for '
          : 'View election results for ') + selected.itemName);
      var finalTop = helpers.el('span', 'mnn-card-top');
      finalTop.appendChild(helpers.el('span', 'mnn-kicker mnn-kicker--election',
        'Final result'));
      finalTop.appendChild(helpers.el('span', 'mnn-card-date',
        'Counted ' + mnnFormatShortDate(final.countedAt)));
      finalCard.appendChild(finalTop);
      var finalBody = helpers.el('span', 'mnn-poll-final-body');
      finalBody.appendChild(mnnPollLogoOrSwatch(doc, helpers, {
        colour: final.colour, logoId: final.logoId,
        isIndependent: final.isIndependent
      }));
      var finalCopy = helpers.el('span', 'mnn-poll-final-copy');
      finalCopy.appendChild(helpers.el('span',
        'mnn-poll-final-outcome',
        final.outcomeLabel + ': ' + final.outcome));
      if (final.detail) {
        finalCopy.appendChild(helpers.el('span',
          'mnn-poll-final-detail', final.detail));
      }
      finalBody.appendChild(finalCopy);
      finalBody.appendChild(helpers.el('span', 'mnn-poll-final-open',
        final.kind === 'referendum' ? 'View result' : 'View results'));
      finalCard.appendChild(finalBody);
      section.appendChild(finalCard);
    }

    /* Latest poll summary: projected winner kept separate
       from the first-preference leader. */
    var summary = helpers.el('section', 'mnn-poll-summary');
    summary.setAttribute('aria-label', 'Latest poll summary');
    summary.appendChild(helpers.sectionHead('Latest poll', 'chart'));
    var stats = helpers.el('div',
      'mnn-stats mnn-poll-summary-stats');
    /* Deliberate value lines, never accidental wraps:
       Yes/No shares, date/time and sample/percent each
       keep their own line, so no orphan am or split
       figure can appear at any width. */
    function addStat(label, lines) {
      var stat = helpers.el('div', 'mnn-stat');
      var value = helpers.el('span', 'mnn-stat-value');
      (Array.isArray(lines) ? lines : [lines]).forEach(
        function (line) {
          value.appendChild(helpers.el('span',
            'mnn-stat-line', line));
        });
      stat.appendChild(value);
      stat.appendChild(helpers.el('span', 'mnn-stat-label', label));
      stats.appendChild(stat);
    }
    if (selected.kind === 'referendum') {
      addStat('Projected outcome', selected.summary.projectedLabel);
      addStat('Latest lean', [
        'Yes ' + domain.pollingShareLabel(selected.summary.yesShare),
        'No ' + domain.pollingShareLabel(selected.summary.noShare)
      ]);
    } else {
      addStat('Projected winner', selected.summary.projectedLabel);
      addStat('First-preference leader', selected.summary.firstLeader
        ? [selected.summary.firstLeader.name,
            selected.summary.firstLeader.shareLabel]
        : 'Not recorded');
    }
    addStat('Latest poll', [
      mnnFormatShortDate(selected.latestAt),
      mnnFormatTime(selected.latestAt)
    ]);
    addStat('Sample', [
      selected.latestPoll.sampleSize + ' of ' +
        selected.latestPoll.electorateSize,
      selected.latestPoll.percent + '% polled'
    ]);
    summary.appendChild(stats);
    section.appendChild(summary);

    /* Latest lean cards, current only, historical muted. */
    var leanSection = helpers.el('section', 'mnn-poll-lean');
    leanSection.appendChild(helpers.sectionHead(
      selected.kind === 'referendum'
        ? 'Latest Yes and No lean' : 'Latest party lean', 'chart'));
    if (selected.kind !== 'referendum') {
      leanSection.appendChild(helpers.el('p', 'mnn-note',
        selected.summary.note.replace('Lines show', 'Shares show')));
    }
    if (selected.kind === 'referendum') {
      var refLean = helpers.el('div', 'mnn-poll-ref-lean');
      selected.lean.forEach(function (side) {
        var row = helpers.el('div', 'mnn-poll-ref-row');
        helpers.accent(row, side.colour);
        row.appendChild(helpers.el('span', 'mnn-poll-ref-name',
          side.name));
        var track = helpers.el('span', 'mnn-poll-ref-track');
        track.setAttribute('aria-hidden', 'true');
        var fill = helpers.el('span', 'mnn-poll-ref-fill');
        fill.style.width =
          Math.max(0, Math.min(100, side.share)) + '%';
        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(helpers.el('span', 'mnn-poll-ref-share',
          side.shareLabel));
        row.appendChild(mnnPollChangeChip(doc, helpers, side.change));
        refLean.appendChild(row);
      });
      leanSection.appendChild(refLean);
    } else if (!selected.lean.length) {
      leanSection.appendChild(helpers.el('p', 'mnn-empty',
        'No party shares recorded for this vote yet.'));
    } else {
      var cards = helpers.el('div', 'mnn-poll-lean-grid');
      selected.lean.forEach(function (row) {
        var card = helpers.el('article', 'mnn-poll-lean-card');
        helpers.accent(card, row.colour);
        var head = helpers.el('div', 'mnn-poll-lean-head');
        if (row.isIndependent && row.candidateName) {
          var person = row.candidateId
            ? mnnIslanderById(state, row.candidateId) : null;
          var avatar = helpers.avatar(
            person ? Object.assign({}, person,
                { name: row.candidateName })
              : { id: row.candidateId || row.candidateName,
                  name: row.candidateName },
            'small', row.colour);
          if (avatar) head.appendChild(avatar);
        } else {
          head.appendChild(mnnPollLogoOrSwatch(doc, helpers, row));
        }
        var name = helpers.el('span', 'mnn-poll-lean-name', row.name);
        name.title = row.name;
        head.appendChild(name);
        card.appendChild(head);
        var figure = helpers.el('div', 'mnn-poll-lean-figure');
        figure.appendChild(helpers.el('span', 'mnn-poll-lean-share',
          row.shareLabel));
        figure.appendChild(mnnPollChangeChip(doc, helpers, row.change));
        card.appendChild(figure);
        var roleRow = mnnPollRoleRow(doc, state, helpers, row);
        if (roleRow) card.appendChild(roleRow);
        cards.appendChild(card);
      });
      leanSection.appendChild(cards);
    }
    if (selected.historicalLean.length) {
      var leanHistory = helpers.el('div', 'mnn-poll-history');
      leanHistory.appendChild(helpers.el('p',
        'mnn-poll-history-head', 'Earlier in this trend'));
      var leanList = helpers.el('ul', 'mnn-poll-history-list');
      selected.historicalLean.forEach(function (row) {
        var item = helpers.el('li', 'mnn-poll-history-item');
        item.appendChild(mnnPollLogoOrSwatch(doc, helpers, row));
        item.appendChild(helpers.el('span', '',
          row.name + (row.role && row.role.name
            ? ' (' + row.role.name + ', ' + row.role.roleLabel + ')'
            : '') + ' last recorded ' + row.shareLabel + ' on ' +
          mnnFormatShortDate(row.lastAt) + ' · Not in latest poll'));
        leanList.appendChild(item);
      });
      leanHistory.appendChild(leanList);
      leanSection.appendChild(leanHistory);
    }
    section.appendChild(leanSection);

    /* Graphs: first preferences and 2PP behind one toggle,
       stacked in one cell so switching does not move the
       page below. Exact figures sit in each chart card. */
    var graphSection = helpers.el('section', 'mnn-poll-graphs');
    graphSection.appendChild(helpers.sectionHead(
      'Sentiment over time', 'chart'));
    var panels = {};
    function syncChartData() {
      Array.prototype.forEach.call(
        graphSection.querySelectorAll('.mnn-poll-data-btn'),
        function (toggle) {
          toggle.setAttribute('aria-expanded',
            String(mnnPollingChartDataOpen));
          toggle.textContent = mnnPollingChartDataOpen
            ? 'Hide chart data' : 'Show chart data';
        });
      Array.prototype.forEach.call(
        graphSection.querySelectorAll('.mnn-poll-table-wrap'),
        function (wrap) { wrap.hidden = !mnnPollingChartDataOpen; });
    }
    function chartPanel(isTcp) {
      var panel = helpers.el('section', 'mnn-poll-panel');
      var series = isTcp ? selected.tcpSeries : selected.firstSeries;
      if (isTcp && selected.tcpPollCount === 0) {
        panel.appendChild(helpers.el('p', 'mnn-note',
          'No two-candidate-preferred result was recorded for ' +
          'these polls. Polls conducted from now on record the ' +
          'final two after preferences are distributed.'));
        var hypoNone = mnnPollHypotheticalNode(doc, helpers, selected);
        if (hypoNone) panel.appendChild(hypoNone);
        return panel;
      }
      panel.appendChild(mnnPollChart(doc, helpers, selected,
        series, isTcp));
      var noteText;
      if (isTcp) {
        var latestTcp = null;
        selected.polls.forEach(function (poll) {
          if ((poll.tcpShares || []).length === 2) latestTcp = poll;
        });
        noteText = 'Each line is a party that reached the final ' +
          'two in that poll, after preferences were distributed. ' +
          'The final two can change between polls, so a line ' +
          'breaks where a party was not in the final two.';
        if (latestTcp) {
          noteText += ' Latest final two: ' +
            latestTcp.tcpShares.map(function (row) {
              return domain.pollingPartyDisplayName(
                state, row, latestTcp) + ' ' +
                domain.pollingShareLabel(row.share);
            }).join(' and ') +
            '. Those two add to 100% before rounding; displayed ' +
            'shares may add to 99.9% or 100.1%.';
        }
        if (selected.tcpPollCount < selected.pollCount) {
          var missing = selected.pollCount - selected.tcpPollCount;
          noteText += ' ' + missing + (missing === 1
            ? ' earlier poll has' : ' earlier polls have') +
            ' no two-candidate-preferred result recorded.';
        }
      } else {
        noteText = selected.summary.note;
        if (selected.pollCount === 1) {
          noteText += ' One poll so far. Poll again later and ' +
            'the trend line will grow.';
        }
      }
      panel.appendChild(helpers.el('p', 'mnn-note', noteText));
      panel.appendChild(mnnPollLegend(doc, helpers, series, isTcp));
      if (isTcp) {
        var hypo = mnnPollHypotheticalNode(doc, helpers, selected);
        if (hypo) panel.appendChild(hypo);
      }
      var toggle = helpers.el('button', 'mnn-poll-data-btn',
        mnnPollingChartDataOpen
          ? 'Hide chart data' : 'Show chart data');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded',
        String(mnnPollingChartDataOpen));
      toggle.addEventListener('click', function () {
        mnnPollingChartDataOpen = !mnnPollingChartDataOpen;
        syncChartData();
      });
      panel.appendChild(toggle);
      panel.appendChild(mnnPollChartTable(doc, helpers, selected,
        series, isTcp));
      return panel;
    }
    if (selected.kind !== 'referendum') {
      var segmented = helpers.el('div', 'mnn-poll-segmented');
      segmented.setAttribute('role', 'group');
      segmented.setAttribute('aria-label', 'Graph type');
      [['first-preferences', 'First preferences'],
        ['two-candidate-preferred', 'Two-candidate preferred']]
        .forEach(function (choice) {
          var button = helpers.el('button', 'mnn-poll-segment' +
            (mnnPollingGraphMode === choice[0] ? ' is-selected' : ''),
            choice[1]);
          button.type = 'button';
          button.setAttribute('aria-pressed',
            String(mnnPollingGraphMode === choice[0]));
          button.addEventListener('click', function () {
            if (mnnPollingGraphMode === choice[0]) return;
            mnnPollingGraphMode = choice[0];
            Array.prototype.forEach.call(
              segmented.querySelectorAll('.mnn-poll-segment'),
              function (segment, index) {
                var active = index ===
                  (choice[0] === 'first-preferences' ? 0 : 1);
                segment.classList.toggle('is-selected', active);
                segment.setAttribute('aria-pressed', String(active));
              });
            Object.keys(panels).forEach(function (key) {
              var active = key === choice[0];
              panels[key].hidden = !active;
              if (active) panels[key].removeAttribute('aria-hidden');
              else panels[key].setAttribute('aria-hidden', 'true');
            });
          });
          segmented.appendChild(button);
        });
      graphSection.appendChild(segmented);
    }
    var stack = helpers.el('div', 'mnn-poll-graph-stack');
    panels['first-preferences'] = chartPanel(false);
    stack.appendChild(panels['first-preferences']);
    if (selected.kind !== 'referendum') {
      panels['two-candidate-preferred'] = chartPanel(true);
      stack.appendChild(panels['two-candidate-preferred']);
      Object.keys(panels).forEach(function (key) {
        var active = key === mnnPollingGraphMode;
        panels[key].hidden = !active;
        if (!active) panels[key].setAttribute('aria-hidden', 'true');
      });
    }
    graphSection.appendChild(stack);
    section.appendChild(graphSection);

    /* Saved polls, compact, grouped by day, newest first.
       Snapshots stay even if the vote is later deleted.
       Deleting polls is handled here with the conduct
       controls above. */
    var savedSection = helpers.el('section', 'mnn-poll-saved');
    savedSection.appendChild(helpers.sectionHead(
      'Saved polls', 'list'));
    var savedToggle = helpers.el('button', 'mnn-poll-saved-btn',
      (mnnPollingSavedOpen ? 'Hide saved polls' : 'Show saved polls') +
      ' (' + selected.saved.length + ')');
    savedToggle.type = 'button';
    savedToggle.setAttribute('aria-expanded',
      String(mnnPollingSavedOpen));
    savedToggle.setAttribute('data-mnn-focus',
      'poll-saved-toggle');
    savedSection.appendChild(savedToggle);
    if (mnnPollingUi.error) {
      var savedError = helpers.el('p', 'mnn-poll-error',
        mnnPollingUi.error);
      savedError.setAttribute('role', 'alert');
      savedSection.appendChild(savedError);
    }
    var savedList = helpers.el('div', 'mnn-poll-saved-list');
    savedList.hidden = !mnnPollingSavedOpen;
    var savedDay = '';
    selected.saved.forEach(function (poll) {
      var day = mnnFormatDay(poll.conductedAt);
      if (day !== savedDay) {
        savedDay = day;
        savedList.appendChild(helpers.el('h3',
          'mnn-poll-saved-day', day));
      }
      var row = helpers.el('div', 'mnn-poll-saved-row');
      var time = helpers.el('time', 'mnn-poll-saved-time',
        mnnFormatTime(poll.conductedAt));
      time.setAttribute('datetime',
        new Date(poll.conductedAt).toISOString());
      time.title = mnnFormatDateTime(poll.conductedAt);
      row.appendChild(time);
      var outcome = helpers.el('span', 'mnn-poll-saved-outcome');
      if (poll.logoRow) {
        outcome.appendChild(
          mnnPollLogoOrSwatch(doc, helpers, poll.logoRow));
      } else if (poll.colour) {
        var dot = helpers.el('span', 'mnn-poll-saved-dot');
        dot.setAttribute('aria-hidden', 'true');
        helpers.accent(dot, poll.colour);
        outcome.appendChild(dot);
      }
      var copy = helpers.el('span', 'mnn-poll-saved-copy');
      copy.appendChild(helpers.el('span', 'mnn-poll-saved-label',
        poll.outcome));
      if (poll.detail) {
        copy.appendChild(helpers.el('span', 'mnn-poll-saved-detail',
          poll.detail));
      }
      outcome.appendChild(copy);
      row.appendChild(outcome);
      var sample = helpers.el('span', 'mnn-poll-saved-sample',
        poll.percent + '% · ' + poll.sampleSize);
      sample.title = poll.percent + '% polled, ' + poll.sampleSize +
        ' of ' + poll.electorateSize + ' islanders';
      row.appendChild(sample);
      if (!options || options.writesEnabled !== false) {
        var deleteButton = helpers.el('button',
          'mnn-edit-btn mnn-poll-delete-btn', 'Delete');
        deleteButton.type = 'button';
        deleteButton.setAttribute('aria-label',
          'Delete poll from ' +
          mnnFormatDateTime(poll.conductedAt));
        var deleteFocus = 'poll-delete-' + poll.id;
        deleteButton.setAttribute('data-mnn-focus', deleteFocus);
        (function (pollId, focusKey) {
          deleteButton.addEventListener('click', function () {
            mnnPollingUi.confirm = 'delete-' + pollId;
            mnnPollingUi.error = '';
            if (options && options.rerender) {
              options.rerender('confirm-delete-' + pollId);
            }
          });
        })(poll.id, deleteFocus);
        row.appendChild(deleteButton);
      }
      savedList.appendChild(row);
      var deleteConfirm = mnnPollConfirmNode(helpers, options,
        'delete-' + poll.id,
        'Delete this saved poll? This cannot be undone.',
        'Delete poll', 'poll-delete-' + poll.id,
        (function (pollId) {
          return function () {
            var result = options && options.onDeletePolls
              ? options.onDeletePolls({ pollId: pollId }) : null;
            if (result && result.error) return result;
            if (mnnPollingUi.lastPollId === pollId) {
              mnnPollingUi.lastPollId = null;
            }
            mnnPollingAfterDelete(state, options,
              'poll-saved-toggle');
          };
        })(poll.id));
      if (deleteConfirm) savedList.appendChild(deleteConfirm);
    });
    savedSection.appendChild(savedList);
    if (!options || options.writesEnabled !== false) {
      var savedActions = helpers.el('div', 'mnn-poll-saved-actions');
      var groupDelete = helpers.el('button',
        'mnn-edit-btn mnn-edit-btn--danger-quiet',
        'Delete polling for this vote');
      groupDelete.type = 'button';
      groupDelete.setAttribute('data-mnn-focus',
        'poll-delete-group');
      groupDelete.addEventListener('click', function () {
        mnnPollingUi.confirm = 'delete-group';
        if (options && options.rerender) {
          options.rerender('confirm-delete-group');
        }
      });
      savedActions.appendChild(groupDelete);
      var clearAll = helpers.el('button',
        'mnn-edit-btn mnn-edit-btn--danger-quiet',
        'Clear polling history');
      clearAll.type = 'button';
      clearAll.setAttribute('data-mnn-focus', 'poll-clear-all');
      clearAll.addEventListener('click', function () {
        mnnPollingUi.confirm = 'clear-all';
        if (options && options.rerender) {
          options.rerender('confirm-clear-all');
        }
      });
      savedActions.appendChild(clearAll);
      savedSection.appendChild(savedActions);
      /* The desk model carries itemName and itemId. Reading
         name or id here printed undefined and sent an
         undefined delete scope. No verified item id means
         no destructive confirmation at all. */
      var groupConfirm = selected.itemId
        ? mnnPollConfirmNode(helpers, options,
        'delete-group',
        'Delete every saved poll for ' +
          (mnnText(selected.itemName) || 'this vote') +
          '? This cannot be undone.',
        'Delete polling', 'poll-delete-group', function () {
          var result = options && options.onDeletePolls
            ? options.onDeletePolls({
              kind: selected.kind, itemId: selected.itemId
            }) : null;
          if (result && result.error) return result;
          mnnPollingUi.lastPollId = null;
          mnnPollingAfterDelete(state, options, 'poll-conduct');
        }) : null;
      if (groupConfirm) savedSection.appendChild(groupConfirm);
      var clearConfirm = mnnPollConfirmNode(helpers, options,
        'clear-all',
        'Clear every saved poll for the island? ' +
          'This cannot be undone.',
        'Clear history', 'poll-clear-all', function () {
          var result = options && options.onDeletePolls
            ? options.onDeletePolls({ all: true }) : null;
          if (result && result.error) return result;
          mnnPollingUi.lastPollId = null;
          mnnPollingAfterDelete(state, options, 'poll-conduct');
        });
      if (clearConfirm) savedSection.appendChild(clearConfirm);
    }
    savedToggle.addEventListener('click', function () {
      mnnPollingSavedOpen = !mnnPollingSavedOpen;
      savedToggle.setAttribute('aria-expanded',
        String(mnnPollingSavedOpen));
      savedToggle.textContent =
        (mnnPollingSavedOpen
          ? 'Hide saved polls' : 'Show saved polls') +
        ' (' + selected.saved.length + ')';
      savedList.hidden = !mnnPollingSavedOpen;
    });
    section.appendChild(savedSection);
    return section;
  }

  /* ---------- Rendering ---------- */

  var mnnLiveUi = { id: '', stage: 'ready', roundIndex: 0,
    confirmed: false, error: '', committing: false };

  function mnnRender(doc, state, route, options) {
    options = options || {};
    function mnnEl(tag, className, text) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (typeof text === 'string') node.textContent = text;
      return node;
    }
    function mnnIcon(name, className) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = doc.createElementNS
        ? doc.createElementNS(ns, 'svg') : doc.createElement('svg');
      svg.setAttribute('class', className || 'mnn-icon');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      var use = doc.createElementNS
        ? doc.createElementNS(ns, 'use') : doc.createElement('use');
      use.setAttribute('href', '#icon-' + name);
      svg.appendChild(use);
      return svg;
    }
    function mnnAccent(node, colour) {
      node.style.setProperty('--party-colour', mnnColour(colour));
      if (identity.setChartColourVars) {
        identity.setChartColourVars(node, mnnColour(colour));
      }
      return node;
    }
    function mnnAvatar(person, size, colour) {
      if (!person || !identity.createTemplateAvatar) return null;
      return identity.createTemplateAvatar(
        doc, person, size, mnnColour(colour));
    }
    function mnnLogo(colour, logoId, size) {
      if (!identity.createPartyLogo ||
          typeof logoId !== 'number') return null;
      return identity.createPartyLogo(
        doc, mnnColour(colour), logoId, size || 'small');
    }

    function mnnCoverPortrait(person, known, name, colour, size) {
      if (known && person) {
        var avatar = mnnAvatar(person, size, colour);
        if (avatar) return avatar;
      }
      var disc = mnnEl('span',
        'mnn-cover-initial mnn-cover-initial--' + size,
        (name || '?').trim().charAt(0).toUpperCase() || '?');
      mnnAccent(disc, colour);
      disc.setAttribute('aria-hidden', 'true');
      return disc;
    }
    function mnnCoverLogo(leader) {
      if (!leader.isIndependent) {
        var logo = mnnLogo(leader.colour, leader.logoId, 'small');
        if (logo) {
          logo.setAttribute('class',
            (logo.getAttribute('class') || '') +
            ' mnn-cover-logo');
          return logo;
        }
      }
      var badge = mnnEl('span', 'mnn-cover-logo-fallback',
        (leader.partyName || '?').trim().charAt(0)
          .toUpperCase() || '?');
      mnnAccent(badge, leader.colour);
      badge.setAttribute('aria-hidden', 'true');
      return badge;
    }
    /* Newspaper cover plate for a counted result. The
       cover itself is visual only: leader faces and party
       icons, or the referendum Yes and No shares, with no
       name or party text. The whole plate is one labelled
       image, so assistive tech hears the caption once. */
    function mnnCoverNode(cover, variant) {
      if (!cover) return null;
      var figure = mnnEl('span',
        'mnn-cover mnn-cover--' + (variant || 'card') +
        (cover.outcome === 'tied' ? ' mnn-cover--tied' : ''));
      figure.setAttribute('role', 'img');
      figure.setAttribute('aria-label', cover.caption);
      var art = mnnEl('span', 'mnn-cover-art');
      art.setAttribute('aria-hidden', 'true');
      var bands = mnnEl('span', 'mnn-cover-bands');
      if (cover.kind === 'referendum') {
        [['yes', cover.yesShare, MNN_YES_COLOUR],
          ['no', cover.noShare, MNN_NO_COLOUR]
        ].forEach(function (side) {
          var band = mnnEl('span',
            'mnn-cover-band mnn-cover-band--' + side[0]);
          band.style.flexGrow =
            String(Math.max(side[1], 2));
          mnnAccent(band, side[2]);
          bands.appendChild(band);
        });
      } else {
        cover.leaders.forEach(function (leader) {
          var band = mnnEl('span', 'mnn-cover-band');
          mnnAccent(band, leader.colour);
          bands.appendChild(band);
        });
      }
      art.appendChild(bands);
      var top = mnnEl('span', 'mnn-cover-top');
      top.appendChild(mnnEl('span', 'mnn-cover-stamp',
        cover.electionName +
        (cover.dateLabel ? ' · ' + cover.dateLabel : '')));
      if (identity.createIslandFlag) {
        var flag = mnnEl('span', 'mnn-cover-flag');
        flag.appendChild(identity.createIslandFlag(
          doc, cover.flagIndex));
        top.appendChild(flag);
      }
      art.appendChild(top);
      if (cover.kind === 'referendum') {
        var outcome = mnnEl('span',
          'mnn-cover-outcome mnn-cover-outcome--' +
          cover.outcome);
        [['yes', 'Yes', cover.yes, cover.yesShareLabel],
          ['no', 'No', cover.no, cover.noShareLabel]
        ].forEach(function (side) {
          var cell = mnnEl('span', 'mnn-cover-side' +
            (cover.outcome === side[0]
              ? ' mnn-cover-side--winner' : '') +
            (cover.outcome === 'tied'
              ? ' mnn-cover-side--tied' : ''));
          cell.appendChild(mnnEl('span',
            'mnn-cover-side-label', side[1]));
          cell.appendChild(mnnEl('span',
            'mnn-cover-side-share', side[3]));
          cell.appendChild(mnnEl('span',
            'mnn-cover-side-votes',
            side[2] + (side[2] === 1 ? ' vote' : ' votes')));
          outcome.appendChild(cell);
        });
        art.appendChild(outcome);
      } else {
      var leaders = mnnEl('span', 'mnn-cover-leaders');
      leaders.setAttribute('data-count',
        String(Math.min(cover.leaders.length, 4)));
      cover.leaders.slice(0, 4).forEach(function (leader) {
        var item = mnnEl('span', 'mnn-cover-leader');
        var portraitWrap = mnnEl('span',
          'mnn-cover-portrait-wrap');
        portraitWrap.appendChild(mnnCoverPortrait(
          leader.person, leader.personKnown, leader.name,
          leader.colour, variant === 'card' ? 'regular' : 'large'));
        portraitWrap.appendChild(mnnCoverLogo(leader));
        item.appendChild(portraitWrap);
        leaders.appendChild(item);
      });
      if (cover.leaders.length > 4) {
        leaders.appendChild(mnnEl('span', 'mnn-cover-more',
          '+' + (cover.leaders.length - 4)));
      }
      art.appendChild(leaders);
      }
      if (cover.cabinet.length) {
        var strip = mnnEl('span', 'mnn-cover-cabinet');
        strip.appendChild(mnnEl('span',
          'mnn-cover-cabinet-label',
          'Cabinet of ' + cover.cabinetCount));
        var faces = mnnEl('span', 'mnn-cover-faces');
        cover.cabinet.slice(0, 6).forEach(function (entry) {
          faces.appendChild(mnnCoverPortrait(entry.person,
            entry.personKnown, entry.ministerName,
            entry.colour, 'small'));
        });
        if (cover.cabinet.length > 6) {
          faces.appendChild(mnnEl('span', 'mnn-cover-more',
            '+' + (cover.cabinet.length - 6)));
        }
        strip.appendChild(faces);
        art.appendChild(strip);
      }
      figure.appendChild(art);
      return figure;
    }
    function mnnBylineRow(model, item) {
      var row = mnnEl('div', 'mnn-byline');
      var reporterId = item && item.reporterName &&
        item.reporterCountedAt === item.countedAt
        ? item.reporterId : '';
      var reporter = reporterId
        ? mnnIslanderById(state, reporterId) : null;
      if (reporter) {
        var avatar = mnnAvatar(reporter, 'small',
          model.winnerColour || MNN_DEFAULT_COLOUR);
        if (avatar) row.appendChild(avatar);
      }
      var copy = mnnEl('span', 'mnn-byline-copy');
      copy.appendChild(mnnEl('span', 'mnn-byline-name', model.byline));
      copy.appendChild(mnnEl('span', 'mnn-dateline', model.dateline));
      row.appendChild(copy);
      return row;
    }
    function mnnStoryCardNode(card, lead) {
      var link = mnnEl('a', lead ? 'mnn-lead-card' : 'mnn-card');
      link.href = card.href;
      mnnAccent(link, card.colour);
      var top = mnnEl('span', 'mnn-card-top');
      top.appendChild(mnnIcon(
        card.kind === 'election' ? 'vote'
          : card.kind === 'appointment' ? 'crown' : 'scale',
        'mnn-icon'));
      top.appendChild(mnnEl('span',
        'mnn-kicker mnn-kicker--' + card.kind, card.kicker));
      if (card.dateLabel) {
        top.appendChild(mnnEl('span', 'mnn-card-date', card.dateLabel));
      }
      link.appendChild(top);
      if (card.cover) {
        link.appendChild(mnnCoverNode(card.cover,
          lead ? 'lead' : 'card'));
      }
      link.appendChild(mnnEl(lead ? 'h2' : 'h3',
        'mnn-card-headline', card.headline));
      link.appendChild(mnnEl('span', 'mnn-card-summary', card.summary));
      return link;
    }
    function mnnEmptyNote(text) {
      return mnnEl('p', 'mnn-empty', text);
    }
    function mnnSectionHead(title, iconName) {
      var head = mnnEl('div', 'mnn-section-head');
      head.appendChild(mnnIcon(iconName, 'mnn-icon'));
      head.appendChild(mnnEl('h2', 'mnn-section-title', title));
      return head;
    }
    function mnnBarRow(row, formal) {
      var wrap = mnnEl('div', 'mnn-bar-row');
      mnnAccent(wrap, row.colour);
      var head = mnnEl('div', 'mnn-bar-head');
      var avatar = mnnAvatar(row.person, 'small', row.colour);
      if (avatar) head.appendChild(avatar);
      if (!row.isIndependent) {
        var logo = mnnLogo(row.colour, row.logoId, 'small');
        if (logo) head.appendChild(logo);
      }
      var names = mnnEl('span', 'mnn-bar-names');
      var nameLine = mnnEl('span', 'mnn-bar-name', row.name);
      if (row.elected) {
        nameLine.appendChild(mnnEl('span', 'mnn-elected-tag', 'Elected'));
      }
      names.appendChild(nameLine);
      names.appendChild(mnnEl('span', 'mnn-bar-party', row.partyName));
      head.appendChild(names);
      head.appendChild(mnnEl('span', 'mnn-bar-figure',
        row.shareLabel + ' · ' + row.votes +
        (row.votes === 1 ? ' vote' : ' votes')));
      wrap.appendChild(head);
      var track = mnnEl('div', 'mnn-bar-track');
      track.setAttribute('aria-hidden', 'true');
      var fill = mnnEl('span', 'mnn-bar-fill');
      fill.style.width = Math.max(0, Math.min(100, row.share)) + '%';
      track.appendChild(fill);
      wrap.appendChild(track);
      wrap.setAttribute('aria-label', row.name + ', ' + row.partyName +
        ', ' + row.votes + ' of ' + formal + ' formal votes, ' +
        row.shareLabel);
      return wrap;
    }
    function mnnDownloadButton(label, iconName, makeImage, filename) {
      var wrap = mnnEl('span', 'mnn-download-wrap');
      var button = mnnEl('button', 'mnn-download-btn');
      button.type = 'button';
      button.appendChild(mnnIcon(iconName, 'mnn-icon'));
      var shareLabel = label;
      if (typeof navigator !== 'undefined' && navigator.share &&
          /Android|iPhone|iPad|iPod|Mobile/i.test(
            navigator.userAgent || '')) {
        shareLabel = label.replace(/^Download /, 'Share ');
      }
      button.appendChild(mnnEl('span', '', shareLabel));
      var status = mnnEl('span', 'mnn-download-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      var busy = false;
      button.addEventListener('click', function () {
        if (busy) return;
        var image;
        try {
          image = makeImage();
        } catch (error) {
          status.textContent =
            'That image could not be prepared. Try again.';
          return;
        }
        busy = true;
        button.disabled = true;
        status.textContent = 'Preparing image.';
        mnnDownloadImage(image, filename, function (message) {
          busy = false;
          button.disabled = false;
          status.textContent = message;
        }, { title: label.replace(/^Download /, '') });
      });
      wrap.appendChild(button);
      wrap.appendChild(status);
      return wrap;
    }
    function mnnSafeFilename(value) {
      var name = String(value || 'election').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      return name || 'election';
    }

    var fragment = doc.createDocumentFragment();

    if (!state) {
      var noIsland = mnnEl('section', 'mnn-story');
      noIsland.appendChild(mnnEl('p', 'mnn-kicker', 'MNN'));
      var noTitle = mnnEl('h1', 'mnn-headline', 'No island yet');
      noTitle.setAttribute('tabindex', '-1');
      noTitle.setAttribute('data-mnn-title', '');
      noIsland.appendChild(noTitle);
      noIsland.appendChild(mnnEl('p', 'mnn-lede',
        'Set up your island in the tool first. Counted results ' +
        'will be published here as stories.'));
      var toolLink = mnnEl('a', 'back-btn');
      toolLink.href = '../index.html';
      toolLink.appendChild(mnnIcon('back', 'mnn-icon'));
      toolLink.appendChild(mnnEl('span', '', 'Back to Atrium'));
      noIsland.appendChild(toolLink);
      fragment.appendChild(noIsland);
      return fragment;
    }

    if (route.name === 'front') {
      var front = mnnFrontModel(state);
      var frontSection = mnnEl('section', 'mnn-front');
      if (!front.lead && !front.cards.length) {
        var emptyTitle = mnnEl('h1', 'mnn-headline',
          'No stories yet');
        emptyTitle.setAttribute('tabindex', '-1');
        emptyTitle.setAttribute('data-mnn-title', '');
        frontSection.appendChild(emptyTitle);
        frontSection.appendChild(mnnEmptyNote(
          'Count an election or referendum, or appoint an ' +
          'official, in the tool and the story will lead ' +
          'this page.'));
      } else {
        var frontTitle = mnnEl('h1', 'mnn-front-title', 'Latest stories');
        frontTitle.setAttribute('tabindex', '-1');
        frontTitle.setAttribute('data-mnn-title', '');
        frontSection.appendChild(frontTitle);
        if (front.lead) {
          var lead = front.lead;
          var leadCard = mnnStoryCardNode({
            kind: lead.kind, href: lead.href, kicker: lead.kicker,
            headline: lead.headline,
            summary: lead.lede, cover: lead.cover,
            dateLabel: lead.dateLabel,
            colour: lead.kind === 'referendum'
              ? (lead.outcome === 'yes'
                ? MNN_YES_COLOUR : MNN_NO_COLOUR)
              : lead.winnerColour,
            outcome: lead.outcome
          }, true);
          var leadVisuals = mnnEl('span', 'mnn-lead-visuals');
          if (lead.cover || lead.kind !== 'election') {
            leadVisuals = null;
          }
          if (leadVisuals) {
            var leadAvatar = mnnAvatar(
              lead.winnerPerson, 'large', lead.winnerColour);
            if (leadAvatar) {
              leadVisuals.appendChild(leadAvatar);
            }
            if (!lead.winnerIndependent) {
              var leadLogo = mnnLogo(
                lead.winnerColour, lead.winnerLogoId, 'regular');
              if (leadLogo) {
                leadVisuals.appendChild(leadLogo);
              }
            }
          }
          if (leadVisuals && leadVisuals.childNodes.length) {
            leadCard.insertBefore(leadVisuals, leadCard.childNodes[1]);
          }
          frontSection.appendChild(leadCard);
        }
        if (front.cards.length) {
          frontSection.appendChild(
            mnnSectionHead('More stories', 'news'));
          var grid = mnnEl('div', 'mnn-card-grid');
          front.cards.forEach(function (card) {
            grid.appendChild(mnnStoryCardNode(card, false));
          });
          frontSection.appendChild(grid);
        }
      }
      fragment.appendChild(frontSection);
      return fragment;
    }

    if (route.name === 'elections' || route.name === 'referendums' ||
        route.name === 'appointments') {
      var section = mnnSectionModel(state, route.name);
      var sectionWrap = mnnEl('section', 'mnn-front');
      var sectionTitle = mnnEl('h1', 'mnn-front-title', section.title);
      sectionTitle.setAttribute('tabindex', '-1');
      sectionTitle.setAttribute('data-mnn-title', '');
      sectionWrap.appendChild(sectionTitle);
      if (!section.cards.length) {
        sectionWrap.appendChild(mnnEmptyNote(
          route.name === 'elections'
            ? 'No counted elections yet.'
            : route.name === 'appointments'
              ? 'No appointments yet. Appoint an official in ' +
                'the tool and the story will appear here.'
              : 'No counted referendums yet.'));
      } else {
        var sectionGrid = mnnEl('div', 'mnn-card-grid');
        section.cards.forEach(function (card) {
          sectionGrid.appendChild(mnnStoryCardNode(card, false));
        });
        sectionWrap.appendChild(sectionGrid);
      }
      fragment.appendChild(sectionWrap);
      return fragment;
    }

    if (route.name === 'polling') {
      fragment.appendChild(mnnPollingNode(doc, state, {
        el: mnnEl, icon: mnnIcon, accent: mnnAccent,
        avatar: mnnAvatar, logo: mnnLogo,
        sectionHead: mnnSectionHead
      }, options, route));
      return fragment;
    }

    if (route.name === 'history') {
      fragment.appendChild(mnnHistoryNode(doc, state, {
        el: mnnEl, icon: mnnIcon, accent: mnnAccent,
        avatar: mnnAvatar, logo: mnnLogo,
        sectionHead: mnnSectionHead
      }, options));
      return fragment;
    }

    if (route.name === 'live') {
      fragment.appendChild(mnnLiveNode(doc, state, route.id, {
        el: mnnEl, icon: mnnIcon, accent: mnnAccent,
        avatar: mnnAvatar, logo: mnnLogo,
        sectionHead: mnnSectionHead
      }, options));
      return fragment;
    }

    if (route.name === 'election') {
      var election = null;
      (state.elections || []).forEach(function (item) {
        if (item.id === route.id) election = item;
      });
      if (!election || !mnnIsCountedElection(election)) {
        fragment.appendChild(mnnNotCountedNode(doc, mnnEl,
          election ? election.name : 'Election'));
        return fragment;
      }
      fragment.appendChild(mnnElectionStoryNode(
        doc, state, election, {
          el: mnnEl, icon: mnnIcon, accent: mnnAccent,
          avatar: mnnAvatar, logo: mnnLogo,
          coverNode: mnnCoverNode,
          bylineRow: mnnBylineRow,
          sectionHead: mnnSectionHead, barRow: mnnBarRow,
          downloadButton: mnnDownloadButton,
          safeFilename: mnnSafeFilename
        }));
      return fragment;
    }

    if (route.name === 'appointment') {
      var appointmentStory = null;
      mnnAppointmentStories(state).forEach(function (story) {
        if (story.id === route.id) appointmentStory = story;
      });
      if (!appointmentStory) {
        var missing = mnnEl('section', 'mnn-story');
        missing.appendChild(mnnEl('p', 'mnn-kicker', 'MNN'));
        var missingTitle = mnnEl('h1', 'mnn-headline',
          'Appointment not found');
        missingTitle.setAttribute('tabindex', '-1');
        missingTitle.setAttribute('data-mnn-title', '');
        missing.appendChild(missingTitle);
        missing.appendChild(mnnEl('p', 'mnn-lede',
          'This appointment story no longer exists.'));
        var missingLink = mnnEl('a', 'mnn-text-link',
          'More appointments');
        missingLink.href = '#/appointments';
        missing.appendChild(missingLink);
        fragment.appendChild(missing);
        return fragment;
      }
      fragment.appendChild(mnnAppointmentStoryNode(
        doc, state, appointmentStory, {
          el: mnnEl, icon: mnnIcon, accent: mnnAccent,
          avatar: mnnAvatar, logo: mnnLogo,
          coverNode: mnnCoverNode,
          bylineRow: mnnBylineRow,
          sectionHead: mnnSectionHead,
          downloadButton: mnnDownloadButton,
          safeFilename: mnnSafeFilename
        }));
      return fragment;
    }

    if (route.name === 'referendum') {
      var ref = null;
      (state.referendums || []).forEach(function (item) {
        if (item.id === route.id) ref = item;
      });
      if (!ref || !mnnIsCountedReferendum(ref)) {
        fragment.appendChild(mnnNotCountedNode(doc, mnnEl,
          ref ? ref.question : 'Referendum'));
        return fragment;
      }
      fragment.appendChild(mnnReferendumStoryNode(
        doc, state, ref, {
          el: mnnEl, icon: mnnIcon, accent: mnnAccent,
          avatar: mnnAvatar, logo: mnnLogo,
          coverNode: mnnCoverNode, bylineRow: mnnBylineRow,
          sectionHead: mnnSectionHead
        }));
      return fragment;
    }

    return fragment;
  }


  function mnnLiveNode(doc, state, electionId, helpers, options) {
    var mnnEl = helpers.el;
    var section = mnnEl('section', 'mnn-story mnn-live');
    var election = null;
    (state.elections || []).forEach(function (item) {
      if (item.id === electionId) election = item;
    });
    if (mnnLiveUi.id !== electionId) {
      mnnLiveUi = { id: electionId, stage: 'ready', roundIndex: 0,
        confirmed: false, error: '', committing: false,
        timerToken: 0 };
    }
    function statusLabel() {
      if (!election) return 'Not found';
      if (mnnIsCountedElection(election)) return 'Counted';
      if (!options.writesEnabled) return 'Read only';
      if (mnnLiveUi.stage === 'revealing') return 'Counting';
      if (mnnLiveUi.stage === 'tie') return 'Decision needed';
      return 'Ready to count';
    }
    var head = mnnEl('header', 'mnn-live-head');
    var headTop = mnnEl('div', 'mnn-live-head-top');
    var kicker = mnnEl('p', 'mnn-kicker mnn-kicker--live');
    kicker.appendChild(mnnEl('span', 'mnn-live-dot'));
    kicker.appendChild(doc.createTextNode('MNN live count'));
    headTop.appendChild(kicker);
    headTop.appendChild(mnnEl('span', 'mnn-live-status',
      statusLabel()));
    head.appendChild(headTop);
    var heading = mnnEl('h1', 'mnn-headline mnn-live-title',
      election ? election.name : 'Election not found');
    heading.setAttribute('tabindex', '-1');
    heading.setAttribute('data-mnn-title', '');
    head.appendChild(heading);
    if (election) {
      var office = election.kind === 'cabinet'
        ? (mnnText(election.winnerTitle) || 'President') +
          ' and government'
        : (mnnText(election.winnerTitle) || 'Winner');
      head.appendChild(mnnEl('p', 'mnn-live-office', office));
    }
    section.appendChild(head);
    function toolLink(label, primary) {
      var isBack = label.indexOf('Back ') === 0;
      var link = mnnEl('a', primary
        ? 'mnn-live-btn mnn-live-btn--primary'
        : (isBack ? 'back-btn' : 'mnn-live-btn'));
      link.href = '../index.html#elections/election/' +
        encodeURIComponent(electionId);
      if (isBack && !primary) {
        link.appendChild(helpers.icon('back', 'mnn-icon'));
      }
      link.appendChild(mnnEl('span', '', label));
      return link;
    }
    function panel(kind) {
      var node = mnnEl('div', 'mnn-live-panel' +
        (kind ? ' mnn-live-panel--' + kind : ''));
      section.appendChild(node);
      return node;
    }
    function messagePanel(kind, title, text, actions) {
      var node = panel(kind);
      var row = mnnEl('div', 'mnn-live-message');
      var mark = mnnEl('span', 'mnn-live-message-mark');
      mark.appendChild(helpers.icon(
        kind === 'locked' ? 'vote' : 'news', 'mnn-icon'));
      row.appendChild(mark);
      var copy = mnnEl('div', 'mnn-live-message-copy');
      copy.appendChild(mnnEl('h2', 'mnn-live-panel-title', title));
      copy.appendChild(mnnEl('p', 'mnn-live-message-text', text));
      row.appendChild(copy);
      node.appendChild(row);
      if (actions && actions.length) {
        var bar = mnnEl('div', 'mnn-live-actions');
        actions.forEach(function (action) {
          bar.appendChild(action);
        });
        node.appendChild(bar);
      }
      return node;
    }
    if (!election) {
      messagePanel('empty', 'Election not found',
        'This election no longer exists.',
        [toolLink('Back to Elections')]);
      return section;
    }
    if (mnnIsCountedElection(election)) {
      var story = mnnEl('a',
        'mnn-live-btn mnn-live-btn--primary',
        'Read the result story');
      story.href = mnnElectionHref(election);
      messagePanel('locked', 'Already counted',
        'This result is already counted and locked.',
        [story, toolLink('Back to the election editor')]);
      return section;
    }
    if (!options.writesEnabled) {
      messagePanel('readonly',
        options.backupNeeded ? 'Backup needed' : 'Read only',
        options.backupNeeded
          ? 'Finish the backup step in the tool before MNN ' +
            'can commit this count. Nothing has been changed.'
          : 'This page is read-only, so this count cannot be ' +
            'committed. Nothing has been changed.',
        [toolLink('Open the election editor', true)]);
      return section;
    }
    var preview = domain.previewElectionCount
      ? domain.previewElectionCount(state, electionId) : null;
    if (!preview || (preview.error && !preview.result)) {
      messagePanel('empty', 'Not ready to count',
        preview && preview.error
          ? preview.error : 'This count is not ready yet.',
        [toolLink('Back to the election editor')]);
      return section;
    }
    var result = preview.result;
    var conflicts = preview.conflicts || [];
    var slotsById = {};
    (election.parties || []).forEach(function (slot) {
      if (slot.leaderId) slotsById[slot.leaderId] = slot;
    });
    function nameFor(id) {
      var person = mnnIslanderById(state, id);
      return person ? person.name
        : (slotsById[id] && slotsById[id].candidateName) || 'Candidate';
    }
    function partyFor(id) {
      var slot = slotsById[id] || {};
      return core.isIndependentSlot(slot)
        ? 'Independent (' + nameFor(id) + ')'
        : (slot.name || 'Party');
    }
    function identityNode(id, size) {
      var slot = slotsById[id] || {};
      var wrap = mnnEl('span', 'mnn-live-identity');
      var person = mnnIslanderById(state, id);
      var avatar = helpers.avatar(person, size, slot.colour);
      if (avatar) wrap.appendChild(avatar);
      else {
        var disc = mnnEl('span', 'mnn-live-initial',
          (nameFor(id) || '?').trim().charAt(0).toUpperCase() || '?');
        helpers.accent(disc, slot.colour || MNN_DEFAULT_COLOUR);
        disc.setAttribute('aria-hidden', 'true');
        wrap.appendChild(disc);
      }
      if (!core.isIndependentSlot(slot)) {
        var logo = helpers.logo(slot.colour, slot.logoId, 'small');
        if (logo) wrap.appendChild(logo);
        else {
          var badge = mnnEl('span', 'mnn-live-logo-fallback',
            (partyFor(id) || '?').trim().charAt(0)
              .toUpperCase() || '?');
          helpers.accent(badge, slot.colour || MNN_DEFAULT_COLOUR);
          badge.setAttribute('aria-hidden', 'true');
          wrap.appendChild(badge);
        }
      } else {
        var independent = mnnEl('span',
          'mnn-live-logo-fallback', 'I');
        helpers.accent(independent,
          slot.colour || MNN_DEFAULT_COLOUR);
        independent.setAttribute('aria-hidden', 'true');
        wrap.appendChild(independent);
      }
      return wrap;
    }
    function candidateCopy(id) {
      var copy = mnnEl('span', 'mnn-live-copy');
      copy.appendChild(mnnEl('strong', '', nameFor(id)));
      copy.appendChild(mnnEl('span', '', partyFor(id)));
      return copy;
    }
    function statsNode() {
      var stats = mnnEl('div', 'mnn-live-stats');
      [
        [preview.formal, 'Formal votes'],
        [preview.informal, 'Informal'],
        [(preview.candidateIds || []).length, 'Candidates'],
        [preview.electorateSize, 'Eligible voters']
      ].forEach(function (entry) {
        var stat = mnnEl('div', 'mnn-live-stat');
        stat.appendChild(mnnEl('span', 'mnn-live-stat-value',
          String(entry[0] == null ? 0 : entry[0])));
        stat.appendChild(mnnEl('span', 'mnn-live-stat-label',
          entry[1]));
        stats.appendChild(stat);
      });
      return stats;
    }
    function lineupNode() {
      var wrap = mnnEl('div', 'mnn-live-lineup-wrap');
      wrap.appendChild(helpers.sectionHead(
        'Candidates', 'users'));
      var grid = mnnEl('div', 'mnn-live-lineup');
      (preview.candidateIds || []).forEach(function (id) {
        var slot = slotsById[id] || {};
        var card = mnnEl('div', 'mnn-live-candidate');
        helpers.accent(card, slot.colour || MNN_DEFAULT_COLOUR);
        card.appendChild(identityNode(id, 'regular'));
        card.appendChild(candidateCopy(id));
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      return wrap;
    }
    function errorNode(parent) {
      if (!mnnLiveUi.error) return;
      var error = mnnEl('p', 'mnn-live-error', mnnLiveUi.error);
      error.setAttribute('role', 'alert');
      parent.appendChild(error);
    }
    function finish() {
      if (mnnLiveUi.committing) return;
      if (result.status === 'tie' && result.tie) {
        mnnLiveUi.stage = 'tie';
        if (options.rerender) options.rerender('live-tie');
        return;
      }
      if (result.status !== 'done' || !result.winner) {
        mnnLiveUi.stage = 'ready';
        mnnLiveUi.error = 'No formal votes yet.';
        if (options.rerender) options.rerender('live-start');
        return;
      }
      mnnLiveUi.committing = true;
      var committed = options.onCommit
        ? options.onCommit(electionId, result) : { error: 'Unavailable.' };
      if (committed && committed.error) {
        mnnLiveUi.committing = false;
        mnnLiveUi.stage = 'ready';
        mnnLiveUi.error = committed.error;
        if (options.rerender) options.rerender('live-start');
        return;
      }
      mnnLiveUi.stage = 'done';
      if (typeof window !== 'undefined') {
        window.location.hash = mnnElectionHref(election);
      }
    }
    if (conflicts.length && !mnnLiveUi.confirmed) {
      var conflictPanel = panel('warning');
      errorNode(conflictPanel);
      conflictPanel.appendChild(mnnEl('h2',
        'mnn-live-panel-title', 'Before the count'));
      conflictPanel.appendChild(mnnEl('p',
        'mnn-live-message-text',
        'Winning this election changes who holds another office.'));
      var conflictList = mnnEl('ul', 'mnn-live-conflicts');
      conflicts.forEach(function (entry) {
        conflictList.appendChild(mnnEl('li', '', entry.text));
      });
      conflictPanel.appendChild(conflictList);
      conflictPanel.appendChild(statsNode());
      var conflictActions = mnnEl('div', 'mnn-live-actions');
      var confirm = mnnEl('button',
        'mnn-live-btn mnn-live-btn--primary',
        'I understand, start the count');
      confirm.type = 'button';
      confirm.setAttribute('data-mnn-focus', 'live-start');
      confirm.addEventListener('click', function () {
        mnnLiveUi.confirmed = true;
        if (options.rerender) options.rerender('live-start');
      });
      conflictActions.appendChild(confirm);
      conflictActions.appendChild(
        toolLink('Back to the election editor'));
      conflictPanel.appendChild(conflictActions);
      return section;
    }
    if (mnnLiveUi.stage === 'ready') {
      var readyPanel = panel('ready');
      errorNode(readyPanel);
      readyPanel.appendChild(statsNode());
      readyPanel.appendChild(lineupNode());
      readyPanel.appendChild(mnnEl('p', 'mnn-live-note',
        'The count reveals round by round and nothing is committed until it finishes.'));
      var readyActions = mnnEl('div', 'mnn-live-actions');
      var start = mnnEl('button',
        'mnn-live-btn mnn-live-btn--primary', 'Start live count');
      start.type = 'button';
      start.setAttribute('data-mnn-focus', 'live-start');
      start.addEventListener('click', function () {
        mnnLiveUi.error = '';
        mnnLiveUi.stage = 'revealing';
        mnnLiveUi.roundIndex = 0;
        mnnLiveUi.timerToken += 1;
        if (options.rerender) options.rerender('live-next');
      });
      readyActions.appendChild(start);
      readyActions.appendChild(
        toolLink('Back to the election editor'));
      readyPanel.appendChild(readyActions);
      return section;
    }
    if (mnnLiveUi.stage === 'tie' && result.tie) {
      var tiePanel = panel('tie');
      errorNode(tiePanel);
      tiePanel.appendChild(mnnEl('h2', 'mnn-live-panel-title',
        'Final two tied'));
      tiePanel.appendChild(mnnEl('p', 'mnn-live-message-text',
        'The final two are tied on votes and first preferences. ' +
        'Choose the winner to finish the count.'));
      var tieActions = mnnEl('div', 'mnn-live-tie-grid');
      result.tie.candidates.forEach(function (id) {
        var slot = slotsById[id] || {};
        var choice = mnnEl('button', 'mnn-live-tie-choice');
        choice.type = 'button';
        helpers.accent(choice, slot.colour || MNN_DEFAULT_COLOUR);
        choice.setAttribute('data-mnn-focus', 'live-tie');
        choice.appendChild(identityNode(id, 'regular'));
        choice.appendChild(candidateCopy(id));
        choice.appendChild(mnnEl('span', 'mnn-live-tie-label',
          nameFor(id) + ' wins'));
        choice.addEventListener('click', function () {
          var settled = options.onTieBreak
            ? options.onTieBreak(electionId, result.tie.round, id)
            : { error: 'Unavailable.' };
          if (settled && settled.error) {
            mnnLiveUi.error = settled.error;
            mnnLiveUi.stage = 'ready';
          } else {
            mnnLiveUi.stage = 'revealing';
            mnnLiveUi.roundIndex =
              Math.max(0, (result.rounds || []).length - 1);
            mnnLiveUi.timerToken += 1;
          }
          if (options.rerender) options.rerender('live-next');
        });
        tieActions.appendChild(choice);
      });
      tiePanel.appendChild(tieActions);
      var tieFoot = mnnEl('div', 'mnn-live-actions');
      tieFoot.appendChild(toolLink('Back to the election editor'));
      tiePanel.appendChild(tieFoot);
      return section;
    }
    var rounds = result.rounds || [];
    var shown = Math.min(rounds.length, mnnLiveUi.roundIndex + 1);
    var revealPanel = panel('reveal');
    errorNode(revealPanel);
    var progressHead = mnnEl('div', 'mnn-live-progress-head');
    progressHead.appendChild(mnnEl('h2', 'mnn-live-panel-title',
      rounds.length
        ? 'Round ' + shown + ' of ' + rounds.length
        : 'Counting'));
    progressHead.appendChild(mnnEl('span',
      'mnn-live-progress-label',
      preview.formal + ' formal votes'));
    revealPanel.appendChild(progressHead);
    var progress = mnnEl('div', 'mnn-live-progress');
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-valuemin', '0');
    progress.setAttribute('aria-valuemax', String(rounds.length));
    progress.setAttribute('aria-valuenow', String(shown));
    progress.setAttribute('aria-label', 'Count reveal progress');
    var fill = mnnEl('span', 'mnn-live-progress-fill');
    fill.style.width = (rounds.length
      ? shown / rounds.length * 100 : 100) + '%';
    progress.appendChild(fill);
    revealPanel.appendChild(progress);
    rounds.slice(0, shown).forEach(function (round, roundIndex) {
      var isCurrent = roundIndex === shown - 1;
      var block = mnnEl('section', 'mnn-live-round' +
        (isCurrent ? ' is-current' : ''));
      var roundHead = mnnEl('div', 'mnn-live-round-head');
      roundHead.appendChild(mnnEl('h3', 'mnn-live-round-title',
        'Round ' + round.round));
      if (round.majority) {
        roundHead.appendChild(mnnEl('span',
          'mnn-live-round-note',
          nameFor(round.majority) + ' reached a majority'));
      } else if (round.eliminated) {
        roundHead.appendChild(mnnEl('span',
          'mnn-live-round-note',
          nameFor(round.eliminated) + ' eliminated'));
      }
      block.appendChild(roundHead);
      (round.remaining || Object.keys(round.counts || {}))
        .slice().sort(function (a, b) {
          return (round.counts[b] || 0) - (round.counts[a] || 0);
        }).forEach(function (id) {
          var slot = slotsById[id] || {};
          var votes = round.counts[id] || 0;
          var share = preview.formal
            ? votes / preview.formal * 100 : 0;
          var stateLabel = 'Continuing';
          var stateClass = 'is-continuing';
          if (round.eliminated === id) {
            stateLabel = 'Eliminated';
            stateClass = 'is-eliminated';
          } else if (result.winner === id &&
              roundIndex === rounds.length - 1) {
            stateLabel = 'Winner';
            stateClass = 'is-winner';
          } else if (round.majority === id) {
            stateLabel = 'Majority';
            stateClass = 'is-majority';
          }
          var row = mnnEl('div', 'mnn-live-row ' + stateClass);
          helpers.accent(row, slot.colour || MNN_DEFAULT_COLOUR);
          row.setAttribute('aria-label', nameFor(id) + ', ' +
            partyFor(id) + ', ' + votes + ' votes, ' +
            share.toFixed(1) + ' percent, ' + stateLabel);
          var rowHead = mnnEl('div', 'mnn-live-row-head');
          rowHead.appendChild(identityNode(id, 'small'));
          rowHead.appendChild(candidateCopy(id));
          rowHead.appendChild(mnnEl('span',
            'mnn-live-state ' + stateClass, stateLabel));
          rowHead.appendChild(mnnEl('span', 'mnn-live-votes',
            String(votes)));
          rowHead.appendChild(mnnEl('span', 'mnn-live-share',
            share.toFixed(1) + '%'));
          row.appendChild(rowHead);
          var track = mnnEl('div', 'mnn-live-track');
          track.setAttribute('aria-hidden', 'true');
          var bar = mnnEl('span', 'mnn-live-bar');
          bar.style.width = Math.max(0, Math.min(100, share)) + '%';
          track.appendChild(bar);
          row.appendChild(track);
          block.appendChild(row);
        });
      revealPanel.appendChild(block);
    });
    var actions = mnnEl('div',
      'mnn-live-actions mnn-live-actions--sticky');
    var isLast = shown >= rounds.length;
    var next = mnnEl('button',
      'mnn-live-btn mnn-live-btn--primary',
      isLast ? 'Finish count' : 'Next round');
    next.type = 'button';
    next.setAttribute('data-mnn-focus', 'live-next');
    next.addEventListener('click', function () {
      mnnLiveUi.timerToken += 1;
      if (isLast) finish();
      else {
        mnnLiveUi.roundIndex += 1;
        if (options.rerender) options.rerender('live-next');
      }
    });
    actions.appendChild(next);
    if (!isLast) {
      var skip = mnnEl('button', 'mnn-live-btn', 'Skip to result');
      skip.type = 'button';
      skip.setAttribute('data-mnn-focus', 'live-skip');
      skip.addEventListener('click', function () {
        mnnLiveUi.timerToken += 1;
        finish();
      });
      actions.appendChild(skip);
    }
    actions.appendChild(toolLink('Back to the election editor'));
    revealPanel.appendChild(actions);
    var reducedMotion = typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof window !== 'undefined' && options.rerender &&
        !reducedMotion) {
      var token = ++mnnLiveUi.timerToken;
      window.setTimeout(function () {
        if (mnnLiveUi.id !== electionId ||
            mnnLiveUi.stage !== 'revealing' ||
            mnnLiveUi.timerToken !== token) return;
        if (mnnLiveUi.roundIndex + 1 < rounds.length) {
          mnnLiveUi.roundIndex += 1;
          options.rerender('live-next');
        } else {
          finish();
        }
      }, 3500);
    }
    return section;
  }

  function mnnNotCountedNode(doc, mnnEl, title) {
    var section = mnnEl('section', 'mnn-story');
    section.appendChild(mnnEl('p', 'mnn-kicker', 'MNN'));
    var heading = mnnEl('h1', 'mnn-headline', 'Not counted yet');
    heading.setAttribute('tabindex', '-1');
    heading.setAttribute('data-mnn-title', '');
    section.appendChild(heading);
    section.appendChild(mnnEl('p', 'mnn-lede',
      (mnnText(title) ? mnnText(title) + ' has' : 'This result has') +
      ' not been counted yet, so there is no story to publish. ' +
      'Run the count in the tool and the result will appear here.'));
    var links = mnnEl('p', 'mnn-story-links');
    var tool = mnnEl('a', 'mnn-text-link',
      'Open the tool to run the count');
    tool.href = '../index.html#elections';
    links.appendChild(tool);
    section.appendChild(links);
    return section;
  }

  /* Open state for the vote breakdown and museum exhibits,
     kept across in-place rerenders of the same story or
     museum visit. Both start collapsed, apart from the
     latest museum exhibit, which opens first so the museum
     never reads as a wall of closed doors. */
  var mnnVoteBreakdownUi = { electionId: '', open: false,
    openVoters: {} };
  var mnnHistoryUi = { openExhibits: null, noteDraft: null };

  function mnnSetDetailsOpen(node, open) {
    node.open = !!open;
    if (open) node.setAttribute('open', '');
    else if (node.removeAttribute) node.removeAttribute('open');
  }

  function mnnBallotInsightsNode(doc, model, helpers) {
    var mnnEl = helpers.el;
    var section = mnnEl('section', 'mnn-results-block mnn-insights');
    section.appendChild(
      helpers.sectionHead('Ballot insights', 'users'));
    section.appendChild(mnnEl('p', 'mnn-note mnn-insights-intro',
      "Residents' preferences show how the final count " +
      'took shape.'));
    var list = mnnEl('div', 'mnn-insights-list');
    model.ballotInsights.forEach(function (insight) {
      var row = mnnEl('article',
        'mnn-insight mnn-insight--' + insight.kind);
      if (insight.colour) helpers.accent(row, insight.colour);
      var avatar = helpers.avatar(
        insight.person, 'small', insight.colour);
      if (avatar) row.appendChild(avatar);
      else {
        var mark = mnnEl('span', 'mnn-insight-mark');
        mark.appendChild(helpers.icon(insight.icon, 'mnn-icon'));
        row.appendChild(mark);
      }
      var copy = mnnEl('div', 'mnn-insight-copy');
      copy.appendChild(mnnEl('span', 'mnn-insight-kind',
        insight.kindLabel));
      copy.appendChild(mnnEl('p', 'mnn-insight-line',
        insight.line));
      row.appendChild(copy);
      list.appendChild(row);
    });
    section.appendChild(list);
    return section;
  }

  function mnnVoteBreakdownNode(doc, model, helpers) {
    var mnnEl = helpers.el;
    var breakdown = model.voteBreakdown;
    if (mnnVoteBreakdownUi.electionId !== model.id) {
      mnnVoteBreakdownUi = { electionId: model.id, open: false,
        openVoters: {} };
    }
    var section = mnnEl('section',
      'mnn-results-block mnn-vote-breakdown-section');
    section.appendChild(
      helpers.sectionHead('Vote breakdown', 'list'));
    var details = mnnEl('details', 'mnn-vote-breakdown');
    mnnSetDetailsOpen(details, mnnVoteBreakdownUi.open);
    var summary = mnnEl('summary', 'mnn-vote-breakdown-summary');
    var summaryCopy = mnnEl('span',
      'mnn-vote-breakdown-summary-copy');
    summaryCopy.appendChild(mnnEl('span',
      'mnn-vote-breakdown-title', 'Every eligible voter'));
    summaryCopy.appendChild(mnnEl('span',
      'mnn-vote-breakdown-meta',
      breakdown.eligibleCount +
      (breakdown.eligibleCount === 1
        ? ' eligible voter' : ' eligible voters') +
      ' · ' + breakdown.formalCount + ' formal' +
      (breakdown.informalCount
        ? ' · ' + breakdown.informalCount + ' informal' : '') +
      (breakdown.noBallotCount
        ? ' · ' + breakdown.noBallotCount +
          ' with no ballot recorded' : '')));
    summary.appendChild(summaryCopy);
    summary.appendChild(helpers.icon('back',
      'mnn-icon mnn-disclosure-icon'));
    details.appendChild(summary);
    details.addEventListener('toggle', function () {
      mnnVoteBreakdownUi.open = !!details.open;
    });
    var body = mnnEl('div', 'mnn-vote-breakdown-body');
    body.appendChild(mnnEl('p', 'mnn-note',
      breakdown.stale
        ? 'Votes changed since this result was counted, so ' +
          'these rankings may not match the counted result. ' +
          'Rankings are read-only in MNN.'
        : 'Rankings are shown as recorded for this count ' +
          'and are read-only in MNN.'));
    var list = mnnEl('div', 'mnn-voter-list');
    breakdown.voters.forEach(function (voter, voterIndex) {
      var card = mnnEl('details',
        'mnn-voter-card is-' + voter.status);
      mnnSetDetailsOpen(card,
        !!mnnVoteBreakdownUi.openVoters[voterIndex]);
      var cardSummary = mnnEl('summary', 'mnn-voter-summary');
      var avatar = helpers.avatar(voter.person, 'small', '');
      if (avatar) cardSummary.appendChild(avatar);
      else {
        var mark = mnnEl('span', 'mnn-voter-mark');
        mark.appendChild(helpers.icon('users', 'mnn-icon'));
        cardSummary.appendChild(mark);
      }
      var copy = mnnEl('span', 'mnn-voter-summary-copy');
      copy.appendChild(mnnEl('span', 'mnn-voter-name',
        voter.name));
      copy.appendChild(mnnEl('span', 'mnn-voter-rank-count',
        voter.rankedCount + ' of ' + voter.candidateCount +
        ' ranked'));
      cardSummary.appendChild(copy);
      cardSummary.appendChild(mnnEl('span',
        'mnn-ballot-chip is-' + voter.status,
        voter.statusLabel));
      cardSummary.appendChild(helpers.icon('back',
        'mnn-icon mnn-disclosure-icon'));
      card.appendChild(cardSummary);
      card.addEventListener('toggle', function () {
        mnnVoteBreakdownUi.openVoters[voterIndex] = !!card.open;
      });
      var cardBody = mnnEl('div', 'mnn-voter-body');
      if (voter.statusDetail) {
        cardBody.appendChild(mnnEl('p',
          'mnn-voter-status-detail', voter.statusDetail));
      }
      if (voter.ranking.length) {
        var ranking = mnnEl('ol', 'mnn-voter-ranking');
        ranking.setAttribute('aria-label',
          voter.name + "'s ranked preferences");
        voter.ranking.forEach(function (entry) {
          var item = mnnEl('li', 'mnn-voter-rank');
          helpers.accent(item, entry.colour);
          item.appendChild(mnnEl('span', 'mnn-voter-rank-number',
            String(entry.rank)));
          var candidateAvatar = helpers.avatar(
            entry.person, 'small', entry.colour);
          if (candidateAvatar) item.appendChild(candidateAvatar);
          var candidateCopy = mnnEl('span',
            'mnn-voter-candidate-copy');
          candidateCopy.appendChild(mnnEl('span',
            'mnn-voter-candidate-name', entry.name));
          var partyLine = mnnEl('span',
            'mnn-voter-candidate-party');
          if (!entry.isIndependent) {
            var logo = helpers.logo(
              entry.colour, entry.logoId, 'small');
            if (logo) partyLine.appendChild(logo);
          }
          partyLine.appendChild(
            doc.createTextNode(entry.partyName));
          candidateCopy.appendChild(partyLine);
          item.appendChild(candidateCopy);
          ranking.appendChild(item);
        });
        cardBody.appendChild(ranking);
      } else {
        cardBody.appendChild(mnnEl('p', 'mnn-note',
          'No preferences were ranked on this ballot.'));
      }
      if (voter.unranked.length) {
        cardBody.appendChild(mnnEl('p', 'mnn-voter-unranked',
          'Not ranked: ' + voter.unranked.map(function (entry) {
            return entry.name;
          }).join(', ') + '.'));
      }
      card.appendChild(cardBody);
      list.appendChild(card);
    });
    if (!breakdown.voters.length) {
      list.appendChild(mnnEl('p', 'mnn-note',
        'No eligible voters were recorded for this count.'));
    }
    body.appendChild(list);
    details.appendChild(body);
    section.appendChild(details);
    return section;
  }

  function mnnHistoryNode(doc, state, helpers, options) {
    var mnnEl = helpers.el;
    var model = mnnHistoryModel(state,
      options && typeof options.now === 'number'
        ? options.now : undefined);
    var section = mnnEl('section', 'mnn-museum');
    var hero = mnnEl('div', 'mnn-museum-hero');
    /* No eyebrow above the History title (Sean, 2 Jan 2027). */
    var headline = mnnEl('h1', 'mnn-headline mnn-museum-title',
      'History');
    headline.setAttribute('tabindex', '-1');
    headline.setAttribute('data-mnn-title', '');
    hero.appendChild(headline);
    hero.appendChild(mnnEl('p', 'mnn-lede', model.lede));
    if (!model.empty) {
      var stats = mnnEl('div', 'mnn-museum-stats');
      model.stats.forEach(function (stat) {
        var item = mnnEl('div', 'mnn-museum-stat');
        item.appendChild(mnnEl('span', 'mnn-stat-value',
          stat.value));
        item.appendChild(mnnEl('span', 'mnn-stat-label',
          stat.label));
        stats.appendChild(item);
      });
      hero.appendChild(stats);
    }
    section.appendChild(hero);

    if (model.empty) {
      var empty = mnnEl('div', 'mnn-museum-empty');
      empty.appendChild(mnnEl('p', 'mnn-note',
        'The museum opens with the first counted result. ' +
        'Election and referendum stories are published on ' +
        'the front page.'));
      var emptyLinks = mnnEl('p', 'mnn-story-links');
      var electionsLink = mnnEl('a', 'mnn-text-link',
        'Browse elections');
      electionsLink.href = '#/elections';
      emptyLinks.appendChild(electionsLink);
      var frontLink = mnnEl('a', 'mnn-text-link', 'Front page');
      frontLink.href = '#/';
      emptyLinks.appendChild(frontLink);
      empty.appendChild(emptyLinks);
      section.appendChild(empty);
      if (model.countedReferendums.length) {
        section.appendChild(mnnHistoryReferendumsNode(
          doc, model.countedReferendums, helpers,
          'Counted referendums'));
      }
      return section;
    }

    /* Current holders gallery. */
    var gallery = mnnEl('section', 'mnn-museum-section');
    gallery.appendChild(
      helpers.sectionHead('Currently in office', 'crown'));
    if (model.currentHolders.length) {
      var grid = mnnEl('div', 'mnn-holder-grid');
      model.currentHolders.forEach(function (holder) {
        var card = mnnEl(holder.href ? 'a' : 'article',
          'mnn-holder-card');
        if (holder.href) {
          card.href = holder.href;
          card.setAttribute('aria-label', holder.name + ', ' +
            holder.role + '. See the election story.');
        }
        helpers.accent(card, holder.colour);
        var top = mnnEl('span', 'mnn-holder-top');
        top.appendChild(mnnEl('span', 'mnn-holder-role',
          holder.role));
        top.appendChild(mnnEl('span', 'mnn-holder-kind',
          holder.kind));
        card.appendChild(top);
        var avatar = helpers.avatar(
          holder.person, 'large', holder.colour);
        if (avatar) card.appendChild(avatar);
        card.appendChild(mnnEl('span', 'mnn-holder-name',
          holder.name));
        var partyLine = mnnEl('span', 'mnn-holder-party');
        if (!holder.isIndependent) {
          var logo = helpers.logo(
            holder.colour, holder.logoId, 'small');
          if (logo) partyLine.appendChild(logo);
        }
        partyLine.appendChild(doc.createTextNode(holder.partyName));
        card.appendChild(partyLine);
        card.appendChild(mnnEl('span', 'mnn-holder-meta',
          'Since ' + holder.sinceLabel + ' · ' +
          holder.daysLabel + ' in office'));
        grid.appendChild(card);
      });
      gallery.appendChild(grid);
    } else {
      gallery.appendChild(mnnEl('p', 'mnn-note',
        'No office is currently filled.'));
    }
    if (model.vacantRoles.length) {
      gallery.appendChild(mnnEl('p', 'mnn-museum-vacant',
        'Vacant: ' + model.vacantRoles.join(', ') + '.'));
    }
    section.appendChild(gallery);

    /* Records and party time, side by side when wide. */
    if (model.longest.length || model.partyTime.length) {
      var records = mnnEl('section', 'mnn-museum-section');
      records.appendChild(
        helpers.sectionHead('Records and party time', 'chart'));
      var recordsGrid = mnnEl('div', 'mnn-records-grid');
      if (model.longest.length) {
        var longestPanel = mnnEl('div', 'mnn-museum-panel');
        longestPanel.appendChild(mnnEl('h3',
          'mnn-museum-panel-title', 'Longest service'));
        model.longest.forEach(function (person) {
          var card = mnnEl('article', 'mnn-longest-card');
          helpers.accent(card, person.colour);
          var avatar = helpers.avatar(
            person.person, 'regular', person.colour);
          if (avatar) card.appendChild(avatar);
          var copy = mnnEl('div', 'mnn-longest-copy');
          copy.appendChild(mnnEl('p', 'mnn-longest-name',
            person.name));
          person.records.forEach(function (record) {
            var line = mnnEl('p', 'mnn-longest-record');
            line.appendChild(mnnEl('strong', '',
              record.label + ': '));
            line.appendChild(doc.createTextNode(
              record.title + ' · ' + record.partyName +
              ' · ' + record.daysLabel +
              (record.termsLabel
                ? ' ' + record.termsLabel : '')));
            copy.appendChild(line);
          });
          card.appendChild(copy);
          longestPanel.appendChild(card);
        });
        recordsGrid.appendChild(longestPanel);
      }
      model.partyTime.forEach(function (chart) {
        var panel = mnnEl('div', 'mnn-museum-panel');
        panel.appendChild(mnnEl('h3', 'mnn-museum-panel-title',
          chart.title));
        var stacked = mnnEl('div', 'mnn-party-time-bar');
        stacked.setAttribute('role', 'img');
        stacked.setAttribute('aria-label', chart.slices.map(
          function (slice) {
            return slice.label + ' ' + slice.daysLabel +
              ', ' + slice.pctLabel;
          }).join('; '));
        chart.slices.forEach(function (slice) {
          var segment = mnnEl('span',
            'mnn-party-time-segment');
          helpers.accent(segment, slice.colour);
          segment.style.width = slice.share + '%';
          stacked.appendChild(segment);
        });
        panel.appendChild(stacked);
        var legend = mnnEl('ul', 'mnn-party-time-legend');
        chart.slices.forEach(function (slice) {
          var item = mnnEl('li', 'mnn-party-time-row');
          helpers.accent(item, slice.colour);
          var logo = helpers.logo(
            slice.colour, slice.logoId, 'small');
          if (logo) item.appendChild(logo);
          else {
            var swatch = mnnEl('span', 'mnn-swatch');
            helpers.accent(swatch, slice.colour);
            swatch.setAttribute('aria-hidden', 'true');
            item.appendChild(swatch);
          }
          item.appendChild(mnnEl('span',
            'mnn-party-time-label', slice.label));
          item.appendChild(mnnEl('span',
            'mnn-party-time-value',
            slice.daysLabel + ' · ' + slice.pctLabel));
          legend.appendChild(item);
        });
        panel.appendChild(legend);
        if (chart.note) {
          panel.appendChild(mnnEl('p', 'mnn-note', chart.note));
        }
        recordsGrid.appendChild(panel);
      });
      records.appendChild(recordsGrid);
      records.appendChild(mnnEl('p', 'mnn-note',
        'Office-holder days are counted per office, so ' +
        'overlapping offices count separately.'));
      section.appendChild(records);
    }

    /* Chronological timeline exhibits. */
    var timelineSection = mnnEl('section',
      'mnn-museum-section mnn-museum-timeline-section');
    timelineSection.appendChild(
      helpers.sectionHead('Timeline exhibits', 'book'));
    timelineSection.appendChild(mnnEl('p', 'mnn-note',
      'Governments and offices on one timeline, oldest ' +
      'first. Open an exhibit for its dates, cabinet, ' +
      'tracked policy and referendums counted during ' +
      'that term.'));
    if (model.timeline.length) {
      var axis = mnnEl('div', 'mnn-museum-axis');
      axis.setAttribute('aria-hidden', 'true');
      axis.appendChild(mnnEl('span', '',
        model.timelineStartLabel));
      axis.appendChild(mnnEl('span', '',
        model.timelineEndLabel));
      timelineSection.appendChild(axis);
      if (!mnnHistoryUi.openExhibits) {
        mnnHistoryUi.openExhibits = {};
        mnnHistoryUi.openExhibits[
          model.timeline.length - 1] = true;
      }
      var exhibits = mnnEl('div', 'mnn-exhibits');
      model.timeline.forEach(function (exhibit) {
        exhibits.appendChild(mnnHistoryExhibitNode(
          doc, exhibit, helpers, options));
      });
      timelineSection.appendChild(exhibits);
    } else if (model.countedReferendums.length) {
      timelineSection.appendChild(
        mnnHistoryReferendumsNode(doc,
          model.countedReferendums, helpers,
          'Counted referendums'));
    } else {
      timelineSection.appendChild(mnnEl('p', 'mnn-note',
        'No terms are recorded yet.'));
    }
    section.appendChild(timelineSection);
    return section;
  }

  function mnnHistoryReferendumsNode(doc, refs, helpers, title) {
    var mnnEl = helpers.el;
    var block = mnnEl('div', 'mnn-museum-refs');
    block.appendChild(mnnEl('h3', 'mnn-museum-panel-title',
      title + ' (' + refs.length + ')'));
    var list = mnnEl('ul', 'mnn-museum-ref-list');
    refs.forEach(function (ref) {
      var item = mnnEl('li', 'mnn-museum-ref');
      var copy = mnnEl('span', 'mnn-museum-ref-copy');
      copy.appendChild(mnnEl('span', 'mnn-museum-ref-question',
        ref.question));
      copy.appendChild(mnnEl('span', 'mnn-museum-ref-meta',
        ref.dateLabel + ' · ' + ref.outcome + ' · Yes ' +
        ref.yes + ' · No ' + ref.no +
        (ref.holderVoteLabel
          ? ' · ' + ref.holderVoteLabel : '')));
      item.appendChild(copy);
      var link = mnnEl('a', 'mnn-text-link', 'See result');
      link.href = ref.href;
      item.appendChild(link);
      list.appendChild(item);
    });
    block.appendChild(list);
    return block;
  }

  function mnnHistoryExhibitNode(doc, exhibit, helpers, options) {
    var mnnEl = helpers.el;
    var details = mnnEl('details',
      'mnn-exhibit' + (exhibit.current ? ' is-current' : '') +
      (exhibit.archived ? ' is-archived' : '') +
      (exhibit.vacant ? ' is-vacant' : ''));
    helpers.accent(details, exhibit.colour);
    mnnSetDetailsOpen(details,
      !!(mnnHistoryUi.openExhibits &&
        mnnHistoryUi.openExhibits[exhibit.index]));
    details.addEventListener('toggle', function () {
      if (!mnnHistoryUi.openExhibits) {
        mnnHistoryUi.openExhibits = {};
      }
      mnnHistoryUi.openExhibits[exhibit.index] = !!details.open;
    });
    var summary = mnnEl('summary', 'mnn-exhibit-summary');
    var date = mnnEl('span', 'mnn-exhibit-date');
    date.appendChild(mnnEl('span', 'mnn-exhibit-date-start',
      exhibit.startLabel));
    date.appendChild(mnnEl('span', 'mnn-exhibit-date-end',
      exhibit.current ? 'Present' : exhibit.endLabel));
    summary.appendChild(date);
    var avatar = helpers.avatar(
      exhibit.person, 'small', exhibit.colour);
    if (avatar) summary.appendChild(avatar);
    else {
      var mark = mnnEl('span', 'mnn-exhibit-mark');
      mark.appendChild(helpers.icon(
        exhibit.kind === 'Government' ? 'crown' : 'flag',
        'mnn-icon'));
      summary.appendChild(mark);
    }
    var copy = mnnEl('span', 'mnn-exhibit-copy');
    copy.appendChild(mnnEl('span', 'mnn-exhibit-kind',
      exhibit.kind + (exhibit.archived
        ? ' · Archived office' : '')));
    copy.appendChild(mnnEl('span', 'mnn-exhibit-name',
      exhibit.personName
        ? exhibit.personName + ' · ' + exhibit.role
        : exhibit.label));
    if (exhibit.sublabel) {
      copy.appendChild(mnnEl('span', 'mnn-exhibit-sublabel',
        exhibit.sublabel));
    }
    var track = mnnEl('span', 'mnn-exhibit-track');
    track.setAttribute('aria-hidden', 'true');
    var bar = mnnEl('span', 'mnn-exhibit-bar');
    bar.style.left = exhibit.barLeft + '%';
    bar.style.width = exhibit.barWidth + '%';
    track.appendChild(bar);
    copy.appendChild(track);
    summary.appendChild(copy);
    var side = mnnEl('span', 'mnn-exhibit-side');
    side.appendChild(mnnEl('span', 'mnn-exhibit-status',
      exhibit.status));
    side.appendChild(helpers.icon('back',
      'mnn-icon mnn-disclosure-icon'));
    summary.appendChild(side);
    details.appendChild(summary);

    var body = mnnEl('div', 'mnn-exhibit-body');
    var facts = mnnEl('dl', 'mnn-exhibit-facts');
    [
      ['Term', exhibit.dateLabel],
      ['Duration', exhibit.daysLabel],
      ['Source', exhibit.source],
      ['Office', exhibit.archived ? 'Archived office' : '']
    ].forEach(function (pair) {
      if (!pair[1]) return;
      var fact = mnnEl('div', 'mnn-exhibit-fact');
      fact.appendChild(mnnEl('dt', '', pair[0]));
      fact.appendChild(mnnEl('dd', '', pair[1]));
      facts.appendChild(fact);
    });
    body.appendChild(facts);
    if (exhibit.href) {
      var story = mnnEl('a', 'mnn-text-link',
        'See election story');
      story.href = exhibit.href;
      body.appendChild(story);
    }
    if (exhibit.appointmentHref) {
      var appointmentStory = mnnEl('a', 'mnn-text-link',
        'See appointment story');
      appointmentStory.href = exhibit.appointmentHref;
      body.appendChild(appointmentStory);
    }
    if (exhibit.cabinet.length) {
      var cabinet = mnnEl('div', 'mnn-exhibit-cabinet');
      cabinet.appendChild(mnnEl('h3',
        'mnn-museum-panel-title',
        'Cabinet' + (exhibit.governmentName
          ? ' · ' + exhibit.governmentName : '')));
      var cabinetList = mnnEl('ul', 'mnn-cabinet-roster');
      exhibit.cabinet.forEach(function (entry) {
        var item = mnnEl('li',
          'mnn-cabinet-roster-item' +
          (entry.vacant ? ' is-vacant' : ''));
        helpers.accent(item, entry.colour);
        var entryAvatar = helpers.avatar(
          entry.person, 'small', entry.colour);
        if (entryAvatar) item.appendChild(entryAvatar);
        var entryCopy = mnnEl('span',
          'mnn-cabinet-roster-copy');
        entryCopy.appendChild(mnnEl('strong', '',
          entry.title));
        entryCopy.appendChild(mnnEl('span', '',
          entry.vacant
            ? (entry.lastName
                ? 'Vacant · Last held by ' + entry.lastName
                : 'Vacant')
            : entry.currentName + ' · ' + entry.partyName));
        if (entry.terms.length > 1) {
          entryCopy.appendChild(mnnEl('span',
            'mnn-cabinet-roster-history',
            entry.terms.map(function (term) {
              return term.name + ' (' + term.dateLabel + ')';
            }).join(', then ')));
        } else if (entry.terms.length === 1 &&
            entry.terms[0].statusLabel &&
            entry.terms[0].statusLabel !==
              'Currently in office') {
          entryCopy.appendChild(mnnEl('span',
            'mnn-cabinet-roster-history',
            entry.terms[0].statusLabel));
        }
        item.appendChild(entryCopy);
        cabinetList.appendChild(item);
      });
      cabinet.appendChild(cabinetList);
      body.appendChild(cabinet);
    }
    if (exhibit.policy) {
      var policy = mnnEl('div', 'mnn-exhibit-policy');
      helpers.accent(policy, exhibit.policy.colour);
      var policyHead = mnnEl('p', 'mnn-exhibit-policy-head');
      policyHead.appendChild(mnnEl('strong', '',
        'Tracked policy'));
      policyHead.appendChild(mnnEl('span',
        'mnn-status-chip', exhibit.policy.statusLabel));
      policy.appendChild(policyHead);
      policy.appendChild(mnnEl('p', 'mnn-exhibit-policy-line',
        exhibit.policy.partyName + ' ' +
        exhibit.policy.policyLabel.toLowerCase() + ': ' +
        exhibit.policy.policy));
      policy.appendChild(mnnEl('p', 'mnn-note',
        'From ' + exhibit.policy.electionName +
        ', as counted.' +
        (exhibit.policy.updatedAt
          ? ' Updated ' +
            mnnFormatShortDate(exhibit.policy.updatedAt) + '.'
          : '')));
      if ((!options || options.writesEnabled !== false) &&
          domain.POLICY_STATUSES) {
        var policyControls = mnnEl('div',
          'mnn-policy-controls');
        policyControls.setAttribute('role', 'group');
        policyControls.setAttribute('aria-label',
          'Policy status for ' + exhibit.policy.electionName);
        domain.POLICY_STATUSES.forEach(function (entry) {
          var statusButton = mnnEl('button',
            'mnn-policy-btn' +
            (exhibit.policy.status === entry[0]
              ? ' is-selected' : ''), entry[1]);
          statusButton.type = 'button';
          statusButton.setAttribute('aria-pressed',
            String(exhibit.policy.status === entry[0]));
          var focusKey = 'history-policy-' +
            exhibit.policy.electionId + '-' + entry[0];
          statusButton.setAttribute('data-mnn-focus', focusKey);
          statusButton.addEventListener('click', function () {
            if (!options || !options.onPolicyStatus) return;
            var result = options.onPolicyStatus(
              exhibit.policy.electionId, entry[0]);
            if ((!result || !result.error) && options.rerender) {
              options.rerender(focusKey);
            }
          });
          policyControls.appendChild(statusButton);
        });
        policy.appendChild(policyControls);
      }
      body.appendChild(policy);
    }
    /* Editable exhibit plaque: the term note and tracked
       policy status that used to live in tool History. The
       museum stays a museum; these are the only controls,
       clearly labelled, and they write through the same
       domain transitions and save guard as the tool. */
    if (exhibit.termId && exhibit.personName) {
      var plaque = mnnEl('div', 'mnn-exhibit-plaque');
      var plaqueHead = mnnEl('p', 'mnn-exhibit-plaque-head');
      plaqueHead.appendChild(mnnEl('strong', '', 'Exhibit note'));
      plaque.appendChild(plaqueHead);
      if (exhibit.note) {
        plaque.appendChild(mnnEl('p', 'mnn-exhibit-note',
          exhibit.note));
      }
      var writes = !options || options.writesEnabled !== false;
      var draft = mnnHistoryUi.noteDraft &&
        mnnHistoryUi.noteDraft.termId === exhibit.termId
        ? mnnHistoryUi.noteDraft : null;
      if (writes && !draft) {
        var noteToggle = mnnEl('button',
          'mnn-edit-btn mnn-edit-btn--compact',
          exhibit.note ? 'Edit note' : 'Add a note');
        noteToggle.type = 'button';
        noteToggle.setAttribute('aria-label',
          (exhibit.note ? 'Edit note for ' : 'Add a note for ') +
          exhibit.personName);
        noteToggle.setAttribute('data-mnn-focus',
          'history-note-add-' + exhibit.termId);
        noteToggle.addEventListener('click', function () {
          mnnHistoryUi.noteDraft = {
            termId: exhibit.termId, value: exhibit.note || ''
          };
          if (options && options.rerender) {
            options.rerender(
              'history-note-input-' + exhibit.termId);
          }
        });
        plaque.appendChild(noteToggle);
      }
      if (writes && draft) {
        var editor = mnnEl('div', 'mnn-exhibit-note-editor');
        var input = mnnEl('textarea', 'mnn-exhibit-note-input');
        input.rows = 3;
        input.maxLength = 500;
        input.placeholder =
          'Why did this official leave office? Any other context.';
        input.setAttribute('aria-label',
          'Note for ' + exhibit.personName);
        input.setAttribute('data-mnn-focus',
          'history-note-input-' + exhibit.termId);
        input.value = draft.value;
        input.addEventListener('input', function () {
          mnnHistoryUi.noteDraft = {
            termId: exhibit.termId, value: input.value
          };
        });
        editor.appendChild(input);
        var noteActions = mnnEl('div', 'mnn-edit-actions');
        var cancel = mnnEl('button',
          'mnn-edit-btn mnn-edit-btn--compact', 'Cancel');
        cancel.type = 'button';
        cancel.setAttribute('data-mnn-focus',
          'history-note-cancel-' + exhibit.termId);
        cancel.addEventListener('click', function () {
          mnnHistoryUi.noteDraft = null;
          if (options && options.rerender) {
            options.rerender(
              'history-note-add-' + exhibit.termId);
          }
        });
        noteActions.appendChild(cancel);
        var save = mnnEl('button',
          'mnn-edit-btn mnn-edit-btn--compact mnn-edit-btn--primary',
          'Save note');
        save.type = 'button';
        save.setAttribute('data-mnn-focus',
          'history-note-save-' + exhibit.termId);
        save.addEventListener('click', function () {
          if (!options || !options.onHistoryNote) return;
          var result = options.onHistoryNote(
            exhibit.termId, input.value);
          if (result && result.error) {
            input.setAttribute('aria-invalid', 'true');
            return;
          }
          mnnHistoryUi.noteDraft = null;
          if (options.rerender) {
            options.rerender(
              'history-note-add-' + exhibit.termId);
          }
        });
        noteActions.appendChild(save);
        editor.appendChild(noteActions);
        plaque.appendChild(editor);
      }
      body.appendChild(plaque);
    }
    body.appendChild(exhibit.referendums.length
      ? mnnHistoryReferendumsNode(doc, exhibit.referendums,
          helpers, 'Referendums during this term')
      : mnnEl('p', 'mnn-note mnn-exhibit-no-refs',
          'No referendums were counted during this term.'));
    details.appendChild(body);
    return details;
  }

  /* Appointment, transfer, retirement, dissolution and
     ended-role article: kicker, straight headline, reused
     single-office cover, byline, two or three factual
     sentences and Share article. No votes, policy or tracker. */
  function mnnAppointmentStoryNode(doc, state, story, helpers) {
    var mnnEl = helpers.el;
    var model = mnnAppointmentModel(state, story);
    var article = mnnEl('article', 'mnn-story');
    helpers.accent(article, model.winnerColour);
    article.appendChild(mnnEl('p',
      'mnn-kicker mnn-kicker--appointment', model.kicker));
    var headline = mnnEl('h1', 'mnn-headline', model.headline);
    headline.setAttribute('tabindex', '-1');
    headline.setAttribute('data-mnn-title', '');
    article.appendChild(headline);
    article.appendChild(mnnEl('p', 'mnn-lede', model.lede));
    if (model.cover && helpers.coverNode) {
      var coverFigure = mnnEl('figure', 'mnn-cover-figure');
      coverFigure.appendChild(
        helpers.coverNode(model.cover, 'hero'));
      coverFigure.appendChild(mnnEl('figcaption',
        'mnn-cover-caption', model.cover.caption));
      article.appendChild(coverFigure);
    }
    article.appendChild(helpers.bylineRow(model, {
      reporterId: model.reporterId,
      reporterName: model.reporterName,
      reporterCountedAt: model.at,
      countedAt: model.at
    }));
    var downloads = mnnEl('div', 'mnn-downloads');
    downloads.appendChild(helpers.downloadButton(
      'Share article', 'share',
      function () { return mnnShareSvg(state, model); },
      helpers.safeFilename(model.headline) + '-mnn-report.png'));
    article.appendChild(downloads);
    model.body.slice(1).forEach(function (sentence) {
      article.appendChild(mnnEl('p',
        'mnn-appointment-body', sentence));
    });
    var links = mnnEl('div', 'mnn-story-links');
    var sectionLink = mnnEl('a', 'mnn-text-link',
      'More appointments');
    sectionLink.href = '#/appointments';
    links.appendChild(sectionLink);
    var frontLink = mnnEl('a', 'mnn-text-link', 'Front page');
    frontLink.href = '#/';
    links.appendChild(frontLink);
    article.appendChild(links);
    return article;
  }

  function mnnElectionStoryNode(doc, state, election, helpers) {
    var mnnEl = helpers.el;
    var model = mnnElectionModel(state, election);
    var article = mnnEl('article', 'mnn-story');
    helpers.accent(article, model.winnerColour);
    article.appendChild(mnnEl('p',
      'mnn-kicker mnn-kicker--election',
      model.kicker + ' · ' + model.name));
    var headline = mnnEl('h1', 'mnn-headline', model.headline);
    headline.setAttribute('tabindex', '-1');
    headline.setAttribute('data-mnn-title', '');
    article.appendChild(headline);
    article.appendChild(mnnEl('p', 'mnn-lede', model.lede));
    if (model.slogan) {
      article.appendChild(mnnEl('p', 'mnn-slogan',
        model.winnerPartyName + ': "' + model.slogan + '"'));
    }
    if (model.cover && helpers.coverNode) {
      var coverFigure = mnnEl('figure', 'mnn-cover-figure');
      coverFigure.appendChild(
        helpers.coverNode(model.cover, 'hero'));
      coverFigure.appendChild(mnnEl('figcaption',
        'mnn-cover-caption', model.cover.caption));
      article.appendChild(coverFigure);
    }
    article.appendChild(helpers.bylineRow(model, election));
    if (model.stale) {
      article.appendChild(mnnEl('p', 'mnn-stale-note',
        'Votes changed since this result was counted. ' +
        'Regenerate the votes from the election page to run ' +
        'it again.'));
    }

    var downloads = mnnEl('div', 'mnn-downloads');
    downloads.appendChild(helpers.downloadButton(
      'Share article', 'share',
      function () { return mnnShareSvg(state, election); },
      helpers.safeFilename(model.name) + '-mnn-report.png'));
    if (model.lineupComplete) {
      downloads.appendChild(helpers.downloadButton(
        'Download candidate lineup', 'list',
        function () { return mnnLineupSvg(state, election); },
        helpers.safeFilename(model.name) + '-candidate-lineup.png'));
    }
    article.appendChild(downloads);

    if (model.ministry) {
      var ministrySection = mnnEl('section', 'mnn-ministry');
      ministrySection.appendChild(
        helpers.sectionHead('The new ministry', 'crown'));
      if (!model.ministry.formed) {
        ministrySection.appendChild(mnnEl('p', 'mnn-ministry-pending',
          'Cabinet to be announced. ' + model.winnerName +
          ' has been elected ' + model.winnerTitle +
          ', and the government is still to be formed.'));
        var formLink = mnnEl('a', 'mnn-text-link',
          'Form the government');
        formLink.href = '../index.html#officials/formation/' +
          encodeURIComponent(election.id);
        ministrySection.appendChild(formLink);
      } else {
        var president = mnnEl('div', 'mnn-president');
        helpers.accent(president, model.ministry.colour);
        var presidentAvatar = helpers.avatar(
          model.ministry.presidentPerson, 'large',
          model.ministry.colour);
        if (presidentAvatar) president.appendChild(presidentAvatar);
        var presidentCopy = mnnEl('div', 'mnn-president-copy');
        presidentCopy.appendChild(mnnEl('p', 'mnn-president-title',
          model.ministry.presidentTitle));
        presidentCopy.appendChild(mnnEl('p', 'mnn-president-name',
          model.ministry.presidentName));
        var presidentParty = mnnEl('p', 'mnn-president-party');
        if (!model.ministry.presidentIndependent) {
          var presidentLogo = helpers.logo(model.ministry.colour,
            model.ministry.presidentLogoId, 'small');
          if (presidentLogo) presidentParty.appendChild(presidentLogo);
        }
        presidentParty.appendChild(doc.createTextNode(
          model.ministry.presidentPartyName));
        presidentCopy.appendChild(presidentParty);
        if (model.ministry.isCoalition) {
          presidentCopy.appendChild(mnnEl('p', 'mnn-coalition',
            'In coalition: ' +
            mnnJoinNames(model.ministry.governingNames) + '.'));
        }
        president.appendChild(presidentCopy);
        ministrySection.appendChild(president);
        var cabinetGrid = mnnEl('div', 'mnn-cabinet-grid');
        model.ministry.cabinet.forEach(function (entry) {
          var card = mnnEl('div',
            'mnn-cabinet-card' + (entry.vacant ? ' is-vacant' : ''));
          helpers.accent(card, entry.colour);
          card.appendChild(mnnEl('p', 'mnn-portfolio', entry.title));
          if (entry.vacant) {
            card.appendChild(mnnEl('p', 'mnn-vacant', 'Vacant'));
            if (entry.announcedName) {
              card.appendChild(mnnEl('p', 'mnn-announced',
                'Announced: ' + entry.announcedName + '.'));
            }
          } else {
            var ministerAvatar = helpers.avatar(
              entry.person, 'regular', entry.colour);
            if (ministerAvatar) card.appendChild(ministerAvatar);
            card.appendChild(mnnEl('p', 'mnn-minister',
              entry.ministerName));
            var partyLine = mnnEl('p', 'mnn-minister-party');
            if (!entry.isIndependent) {
              var ministerLogo = helpers.logo(
                entry.colour, entry.logoId, 'small');
              if (ministerLogo) partyLine.appendChild(ministerLogo);
            }
            partyLine.appendChild(doc.createTextNode(entry.partyName));
            card.appendChild(partyLine);
            if (entry.announcedName &&
                entry.announcedName !== entry.ministerName) {
              card.appendChild(mnnEl('p', 'mnn-announced',
                'Announced: ' + entry.announcedName + '.'));
            }
          }
          cabinetGrid.appendChild(card);
        });
        ministrySection.appendChild(cabinetGrid);
        if (model.governmentStatus) {
          ministrySection.appendChild(mnnEl('p', 'mnn-note',
            model.governmentStatus));
        }
      }
      article.appendChild(ministrySection);
    }

    if (model.hasCount) {
      var stats = mnnEl('div', 'mnn-stats');
      [
        [String(model.formal), 'formal votes'],
        [String(model.informal), 'informal votes'],
        [model.electorate
          ? model.cast + ' of ' + model.electorate
          : String(model.cast), 'ballots cast'],
        [model.turnoutLabel || 'Not recorded', 'turnout'],
        [String(model.candidates.length),
          model.candidates.length === 1 ? 'candidate' : 'candidates'],
        [String(model.rounds.length),
          model.rounds.length === 1 ? 'count round' : 'count rounds']
      ].forEach(function (pair) {
        var stat = mnnEl('div', 'mnn-stat');
        stat.appendChild(mnnEl('span', 'mnn-stat-value', pair[0]));
        stat.appendChild(mnnEl('span', 'mnn-stat-label', pair[1]));
        stats.appendChild(stat);
      });
      article.appendChild(stats);

      if (model.tcp) {
        var tcpSection = mnnEl('section', 'mnn-results-block');
        tcpSection.appendChild(helpers.sectionHead(
          'Two-candidate preferred', 'vote'));
        var tcpBar = mnnEl('div', 'mnn-tcp-bar');
        tcpBar.setAttribute('role', 'img');
        tcpBar.setAttribute('aria-label',
          model.tcp.rows.map(function (row) {
            return row.name + ' ' + row.votes + ' votes, ' +
              row.shareLabel;
          }).join('; '));
        model.tcp.rows.forEach(function (row) {
          var segment = mnnEl('span', 'mnn-tcp-segment');
          helpers.accent(segment, row.colour);
          segment.style.width = row.share + '%';
          tcpBar.appendChild(segment);
        });
        tcpSection.appendChild(tcpBar);
        var tcpNames = mnnEl('div', 'mnn-tcp-names');
        model.tcp.rows.forEach(function (row) {
          var item = mnnEl('div', 'mnn-tcp-name');
          var avatar = helpers.avatar(row.person, 'small', row.colour);
          if (avatar) item.appendChild(avatar);
          var copy = mnnEl('span', 'mnn-tcp-copy');
          copy.appendChild(mnnEl('strong', '', row.name));
          copy.appendChild(mnnEl('span', '',
            row.partyName + ' · ' + row.votes +
            (row.votes === 1 ? ' vote' : ' votes') + ' · ' +
            row.shareLabel));
          item.appendChild(copy);
          tcpNames.appendChild(item);
        });
        tcpSection.appendChild(tcpNames);
        if (model.tcp.computed) {
          tcpSection.appendChild(mnnEl('p', 'mnn-note',
            'Calculated from the stored ballots. Preference ' +
            'distribution continued after the majority was reached.'));
        }
        if (model.tcpFlow.length) {
          tcpSection.appendChild(mnnEl('h3', 'mnn-subhead',
            "Eliminated candidates' first preferences"));
          model.tcpFlow.forEach(function (entry) {
            var flowRow = mnnEl('div', 'mnn-tcp-flow-row');
            var flowHead = mnnEl('p', 'mnn-tcp-flow-head');
            flowHead.appendChild(mnnEl('strong', '', entry.name));
            flowHead.appendChild(mnnEl('span', '',
              entry.partyName + ' · ' + entry.total +
              ' first preference' + (entry.total === 1 ? '' : 's')));
            flowRow.appendChild(flowHead);
            var flowBar = mnnEl('div', 'mnn-tcp-bar mnn-tcp-flow-bar');
            flowBar.setAttribute('role', 'img');
            flowBar.setAttribute('aria-label',
              entry.toA + ' to ' + entry.aName + ', ' +
              entry.toB + ' to ' + entry.bName);
            var segA = mnnEl('span', 'mnn-tcp-segment');
            helpers.accent(segA, entry.aColour);
            segA.style.width = entry.aShare + '%';
            flowBar.appendChild(segA);
            var segB = mnnEl('span', 'mnn-tcp-segment');
            helpers.accent(segB, entry.bColour);
            segB.style.width = (100 - entry.aShare) + '%';
            flowBar.appendChild(segB);
            flowRow.appendChild(flowBar);
            var counts = mnnEl('p', 'mnn-tcp-flow-counts');
            counts.appendChild(mnnEl('span', '',
              entry.toA + ' to ' + entry.aName));
            counts.appendChild(mnnEl('span', '',
              entry.toB + ' to ' + entry.bName));
            flowRow.appendChild(counts);
            tcpSection.appendChild(flowRow);
          });
        }
        article.appendChild(tcpSection);
      } else if (model.candidates.length >= 2) {
        var tcpMissing = mnnEl('section', 'mnn-results-block');
        tcpMissing.appendChild(helpers.sectionHead(
          'Two-candidate preferred', 'vote'));
        tcpMissing.appendChild(mnnEl('p', 'mnn-note',
          'Two-candidate-preferred figures are unavailable ' +
          'because the stored ballots do not reproduce this ' +
          'recorded count.'));
        article.appendChild(tcpMissing);
      }

      var fpSection = mnnEl('section', 'mnn-results-block');
      fpSection.appendChild(
        helpers.sectionHead('First preferences', 'chart'));
      model.firstPreferences.forEach(function (row) {
        fpSection.appendChild(helpers.barRow(row, model.formal));
      });
      article.appendChild(fpSection);

      if (model.swing) {
        var swingSection = mnnEl('section', 'mnn-results-block');
        swingSection.appendChild(
          helpers.sectionHead('Electoral swing', 'chart'));
        swingSection.appendChild(mnnEl('p', 'mnn-note',
          model.swing.comparable
            ? 'First-preference share change since ' +
              model.swing.previousName + ' (' +
              model.swing.previousDate + '), in percentage ' +
              'points. This is electoral swing, not party ' +
              'relationship swing.'
            : model.swing.note));
        if (model.swing.comparable) {
          model.swing.rows.forEach(function (row) {
            var line = mnnEl('p', 'mnn-swing-row');
            line.setAttribute('aria-label',
              row.label + ': ' + row.valueLabel);
            var swatch = mnnEl('span', 'mnn-swatch');
            helpers.accent(swatch, row.colour);
            swatch.setAttribute('aria-hidden', 'true');
            line.appendChild(swatch);
            line.appendChild(mnnEl('span', 'mnn-swing-label',
              row.label));
            line.appendChild(mnnEl('span', 'mnn-swing-value',
              row.valueLabel));
            swingSection.appendChild(line);
          });
          if (model.swing.tcpLabel) {
            swingSection.appendChild(mnnEl('p', 'mnn-note',
              model.swing.tcpLabel));
          }
        }
        article.appendChild(swingSection);
      }

      if (model.rounds.length) {
        var roundsSection = mnnEl('section', 'mnn-results-block');
        roundsSection.appendChild(
          helpers.sectionHead('Round by round', 'list'));
        var eliminatedRound = {};
        model.rounds.forEach(function (round) {
          if (round.eliminatedId) {
            eliminatedRound[round.eliminatedId] = round.round;
          }
        });
        var progression = model.firstPreferences.map(function (row) {
          var steps = [];
          model.rounds.forEach(function (round) {
            round.counts.forEach(function (count) {
              if (count.id === row.id && count.votes !== null) {
                steps.push({ round: round.round, votes: count.votes });
              }
            });
          });
          return { row: row, steps: steps,
            eliminatedAt: eliminatedRound[row.id] || null,
            finalVotes: steps.length
              ? steps[steps.length - 1].votes : row.votes };
        }).sort(function (a, b) {
          if (a.row.elected !== b.row.elected) {
            return a.row.elected ? -1 : 1;
          }
          var aOut = a.eliminatedAt || 999;
          var bOut = b.eliminatedAt || 999;
          if (aOut !== bOut) return bOut - aOut;
          return b.finalVotes - a.finalVotes ||
            b.row.votes - a.row.votes;
        });
        var progressionList = mnnEl('div', 'mnn-round-progress');
        progression.forEach(function (entry) {
          var row = entry.row;
          var item = mnnEl('div', 'mnn-round-candidate' +
            (row.elected ? ' is-winner' : ''));
          helpers.accent(item, row.colour);
          var head = mnnEl('div', 'mnn-round-candidate-head');
          var avatar = helpers.avatar(row.person, 'small', row.colour);
          if (avatar) head.appendChild(avatar);
          if (!row.isIndependent) {
            var logo = helpers.logo(row.colour, row.logoId, 'small');
            if (logo) head.appendChild(logo);
          }
          var copy = mnnEl('span', 'mnn-round-candidate-copy');
          copy.appendChild(mnnEl('strong', '', row.name));
          copy.appendChild(mnnEl('span', '', row.partyName));
          head.appendChild(copy);
          head.appendChild(mnnEl('span', 'mnn-round-outcome',
            row.elected ? 'Elected'
              : entry.eliminatedAt
                ? 'Out in round ' + entry.eliminatedAt
                : 'Finalist'));
          item.appendChild(head);
          var steps = mnnEl('ol', 'mnn-round-steps');
          steps.setAttribute('aria-label', row.name +
            ' votes by round: ' + entry.steps.map(function (step) {
              return 'round ' + step.round + ', ' + step.votes;
            }).join('; '));
          entry.steps.forEach(function (step, index) {
            var chip = mnnEl('li', 'mnn-round-step' +
              (index === entry.steps.length - 1 ? ' is-final' : ''));
            chip.appendChild(mnnEl('span', 'mnn-round-step-label',
              'R' + step.round));
            chip.appendChild(mnnEl('strong', '', String(step.votes)));
            steps.appendChild(chip);
          });
          item.appendChild(steps);
          progressionList.appendChild(item);
        });
        roundsSection.appendChild(progressionList);
        model.rounds.forEach(function (round) {
          if (round.majorityName) {
            roundsSection.appendChild(mnnEl('p', 'mnn-note',
              round.majorityName + ' reached a majority in round ' +
              round.round + '.'));
          }
        });
        model.notes.forEach(function (note) {
          roundsSection.appendChild(mnnEl('p', 'mnn-note', note));
        });
        article.appendChild(roundsSection);
      }
      if (model.ballotInsights && model.ballotInsights.length) {
        article.appendChild(
          mnnBallotInsightsNode(doc, model, helpers));
      }
      if (model.voteBreakdown &&
          model.voteBreakdown.voters.length) {
        article.appendChild(
          mnnVoteBreakdownNode(doc, model, helpers));
      }
    } else if (model.converted) {
      article.appendChild(mnnEl('p', 'mnn-note',
        'No presidential vote figures are recorded for this ' +
        'converted government, so none are shown.'));
    }

    if (model.tracker) {
      var trackerSection = mnnEl('section', 'mnn-tracker');
      helpers.accent(trackerSection, model.tracker.colour);
      trackerSection.appendChild(
        helpers.sectionHead('Policy tracker', 'book'));
      var status = mnnEl('p', 'mnn-tracker-status');
      status.appendChild(mnnEl('span',
        'mnn-status-chip mnn-status-' + model.tracker.status,
        model.tracker.statusLabel));
      if (model.tracker.updatedAt) {
        status.appendChild(mnnEl('span', 'mnn-note',
          'Updated ' + mnnFormatShortDate(model.tracker.updatedAt) + '.'));
      }
      trackerSection.appendChild(status);
      trackerSection.appendChild(mnnEl('p', 'mnn-tracker-policy',
        model.tracker.partyName + ' ' +
        model.tracker.policyLabel.toLowerCase() + ': ' +
        model.tracker.policy));
      var trackerLink = mnnEl('a', 'mnn-text-link',
        'Update status in the History museum');
      trackerLink.href = '#/history';
      trackerSection.appendChild(trackerLink);
      article.appendChild(trackerSection);
    }
    return article;
  }

  function mnnBreakdownRow(doc, helpers, label, colour, logoId, yes, no) {
    var mnnEl = helpers.el;
    var row = mnnEl('div', 'mnn-breakdown-row');
    var labelNode = mnnEl('span', 'mnn-breakdown-label');
    if (colour) {
      var logo = helpers.logo(colour, logoId, 'small');
      if (logo) labelNode.appendChild(logo);
      else {
        var swatch = mnnEl('span', 'mnn-swatch');
        helpers.accent(swatch, colour);
        labelNode.appendChild(swatch);
      }
    } else {
      labelNode.appendChild(mnnEl('span', 'mnn-logo-gap'));
    }
    labelNode.appendChild(mnnEl('span', 'mnn-breakdown-name', label));
    row.appendChild(labelNode);
    var total = yes + no;
    var bar = mnnEl('span', 'mnn-breakdown-bar');
    bar.setAttribute('aria-hidden', 'true');
    var yesSegment = mnnEl('span', 'mnn-yes-segment');
    yesSegment.style.width =
      (total > 0 ? yes / total * 100 : 0) + '%';
    var noSegment = mnnEl('span', 'mnn-no-segment');
    noSegment.style.width =
      (total > 0 ? no / total * 100 : 0) + '%';
    bar.appendChild(yesSegment);
    bar.appendChild(noSegment);
    row.appendChild(bar);
    row.appendChild(mnnEl('span', 'mnn-breakdown-counts',
      'Yes ' + yes + ' · No ' + no));
    return row;
  }

  function mnnReferendumStoryNode(doc, state, ref, helpers) {
    var mnnEl = helpers.el;
    var model = mnnReferendumModel(state, ref);
    var article = mnnEl('article', 'mnn-story');
    article.appendChild(mnnEl('p',
      'mnn-kicker mnn-kicker--referendum', model.kicker));
    var headline = mnnEl('h1', 'mnn-headline', model.headline);
    headline.setAttribute('tabindex', '-1');
    headline.setAttribute('data-mnn-title', '');
    article.appendChild(headline);
    article.appendChild(mnnEl('p',
      'mnn-outcome mnn-outcome-' + model.outcome,
      model.outcomeLabel));
    article.appendChild(mnnEl('p', 'mnn-lede', model.lede));
    if (model.cover && helpers.coverNode) {
      var coverFigure = mnnEl('figure', 'mnn-cover-figure');
      coverFigure.appendChild(
        helpers.coverNode(model.cover, 'hero'));
      coverFigure.appendChild(mnnEl('figcaption',
        'mnn-cover-caption', model.cover.caption));
      article.appendChild(coverFigure);
    }
    article.appendChild(helpers.bylineRow(model, ref));

    var barSection = mnnEl('section', 'mnn-results-block');
    barSection.appendChild(helpers.sectionHead('The result', 'scale'));
    var bar = mnnEl('div', 'mnn-ref-bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label',
      model.yes + ' Yes votes and ' + model.no + ' No votes');
    var yesSegment = mnnEl('span', 'mnn-yes-segment');
    yesSegment.style.width = model.yesShare + '%';
    var noSegment = mnnEl('span', 'mnn-no-segment');
    noSegment.style.width = model.noShare + '%';
    bar.appendChild(yesSegment);
    bar.appendChild(noSegment);
    barSection.appendChild(bar);
    barSection.appendChild(mnnEl('p', 'mnn-ref-labels',
      'Yes ' + model.yesShareLabel + ' (' + model.yes + ') · No ' +
      model.noShareLabel + ' (' + model.no + ')'));
    barSection.appendChild(mnnEl('p', 'mnn-note',
      'Yes needs more than 50% to pass. Exactly 50% is not enough.'));
    var stats = mnnEl('div', 'mnn-stats');
    [
      [String(model.yes), 'Yes votes'],
      [String(model.no), 'No votes'],
      [model.electorate
        ? model.total + ' of ' + model.electorate
        : String(model.total), 'ballots cast'],
      [model.turnoutLabel || 'Not recorded', 'turnout']
    ].forEach(function (pair) {
      var stat = mnnEl('div', 'mnn-stat');
      stat.appendChild(mnnEl('span', 'mnn-stat-value', pair[0]));
      stat.appendChild(mnnEl('span', 'mnn-stat-label', pair[1]));
      stats.appendChild(stat);
    });
    barSection.appendChild(stats);
    article.appendChild(barSection);

    if (model.partyBreakdown && model.partyBreakdown.length) {
      var partySection = mnnEl('section', 'mnn-results-block');
      partySection.appendChild(
        helpers.sectionHead('How each party voted', 'flag'));
      model.partyBreakdown.forEach(function (row) {
        partySection.appendChild(mnnBreakdownRow(
          doc, helpers, row.name, row.colour, row.logoId,
          row.yes, row.no));
      });
      article.appendChild(partySection);
    }
    if (model.ideologyBreakdown && model.ideologyBreakdown.length) {
      var ideologySection = mnnEl('section', 'mnn-results-block');
      ideologySection.appendChild(
        helpers.sectionHead('How each ideology voted', 'users'));
      model.ideologyBreakdown.forEach(function (row) {
        var stance = row.stance === 'yes' ? 'Yes'
          : row.stance === 'no' ? 'No' : 'Maybe';
        ideologySection.appendChild(mnnBreakdownRow(
          doc, helpers,
          row.label + ' · stance ' + stance, '', null,
          row.yes, row.no));
      });
      article.appendChild(ideologySection);
    }
    if (!model.partyBreakdown && !model.ideologyBreakdown) {
      article.appendChild(mnnEl('p', 'mnn-note',
        'Party and ideology breakdowns were not recorded for ' +
        'this count.'));
    }
    return article;
  }

  /* Shared share-image pipeline for the MNN report, the
     counted lineup and the editor lineup. Every stage is
     bounded and the done callback fires exactly once with
     a terminal status, so Preparing image can never hang:
     image load, canvas encode and the share sheet each
     time out into the SVG or PNG download fallback, and a
     tainted canvas or a throwing save lands on a plain
     error instead of silence. The SVG is self-contained
     (initial discs, inline emblems and flag), so no
     external portrait can block or taint generation; if
     one ever slips in, the encode failure falls back to
     the SVG download. */
  function mnnDownloadImage(image, filename, done, options) {
    options = options || {};
    var doc = options.document ||
      (typeof document !== 'undefined' ? document : null);
    var ImageCtor = options.Image ||
      (typeof Image !== 'undefined' ? Image : null);
    var nav = options.navigator ||
      (typeof navigator !== 'undefined' ? navigator : null);
    var UrlApi = options.URL ||
      (typeof URL !== 'undefined' ? URL : null);
    var BlobCtor = options.Blob ||
      (typeof Blob !== 'undefined' ? Blob : null);
    var FileCtor = options.File ||
      (typeof File !== 'undefined' ? File : null);
    var setTimer = options.setTimeout || setTimeout;
    var clearTimer = options.clearTimeout || clearTimeout;
    var timeouts = options.timeouts || {};
    var imageTimeout = timeouts.image || 8000;
    var encodeTimeout = timeouts.encode || 8000;
    var shareTimeout = timeouts.share || 120000;
    var finished = false;
    var timers = [];
    var svgUrl = null;

    function later(fn, ms) {
      var timer = setTimer(fn, ms);
      timers.push(timer);
      return timer;
    }
    function finish(message) {
      if (finished) return;
      finished = true;
      timers.forEach(function (timer) { clearTimer(timer); });
      timers = [];
      if (svgUrl && UrlApi && UrlApi.revokeObjectURL) {
        try { UrlApi.revokeObjectURL(svgUrl); } catch (e) {}
        svgUrl = null;
      }
      if (done) {
        try { done(message); } catch (e) {}
      }
    }
    function saveBlob(blob, name) {
      if (options.saveBlob) {
        options.saveBlob(blob, name);
        return;
      }
      if (!doc || !UrlApi || !UrlApi.createObjectURL) {
        throw new Error('Download unavailable');
      }
      var url = UrlApi.createObjectURL(blob);
      var link = doc.createElement('a');
      link.href = url;
      link.download = name;
      doc.body.appendChild(link);
      link.click();
      link.remove();
      setTimer(function () {
        try { UrlApi.revokeObjectURL(url); } catch (e) {}
      }, 30000);
    }
    function saveSvg(message) {
      if (finished) return;
      try {
        if (!BlobCtor) throw new Error('Blob unavailable');
        saveBlob(new BlobCtor([image.svg],
          { type: 'image/svg+xml;charset=utf-8' }),
          filename.replace(/\.png$/, '.svg'));
        finish(message || 'SVG downloaded.');
      } catch (error) {
        finish('That image could not be prepared. Try again.');
      }
    }
    function savePng(blob, message) {
      if (finished) return;
      try {
        saveBlob(blob, filename);
        finish(message || 'PNG downloaded.');
      } catch (error) {
        saveSvg('PNG was unavailable, so the SVG was ' +
          'downloaded.');
      }
    }

    if (!image || !image.svg || !filename) {
      finish('That image could not be prepared. Try again.');
      return;
    }
    if (!doc || !ImageCtor || !UrlApi ||
        !UrlApi.createObjectURL || !BlobCtor) {
      saveSvg();
      return;
    }

    var stage = 'load';
    var loadTimer = later(function () {
      if (stage !== 'load') return;
      stage = 'done';
      saveSvg('PNG took too long, so the SVG was downloaded.');
    }, imageTimeout);

    var picture;
    try {
      svgUrl = UrlApi.createObjectURL(new BlobCtor([image.svg],
        { type: 'image/svg+xml;charset=utf-8' }));
      picture = new ImageCtor();
    } catch (error) {
      clearTimer(loadTimer);
      saveSvg('PNG was unavailable, so the SVG was downloaded.');
      return;
    }
    picture.onload = function () {
      if (finished || stage !== 'load') return;
      stage = 'encode';
      clearTimer(loadTimer);
      if (svgUrl) {
        try { UrlApi.revokeObjectURL(svgUrl); } catch (e) {}
        svgUrl = null;
      }
      var encodeTimer = later(function () {
        if (stage !== 'encode') return;
        stage = 'done';
        saveSvg('PNG took too long, so the SVG was ' +
          'downloaded.');
      }, encodeTimeout);
      try {
        var canvas = doc.createElement('canvas');
        /* Cap the raster area so a tall report stays inside
           mobile canvas limits instead of encoding to null
           or stalling. */
        var scale = Math.min(2, Math.sqrt(12000000 /
          Math.max(1, image.width * image.height)));
        canvas.width = Math.max(1,
          Math.round(image.width * scale));
        canvas.height = Math.max(1,
          Math.round(image.height * scale));
        var context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        context.drawImage(picture, 0, 0,
          canvas.width, canvas.height);
        if (!canvas.toBlob) throw new Error('Canvas unavailable');
        canvas.toBlob(function (blob) {
          if (finished || stage !== 'encode') return;
          clearTimer(encodeTimer);
          if (!blob) {
            stage = 'done';
            saveSvg('PNG was unavailable, so the SVG was ' +
              'downloaded.');
            return;
          }
          stage = 'share';
          var canShareFile = false;
          var file = null;
          if (nav && nav.share && nav.canShare && FileCtor &&
              /Android|iPhone|iPad|iPod|Mobile/i.test(
                nav.userAgent || '')) {
            try {
              file = new FileCtor([blob], filename,
                { type: 'image/png' });
              canShareFile = !!nav.canShare({ files: [file] });
            } catch (shareCheckError) {
              canShareFile = false;
            }
          }
          if (!canShareFile) {
            stage = 'done';
            savePng(blob, 'PNG downloaded.');
            return;
          }
          var shareTimer = later(function () {
            if (stage !== 'share') return;
            stage = 'done';
            savePng(blob, 'Sharing took too long, so the PNG ' +
              'was downloaded instead.');
          }, shareTimeout);
          var shareResult;
          try {
            shareResult = nav.share({ files: [file],
              title: options.title || 'MNN result' });
          } catch (shareError) {
            clearTimer(shareTimer);
            stage = 'done';
            savePng(blob, 'Sharing was unavailable; the PNG ' +
              'was downloaded instead.');
            return;
          }
          if (!shareResult || !shareResult.then) {
            clearTimer(shareTimer);
            stage = 'done';
            finish('Share image ready.');
            return;
          }
          shareResult.then(function () {
            if (finished || stage !== 'share') return;
            clearTimer(shareTimer);
            stage = 'done';
            finish('Share image ready.');
          }, function (error) {
            if (finished || stage !== 'share') return;
            clearTimer(shareTimer);
            stage = 'done';
            if (error && error.name === 'AbortError') {
              finish('');
              return;
            }
            savePng(blob, 'Sharing was unavailable; the PNG ' +
              'was downloaded instead.');
          });
        }, 'image/png');
      } catch (canvasError) {
        clearTimer(encodeTimer);
        if (stage === 'encode') {
          stage = 'done';
          saveSvg('PNG was unavailable, so the SVG was ' +
            'downloaded.');
        }
      }
    };
    picture.onerror = function () {
      if (finished || stage !== 'load') return;
      stage = 'done';
      clearTimer(loadTimer);
      saveSvg('PNG was unavailable, so the SVG was downloaded.');
    };
    try {
      picture.src = svgUrl;
    } catch (srcError) {
      if (stage === 'load') {
        stage = 'done';
        clearTimer(loadTimer);
        saveSvg('PNG was unavailable, so the SVG was ' +
          'downloaded.');
      }
    }
  }

  /* Browser boot for mnn/index.html. Reads the shared save
     through the save guard with the last-good copy deferred
     until a live count commits, renders the
     current hash route, and re-renders on hash change. Theme
     follows the saved tlpl-theme preference and is never
     written from here. */
  function mnnBoot() {
    var mount = document.getElementById('mnnMain');
    if (!mount) return;
    var banner = document.getElementById('mnnBanner');
    function mnnShowBanner(text) {
      if (!banner) return;
      banner.hidden = !text;
      banner.textContent = text || '';
    }
    var required = [
      [core, 'countPreferential'], [core, 'buildGovernmentHistory'],
      [core, 'referendumOutcome'], [domain, 'electionPolicyKind'],
      [domain, 'eligibleVoterIdsFor'],
      [domain, 'buildHistoryGlance'],
      [domain, 'buildPollingDeskModel'],
      [domain, 'previewElectionCount'],
      [domain, 'commitElectionCount'],
      [identity, 'createTemplateAvatar'],
      [root.TLPLSave, 'createSaveGuard'],
      [root.TLPLStorage, 'migrateSave']
    ];
    var mismatch = required.some(function (pair) {
      return !pair[0] || typeof pair[0][pair[1]] !== 'function';
    });
    if (mismatch) {
      if (root.TLPLAssetRecovery &&
          root.TLPLAssetRecovery.recoverOnce(239)) {
        return;
      }
      mnnShowBanner('MNN is holding an older copy of part of the ' +
        'site, so it cannot load safely. Reload the page. Your ' +
        'island data has not been changed.');
      if (banner) {
        var reloadButton = document.createElement('button');
        reloadButton.type = 'button';
        reloadButton.className = 'mnn-banner-reload';
        reloadButton.textContent = 'Reload';
        reloadButton.addEventListener('click', function () {
          window.location.reload();
        });
        banner.appendChild(reloadButton);
      }
      return;
    }
    if (root.TLPLAssetRecovery) {
      root.TLPLAssetRecovery.clearRecovery(239);
    }
    var themeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    function mnnApplyTheme() {
      var pref = 'system';
      try { pref = localStorage.getItem('tlpl-theme') || 'system'; }
      catch (e) { pref = 'system'; }
      var dark = pref === 'dark' ||
        (pref === 'system' && themeQuery.matches);
      document.documentElement.setAttribute(
        'data-bs-theme', dark ? 'dark' : 'light');
    }
    if (themeQuery.addEventListener) {
      themeQuery.addEventListener('change', mnnApplyTheme);
    }
    var guard = root.TLPLSave.createSaveGuard(
      localStorage, { deferLastGood: true });
    var loaded = guard.load();
    var state = loaded.state;
    var islandNode = document.getElementById('mnnIsland');
    if (islandNode && state) {
      islandNode.textContent = mnnIslandName(state);
    }
    var flagNode = document.getElementById('mnnFlag');
    if (flagNode && state && identity.createIslandFlag) {
      flagNode.appendChild(identity.createIslandFlag(
        document, identity.islandFlagIndex(state)));
    }
    if (loaded.reason) mnnShowBanner(loaded.reason);
    /* Input modality, matching the tool. MNN did not
       track it, so script-focusing each new route title
       inherited the browser focus-visible heuristic after
       a click or tap and ringed or selected the title.
       Pointer navigation now never focuses the title;
       keyboard navigation still lands on it. */
    var inputModality = 'pointer';
    function mnnSetModality(next) {
      inputModality = next;
      document.documentElement.setAttribute(
        'data-input-modality', next);
    }
    document.addEventListener('pointerdown', function () {
      mnnSetModality('pointer');
    }, true);
    document.addEventListener('touchstart', function () {
      mnnSetModality('pointer');
    }, { capture: true, passive: true });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Shift' && event.key !== 'Control' &&
          event.key !== 'Alt' && event.key !== 'Meta') {
        mnnSetModality('keyboard');
      }
    }, true);
    mnnSetModality('pointer');
    var menuButton = document.getElementById('mnnMenuButton');
    var menu = document.getElementById('mnnSectionMenu');
    var menuClose = document.getElementById('mnnMenuClose');
    var currentSection = document.getElementById('mnnCurrentSection');
    function mnnCloseMenu() {
      if (!menu) return;
      if (typeof menu.close === 'function' && menu.open) menu.close();
      else menu.removeAttribute('open');
      if (menuButton) {
        menuButton.setAttribute('aria-expanded', 'false');
        menuButton.setAttribute('aria-label', 'Open MNN sections');
      }
    }
    function mnnOpenMenu() {
      if (!menu) return;
      if (typeof menu.showModal === 'function') {
        if (!menu.open) menu.showModal();
      } else {
        menu.setAttribute('open', '');
      }
      if (menuButton) {
        menuButton.setAttribute('aria-expanded', 'true');
        menuButton.setAttribute('aria-label', 'Close MNN sections');
      }
      var target = menu.querySelector('[data-mnn-nav].is-active') ||
        menuClose || menu.querySelector('[data-mnn-nav]');
      if (target) target.focus({ preventScroll: true });
    }
    if (menuButton && menu) {
      menuButton.addEventListener('click', function () {
        if (menu.open) mnnCloseMenu();
        else mnnOpenMenu();
      });
      if (menuClose) {
        menuClose.addEventListener('click', function () {
          mnnCloseMenu();
          menuButton.focus({ preventScroll: true });
        });
      }
      Array.prototype.forEach.call(
        menu.querySelectorAll('[data-mnn-nav]'),
        function (link) {
          link.addEventListener('click', mnnCloseMenu);
        });
      menu.addEventListener('click', function (event) {
        if (event.target === menu) mnnCloseMenu();
      });
      menu.addEventListener('close', function () {
        if (menuButton) {
          menuButton.setAttribute('aria-expanded', 'false');
          menuButton.setAttribute('aria-label', 'Open MNN sections');
        }
      });
      menu.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !menu.showModal) {
          event.preventDefault();
          mnnCloseMenu();
          menuButton.focus({ preventScroll: true });
        }
      });
    }
    function mnnRenderRoute(focusTitle) {
      var route = mnnParseRoute(window.location.hash);
      mount.innerHTML = '';
      mount.appendChild(mnnRender(document, state, route, {
        writesEnabled: guard.writesEnabled(),
        backupNeeded: guard.backupOfferNeeded(),
        onCommit: function (electionId, result) {
          var committed = domain.commitElectionCount(
            state, electionId, result);
          if (committed.error) return committed;
          try { guard.write(state); }
          catch (e) { return { error: e.message }; }
          return committed;
        },
        onHistoryNote: function (termId, value) {
          if (!guard.writesEnabled()) {
            return { error: 'MNN is read-only for this save.' };
          }
          var before = JSON.stringify(state);
          domain.setOfficialNote(state, termId, value);
          try { guard.write(state); }
          catch (e) {
            var restored = JSON.parse(before);
            Object.keys(state).forEach(function (key) {
              delete state[key];
            });
            Object.assign(state, restored);
            return { error: e.message };
          }
          return { ok: true };
        },
        onPolicyStatus: function (electionId, status) {
          if (!guard.writesEnabled()) {
            return { error: 'MNN is read-only for this save.' };
          }
          var before = JSON.stringify(state);
          var updated = domain.setPolicyStatus(
            state, electionId, status);
          if (!updated) {
            return { error: 'That policy cannot be updated.' };
          }
          try { guard.write(state); }
          catch (e) {
            var restored = JSON.parse(before);
            Object.keys(state).forEach(function (key) {
              delete state[key];
            });
            Object.assign(state, restored);
            return { error: e.message };
          }
          return { ok: true };
        },
        onConductPoll: function (request) {
          if (!guard.writesEnabled()) {
            return { error: 'MNN is read-only for this save.' };
          }
          var before = JSON.stringify(state);
          var result = domain.conductPoll(state, request,
            function (prefix) {
              return prefix + Date.now().toString(36) +
                Math.random().toString(36).slice(2, 8);
            });
          if (result && result.error) {
            var restoredOnError = JSON.parse(before);
            Object.keys(state).forEach(function (key) {
              delete state[key];
            });
            Object.assign(state, restoredOnError);
            return result;
          }
          try { guard.write(state); }
          catch (e) {
            var restored = JSON.parse(before);
            Object.keys(state).forEach(function (key) {
              delete state[key];
            });
            Object.assign(state, restored);
            return { error: e.message };
          }
          return result;
        },
        onDeletePolls: function (request) {
          if (!guard.writesEnabled()) {
            return { error: 'MNN is read-only for this save.' };
          }
          var before = JSON.stringify(state);
          var result = domain.deletePolls(state, request);
          if (result && result.error) return result;
          try { guard.write(state); }
          catch (e) {
            var restored = JSON.parse(before);
            Object.keys(state).forEach(function (key) {
              delete state[key];
            });
            Object.assign(state, restored);
            return { error: e.message };
          }
          return result;
        },
        onTieBreak: function (electionId, round, winnerId) {
          var settled = domain.setElectionTieBreak(
            state, electionId, round, winnerId);
          if (settled.error) return settled;
          try { guard.write(state); }
          catch (e) { return { error: e.message }; }
          return settled;
        },
        rerender: function (focusKey) {
          var scrollY = window.scrollY;
          mnnRenderRoute(false);
          window.scrollTo({ top: scrollY, behavior: 'instant' });
          if (focusKey) {
            var target = mount.querySelector(
              '[data-mnn-focus="' + focusKey + '"]');
            if (target) target.focus({ preventScroll: true });
          }
        }
      }));
      Array.prototype.forEach.call(
        document.querySelectorAll('[data-mnn-nav]'),
        function (link) {
          var active = link.getAttribute('data-mnn-nav') === route.name ||
            ((route.name === 'election' || route.name === 'live') &&
              link.getAttribute('data-mnn-nav') === 'elections') ||
            (route.name === 'referendum' &&
              link.getAttribute('data-mnn-nav') === 'referendums') ||
            (route.name === 'appointment' &&
              link.getAttribute('data-mnn-nav') === 'appointments');
          link.classList.toggle('is-active', active);
          if (active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
          if (active && currentSection) {
            currentSection.textContent = route.name === 'live'
              ? 'Live count' : link.textContent.trim();
          }
        });
      document.title = route.name === 'live'
        ? 'Live count - MNN'
        : route.name === 'polling'
        ? 'Polling desk - MNN'
        : route.name === 'history'
        ? 'History - MNN'
        : route.name === 'appointments' ||
            route.name === 'appointment'
        ? 'Appointments - MNN'
        : route.name === 'front'
        ? 'MNN - ' + (state ? mnnIslandName(state) : 'The Political Dream')
        : 'MNN - The Political Dream';
      if (focusTitle) {
        var title = mount.querySelector('[data-mnn-title]');
        if (title && inputModality === 'keyboard') {
          title.focus({ preventScroll: true });
        } else if (title && window.getSelection) {
          var selection = window.getSelection();
          if (selection && selection.anchorNode &&
              title.contains(selection.anchorNode)) {
            selection.removeAllRanges();
          }
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
    window.addEventListener('hashchange', function () {
      mnnCloseMenu();
      /* The skip link targets the mount, not a story route. */
      if (window.location.hash === '#mnnMain' ||
          window.location.hash === '#main') {
        mount.setAttribute('tabindex', '-1');
        mount.focus({ preventScroll: false });
        return;
      }
      mnnRenderRoute(true);
    });
    window.addEventListener('storage', function (event) {
      if (event.key === 'tlpl-theme') mnnApplyTheme();
      if (event.key === 'tlpl-v1') {
        mnnShowBanner('Your island changed in another tab. ' +
          'Reload MNN to read the latest counted results.');
      }
    });
    mnnApplyTheme();
    mnnRenderRoute(false);
    document.documentElement.setAttribute('data-mnn-version', '1');
  }

  if (typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      document.getElementById &&
      document.getElementById('mnnMain')) {
    mnnBoot();
  }

  return {
    parseRoute: mnnParseRoute,
    isCountedElection: mnnIsCountedElection,
    isCountedReferendum: mnnIsCountedReferendum,
    reporterName: mnnReporterName,
    headlineForElection: mnnHeadlineForElection,
    ledeForElection: function (state, election) {
      return mnnElectionModel(state, election).lede;
    },
    electionModel: mnnElectionModel,
    ballotInsightsModel: function (state, election) {
      var result = mnnResultWithTcp(state, election);
      return mnnBallotInsightsModel(state, election,
        mnnCandidateRows(state, election), result);
    },
    voteBreakdownModel: function (state, election) {
      var result = mnnResultWithTcp(state, election);
      return mnnVoteBreakdownModel(state, election,
        mnnCandidateRows(state, election), result);
    },
    historyModel: mnnHistoryModel,
    referendumModel: mnnReferendumModel,
    appointmentModel: mnnAppointmentModel,
    appointmentStories: mnnAppointmentStories,
    frontModel: mnnFrontModel,
    sectionModel: mnnSectionModel,
    pollingModel: mnnPollingModel,
    shareDesign: MNN_SHARE_DESIGN,
    shareReportModel: mnnShareReportModel,
    shareReportSvg: mnnShareReportSvg,
    lineupShareModel: mnnLineupShareModel,
    lineupShareSvg: mnnLineupShareSvg,
    shareLines: mnnShareLines,
    lineupLines: mnnLineupLines,
    shareSvg: mnnShareSvg,
    lineupSvg: mnnLineupSvg,
    downloadImage: mnnDownloadImage,
    wrapText: mnnWrapText,
    renderMnn: mnnRender
  };
});
