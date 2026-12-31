/* MNN, the news section of The Political Dream beta.
   A separate destination with its own editorial design: it
   publishes counted election and referendum results as stories.
   Read-only by design. This file never writes the save, never
   settles a reporter, and never changes a counted result: the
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
    if (!core) { try { core = require('../../core.js'); } catch (e) { core = null; } }
    if (!domain) { try { domain = require('../../domain.js'); } catch (e) { domain = null; } }
    if (!identity) { try { identity = require('../../identity.js'); } catch (e) { identity = null; } }
  }
  var mnn = factory(root || {}, core || {}, domain || {}, identity || {});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = mnn;
  }
  if (root) root.TLPLBetaMnn = mnn;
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

  /* Hash routing. Front page, two section lists, and one story
     per counted election or referendum. Unknown hashes fall
     back to the front page rather than a blank screen. */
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
    if (parts.length === 2 &&
        (parts[0] === 'election' || parts[0] === 'referendum')) {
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
    var governingNames = record
      ? record.governingParties.map(function (party) {
          return mnnPartyDisplayName(party,
            party.candidateName || presidentName);
        })
      : (formation.governingParties || []).map(function (party) {
          return mnnPartyDisplayName(party,
            party.candidateName || presidentName);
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
      var names = ministry.governingNames;
      if (names.length) {
        return mnnJoinNames(names) +
          (names.length > 1 ? ' form government' : ' forms government');
      }
    }
    return winnerName + ' elected ' + title;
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
            winner: !!round.winner,
            majorityName: round.majority
              ? (rows.filter(function (row) {
                  return row.id === round.majority;
                })[0] || {}).name || '' : ''
          };
        }) : [];
    var ministry = mnnMinistryModel(state, election, winnerRow);
    var tracker = mnnPolicyTracker(state, election, winnerRow);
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
      tracker: tracker,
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
      lede += ' ' + mnnJoinNames(model.ministry.governingNames) +
        (model.ministry.governingNames.length > 1
          ? ' form the government' : ' forms the government') +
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

  function mnnStoryCard(state, kind, item) {
    if (kind === 'election') {
      var election = mnnElectionModel(state, item);
      return {
        kind: kind, id: item.id, href: election.href,
        kicker: election.kicker,
        headline: election.headline,
        summary: election.name + ' · ' + election.winnerName +
          (election.winnerPartyName
            ? ', ' + election.winnerPartyName : ''),
        dateLabel: election.dateLabel,
        countedAt: election.countedAt,
        colour: election.winnerColour,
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
      colour: ref.outcome === 'no' ? MNN_NO_COLOUR : MNN_YES_COLOUR,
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
    var stories = elections.map(function (item) {
      return { kind: 'election', item: item };
    }).concat(referendums.map(function (item) {
      return { kind: 'referendum', item: item };
    }));
    stories.sort(function (a, b) {
      return mnnOccurrenceAt(b.item) - mnnOccurrenceAt(a.item) ||
        ((b.item.createdAt || 0) - (a.item.createdAt || 0));
    });
    return { elections: elections, referendums: referendums,
      stories: stories };
  }

  /* Front page: the latest counted election leads, then every
     other counted story newest first. The lead is not repeated
     in the list below it. */
  function mnnFrontModel(state) {
    var counted = mnnCountedStories(state);
    var leadElection = counted.elections[0] || null;
    var lead = leadElection
      ? mnnElectionModel(state, leadElection) : null;
    var cards = counted.stories.filter(function (story) {
      return !(leadElection && story.kind === 'election' &&
        story.item.id === leadElection.id);
    }).map(function (story) {
      return mnnStoryCard(state, story.kind, story.item);
    });
    return {
      islandName: mnnIslandName(state),
      lead: lead,
      cards: cards,
      electionCount: counted.elections.length,
      referendumCount: counted.referendums.length
    };
  }

  function mnnSectionModel(state, kind) {
    var counted = mnnCountedStories(state);
    var items = kind === 'elections'
      ? counted.elections : counted.referendums;
    return {
      islandName: mnnIslandName(state),
      kind: kind,
      title: kind === 'elections' ? 'Elections' : 'Referendums',
      cards: items.map(function (item) {
        return mnnStoryCard(state,
          kind === 'elections' ? 'election' : 'referendum', item);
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

  function mnnShareLines(state, election) {
    var model = mnnElectionModel(state, election);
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
    if (model.tracker) {
      lines.push(model.tracker.partyName + ' ' +
        model.tracker.policyLabel.toLowerCase() + ': ' +
        model.tracker.policy);
      lines.push('Policy status: ' + model.tracker.statusLabel);
    }
    return lines;
  }

  function mnnLineupLines(state, election) {
    var model = mnnElectionModel(state, election);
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

  function mnnEscapeSvg(value) {
    return String(value == null ? '' : value)
      .replace(/[&<>"']/g, function (character) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
          '"': '&quot;', "'": '&apos;' }[character];
      });
  }

  function mnnSvgTextLines(lines, x, y, size, fill, weight, anchor) {
    var tspans = lines.map(function (line, index) {
      return '<tspan x="' + x + '" dy="' +
        (index ? Math.round(size * 1.25) : 0) + '">' +
        mnnEscapeSvg(line) + '</tspan>';
    }).join('');
    return '<text x="' + x + '" y="' + y + '" fill="' + fill +
      '" font-family="Georgia, Times New Roman, serif" font-size="' +
      size + '" font-weight="' + weight + '" text-anchor="' +
      (anchor || 'start') + '">' + tspans + '</text>';
  }

  /* Share report image, drawn as SVG text so it can download
     as SVG directly or render to PNG on a canvas. The layout
     grows with the wrapped text: nothing is truncated. */
  function mnnShareSvg(state, election) {
    var model = mnnElectionModel(state, election);
    var width = 1200;
    var blocks = [];
    var y = 210;
    function mnnAddBlock(text, size, weight, fill, chars, gap) {
      var lines = mnnWrapText(text, chars);
      blocks.push(mnnSvgTextLines(lines, 72, y, size, fill, weight));
      y += lines.length * Math.round(size * 1.25) + (gap || 16);
    }
    mnnAddBlock(model.kicker.toUpperCase() + ' · ' + model.name,
      20, 700, '#b3261e', 72, 14);
    mnnAddBlock(model.headline, 52, 700, '#171717', 34, 18);
    mnnAddBlock(model.byline + ' · ' + model.dateline,
      20, 400, '#525252', 76, 18);
    mnnAddBlock(model.lede, 24, 400, '#262626', 68, 22);
    if (model.slogan) {
      mnnAddBlock(model.winnerPartyName + ': "' + model.slogan + '"',
        22, 400, '#262626', 72, 20);
    }
    if (model.ministry && model.ministry.formed) {
      mnnAddBlock('The new ministry', 30, 700, '#171717', 60, 14);
      mnnAddBlock(model.ministry.presidentTitle + ': ' +
        model.ministry.presidentName +
        (model.ministry.presidentPartyName
          ? ' (' + model.ministry.presidentPartyName + ')' : ''),
        24, 700, '#171717', 68, 12);
      model.ministry.cabinet.forEach(function (entry) {
        mnnAddBlock(entry.title + ': ' +
          (entry.vacant ? 'Vacant'
            : entry.ministerName +
              (entry.partyName ? ' · ' + entry.partyName : '')),
          22, 400, entry.vacant ? '#666666' : '#262626', 72, 10);
      });
      y += 12;
    } else if (model.ministry) {
      mnnAddBlock('Cabinet to be announced', 28, 700, '#171717', 60, 20);
    }
    if (model.hasCount) {
      mnnAddBlock('First preferences', 30, 700, '#171717', 60, 16);
      model.firstPreferences.forEach(function (row) {
        var barWidth = Math.max(0, Math.min(1056,
          1056 * row.share / 100));
        blocks.push('<rect x="72" y="' + (y - 20) +
          '" width="1056" height="34" fill="#ececec"/>');
        blocks.push('<rect x="72" y="' + (y - 20) + '" width="' +
          barWidth.toFixed(1) + '" height="34" fill="' +
          row.colour + '"/>');
        mnnAddBlock(row.name + ' · ' + row.partyName + ' · ' +
          row.votes + (row.votes === 1 ? ' vote' : ' votes') +
          ' · ' + row.shareLabel, 21, 700, '#171717', 74, 24);
      });
      if (model.tcp) {
        mnnAddBlock('Two-candidate preferred', 30, 700, '#171717', 60, 16);
        var left = model.tcp.rows[0];
        var right = model.tcp.rows[1];
        var leftWidth = 1056 * left.share / 100;
        blocks.push('<rect x="72" y="' + (y - 20) + '" width="' +
          leftWidth.toFixed(1) + '" height="34" fill="' +
          left.colour + '"/>');
        blocks.push('<rect x="' + (72 + leftWidth).toFixed(1) +
          '" y="' + (y - 20) + '" width="' +
          (1056 - leftWidth).toFixed(1) + '" height="34" fill="' +
          right.colour + '"/>');
        y += 28;
        model.tcp.rows.forEach(function (row) {
          mnnAddBlock(row.name + ' · ' + row.partyName + ' · ' +
            row.votes + (row.votes === 1 ? ' vote' : ' votes') +
            ' · ' + row.shareLabel, 21, 700, '#171717', 74, 12);
        });
        y += 8;
      }
      mnnAddBlock(model.formal + ' formal votes · ' +
        model.informal + ' informal votes' +
        (model.electorate
          ? ' · ' + model.cast + ' of ' + model.electorate +
            ' ballots cast · ' + model.turnoutLabel + ' turnout'
          : ''), 21, 400, '#525252', 76, 20);
    }
    if (model.tracker) {
      mnnAddBlock('Policy tracker', 30, 700, '#171717', 60, 14);
      mnnAddBlock(model.tracker.partyName + ' ' +
        model.tracker.policyLabel.toLowerCase() + ': ' +
        model.tracker.policy, 22, 400, '#262626', 72, 12);
      mnnAddBlock('Policy status: ' + model.tracker.statusLabel,
        22, 700, '#171717', 72, 20);
    }
    var height = y + 72;
    return {
      width: width, height: height,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        width + '" height="' + height + '" viewBox="0 0 ' +
        width + ' ' + height + '">' +
        '<rect width="' + width + '" height="' + height +
        '" fill="#ffffff"/>' +
        '<rect width="' + width + '" height="118" fill="#171717"/>' +
        mnnSvgTextLines(['MNN'], 72, 78, 56, '#ffffff', 700) +
        mnnSvgTextLines(mnnWrapText(
          'Mii News Network · ' + mnnIslandName(state), 44),
          1128, 62, 22, '#ffffff', 400, 'end') +
        '<rect y="118" width="' + width +
        '" height="8" fill="#b3261e"/>' +
        '<rect x="72" y="150" width="1056" height="6" fill="' +
        model.winnerColour + '"/>' +
        blocks.join('') +
        mnnSvgTextLines(['MNN · The Political Dream'],
          72, height - 36, 18, '#666666', 400) +
        '</svg>'
    };
  }

  function mnnLineupSvg(state, election) {
    var model = mnnElectionModel(state, election);
    var width = 1200;
    var blocks = [];
    var y = 210;
    function mnnAddLineupBlock(text, size, weight, fill, chars, gap) {
      var lines = mnnWrapText(text, chars);
      blocks.push(mnnSvgTextLines(lines, 72, y, size, fill, weight));
      y += lines.length * Math.round(size * 1.25) + (gap || 16);
    }
    mnnAddLineupBlock('CANDIDATE LINEUP · ' + model.name,
      20, 700, '#b3261e', 72, 14);
    mnnAddLineupBlock(model.name, 48, 700, '#171717', 36, 16);
    mnnAddLineupBlock(model.winnerTitle + ' · ' +
      model.candidates.length + ' candidates' +
      (model.dateLabel ? ' · ' + model.dateLabel : ''),
      22, 400, '#525252', 72, 26);
    model.candidates.forEach(function (row) {
      blocks.push('<rect x="72" y="' + (y - 28) +
        '" width="10" height="64" fill="' + row.colour + '"/>');
      var lines = mnnWrapText(
        'Candidate ' + row.number + ': ' + row.name, 52);
      blocks.push(mnnSvgTextLines(lines, 108, y, 30,
        '#171717', 700));
      y += lines.length * 38 + 6;
      var partyLines = mnnWrapText(row.partyName, 64);
      blocks.push(mnnSvgTextLines(partyLines, 108, y, 22,
        '#525252', 400));
      y += partyLines.length * 28 + 26;
    });
    var height = y + 56;
    return {
      width: width, height: height,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        width + '" height="' + height + '" viewBox="0 0 ' +
        width + ' ' + height + '">' +
        '<rect width="' + width + '" height="' + height +
        '" fill="#ffffff"/>' +
        '<rect width="' + width + '" height="118" fill="#171717"/>' +
        mnnSvgTextLines(['MNN'], 72, 78, 56, '#ffffff', 700) +
        mnnSvgTextLines(mnnWrapText(
          'Mii News Network · ' + mnnIslandName(state), 44),
          1128, 62, 22, '#ffffff', 400, 'end') +
        '<rect y="118" width="' + width +
        '" height="8" fill="#b3261e"/>' +
        blocks.join('') +
        mnnSvgTextLines(['MNN · The Political Dream'],
          72, height - 36, 18, '#666666', 400) +
        '</svg>'
    };
  }

  /* ---------- Rendering ---------- */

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
        card.kind === 'election' ? 'vote' : 'scale', 'mnn-icon'));
      top.appendChild(mnnEl('span', 'mnn-kicker', card.kicker));
      if (card.dateLabel) {
        top.appendChild(mnnEl('span', 'mnn-card-date', card.dateLabel));
      }
      link.appendChild(top);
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
      button.appendChild(mnnEl('span', '', label));
      var status = mnnEl('span', 'mnn-download-status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      button.addEventListener('click', function () {
        var image;
        try {
          image = makeImage();
        } catch (error) {
          status.textContent = 'That image could not be prepared.';
          return;
        }
        status.textContent = 'Preparing image.';
        mnnDownloadImage(image, filename, function (message) {
          status.textContent = message;
        });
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
      var toolLink = mnnEl('a', 'mnn-text-link', 'Back to Atrium');
      toolLink.href = '../index.html';
      noIsland.appendChild(toolLink);
      fragment.appendChild(noIsland);
      return fragment;
    }

    if (route.name === 'front') {
      var front = mnnFrontModel(state);
      var frontSection = mnnEl('section', 'mnn-front');
      if (!front.lead && !front.cards.length) {
        var emptyTitle = mnnEl('h1', 'mnn-headline',
          'No counted results yet');
        emptyTitle.setAttribute('tabindex', '-1');
        emptyTitle.setAttribute('data-mnn-title', '');
        frontSection.appendChild(emptyTitle);
        frontSection.appendChild(mnnEmptyNote(
          'Count an election or referendum in the tool and the ' +
          'result will lead this page.'));
      } else {
        var frontTitle = mnnEl('h1', 'mnn-front-title', 'Latest results');
        frontTitle.setAttribute('tabindex', '-1');
        frontTitle.setAttribute('data-mnn-title', '');
        frontSection.appendChild(frontTitle);
        if (front.lead) {
          var lead = front.lead;
          var leadCard = mnnStoryCardNode({
            kind: 'election', href: lead.href, kicker: lead.kicker,
            headline: lead.headline,
            summary: lead.lede,
            dateLabel: lead.dateLabel, colour: lead.winnerColour
          }, true);
          var leadVisuals = mnnEl('span', 'mnn-lead-visuals');
          var leadAvatar = mnnAvatar(
            lead.winnerPerson, 'large', lead.winnerColour);
          if (leadAvatar) leadVisuals.appendChild(leadAvatar);
          if (!lead.winnerIndependent) {
            var leadLogo = mnnLogo(
              lead.winnerColour, lead.winnerLogoId, 'regular');
            if (leadLogo) leadVisuals.appendChild(leadLogo);
          }
          if (leadVisuals.childNodes.length) {
            leadCard.insertBefore(leadVisuals, leadCard.childNodes[1]);
          }
          frontSection.appendChild(leadCard);
        }
        if (front.cards.length) {
          frontSection.appendChild(
            mnnSectionHead('More counted results', 'news'));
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

    if (route.name === 'elections' || route.name === 'referendums') {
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
          avatar: mnnAvatar, logo: mnnLogo, bylineRow: mnnBylineRow,
          sectionHead: mnnSectionHead, barRow: mnnBarRow,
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
          avatar: mnnAvatar, logo: mnnLogo, bylineRow: mnnBylineRow,
          sectionHead: mnnSectionHead
        }));
      return fragment;
    }

    return fragment;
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
    var tool = mnnEl('a', 'mnn-text-link', 'Open the tool');
    tool.href = '../index.html';
    links.appendChild(tool);
    var current = mnnEl('a', 'mnn-text-link',
      'Open the current site to run the count');
    current.href = '../../index.html';
    links.appendChild(current);
    section.appendChild(links);
    return section;
  }

  function mnnElectionStoryNode(doc, state, election, helpers) {
    var mnnEl = helpers.el;
    var model = mnnElectionModel(state, election);
    var article = mnnEl('article', 'mnn-story');
    helpers.accent(article, model.winnerColour);
    article.appendChild(mnnEl('p', 'mnn-kicker',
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
    article.appendChild(helpers.bylineRow(model, election));

    var downloads = mnnEl('div', 'mnn-downloads');
    downloads.appendChild(helpers.downloadButton(
      'Download share report', 'share',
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
          'Form the government on the current site');
        formLink.href = '../../index.html';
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

      if (model.rounds.length) {
        var roundsSection = mnnEl('section', 'mnn-results-block');
        roundsSection.appendChild(
          helpers.sectionHead('Round by round', 'list'));
        var wrap = mnnEl('div', 'mnn-table-wrap');
        wrap.setAttribute('tabindex', '0');
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', 'Round by round results');
        var table = mnnEl('table', 'mnn-table');
        var thead = mnnEl('thead', '');
        var headRow = mnnEl('tr', '');
        var roundHead = mnnEl('th', '', 'Round');
        roundHead.setAttribute('scope', 'col');
        headRow.appendChild(roundHead);
        model.firstPreferences.forEach(function (row) {
          var th = mnnEl('th', 'mnn-num', row.name);
          th.setAttribute('scope', 'col');
          headRow.appendChild(th);
        });
        var eliminatedHead = mnnEl('th', '', 'Eliminated');
        eliminatedHead.setAttribute('scope', 'col');
        headRow.appendChild(eliminatedHead);
        thead.appendChild(headRow);
        table.appendChild(thead);
        var tbody = mnnEl('tbody', '');
        model.rounds.forEach(function (round) {
          var tr = mnnEl('tr', '');
          tr.appendChild(mnnEl('td', '', String(round.round)));
          round.counts.forEach(function (count) {
            tr.appendChild(mnnEl('td', 'mnn-num',
              count.votes === null ? '-' : String(count.votes)));
          });
          tr.appendChild(mnnEl('td', '',
            round.eliminatedName ||
            (round.winner ? 'Winner' : '')));
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        wrap.appendChild(table);
        roundsSection.appendChild(wrap);
        roundsSection.appendChild(mnnEl('p', 'mnn-note',
          'Scroll sideways to see every candidate.'));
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
      trackerSection.appendChild(mnnEl('p', 'mnn-note',
        'For ' + model.name + ' only, as counted. MNN is ' +
        'read-only, so update the status in the tool.'));
      var trackerLink = mnnEl('a', 'mnn-text-link',
        'Update the policy status on the current site');
      trackerLink.href = '../../index.html';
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
    article.appendChild(mnnEl('p', 'mnn-kicker', model.kicker));
    var headline = mnnEl('h1', 'mnn-headline', model.headline);
    headline.setAttribute('tabindex', '-1');
    headline.setAttribute('data-mnn-title', '');
    article.appendChild(headline);
    article.appendChild(mnnEl('p',
      'mnn-outcome mnn-outcome-' + model.outcome,
      model.outcomeLabel));
    article.appendChild(mnnEl('p', 'mnn-lede', model.lede));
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

  /* PNG through a canvas where available, SVG blob otherwise.
     Either way the full wrapped report downloads; nothing is
     written to the save. */
  function mnnDownloadImage(image, filename, done) {
    function mnnSaveBlob(blob, name) {
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }
    function mnnSaveSvg(message) {
      mnnSaveBlob(new Blob([image.svg],
        { type: 'image/svg+xml;charset=utf-8' }),
        filename.replace(/\.png$/, '.svg'));
      done(message || 'SVG downloaded.');
    }
    if (typeof document === 'undefined' ||
        typeof Image === 'undefined') {
      done('Image download is unavailable here.');
      return;
    }
    var svgUrl = URL.createObjectURL(new Blob([image.svg],
      { type: 'image/svg+xml;charset=utf-8' }));
    var picture = new Image();
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(svgUrl);
      mnnSaveSvg('PNG took too long, so the SVG was downloaded.');
    }, 12000);
    picture.onload = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(svgUrl);
      try {
        var canvas = document.createElement('canvas');
        canvas.width = image.width * 2;
        canvas.height = image.height * 2;
        var context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        context.drawImage(picture, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function (blob) {
          if (blob) {
            mnnSaveBlob(blob, filename);
            done('PNG downloaded.');
          } else {
            mnnSaveSvg('PNG was unavailable, so the SVG was downloaded.');
          }
        }, 'image/png');
      } catch (error) {
        mnnSaveSvg('PNG was unavailable, so the SVG was downloaded.');
      }
    };
    picture.onerror = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(svgUrl);
      mnnSaveSvg('PNG was unavailable, so the SVG was downloaded.');
    };
    picture.src = svgUrl;
  }

  /* Browser boot for beta/mnn/index.html. Reads the shared save
     through the beta guard in never-write mode, renders the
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
      [identity, 'createTemplateAvatar'],
      [root.TLPLBetaSave, 'createSaveGuard'],
      [root.TLPLStorage, 'migrateSave']
    ];
    var mismatch = required.some(function (pair) {
      return !pair[0] || typeof pair[0][pair[1]] !== 'function';
    });
    if (mismatch) {
      mnnShowBanner('MNN is holding an older copy of part of the ' +
        'site, so it cannot load safely. Reload the page. Your ' +
        'island data has not been changed.');
      return;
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
    var guard = root.TLPLBetaSave.createSaveGuard(
      localStorage, { readOnly: true });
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
    function mnnRenderRoute(focusTitle) {
      var route = mnnParseRoute(window.location.hash);
      mount.innerHTML = '';
      mount.appendChild(mnnRender(document, state, route));
      Array.prototype.forEach.call(
        document.querySelectorAll('[data-mnn-nav]'),
        function (link) {
          var active = link.getAttribute('data-mnn-nav') === route.name ||
            (route.name === 'election' &&
              link.getAttribute('data-mnn-nav') === 'elections') ||
            (route.name === 'referendum' &&
              link.getAttribute('data-mnn-nav') === 'referendums');
          link.classList.toggle('is-active', active);
          if (active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        });
      document.title = route.name === 'front'
        ? 'MNN - ' + (state ? mnnIslandName(state) : 'The Political Dream')
        : 'MNN - The Political Dream';
      if (focusTitle) {
        var title = mount.querySelector('[data-mnn-title]');
        if (title) title.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
    window.addEventListener('hashchange', function () {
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
    referendumModel: mnnReferendumModel,
    frontModel: mnnFrontModel,
    sectionModel: mnnSectionModel,
    shareLines: mnnShareLines,
    lineupLines: mnnLineupLines,
    shareSvg: mnnShareSvg,
    lineupSvg: mnnLineupSvg,
    wrapText: mnnWrapText,
    renderMnn: mnnRender
  };
});
