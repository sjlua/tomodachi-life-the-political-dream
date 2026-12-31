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
    recentPreferenceFlow: recentPreferenceFlow
  };
});
