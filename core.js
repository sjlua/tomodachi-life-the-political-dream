/* The Political Dream core: pure logic behind one seam.
   No DOM access and no global state: data goes in as arguments
   and results come out, so the same code runs in the browser
   (window.TLPLCore, loaded before app.js) and in Node unit tests
   (module.exports). Extracted from app.js behaviour-identically
   as groundwork for government elections. */
(function (root, factory) {
  var core = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = core;
  }
  if (root) root.TLPLCore = core;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var PERSONALITIES = {
    'Easy-going': ['Softie', 'Optimist', 'Carer', 'Dreamer'],
    'Energetic': ['Charmer', 'Adventurer', 'Bubbly', 'Hot-Blooded'],
    'Confident': ['Busy Bee', 'Leader', 'Individualist', 'Headstrong'],
    'Reserved': ['Patient', 'Perfectionist', 'Introvert', 'Thinker']
  };

  var TYPE_TO_FAMILY = {};
  Object.keys(PERSONALITIES).forEach(function (family) {
    PERSONALITIES[family].forEach(function (type) {
      TYPE_TO_FAMILY[type] = family;
    });
  });

  /* House rule for auto-fill, not a game rule. Neighbouring families first. */
  var FAMILY_PRIORITY = {
    'Easy-going': ['Easy-going', 'Energetic', 'Confident', 'Reserved'],
    'Energetic': ['Energetic', 'Confident', 'Easy-going', 'Reserved'],
    'Confident': ['Confident', 'Energetic', 'Reserved', 'Easy-going'],
    'Reserved': ['Reserved', 'Confident', 'Easy-going', 'Energetic']
  };

  function seededRandom(key) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  function findById(list, id) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* Text ink on a party colour: dark ink on light colours, white on
     dark ones, using the same luminance crossover as the main site. */
  function inkOn(colour) {
    var c = (colour || '').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16) / 255;
    var g = parseInt(c.substr(2, 2), 16) / 255;
    var b = parseInt(c.substr(4, 2), 16) / 255;
    if (isNaN(r) || isNaN(g) || isNaN(b)) return '#1c1c1c';
    function lin(v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return lum > 0.179 ? '#1c1c1c' : '#ffffff';
  }

  /* WCAG contrast between two hex colours, for the party-colour
     policy: a party colour is only usable when the ink written on
     it passes AA (4.5:1). */
  function relativeLuminance(colour) {
    var c = (colour || '').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16) / 255;
    var g = parseInt(c.substr(2, 2), 16) / 255;
    var b = parseInt(c.substr(4, 2), 16) / 255;
    if (isNaN(r) || isNaN(g) || isNaN(b)) return 0;
    function lin(v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function contrastRatio(colourA, colourB) {
    var l1 = relativeLuminance(colourA);
    var l2 = relativeLuminance(colourB);
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  /* A party colour passes when the ink actually written on it
     (inkOn) reaches 4.5:1. A mid-grey fails with either ink. */
  function partyColourPasses(colour) {
    if (typeof colour !== 'string' || !/^#[0-9a-f]{6}$/i.test(colour)) return false;
    return contrastRatio(colour, inkOn(colour)) >= 4.5;
  }

  /* The party that won an election: the slot whose leader is the winner. */
  function winningPartyOf(election) {
    if (!election || !election.winnerId || !Array.isArray(election.parties)) return null;
    for (var i = 0; i < election.parties.length; i++) {
      if (election.parties[i].leaderId === election.winnerId) return election.parties[i];
    }
    return null;
  }

  /* A party's stance on a referendum question. Anything unset or
     unreadable is Maybe: the party has not taken a position. */
  function referendumStanceFor(ref, partyId) {
    var stance = ref.stances ? ref.stances[partyId] : null;
    return stance === 'yes' || stance === 'no' ? stance : 'maybe';
  }

  /* Count the recorded Yes/No votes. The tally is the stored
     result, so it always matches the votes. */
  function tallyReferendumVotes(ref) {
    var yes = 0, no = 0;
    Object.keys(ref.votes || {}).forEach(function (voterId) {
      if (ref.votes[voterId] === 'yes') yes++;
      else if (ref.votes[voterId] === 'no') no++;
    });
    return { yes: yes, no: no };
  }

  /* A motion needs a strict majority of Yes to pass. A tie is not
     a win for either side. */
  function referendumOutcome(tally) {
    if (tally.yes > tally.no) return 'yes';
    if (tally.no > tally.yes) return 'no';
    return 'tied';
  }

  function referendumOutcomeLabel(outcome) {
    if (outcome === 'yes') return 'Yes wins';
    if (outcome === 'no') return 'No wins';
    return 'Tied - no majority';
  }

  /* Personality family, party swing and jitter shape preferences. */
  function scoreCandidateForVoter(cand, voter) {
    var prio = FAMILY_PRIORITY[voter.family] || Object.keys(PERSONALITIES);
    var familyScore = 4 - prio.indexOf(cand.family);
    var jitter = seededRandom(voter.name + '|' + cand.name) * 2 + Math.random() * 2;
    return familyScore + jitter;
  }

  /* How the voter's own party leans towards the candidate's party,
     in further preferences. 0 when the voter has no party, or the
     candidate's party has no swing set towards it. This is a nudge
     on top of the family score, not a guarantee. */
  function swingBonus(ownSlot, cand, election) {
    if (!ownSlot || !ownSlot.swing) return 0;
    var targetSlot = null;
    for (var i = 0; i < election.parties.length; i++) {
      if (election.parties[i].leaderId === cand.id) { targetSlot = election.parties[i]; break; }
    }
    if (!targetSlot || !targetSlot.partyId) return 0;
    var v = ownSlot.swing[targetSlot.partyId];
    return typeof v === 'number' ? v : 0;
  }

  function isFormalBallot(ballot, candidateIds) {
    if (!Array.isArray(ballot) || ballot.length !== candidateIds.length) return false;
    var seen = {};
    for (var i = 0; i < ballot.length; i++) {
      if (!ballot[i] || candidateIds.indexOf(ballot[i]) === -1) return false;
      if (seen[ballot[i]]) return false;
      seen[ballot[i]] = true;
    }
    return true;
  }

  /* Preferential count (instant runoff). A tie for fewest votes is
     broken by first preferences: the tied candidate with the fewest
     first-preference votes is eliminated. If the first preferences
     are tied too, the count pauses (status 'tie') and the user picks
     the loser of the round, or the winner in a final-two tie.
     tieBreaks maps a round number to { eliminate: id } or
     { winner: id }, recorded from the user's choice. */
  function countPreferential(ballots, candidateIds, tieBreaks, nameFor) {
    tieBreaks = tieBreaks || {};
    /* Display name for tie notes. Falls back to the id, exactly as
       the app did when the islander record is gone. */
    function displayId(id) {
      var name = nameFor ? nameFor(id) : null;
      return name == null ? id : name;
    }
    var remaining = candidateIds.slice();
    var rounds = [];
    var notes = [];
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); });
    if (formal.length === 0) {
      return { status: 'no-ballots', rounds: [], formal: 0, informal: ballots.length, winner: null, tcp: null, notes: notes, tie: null };
    }
    var majorityWinner = null;
    var firstPrefs = null;
    while (remaining.length > 0) {
      var counts = {};
      remaining.forEach(function (id) { counts[id] = 0; });
      formal.forEach(function (ballot) {
        for (var i = 0; i < ballot.length; i++) {
          if (remaining.indexOf(ballot[i]) !== -1) { counts[ballot[i]] += 1; break; }
        }
      });
      var total = formal.length;
      if (!firstPrefs) firstPrefs = Object.assign({}, counts);
      var round = { round: rounds.length + 1, counts: counts, total: total, remaining: remaining.slice(), eliminated: null, winner: null, majority: null };
      var winnerId = null;
      remaining.forEach(function (id) {
        if (counts[id] > total / 2) winnerId = id;
      });
      if (winnerId && !majorityWinner) { majorityWinner = winnerId; round.majority = winnerId; }
      /* A strict majority decides the election on the spot: the
         leader's votes can only grow as others are eliminated, so
         there is nothing left to count. Stopping here also avoids
         a meaningless tie-break over candidates who cannot win. */
      if (winnerId && remaining.length > 2) {
        round.winner = winnerId;
        rounds.push(round);
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: winnerId, tcp: null, notes: notes, tie: null };
      }
      if (remaining.length === 1) {
        round.winner = remaining[0];
        rounds.push(round);
        var sole = majorityWinner || remaining[0];
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: sole, tcp: null, notes: notes, tie: null };
      }
      if (remaining.length === 2) {
        var a = remaining[0], b = remaining[1];
        if (counts[a] === counts[b]) {
          var fa = firstPrefs[a] || 0, fb = firstPrefs[b] || 0;
          if (fa !== fb) {
            var fpWinner = fa > fb ? a : b;
            var fpLoser = fpWinner === a ? b : a;
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. ' + displayId(fpLoser) + ' eliminated on first preferences (' + Math.min(fa, fb) + ' against ' + Math.max(fa, fb) + ').');
            round.eliminated = fpLoser;
            round.winner = majorityWinner || fpWinner;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
          var tb = tieBreaks[String(round.round)] || {};
          if (tb.winner && (tb.winner === a || tb.winner === b)) {
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. You picked ' + displayId(tb.winner) + ' to win.');
            round.winner = tb.winner;
            round.eliminated = tb.winner === a ? b : a;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
          if (tb.eliminate && (tb.eliminate === a || tb.eliminate === b)) {
            var other = tb.eliminate === a ? b : a;
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. You eliminated ' + displayId(tb.eliminate) + '.');
            round.eliminated = tb.eliminate;
            round.winner = majorityWinner || other;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
          rounds.push(round);
          return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tcp: null, notes: notes, tie: { round: round.round, candidates: [a, b], counts: counts, final: true } };
        }
        var tcpW = counts[a] > counts[b] ? a : b;
        round.winner = majorityWinner || tcpW;
        rounds.push(round);
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
      }
      var min = Math.min.apply(null, remaining.map(function (id) { return counts[id]; }));
      var lowest = remaining.filter(function (id) { return counts[id] === min; });
      var toEliminate = null;
      if (lowest.length === 1) {
        toEliminate = lowest[0];
      } else {
        var fMin = Math.min.apply(null, lowest.map(function (id) { return firstPrefs[id] || 0; }));
        var fLowest = lowest.filter(function (id) { return (firstPrefs[id] || 0) === fMin; });
        if (fLowest.length === 1) {
          toEliminate = fLowest[0];
          notes.push('Tied at ' + min + ' votes each in round ' + round.round + '. ' + displayId(toEliminate) + ' eliminated on first preferences (' + fMin + ' against ' + Math.max.apply(null, lowest.map(function (id) { return firstPrefs[id] || 0; })) + ').');
        } else {
          var tb2 = tieBreaks[String(round.round)] || {};
          if (tb2.eliminate && lowest.indexOf(tb2.eliminate) !== -1) {
            toEliminate = tb2.eliminate;
            notes.push('Tied at ' + min + ' votes each in round ' + round.round + '. You eliminated ' + displayId(toEliminate) + '.');
          } else {
            rounds.push(round);
            return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tcp: null, notes: notes, tie: { round: round.round, candidates: lowest, counts: counts, final: false } };
          }
        }
      }
      round.eliminated = toEliminate;
      rounds.push(round);
      remaining = remaining.filter(function (id) { return id !== toEliminate; });
    }
    return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: majorityWinner, tcp: null, notes: notes, tie: null };
  }

  /* Retirements: a retirement applies to one occupier (one term),
     not to the office title. The office is vacant until the next
     election for that title, and the title stays free for future
     elections. */
  function titleKeyOf(title) {
    return String(title || '').trim().toLocaleLowerCase();
  }

  /* The name an office is shown under: a rename when one is set,
     otherwise the original title. The original title stays the
     office's identity everywhere else. */
  function officeDisplayTitle(state, titleKey, fallbackTitle) {
    var renames = state.officeRenames || {};
    var renamed = renames[titleKey];
    if (typeof renamed === 'string' && renamed.trim()) return renamed.trim();
    return fallbackTitle;
  }

  function retirementFor(state, termId) {
    var retirements = state.retirements || [];
    for (var i = 0; i < retirements.length; i++) {
      if (retirements[i].termId === termId) return retirements[i];
    }
    return null;
  }

  /* An office ended permanently with End role: its card is deleted
     from the Manage officials page and it has no leader. The title
     stays free. An office counts as ended only while no counted
     election for it happened after the ending; a later counted
     election rebuilds it. */
  function isOfficeEnded(state, titleKey) {
    var ended = (state.endedOffices || []).filter(function (entry) { return entry.titleKey === titleKey; });
    if (ended.length === 0) return false;
    var endedAt = ended[0].endedAt;
    var rebuilt = state.elections.some(function (election) {
      return election.countedAt && election.winnerName &&
        titleKeyOf(election.winnerTitle) === titleKey &&
        election.countedAt > endedAt;
    });
    return !rebuilt;
  }

  /* The latest counted election for an office title. Retirement is
     checked separately, so a retired occupier's last election is
     still findable here. */
  function latestCountedElectionForTitle(state, titleKey) {
    var counted = state.elections.filter(function (e) {
      return e.countedAt && e.winnerName && titleKeyOf(e.winnerTitle) === titleKey;
    });
    counted.sort(function (a, b) { return b.countedAt - a.countedAt; });
    return counted[0] || null;
  }

  /* Transfers: the latest transfer for an office after a given time.
     Transfers are stored in the order they were made; when two share
     a timestamp the later entry wins. */
  /* The latest transfer for an office. A transfer applies when it
     belongs to the latest counted election for the title (same
     election id, and the same person it was transferred from), so
     rerunning the count with the same winner does not undo it; a
     rerun that changes the winner leaves the transfer behind. Old
     transfers without an election id fall back to the timestamp. */
  function latestTransferForTitle(state, titleKey, election) {
    var best = null;
    var bestIndex = -1;
    (state.transfers || []).forEach(function (transfer, index) {
      if (transfer.titleKey !== titleKey) return;
      if (!election) return;
      var matchesElection = !!transfer.electionId && transfer.electionId === election.id &&
        transfer.fromId === election.winnerId;
      var afterCount = transfer.transferredAt >= (election.countedAt || 0) &&
        (!transfer.electionId || transfer.electionId === election.id);
      if (!matchesElection && !afterCount) return;
      if (!best || transfer.transferredAt > best.transferredAt || (transfer.transferredAt === best.transferredAt && index > bestIndex)) {
        best = transfer;
        bestIndex = index;
      }
    });
    return best;
  }

  /* A transfer made after the occupier of its term retired cannot
     have happened: the office was vacant. Ignore it, matching the
     history builder. */
  function transferBlockedByRetirement(state, transfer, election) {
    var base = retirementFor(state, 'election:' + election.id);
    if (base && base.retiredAt <= transfer.transferredAt) return true;
    var retirements = state.retirements || [];
    for (var i = 0; i < retirements.length; i++) {
      var entry = retirements[i];
      if (entry.titleKey !== transfer.titleKey) continue;
      if (typeof entry.termId !== 'string' || entry.termId.indexOf('transfer:') !== 0) continue;
      if (entry.retiredAt > transfer.transferredAt) continue;
      var priorId = entry.termId.slice('transfer:'.length);
      var prior = null;
      (state.transfers || []).forEach(function (tr) { if (tr.id === priorId) prior = tr; });
      if (prior && prior.electionId === election.id) return true;
    }
    return false;
  }

  /* The person currently holding an office: the winner of the latest
     counted election, or the target of the latest transfer after that
     election. A later counted election supersedes any transfer. The
     termId identifies the exact term in office, so a retirement can
     be matched to it. */
  function currentHolderForTitle(state, titleKey) {
    var election = latestCountedElectionForTitle(state, titleKey);
    if (!election) return null;
    var transfer = latestTransferForTitle(state, titleKey, election);
    if (transfer && transferBlockedByRetirement(state, transfer, election)) transfer = null;
    if (transfer) {
      return {
        election: election,
        transfer: transfer,
        termId: 'transfer:' + transfer.id,
        islander: findById(state.islanders, transfer.toId) || null,
        winnerId: transfer.toId,
        winnerName: transfer.toName
      };
    }
    return {
      election: election,
      transfer: null,
      termId: 'election:' + election.id,
      islander: findById(state.islanders, election.winnerId) || null,
      winnerId: election.winnerId || '',
      winnerName: election.winnerName
    };
  }

  /* The person currently leading an office, or null when the office
     is vacant: no election has been counted for it yet, or the
     latest occupier was retired. */
  function currentLeaderForTitle(state, titleKey) {
    var holder = currentHolderForTitle(state, titleKey);
    if (!holder) return null;
    if (retirementFor(state, holder.termId)) return null;
    return holder;
  }

  /* The other members of the current holder's party, who a position
     can be transferred to. The standalone party record is preferred;
     the election slot's copied members are the fallback when the
     party record is gone. */
  function transferCandidatesForTitle(state, titleKey) {
    var holder = currentHolderForTitle(state, titleKey);
    if (!holder || !holder.election) return [];
    var party = winningPartyOf(holder.election);
    if (!party) return [];
    var memberIds = [];
    if (party.partyId) {
      var record = findById(state.parties, party.partyId);
      if (record && Array.isArray(record.memberIds)) memberIds = record.memberIds.slice();
    }
    if (!memberIds.length && Array.isArray(party.memberIds)) memberIds = party.memberIds.slice();
    return memberIds.filter(function (id) { return id && id !== holder.winnerId; })
      .map(function (id) { return findById(state.islanders, id); })
      .filter(function (person) { return !!person; });
  }

  /* All office titles ever used, from every election's winner title
     (counted or not), deduped case-insensitively. Display casing comes
     from the most recent election using that title. Ended offices
     are included; listOffices and officesFor decide what to show. */
  function allOfficeTitles(state) {
    var byKey = Object.create(null);
    var sorted = state.elections.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    sorted.forEach(function (election) {
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var key = title.toLocaleLowerCase();
      if (!byKey[key]) byKey[key] = { title: title, titleKey: key, displayTitle: officeDisplayTitle(state, key, title) };
    });
    var offices = Object.keys(byKey).map(function (key) { return byKey[key]; });
    offices.sort(function (a, b) {
      var at = a.title.toLocaleLowerCase();
      var bt = b.title.toLocaleLowerCase();
      return at < bt ? -1 : (at > bt ? 1 : 0);
    });
    return offices;
  }

  function listOffices(state) {
    /* An ended office is deleted from the Manage officials page,
       so it is not listed until a new counted election rebuilds it. */
    return allOfficeTitles(state).filter(function (office) {
      return !isOfficeEnded(state, office.titleKey);
    });
  }

  /* Offices left vacant by retiring the occupier. A title that has
     never been elected is not counted: it has no leader yet, but
     nobody vacated it. */
  function countRetirementVacancies(state) {
    return officesFor(state).filter(function (office) {
      return office.vacantReason === 'retired';
    }).length;
  }

  /* The latest result for each office, with the most recently counted
     election taking precedence when an office has been elected more than once. */
  function getCurrentLeaders(state) {
    var counted = state.elections.filter(function (e) { return e.countedAt && e.winnerName; });
    counted.sort(function (a, b) { return b.countedAt - a.countedAt; });
    var seenTitles = Object.create(null);
    var leaders = [];
    counted.forEach(function (election) {
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var titleKey = title.toLocaleLowerCase();
      if (seenTitles[titleKey]) return;
      seenTitles[titleKey] = true;
      /* An ended office has no leader, even if an old election
         still names a winner for it. */
      if (isOfficeEnded(state, titleKey)) return;
      var holder = currentHolderForTitle(state, titleKey);
      if (!holder) return;
      /* A retired occupier leaves the office vacant: no leader for
         this title until the next election for it. */
      if (retirementFor(state, holder.termId)) return;
      leaders.push({
        election: holder.election,
        islander: holder.islander,
        title: title,
        displayTitle: officeDisplayTitle(state, titleKey, title),
        winnerId: holder.winnerId,
        winnerName: holder.winnerName,
        transfer: holder.transfer
      });
    });
    return leaders.slice(0, 3);
  }

  /* One term per counted election, grouped by office title. A term ends
     when the next counted election for the same office is held
     (replaced), when the occupier is transferred (transferred), or
     when the occupier is retired (retired). A retirement applies to
     one term only; the title stays free for a future election, and a
     later election for the same title starts a fresh term. A term
     with no end is still in office. Nothing here is stored; it is
     all derived from the counted elections, the transfers and the
     retirements. */
  function buildHistoryTerms(state) {
    var byTitle = Object.create(null);
    var counted = state.elections.filter(function (e) { return e.countedAt && e.winnerName; });
    counted.sort(function (a, b) { return a.countedAt - b.countedAt; });
    counted.forEach(function (election) {
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var key = title.toLocaleLowerCase();
      if (!byTitle[key]) byTitle[key] = { title: officeDisplayTitle(state, key, title), titleKey: key, terms: [] };
      byTitle[key].terms.push({
        termId: 'election:' + election.id,
        title: officeDisplayTitle(state, key, title),
        titleKey: key,
        winnerId: election.winnerId || '',
        winnerName: election.winnerName,
        electionId: election.id,
        electionName: election.name,
        electedAt: election.countedAt,
        endAt: null,
        endReason: null,
        replacedBy: '',
        transferredTo: '',
        transferredFrom: '',
        viaTransfer: false,
        party: winningPartyOf(election),
        formalVotes: election.countResult && typeof election.countResult.formal === 'number' ? election.countResult.formal : null
      });
    });
    /* Transfers are applied oldest first, so a chain of transfers
       splits the term in office at each step. A transfer after the
       occupier was retired, or before any election for the office,
       is ignored as it cannot have happened. */
    var transfers = (state.transfers || []).slice().sort(function (a, b) { return a.transferredAt - b.transferredAt; });
    transfers.forEach(function (transfer) {
      var wing = byTitle[transfer.titleKey];
      if (!wing) return;
      var active = null;
      /* Prefer the term of the election the transfer belongs to:
         a rerun bumps that election's counted date past the
         transfer, and the timestamp alone would miss it. */
      wing.terms.forEach(function (term) {
        if (term.electionId === transfer.electionId && !term.viaTransfer) active = term;
      });
      if (!active) {
        wing.terms.forEach(function (term) {
          if (term.electedAt <= transfer.transferredAt && (!active || term.electedAt > active.electedAt)) active = term;
        });
      }
      if (!active || active.endReason) return;
      var activeRetirement = retirementFor(state, active.termId);
      if (activeRetirement && activeRetirement.retiredAt <= transfer.transferredAt) return;
      active.endAt = transfer.transferredAt;
      active.endReason = 'transferred';
      active.transferredTo = transfer.toName;
      var index = wing.terms.indexOf(active);
      wing.terms.splice(index + 1, 0, {
        termId: 'transfer:' + transfer.id,
        title: active.title,
        titleKey: active.titleKey,
        winnerId: transfer.toId,
        winnerName: transfer.toName,
        electionId: transfer.electionId,
        electionName: active.electionName,
        electedAt: transfer.transferredAt,
        endAt: null,
        endReason: null,
        replacedBy: '',
        transferredTo: '',
        transferredFrom: transfer.fromName,
        viaTransfer: true,
        party: active.party,
        formalVotes: null
      });
    });
    var wings = Object.keys(byTitle).map(function (key) { return byTitle[key]; });
    wings.forEach(function (wing) {
      wing.terms.forEach(function (term, i) {
        if (term.endReason) return;
        var next = wing.terms[i + 1];
        var retirement = retirementFor(state, term.termId);
        /* The term ends at the earliest of the next term starting
           (replaced) and the occupier retiring. A retirement never
           blocks a later term: if the next term started first, the
           retirement is stale and the term was replaced. */
        if (retirement && (!next || retirement.retiredAt <= next.electedAt)) {
          term.endAt = retirement.retiredAt;
          term.endReason = 'retired';
        } else if (next) {
          term.endAt = next.electedAt;
          term.endReason = 'replaced';
          term.replacedBy = next.winnerName;
        }
      });
      wing.latestAt = wing.terms.length ? wing.terms[wing.terms.length - 1].electedAt : 0;
    });
    /* Wings by most recent activity first; within a wing, the most
       recent term first. */
    wings.sort(function (a, b) { return b.latestAt - a.latestAt; });
    wings.forEach(function (wing) { wing.terms.reverse(); });
    return wings;
  }

  /* One derivation for every office, used by both Manage officials
     and History so the two pages cannot disagree. Records come back
     in alphabetical title order and include ended offices (History
     keeps them; Manage officials filters them out). Each record
     carries the current holder (null when vacant), the latest
     occupier regardless, why the office is vacant, who the position
     can transfer to, and the office's history terms most recent
     first. historyOrder is the wing's position in buildHistoryTerms
     order (most recent activity first), so History can reproduce
     its ordering exactly; historyTitle is the wing heading, whose
     casing comes from the earliest counted election when the office
     has not been renamed. */
  function officesFor(state) {
    var wingByKey = Object.create(null);
    buildHistoryTerms(state).forEach(function (wing, index) {
      wingByKey[wing.titleKey] = { wing: wing, historyOrder: index };
    });
    return allOfficeTitles(state).map(function (office) {
      var ended = isOfficeEnded(state, office.titleKey);
      var lastHolder = currentHolderForTitle(state, office.titleKey);
      var retirement = lastHolder ? retirementFor(state, lastHolder.termId) : null;
      var holder = ended ? null : currentLeaderForTitle(state, office.titleKey);
      var entry = wingByKey[office.titleKey];
      return {
        title: office.title,
        titleKey: office.titleKey,
        displayTitle: office.displayTitle,
        historyTitle: entry ? entry.wing.title : office.displayTitle,
        ended: ended,
        holder: holder,
        lastHolder: lastHolder,
        retirement: retirement,
        vacantReason: holder ? null : (ended ? 'ended' : (retirement ? 'retired' : 'never-elected')),
        transferCandidates: holder ? transferCandidatesForTitle(state, office.titleKey) : [],
        terms: entry ? entry.wing.terms : [],
        latestAt: entry ? entry.wing.latestAt : 0,
        historyOrder: entry ? entry.historyOrder : -1
      };
    });
  }

  return {
    PERSONALITIES: PERSONALITIES,
    TYPE_TO_FAMILY: TYPE_TO_FAMILY,
    FAMILY_PRIORITY: FAMILY_PRIORITY,
    seededRandom: seededRandom,
    findById: findById,
    inkOn: inkOn,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    partyColourPasses: partyColourPasses,
    winningPartyOf: winningPartyOf,
    referendumStanceFor: referendumStanceFor,
    tallyReferendumVotes: tallyReferendumVotes,
    referendumOutcome: referendumOutcome,
    referendumOutcomeLabel: referendumOutcomeLabel,
    scoreCandidateForVoter: scoreCandidateForVoter,
    swingBonus: swingBonus,
    isFormalBallot: isFormalBallot,
    countPreferential: countPreferential,
    titleKeyOf: titleKeyOf,
    officeDisplayTitle: officeDisplayTitle,
    retirementFor: retirementFor,
    isOfficeEnded: isOfficeEnded,
    latestCountedElectionForTitle: latestCountedElectionForTitle,
    latestTransferForTitle: latestTransferForTitle,
    transferBlockedByRetirement: transferBlockedByRetirement,
    currentHolderForTitle: currentHolderForTitle,
    currentLeaderForTitle: currentLeaderForTitle,
    transferCandidatesForTitle: transferCandidatesForTitle,
    listOffices: listOffices,
    countRetirementVacancies: countRetirementVacancies,
    getCurrentLeaders: getCurrentLeaders,
    buildHistoryTerms: buildHistoryTerms,
    officesFor: officesFor
  };
});
