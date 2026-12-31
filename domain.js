/* The Political Dream domain logic.
   Pure classic script: no DOM and no localStorage access. It wraps
   the established core.js counting model and owns ballot generation
   orchestration, so browser file:// loading and Node tests exercise
   the same code without an ES module switch. */
(function (root, factory) {
  var core = root && root.TLPLCore;
  if (!core && typeof module !== 'undefined' && module.exports) {
    try { core = require('./core.js'); } catch (e) { core = null; }
  }
  var domain = factory(core);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = domain;
  }
  if (root) root.TLPLDomain = domain;
})(typeof window !== 'undefined' ? window : null, function (core) {
  'use strict';
  core = core || {};

  function candidateIds(election) {
    return (election.parties || []).map(function (slot) {
      return slot.leaderId;
    }).filter(Boolean);
  }

  /**
   * Generate preferential ballots from explicit inputs.
   * @param {Object} input
   * @param {Object} input.election
   * @param {Array} input.voters
   * @param {Array} input.islanders
   * @param {string|null} [input.sittingPresidentId]
   * @param {Function} input.likeabilityForSlot
   * @returns {Object<string,string[]>}
   */
  function generateElectionBallots(input) {
    var election = input.election;
    var byId = Object.create(null);
    input.islanders.forEach(function (person) { byId[person.id] = person; });
    var candidates = candidateIds(election).map(function (id) {
      return byId[id];
    }).filter(Boolean);
    var votes = {};
    input.voters.forEach(function (voter) {
      var ownPartyCandidate = null;
      var ownSlot = null;
      var i;
      for (i = 0; i < election.parties.length; i++) {
        if (election.parties[i].leaderId === voter.id) {
          ownPartyCandidate = voter.id;
          ownSlot = election.parties[i];
          break;
        }
      }
      if (!ownPartyCandidate) {
        for (i = 0; i < election.parties.length; i++) {
          var slot = election.parties[i];
          if (slot.leaderId &&
              (slot.memberIds || []).indexOf(voter.id) !== -1) {
            ownPartyCandidate = slot.leaderId;
            ownSlot = slot;
            break;
          }
        }
      }
      var scoreByCandidate = {};
      candidates.forEach(function (cand) {
        var candidateSlot = null;
        for (var j = 0; j < election.parties.length; j++) {
          if (election.parties[j].leaderId === cand.id) {
            candidateSlot = election.parties[j];
            break;
          }
        }
        var likeability = input.likeabilityForSlot(candidateSlot, election);
        scoreByCandidate[cand.id] =
          core.scoreCandidateForVoter(cand, voter, {
            candidateIdeology: core.candidateIdeology(cand, candidateSlot),
            leaderLikeability: likeability.value,
            candidateIsLeader: !!likeability.roleId &&
              likeability.roleId === cand.id
          }) +
          core.swingBonus(ownSlot, cand, election) +
          (cand.id === input.sittingPresidentId
            ? core.PRESIDENT_INCUMBENCY_BONUS : 0);
      });
      function scoreWithSwing(cand) { return scoreByCandidate[cand.id]; }
      var ranked = core.orderBallotForVoter(
        candidates.slice(), ownPartyCandidate, scoreWithSwing,
        function (cand) {
          return scoreWithSwing(cand) +
            core.seededRandom(voter.name + '|low|' + cand.name) * 2;
        });
      votes[voter.id] = ranked.map(function (cand) { return cand.id; });
    });
    return votes;
  }

  /**
   * @param {Object} input
   * @param {Object} input.referendum
   * @param {Array} input.voters
   * @param {Function} input.partyForIslander
   * @param {Function} [input.random]
   * @returns {Object<string,string>}
   */
  function generateReferendumBallots(input) {
    var random = input.random || Math.random;
    var votes = {};
    input.voters.forEach(function (voter) {
      var party = input.partyForIslander(voter.id);
      var stance = party
        ? core.referendumStanceFor(input.referendum, party.id) : 'maybe';
      var ideologyStance = core.referendumIdeologyStanceFor(
        input.referendum, voter.ideology);
      var lean = (core.seededRandom(voter.name + '|ref') - 0.5) * 0.2;
      var yesChance = core.referendumYesChance(stance, ideologyStance, lean);
      votes[voter.id] = random() < yesChance ? 'yes' : 'no';
    });
    return votes;
  }

  function tallyElection(ballots, ids, tieBreaks, nameFor, options) {
    return core.countPreferential(ballots, ids, tieBreaks, nameFor, options);
  }

  function tallyReferendum(referendum) {
    var tally = core.tallyReferendumVotes(referendum);
    return {
      yes: tally.yes,
      no: tally.no,
      outcome: core.referendumOutcome(tally),
      label: core.referendumOutcomeLabel(core.referendumOutcome(tally))
    };
  }

  function pollMath(samplePercent, electorateSize, shares) {
    var total = (shares || []).reduce(function (sum, share) {
      return sum + (Number(share) || 0);
    }, 0);
    return {
      sampleSize: core.pollSampleSize(samplePercent, electorateSize),
      totalShare: total,
      sharesSumToWhole: Math.abs(total - 100) < 0.000001
    };
  }

  /* ---------- Parties (shared by main and beta) ----------
     Party records, live sync into uncounted election slots,
     preference flow from recorded polls, and the save, remove
     and reorder transitions. Main and beta call these same
     functions, so a party edit behaves identically in both
     shells. Counted elections and referendums are locked
     snapshots and never sync or regenerate. */

  function partyLeaderId(party) {
    return party && party.leaderId ? party.leaderId : '';
  }

  function partyDeputyLeaderId(party) {
    if (!party) return '';
    if (party.deputyLeaderId &&
        party.deputyLeaderId !== partyLeaderId(party)) {
      return party.deputyLeaderId;
    }
    if (!partyLeaderId(party)) return '';
    var ranked = core.rankedMemberIds(
      party.memberIds, partyLeaderId(party), party.deputyLeaderId);
    return ranked.length > 1 ? ranked[1] : '';
  }

  function electionPolicyKind(election) {
    var title = String((election && election.winnerTitle) || '')
      .trim().replace(/\s+/g, ' ').toLowerCase();
    return election && election.kind !== 'cabinet' && title === 'mayor'
      ? 'mayoral' : 'presidential';
  }

  function partyCandidateIdForElection(party, election) {
    if (!party) return '';
    if (electionPolicyKind(election) === 'mayoral') {
      return partyDeputyLeaderId(party) || partyLeaderId(party);
    }
    return partyLeaderId(party);
  }

  function slotPartyLeaderId(slot) {
    return slot && slot.partyLeaderId ? slot.partyLeaderId : '';
  }

  function slotPartyDeputyLeaderId(slot) {
    if (!slot) return '';
    if (slot.partyDeputyLeaderId &&
        slot.partyDeputyLeaderId !== slotPartyLeaderId(slot)) {
      return slot.partyDeputyLeaderId;
    }
    if (!slotPartyLeaderId(slot)) return '';
    var ranked = core.rankedMemberIds(
      slot.memberIds, slotPartyLeaderId(slot),
      slot.partyDeputyLeaderId);
    return ranked.length > 1 ? ranked[1] : '';
  }

  /* Each role has its own likeability rating, and an election
     uses exactly one of them, never both. A mayoral election
     uses the Deputy Leader rating when there is a Deputy
     Leader, and the Leader rating when the Leader stands for
     Mayor as the fallback. Presidential and other single-office
     elections use the Leader rating. */
  function slotLikeabilityInfo(slot, election) {
    var none = { value: null, roleId: '', field: '', roleLabel: '' };
    if (!slot || core.isIndependentSlot(slot)) return none;
    var leaderId = slotPartyLeaderId(slot);
    var deputyId = slotPartyDeputyLeaderId(slot);
    if (!leaderId && !deputyId && !slot.partyId && !slot.partyDeleted) {
      leaderId = slot.leaderId || '';
    }
    if (electionPolicyKind(election) === 'mayoral' && deputyId) {
      var deputyValue = core.normaliseLikeability(
        slot.deputyLeaderLikeability);
      return { value: deputyValue === null ? 0 : deputyValue,
        roleId: deputyId, field: 'deputyLeaderLikeability',
        roleLabel: 'Deputy Leader' };
    }
    if (!leaderId) return none;
    var leaderValue = core.normaliseLikeability(slot.leaderLikeability);
    return { value: leaderValue === null ? 0 : leaderValue,
      roleId: leaderId, field: 'leaderLikeability',
      roleLabel: 'Leader' };
  }

  function partyForIslander(state, islanderId, excludePartyId) {
    if (!islanderId) return null;
    var parties = (state && state.parties) || [];
    for (var i = 0; i < parties.length; i++) {
      var other = parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId === islanderId) return other;
      if ((other.memberIds || []).indexOf(islanderId) !== -1) {
        return other;
      }
    }
    return null;
  }

  /* One person, one party. Returns the first person in this
     party who already belongs to a different party, or null. */
  function findPartyConflict(state, leaderId, memberIds, excludePartyId) {
    var people = {};
    if (leaderId) people[leaderId] = true;
    (memberIds || []).forEach(function (id) { people[id] = true; });
    var parties = (state && state.parties) || [];
    for (var i = 0; i < parties.length; i++) {
      var other = parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId && people[other.leaderId]) {
        return { personId: other.leaderId, otherPartyName: other.name };
      }
      var members = other.memberIds || [];
      for (var j = 0; j < members.length; j++) {
        if (people[members[j]]) {
          return { personId: members[j], otherPartyName: other.name };
        }
      }
    }
    return null;
  }

  function electionIsCounted(election) {
    return !!(election && (election.countResult || election.countedAt));
  }

  function sameMemberSet(a, b) {
    var left = (a || []).slice().sort();
    var right = (b || []).slice().sort();
    return left.length === right.length &&
      left.every(function (id, i) { return id === right[i]; });
  }

  function setGeneratedVotes(state, item, votes) {
    var ids = [];
    (state.islanders || []).forEach(function (person) {
      if (person.id && ids.indexOf(person.id) === -1) ids.push(person.id);
    });
    item.votes = votes;
    if (ids.length) {
      item.electorateSnapshot = {
        voterIds: ids, size: ids.length,
        capturedAt: Date.now(), source: 'generated'
      };
    } else {
      delete item.electorateSnapshot;
    }
    return votes;
  }

  function generateVotesFor(state, election) {
    var sittingPresidentId = null;
    if (core.isCabinetElection(election)) {
      var sitting = core.currentGovernment(state);
      if (sitting && sitting.electionId !== election.id &&
          sitting.president.holder) {
        sittingPresidentId = sitting.president.holder.holderId;
      }
    }
    return generateElectionBallots({
      election: election,
      voters: state.islanders,
      islanders: state.islanders,
      sittingPresidentId: sittingPresidentId,
      likeabilityForSlot: slotLikeabilityInfo
    });
  }

  function regenerateUncountedAutoReferendumVotes(state) {
    ((state && state.referendums) || []).forEach(function (ref) {
      if (ref.countedAt || ref.result || ref.voteMode === 'manual') return;
      setGeneratedVotes(state, ref, generateReferendumBallots({
        referendum: ref,
        voters: state.islanders,
        partyForIslander: function (id) {
          return partyForIslander(state, id);
        }
      }));
    });
  }

  /* Live party sync: until an election is counted, a slot
     linked to a party record mirrors it. The candidate follows
     the Leader, or the Deputy Leader in a mayoral election,
     unless another candidate was explicitly chosen. */
  function syncSlotFromManagedParty(election, slot, party, previousRoles) {
    var result = { changed: false, voteChanged: false,
      candidateFrom: '', candidateTo: '' };
    if (!slot || !party || electionIsCounted(election)) return result;
    function set(field, value, affectsVotes) {
      var same = Array.isArray(value) ||
          (value && typeof value === 'object')
        ? JSON.stringify(slot[field] ||
            (Array.isArray(value) ? [] : {})) === JSON.stringify(value)
        : slot[field] === value;
      if (same) return;
      slot[field] = Array.isArray(value) ? value.slice()
        : (value && typeof value === 'object'
          ? Object.assign({}, value) : value);
      result.changed = true;
      if (affectsVotes) result.voteChanged = true;
    }
    var previousLeaderId = typeof previousRoles === 'string'
      ? previousRoles : (previousRoles && previousRoles.leaderId) || '';
    var previousDeputyLeaderId = previousRoles &&
        typeof previousRoles === 'object'
      ? (previousRoles.deputyLeaderId || '')
      : slotPartyDeputyLeaderId(slot);
    var mayoral = electionPolicyKind(election) === 'mayoral';
    var previousDefaultCandidateId = mayoral
      ? (previousDeputyLeaderId || previousLeaderId) : previousLeaderId;
    var defaultCandidateId = partyCandidateIdForElection(party, election);
    if (typeof slot.candidateExplicit !== 'boolean') {
      slot.candidateExplicit = !!(slot.leaderId && defaultCandidateId &&
        slot.leaderId !== defaultCandidateId &&
        slot.leaderId !== previousDefaultCandidateId);
    }
    if (previousDefaultCandidateId &&
        slot.leaderId === previousDefaultCandidateId &&
        defaultCandidateId &&
        defaultCandidateId !== previousDefaultCandidateId) {
      slot.candidateExplicit = false;
    }
    var candidateBeforeSync = slot.leaderId || '';
    var likeabilityBefore = slotLikeabilityInfo(slot, election);
    var likeabilityAfter = slotLikeabilityInfo({
      partyId: party.id,
      partyLeaderId: partyLeaderId(party),
      partyDeputyLeaderId: partyDeputyLeaderId(party),
      leaderLikeability: party.leaderLikeability,
      deputyLeaderLikeability: party.deputyLeaderLikeability,
      memberIds: party.memberIds || [],
      leaderId: candidateBeforeSync
    }, election);
    var bonusBefore = core.likeabilityBonus(likeabilityBefore.value,
      !!likeabilityBefore.roleId &&
        likeabilityBefore.roleId === candidateBeforeSync);
    var bonusAfter = core.likeabilityBonus(likeabilityAfter.value,
      !!likeabilityAfter.roleId &&
        likeabilityAfter.roleId === candidateBeforeSync);
    if (bonusBefore !== bonusAfter) result.voteChanged = true;
    set('partyLeaderId', partyLeaderId(party), false);
    set('partyDeputyLeaderId', partyDeputyLeaderId(party), false);
    set('name', party.name || '', false);
    set('colour', party.colour || '#0f766e', false);
    set('logoId', party.logoId, false);
    set('slogan', party.slogan || '', false);
    set('presidentialPolicy', party.presidentialPolicy || '', false);
    set('mayoralPolicy', party.mayoralPolicy || '', false);
    var policyKind = electionPolicyKind(election);
    set('policyKind', policyKind, false);
    set('policy', policyKind === 'mayoral'
      ? (party.mayoralPolicy || '')
      : (party.presidentialPolicy ||
        (typeof party.policy === 'string' ? party.policy : '')), false);
    var rankedMembers = core.rankedMemberIds(
      party.memberIds || [], partyLeaderId(party),
      partyDeputyLeaderId(party));
    set('memberIds', rankedMembers,
      !sameMemberSet(slot.memberIds, rankedMembers));
    set('swing', party.swing || {}, true);
    set('ideology', core.normaliseIdeology(party.ideology), true);
    var likeability = core.normaliseLikeability(party.leaderLikeability);
    set('leaderLikeability', likeability === null ? 0 : likeability, false);
    var deputyLikeability =
      core.normaliseLikeability(party.deputyLeaderLikeability);
    set('deputyLeaderLikeability',
      deputyLikeability === null ? 0 : deputyLikeability, false);
    if (slot.partyDeleted) {
      slot.partyDeleted = false; slot.deletedPartyId = '';
      result.changed = true;
    }
    if (slot.isDraft) { slot.isDraft = false; result.changed = true; }
    if (slot.isIndependent) {
      slot.isIndependent = false; result.changed = true;
    }
    if (typeof slot.independentIdentityAuto === 'boolean') {
      delete slot.independentIdentityAuto;
      result.changed = true;
    }
    if (!slot.candidateExplicit && defaultCandidateId &&
        slot.leaderId !== defaultCandidateId) {
      var duplicate = election.parties.some(function (other) {
        return other !== slot && other.leaderId === defaultCandidateId;
      });
      if (!duplicate) {
        result.candidateFrom = slot.leaderId || '';
        result.candidateTo = defaultCandidateId;
        slot.leaderId = defaultCandidateId;
        result.changed = true;
        result.voteChanged = true;
      }
    }
    if (slot.candidateExplicit && slot.leaderId === defaultCandidateId) {
      slot.candidateExplicit = false;
      result.changed = true;
    }
    return result;
  }

  function syncElectionFromManagedParties(state, election, previousLeaders) {
    if (!election || electionIsCounted(election)) return false;
    var changed = false;
    var voteChanged = false;
    var replacements = {};
    (election.parties || []).forEach(function (slot) {
      if (!slot.partyId) return;
      var party = ((state && state.parties) || []).filter(function (p) {
        return p.id === slot.partyId;
      })[0] || null;
      if (!party) {
        if (!slot.partyDeleted) {
          slot.partyDeleted = true;
          slot.deletedPartyId = slot.partyId;
          slot.partyId = '';
          slot.candidateExplicit = true;
          changed = true;
        }
        return;
      }
      var previousRoles = previousLeaders && previousLeaders[party.id];
      var synced = syncSlotFromManagedParty(
        election, slot, party, previousRoles);
      if (synced.changed) changed = true;
      if (synced.voteChanged) voteChanged = true;
      if (synced.candidateFrom && synced.candidateTo) {
        replacements[synced.candidateFrom] = synced.candidateTo;
      }
    });
    if (!changed) return false;
    if (voteChanged) {
      if (election.voteMode === 'manual') {
        var candidateIds = candidateIdsFor(election);
        Object.keys(election.votes || {}).forEach(function (voterId) {
          election.votes[voterId] = (election.votes[voterId] || [])
            .map(function (candidateId) {
              return replacements[candidateId] || candidateId;
            })
            .filter(function (candidateId, index, ballot) {
              return candidateIds.indexOf(candidateId) !== -1 &&
                ballot.indexOf(candidateId) === index;
            });
        });
      } else if (candidateIdsFor(election).length >= 2) {
        setGeneratedVotes(state, election,
          generateVotesFor(state, election));
      }
      election.tieBreaks = {};
    }
    return true;
  }

  function candidateIdsFor(election) {
    return (election.parties || []).map(function (slot) {
      return slot.leaderId;
    }).filter(Boolean);
  }

  function syncAllElectionsFromManagedParties(state, previousLeaders) {
    var changed = false;
    ((state && state.elections) || []).forEach(function (election) {
      if (syncElectionFromManagedParties(state, election, previousLeaders)) {
        changed = true;
      }
    });
    return changed;
  }

  /* Save a party from form values. Validation mirrors main:
     name and Leader required, colour contrast, ideology chosen,
     one person one party. On success the party record updates,
     uncounted slots sync, and referendum auto votes rebuild
     when membership changed. Returns {party} or {error, field}. */
  function saveParty(state, input, makeId) {
    var name = String(input.name || '').trim();
    var leaderId = input.leaderId || '';
    if (!name) return { error: 'Give the party a name.', field: 'name' };
    if (!leaderId) return { error: 'Choose a Leader.', field: 'leader' };
    var colour = input.colour || '';
    if (!core.partyColourPasses(colour)) {
      return { error: 'Choose a darker or lighter colour. This one ' +
        'does not have enough contrast for its text.', field: 'colour' };
    }
    var ideology = core.normaliseIdeology(input.ideology);
    if (ideology === null) {
      return { error: 'Choose the party ideology.', field: 'ideology' };
    }
    var ranking = core.rankedMemberIds(
      input.ranking || input.memberIds || [], leaderId,
      input.deputyLeaderId || '');
    var deputyLeaderId = ranking.length > 1 ? ranking[1] : '';
    var memberIds = core.rankedMemberIds(ranking, leaderId, deputyLeaderId);
    var conflict = findPartyConflict(
      state, leaderId, memberIds, input.id || null);
    if (conflict) {
      var person = ((state && state.islanders) || []).filter(
        function (entry) { return entry.id === conflict.personId; })[0];
      return { error: (person ? person.name : 'That person') +
        ' is already in ' + conflict.otherPartyName +
        '. A person can only be in one party.', field: 'members' };
    }
    var swing = {};
    Object.keys(input.swing || {}).forEach(function (targetId) {
      var value = parseInt(input.swing[targetId], 10);
      if (value) swing[targetId] = Math.max(-2, Math.min(2, value));
    });
    var savedParty = input.id
      ? ((state && state.parties) || []).filter(function (party) {
          return party.id === input.id;
        })[0] || null
      : null;
    if (savedParty && savedParty.swing &&
        typeof savedParty.swing === 'object') {
      /* Swing toward a deleted party still standing in an
         election has no slider. Keep it so an unrelated save
         does not silently change the vote model. */
      Object.keys(savedParty.swing).forEach(function (targetId) {
        if (swing[targetId] !== undefined) return;
        var exists = ((state && state.parties) || []).some(
          function (party) { return party.id === targetId; });
        if (exists) return;
        var stillStanding = ((state && state.elections) || []).some(
          function (election) {
            return (election.parties || []).some(function (slot) {
              return slot.deletedPartyId === targetId ||
                ((election.countResult || election.countedAt) &&
                  slot.partyId === targetId);
            });
          });
        if (stillStanding) swing[targetId] = savedParty.swing[targetId];
      });
    }
    var previousLeaderId = savedParty ? partyLeaderId(savedParty) : '';
    var previousDeputyLeaderId = savedParty
      ? partyDeputyLeaderId(savedParty) : '';
    var previousMemberIds = savedParty
      ? (savedParty.memberIds || []).slice() : [];
    var leaderLikeability = core.normaliseLikeability(
      input.leaderLikeability);
    var deputyLikeability = core.normaliseLikeability(
      input.deputyLeaderLikeability);
    var fields = {
      name: name,
      leaderId: leaderId,
      deputyLeaderId: deputyLeaderId,
      slogan: String(input.slogan || '').trim(),
      presidentialPolicy: String(input.presidentialPolicy || '').trim(),
      mayoralPolicy: String(input.mayoralPolicy || '').trim(),
      colour: colour,
      logoId: input.logoId,
      memberIds: memberIds,
      swing: swing,
      ideology: ideology,
      leaderLikeability: leaderLikeability === null ? 0 : leaderLikeability,
      deputyLeaderLikeability:
        deputyLikeability === null ? 0 : deputyLikeability
    };
    if (savedParty) {
      Object.keys(fields).forEach(function (key) {
        savedParty[key] = fields[key];
      });
      delete savedParty.policy;
    } else {
      savedParty = Object.assign(
        { id: makeId ? makeId() : 'p' + Date.now().toString(36) },
        fields);
      state.parties.push(savedParty);
    }
    var previousLeaders = {};
    previousLeaders[savedParty.id] = {
      leaderId: previousLeaderId,
      deputyLeaderId: previousDeputyLeaderId
    };
    syncAllElectionsFromManagedParties(state, previousLeaders);
    if (!sameMemberSet(previousMemberIds, memberIds)) {
      regenerateUncountedAutoReferendumVotes(state);
    }
    return { party: savedParty };
  }

  /* Delete a party. Counted elections keep their snapshot,
     link included. An uncounted slot keeps its last party
     details marked deleted. Uncounted referendum stances go
     with the party and auto votes rebuild. */
  function removeParty(state, id) {
    var removedParty = ((state && state.parties) || []).filter(
      function (party) { return party.id === id; })[0] || null;
    state.parties = (state.parties || []).filter(function (party) {
      return party.id !== id;
    });
    ((state && state.elections) || []).forEach(function (election) {
      if (electionIsCounted(election)) return;
      (election.parties || []).forEach(function (slot) {
        if (slot.partyId === id) {
          if (removedParty) {
            slot.partyLeaderId = partyLeaderId(removedParty);
            slot.partyDeputyLeaderId = partyDeputyLeaderId(removedParty);
          }
          slot.deletedPartyId = id;
          slot.partyId = '';
          slot.partyDeleted = true;
          slot.candidateExplicit = true;
        }
      });
    });
    ((state && state.referendums) || []).forEach(function (ref) {
      if (!ref.countedAt && !ref.result && ref.stances) {
        delete ref.stances[id];
      }
    });
    regenerateUncountedAutoReferendumVotes(state);
    return removedParty;
  }

  function moveParty(state, id, offset) {
    var parties = (state && state.parties) || [];
    var from = -1;
    parties.forEach(function (party, index) {
      if (party.id === id) from = index;
    });
    var to = from + offset;
    if (from < 0 || to < 0 || to >= parties.length) return false;
    var moved = parties.splice(from, 1)[0];
    parties.splice(to, 0, moved);
    return true;
  }

  function latestPollShareForParty(state, partyId) {
    var entries = [];
    ((state && state.polls) || []).forEach(function (poll) {
      (poll.partyShares || []).forEach(function (row) {
        if (row.partyId === partyId || row.partyKey === partyId) {
          entries.push({ poll: poll, row: row });
        }
      });
    });
    entries.sort(function (a, b) {
      return a.poll.conductedAt - b.poll.conductedAt;
    });
    if (!entries.length) return null;
    var latest = entries[entries.length - 1];
    var previous = null;
    for (var i = entries.length - 2; i >= 0; i--) {
      if (entries[i].poll.itemId === latest.poll.itemId &&
          entries[i].poll.kind === latest.poll.kind) {
        previous = entries[i];
        break;
      }
    }
    return { latest: latest, previous: previous };
  }

  function pollRowIsIndependent(row) {
    if (!row) return false;
    if (row.isIndependent) return true;
    if (typeof row.partyKey === 'string' &&
        row.partyKey.indexOf('independent:') === 0) return true;
    return !row.partyId && row.partyName === 'Independent';
  }

  function pollFlowGroups(partyShares) {
    var groups = [];
    var indexByKey = {};
    (partyShares || []).forEach(function (row) {
      var key = pollRowIsIndependent(row)
        ? 'independents:all' : (row.partyKey || row.partyId);
      if (indexByKey[key] === undefined) {
        indexByKey[key] = groups.length;
        groups.push({
          key: key,
          identity: key === 'independents:all' ? {
            partyKey: key, partyId: '',
            partyName: 'Independents (all)',
            isIndependent: true, colour: '#6b7280'
          } : row,
          voters: 0
        });
      }
      groups[indexByKey[key]].voters += row.firstPrefs || 0;
    });
    return { groups: groups, indexByKey: indexByKey };
  }

  /* Recent preference flow: last three polls of the most
     recently polled election that recorded flow, added
     together. Other elections are not mixed in. */
  function recentPreferenceFlow(state) {
    var recorded = ((state && state.polls) || []).filter(function (poll) {
      return poll.kind !== 'referendum' &&
        poll.preferenceFlow &&
        typeof poll.preferenceFlow === 'object' &&
        !Array.isArray(poll.preferenceFlow) &&
        Object.keys(poll.preferenceFlow).length > 0;
    }).sort(function (a, b) { return b.conductedAt - a.conductedAt; });
    if (!recorded.length) return null;
    var latest = recorded[0];
    var polls = recorded.filter(function (poll) {
      return poll.itemId === latest.itemId && poll.kind === latest.kind;
    }).slice(0, 3);
    var sources = {};
    var targets = {};
    var sampledBallots = 0;
    polls.forEach(function (poll) {
      sampledBallots += poll.sampleSize || 0;
      var grouped = pollFlowGroups(poll.partyShares);
      grouped.groups.forEach(function (group) {
        if (!sources[group.key]) {
          sources[group.key] = {
            identity: group.identity, voters: 0, flowTo: {}
          };
        }
        sources[group.key].voters += group.voters;
        if (!targets[group.key]) targets[group.key] = group.identity;
      });
      Object.keys(poll.preferenceFlow).forEach(function (sourceIndex) {
        var sourceGroup = grouped.groups[Number(sourceIndex)];
        if (!sourceGroup) return;
        Object.keys(poll.preferenceFlow[sourceIndex])
          .forEach(function (targetIndex) {
            var targetGroup = grouped.groups[Number(targetIndex)];
            if (!targetGroup) return;
            var source = sources[sourceGroup.key];
            source.flowTo[targetGroup.key] =
              (source.flowTo[targetGroup.key] || 0) +
              (poll.preferenceFlow[sourceIndex][targetIndex] || 0);
          });
      });
    });
    return {
      polls: polls,
      itemName: latest.itemName,
      latestAt: latest.conductedAt,
      sampledBallots: sampledBallots,
      sources: sources,
      targets: targets
    };
  }

  /* ---------- History (shared by main and beta) ----------
     Pure derivations for the History archive: duration and
     service statistics, government outcomes, timeline entries
     including vacant stretches, counted referendums during a
     term with the holder recorded vote, and the tracked policy
     snapshot taken from the election as counted. Main renders
     these in its archive design and beta renders the same
     records in the tool design, so the two cannot disagree.
     Nothing here touches the DOM or storage. The only writes
     are the two small transitions at the end, which mutate
     state for the caller to persist through its own save path.
     Phase 3 is tool History only. The news History section
     joins the news topics when that section ships later. */

  function historyPartyColour(party) {
    if (party && typeof party.colour === 'string' && party.colour) {
      return party.colour;
    }
    return '#0f766e';
  }

  function historyIslanderById(state, id) {
    return ((state && state.islanders) || []).filter(function (person) {
      return person.id === id;
    })[0] || null;
  }

  function historyElectionById(state, id) {
    return ((state && state.elections) || []).filter(function (election) {
      return election.id === id;
    })[0] || null;
  }

  /* Names shared by two or more residents carry their
     personality type so the two people can be told apart. */
  function historyDisplayName(state, person) {
    if (!person) return '';
    var counts = Object.create(null);
    ((state && state.islanders) || []).forEach(function (islander) {
      counts[islander.name] = (counts[islander.name] || 0) + 1;
    });
    return counts[person.name] > 1 && person.type
      ? person.name + ' \u00b7 ' + person.type : person.name;
  }

  function historyDisplayNameForId(state, id) {
    var person = historyIslanderById(state, id);
    return person ? historyDisplayName(state, person) : '';
  }

  /* A specific independent is always named, as Independent
     (Name), so two independents never read as the same party.
     Generic references to independents as a group stay generic. */
  function historyIndependentDisplayName(name) {
    var clean = String(name || '').trim();
    return clean ? 'Independent (' + clean + ')' : 'Independent';
  }

  function historyPartyDisplayName(state, party, personName) {
    if (!party) return historyIndependentDisplayName(personName);
    var raw = String(party.partyName || party.name || '').trim();
    var key = String(party.key || party.partyKey || '');
    var independent = !!party.isIndependent ||
      key.indexOf('independent:') === 0 || raw === 'Independent' ||
      (!party.partyId && !raw);
    if (!independent) return raw || 'Unnamed party';
    var name = personName || party.candidateName || party.winnerName || '';
    if (!name && key.indexOf('independent:') === 0) {
      name = historyDisplayNameForId(
        state, key.slice('independent:'.length));
    }
    if (!name && party.leaderId) {
      name = historyDisplayNameForId(state, party.leaderId);
    }
    if (!name && Array.isArray(party.memberIds) &&
        party.memberIds.length === 1) {
      name = historyDisplayNameForId(state, party.memberIds[0]);
    }
    if (!name && Array.isArray(party.winnerIds) &&
        party.winnerIds.length === 1) {
      name = historyDisplayNameForId(state, party.winnerIds[0]);
    }
    return historyIndependentDisplayName(name);
  }

  function historySlotPartyDisplayName(state, slot, personName) {
    var recorded = slot && typeof slot.candidateName === 'string'
      ? slot.candidateName : '';
    if (core.isIndependentSlot && core.isIndependentSlot(slot)) {
      return historyIndependentDisplayName(personName || recorded ||
        (slot.leaderId
          ? historyDisplayNameForId(state, slot.leaderId) : ''));
    }
    if (slot && slot.name && slot.name !== 'Independent') return slot.name;
    return historyIndependentDisplayName(personName || recorded ||
      (slot && slot.leaderId
        ? historyDisplayNameForId(state, slot.leaderId) : ''));
  }

  function historyGoverningPartyDisplayName(state, government, party) {
    if (!party) return 'Independent';
    var personName = party.candidateName || party.winnerName || '';
    if (!personName && government) {
      var terms = (government.president ? government.president.terms : [])
        .concat((government.cabinet || []).reduce(function (all, entry) {
          return all.concat(entry.terms || []);
        }, []));
      terms.forEach(function (term) {
        if (!personName && term.partyKey === party.key) {
          personName = term.holderName || '';
        }
      });
      if (!personName && government.election &&
          government.election.formation) {
        (government.election.formation.cabinet || [])
          .forEach(function (entry) {
            if (!personName && entry.ministerPartyKey === party.key) {
              personName = entry.ministerName || '';
            }
          });
      }
    }
    return historyPartyDisplayName(state, party, personName);
  }

  function historyJoinNames(names) {
    if (names.length <= 1) return names.join('');
    if (names.length === 2) return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ' and ' +
      names[names.length - 1];
  }

  function historyGoverningPartyNames(state, government) {
    return (government.governingParties || []).map(function (party) {
      return historyGoverningPartyDisplayName(state, government, party);
    });
  }

  /* History at a glance is about time and who holds office now,
     not cumulative counts that grow forever. Government leader
     time is attributed only to the leader party or named
     independent, never to every coalition partner. Office time
     sums office-holder days, so overlapping offices count
     separately. Archived offices remain included. */
  function historyDurationDays(start, end, now) {
    var endAt = end || (typeof now === 'number' ? now : Date.now());
    return Math.max(0, Math.floor((endAt - start) / 86400000));
  }

  function historyDaysLabel(days) {
    if (days < 1) return 'Under a day';
    return days + (days === 1 ? ' day' : ' days');
  }

  /* Top six parties plus Other. Shares carry one decimal and
     the largest slice absorbs the rounding remainder, so the
     displayed shares add to 100.0. */
  function historyDurationSlices(map, totalDays) {
    var slices = Object.keys(map).map(function (key) { return map[key]; })
      .sort(function (a, b) {
        return b.days - a.days || a.label.localeCompare(b.label);
      });
    if (slices.length > 6) {
      var other = { label: 'Other', colour: '#757575', logoId: null, days: 0 };
      slices.slice(6).forEach(function (slice) { other.days += slice.days; });
      slices = slices.slice(0, 6).concat([other]);
    }
    slices.forEach(function (slice) {
      slice.pct = totalDays ? Math.round(slice.days / totalDays * 1000) / 10 : 0;
    });
    if (totalDays && slices.length > 1) {
      var sum = slices.reduce(function (total, slice) {
        return total + slice.pct;
      }, 0);
      slices[0].pct = Math.round((slices[0].pct + 100 - sum) * 10) / 10;
    }
    return slices;
  }

  function addHistoryDuration(map, key, label, colour, logoId, days, at) {
    if (!map[key]) {
      map[key] = { label: label, colour: colour || '#757575',
        logoId: typeof logoId === 'number' ? logoId : null,
        days: 0, latestAt: at || 0 };
    }
    var slice = map[key];
    slice.days += days;
    if ((at || 0) >= slice.latestAt) {
      slice.latestAt = at || 0;
      slice.label = label;
      slice.colour = colour || slice.colour;
      if (typeof logoId === 'number') slice.logoId = logoId;
    }
  }

  function longestHistoryService(serviceByPerson) {
    var longest = null;
    Object.keys(serviceByPerson).forEach(function (key) {
      var entry = serviceByPerson[key];
      if (!longest || entry.days > longest.days ||
          (entry.days === longest.days &&
            entry.name.localeCompare(longest.name) < 0)) {
        longest = entry;
      }
    });
    return longest;
  }

  function addHistoryService(map, id, name, party, title, days, at) {
    var key = id || name;
    if (!map[key]) {
      map[key] = { name: name, id: id, party: party, title: title,
        days: 0, terms: 0, latestAt: at || 0 };
    }
    var entry = map[key];
    entry.days += days;
    entry.terms += 1;
    if ((at || 0) >= entry.latestAt) {
      entry.latestAt = at || 0;
      entry.name = name;
      entry.party = party;
      entry.title = title;
    }
  }

  function buildHistoryStats(state, wings, now) {
    var allTerms = [];
    (wings || []).forEach(function (wing) {
      wing.terms.forEach(function (term) { allTerms.push(term); });
    });
    var electedTerms = allTerms.filter(function (term) {
      return !term.appointed;
    });
    var appointedTerms = allTerms.filter(function (term) {
      return term.appointed;
    });
    function summarise(terms) {
      var byParty = Object.create(null);
      var byPerson = Object.create(null);
      var totalDays = 0;
      terms.forEach(function (term) {
        var days = historyDurationDays(term.electedAt, term.endAt, now);
        totalDays += days;
        var label = historySlotPartyDisplayName(
          state, term.party, term.winnerName);
        var partyKey = term.party && term.party.partyId
          ? 'party:' + term.party.partyId
          : (term.party && term.party.isIndependent
            ? 'independent:' + (term.winnerId || term.winnerName)
            : 'label:' + label);
        addHistoryDuration(byParty, partyKey, label,
          term.party ? historyPartyColour(term.party) : '#757575',
          term.party ? term.party.logoId : null, days, term.electedAt);
        addHistoryService(byPerson, term.winnerId, term.winnerName,
          term.party, term.title, days, term.electedAt);
      });
      return {
        totalDays: totalDays,
        byParty: historyDurationSlices(byParty, totalDays),
        longest: longestHistoryService(byPerson)
      };
    }
    var elected = summarise(electedTerms);
    var appointed = summarise(appointedTerms);
    var currentOffices = allTerms.filter(function (term) {
      return !term.endAt;
    }).map(function (term) {
      return {
        title: term.title,
        name: term.winnerName,
        id: term.winnerId,
        party: term.party,
        appointed: !!term.appointed,
        since: term.electedAt,
        days: historyDurationDays(term.electedAt, null, now)
      };
    }).sort(function (a, b) {
      return (a.appointed === b.appointed ? 0 : a.appointed ? 1 : -1) ||
        a.title.localeCompare(b.title) || a.name.localeCompare(b.name);
    });
    return {
      electedTerms: electedTerms.length,
      appointedTerms: appointedTerms.length,
      electedDays: elected.totalDays,
      appointedDays: appointed.totalDays,
      byParty: elected.byParty,
      appointedByParty: appointed.byParty,
      longest: elected.longest,
      longestAppointed: appointed.longest,
      currentOffices: currentOffices
    };
  }

  /* The plain-language outcome of a formed government. Core
     derives lost versus returned from the successor election:
     lost means an election counted while this government was
     sitting formed a different set of governing parties, and
     returned means exactly the same governing parties formed
     again. Dissolved stays dissolved, and replaced is only the
     neutral fallback for records that cannot prove that election
     timing. Office terms keep their own Replaced label. */
  function governmentEndOutcome(government) {
    if (!government || government.isCurrent || !government.endReason) {
      return 'current';
    }
    if (government.endReason === 'dissolved') return 'dissolved';
    if (government.endOutcome === 'lost' ||
        government.endOutcome === 'returned' ||
        government.endOutcome === 'replaced') {
      return government.endOutcome;
    }
    return 'replaced';
  }

  function governmentEndLabel(government) {
    var outcome = governmentEndOutcome(government);
    if (outcome === 'lost') return 'Lost';
    if (outcome === 'returned') return 'Re-elected';
    if (outcome === 'dissolved') return 'Dissolved';
    if (outcome === 'replaced') return 'Replaced';
    return 'Current';
  }

  function buildGovernmentHistoryStats(state, governments, now) {
    var byParty = Object.create(null);
    var byLeader = Object.create(null);
    var totalLeaderDays = 0;
    (governments || []).forEach(function (government) {
      government.president.terms.forEach(function (term) {
        var days = historyDurationDays(term.startedAt,
          term.endAt || government.endAt, now);
        totalLeaderDays += days;
        addHistoryDuration(byParty,
          term.partyKey || ('label:' +
            historyPartyDisplayName(state, term.party, term.holderName)),
          historyPartyDisplayName(state, term.party, term.holderName),
          historyPartyColour(term.party),
          term.party ? term.party.logoId : null,
          days, term.startedAt);
        addHistoryService(byLeader, term.holderId, term.holderName,
          term.party, government.leaderTitle, days, term.startedAt);
      });
    });
    var current = (governments || []).filter(function (government) {
      return government.isCurrent;
    })[0] || null;
    var latest = (governments || [])[0] || null;
    return {
      current: current,
      latest: latest,
      longestLeader: longestHistoryService(byLeader),
      totalLeaderDays: totalLeaderDays,
      leaderTimeByParty: historyDurationSlices(byParty, totalLeaderDays)
    };
  }

  function governmentTermEndText(term, formatDate) {
    if (!term.endReason) return 'Currently in office';
    if (term.endReason === 'retired') {
      return 'Retired ' + formatDate(term.endAt);
    }
    if (term.endReason === 'transferred') {
      return 'Transferred ' + formatDate(term.endAt) +
        ' to ' + term.transferredTo;
    }
    if (term.endReason === 'dissolved') {
      return 'Government dissolved ' + formatDate(term.endAt);
    }
    if (term.endReason === 'superseded') {
      if (term.endOutcome === 'lost') {
        return 'Lost government ' + formatDate(term.endAt);
      }
      if (term.endOutcome === 'returned') {
        return 'Government re-elected ' + formatDate(term.endAt);
      }
      return 'Replaced by a new government ' + formatDate(term.endAt);
    }
    return formatDate(term.endAt);
  }

  /* Office wings for History, from the shared officesFor
     derivation in most-recent-activity order. Elected office
     wings come before appointed-only wings and archived
     offices stay at the bottom. Totals feed the lede. */
  function historyOfficeWings(state) {
    var allWings = core.officesFor(state)
      .filter(function (office) { return office.terms.length > 0; })
      .sort(function (a, b) { return a.historyOrder - b.historyOrder; })
      .map(function (office) {
        return { title: office.historyTitle, titleKey: office.titleKey,
          terms: office.terms, latestAt: office.latestAt,
          ended: !!office.ended };
      });
    var wings = allWings.filter(function (wing) { return !wing.ended; })
      .sort(function (a, b) {
        var aAppointedOnly = a.terms.every(function (term) {
          return term.appointed;
        });
        var bAppointedOnly = b.terms.every(function (term) {
          return term.appointed;
        });
        if (aAppointedOnly !== bAppointedOnly) {
          return aAppointedOnly ? 1 : -1;
        }
        return 0;
      });
    var archivedWings = allWings.filter(function (wing) {
      return wing.ended;
    });
    var totalTerms = 0;
    var officials = Object.create(null);
    var firstElected = null;
    allWings.forEach(function (wing) {
      wing.terms.forEach(function (term) {
        totalTerms++;
        officials[term.winnerId || term.winnerName] = true;
        if (!firstElected || term.electedAt < firstElected) {
          firstElected = term.electedAt;
        }
      });
    });
    return {
      allWings: allWings,
      wings: wings,
      archivedWings: archivedWings,
      totalTerms: totalTerms,
      totalOfficials: Object.keys(officials).length,
      firstElected: firstElected,
      hasAppointedTerms: allWings.some(function (wing) {
        return wing.terms.some(function (term) { return term.appointed; });
      })
    };
  }

  /* ---------- Tracked policy snapshot ---------- */

  var HISTORY_POLICY_STATUSES = [
    ['not-started', 'Not started'],
    ['in-progress', 'In progress'],
    ['delivered', 'Delivered'],
    ['broken', 'Broken']
  ];

  function historyPolicyStatusLabel(status) {
    var found = 'Not started';
    HISTORY_POLICY_STATUSES.forEach(function (entry) {
      if (entry[0] === status) found = entry[1];
    });
    return found;
  }

  function historyPolicyKindLabel(kind) {
    return kind === 'mayoral' ? 'Mayoral policy'
      : kind === 'key' ? 'Key policy' : 'Presidential policy';
  }

  function historyPolicyFieldForKind(kind) {
    return kind === 'mayoral' ? 'mayoralPolicy' : 'presidentialPolicy';
  }

  function historyRecordPolicyText(record, kind) {
    if (!record) return '';
    var field = historyPolicyFieldForKind(kind);
    if (typeof record[field] === 'string') return record[field];
    if (kind === 'presidential' && typeof record.policy === 'string') {
      return record.policy;
    }
    return '';
  }

  function historySlotPolicyInfo(slot, election) {
    var kind = electionPolicyKind(election);
    if (!slot) {
      return { text: '', kind: kind,
        label: historyPolicyKindLabel(kind) };
    }
    var field = historyPolicyFieldForKind(kind);
    if (typeof slot[field] === 'string' ||
        slot.policyKind === 'presidential' ||
        slot.policyKind === 'mayoral') {
      return { text: typeof slot[field] === 'string' ? slot[field] : '',
        kind: kind, label: historyPolicyKindLabel(kind) };
    }
    if (typeof slot.policy === 'string' && slot.policy) {
      return { text: slot.policy, kind: 'key', label: 'Key policy' };
    }
    return { text: '', kind: kind, label: historyPolicyKindLabel(kind) };
  }

  /* Slogan and policy for display: a snapshot that carries its
     own text keeps it, but an empty snapshot field falls back
     to the election slot, then to the current party record.
     Policy fallback stays inside the election own kind. A
     mayoral snapshot with no mayoral policy never borrows the
     Presidential Policy, and a counted legacy snapshot keeps
     its recorded key policy under that label. */
  function historyPartyInfoWithFallback(state, snapshot, election) {
    var info = {};
    Object.keys(snapshot || {}).forEach(function (key) {
      info[key] = snapshot[key];
    });
    var partyId = info.partyId ||
      (info.key && core.isIndependentPartyKey &&
        !core.isIndependentPartyKey(info.key) ? info.key : '');
    var slot = null;
    if (election && partyId) {
      (election.parties || []).forEach(function (entry) {
        if (entry.partyId === partyId) slot = entry;
      });
    }
    var party = partyId ? ((state && state.parties) || []).filter(
      function (entry) { return entry.id === partyId; })[0] || null : null;
    if (!info.slogan && slot && slot.slogan) info.slogan = slot.slogan;
    if (!info.slogan && party && party.slogan) info.slogan = party.slogan;
    if (typeof info.slogan !== 'string') info.slogan = '';
    var kind = electionPolicyKind(election);
    var slotInfo = slot ? historySlotPolicyInfo(slot, election) : null;
    if (typeof info[historyPolicyFieldForKind(kind)] === 'string' ||
        info.policyKind === 'presidential' ||
        info.policyKind === 'mayoral') {
      info.policy = historyRecordPolicyText(info, kind);
      info.policyKind = kind;
    } else if (typeof info.policy === 'string' && info.policy) {
      info.policyKind = kind === 'mayoral' ? 'key' : 'presidential';
    } else if (slotInfo && slotInfo.text) {
      info.policy = slotInfo.text;
      info.policyKind = slotInfo.kind;
    } else if (party) {
      info.policy = historyRecordPolicyText(party, kind);
      info.policyKind = kind;
    } else {
      info.policy = '';
      info.policyKind = kind;
    }
    info.policyLabel = historyPolicyKindLabel(info.policyKind);
    return info;
  }

  function historyPresidentSlotOf(election) {
    var slot = null;
    ((election && election.parties) || []).forEach(function (entry) {
      if (entry.leaderId === election.winnerId) slot = entry;
    });
    return slot;
  }

  /* The policy for one counted election is the winning party
     policy for that election as counted in it, and the status
     belongs to that election only. The tracker stores its own
     snapshot of policy, party and winner, so it survives party
     edits and deletion. A recount that changes the winner or
     policy starts a fresh tracker. */
  function winningPolicySnapshot(state, election) {
    if (!election) return null;
    var slot = null;
    if (core.isCabinetElection(election) && election.formation) {
      var governing = election.formation.governingParties || [];
      governing.forEach(function (party) {
        if (party.key === election.formation.presidentPartyKey) {
          slot = party;
        }
      });
      if (!slot) slot = historyPresidentSlotOf(election);
    } else {
      (election.parties || []).forEach(function (party) {
        if (party.leaderId && party.leaderId === election.winnerId) {
          slot = party;
        }
      });
      if (!slot && core.isCabinetElection(election)) {
        slot = historyPresidentSlotOf(election);
      }
    }
    if (!slot) return null;
    var info = historyPartyInfoWithFallback(state, slot, election);
    if (info.isIndependent || !info.policy) return null;
    return {
      policy: info.policy,
      policyKind: info.policyKind || electionPolicyKind(election),
      partyName: info.name ||
        historySlotPartyDisplayName(state, slot, election.winnerName),
      winnerId: election.winnerId || '',
      winnerName: election.winnerName || '',
      colour: historyPartyColour(slot)
    };
  }

  function policyTrackerState(state, election) {
    var snapshot = winningPolicySnapshot(state, election);
    if (!snapshot) return null;
    var tracker = election.policyTracker &&
      typeof election.policyTracker === 'object'
      ? election.policyTracker : null;
    var matches = tracker && tracker.policy === snapshot.policy &&
      tracker.winnerId === snapshot.winnerId;
    return {
      snapshot: snapshot,
      status: matches ? tracker.status : 'not-started',
      updatedAt: matches ? tracker.updatedAt : null,
      recorded: !!matches
    };
  }

  function historyPolicyInfo(state, electionId) {
    if (!electionId) return null;
    var election = historyElectionById(state, electionId);
    if (!election) return null;
    var trackerState = policyTrackerState(state, election);
    if (!trackerState) return null;
    return {
      electionId: election.id,
      electionName: election.name,
      status: trackerState.status,
      statusLabel: historyPolicyStatusLabel(trackerState.status),
      updatedAt: trackerState.updatedAt,
      partyName: trackerState.snapshot.partyName,
      policy: trackerState.snapshot.policy,
      policyKind: trackerState.snapshot.policyKind || 'key',
      policyLabel: historyPolicyKindLabel(
        trackerState.snapshot.policyKind || 'key'),
      colour: trackerState.snapshot.colour
    };
  }

  /* Current and ended terms carry the tracker alike, so a
     current card is never left empty beside an ended one. A
     term taken over by transfer is the exception: the policy
     waits until that successor term ends, so it is never shown
     twice for one election. */
  function historyTermPolicyVisible(term) {
    if (!term) return false;
    if (term.endReason === 'transferred') return false;
    if (term.viaTransfer && !term.endReason) return false;
    return true;
  }

  /* A story exists once a result is counted and recorded,
     matching the news section counted check. */
  function historyIsCountedElectionStory(election) {
    if (!election || !election.countedAt) return false;
    return !!(election.winnerName || election.winnerId ||
      election.formation ||
      (election.countResult && election.countResult.winner));
  }

  /* ---------- Timeline entries and referendums ---------- */

  /* Counted referendums with the recorded ballot for each
     voter. The counted snapshot wins, then the party breakdown
     voter lists, then the stored votes. A removed resident
     recorded vote stays as counted. */
  function countedReferendums(state) {
    var list = [];
    ((state && state.referendums) || []).forEach(function (ref) {
      if (!ref.countedAt || !ref.result) return;
      var yes = Number(ref.result.yes) || 0;
      var no = Number(ref.result.no) || 0;
      var total = yes + no;
      var votes = {};
      if (ref.countedVotes && typeof ref.countedVotes === 'object') {
        Object.keys(ref.countedVotes).forEach(function (voterId) {
          if (ref.countedVotes[voterId] === 'yes' ||
              ref.countedVotes[voterId] === 'no') {
            votes[voterId] = ref.countedVotes[voterId];
          }
        });
      }
      (Array.isArray(ref.partyBreakdown) ? ref.partyBreakdown : [])
        .forEach(function (row) {
          (row.voterIds || []).forEach(function (voterId) {
            if (!votes[voterId] &&
                ref.votes &&
                (ref.votes[voterId] === 'yes' ||
                 ref.votes[voterId] === 'no')) {
              votes[voterId] = ref.votes[voterId];
            }
          });
        });
      Object.keys(ref.votes || {}).forEach(function (voterId) {
        if (!votes[voterId] &&
            (ref.votes[voterId] === 'yes' ||
             ref.votes[voterId] === 'no')) {
          votes[voterId] = ref.votes[voterId];
        }
      });
      list.push({
        id: ref.id,
        question: ref.question,
        countedAt: ref.countedAt,
        yes: yes,
        no: no,
        yesShare: total ? yes / total * 100 : 0,
        noShare: total ? no / total * 100 : 0,
        votes: votes,
        chip: yes > no ? 'Yes' : (no > yes ? 'No' : 'Tied'),
        outcome: yes > no ? 'Passed'
          : (no > yes ? 'Did not pass' : 'Tied, did not pass')
      });
    });
    list.sort(function (a, b) {
      return a.countedAt - b.countedAt ||
        String(a.question).localeCompare(String(b.question));
    });
    return list;
  }

  /* Referendums counted during one term, chronological, each
     with the term holder recorded Yes or No vote, or null when
     no vote was recorded. The vote is never inferred from a
     party stance. */
  function referendumsDuringTerm(referendums, start, end, personId) {
    return (referendums || []).filter(function (ref) {
      return ref.countedAt >= start && ref.countedAt <= end;
    }).map(function (ref) {
      var vote = personId ? ref.votes[personId] : null;
      return {
        id: ref.id,
        question: ref.question,
        countedAt: ref.countedAt,
        yes: ref.yes,
        no: ref.no,
        yesShare: ref.yesShare,
        noShare: ref.noShare,
        chip: ref.chip,
        outcome: ref.outcome,
        holderVote: vote === 'yes' || vote === 'no' ? vote : null
      };
    });
  }

  /* Term timeline entries: governments and office terms, the
     leaders, on one axis, oldest first. Government entries
     come before office entries at the same start. Each
     President spell and each vacant stretch is its own
     segment. The tracked policy rides on the final segment of
     an ended government and on an ended office term that did
     not end by transfer. */
  function buildHistoryTimelineEntries(state, governments, allWings, now) {
    var nowAt = typeof now === 'number' ? now : Date.now();
    var leaderEntries = [];
    (governments || []).slice().reverse().forEach(function (government) {
      var governingNames = historyJoinNames(
        historyGoverningPartyNames(state, government));
      var governmentEnd = government.endAt || nowAt;
      var segments = [];
      var cursor = government.formedAt;
      function pushVacantSegment(start, end, status) {
        if (!(end > start)) return;
        segments.push({
          id: 'government:' + government.electionId + ':vacant:' + start,
          kind: 'Government',
          label: government.leaderTitle +
            (start === government.formedAt &&
              !government.president.terms.some(function (term) {
                return term.startedAt <= start;
              }) ? ' to be appointed' : ' vacant'),
          sublabel: governingNames,
          detail: governingNames + ' \u00b7 ' + government.electionName,
          start: start,
          end: end,
          current: !government.endAt && end >= governmentEnd,
          status: status,
          colour: historyPartyColour(government.governingParties[0]),
          person: null,
          personId: null,
          personName: null,
          role: government.leaderTitle,
          policy: null,
          source: government.electionName,
          electionId: government.electionId,
          termId: null,
          vacant: true,
          order: 0
        });
      }
      government.president.terms.forEach(function (term) {
        if (term.startedAt > cursor) {
          pushVacantSegment(cursor, term.startedAt, 'Vacant');
        }
        var termEnd = term.endAt || governmentEnd;
        segments.push({
          id: 'government:' + government.electionId + ':' + term.termId,
          kind: 'Government',
          label: term.holderName + ' \u00b7 ' + government.leaderTitle,
          sublabel: governingNames,
          detail: governingNames + ' \u00b7 ' + government.electionName +
            (term.viaTransfer ? ' \u00b7 Took office by transfer'
              : (term.viaAppointment
                ? ' \u00b7 Took office by appointment' : '')),
          start: term.startedAt,
          end: termEnd,
          current: !term.endAt && !government.endAt,
          status: term.endReason === 'retired' ? 'Retired'
            : (term.endReason === 'transferred' ? 'Transferred'
              : (term.endReason === 'dissolved' ||
                  term.endReason === 'superseded'
                  ? governmentEndLabel(government) : 'Current')),
          colour: historyPartyColour(term.party),
          person: term.holderId
            ? historyIslanderById(state, term.holderId) : null,
          personId: term.holderId || null,
          personName: term.holderName,
          role: government.leaderTitle,
          policy: null,
          source: term.viaTransfer
            ? 'Took office by transfer from ' + term.transferredFrom
            : (term.viaAppointment
              ? 'Took office by appointment'
              : government.electionName),
          electionId: government.electionId,
          termId: term.termId,
          vacant: false,
          order: 0
        });
        cursor = Math.max(cursor, termEnd);
      });
      if (cursor < governmentEnd || !segments.length) {
        pushVacantSegment(cursor, governmentEnd,
          government.endAt ? governmentEndLabel(government) : 'Vacant');
      }
      if (government.endAt && segments.length) {
        segments[segments.length - 1].policy =
          historyPolicyInfo(state, government.electionId);
      }
      leaderEntries = leaderEntries.concat(segments);
    });
    (allWings || []).forEach(function (wing) {
      wing.terms.forEach(function (term) {
        leaderEntries.push({
          id: 'term:' + term.termId,
          kind: term.appointed ? 'Appointed office' : 'Office',
          label: (term.winnerName || 'Vacant') + ' \u00b7 ' + wing.title,
          sublabel: historySlotPartyDisplayName(
            state, term.party, term.winnerName),
          detail: historySlotPartyDisplayName(
            state, term.party, term.winnerName) +
            (wing.ended ? ' \u00b7 Archived office' : ''),
          source: term.viaTransfer
            ? 'Took office by transfer from ' + term.transferredFrom
            : (term.appointed ? 'Appointed' : term.electionName),
          archived: !!wing.ended,
          start: term.electedAt,
          end: term.endAt || nowAt,
          current: !term.endAt,
          status: wing.ended ? 'Archived'
            : (term.endReason === 'retired' ? 'Retired'
              : (term.endReason === 'transferred' ? 'Transferred'
                : (term.endReason === 'replaced'
                  ? 'Replaced' : 'Current'))),
          colour: historyPartyColour(term.party),
          person: term.winnerId
            ? historyIslanderById(state, term.winnerId) : null,
          personId: term.winnerId || null,
          personName: term.winnerName || null,
          role: wing.title,
          policy: term.endReason && term.endReason !== 'transferred'
            ? historyPolicyInfo(state, term.electionId) : null,
          electionId: term.electionId || '',
          termId: term.termId,
          vacant: false,
          order: 1
        });
      });
    });
    leaderEntries = leaderEntries.filter(function (entry) {
      return typeof entry.start === 'number' && isFinite(entry.start);
    }).sort(function (a, b) {
      return a.start - b.start || a.order - b.order ||
        a.label.localeCompare(b.label);
    });
    return {
      entries: leaderEntries,
      countedReferendums: countedReferendums(state)
    };
  }

  /* One composed model for a History screen: wings, governments,
     glance statistics and timeline records from the same state. */
  function buildHistoryGlance(state, now) {
    var officeWings = historyOfficeWings(state);
    var governments = core.buildGovernmentHistory(state);
    return {
      officeWings: officeWings,
      governments: governments,
      governmentStats: governments.length
        ? buildGovernmentHistoryStats(state, governments, now) : null,
      officeStats: officeWings.totalTerms > 0
        ? buildHistoryStats(state, officeWings.allWings, now) : null,
      timeline: buildHistoryTimelineEntries(
        state, governments, officeWings.allWings, now)
    };
  }

  /* ---------- History write transitions ---------- */

  function officialNoteFor(state, termId) {
    var notes = (state && state.officialNotes) || {};
    return typeof notes[termId] === 'string' ? notes[termId] : '';
  }

  /* A free-text note per official term, keyed by term id. An
     empty note clears the entry, so no blank notes are stored. */
  function setOfficialNote(state, termId, value) {
    if (!state.officialNotes ||
        typeof state.officialNotes !== 'object' ||
        Array.isArray(state.officialNotes)) {
      state.officialNotes = {};
    }
    var note = String(value == null ? '' : value).trim();
    if (note) state.officialNotes[termId] = note;
    else delete state.officialNotes[termId];
    return note;
  }

  /* Correct the tracked policy status for one election. The
     snapshot fields are stored with the status exactly as the
     results tracker stores them. Returns the tracker, or null
     when the election has no tracked policy or the status is
     not one of the four. */
  function setPolicyStatus(state, electionId, status, now) {
    var valid = HISTORY_POLICY_STATUSES.some(function (entry) {
      return entry[0] === status;
    });
    if (!valid) return null;
    var election = historyElectionById(state, electionId);
    if (!election) return null;
    var trackerState = policyTrackerState(state, election);
    if (!trackerState) return null;
    var snapshot = trackerState.snapshot;
    election.policyTracker = {
      status: status,
      policy: snapshot.policy,
      partyName: snapshot.partyName,
      winnerId: snapshot.winnerId,
      winnerName: snapshot.winnerName,
      updatedAt: typeof now === 'number' ? now : Date.now()
    };
    return election.policyTracker;
  }

  return {
    candidateIds: candidateIds,
    generateElectionBallots: generateElectionBallots,
    generateReferendumBallots: generateReferendumBallots,
    tallyElection: tallyElection,
    tallyReferendum: tallyReferendum,
    convertLegacyGovernmentElection: core.convertLegacyGovernmentElection,
    hypotheticalTcp: core.hypotheticalTcp,
    pollMath: pollMath,
    partyLeaderId: partyLeaderId,
    partyDeputyLeaderId: partyDeputyLeaderId,
    electionPolicyKind: electionPolicyKind,
    partyCandidateIdForElection: partyCandidateIdForElection,
    slotPartyLeaderId: slotPartyLeaderId,
    slotPartyDeputyLeaderId: slotPartyDeputyLeaderId,
    slotLikeabilityInfo: slotLikeabilityInfo,
    partyForIslander: partyForIslander,
    findPartyConflict: findPartyConflict,
    electionIsCounted: electionIsCounted,
    sameMemberSet: sameMemberSet,
    regenerateUncountedAutoReferendumVotes:
      regenerateUncountedAutoReferendumVotes,
    syncElectionFromManagedParties: syncElectionFromManagedParties,
    syncAllElectionsFromManagedParties:
      syncAllElectionsFromManagedParties,
    saveParty: saveParty,
    removeParty: removeParty,
    moveParty: moveParty,
    latestPollShareForParty: latestPollShareForParty,
    recentPreferenceFlow: recentPreferenceFlow,
    historyPartyColour: historyPartyColour,
    historyDisplayName: historyDisplayName,
    historyDisplayNameForId: historyDisplayNameForId,
    independentDisplayName: historyIndependentDisplayName,
    partyDisplayName: historyPartyDisplayName,
    slotPartyDisplayName: historySlotPartyDisplayName,
    governingPartyDisplayName: historyGoverningPartyDisplayName,
    joinNames: historyJoinNames,
    governingPartyNames: historyGoverningPartyNames,
    historyDurationDays: historyDurationDays,
    historyDaysLabel: historyDaysLabel,
    historyDurationSlices: historyDurationSlices,
    addHistoryDuration: addHistoryDuration,
    longestHistoryService: longestHistoryService,
    addHistoryService: addHistoryService,
    buildHistoryStats: buildHistoryStats,
    governmentEndOutcome: governmentEndOutcome,
    governmentEndLabel: governmentEndLabel,
    buildGovernmentHistoryStats: buildGovernmentHistoryStats,
    governmentTermEndText: governmentTermEndText,
    historyOfficeWings: historyOfficeWings,
    POLICY_STATUSES: HISTORY_POLICY_STATUSES,
    policyStatusLabel: historyPolicyStatusLabel,
    policyKindLabel: historyPolicyKindLabel,
    policyFieldForKind: historyPolicyFieldForKind,
    recordPolicyText: historyRecordPolicyText,
    slotPolicyInfo: historySlotPolicyInfo,
    partyInfoWithFallback: historyPartyInfoWithFallback,
    presidentSlotOf: historyPresidentSlotOf,
    winningPolicySnapshot: winningPolicySnapshot,
    policyTrackerState: policyTrackerState,
    historyPolicyInfo: historyPolicyInfo,
    historyTermPolicyVisible: historyTermPolicyVisible,
    historyIsCountedElectionStory: historyIsCountedElectionStory,
    countedReferendums: countedReferendums,
    referendumsDuringTerm: referendumsDuringTerm,
    buildHistoryTimelineEntries: buildHistoryTimelineEntries,
    buildHistoryGlance: buildHistoryGlance,
    officialNoteFor: officialNoteFor,
    setOfficialNote: setOfficialNote,
    setPolicyStatus: setPolicyStatus
  };
});
