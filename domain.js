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

  function setGeneratedVotes(state, item, votes, source, now) {
    var ids = [];
    (state.islanders || []).forEach(function (person) {
      if (person.id && ids.indexOf(person.id) === -1) ids.push(person.id);
    });
    item.votes = votes;
    if (ids.length) {
      item.electorateSnapshot = {
        voterIds: ids, size: ids.length,
        capturedAt: typeof now === 'number' && isFinite(now) && now > 0
          ? now : Date.now(),
        source: ['generated', 'manual', 'counted', 'derived']
          .indexOf(source) !== -1 ? source : 'generated'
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

  function regenerateUncountedAutoReferendumVotes(state, now) {
    ((state && state.referendums) || []).forEach(function (ref) {
      if (ref.countedAt || ref.result || ref.voteMode === 'manual') return;
      setGeneratedVotes(state, ref, generateReferendumBallots({
        referendum: ref,
        voters: state.islanders,
        partyForIslander: function (id) {
          return partyForIslander(state, id);
        }
      }), 'generated', now);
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


  /* ---------- Conducting polls (shared by main and beta) ----------
     A poll samples 10 to 70 percent of the electorate and
     appends one snapshot record. That append is the only
     state change: real votes, results, offices and history
     are untouched. The snapshot carries the role each party
     used in this election, party shares, the final two,
     hypothetical pairings and the compact preference-flow
     matrix, exactly as main has always recorded them, so a
     poll conducted in beta reads identically everywhere. */

  function pollShareValue(part, total) {
    return total ? part / total * 100 : 0;
  }

  function pollDisplayName(state, person) {
    if (!person) return '';
    var count = 0;
    (state.islanders || []).forEach(function (other) {
      if (other.name === person.name) count += 1;
    });
    return count > 1 && person.type
      ? person.name + ' \u00b7 ' + person.type : person.name;
  }

  function pollableItems(state) {
    var items = [];
    if (!state) return items;
    (state.elections || []).slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }).forEach(function (election) {
      if (election.countedAt || election.winnerName ||
          election.formation) return;
      var ids = candidateIds(election);
      var ready = ids.length >= 2 && state.islanders.length > 0;
      items.push({
        kind: core.isCabinetElection(election) ? 'cabinet' : 'office',
        id: election.id, name: election.name,
        sub: (core.isCabinetElection(election)
          ? 'President and government' : 'Single office') +
          ' \u00b7 ' + ids.length +
          (ids.length === 1 ? ' candidate' : ' candidates'),
        ready: ready,
        reason: ready ? '' : (state.islanders.length === 0
          ? 'Add at least one islander before polling.'
          : 'Add at least two candidates before polling.')
      });
    });
    (state.referendums || []).slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }).forEach(function (ref) {
      if (ref.countedAt || ref.result) return;
      items.push({
        kind: 'referendum', id: ref.id, name: ref.question,
        sub: 'Referendum',
        ready: state.islanders.length > 0,
        reason: state.islanders.length > 0 ? ''
          : 'Add at least one islander before polling.'
      });
    });
    return items;
  }

  function pollIndependentColourValue(record, candidateId, colour) {
    if (record && typeof record.independentIdentityAuto === 'boolean' &&
        colour) return colour;
    return independentColourValue(candidateId, colour);
  }

  function aggregatePollPartyShares(candidateRows, total) {
    var byKey = {};
    var order = [];
    candidateRows.forEach(function (row) {
      var key = row.partyKey || row.partyId ||
        ('independent:' + row.candidateId);
      if (!byKey[key]) {
        var independent = !row.partyId &&
          (row.isIndependent || !row.partyName ||
            row.partyName === 'Independent');
        byKey[key] = {
          partyKey: key,
          partyId: row.partyId || '',
          partyName: row.partyName || 'Independent',
          candidateId: row.candidateId || '',
          candidateName: row.candidateName || '',
          roleKind: row.roleKind || '',
          roleCandidateId: row.roleCandidateId || '',
          roleCandidateName: row.roleCandidateName || '',
          roleFallback: row.roleFallback === true,
          isIndependent: independent,
          colour: independent
            ? pollIndependentColourValue(row, row.candidateId || key,
                row.colour)
            : (row.colour || DEFAULT_PARTY_COLOURS[0]),
          logoId: Number.isInteger(row.logoId) ? row.logoId : null,
          firstPrefs: 0,
          share: 0
        };
        if (independent &&
            typeof row.independentIdentityAuto === 'boolean') {
          byKey[key].independentIdentityAuto =
            row.independentIdentityAuto;
        }
        order.push(key);
      }
      byKey[key].firstPrefs += row.firstPrefs || 0;
    });
    return order.map(function (key) {
      byKey[key].share = pollShareValue(byKey[key].firstPrefs, total);
      return byKey[key];
    }).sort(function (a, b) {
      return b.share - a.share ||
        pollingPartyDisplayName(null, a, null).localeCompare(
          pollingPartyDisplayName(null, b, null));
    });
  }

  function pollSnapshotRow(row, firstPrefs, share) {
    var clean = {
      partyKey: row.partyKey,
      partyId: row.partyId,
      partyName: row.partyName,
      candidateId: row.candidateId,
      candidateName: row.candidateName,
      roleKind: row.roleKind || '',
      roleCandidateId: row.roleCandidateId || '',
      roleCandidateName: row.roleCandidateName || '',
      roleFallback: row.roleFallback === true,
      isIndependent: row.isIndependent,
      colour: row.colour,
      logoId: row.logoId,
      firstPrefs: firstPrefs,
      share: share
    };
    if (typeof row.independentIdentityAuto === 'boolean') {
      clean.independentIdentityAuto = row.independentIdentityAuto;
    }
    return clean;
  }

  function pollTcpShares(count, candidateRows) {
    var finalists = null;
    var counts = null;
    if (count && count.tcp && Array.isArray(count.tcp.candidates) &&
        count.tcp.candidates.length === 2) {
      finalists = count.tcp.candidates;
      counts = count.tcp.counts || {};
    } else if (count && count.tie && count.tie.final &&
        Array.isArray(count.tie.candidates) &&
        count.tie.candidates.length === 2) {
      finalists = count.tie.candidates;
      counts = count.tie.counts || {};
    }
    if (!finalists) return [];
    var total = finalists.reduce(function (sum, id) {
      return sum + (Number(counts[id]) || 0);
    }, 0);
    if (!total) return [];
    return finalists.map(function (id) {
      var row = null;
      candidateRows.forEach(function (candidate) {
        if (candidate.candidateId === id) row = candidate;
      });
      if (!row) return null;
      return pollSnapshotRow(row, Number(counts[id]) || 0,
        pollShareValue(Number(counts[id]) || 0, total));
    }).filter(function (row) { return !!row; });
  }

  function pollHypotheticalTcp(ballots, ids, candidateRows, count) {
    if (!candidateRows || candidateRows.length < 3) return [];
    var ranked = candidateRows.slice().sort(function (a, b) {
      return b.firstPrefs - a.firstPrefs ||
        pollingPartyDisplayName(null, a, null).localeCompare(
          pollingPartyDisplayName(null, b, null));
    });
    var pool = ranked.slice(0, 5);
    var actualIds = [];
    if (count && count.tcp && Array.isArray(count.tcp.candidates)) {
      actualIds = count.tcp.candidates.slice();
    } else if (count && count.tie && count.tie.final &&
        Array.isArray(count.tie.candidates)) {
      actualIds = count.tie.candidates.slice();
    }
    actualIds.forEach(function (id) {
      var row = null;
      candidateRows.forEach(function (candidate) {
        if (candidate.candidateId === id) row = candidate;
      });
      if (row && pool.indexOf(row) === -1) pool.push(row);
    });
    function pairKey(a, b) { return [a, b].sort().join('|'); }
    var actualKey = actualIds.length === 2
      ? pairKey(actualIds[0], actualIds[1]) : '';
    var pairs = [];
    for (var i = 0; i < pool.length; i++) {
      for (var j = i + 1; j < pool.length; j++) {
        var left = pool[i], right = pool[j];
        if (pairKey(left.candidateId, right.candidateId) ===
            actualKey) continue;
        var result = core.hypotheticalTcp(ballots, ids,
          [left.candidateId, right.candidateId]);
        if (!result.total) continue;
        function pairRow(row) {
          var clean = pollSnapshotRow(row, row.firstPrefs,
            result.shares[row.candidateId] || 0);
          clean.votes = result.counts[row.candidateId] || 0;
          return clean;
        }
        pairs.push({
          rows: [pairRow(left), pairRow(right)],
          exhausted: result.exhausted,
          informal: result.informal,
          total: result.total,
          combinedFirstPrefs: left.firstPrefs + right.firstPrefs,
          margin: Math.abs(result.shares[left.candidateId] -
            result.shares[right.candidateId])
        });
      }
    }
    return pairs.sort(function (a, b) {
      return b.combinedFirstPrefs - a.combinedFirstPrefs ||
        a.margin - b.margin;
    }).slice(0, 10).map(function (pair) {
      return {
        rows: pair.rows,
        exhausted: pair.exhausted,
        informal: pair.informal,
        total: pair.total
      };
    });
  }

  function pollPreferenceFlow(ballots, candidateRows, partyShares) {
    var grouped = pollFlowGroups(partyShares);
    var indexByCandidate = {};
    (candidateRows || []).forEach(function (row) {
      var key = pollRowIsIndependent(row)
        ? 'independents:all' : (row.partyKey || row.partyId);
      indexByCandidate[row.candidateId] = grouped.indexByKey[key];
    });
    var matrix = {};
    (ballots || []).forEach(function (ballot) {
      if (!Array.isArray(ballot) || !ballot.length) return;
      var sequence = [];
      ballot.forEach(function (candidateId) {
        var index = indexByCandidate[candidateId];
        if (index !== undefined &&
            sequence[sequence.length - 1] !== index) {
          sequence.push(index);
        }
      });
      if (sequence.length < 2) return;
      var source = String(sequence[0]);
      var target = String(sequence[1]);
      if (!matrix[source]) matrix[source] = {};
      matrix[source][target] = (matrix[source][target] || 0) + 1;
    });
    return matrix;
  }

  function conductPoll(state, options, makeId) {
    options = options || {};
    if (!state || !Array.isArray(state.islanders)) {
      return { error: 'No island state to poll.' };
    }
    syncAllElectionsFromManagedParties(state);
    var item = null;
    pollableItems(state).forEach(function (candidate) {
      if (candidate.kind === options.kind &&
          candidate.id === options.itemId && candidate.ready) {
        item = candidate;
      }
    });
    if (!item) return { error: 'That vote cannot be polled.' };
    var percent = Math.max(10, Math.min(70,
      Math.round((Number(options.percent) || 30) / 10) * 10));
    var random = typeof options.random === 'function'
      ? options.random : Math.random;
    var conductedAt = typeof options.now === 'number' &&
      isFinite(options.now) && options.now > 0
      ? options.now : Date.now();
    var id = typeof makeId === 'function' ? makeId('poll')
      : 'poll-' + conductedAt;
    var record;
    if (item.kind === 'office' || item.kind === 'cabinet') {
      var election = electionInState(state, item.id);
      var sample = core.sampleWithoutReplacement(state.islanders,
        core.pollSampleSize(state.islanders.length, percent), random);
      var sittingPresidentId = null;
      if (core.isCabinetElection(election)) {
        var sitting = core.currentGovernment(state);
        if (sitting && sitting.electionId !== election.id &&
            sitting.president.holder) {
          sittingPresidentId = sitting.president.holder.holderId;
        }
      }
      var votes = generateElectionBallots({
        election: election,
        voters: sample,
        islanders: state.islanders,
        sittingPresidentId: sittingPresidentId,
        likeabilityForSlot: slotLikeabilityInfo
      });
      var ids = candidateIds(election);
      var ballots = sample.map(function (voter) {
        return votes[voter.id];
      }).filter(function (ballot) { return !!ballot; });
      var firstPrefs = {};
      ids.forEach(function (candidateId) {
        firstPrefs[candidateId] = 0;
      });
      ballots.forEach(function (ballot) {
        if (ballot.length && firstPrefs[ballot[0]] !== undefined) {
          firstPrefs[ballot[0]] += 1;
        }
      });
      var count = core.countPreferential(ballots, ids, {}, null, {
        eliminationTieByLot: true, randomFn: random
      });
      var candidateRows = ids.map(function (candidateId) {
        var person = islanderInState(state, candidateId);
        var slot = null;
        (election.parties || []).forEach(function (party) {
          if (party.leaderId === candidateId) slot = party;
        });
        var slotPartyId = slot
          ? (slot.partyId || slot.deletedPartyId || '') : '';
        var independent = core.isIndependentSlot(slot);
        var mayoralPoll = electionPolicyKind(election) === 'mayoral';
        var pollLeaderId = slot ? slotPartyLeaderId(slot) : '';
        var pollDeputyId = slot ? slotPartyDeputyLeaderId(slot) : '';
        var roleKind = independent ? 'independent'
          : (mayoralPoll && pollDeputyId ? 'deputy'
            : (pollLeaderId ? 'leader' : ''));
        var roleCandidateId = independent ? candidateId
          : (roleKind === 'deputy' ? pollDeputyId
            : (roleKind === 'leader' ? pollLeaderId : ''));
        var rolePerson = roleCandidateId
          ? islanderInState(state, roleCandidateId) : null;
        var namedParty = !!(slot && !independent && slot.name &&
          slot.name !== 'Independent');
        var row = {
          candidateId: candidateId,
          candidateName: person ? pollDisplayName(state, person)
            : (recordedCandidateName(election, candidateId) ||
              candidateId),
          roleKind: roleKind,
          roleCandidateId: roleCandidateId,
          roleCandidateName: rolePerson
            ? pollDisplayName(state, rolePerson)
            : (roleCandidateId === candidateId && person
              ? pollDisplayName(state, person) : ''),
          roleFallback: !independent && mayoralPoll &&
            !pollDeputyId && !!pollLeaderId,
          partyId: slotPartyId,
          partyKey: slotPartyId ||
            (namedParty ? 'named-party:' + candidateId
              : 'independent:' + candidateId),
          partyName: namedParty ? slot.name : 'Independent',
          isIndependent: independent,
          colour: independent
            ? pollIndependentColourValue(slot, candidateId,
                partyColourValue(slot))
            : partyColourValue(slot),
          logoId: slot && Number.isInteger(slot.logoId)
            ? slot.logoId : null,
          firstPrefs: firstPrefs[candidateId] || 0,
          share: pollShareValue(firstPrefs[candidateId] || 0,
            sample.length)
        };
        if (independent && slot &&
            typeof slot.independentIdentityAuto === 'boolean') {
          row.independentIdentityAuto = slot.independentIdentityAuto;
        }
        return row;
      });
      var winnerRow = null;
      candidateRows.forEach(function (row) {
        if (row.candidateId === count.winner) winnerRow = row;
      });
      var partyShareRows = aggregatePollPartyShares(
        candidateRows, sample.length);
      record = {
        id: id, conductedAt: conductedAt, kind: item.kind,
        itemId: item.id, itemName: item.name,
        winnerTitle: election.winnerTitle || '',
        percent: percent,
        sampleSize: sample.length,
        electorateSize: state.islanders.length,
        manual: election.voteMode === 'manual',
        outcomeText: winnerRow
          ? (item.kind === 'cabinet'
            ? 'Projected ' + leaderTitleOf(election) + ': '
            : 'Projected winner: ') +
            (pollingPartyDisplayName(state, winnerRow, null)
                .indexOf('Independent (') === 0
              ? pollingPartyDisplayName(state, winnerRow, null)
              : winnerRow.candidateName + ' (' +
                pollingPartyDisplayName(state, winnerRow, null) +
                ')') + '.'
          : 'Too close to call.',
        projectedWinnerId: winnerRow ? winnerRow.candidateId : null,
        projectedWinnerName: winnerRow ? winnerRow.candidateName : '',
        projectedWinnerPartyName: winnerRow
          ? pollingPartyDisplayName(state, winnerRow, null) : '',
        candidates: candidateRows,
        partyShares: partyShareRows,
        tcpShares: pollTcpShares(count, candidateRows),
        hypotheticalTcp: pollHypotheticalTcp(ballots, ids,
          candidateRows, count),
        preferenceFlow: pollPreferenceFlow(ballots, candidateRows,
          partyShareRows),
        yes: 0, no: 0, yesShare: 0, noShare: 0
      };
    } else {
      var ref = referendumInState(state, item.id);
      var refSample = core.sampleWithoutReplacement(state.islanders,
        core.pollSampleSize(state.islanders.length, percent), random);
      var refVotes = generateReferendumBallots({
        referendum: ref,
        voters: refSample,
        partyForIslander: function (personId) {
          return partyForIslander(state, personId);
        },
        random: random
      });
      var yes = 0, no = 0;
      refSample.forEach(function (voter) {
        if (refVotes[voter.id] === 'yes') yes += 1;
        else if (refVotes[voter.id] === 'no') no += 1;
      });
      record = {
        id: id, conductedAt: conductedAt, kind: 'referendum',
        itemId: item.id, itemName: item.name, percent: percent,
        sampleSize: refSample.length,
        electorateSize: state.islanders.length,
        manual: ref.voteMode === 'manual',
        outcomeText: yes > no ? 'Projected outcome: Yes.'
          : (no > yes ? 'Projected outcome: No.'
            : 'Sample tied. No projected outcome.'),
        projectedWinnerId: null, projectedWinnerName: '',
        projectedWinnerPartyName: '',
        candidates: [], partyShares: [], tcpShares: [],
        hypotheticalTcp: [], preferenceFlow: {},
        yes: yes, no: no,
        yesShare: pollShareValue(yes, yes + no),
        noShare: pollShareValue(no, yes + no)
      };
    }
    if (!Array.isArray(state.polls)) state.polls = [];
    state.polls.push(record);
    return { poll: record };
  }

  /* Delete saved polls at the three granularities main
     offers: one poll, every poll of one vote, or all of
     them. Only the poll records go; nothing else changes. */
  function deletePolls(state, options) {
    options = options || {};
    if (!state || !Array.isArray(state.polls)) {
      return { error: 'No saved polls to delete.' };
    }
    var before = state.polls.length;
    if (options.all) {
      state.polls = [];
    } else if (options.pollId) {
      state.polls = state.polls.filter(function (poll) {
        return poll.id !== options.pollId;
      });
    } else if (options.itemId) {
      state.polls = state.polls.filter(function (poll) {
        return !(poll.itemId === options.itemId &&
          (!options.kind || poll.kind === options.kind));
      });
    } else {
      return { error: 'Choose which polls to delete.' };
    }
    var removed = before - state.polls.length;
    if (!removed) {
      return { error: 'That saved poll could not be found.' };
    }
    return { removed: removed };
  }

  /* ---------- Polling desk (shared by main and beta) ----------
     Pure derivations over saved poll snapshots only. Nothing
     here conducts a poll, derives a share the snapshot did
     not record, or rewrites a snapshot from the party or
     election as they stand now: names, colours, logos and
     roles are read as polled. The one live lookup is the
     polled item's current name (a renamed vote shows its
     current name; a deleted vote keeps its snapshot name)
     and, for older independent rows with no recorded name,
     the resident's current name. Main renders these records
     in the tool and beta renders them as the MNN polling
     desk, so the two cannot disagree. */

  function pollingText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function pollingNumber(value) {
    var number = Number(value);
    return isFinite(number) ? number : 0;
  }

  function pollingShareLabel(share) {
    var rounded = Math.round(pollingNumber(share) * 10) / 10;
    return (rounded % 1 === 0 ? String(Math.round(rounded))
      : rounded.toFixed(1)) + '%';
  }

  /* Exact recorded share, always one decimal place. */
  function pollingShareExactLabel(share) {
    return (Math.round(pollingNumber(share) * 10) / 10)
      .toFixed(1) + '%';
  }

  function pollingPointsLabel(points) {
    var rounded = Math.round(Math.abs(pollingNumber(points)) * 10) / 10;
    return (rounded % 1 === 0 ? String(Math.round(rounded))
      : rounded.toFixed(1)) + (rounded === 1 ? ' point' : ' points');
  }

  function pollingKindLabel(kind, convertedFromSeats) {
    if (kind === 'cabinet') {
      return convertedFromSeats
        ? 'President and government election, converted from seat election'
        : 'President and government election';
    }
    if (kind === 'referendum') return 'Referendum';
    return 'Single-office election';
  }

  function pollingIndependentCandidateId(row) {
    if (!row) return '';
    if (row.candidateId) return row.candidateId;
    if (typeof row.partyKey === 'string' &&
        row.partyKey.indexOf('independent:') === 0) {
      return row.partyKey.slice('independent:'.length);
    }
    return '';
  }

  function pollingCandidateNameInPoll(poll, candidateId) {
    if (!poll || !candidateId) return '';
    var found = '';
    (poll.candidates || []).forEach(function (candidate) {
      if (candidate.candidateId === candidateId &&
          candidate.candidateName) {
        found = candidate.candidateName;
      }
    });
    if (!found && poll.projectedWinnerId === candidateId &&
        poll.projectedWinnerName) {
      found = poll.projectedWinnerName;
    }
    return found;
  }

  /* A specific independent is always named, as Independent
     (Name), never a bare Independent and never a raw id. */
  function pollingPartyDisplayName(state, row, poll) {
    if (!row) return 'Independent';
    if (!pollRowIsIndependent(row)) {
      return pollingText(row.partyName) || 'Unnamed party';
    }
    var candidateId = pollingIndependentCandidateId(row);
    var name = pollingText(row.candidateName) ||
      pollingCandidateNameInPoll(poll, candidateId) ||
      historyDisplayNameForId(state, candidateId);
    return historyIndependentDisplayName(name);
  }

  /* A party renamed between the two polls being compared
     keeps both recorded names in the current label, so the
     movement chip is not read against an unfamiliar name.
     Independents stay Independent (Name), with no nested
     former-name brackets. */
  function pollingFormerNameLabel(currentName, previousName,
      isIndependent) {
    var current = pollingText(currentName);
    var previous = pollingText(previousName);
    if (!current || !previous || isIndependent ||
        current.toLocaleLowerCase() ===
          previous.toLocaleLowerCase()) {
      return current || previous;
    }
    return current + ' (formerly ' + previous + ')';
  }

  function pollingProjectedWinnerLabel(poll) {
    if (!poll) return '';
    var partyName = pollingText(poll.projectedWinnerPartyName);
    if (partyName && partyName !== 'Independent') return partyName;
    if (pollingText(poll.projectedWinnerName)) {
      return historyIndependentDisplayName(poll.projectedWinnerName);
    }
    return partyName;
  }

  function pollingFirstPreferenceLeaderRow(poll) {
    var best = null;
    ((poll && poll.partyShares) || []).forEach(function (row) {
      if (!best || pollingNumber(row.share) >
          pollingNumber(best.share)) best = row;
    });
    return best;
  }

  function pollingLeadingText(state, poll) {
    if (!poll) return '';
    if (poll.kind === 'referendum') {
      var yes = pollingNumber(poll.yesShare);
      var no = pollingNumber(poll.noShare);
      if (yes === no) return 'Tied ' + pollingShareLabel(yes);
      return 'Projected outcome: ' + (yes > no ? 'Yes ' : 'No ') +
        pollingShareLabel(Math.max(yes, no));
    }
    if (poll.kind === 'cabinet' && !poll.projectedWinnerId) {
      var best = pollingFirstPreferenceLeaderRow(poll);
      return best
        ? 'First-preference leader: ' +
          pollingPartyDisplayName(state, best, poll)
        : 'No projection';
    }
    var projected = pollingProjectedWinnerLabel(poll);
    return projected ? 'Projected winner: ' + projected
      : 'Too close to call';
  }

  /* The person a lean card names for a party, as polled.
     Snapshot polls record the one party role that election
     uses (Deputy Leader for a mayoral poll, Leader otherwise,
     with the Leader as fallback when there is no Deputy
     Leader), so later role changes do not rewrite the card,
     and an explicit candidate who is not the role person is
     named separately. A snapshot poll with no role person
     recorded that absence. Older polls recorded only the
     standing candidate, shown plainly as Candidate; the
     current Leader or Deputy Leader is never derived.
     Independents have no party role and get no row. */
  function pollingLeanRoleInfo(row, poll) {
    if (!row || pollRowIsIndependent(row)) return null;
    var candidateId = row.candidateId || '';
    var candidateName = pollingText(row.candidateName);
    function info(id, name, roleLabel, note) {
      return {
        id: id || '', name: name || '', roleLabel: roleLabel,
        note: note || '',
        explicitName: candidateName && candidateId !== (id || '')
          ? candidateName : ''
      };
    }
    if (row.roleKind === 'leader' || row.roleKind === 'deputy') {
      return info(row.roleCandidateId,
        pollingText(row.roleCandidateName) ||
          (row.roleCandidateId === candidateId ? candidateName : ''),
        row.roleKind === 'deputy' ? 'Deputy Leader' : 'Leader',
        row.roleFallback ? 'No Deputy Leader yet' : '');
    }
    if (poll && poll.winnerTitle) {
      var title = String(poll.winnerTitle).trim()
        .replace(/\s+/g, ' ').toLowerCase();
      var mayoral = title === 'mayor' && poll.kind !== 'cabinet';
      return info('', '', mayoral
        ? 'No Deputy Leader yet' : 'No Leader yet', '');
    }
    if (candidateName) return info(candidateId, candidateName,
      'Candidate', '');
    return info('', '', 'Candidate not recorded', '');
  }

  /* Change since the comparison point. A missing comparison
     is a first recording, or a new final two for 2PP, never
     a movement against a different opponent. */
  function pollingChange(currentShare, previousShare, options) {
    var comparison = (options && options.comparison) ||
      'the previous recorded poll';
    if (previousShare === null || previousShare === undefined) {
      return {
        kind: 'new', delta: null,
        label: (options && options.newLabel) || 'First poll',
        ariaLabel: (options && options.newLabel) || 'First poll'
      };
    }
    var delta = pollingNumber(currentShare) -
      pollingNumber(previousShare);
    if (Math.abs(delta) < 0.05) {
      return { kind: 'steady', delta: delta, label: 'Steady',
        ariaLabel: 'Unchanged since ' + comparison };
    }
    var points = pollingPointsLabel(delta)
      .replace(' points', '').replace(' point', '');
    return {
      kind: delta > 0 ? 'up' : 'down', delta: delta,
      label: (delta > 0 ? '+' : '-') + points + ' pts',
      ariaLabel: (delta > 0 ? 'Up ' : 'Down ') +
        pollingPointsLabel(delta) + ' since ' + comparison
    };
  }

  function pollingRowKey(row) {
    return (row && (row.partyKey || row.partyId)) ||
      ('independent:' + pollingIndependentCandidateId(row));
  }

  function pollingRowModel(state, row, poll) {
    return {
      key: pollingRowKey(row),
      name: pollingPartyDisplayName(state, row, poll),
      colour: pollingText(row && row.colour) || '#0f766e',
      logoId: row && Number.isInteger(row.logoId) ? row.logoId : null,
      isIndependent: pollRowIsIndependent(row),
      candidateId: (row && row.candidateId) || '',
      candidateName: pollingText(row && row.candidateName),
      share: pollingNumber(row && row.share),
      shareLabel: pollingShareLabel(row && row.share),
      shareExactLabel: pollingShareExactLabel(row && row.share),
      firstPrefs: pollingNumber(row && row.firstPrefs)
    };
  }

  /* One group per polled vote, polls chronological inside it.
     Groups arrive latest poll first; the picker order puts
     elections above referendums, each latest first, while the
     default selection stays the most recent poll overall. */
  function pollingGroups(state) {
    var chronological = ((state && state.polls) || []).slice()
      .map(function (poll, index) {
        return { poll: poll, index: index };
      }).sort(function (a, b) {
        return pollingNumber(a.poll.conductedAt) -
          pollingNumber(b.poll.conductedAt) || a.index - b.index;
      }).map(function (entry) { return entry.poll; });
    var byKey = {};
    var order = [];
    chronological.forEach(function (poll) {
      var key = poll.kind + ':' + poll.itemId;
      if (!byKey[key]) {
        byKey[key] = {
          key: key, kind: poll.kind, itemId: poll.itemId,
          itemName: pollingText(poll.itemName) || 'Unnamed vote',
          convertedFromSeats: false, itemDeleted: false, polls: []
        };
        order.push(key);
      }
      var group = byKey[key];
      group.itemName = pollingText(poll.itemName) || group.itemName;
      group.convertedFromSeats = poll.convertedFromSeats === true;
      var election = poll.kind === 'referendum' ? null
        : historyElectionById(state, poll.itemId);
      var ref = poll.kind === 'referendum'
        ? ((state && state.referendums) || []).filter(
            function (entry) { return entry.id === poll.itemId; })[0]
        : null;
      if (election && pollingText(election.name)) {
        group.itemName = election.name;
      }
      if (ref && pollingText(ref.question)) {
        group.itemName = ref.question;
      }
      group.itemDeleted = !election && !ref;
      group.polls.push(poll);
    });
    var groups = order.map(function (key) {
      var group = byKey[key];
      var latest = group.polls[group.polls.length - 1];
      group.pollCount = group.polls.length;
      group.latestAt = pollingNumber(latest && latest.conductedAt);
      group.kindLabel = pollingKindLabel(group.kind,
        group.convertedFromSeats);
      return group;
    }).sort(function (a, b) { return b.latestAt - a.latestAt; });
    return {
      groups: groups,
      pickerGroups: groups.filter(function (group) {
        return group.kind !== 'referendum';
      }).concat(groups.filter(function (group) {
        return group.kind === 'referendum';
      })),
      totalPolls: chronological.length,
      latestAt: groups.length ? groups[0].latestAt : null
    };
  }

  /* Series for one vote: one line per party, or Yes and No.
     A party absent from a poll has no point there, so lines
     break across the gap instead of implying a share. The
     current set is the latest poll for first preferences and
     the latest final two for 2PP; earlier parties keep their
     line and last recorded share, muted, outside the current
     set. A 2PP change compares only with the previous poll
     where the same two parties made the final two. */
  function pollingSeries(state, group, field) {
    var polls = group.polls;
    if (group.kind === 'referendum') {
      return [
        { key: 'yes', name: 'Yes', colour: '#0b6e00', logoId: null,
          isIndependent: true },
        { key: 'no', name: 'No', colour: '#b3261e', logoId: null,
          isIndependent: true }
      ].map(function (side) {
        var points = polls.map(function (poll, index) {
          var share = pollingNumber(
            side.key === 'yes' ? poll.yesShare : poll.noShare);
          return {
            index: index, share: share,
            shareLabel: pollingShareLabel(share),
            shareExactLabel: pollingShareExactLabel(share),
            name: side.name, candidateName: '',
            colour: side.colour, conductedAt: poll.conductedAt,
            sampleSize: poll.sampleSize,
            electorateSize: poll.electorateSize,
            percent: poll.percent, pairKeys: ['no', 'yes']
          };
        });
        var latest = points[points.length - 1] || null;
        var previous = points[points.length - 2] || null;
        side.points = points;
        side.latestPoint = latest;
        side.current = !!latest;
        side.change = latest ? pollingChange(latest.share,
          previous ? previous.share : null) : null;
        return side;
      });
    }
    var shareField = field === 'tcpShares' ? 'tcpShares'
      : 'partyShares';
    var isTcp = shareField === 'tcpShares';
    var latestRelevant = null;
    polls.forEach(function (poll) {
      if ((poll[shareField] || []).length) latestRelevant = poll;
    });
    if (isTcp) {
      latestRelevant = null;
      polls.forEach(function (poll) {
        if ((poll.tcpShares || []).length === 2) {
          latestRelevant = poll;
        }
      });
    } else {
      latestRelevant = polls[polls.length - 1] || null;
    }
    var keys = [];
    polls.forEach(function (poll) {
      (poll[shareField] || []).forEach(function (row) {
        var key = pollingRowKey(row);
        if (keys.indexOf(key) === -1) keys.push(key);
      });
    });
    return keys.map(function (key) {
      var points = [];
      var latestRow = null;
      var latestPoll = null;
      polls.forEach(function (poll, index) {
        var row = null;
        (poll[shareField] || []).forEach(function (candidate) {
          if (pollingRowKey(candidate) === key) row = candidate;
        });
        if (!row) return;
        latestRow = row;
        latestPoll = poll;
        var model = pollingRowModel(state, row, poll);
        points.push({
          index: index, share: model.share,
          shareLabel: model.shareLabel,
          shareExactLabel: model.shareExactLabel,
          name: model.name, candidateName: model.candidateName,
          isIndependent: model.isIndependent,
          colour: model.colour, conductedAt: poll.conductedAt,
          sampleSize: poll.sampleSize,
          electorateSize: poll.electorateSize,
          percent: poll.percent,
          pairKeys: (poll[shareField] || []).map(pollingRowKey).sort()
        });
      });
      var latestModel = pollingRowModel(state, latestRow, latestPoll);
      var latest = points[points.length - 1] || null;
      var current = !!latestPoll && latestPoll === latestRelevant;
      var previous = null;
      if (latest) {
        for (var i = points.length - 2; i >= 0; i--) {
          if (!isTcp || points[i].pairKeys.join('|') ===
              latest.pairKeys.join('|')) {
            previous = points[i];
            break;
          }
        }
      }
      return {
        key: key,
        name: current && previous
          ? pollingFormerNameLabel(latestModel.name,
              previous.name, latestModel.isIndependent)
          : latestModel.name,
        colour: latestModel.colour, logoId: latestModel.logoId,
        isIndependent: latestModel.isIndependent,
        points: points, latestPoint: latest, current: current,
        change: latest ? pollingChange(latest.share,
          previous ? previous.share : null, isTcp ? {
            newLabel: points.length > 1
              ? 'New final two' : 'First final two',
            comparison: 'the previous poll with the same final two'
          } : null) : null
      };
    }).sort(function (a, b) {
      var aShare = a.latestPoint ? a.latestPoint.share : 0;
      var bShare = b.latestPoint ? b.latestPoint.share : 0;
      return bShare - aShare || a.name.localeCompare(b.name);
    });
  }

  /* Latest lean: current cards only from the latest poll.
     A party missing from it moves to the historical list
     with its last recorded share and date, so old shares
     never sit beside current ones as if they added to 100. */
  function pollingLean(state, group) {
    var polls = group.polls;
    var latestPoll = polls[polls.length - 1] || null;
    if (group.kind === 'referendum') {
      var previousPoll = polls[polls.length - 2] || null;
      return {
        current: [
          { key: 'yes', name: 'Yes', colour: '#0b6e00',
            logoId: null, isIndependent: true, role: null,
            share: pollingNumber(latestPoll && latestPoll.yesShare),
            previousShare: previousPoll
              ? pollingNumber(previousPoll.yesShare) : null },
          { key: 'no', name: 'No', colour: '#b3261e',
            logoId: null, isIndependent: true, role: null,
            share: pollingNumber(latestPoll && latestPoll.noShare),
            previousShare: previousPoll
              ? pollingNumber(previousPoll.noShare) : null }
        ].map(function (side) {
          side.shareLabel = pollingShareLabel(side.share);
          side.change = pollingChange(side.share, side.previousShare);
          delete side.previousShare;
          return side;
        }),
        historical: []
      };
    }
    var entriesByKey = {};
    polls.forEach(function (poll) {
      (poll.partyShares || []).forEach(function (row) {
        var key = pollingRowKey(row);
        if (!entriesByKey[key]) entriesByKey[key] = [];
        entriesByKey[key].push({ poll: poll, row: row });
      });
    });
    var current = [];
    var historical = [];
    Object.keys(entriesByKey).forEach(function (key) {
      var entries = entriesByKey[key];
      var latest = entries[entries.length - 1];
      var previous = entries[entries.length - 2] || null;
      var model = pollingRowModel(state, latest.row, latest.poll);
      if (latest.poll === latestPoll && previous) {
        model.name = pollingFormerNameLabel(model.name,
          pollingPartyDisplayName(state, previous.row,
            previous.poll),
          model.isIndependent);
      }
      model.role = pollingLeanRoleInfo(latest.row, latest.poll);
      model.change = pollingChange(model.share,
        previous ? pollingNumber(previous.row.share) : null);
      model.lastAt = latest.poll.conductedAt;
      if (latest.poll === latestPoll) current.push(model);
      else historical.push(model);
    });
    function byShare(a, b) {
      return b.share - a.share || a.name.localeCompare(b.name);
    }
    current.sort(byShare);
    historical.sort(byShare);
    return { current: current, historical: historical };
  }

  function pollingPairModel(state, rows, poll, label, pair) {
    var sorted = (rows || []).map(function (row) {
      return pollingRowModel(state, row, poll);
    }).sort(function (a, b) {
      return b.share - a.share || a.name.localeCompare(b.name);
    });
    var margin = '';
    if (sorted.length === 2) {
      margin = Math.abs(sorted[0].share - sorted[1].share) < 0.05
        ? 'Tied ' + sorted[0].shareLabel + ' each.'
        : sorted[0].name + ' ahead by ' +
          pollingPointsLabel(sorted[0].share - sorted[1].share) + '.';
      if (pair && (pair.exhausted || pair.informal)) {
        margin += ' ' + pollingNumber(pair.exhausted) +
          ' exhausted, ' + pollingNumber(pair.informal) +
          ' informal excluded.';
      }
    }
    return { label: label, rows: sorted, margin: margin };
  }

  /* Actual final two first, then up to six hypothetical
     pairings recorded from that same poll's sampled ballots.
     Polls saved before pairings were recorded say so plainly;
     nothing is derived from shares alone. */
  function pollingHypothetical(state, group) {
    if (group.kind === 'referendum') return null;
    var latestTcpPoll = null;
    var latestHypoPoll = null;
    group.polls.forEach(function (poll) {
      if ((poll.tcpShares || []).length === 2) latestTcpPoll = poll;
      if ((poll.hypotheticalTcp || []).length) latestHypoPoll = poll;
    });
    var detailPoll = latestHypoPoll || latestTcpPoll;
    if (!detailPoll) {
      return {
        conductedAt: null, sampleSize: null, electorateSize: null,
        actual: null, pairs: [], recordedCount: 0,
        notRecorded: true,
        note: 'Hypothetical pairings were not recorded for ' +
          'these polls, so no pairing is guessed from the shares.'
      };
    }
    var hypothetical = detailPoll.hypotheticalTcp || [];
    return {
      conductedAt: detailPoll.conductedAt,
      sampleSize: detailPoll.sampleSize,
      electorateSize: detailPoll.electorateSize,
      actual: (detailPoll.tcpShares || []).length === 2
        ? pollingPairModel(state, detailPoll.tcpShares,
            detailPoll, 'Actual final two', null)
        : null,
      pairs: hypothetical.slice(0, 6).map(function (pair) {
        return pollingPairModel(state, pair.rows, detailPoll,
          'Hypothetical', pair);
      }),
      recordedCount: hypothetical.length,
      notRecorded: hypothetical.length === 0,
      note: hypothetical.length === 0
        ? 'Other pairings were not recorded for this poll, so ' +
          'no pairing is guessed from these shares.'
        : (hypothetical.length > 6
          ? 'Showing the six pairings with the strongest ' +
            'combined first preferences. ' + hypothetical.length +
            ' pairings were recorded for this poll.'
          : '')
    };
  }

  /* Compact saved list, newest first: outcome, the
     first-preference leader only when it differs, sample. */
  function pollingSaved(state, group) {
    return group.polls.slice().reverse().map(function (poll) {
      var detail = '';
      var colour = null;
      var logoRow = null;
      if (poll.kind === 'referendum') {
        var yes = pollingNumber(poll.yesShare);
        var no = pollingNumber(poll.noShare);
        colour = yes > no ? '#0b6e00'
          : (no > yes ? '#b3261e' : '#8a8f98');
      } else {
        var leader = pollingFirstPreferenceLeaderRow(poll);
        var projected = pollingProjectedWinnerLabel(poll);
        var winnerRow = null;
        (poll.candidates || []).forEach(function (row) {
          if (poll.projectedWinnerId &&
              row.candidateId === poll.projectedWinnerId) {
            winnerRow = row;
          }
        });
        if (!winnerRow && projected) {
          (poll.partyShares || []).forEach(function (row) {
            if (pollingPartyDisplayName(state, row, poll) ===
                projected) winnerRow = row;
          });
        }
        if (projected && leader &&
            pollingPartyDisplayName(state, leader, poll) !== projected) {
          detail = 'First preferences: ' +
            pollingPartyDisplayName(state, leader, poll) + ' ' +
            pollingShareLabel(leader.share);
        }
        var chosen = winnerRow || leader;
        if (chosen) logoRow = pollingRowModel(state, chosen, poll);
      }
      if (poll.convertedFromSeats) {
        detail += (detail ? ' · ' : '') +
          'Converted from seat election';
      }
      return {
        id: poll.id,
        conductedAt: poll.conductedAt,
        percent: poll.percent, sampleSize: poll.sampleSize,
        electorateSize: poll.electorateSize,
        outcome: pollingLeadingText(state, poll),
        detail: detail, colour: colour, logoRow: logoRow
      };
    });
  }

  function pollingFinalCandidateLabel(state, group, election, id) {
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === id) slot = entry;
    });
    var name = '';
    if (id && id === election.winnerId && election.winnerName) {
      name = election.winnerName;
    }
    if (!name && slot && pollingText(slot.candidateName)) {
      name = slot.candidateName;
    }
    if (!name) name = historyDisplayNameForId(state, id);
    if (!name) {
      (group.polls || []).forEach(function (poll) {
        (poll.candidates || []).concat(poll.partyShares || [],
          poll.tcpShares || []).forEach(function (row) {
          if (row.candidateId === id && row.candidateName) {
            name = row.candidateName;
          }
        });
      });
    }
    name = name || 'Former candidate';
    var partyName = historySlotPartyDisplayName(state, slot, name);
    return {
      name: name, partyName: partyName, slot: slot,
      label: partyName.indexOf('Independent (') === 0
        ? partyName : name + ' (' + partyName + ')'
    };
  }

  /* Final result once counted, from the locked snapshots,
     with a link into the counted story. A deleted vote has
     no result record, so nothing is invented from polls. */
  function pollingFinalResult(state, group) {
    if (!group || group.itemDeleted) return null;
    if (group.kind === 'referendum') {
      var ref = ((state && state.referendums) || []).filter(
        function (entry) { return entry.id === group.itemId; })[0];
      if (!ref || !ref.countedAt || !ref.result) return null;
      var yes = pollingNumber(ref.result.yes);
      var no = pollingNumber(ref.result.no);
      var total = yes + no;
      return {
        kind: 'referendum', id: ref.id,
        href: '#/referendum/' + encodeURIComponent(ref.id),
        countedAt: ref.countedAt,
        outcomeLabel: 'Outcome',
        outcome: yes > no ? 'Passed' : 'Did not pass',
        detail: 'Yes ' + yes + (yes === 1 ? ' vote' : ' votes') +
          ' (' + pollingShareLabel(total ? yes / total * 100 : 0) +
          ') · No ' + no + (no === 1 ? ' vote' : ' votes') + ' (' +
          pollingShareLabel(total ? no / total * 100 : 0) + ')' +
          (yes === no ? '. Yes needed more than 50% to pass.' : '.'),
        colour: yes > no ? '#0b6e00' : '#b3261e',
        logoId: null, isIndependent: true
      };
    }
    var election = historyElectionById(state, group.itemId);
    if (!election || !election.countedAt) return null;
    var formation = election.formation || null;
    if (!election.winnerName && !election.winnerId && !formation &&
        !(election.countResult && election.countResult.winner)) {
      return null;
    }
    var winnerId = (election.countResult &&
      election.countResult.winner) || election.winnerId ||
      (formation && formation.presidentId) || '';
    var winner = pollingFinalCandidateLabel(
      state, group, election, winnerId);
    var winnerName = election.winnerName ||
      (formation && formation.presidentName) || winner.name;
    var presidentParty = null;
    if (formation) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) {
          presidentParty = party;
        }
      });
    }
    var partyName = presidentParty
      ? historyPartyDisplayName(state, presidentParty, winnerName)
      : winner.partyName;
    var outcome = winnerName
      ? (partyName.indexOf('Independent (') === 0
          ? partyName : winnerName + ' (' + partyName + ')')
      : '';
    var detail = '';
    var result = election.countResult || null;
    if (result && result.tcp &&
        Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      var runnerId = result.tcp.candidates[0] === winnerId
        ? result.tcp.candidates[1] : result.tcp.candidates[0];
      var runner = pollingFinalCandidateLabel(
        state, group, election, runnerId);
      var winnerVotes = pollingNumber(
        (result.tcp.counts || {})[winnerId]);
      var runnerVotes = pollingNumber(
        (result.tcp.counts || {})[runnerId]);
      var tcpTotal = winnerVotes + runnerVotes;
      detail = 'Two-candidate preferred: ' + outcome + ' ' +
        pollingShareLabel(tcpTotal ? winnerVotes / tcpTotal * 100 : 0) +
        ' (' + winnerVotes + (winnerVotes === 1 ? ' vote' : ' votes') +
        ') to ' + runner.label + ' ' +
        pollingShareLabel(tcpTotal ? runnerVotes / tcpTotal * 100 : 0) +
        ' (' + runnerVotes + (runnerVotes === 1 ? ' vote' : ' votes') +
        ').';
    } else if (result && result.rounds && result.rounds[0]) {
      var firstVotes = pollingNumber(
        (result.rounds[0].counts || {})[winnerId]);
      var formal = pollingNumber(result.formal);
      detail = 'First preferences: ' + firstVotes +
        (firstVotes === 1 ? ' vote' : ' votes') + ' (' +
        pollingShareLabel(formal ? firstVotes / formal * 100 : 0) +
        ' of formal votes).';
    } else if (formation) {
      var governingNames = (formation.governingParties || [])
        .map(function (party) {
          return historyPartyDisplayName(state, party,
            party.key === formation.presidentPartyKey
              ? winnerName : (party.candidateName || ''));
        });
      detail = (governingNames.length
        ? historyJoinNames(governingNames) + ' formed government. '
        : '') + 'Converted from a seat election, so there was ' +
        'no single presidential vote.';
    }
    if (election.resultStale) {
      detail += ' Votes have changed since this result was counted.';
    }
    var colourRecord = presidentParty || winner.slot;
    return {
      kind: 'election', id: election.id,
      href: '#/election/' + encodeURIComponent(election.id),
      countedAt: election.countedAt,
      outcomeLabel: election.kind === 'cabinet'
        ? (pollingText(election.winnerTitle) || 'President')
        : 'Winner',
      outcome: outcome ||
        ((pollingText(election.winnerTitle) || 'Winner') +
          ' to be appointed'),
      detail: detail,
      colour: pollingText(colourRecord && colourRecord.colour) ||
        '#0f766e',
      logoId: colourRecord && Number.isInteger(colourRecord.logoId)
        ? colourRecord.logoId : null,
      isIndependent: !colourRecord ||
        !!colourRecord.isIndependent ||
        partyName.indexOf('Independent (') === 0
    };
  }

  /* One choice list for the whole desk: every uncounted
     vote that can be considered for polling, plus every
     vote with saved polls. Counted and deleted votes stay
     reachable through their history, but cannot be polled
     again. The same key drives conducting, charts, saved
     polls and delete scope, so the desk cannot show one
     vote above another. */
  function pollingDeskChoices(state, grouped) {
    grouped = grouped || pollingGroups(state);
    var byKey = {};
    var choices = [];
    function choiceFor(kind, itemId) {
      var key = kind + ':' + itemId;
      if (!byKey[key]) {
        byKey[key] = {
          key: key, kind: kind, itemId: itemId,
          itemName: 'Unnamed vote',
          kindLabel: pollingKindLabel(kind, false),
          sub: '', status: 'unavailable', ready: false,
          canConduct: false, reason: '', pollCount: 0,
          latestAt: null, createdAt: 0, activityAt: 0,
          itemDeleted: false, convertedFromSeats: false
        };
        choices.push(byKey[key]);
      }
      return byKey[key];
    }
    grouped.groups.forEach(function (group) {
      var choice = choiceFor(group.kind, group.itemId);
      choice.itemName = group.itemName;
      choice.kindLabel = group.kindLabel;
      choice.pollCount = group.pollCount;
      choice.latestAt = group.latestAt;
      choice.itemDeleted = group.itemDeleted;
      choice.convertedFromSeats = group.convertedFromSeats;
      var election = group.kind === 'referendum' ? null
        : historyElectionById(state, group.itemId);
      var ref = group.kind === 'referendum'
        ? ((state && state.referendums) || []).filter(
            function (entry) { return entry.id === group.itemId; })[0]
        : null;
      var item = election || ref;
      choice.createdAt = pollingNumber(item && item.createdAt);
      if (group.itemDeleted) {
        choice.status = 'deleted';
        choice.reason = 'This vote was deleted, so MNN cannot ' +
          'conduct new polls for it.';
      } else if ((election && (election.countedAt ||
          election.winnerName || election.formation)) ||
          (ref && (ref.countedAt || ref.result))) {
        choice.status = 'counted';
        choice.reason = 'This vote has been counted, so MNN ' +
          'cannot conduct new polls for it.';
      }
    });
    pollableItems(state).forEach(function (item) {
      var choice = choiceFor(item.kind, item.id);
      var election = item.kind === 'referendum' ? null
        : historyElectionById(state, item.id);
      var ref = item.kind === 'referendum'
        ? ((state && state.referendums) || []).filter(
            function (entry) { return entry.id === item.id; })[0]
        : null;
      choice.itemName = item.name || choice.itemName;
      choice.kindLabel = pollingKindLabel(item.kind,
        choice.convertedFromSeats);
      choice.sub = item.sub || '';
      choice.ready = item.ready === true;
      choice.canConduct = choice.ready;
      choice.status = choice.ready ? 'ready' : 'not-ready';
      choice.reason = item.reason || '';
      choice.itemDeleted = false;
      choice.createdAt = pollingNumber(
        (election || ref) && (election || ref).createdAt);
    });
    choices.forEach(function (choice) {
      choice.activityAt = Math.max(
        pollingNumber(choice.latestAt), choice.createdAt);
    });
    var pickerChoices = choices.filter(function (choice) {
      return choice.kind !== 'referendum';
    }).concat(choices.filter(function (choice) {
      return choice.kind === 'referendum';
    }));
    function byActivity(a, b) {
      return b.activityAt - a.activityAt ||
        a.itemName.localeCompare(b.itemName);
    }
    pickerChoices = pickerChoices.filter(function (choice) {
      return choice.kind !== 'referendum';
    }).sort(byActivity).concat(pickerChoices.filter(
      function (choice) {
        return choice.kind === 'referendum';
      }).sort(byActivity));
    return { choices: choices, pickerChoices: pickerChoices };
  }

  function pollingDeskChoiceForRoute(state, pollKind, itemId) {
    if (!itemId || (pollKind !== 'election' &&
        pollKind !== 'referendum')) return null;
    var found = null;
    pollingDeskChoices(state).choices.forEach(function (choice) {
      var matches = pollKind === 'referendum'
        ? choice.kind === 'referendum'
        : choice.kind !== 'referendum';
      if (matches && choice.itemId === itemId) found = choice;
    });
    return found;
  }

  /* One composed model for a polling desk screen. The
     selected vote defaults to the most recent poll overall,
     or the first ready vote when nothing has been polled.
     An unknown selection falls back to that default. A
     selected vote with no saved polls still returns its
     choice, with selected history null. */
  function buildPollingDeskModel(state, selectedKey) {
    var grouped = pollingGroups(state);
    var choiceModel = pollingDeskChoices(state, grouped);
    var selectedChoice = null;
    choiceModel.choices.forEach(function (choice) {
      if (choice.key === selectedKey) selectedChoice = choice;
    });
    if (!selectedChoice && grouped.groups.length) {
      choiceModel.choices.forEach(function (choice) {
        if (choice.key === grouped.groups[0].key) {
          selectedChoice = choice;
        }
      });
    }
    if (!selectedChoice) {
      choiceModel.pickerChoices.forEach(function (choice) {
        if (!selectedChoice && choice.ready) {
          selectedChoice = choice;
        }
      });
    }
    if (!selectedChoice) {
      selectedChoice = choiceModel.pickerChoices[0] || null;
    }
    var selectedGroup = null;
    if (selectedChoice) {
      grouped.groups.forEach(function (group) {
        if (group.key === selectedChoice.key) {
          selectedGroup = group;
        }
      });
    }
    var model = {
      totalPolls: grouped.totalPolls,
      latestAt: grouped.latestAt,
      groups: grouped.groups,
      pickerGroups: grouped.pickerGroups,
      choices: choiceModel.choices,
      pickerChoices: choiceModel.pickerChoices,
      selectedChoice: selectedChoice,
      selected: null
    };
    if (!selectedGroup) return model;
    var latestPoll =
      selectedGroup.polls[selectedGroup.polls.length - 1];
    var lean = pollingLean(state, selectedGroup);
    var leaderRow = pollingFirstPreferenceLeaderRow(latestPoll);
    var projected = pollingProjectedWinnerLabel(latestPoll);
    var note;
    if (selectedGroup.kind === 'referendum') {
      note = 'Lines show Yes and No shares. The projected ' +
        'outcome is the side with more sampled votes.';
    } else {
      note = 'Lines show first preferences. The projected winner ' +
        'is decided after preferences are distributed.';
      if (leaderRow && projected &&
          pollingPartyDisplayName(state, leaderRow, latestPoll) !==
            projected) {
        note += ' ' +
          pollingPartyDisplayName(state, leaderRow, latestPoll) +
          ' leads first preferences, but the latest projected ' +
          'winner is ' + projected + '.';
      } else if (projected) {
        note += ' Latest projected winner: ' + projected + '.';
      }
    }
    model.selected = {
      key: selectedGroup.key, kind: selectedGroup.kind,
      itemId: selectedGroup.itemId,
      itemName: selectedGroup.itemName,
      kindLabel: selectedGroup.kindLabel,
      sub: selectedChoice ? selectedChoice.sub : '',
      status: selectedChoice ? selectedChoice.status : 'unavailable',
      ready: !!(selectedChoice && selectedChoice.ready),
      canConduct: !!(selectedChoice && selectedChoice.canConduct),
      reason: selectedChoice ? selectedChoice.reason : '',
      itemDeleted: selectedGroup.itemDeleted,
      convertedFromSeats: selectedGroup.convertedFromSeats,
      pollCount: selectedGroup.pollCount,
      latestAt: selectedGroup.latestAt,
      polls: selectedGroup.polls,
      latestPoll: latestPoll,
      summary: {
        projectedLabel: selectedGroup.kind === 'referendum'
          ? (pollingNumber(latestPoll.yesShare) ===
              pollingNumber(latestPoll.noShare)
              ? 'Tied'
              : (pollingNumber(latestPoll.yesShare) >
                  pollingNumber(latestPoll.noShare) ? 'Yes' : 'No'))
          : (projected || 'Too close to call'),
        firstLeader: leaderRow ? {
          name: pollingPartyDisplayName(state, leaderRow, latestPoll),
          share: pollingNumber(leaderRow.share),
          shareLabel: pollingShareLabel(leaderRow.share)
        } : null,
        yesShare: pollingNumber(latestPoll.yesShare),
        noShare: pollingNumber(latestPoll.noShare),
        note: note
      },
      lean: lean.current,
      historicalLean: lean.historical,
      firstSeries: pollingSeries(state, selectedGroup, 'partyShares'),
      tcpSeries: selectedGroup.kind === 'referendum' ? []
        : pollingSeries(state, selectedGroup, 'tcpShares'),
      tcpPollCount: selectedGroup.polls.filter(function (poll) {
        return (poll.tcpShares || []).length === 2;
      }).length,
      hypothetical: pollingHypothetical(state, selectedGroup),
      saved: pollingSaved(state, selectedGroup),
      finalResult: pollingFinalResult(state, selectedGroup)
    };
    return model;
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
          appointer: appointerForTerm(state, term),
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
          source: term.appointed
            ? 'Appointed'
            : (term.viaTransfer
              ? 'Took office by transfer from ' +
                term.transferredFrom
              : term.electionName),
          appointer: appointerForTerm(state, term),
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

  /* ---------- Phase 5: elections and referendums ----------

     Shared write transitions for the main and beta shells.
     Every transition mutates the supplied state object for the
     caller to persist through its own save path, and returns
     an object describing what changed, or {error} when the
     change is not allowed and nothing was changed. Counted
     elections and referendums are locked snapshots: the only
     ways back are regenerate (which clears the result) and
     delete. Confirmation prompts stay with the caller, exactly
     as in main: setElectionVoteMode, regenerateElectionVotes,
     setReferendumVoteMode and regenerateReferendumVotes do
     the replacing when called, and previewElectionCount plus
     mayoralCountConflicts give the caller the dual-office
     warning text to confirm before a Mayor count is committed. */

  var DEFAULT_CANDIDATE_COUNT = 4;
  var MIN_CANDIDATE_COUNT = 2;
  var PARTY_LOGO_COUNT = 96;
  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];
  var MAYOR_TITLE_KEY = 'mayor';

  function transitionError(message, extra) {
    var result = { error: message };
    Object.keys(extra || {}).forEach(function (key) {
      result[key] = extra[key];
    });
    return result;
  }

  function ensureStateArrays(state) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      return false;
    }
    ['islanders', 'parties', 'elections', 'referendums', 'polls',
      'retirements', 'endedOffices', 'transfers', 'appointments',
      'governmentTransfers', 'governmentRetirements',
      'dissolvedGovernments', 'appointmentStories'].forEach(function (key) {
      if (!Array.isArray(state[key])) state[key] = [];
    });
    if (!state.officialNotes || typeof state.officialNotes !== 'object' ||
        Array.isArray(state.officialNotes)) {
      state.officialNotes = {};
    }
    return true;
  }

  function nowValue(value) {
    if (value && typeof value === 'object') {
      return nowValue(value.now != null ? value.now : value.at);
    }
    return typeof value === 'number' && isFinite(value) && value > 0
      ? value : Date.now();
  }

  function domainUid(prefix, makeId) {
    if (typeof makeId === 'function') {
      var made = makeId(prefix);
      if (typeof made === 'string' && made) return made;
    }
    return (prefix || 'x') + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 6);
  }

  function islanderInState(state, id) {
    return ((state && state.islanders) || []).filter(function (person) {
      return person.id === id;
    })[0] || null;
  }

  function partyInState(state, id) {
    return ((state && state.parties) || []).filter(function (party) {
      return party.id === id;
    })[0] || null;
  }

  function electionInState(state, id) {
    return ((state && state.elections) || []).filter(function (election) {
      return election.id === id;
    })[0] || null;
  }

  function referendumInState(state, id) {
    return ((state && state.referendums) || []).filter(function (ref) {
      return ref.id === id;
    })[0] || null;
  }

  function partyColourValue(party) {
    return party && typeof party.colour === 'string' && party.colour
      ? party.colour : DEFAULT_PARTY_COLOURS[0];
  }

  function defaultPartyLogoIdValue(seed) {
    var value = String(seed || 'party');
    var hash = 2166136261;
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % PARTY_LOGO_COUNT;
  }

  function independentColourValue(candidateId, colour) {
    if (colour && colour !== DEFAULT_PARTY_COLOURS[0]) return colour;
    return DEFAULT_PARTY_COLOURS[Math.floor(
      core.seededRandom('independent|' + candidateId) *
        DEFAULT_PARTY_COLOURS.length)];
  }

  function assignIndependentIdentity(slot, election, slotIndex) {
    var seed = slot.leaderId ||
      ((election && election.id ? election.id : 'election') +
        '-slot-' + slotIndex);
    slot.colour = independentColourValue(seed, '');
    slot.logoId = defaultPartyLogoIdValue('independent:' + seed);
    slot.independentIdentityAuto = true;
  }

  function normalisedOfficeTitle(title) {
    return String(title || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function isMayoralElection(election) {
    return !!election && !core.isCabinetElection(election) &&
      normalisedOfficeTitle(election.winnerTitle) === 'mayor';
  }

  function romanNumeral(value) {
    var table = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    var out = '';
    var remaining = Math.max(1, Math.floor(value) || 1);
    table.forEach(function (pair) {
      while (remaining >= pair[0]) {
        out += pair[1];
        remaining -= pair[0];
      }
    });
    return out;
  }

  function romanValue(text) {
    var values = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    var total = 0;
    var previous = 0;
    String(text || '').toUpperCase().split('').reverse()
      .forEach(function (letter) {
        var value = values[letter] || 0;
        total += value < previous ? -value : value;
        previous = Math.max(previous, value);
      });
    return total;
  }

  /* The next mayoral name continues the existing run, counting
     both how many mayoral elections exist and the highest
     numeral already used, so deleting Mayoral Election I does
     not restart the numbering. Legacy single-office Mayor
     elections count, East and West Mayor do not. */
  function nextMayoralElectionName(state) {
    var mayoral = ((state && state.elections) || [])
      .filter(isMayoralElection);
    var highest = mayoral.length;
    mayoral.forEach(function (election) {
      var match = /^\s*mayoral election\s+([ivxlcdm]+)\s*$/i
        .exec(String(election.name || ''));
      if (match) highest = Math.max(highest, romanValue(match[1]));
    });
    return 'Mayoral Election ' + romanNumeral(highest + 1);
  }

  function defaultElectionName(state, kind) {
    return kind === 'mayoral'
      ? nextMayoralElectionName(state)
      : 'Election ' + (((state && state.elections) || []).length + 1);
  }

  function blankCandidateSlot(index) {
    return {
      partyId: '', name: '', leaderId: '', partyLeaderId: '',
      partyDeputyLeaderId: '', candidateExplicit: false, slogan: '',
      policy: '', presidentialPolicy: '', mayoralPolicy: '',
      policyKind: 'mayoral', memberIds: [], colour: '',
      logoId: Math.max(0, index || 0) % PARTY_LOGO_COUNT, swing: {},
      ideology: null, leaderLikeability: 0,
      deputyLeaderLikeability: 0, isIndependent: false, isDraft: false
    };
  }

  /* A slot linked to a saved party. The candidate is the Leader,
     or the Deputy Leader in a mayoral election with the Leader
     as fallback, and both likeability ratings and both policies
     ride along so the election uses exactly the one it needs. */
  function slotFromParty(party, election) {
    var policyKind = electionPolicyKind(election);
    var leaderLikeability = core.normaliseLikeability(
      party.leaderLikeability);
    var deputyLikeability = core.normaliseLikeability(
      party.deputyLeaderLikeability);
    return {
      partyId: party.id,
      name: party.name,
      leaderId: partyCandidateIdForElection(party, election),
      partyLeaderId: partyLeaderId(party),
      partyDeputyLeaderId: partyDeputyLeaderId(party),
      candidateExplicit: false,
      partyDeleted: false,
      deletedPartyId: '',
      slogan: party.slogan || '',
      presidentialPolicy: party.presidentialPolicy || '',
      mayoralPolicy: party.mayoralPolicy || '',
      policy: historyRecordPolicyText(party, policyKind),
      policyKind: policyKind,
      memberIds: core.rankedMemberIds(party.memberIds || [],
        partyLeaderId(party), partyDeputyLeaderId(party)),
      colour: partyColourValue(party),
      logoId: party.logoId,
      swing: Object.assign({}, party.swing || {}),
      ideology: core.normaliseIdeology(party.ideology),
      leaderLikeability: leaderLikeability === null ? 0 : leaderLikeability,
      deputyLeaderLikeability:
        deputyLikeability === null ? 0 : deputyLikeability,
      isIndependent: false,
      isDraft: false
    };
  }

  /* ---------- Electorate snapshots ----------

     The electorate is who could vote when ballots were
     generated, manual voting started, or the count landed.
     Later arrivals do not join and later departures do not
     shrink the denominator. */

  function electorateSnapshotFromIds(voterIds, source, capturedAt) {
    var ids = [];
    (voterIds || []).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) {
        ids.push(id);
      }
    });
    if (!ids.length) return null;
    return {
      voterIds: ids,
      size: ids.length,
      capturedAt: typeof capturedAt === 'number' &&
        isFinite(capturedAt) && capturedAt > 0 ? capturedAt : null,
      source: ['generated', 'manual', 'counted', 'derived']
        .indexOf(source) !== -1 ? source : 'derived'
    };
  }

  function cleanElectorateSnapshot(value, fallbackIds, fallbackSize,
      fallbackAt, fallbackSource) {
    var record = value && typeof value === 'object' &&
      !Array.isArray(value) ? value : null;
    var ids = [];
    ((record && Array.isArray(record.voterIds)) ? record.voterIds
      : (fallbackIds || [])).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) {
        ids.push(id);
      }
    });
    var storedSize = record && typeof record.size === 'number' &&
      isFinite(record.size) ? Math.max(0, Math.floor(record.size)) : 0;
    var size = Math.max(ids.length, storedSize,
      record ? 0 : Math.max(0, Math.floor(Number(fallbackSize) || 0)));
    if (!size) return null;
    var capturedAt = record && typeof record.capturedAt === 'number' &&
      isFinite(record.capturedAt) && record.capturedAt > 0
      ? record.capturedAt
      : (typeof fallbackAt === 'number' && isFinite(fallbackAt) &&
        fallbackAt > 0 ? fallbackAt : null);
    var source = record && ['generated', 'manual', 'counted', 'derived']
      .indexOf(record.source) !== -1 ? record.source
      : (['generated', 'manual', 'counted', 'derived']
        .indexOf(fallbackSource) !== -1 ? fallbackSource : 'derived');
    return { voterIds: ids, size: size, capturedAt: capturedAt,
      source: source };
  }

  function electorateSnapshotFor(item, cast) {
    if (!item) return null;
    var snapshot = cleanElectorateSnapshot(item.electorateSnapshot,
      Object.keys(item.votes || {}), cast, item.countedAt || null,
      'derived');
    if (!snapshot) return null;
    var castCount = Math.max(0, Math.floor(Number(cast) || 0));
    if (snapshot.size < castCount) snapshot.size = castCount;
    return snapshot;
  }

  function eligibleVoterIdsFor(item) {
    var snapshot = electorateSnapshotFor(item, 0);
    return snapshot ? snapshot.voterIds.slice() : [];
  }

  function eligibleVoterIdSet(item) {
    var set = Object.create(null);
    eligibleVoterIdsFor(item).forEach(function (id) { set[id] = true; });
    return set;
  }

  function electionBallotsFor(election) {
    var votes = election && election.votes ? election.votes : {};
    return eligibleVoterIdsFor(election)
      .map(function (voterId) { return votes[voterId]; })
      .filter(function (ballot) { return Array.isArray(ballot); });
  }

  function referendumVotesForElectorate(ref) {
    var eligible = eligibleVoterIdSet(ref);
    var votes = {};
    Object.keys((ref && ref.votes) || {}).forEach(function (voterId) {
      if (eligible[voterId] &&
          (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no')) {
        votes[voterId] = ref.votes[voterId];
      }
    });
    return votes;
  }

  function ensureManualElectorateSnapshot(state, item, now) {
    if (!item) return null;
    var existing = cleanElectorateSnapshot(item.electorateSnapshot,
      [], 0, null, 'manual');
    if (existing) {
      item.electorateSnapshot = existing;
      return existing;
    }
    item.electorateSnapshot = electorateSnapshotFromIds(
      state.islanders.map(function (person) { return person.id; }),
      'manual', nowValue(now));
    if (!item.electorateSnapshot) delete item.electorateSnapshot;
    return item.electorateSnapshot || null;
  }

  function lockElectorateSnapshotForCount(item, cast, countedAt) {
    if (!item) return null;
    var snapshot = electorateSnapshotFor(item, cast);
    if (!snapshot) {
      snapshot = cleanElectorateSnapshot(null,
        Object.keys(item.votes || {}), cast, countedAt, 'counted');
    }
    if (snapshot) {
      if (!snapshot.capturedAt) snapshot.capturedAt = countedAt;
      item.electorateSnapshot = snapshot;
    }
    return snapshot;
  }

  function generateReferendumVotesFor(state, ref) {
    return generateReferendumBallots({
      referendum: ref,
      voters: state.islanders,
      partyForIslander: function (id) {
        return partyForIslander(state, id);
      }
    });
  }

  /* ---------- Government lifecycle and the dual-office rule ---------- */

  function sittingPresidentId(state) {
    var government = core.currentGovernment(state);
    return government && government.president.holder
      ? government.president.holder.holderId : '';
  }

  /* Stored uncounted auto ballots for the next President and
     government election carry the sitting President incumbency
     bonus, so a change of President rebuilds them. Manual and
     counted elections, and single offices, stay untouched. */
  function refreshCabinetAutoVotesAfterGovernmentChange(state,
      presidentBefore, now) {
    if (sittingPresidentId(state) === (presidentBefore || '')) {
      return false;
    }
    var changed = false;
    (state.elections || []).forEach(function (election) {
      if (!core.isCabinetElection(election) ||
          electionIsCounted(election) ||
          election.voteMode === 'manual') return;
      if (candidateIdsFor(election).length < MIN_CANDIDATE_COUNT) return;
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', nowValue(now));
      election.tieBreaks = {};
      changed = true;
    });
    return changed;
  }

  /* Removing or rerunning a government election takes its
     lifecycle records and their official notes with it. */
  function purgeGovernmentLifecycle(state, electionId) {
    if (!ensureStateArrays(state)) return false;
    var removedTransferIds = {};
    state.governmentTransfers.forEach(function (transfer) {
      if (transfer.electionId === electionId) {
        removedTransferIds[transfer.id] = true;
      }
    });
    state.governmentTransfers = state.governmentTransfers
      .filter(function (transfer) {
        return transfer.electionId !== electionId;
      });
    state.governmentRetirements = state.governmentRetirements
      .filter(function (retirement) {
        return retirement.electionId !== electionId;
      });
    state.dissolvedGovernments = state.dissolvedGovernments
      .filter(function (entry) {
        return entry.electionId !== electionId;
      });
    removeAppointmentStories(state, function (story) {
      return story.electionId === electionId &&
        (story.kind === 'government-appointment' ||
          story.kind === 'government-transfer' ||
          story.kind === 'government-retirement' ||
          story.kind === 'dissolution');
    });
    Object.keys(state.officialNotes).forEach(function (key) {
      if (key.indexOf('government-president:' + electionId + ':') === 0 ||
          key.indexOf('government-portfolio:' + electionId + ':') === 0 ||
          (key.indexOf('government-transfer:') === 0 &&
            removedTransferIds[key.slice('government-transfer:'.length)])) {
        delete state.officialNotes[key];
      }
    });
    return true;
  }

  /* Clearing a cabinet result clears the government with it:
     formation, lifecycle records and conversion marks. */
  function clearGovernmentResult(state, election, now) {
    if (!election) return false;
    var presidentBefore = sittingPresidentId(state);
    purgeGovernmentLifecycle(state, election.id);
    election.formation = null;
    delete election.convertedFromSeats;
    delete election.convertedSeatResults;
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, now);
    return true;
  }

  function mayorOfficeRecord(state) {
    var found = null;
    core.officesFor(state).forEach(function (office) {
      if (office.titleKey === MAYOR_TITLE_KEY) found = office;
    });
    return found;
  }

  function currentMayorHolder(state) {
    if (core.isOfficeEnded(state, MAYOR_TITLE_KEY)) return null;
    return core.currentLeaderForTitle(state, MAYOR_TITLE_KEY);
  }

  function mayorDisplayTitle(state) {
    var office = mayorOfficeRecord(state);
    return office ? office.displayTitle : 'Mayor';
  }

  /* The government role one person currently holds, if any:
     the presidency first, then a portfolio. Only the sitting
     government counts. */
  function governmentRoleOf(state, personId) {
    if (!personId || !ensureStateArrays(state)) return null;
    var government = core.currentGovernment(state);
    if (!government) return null;
    if (government.president.holder &&
        government.president.holder.holderId === personId) {
      return { kind: 'president', government: government,
        holder: government.president.holder, entry: null };
    }
    var found = null;
    government.cabinet.forEach(function (entry) {
      if (!found && entry.holder &&
          entry.holder.holderId === personId) {
        found = { kind: 'portfolio', government: government,
          holder: entry.holder, entry: entry };
      }
    });
    return found;
  }

  /* Plain words for what taking the Mayor office would do to
     the government role this person holds, or '' when they
     hold none. The confirmation helper: callers show this
     before a Mayor count, naming every candidate it could
     apply to so the winner is not given away. */
  function mayorWinConsequence(state, personId, personName) {
    var role = governmentRoleOf(state, personId);
    if (!role) return '';
    var name = personName || role.holder.holderName;
    if (role.kind === 'president') {
      return name + ' is the current ' + role.government.leaderTitle +
        '. If ' + name + ' becomes ' + mayorDisplayTitle(state) +
        ', the government will be dissolved and every minister ' +
        'will leave office.';
    }
    return name + ' currently holds the ' + role.entry.displayTitle +
      ' portfolio. If ' + name + ' becomes ' +
      mayorDisplayTitle(state) + ', ' + name +
      ' will leave that portfolio and it will be vacant.';
  }

  function mayoralCountConflicts(state, election) {
    if (!isMayoralElection(election)) return [];
    var conflicts = [];
    candidateIdsFor(election).forEach(function (personId) {
      var person = islanderInState(state, personId);
      var role = governmentRoleOf(state, personId);
      var text = mayorWinConsequence(state, personId,
        person ? person.name : '');
      if (text) {
        conflicts.push({
          personId: personId,
          personName: person ? person.name : role.holder.holderName,
          roleKind: role.kind,
          governmentElectionId: role.government.electionId,
          portfolioId: role.entry ? role.entry.portfolioId : null,
          text: text
        });
      }
    });
    return conflicts;
  }

  /* Vacate the government role of someone who has just taken
     the Mayor office. The record carries a vacatedFor tag
     naming the causing election, so regenerating or deleting
     that election can put things back while nothing has
     replaced what was vacated. */
  function vacateGovernmentRoleForMayor(state, personId, at, cause) {
    var role = governmentRoleOf(state, personId);
    if (!role) return null;
    var government = role.government;
    if (role.kind === 'president') {
      var already = state.dissolvedGovernments.some(function (entry) {
        return entry.electionId === government.electionId;
      });
      if (already) return null;
      var dissolution = {
        id: domainUid('gd'),
        electionId: government.electionId,
        formedAt: government.formedAt,
        dissolvedAt: at,
        presidentId: role.holder.holderId,
        presidentName: role.holder.holderName,
        vacatedFor: cause
      };
      state.dissolvedGovernments.push(dissolution);
      recordAppointmentStory(state, {
        sourceKey: 'dissolution:' + dissolution.id,
        kind: 'dissolution', at: at,
        title: government.leaderTitle,
        personId: dissolution.presidentId,
        personName: dissolution.presidentName,
        party: storyGovernmentParty(state, government.election,
          government.election && government.election.formation
            ? government.election.formation.presidentPartyKey : '',
          dissolution.presidentName),
        note: storyVacatedNote(cause, dissolution.presidentName,
          government.leaderTitle),
        governingNames: storyGoverningNames(government.election),
        coverLeaders: storyGoverningLeaders(state,
          government.election),
        electionId: government.electionId,
        participants: [personId].concat(
          (government.cabinet || []).map(function (entry) {
            return entry.holder && entry.holder.holderId;
          }))
      });
      return { type: 'dissolved',
        governmentElectionId: government.electionId,
        record: dissolution };
    }
    var retirement = {
      id: domainUid('gr'),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: 'portfolio',
      portfolioId: role.entry.portfolioId,
      termId: role.holder.termId,
      holderId: role.holder.holderId,
      holderName: role.holder.holderName,
      partyKey: role.holder.partyKey,
      retiredAt: at,
      vacatedFor: cause
    };
    state.governmentRetirements.push(retirement);
    recordAppointmentStory(state, {
      sourceKey: 'government-retirement:' + retirement.id,
      kind: 'government-retirement', at: at,
      title: role.entry.displayTitle || role.entry.title,
      personId: retirement.holderId,
      personName: retirement.holderName,
      party: storyGovernmentParty(state, government.election,
        retirement.partyKey, retirement.holderName),
      note: storyVacatedNote(cause, retirement.holderName,
        role.entry.displayTitle || role.entry.title),
      electionId: government.electionId,
      termId: retirement.termId,
      participants: [personId]
    });
    return { type: 'portfolio-retired',
      governmentElectionId: government.electionId,
      entry: role.entry, record: retirement };
  }

  function applyDualOfficeRuleAfterMayoralWin(state, election) {
    if (!isMayoralElection(election) || !election.winnerId) return null;
    return vacateGovernmentRoleForMayor(state, election.winnerId,
      election.countedAt || Date.now(),
      { kind: 'mayor-election', electionId: election.id });
  }

  function vacatedForElection(record, electionId) {
    return !!(record && record.vacatedFor &&
      record.vacatedFor.electionId === electionId);
  }

  function hasVacatedRecordsForElection(state, electionId) {
    return (state.dissolvedGovernments || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      }) ||
      (state.governmentRetirements || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      }) ||
      (state.retirements || []).some(function (entry) {
        return vacatedForElection(entry, electionId);
      });
  }

  function vacatedRestorationNote(state, electionId) {
    if (!hasVacatedRecordsForElection(state, electionId)) return '';
    return ' This election vacated another office. That office ' +
      'will be restored only if it is still vacant and has not ' +
      'been filled or replaced since; otherwise the vacancy stays.';
  }

  /* Put back what one election vacated, after that election
     has been regenerated (result cleared) or deleted. Each
     record is removed only while restoring it cannot create
     a dual holder or overwrite a successor: a dissolved
     government returns only while it is still the latest
     government and its President is not Mayor again, a retired
     portfolio only while still vacant in the sitting
     government, and a retired mayoralty only while that term
     is still the latest Mayor term with nobody in it and its
     holder holds no government role. Returns short names of
     what was restored. */
  function restoreVacatedOfficesForElection(state, electionId) {
    var restored = [];
    if (!ensureStateArrays(state)) return restored;
    state.dissolvedGovernments.slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          entry.vacatedFor.kind !== 'mayor-election') return;
      var latest = core.buildGovernmentHistory(state)[0] || null;
      if (!latest || latest.electionId !== entry.electionId ||
          latest.endReason !== 'dissolved') return;
      var mayor = currentMayorHolder(state);
      if (mayor && mayor.winnerId === entry.presidentId) return;
      /* A successor Mayor who held a role in the dissolved
         government would hold both sides if it returned. */
      if (mayor && [latest.president].concat(latest.cabinet || [])
        .some(function (role) {
          return (role.terms || []).some(function (term) {
            return term.holderId === mayor.winnerId &&
              term.endReason === 'dissolved';
          });
        })) return;
      state.dissolvedGovernments = state.dissolvedGovernments
        .filter(function (other) { return other !== entry; });
      removeAppointmentStories(state, function (story) {
        return story.sourceKey === 'dissolution:' + entry.id;
      });
      restored.push('government');
    });
    state.governmentRetirements.slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          entry.vacatedFor.kind !== 'mayor-election') return;
      var government = core.currentGovernment(state);
      if (!government || government.electionId !== entry.electionId) {
        return;
      }
      var portfolio = null;
      government.cabinet.forEach(function (item) {
        if (item.portfolioId === entry.portfolioId) portfolio = item;
      });
      if (!portfolio || portfolio.holder) return;
      if (!portfolio.lastHolder ||
          portfolio.lastHolder.termId !== entry.termId) return;
      var mayor = currentMayorHolder(state);
      if (mayor && mayor.winnerId === entry.holderId) return;
      if (governmentRoleOf(state, entry.holderId)) return;
      state.governmentRetirements = state.governmentRetirements
        .filter(function (other) { return other !== entry; });
      removeAppointmentStories(state, function (story) {
        return story.sourceKey ===
          'government-retirement:' + entry.id;
      });
      restored.push('portfolio');
    });
    state.retirements.slice().forEach(function (entry) {
      if (!vacatedForElection(entry, electionId) ||
          ['government-formation', 'government-appointment',
            'government-transfer'].indexOf(entry.vacatedFor.kind) === -1) {
        return;
      }
      var lastHolder = core.currentHolderForTitle(state, MAYOR_TITLE_KEY);
      if (!lastHolder || lastHolder.termId !== entry.termId) return;
      if (currentMayorHolder(state)) return;
      if (governmentRoleOf(state, entry.holderId)) return;
      state.retirements = state.retirements
        .filter(function (other) { return other !== entry; });
      removeAppointmentStories(state, function (story) {
        return story.sourceKey === 'retirement:' + entry.termId +
          ':' + entry.retiredAt;
      });
      restored.push('mayoralty');
    });
    return restored;
  }

  function clearReporterSnapshot(item) {
    /* A cleared or recounted result must not keep the old
       byline, so the reporter fields go with the result and
       the next count settles a reporter afresh. */
    delete item.reporterId;
    delete item.reporterName;
    delete item.reporterCountedAt;
  }

  /* The MNN reporter for a counted result, settled at count
     commit so a result counted in beta carries a named
     byline exactly as one counted on main. The choice is
     main's deterministic pick: eligible islanders (not a
     candidate, and not in a party where possible) sorted by
     id, picked by a hash of the item id. Stored reporterId,
     reporterName and reporterCountedAt survive renames and
     removal of the reporter. */
  function chooseReporter(state, item, candidateIds,
      allowCandidateFallback) {
    if (!state || !item) return null;
    var candidates = candidateIds || [];
    var partyAffiliates = Object.create(null);
    (item.parties || []).concat(state.parties || [])
      .forEach(function (party) {
        if (party.leaderId) partyAffiliates[party.leaderId] = true;
        (party.memberIds || []).forEach(function (id) {
          partyAffiliates[id] = true;
        });
      });
    var byIdOrder = function (a, b) {
      return String(a.id).localeCompare(String(b.id));
    };
    var pool = (state.islanders || []).filter(function (islander) {
      return candidates.indexOf(islander.id) === -1 &&
        !partyAffiliates[islander.id];
    }).sort(byIdOrder);
    if (!pool.length) {
      pool = (state.islanders || []).filter(function (islander) {
        return candidates.indexOf(islander.id) === -1;
      }).sort(byIdOrder);
    }
    if (!pool.length && allowCandidateFallback) {
      pool = (state.islanders || []).slice().sort(byIdOrder);
    }
    if (!pool.length) return null;
    var seed = String(item.id || item.name || item.question ||
      'result');
    var hash = 0;
    for (var i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    var chosen = pool[hash % pool.length];
    return { id: chosen.id, name: pollDisplayName(state, chosen) };
  }

  /* Preview the reporter an uncounted lineup will carry,
     using the same deterministic non-candidate pick the
     count will settle. This never writes to the item or
     the save; downloading a preview does not settle a
     byline early. */
  function previewReporter(state, item, candidateIds) {
    return chooseReporter(state, item, candidateIds, false);
  }

  function settleReporter(state, item, candidateIds) {
    if (!state || !item || !item.countedAt) return null;
    if (item.reporterName &&
        item.reporterCountedAt === item.countedAt) {
      return { id: item.reporterId || '', name: item.reporterName };
    }
    var chosen = chooseReporter(state, item, candidateIds, true);
    if (!chosen) return null;
    item.reporterId = chosen.id;
    item.reporterName = chosen.name;
    item.reporterCountedAt = item.countedAt;
    return { id: chosen.id, name: item.reporterName };
  }

  function clearElectionResult(state, election, now) {
    if (core.isCabinetElection(election)) {
      clearGovernmentResult(state, election, now);
    }
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.resultStale = false;
    election.tieBreaks = {};
    clearReporterSnapshot(election);
  }

  /* Lineup changes keep votes matching the candidates: manual
     rankings keep the candidates who stay, in order, and a new
     candidate starts unranked; generated votes rebuild. Any
     counted result is already locked out by the callers, so
     this only clears stale result fields on an open election. */
  function refreshElectionVotesAfterLineupChange(state, election, now) {
    if (!election || electionIsCounted(election)) return false;
    if (election.voteMode === 'manual') {
      var ids = candidateIdsFor(election);
      if (!election.votes || typeof election.votes !== 'object') {
        election.votes = {};
      }
      Object.keys(election.votes).forEach(function (voterId) {
        election.votes[voterId] = (Array.isArray(election.votes[voterId])
          ? election.votes[voterId] : [])
          .filter(function (candidateId) {
            return ids.indexOf(candidateId) !== -1;
          });
      });
    } else {
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', nowValue(now));
    }
    clearElectionResult(state, election, now);
    return true;
  }

  function countedElectionError(election) {
    return transitionError(
      'This election has been counted and is locked. ' +
      'Regenerate the votes to run it again.',
      { election: election, counted: true });
  }

  function findElectionForTransition(state, id) {
    if (!ensureStateArrays(state)) {
      return { failure: transitionError('No island state to change.') };
    }
    var election = electionInState(state, id);
    if (!election) {
      return { failure: transitionError('That election no longer exists.') };
    }
    if (!Array.isArray(election.parties)) election.parties = [];
    return { election: election };
  }

  /* ---------- Election creator and editor ---------- */

  /* Create an election and open it. kind is 'office' (single
     office), 'mayoral' (the Mayor preset: an ordinary
     single-office election with winner title Mayor, Deputy
     Leaders prefilled) or 'cabinet' (President and government,
     Leaders prefilled). Prefilled races with a complete lineup
     start with generated votes; a single-office election starts
     with blank slots. */
  function createElection(state, options, makeId) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    options = options || {};
    if (typeof options === 'string') options = { kind: options };
    var kind = String(options.kind || 'office').toLowerCase();
    if (kind === 'single' || kind === 'single-office') kind = 'office';
    if (kind === 'president' || kind === 'government' ||
        kind === 'president-and-government') kind = 'cabinet';
    if (['office', 'mayoral', 'cabinet'].indexOf(kind) === -1) {
      return transitionError('Choose a single office, Mayoral, or ' +
        'President and government election.');
    }
    var now = nowValue(options.now != null ? options.now
      : options.createdAt);
    var name = String(options.name || '').trim() ||
      defaultElectionName(state, kind);
    var explicitCount = Number.isInteger(options.candidateCount) &&
      options.candidateCount >= MIN_CANDIDATE_COUNT
      ? options.candidateCount : null;
    var election = {
      id: domainUid('e', makeId),
      kind: kind === 'cabinet' ? 'cabinet' : 'office',
      name: name,
      candidateCount: explicitCount || DEFAULT_CANDIDATE_COUNT,
      createdAt: now,
      countedAt: null,
      winnerName: null,
      winnerTitle: kind === 'cabinet'
        ? (String(options.winnerTitle || '').trim() || 'President')
        : kind === 'mayoral' ? 'Mayor'
        : (String(options.winnerTitle || '').trim() || 'Mayor'),
      parties: [],
      voteMode: 'auto',
      votes: {},
      tieBreaks: {},
      countResult: null
    };
    if (kind === 'cabinet') {
      election.formation = null;
      election.resultStale = false;
    }
    var standing = [];
    if (kind !== 'office') {
      /* Main sizes a prefilled race from the parties standing,
         up to four, rather than from a requested field size:
         candidateCount is the single-office field size, and a
         mayoral or cabinet race with two parties starts with
         two complete slots and generated votes, not blanks. */
      standing = state.parties.filter(function (party) {
        return !!islanderInState(state,
          partyCandidateIdForElection(party, election));
      }).slice(0, DEFAULT_CANDIDATE_COUNT);
      election.candidateCount = Math.max(
        MIN_CANDIDATE_COUNT, standing.length);
    }
    for (var i = 0; i < election.candidateCount; i++) {
      election.parties.push(blankCandidateSlot(i));
    }
    standing.forEach(function (party, index) {
      election.parties[index] = slotFromParty(party, election);
    });
    var complete = election.parties.every(function (slot) {
      return !!islanderInState(state, slot.leaderId);
    });
    if (kind !== 'office' && complete &&
        election.candidateCount >= MIN_CANDIDATE_COUNT) {
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', now);
    }
    state.elections.push(election);
    state.activeElectionId = election.id;
    return { election: election };
  }

  /* Rename or retitle an uncounted election. The winner title
     decides which party policy and which party candidate the
     election uses, so retitling to Mayor switches default
     candidates to Deputy Leaders and slots to Mayoral Policy,
     and retitling away switches both back. An explicit
     candidate stays chosen. */
  function updateElection(state, id, patch) {
    var found = findElectionForTransition(state, id);
    if (found.failure) return found.failure;
    var election = found.election;
    patch = patch || {};
    if (electionIsCounted(election)) return countedElectionError(election);
    if (patch.kind != null) {
      var wanted = String(patch.kind).toLowerCase();
      var current = core.isCabinetElection(election)
        ? 'cabinet' : isMayoralElection(election) ? 'mayoral' : 'office';
      if (wanted !== current) {
        return transitionError(
          'An election keeps the type it was created with.',
          { election: election });
      }
    }
    if (patch.name != null) {
      var name = String(patch.name).trim();
      if (!name) {
        return transitionError('Give the election a name.',
          { election: election, field: 'name' });
      }
      election.name = name;
    }
    var titlePatch = patch.winnerTitle != null ? patch.winnerTitle
      : patch.title;
    if (titlePatch != null) {
      election.winnerTitle = String(titlePatch).trim() ||
        (core.isCabinetElection(election) ? 'President' : 'Mayor');
      election.parties.forEach(function (slot) {
        if (!slot || core.isIndependentSlot(slot)) return;
        var info = historySlotPolicyInfo(slot, election);
        if (info.kind !== 'key') {
          slot.policy = info.text;
          slot.policyKind = info.kind;
        }
      });
      syncElectionFromManagedParties(state, election);
    }
    return { election: election };
  }

  function addCandidateSlot(state, electionId, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    var slot = blankCandidateSlot(election.parties.length);
    election.parties.push(slot);
    election.candidateCount = election.parties.length;
    refreshElectionVotesAfterLineupChange(state, election, now);
    return { election: election, slot: slot,
      index: election.parties.length - 1 };
  }

  function removeCandidateSlot(state, electionId, index, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (election.parties.length <= MIN_CANDIDATE_COUNT) {
      return transitionError(
        'An election needs at least 2 candidates.',
        { election: election });
    }
    if (!Number.isInteger(index) || index < 0 ||
        index >= election.parties.length) {
      return transitionError('That candidate slot no longer exists.',
        { election: election });
    }
    var removed = election.parties.splice(index, 1)[0];
    election.candidateCount = election.parties.length;
    refreshElectionVotesAfterLineupChange(state, election, now);
    return { election: election, slot: removed, index: index };
  }

  function clearSlotPartyDetails(slot) {
    slot.partyId = '';
    slot.slogan = '';
    slot.policy = '';
    slot.presidentialPolicy = '';
    slot.mayoralPolicy = '';
    delete slot.policyKind;
    slot.swing = {};
    slot.ideology = null;
    slot.leaderLikeability = 0;
    slot.deputyLeaderLikeability = 0;
    slot.partyDeleted = false;
    slot.deletedPartyId = '';
    slot.candidateExplicit = false;
    slot.partyLeaderId = '';
    slot.partyDeputyLeaderId = '';
    delete slot.candidateName;
  }

  /* Choose what stands in a slot: a saved party (its Leader, or
     Deputy Leader for Mayor, becomes the candidate and the slot
     then mirrors Manage parties), a new draft party to type in
     here, or an independent (the current candidate stands, or
     choice.candidateId). Party details never carry into an
     independent slot; it gets a seeded identity of its own. */
  function setCandidateSlot(state, electionId, index, choice, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (!Number.isInteger(index) || index < 0 ||
        index >= election.parties.length) {
      return transitionError('That candidate slot no longer exists.',
        { election: election });
    }
    var slot = election.parties[index];
    var type = '';
    var partyId = '';
    var candidateId = null;
    if (typeof choice === 'string') {
      if (choice === '__independent__') type = 'independent';
      else if (choice === '__new__') type = 'draft';
      else if (choice === '') type = 'blank';
      else { type = 'party'; partyId = choice; }
    } else if (choice && typeof choice === 'object') {
      type = String(choice.type || '').toLowerCase();
      partyId = choice.partyId || '';
      candidateId = choice.candidateId != null ? choice.candidateId
        : choice.leaderId;
      if (!type && partyId) type = 'party';
      if (!type && choice.independent) type = 'independent';
      if (type === 'new') type = 'draft';
    }
    if (type === 'party') {
      var party = partyInState(state, partyId);
      if (!party) {
        return transitionError('That party no longer exists.',
          { election: election, slot: slot });
      }
      var usedElsewhere = election.parties.some(function (other, j) {
        return j !== index && other.partyId === party.id;
      });
      if (usedElsewhere) {
        return transitionError(
          party.name + ' already stands in this election.',
          { election: election, slot: slot });
      }
      var defaultCandidate = partyCandidateIdForElection(party, election);
      if (!islanderInState(state, defaultCandidate)) {
        return transitionError(
          party.name + ' has no candidate for this election yet.',
          { election: election, slot: slot });
      }
      var duplicate = election.parties.some(function (other, j) {
        return j !== index && other.leaderId === defaultCandidate;
      });
      if (duplicate) {
        var dupPerson = islanderInState(state, defaultCandidate);
        return transitionError(
          (dupPerson ? dupPerson.name : 'That islander') +
          ' already stands in this election. ' +
          'Choose a different candidate.',
          { election: election, slot: slot });
      }
      var fresh = slotFromParty(party, election);
      Object.keys(slot).forEach(function (key) {
        if (!(key in fresh)) delete slot[key];
      });
      Object.assign(slot, fresh);
    } else if (type === 'independent') {
      var keepLeaderId = candidateId != null
        ? String(candidateId || '') : (slot.leaderId || '');
      if (keepLeaderId && !islanderInState(state, keepLeaderId)) {
        return transitionError('Choose a candidate who is on the island.',
          { election: election, slot: slot });
      }
      var duplicateIndex = -1;
      election.parties.forEach(function (other, j) {
        if (j !== index && keepLeaderId &&
            other.leaderId === keepLeaderId) duplicateIndex = j;
      });
      if (duplicateIndex !== -1) {
        var person = islanderInState(state, keepLeaderId);
        return transitionError(
          (person ? person.name : 'That islander') +
          ' already stands in this election. ' +
          'Choose a different candidate.',
          { election: election, slot: slot });
      }
      clearSlotPartyDetails(slot);
      slot.name = 'Independent';
      slot.leaderId = keepLeaderId;
      slot.memberIds = keepLeaderId ? [keepLeaderId] : [];
      assignIndependentIdentity(slot, election, index);
      slot.isIndependent = true;
      slot.isDraft = false;
    } else if (type === 'draft') {
      clearSlotPartyDetails(slot);
      slot.name = '';
      slot.leaderId = '';
      slot.memberIds = [];
      slot.colour = '';
      slot.logoId = defaultPartyLogoIdValue(election.id + '-' + index);
      slot.isDraft = true;
      slot.isIndependent = false;
      delete slot.independentIdentityAuto;
    } else if (type === 'blank') {
      var blank = blankCandidateSlot(index);
      Object.keys(slot).forEach(function (key) {
        if (!(key in blank)) delete slot[key];
      });
      Object.assign(slot, blank);
    } else {
      return transitionError(
        'Choose a saved party, a new party, or an independent.',
        { election: election, slot: slot });
    }
    refreshElectionVotesAfterLineupChange(state, election, now);
    return { election: election, slot: slot, index: index };
  }

  /* Edit one slot. Linked party fields write through to Manage
     parties and sync back to every uncounted election, so the
     election and Manage parties cannot drift apart. The
     candidate is this election's choice: choosing someone other
     than the party default marks the slot explicit and they
     stay while party details update around them. Ideology,
     likeability, swing and candidate changes rebuild or remap
     the votes; name, colour, slogan and policy do not. */
  function updateCandidateSlot(state, electionId, index, patch, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (!Number.isInteger(index) || index < 0 ||
        index >= election.parties.length) {
      return transitionError('That candidate slot no longer exists.',
        { election: election });
    }
    patch = patch || {};
    var slot = election.parties[index];
    var independent = core.isIndependentSlot(slot);
    var linkedParty = slot.partyId
      ? partyInState(state, slot.partyId) : null;

    var candidatePatch = patch.candidateId != null ? patch.candidateId
      : patch.leaderId;
    var nextCandidateId = candidatePatch != null
      ? String(candidatePatch || '') : null;
    if (nextCandidateId) {
      if (!islanderInState(state, nextCandidateId)) {
        return transitionError('Choose a candidate who is on the island.',
          { election: election, slot: slot, field: 'candidate' });
      }
      var duplicateIndex = -1;
      election.parties.forEach(function (other, j) {
        if (j !== index && other.leaderId === nextCandidateId) {
          duplicateIndex = j;
        }
      });
      if (duplicateIndex !== -1) {
        var dupPerson = islanderInState(state, nextCandidateId);
        var dupIndependent = core.isIndependentSlot(
          election.parties[duplicateIndex]);
        return transitionError(
          (dupPerson ? dupPerson.name : 'That islander') +
          (dupIndependent
            ? ' already stands in Candidate ' + (duplicateIndex + 1) + '.'
            : ' already stands for Party ' + (duplicateIndex + 1) + '.') +
          ' Choose a different candidate.',
          { election: election, slot: slot, field: 'candidate' });
      }
    }
    if (patch.colour != null &&
        !core.partyColourPasses(String(patch.colour))) {
      return transitionError(
        'That colour does not have enough contrast for its text. ' +
        'Choose a darker or lighter colour.',
        { election: election, slot: slot, field: 'colour' });
    }
    var nextIdeology;
    if (patch.ideology !== undefined) {
      nextIdeology = patch.ideology === null
        ? null : core.normaliseIdeology(patch.ideology);
      if (patch.ideology !== null && nextIdeology === null) {
        return transitionError('Choose the party ideology.',
          { election: election, slot: slot, field: 'ideology' });
      }
    }
    var likeabilityPatches = {};
    ['leaderLikeability', 'deputyLeaderLikeability'].forEach(
      function (field) {
        if (patch[field] === undefined) return;
        var value = core.normaliseLikeability(patch[field]);
        if (value === null) {
          likeabilityPatches[field] = 'invalid';
        } else {
          likeabilityPatches[field] = value;
        }
      });
    if (patch.likeability !== undefined) {
      var info = slotLikeabilityInfo(slot, election);
      var roleField = info.field || 'leaderLikeability';
      var roleValue = core.normaliseLikeability(patch.likeability);
      likeabilityPatches[roleField] =
        roleValue === null ? 'invalid' : roleValue;
    }
    var invalidLikeability = Object.keys(likeabilityPatches)
      .some(function (field) {
        return likeabilityPatches[field] === 'invalid';
      });
    if (invalidLikeability) {
      return transitionError('Choose a likeability rating.',
        { election: election, slot: slot, field: 'likeability' });
    }
    if (patch.logoId !== undefined &&
        (!Number.isInteger(patch.logoId) || patch.logoId < 0 ||
          patch.logoId >= PARTY_LOGO_COUNT)) {
      return transitionError('Choose a party emblem.',
        { election: election, slot: slot, field: 'logoId' });
    }
    if (patch.memberIds !== undefined && linkedParty) {
      return transitionError(
        'Party members are edited in Manage parties.',
        { election: election, slot: slot, field: 'members' });
    }
    if (independent && (patch.name !== undefined ||
        patch.slogan !== undefined ||
        patch.presidentialPolicy !== undefined ||
        patch.mayoralPolicy !== undefined ||
        patch.policy !== undefined ||
        patch.ideology !== undefined ||
        patch.leaderLikeability !== undefined ||
        patch.deputyLeaderLikeability !== undefined ||
        patch.likeability !== undefined ||
        patch.swing !== undefined ||
        patch.memberIds !== undefined)) {
      return transitionError(
        'Independent candidates are judged on their own outlook.',
        { election: election, slot: slot });
    }

    var votesAffected = false;
    function writeThrough(field, value) {
      slot[field] = value;
      if (linkedParty) linkedParty[field] = value;
    }
    if (patch.name !== undefined) {
      writeThrough('name', String(patch.name || '').trim());
    }
    if (patch.colour !== undefined) {
      writeThrough('colour', String(patch.colour));
      if (independent) slot.independentIdentityAuto = false;
    }
    if (patch.logoId !== undefined) {
      writeThrough('logoId', patch.logoId);
      if (independent) slot.independentIdentityAuto = false;
    }
    if (patch.slogan !== undefined) {
      writeThrough('slogan', String(patch.slogan || '').trim());
    }
    ['presidentialPolicy', 'mayoralPolicy'].forEach(function (field) {
      if (patch[field] !== undefined) {
        writeThrough(field, String(patch[field] || '').trim());
      }
    });
    if (patch.policy !== undefined) {
      writeThrough(historyPolicyFieldForKind(electionPolicyKind(election)),
        String(patch.policy || '').trim());
    }
    if (patch.presidentialPolicy !== undefined ||
        patch.mayoralPolicy !== undefined || patch.policy !== undefined) {
      var policyInfo = historySlotPolicyInfo(slot, election);
      if (policyInfo.kind !== 'key') {
        slot.policy = policyInfo.text;
        slot.policyKind = policyInfo.kind;
      }
    }
    if (patch.ideology !== undefined) {
      writeThrough('ideology', nextIdeology);
      votesAffected = true;
    }
    Object.keys(likeabilityPatches).forEach(function (field) {
      writeThrough(field, likeabilityPatches[field]);
      votesAffected = true;
    });
    if (patch.swing !== undefined) {
      var swing = {};
      Object.keys(patch.swing || {}).forEach(function (targetId) {
        var value = parseInt(patch.swing[targetId], 10);
        if (value) swing[targetId] = Math.max(-2, Math.min(2, value));
      });
      writeThrough('swing', swing);
      votesAffected = true;
    }
    if (patch.memberIds !== undefined) {
      var members = [];
      (patch.memberIds || []).forEach(function (memberId) {
        if (islanderInState(state, memberId) &&
            members.indexOf(memberId) === -1) members.push(memberId);
      });
      slot.memberIds = members;
    }
    if (nextCandidateId !== null &&
        nextCandidateId !== (slot.leaderId || '')) {
      slot.leaderId = nextCandidateId;
      delete slot.candidateName;
      if (independent) {
        slot.memberIds = nextCandidateId ? [nextCandidateId] : [];
        slot.candidateExplicit = false;
        slot.partyLeaderId = '';
        slot.partyDeputyLeaderId = '';
        if (slot.independentIdentityAuto === true &&
            patch.colour === undefined) {
          assignIndependentIdentity(slot, election, index);
        }
      } else if (linkedParty) {
        slot.partyLeaderId = partyLeaderId(linkedParty);
        slot.partyDeputyLeaderId = partyDeputyLeaderId(linkedParty);
        slot.candidateExplicit = !!(nextCandidateId &&
          nextCandidateId !==
            partyCandidateIdForElection(linkedParty, election));
      } else {
        slot.candidateExplicit = false;
      }
      votesAffected = true;
    }
    if (linkedParty) syncAllElectionsFromManagedParties(state);
    if (votesAffected) {
      refreshElectionVotesAfterLineupChange(state, election, now);
    }
    return { election: election, slot: slot, index: index };
  }

  /* Save a draft slot to Manage parties, or save a linked
     slot's edits back. Saving a linked slot must not turn its
     candidate into the party Leader: in a mayoral election that
     candidate is normally the Deputy Leader, and an explicit
     candidate may be neither role. Only a new draft takes its
     candidate as Leader. */
  function saveCandidateSlotToParties(state, electionId, index, makeId) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (!Number.isInteger(index) || index < 0 ||
        index >= election.parties.length) {
      return transitionError('That candidate slot no longer exists.',
        { election: election });
    }
    var slot = election.parties[index];
    if (core.isIndependentSlot(slot)) {
      return transitionError(
        'Independent candidates are not saved as parties.',
        { election: election, slot: slot });
    }
    var name = String(slot.name || '').trim();
    var savedParty = slot.partyId ? partyInState(state, slot.partyId) : null;
    if (!name) {
      return transitionError('Give the party a name before saving.',
        { election: election, slot: slot, field: 'name' });
    }
    if (!savedParty && !slot.leaderId) {
      return transitionError('Choose a Leader before saving.',
        { election: election, slot: slot, field: 'leader' });
    }
    if (core.normaliseIdeology(slot.ideology) === null) {
      return transitionError('Choose the party ideology before saving.',
        { election: election, slot: slot, field: 'ideology' });
    }
    if (!core.partyColourPasses(partyColourValue(slot))) {
      return transitionError(
        'Choose a darker or lighter colour. This one does not ' +
        'have enough contrast for its text.',
        { election: election, slot: slot, field: 'colour' });
    }
    var savedLeaderId = savedParty
      ? partyLeaderId(savedParty) : slot.leaderId;
    var savedDeputyLeaderId = savedParty
      ? partyDeputyLeaderId(savedParty) : '';
    var memberIds = core.rankedMemberIds(
      slot.memberIds || [], savedLeaderId, savedDeputyLeaderId);
    if (!savedParty && memberIds.length > 1) {
      savedDeputyLeaderId = memberIds[1];
      memberIds = core.rankedMemberIds(
        memberIds, savedLeaderId, savedDeputyLeaderId);
    }
    var previousMemberIds = savedParty
      ? (savedParty.memberIds || []).slice() : [];
    var conflict = findPartyConflict(
      state, savedLeaderId, memberIds, savedParty ? savedParty.id : null);
    if (conflict) {
      var person = islanderInState(state, conflict.personId);
      return transitionError(
        (person ? person.name : 'That person') + ' is already in ' +
        conflict.otherPartyName +
        '. A person can only be in one party.',
        { election: election, slot: slot, field: 'members' });
    }
    var isNew = !savedParty;
    var fields = {
      name: name,
      leaderId: savedLeaderId,
      deputyLeaderId: savedDeputyLeaderId,
      slogan: slot.slogan || '',
      presidentialPolicy: slot.presidentialPolicy || '',
      mayoralPolicy: slot.mayoralPolicy || '',
      colour: partyColourValue(slot),
      logoId: slot.logoId,
      memberIds: memberIds,
      ideology: core.normaliseIdeology(slot.ideology),
      leaderLikeability:
        core.normaliseLikeability(slot.leaderLikeability) || 0,
      deputyLeaderLikeability:
        core.normaliseLikeability(slot.deputyLeaderLikeability) || 0
    };
    if (isNew) {
      savedParty = Object.assign(
        { id: domainUid('p', makeId), swing: {} }, fields);
      state.parties.push(savedParty);
    } else {
      Object.assign(savedParty, fields);
      delete savedParty.policy;
    }
    slot.partyId = savedParty.id;
    slot.isDraft = false;
    slot.isIndependent = false;
    delete slot.independentIdentityAuto;
    slot.partyDeleted = false;
    slot.deletedPartyId = '';
    slot.partyLeaderId = partyLeaderId(savedParty);
    slot.partyDeputyLeaderId = partyDeputyLeaderId(savedParty);
    slot.candidateExplicit = !!(slot.leaderId &&
      slot.leaderId !== partyCandidateIdForElection(savedParty, election));
    slot.swing = Object.assign({}, savedParty.swing || {});
    syncAllElectionsFromManagedParties(state);
    if (!sameMemberSet(previousMemberIds, memberIds)) {
      regenerateUncountedAutoReferendumVotes(state);
    }
    return { election: election, slot: slot, party: savedParty,
      isNew: isNew };
  }

  /* ---------- Election votes and count ---------- */

  function normaliseVoteMode(mode) {
    var value = String(mode || '').toLowerCase();
    if (value === 'auto' || value === 'generate' ||
        value === 'generated') return 'auto';
    if (value === 'manual') return 'manual';
    return '';
  }

  /* Switch between Generate and Manual. The caller confirms
     first when Manual rankings would be replaced, as in main.
     Switching to Generate replaces the votes and clears any
     result and government; switching to Manual with no votes
     seeds editable generated rankings and fixes the electorate. */
  function setElectionVoteMode(state, electionId, mode, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    var nextMode = normaliseVoteMode(mode);
    if (!nextMode) {
      return transitionError('Choose Generate or Manual votes.',
        { election: election });
    }
    var at = nowValue(now);
    election.voteMode = nextMode;
    if (nextMode === 'auto') {
      var presidentBefore = sittingPresidentId(state);
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', at);
      clearElectionResult(state, election, at);
      var restored = restoreVacatedOfficesForElection(state, election.id);
      refreshCabinetAutoVotesAfterGovernmentChange(
        state, presidentBefore, at);
      return { election: election, restored: restored };
    }
    if (!election.votes || typeof election.votes !== 'object') {
      election.votes = {};
    }
    if (Object.keys(election.votes).length === 0) {
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'manual', at);
    } else {
      ensureManualElectorateSnapshot(state, election, at);
    }
    election.tieBreaks = {};
    return { election: election };
  }

  /* Set one voter's manual ranking. Partial rankings are kept
     as incomplete ballots; only a full ranking of every
     candidate counts as formal. */
  function setManualRanking(state, electionId, voterId, ranking, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (election.voteMode !== 'manual') {
      return transitionError('Switch to Manual votes first.',
        { election: election });
    }
    if (!islanderInState(state, voterId)) {
      return transitionError('That voter is not on the island.',
        { election: election });
    }
    ensureManualElectorateSnapshot(state, election, now);
    if (!eligibleVoterIdSet(election)[voterId]) {
      return transitionError(
        'That voter was not in this election electorate.',
        { election: election });
    }
    var ids = candidateIdsFor(election);
    var clean = [];
    (Array.isArray(ranking) ? ranking : []).forEach(function (id) {
      if (ids.indexOf(id) !== -1 && clean.indexOf(id) === -1) {
        clean.push(id);
      }
    });
    if (!election.votes || typeof election.votes !== 'object') {
      election.votes = {};
    }
    election.votes[voterId] = clean;
    election.tieBreaks = {};
    return { election: election, voterId: voterId, ranking: clean };
  }

  /* Regenerate votes from scratch. This is the way back from a
     counted result: the result, any government formed and its
     lifecycle records clear, and whatever this election
     vacated is restored while nothing has replaced it. The
     caller confirms first, as in main. */
  function regenerateElectionVotes(state, electionId, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    var at = nowValue(now);
    var presidentBefore = sittingPresidentId(state);
    election.voteMode = 'auto';
    setGeneratedVotes(state, election,
      generateVotesFor(state, election), 'generated', at);
    clearElectionResult(state, election, at);
    var restored = restoreVacatedOfficesForElection(state, election.id);
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, at);
    return { election: election, restored: restored };
  }

  function lotCountOptions(ballots, ids) {
    var key = 'lot|' + ids.join(',') + '|' + ballots.map(
      function (ballot) { return ballot.join('>'); }).join(';');
    var draw = 0;
    return {
      eliminationTieByLot: true,
      randomFn: function () {
        draw += 1;
        return core.seededRandom(key + '|' + draw);
      }
    };
  }

  function recordedCandidateName(election, candidateId) {
    var foundName = '';
    (election.parties || []).forEach(function (slot) {
      if (slot && slot.leaderId === candidateId &&
          typeof slot.candidateName === 'string' &&
          slot.candidateName.trim()) {
        foundName = slot.candidateName.trim();
      }
    });
    if (foundName) return foundName;
    return candidateId === election.winnerId && election.winnerName
      ? election.winnerName : '';
  }

  /* Count the current ballots without committing anything.
     Elimination ties are decided by lot seeded from the
     ballots, so recounting the same votes eliminates the same
     candidates; only a final-two tie comes back for the caller
     to settle with setElectionTieBreak and preview again.
     conflicts names every candidate whose Mayor win would
     vacate a government role, for the confirmation prompt. */
  function previewElectionCount(state, electionId) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    syncElectionFromManagedParties(state, election);
    var ids = candidateIdsFor(election);
    var expectedCount = Number.isInteger(election.candidateCount)
      ? election.candidateCount : election.parties.length;
    var complete = ids.length === expectedCount &&
      election.parties.length === expectedCount &&
      ids.length >= MIN_CANDIDATE_COUNT &&
      ids.every(function (id, index) {
        return ids.indexOf(id) === index &&
          !!islanderInState(state, id);
      });
    if (!complete) {
      return transitionError(
        'Choose a candidate for every slot first.',
        { election: election, candidateIds: ids,
          conflicts: mayoralCountConflicts(state, election) });
    }
    var ballots = electionBallotsFor(election);
    var result = core.countPreferential(ballots, ids,
      election.tieBreaks || {}, function (id) {
        var person = islanderInState(state, id);
        return person ? person.name
          : (recordedCandidateName(election, id) || null);
      }, lotCountOptions(ballots, ids));
    var cast = (Number(result.formal) || 0) +
      (Number(result.informal) || 0);
    var snapshot = electorateSnapshotFor(election, cast);
    var preview = {
      election: election,
      result: result,
      candidateIds: ids,
      conflicts: mayoralCountConflicts(state, election),
      formal: result.formal,
      informal: result.informal,
      electorateSize: snapshot ? snapshot.size : cast
    };
    if (result.status === 'no-ballots') {
      preview.error = 'No formal votes yet.';
    }
    return preview;
  }

  function setElectionTieBreak(state, electionId, round, winnerId) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    if (!Number.isInteger(round) || round < 1 ||
        candidateIdsFor(election).indexOf(winnerId) === -1) {
      return transitionError('Choose one of the tied candidates.',
        { election: election });
    }
    if (!election.tieBreaks || typeof election.tieBreaks !== 'object') {
      election.tieBreaks = {};
    }
    election.tieBreaks[String(round)] = { winner: winnerId };
    return { election: election };
  }

  /* Commit a previewed count. The count is recomputed from the
     stored ballots, so a result previewed before the votes
     changed cannot land stale; a supplied result that no
     longer matches is refused. Candidate names and the
     electorate snapshot are locked with the result, a Mayor
     winner vacates any government role they hold (the caller
     confirms first using preview conflicts), and an ended
     office this election rebuilds comes back. A President
     winner displaces nobody until a government is formed. */
  function commitElectionCount(state, electionId, suppliedResult, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    if (electionIsCounted(election)) return countedElectionError(election);
    var preview = previewElectionCount(state, electionId);
    if (preview.error) return preview;
    var result = preview.result;
    var expected = suppliedResult && suppliedResult.result
      ? suppliedResult.result : suppliedResult;
    if (expected && (expected.status !== result.status ||
        (expected.winner || null) !== (result.winner || null) ||
        Number(expected.formal) !== Number(result.formal))) {
      return transitionError(
        'The votes changed since this count was previewed. ' +
        'Count again.',
        { election: election, result: result,
          conflicts: preview.conflicts });
    }
    if (result.status === 'tie') {
      return transitionError(
        'The final two are tied. Choose the winner, then count again.',
        { election: election, result: result,
          conflicts: preview.conflicts, tie: result.tie });
    }
    if (result.status !== 'done' || !result.winner) {
      return transitionError('No formal votes yet.',
        { election: election, result: result,
          conflicts: preview.conflicts });
    }
    var winner = islanderInState(state, result.winner);
    var presidentBefore = sittingPresidentId(state);
    var countedAt = nowValue(now);
    election.countResult = JSON.parse(JSON.stringify(result));
    election.countedAt = countedAt;
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : '';
    election.resultStale = false;
    clearReporterSnapshot(election);
    settleReporter(state, election, candidateIds(election));
    election.parties.forEach(function (slot) {
      var person = slot && slot.leaderId
        ? islanderInState(state, slot.leaderId) : null;
      if (person) slot.candidateName = person.name;
    });
    lockElectorateSnapshotForCount(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0),
      countedAt);
    state.activeElectionId = election.id;
    if (!core.isCabinetElection(election) &&
        election.kind === 'office') {
      var key = core.titleKeyOf(election.winnerTitle);
      if (core.isOfficeEnded(state, key)) {
        state.endedOffices = state.endedOffices.filter(function (entry) {
          return entry.titleKey !== key;
        });
      }
    }
    var vacated = applyDualOfficeRuleAfterMayoralWin(state, election);
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, countedAt);
    return { election: election, result: election.countResult,
      conflicts: preview.conflicts, vacated: vacated };
  }

  /* Delete an election with its transfers, retirements, notes
     and government lifecycle. Whatever it vacated is restored
     while nothing has replaced it, and the active election
     falls back to the newest remaining one. */
  function deleteElection(state, electionId, now) {
    var found = findElectionForTransition(state, electionId);
    if (found.failure) return found.failure;
    var election = found.election;
    var presidentBefore = sittingPresidentId(state);
    var transferIds = [];
    state.transfers.forEach(function (transfer) {
      if (transfer.electionId === electionId) {
        transferIds.push(transfer.id);
      }
    });
    state.transfers = state.transfers.filter(function (transfer) {
      return transfer.electionId !== electionId;
    });
    state.retirements = state.retirements.filter(function (entry) {
      if (entry.termId === 'election:' + electionId) return false;
      if (typeof entry.termId === 'string' &&
          entry.termId.indexOf('transfer:') === 0 &&
          transferIds.indexOf(
            entry.termId.slice('transfer:'.length)) !== -1) {
        return false;
      }
      return true;
    });
    Object.keys(state.officialNotes).forEach(function (key) {
      if (key === 'election:' + electionId) {
        delete state.officialNotes[key];
      }
      if (key.indexOf('transfer:') === 0 &&
          transferIds.indexOf(key.slice('transfer:'.length)) !== -1) {
        delete state.officialNotes[key];
      }
    });
    removeAppointmentStories(state, function (story) {
      if (story.kind === 'transfer' &&
          transferIds.indexOf(
            story.sourceKey.slice('transfer:'.length)) !== -1) {
        return true;
      }
      if (story.kind === 'retirement' &&
          (story.termId === 'election:' + electionId ||
            (typeof story.termId === 'string' &&
              story.termId.indexOf('transfer:') === 0 &&
              transferIds.indexOf(
                story.termId.slice('transfer:'.length)) !== -1))) {
        return true;
      }
      return false;
    });
    purgeGovernmentLifecycle(state, electionId);
    state.elections = state.elections.filter(function (entry) {
      return entry.id !== electionId;
    });
    if (state.activeElectionId === electionId) {
      var remaining = state.elections.slice().sort(function (x, y) {
        return (y.createdAt || 0) - (x.createdAt || 0);
      });
      state.activeElectionId = remaining.length ? remaining[0].id : null;
    }
    var restored = restoreVacatedOfficesForElection(state, electionId);
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, now);
    return { election: election, restored: restored };
  }

  /* ---------- Referendums ---------- */

  function referendumIsCounted(ref) {
    return !!(ref && (ref.result || ref.countedAt));
  }

  function countedReferendumError(ref) {
    return transitionError(
      'This referendum has been counted. ' +
      'Regenerate the votes to run it again.',
      { referendum: ref, counted: true });
  }

  function findReferendumForTransition(state, id) {
    if (!ensureStateArrays(state)) {
      return { failure: transitionError('No island state to change.') };
    }
    var ref = referendumInState(state, id);
    if (!ref) {
      return { failure: transitionError(
        'That referendum no longer exists.') };
    }
    if (!ref.stances || typeof ref.stances !== 'object') ref.stances = {};
    if (!ref.ideologyStances ||
        typeof ref.ideologyStances !== 'object') {
      ref.ideologyStances = {};
    }
    if (!ref.votes || typeof ref.votes !== 'object') ref.votes = {};
    return { referendum: ref };
  }

  function createReferendum(state, options, makeId) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    options = options || {};
    if (typeof options === 'string') options = { question: options };
    var question = String(options.question || '').trim() ||
      ('Referendum ' + (state.referendums.length + 1));
    var ref = {
      id: domainUid('r', makeId),
      question: question.slice(0, 120),
      createdAt: nowValue(options.now != null ? options.now
        : options.createdAt),
      countedAt: null,
      stances: {},
      ideologyStances: {},
      voteMode: 'auto',
      votes: {},
      result: null
    };
    /* Main generates auto votes when the referendum page is
       first shown. The shared creator does it straight away,
       so an editor that opens the new referendum can count it
       without a separate generation step. */
    if (state.islanders.length) {
      setGeneratedVotes(state, ref,
        generateReferendumVotesFor(state, ref), 'generated',
        ref.createdAt);
    }
    state.referendums.push(ref);
    return { referendum: ref };
  }

  function updateReferendum(state, id, patch) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    patch = patch || {};
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    if (patch.question != null) {
      var question = String(patch.question).trim();
      if (!question) {
        return transitionError('Give the referendum a question.',
          { referendum: ref, field: 'question' });
      }
      ref.question = question.slice(0, 120);
    }
    return { referendum: ref };
  }

  function normaliseStance(value) {
    var stance = String(value || '').toLowerCase();
    return ['yes', 'maybe', 'no'].indexOf(stance) !== -1 ? stance : '';
  }

  function refreshReferendumAutoVotes(state, ref, now) {
    if (ref.voteMode !== 'auto' || referendumIsCounted(ref)) return false;
    setGeneratedVotes(state, ref, generateReferendumVotesFor(state, ref),
      'generated', nowValue(now));
    return true;
  }

  /* A party stance shapes generated votes, so an auto-mode
     referendum regenerates to match. Manual votes stay as set.
     Leaderless parties can still take a stance. */
  function setReferendumStance(state, id, partyId, stance, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    if (!partyInState(state, partyId)) {
      return transitionError('That party no longer exists.',
        { referendum: ref });
    }
    var value = normaliseStance(stance);
    if (!value) {
      return transitionError('Choose Yes, Maybe or No.',
        { referendum: ref });
    }
    ref.stances[partyId] = value;
    refreshReferendumAutoVotes(state, ref, now);
    return { referendum: ref };
  }

  function setReferendumIdeologyStance(state, id, ideology, stance, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    var cleanIdeology = core.normaliseIdeology(
      typeof ideology === 'string' ? parseInt(ideology, 10) : ideology);
    if (cleanIdeology === null) {
      return transitionError('Choose an ideology group.',
        { referendum: ref });
    }
    var value = normaliseStance(stance);
    if (!value) {
      return transitionError('Choose Yes, Maybe or No.',
        { referendum: ref });
    }
    ref.ideologyStances[String(cleanIdeology)] = value;
    refreshReferendumAutoVotes(state, ref, now);
    return { referendum: ref };
  }

  function clearReferendumResult(ref) {
    ref.result = null;
    ref.countedAt = null;
    delete ref.ideologyBreakdown;
    delete ref.partyBreakdown;
    delete ref.countedVotes;
    clearReporterSnapshot(ref);
  }

  /* Switch between Generate and Manual. The caller confirms
     first when Manual votes would be replaced, as in main.
     Switching to Manual with no votes seeds editable generated
     votes and fixes the electorate. */
  function setReferendumVoteMode(state, id, mode, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    var nextMode = normaliseVoteMode(mode);
    if (!nextMode) {
      return transitionError('Choose Generate or Manual votes.',
        { referendum: ref });
    }
    var at = nowValue(now);
    ref.voteMode = nextMode;
    if (nextMode === 'auto') {
      setGeneratedVotes(state, ref,
        generateReferendumVotesFor(state, ref), 'generated', at);
      clearReferendumResult(ref);
    } else if (Object.keys(ref.votes).length === 0) {
      setGeneratedVotes(state, ref,
        generateReferendumVotesFor(state, ref), 'manual', at);
    } else {
      ensureManualElectorateSnapshot(state, ref, at);
    }
    return { referendum: ref };
  }

  function setReferendumManualVote(state, id, voterId, vote, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    if (ref.voteMode !== 'manual') {
      return transitionError('Switch to Manual votes first.',
        { referendum: ref });
    }
    if (!islanderInState(state, voterId)) {
      return transitionError('That voter is not on the island.',
        { referendum: ref });
    }
    var value = vote == null || vote === ''
      ? '' : normaliseStance(vote);
    if (value === 'maybe' || (vote && !value)) {
      return transitionError('Choose Yes or No.', { referendum: ref });
    }
    ensureManualElectorateSnapshot(state, ref, now);
    if (!eligibleVoterIdSet(ref)[voterId]) {
      return transitionError(
        'That voter was not in this referendum electorate.',
        { referendum: ref });
    }
    if (value) ref.votes[voterId] = value;
    else delete ref.votes[voterId];
    return { referendum: ref, voterId: voterId, vote: value || null };
  }

  /* Regenerate votes from scratch, clearing a counted result
     and its snapshots. The caller confirms first, as in main. */
  function regenerateReferendumVotes(state, id, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    ref.voteMode = 'auto';
    setGeneratedVotes(state, ref, generateReferendumVotesFor(state, ref),
      'generated', nowValue(now));
    clearReferendumResult(ref);
    return { referendum: ref };
  }

  /* How each ideology group voted. Counted referendums store
     this as a snapshot, so later ideology edits do not rewrite
     the counted breakdown. Groups with no votes are left out. */
  function referendumIdeologyBreakdown(state, ref) {
    if (!ensureStateArrays(state) || !ref) return [];
    var rows = [];
    var eligible = eligibleVoterIdSet(ref);
    (core.IDEOLOGY_LABELS || []).forEach(function (label, index) {
      var ideology = index - 2;
      var yes = 0;
      var no = 0;
      state.islanders.forEach(function (person) {
        if (!eligible[person.id]) return;
        if (core.normaliseIdeology(person.ideology) !== ideology) return;
        if (ref.votes[person.id] === 'yes') yes++;
        else if (ref.votes[person.id] === 'no') no++;
      });
      if (!yes && !no) return;
      rows.push({
        ideology: ideology,
        stance: core.referendumIdeologyStanceFor(ref, ideology),
        yes: yes,
        no: no
      });
    });
    return rows;
  }

  /* How each party voted, snapshotted at the count: identity,
     colour, logo, stance and the voters in each row, so later
     party edits, membership moves or deletion do not rewrite
     it. The generic Independent row stays generic. */
  function referendumPartyBreakdown(state, ref) {
    if (!ensureStateArrays(state) || !ref) return [];
    var eligible = eligibleVoterIdSet(ref);
    var rows = [];
    state.parties.forEach(function (party) {
      var members = (party.memberIds || []).filter(function (memberId) {
        return !!eligible[memberId] &&
          !!islanderInState(state, memberId);
      });
      if (party.leaderId && eligible[party.leaderId] &&
          islanderInState(state, party.leaderId) &&
          members.indexOf(party.leaderId) === -1) {
        members.unshift(party.leaderId);
      }
      if (!members.length) return;
      var row = {
        partyId: party.id,
        name: party.name || 'Unnamed party',
        colour: partyColourValue(party),
        logoId: typeof party.logoId === 'number' ? party.logoId : null,
        stance: core.referendumStanceFor(ref, party.id),
        yes: 0,
        no: 0,
        voterIds: []
      };
      members.forEach(function (memberId) {
        if (ref.votes[memberId] === 'yes' ||
            ref.votes[memberId] === 'no') {
          row[ref.votes[memberId]]++;
          row.voterIds.push(memberId);
        }
      });
      rows.push(row);
    });
    var independents = state.islanders.filter(function (person) {
      return !!eligible[person.id] && !partyForIslander(state, person.id);
    });
    if (independents.length) {
      var independentRow = {
        partyId: '', name: 'Independent', colour: null, logoId: null,
        stance: 'maybe', yes: 0, no: 0, voterIds: []
      };
      independents.forEach(function (person) {
        if (ref.votes[person.id] === 'yes' ||
            ref.votes[person.id] === 'no') {
          independentRow[ref.votes[person.id]]++;
          independentRow.voterIds.push(person.id);
        }
      });
      rows.push(independentRow);
    }
    return rows;
  }

  /* Count the eligible votes and lock the result with its
     electorate, breakdown and counted-ballot snapshots. Yes
     needs more than half; exactly half does not pass. */
  function countReferendum(state, id, now) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    var ref = found.referendum;
    if (referendumIsCounted(ref)) return countedReferendumError(ref);
    if (ref.voteMode === 'auto' &&
        Object.keys(ref.votes || {}).length === 0) {
      setGeneratedVotes(state, ref,
        generateReferendumVotesFor(state, ref), 'generated',
        nowValue(now));
    }
    var eligibleVotes = referendumVotesForElectorate(ref);
    var tally = core.tallyReferendumVotes({ votes: eligibleVotes });
    if (!tally.yes && !tally.no) {
      return transitionError(
        'No votes yet. Generate or set the votes first.',
        { referendum: ref });
    }
    var countedAt = nowValue(now);
    ref.result = { yes: tally.yes, no: tally.no };
    ref.countedAt = countedAt;
    clearReporterSnapshot(ref);
    settleReporter(state, ref, []);
    lockElectorateSnapshotForCount(
      ref, tally.yes + tally.no, countedAt);
    ref.ideologyBreakdown = referendumIdeologyBreakdown(state, ref);
    ref.partyBreakdown = referendumPartyBreakdown(state, ref);
    ref.countedVotes = {};
    Object.keys(eligibleVotes).forEach(function (voterId) {
      ref.countedVotes[voterId] = eligibleVotes[voterId];
    });
    var snapshot = electorateSnapshotFor(ref, tally.yes + tally.no);
    return {
      referendum: ref,
      result: ref.result,
      outcome: core.referendumOutcome(tally),
      outcomeLabel: core.referendumOutcomeLabel(
        core.referendumOutcome(tally)),
      electorateSize: snapshot ? snapshot.size : tally.yes + tally.no
    };
  }

  function deleteReferendum(state, id) {
    var found = findReferendumForTransition(state, id);
    if (found.failure) return found.failure;
    state.referendums = state.referendums.filter(function (ref) {
      return ref.id !== id;
    });
    return { referendum: found.referendum };
  }

  /* ---------- Islanders, officials, formation, onboarding ----------
     Phase 6 shared transitions. Main delegates to these and beta
     calls them directly, so a resident edit, an appointment, a
     retirement, a transfer, a dissolution, a formation and a
     finished setup write exactly the same save shape in both
     shells. Counted elections and referendums are historical
     snapshots: deleting a resident never rewrites them, while
     uncounted votes stay live and update. */

  function regenerateUncountedAutoVotes(state, now) {
    if (!ensureStateArrays(state)) return false;
    var at = nowValue(now);
    state.elections.forEach(function (election) {
      if (electionIsCounted(election) ||
          election.voteMode === 'manual') return;
      if (candidateIdsFor(election).length < MIN_CANDIDATE_COUNT) {
        return;
      }
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', at);
      election.tieBreaks = {};
    });
    regenerateUncountedAutoReferendumVotes(state, at);
    return true;
  }

  /* Add or edit one islander. Name and personality are required;
     family follows the type. A new islander's outlook is
     generated from their personality and only editable later.
     miiShareUrl arrives already parsed and normalised by the
     caller (identity.js owns that URL shape); sharing one Mii
     with another resident is allowed for twins but returns a
     warning first unless confirmDuplicateMii is set. Name,
     personality and outlook shape generated votes, so changing
     them rebuilds uncounted auto votes. A portrait-only edit
     does not reshuffle stored ballots. */
  function saveIslander(state, input, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    input = input || {};
    var name = String(input.name || '').trim();
    var type = String(input.type || '').trim();
    if (!name) {
      return transitionError('Give the islander a name.',
        { field: 'name' });
    }
    if (!type || !(core.TYPE_TO_FAMILY || {})[type]) {
      return transitionError('Choose a personality.',
        { field: 'type' });
    }
    var miiShareUrl = String(input.miiShareUrl || '').trim();
    var existing = input.id ? islanderInState(state, input.id) : null;
    if (input.id && !existing) {
      return transitionError('That islander no longer exists.',
        { field: 'name' });
    }
    if (miiShareUrl && !input.confirmDuplicateMii) {
      var otherUser = null;
      state.islanders.forEach(function (other) {
        if (other.id !== (existing ? existing.id : null) &&
            other.miiShareUrl === miiShareUrl) otherUser = other;
      });
      if (otherUser) {
        return transitionError(otherUser.name +
          ' already uses this Mii. If they are twins, that is ' +
          'fine. Save again to confirm.',
          { field: 'miiShareUrl', duplicateMii: true,
            duplicateName: otherUser.name });
      }
    }
    var voteShapingChange = false;
    var person;
    if (existing) {
      var editedIdeology = input.ideology === undefined
        ? null : core.normaliseIdeology(input.ideology);
      voteShapingChange = existing.name !== name ||
        existing.type !== type ||
        (editedIdeology !== null &&
          existing.ideology !== editedIdeology);
      existing.name = name;
      existing.type = type;
      existing.family = core.TYPE_TO_FAMILY[type];
      existing.miiShareUrl = miiShareUrl;
      if (editedIdeology !== null) existing.ideology = editedIdeology;
      person = existing;
    } else {
      person = {
        id: domainUid('m', makeId),
        name: name,
        type: type,
        family: core.TYPE_TO_FAMILY[type],
        miiShareUrl: miiShareUrl,
        ideology: core.generateIdeology(type)
      };
      state.islanders.push(person);
      voteShapingChange = true;
    }
    if (voteShapingChange && input.regenerateVotes !== false) {
      regenerateUncountedAutoVotes(state, now);
    }
    return { islander: person,
      voteShapingChange: voteShapingChange };
  }

  /* What a resident is involved in, for delete confirmations:
     party Leader, Deputy Leader or member, candidate, winner,
     minister, President and office holder, with counted results
     named as keeping the person's name. */
  function describeIslanderInvolvement(state, id) {
    if (!ensureStateArrays(state)) return [];
    var person = islanderInState(state, id);
    var name = person ? person.name : 'This resident';
    var lines = [];
    state.parties.forEach(function (party) {
      if (partyLeaderId(party) === id) {
        lines.push(name + ' is Leader of the ' +
          (party.name || 'Unnamed party') + '.');
      } else if (partyDeputyLeaderId(party) === id) {
        lines.push(name + ' is Deputy Leader of the ' +
          (party.name || 'Unnamed party') +
          '. The next member will become Deputy Leader.');
      } else if ((party.memberIds || []).indexOf(id) !== -1) {
        lines.push(name + ' is a member of the ' +
          (party.name || 'Unnamed party') + '.');
      }
    });
    state.elections.forEach(function (election) {
      var isCandidate = false;
      var isWinner = election.winnerId === id;
      (election.parties || []).forEach(function (slot) {
        if (slot.leaderId === id) isCandidate = true;
      });
      if (core.isCabinetElection(election)) {
        var formation = election.formation;
        var ministerEntry = null;
        if (formation) {
          (formation.cabinet || []).forEach(function (entry) {
            if (entry.ministerId === id) ministerEntry = entry;
          });
        }
        if (formation && formation.presidentId === id) {
          lines.push(name + ' formed the government from ' +
            election.name + ' as ' +
            (election.winnerTitle || 'President') +
            '. The result and history will keep ' + name +
            "'s name, but " + name +
            ' will no longer be an islander. The role can then ' +
            'be retired and a replacement appointed.');
        } else if (ministerEntry) {
          lines.push(name + ' is ' + ministerEntry.title +
            ' in the government from ' + election.name +
            '. The result, ministry and history will keep ' +
            name + "'s name, but " + name +
            ' will no longer be an islander. The portfolio can ' +
            'then be retired and a replacement appointed.');
        } else if (isWinner && election.countedAt) {
          lines.push(name + ' was elected ' +
            (election.winnerTitle || 'President') + ' in ' +
            election.name + ' and is still to form a government. ' +
            'The result will keep ' + name + "'s name, but " +
            name + ' will no longer be an islander.');
        } else if (isCandidate && election.countedAt) {
          lines.push(name + ' was a candidate in ' +
            election.name + '. The result' +
            (formation ? ', government' : '') +
            ' and history will keep ' + name + "'s name, but " +
            name + ' will no longer be an islander.');
        } else if (isCandidate) {
          lines.push(name + ' is standing for ' +
            (election.winnerTitle || 'President') + ' in ' +
            election.name + '.');
        }
        return;
      }
      if (isWinner) {
        lines.push(name + ' is the winner of ' + election.name +
          '. The result will keep ' + name + "'s name, but " +
          name + ' will no longer be an islander.');
      } else if (isCandidate && election.countResult) {
        lines.push(name + ' was a candidate in ' + election.name +
          '. The result and history will keep ' + name +
          "'s name, but " + name +
          ' will no longer be an islander.');
      } else if (isCandidate) {
        lines.push(name + ' is a candidate in ' + election.name +
          '.');
      }
    });
    core.officesFor(state).forEach(function (office) {
      if (office.ended) return;
      var holder = office.lastHolder;
      if (holder && holder.winnerId === id &&
          (!holder.election || holder.election.winnerId !== id)) {
        lines.push(name + ' currently holds the ' +
          office.displayTitle + ' office' +
          (holder.appointed
            ? ' as an appointed official. The appointment will ' +
              'keep ' + name + "'s name and party record, but " +
              name + ' will no longer be an islander.'
            : '.'));
      }
    });
    var government = core.currentGovernment(state);
    if (government) {
      if (government.president.holder &&
          government.president.holder.holderId === id) {
        lines.push(name + ' is the current ' +
          government.leaderTitle + '. The role will keep ' +
          name + "'s name until it is transferred, retired or " +
          'the government is dissolved.');
      }
      government.cabinet.forEach(function (entry) {
        if (!entry.holder || entry.holder.holderId !== id) return;
        var announced = null;
        ((government.election.formation || {}).cabinet || [])
          .forEach(function (item) {
            if (item.id === entry.portfolioId) announced = item;
          });
        if (announced && announced.ministerId === id) return;
        lines.push(name + ' currently holds the ' +
          entry.displayTitle + ' portfolio. The role will keep ' +
          name + "'s name until it is retired or the " +
          'government is dissolved.');
      });
    }
    var countedVotes = 0;
    state.referendums.forEach(function (ref) {
      if (ref.result && ref.countedVotes &&
          (ref.countedVotes[id] === 'yes' ||
            ref.countedVotes[id] === 'no')) countedVotes++;
    });
    state.elections.forEach(function (election) {
      if (election.countResult && election.votes &&
          Array.isArray(election.votes[id])) countedVotes++;
    });
    if (countedVotes > 0) {
      lines.push(name + ' voted in ' + countedVotes + ' counted ' +
        (countedVotes === 1 ? 'result' : 'results') +
        '. Counted results remain as recorded.');
    }
    return lines;
  }

  /* Remove one resident. Parties lose them as Leader, Deputy
     Leader or member (removing the Deputy promotes the next
     ranked member; removing the Leader leaves the party
     leaderless with the Deputy in place). A counted election is
     fully historical: named candidates keep their slot and
     recorded name, ballots, totals, rounds, 2PP, government
     and History stand. An uncounted election stays live: the
     slot clears, the ballot goes, and its votes are repaired.
     A counted referendum keeps result, breakdowns, counted
     ballots and electorate; an uncounted one loses the vote. */
  function removeIslander(state, id, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var removedIslander = islanderInState(state, id);
    if (!removedIslander) {
      return transitionError('That islander no longer exists.');
    }
    var at = nowValue(now);
    var removedCandidateFrom = [];
    var leaderlessAutoElections = [];
    state.elections.forEach(function (election) {
      (election.parties || []).forEach(function (slot) {
        if (slot.leaderId === id && !electionIsCounted(election)) {
          removedCandidateFrom.push(election);
        }
        if (slot.partyLeaderId === id && slot.leaderId !== id &&
            !electionIsCounted(election) &&
            election.voteMode !== 'manual' &&
            leaderlessAutoElections.indexOf(election) === -1) {
          leaderlessAutoElections.push(election);
        }
      });
    });
    state.islanders = state.islanders.filter(function (person) {
      return person.id !== id;
    });
    state.parties.forEach(function (party) {
      var wasDeputyLeader = partyDeputyLeaderId(party) === id;
      if (party.leaderId === id) party.leaderId = '';
      if (party.deputyLeaderId === id) party.deputyLeaderId = '';
      party.memberIds = core.rankedMemberIds(
        (party.memberIds || []).filter(function (memberId) {
          return memberId !== id;
        }), party.leaderId, party.deputyLeaderId);
      if (wasDeputyLeader && party.leaderId) {
        party.deputyLeaderId = party.memberIds.length > 1
          ? party.memberIds[1] : '';
      }
    });
    /* Let uncounted slots follow a promoted Deputy Leader
       before the deleted candidate is cleared below. Counted
       slots never sync. */
    syncAllElectionsFromManagedParties(state);
    state.elections.forEach(function (election) {
      var counted = electionIsCounted(election);
      (election.parties || []).forEach(function (slot) {
        if (slot.leaderId === id) {
          if (counted) {
            slot.candidateName = removedIslander.name;
          } else {
            slot.leaderId = '';
            delete slot.candidateName;
          }
        }
        if (slot.partyLeaderId === id && !counted) {
          slot.partyLeaderId = '';
        }
        if (slot.partyDeputyLeaderId === id && !counted) {
          slot.partyDeputyLeaderId = '';
        }
        if (!counted) {
          slot.memberIds = (slot.memberIds || [])
            .filter(function (memberId) { return memberId !== id; });
        }
      });
      if (election.votes && !counted) delete election.votes[id];
    });
    state.referendums.forEach(function (ref) {
      /* The live vote goes; a counted referendum keeps its
         result, breakdowns and countedVotes snapshot exactly
         as recorded, matching main. */
      if (ref.votes) delete ref.votes[id];
    });
    removedCandidateFrom.forEach(function (election) {
      election.tieBreaks = {};
      if (election.voteMode === 'auto') {
        setGeneratedVotes(state, election,
          generateVotesFor(state, election), 'generated', at);
      } else {
        Object.keys(election.votes || {}).forEach(function (voterId) {
          election.votes[voterId] = election.votes[voterId]
            .filter(function (candidateId) {
              return candidateId !== id;
            });
        });
      }
    });
    leaderlessAutoElections.forEach(function (election) {
      if (removedCandidateFrom.indexOf(election) !== -1) return;
      if (candidateIdsFor(election).length < MIN_CANDIDATE_COUNT) {
        return;
      }
      setGeneratedVotes(state, election,
        generateVotesFor(state, election), 'generated', at);
      election.tieBreaks = {};
    });
    return { islander: removedIslander };
  }

  /* The party identity snapshot stored on an appointment or an
     appointed transfer, so the record keeps name, colour and
     logo even if the party or person later changes. */
  function affiliationSnapshot(state, person) {
    var party = partyForIslander(state, person.id);
    if (party) {
      return { id: party.id, partyId: party.id, name: party.name,
        colour: partyColourValue(party), logoId: party.logoId,
        isIndependent: false, leaderId: person.id,
        memberIds: [person.id] };
    }
    return { id: '', partyId: '',
      name: historyIndependentDisplayName(person.name),
      colour: '#757575', logoId: 0, isIndependent: true,
      leaderId: person.id, memberIds: [person.id] };
  }

  function officeRecordFor(state, titleKey) {
    var found = null;
    core.officesFor(state).forEach(function (office) {
      if (office.titleKey === titleKey) found = office;
    });
    return found;
  }

  /* ---------- Appointment stories ----------
     MNN appointment, transfer, retirement, dissolution and
     ended-role articles. New events store one publication
     snapshot in state.appointmentStories at registration, so
     the article keeps the person, party, title, island, flag
     and reporter as they were even after later renames or
     deletions. Events recorded before snapshots existed are
     derived from the lifecycle records at read time and
     credited to the MNN Editorial; no date, reason or
     reporter is invented for them. Cabinet ministers at
     formation share the government election article and get
     no individual story, new or retroactive. A rename alone
     is not a story. */

  function storyFlagIndex(state) {
    if (state && Number.isInteger(state.islandFlagId) &&
        state.islandFlagId >= 0 && state.islandFlagId < 30) {
      return state.islandFlagId;
    }
    return (Number(state && state.createdAt) >>> 0) % 30;
  }

  function storyPartySnapshot(party, personName) {
    party = party || {};
    var independent = !!party.isIndependent ||
      (!party.partyId && !party.id &&
        String(party.name || '').toLocaleLowerCase() ===
          'independent');
    var name = String(party.name || '').trim();
    if (independent) {
      name = name && name.toLocaleLowerCase() !== 'independent'
        ? name : historyIndependentDisplayName(personName || '');
    }
    return {
      partyId: party.partyId || party.id || '',
      name: name || 'Party',
      colour: typeof party.colour === 'string' && party.colour
        ? party.colour : '#757575',
      logoId: typeof party.logoId === 'number' ? party.logoId : null,
      isIndependent: independent
    };
  }

  function storyLeader(personId, personName, party) {
    var snapshot = storyPartySnapshot(party, personName);
    return {
      personId: personId || '',
      name: personName || '',
      partyId: snapshot.partyId,
      partyName: snapshot.name,
      colour: snapshot.colour,
      logoId: snapshot.logoId,
      isIndependent: snapshot.isIndependent
    };
  }

  /* The party recorded for one office term, from the record
     that started it: an appointment snapshot, a transfer
     snapshot, or the election slot that won the office. */
  function storyPartyForTermId(state, termId, personId, personName) {
    var id = String(termId || '');
    if (id.indexOf('appointment:') === 0) {
      var appointment = (state.appointments || []).filter(
        function (entry) {
          return entry.id === id.slice('appointment:'.length);
        })[0];
      if (appointment) {
        return storyPartySnapshot(appointment.party, personName);
      }
    }
    if (id.indexOf('transfer:') === 0) {
      var transfer = (state.transfers || []).filter(
        function (entry) {
          return entry.id === id.slice('transfer:'.length);
        })[0];
      if (transfer && transfer.party) {
        return storyPartySnapshot(transfer.party, personName);
      }
      if (transfer && transfer.electionId) {
        return storyPartyForElection(state, transfer.electionId,
          transfer.fromId, transfer.fromName);
      }
    }
    if (id.indexOf('election:') === 0) {
      return storyPartyForElection(state,
        id.slice('election:'.length), personId, personName);
    }
    return storyPartySnapshot(null, personName);
  }

  function storyPartyForElection(state, electionId, personId,
      personName) {
    var election = electionInState(state, electionId);
    if (!election) return storyPartySnapshot(null, personName);
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === personId) slot = entry;
    });
    if (!slot) {
      (election.parties || []).forEach(function (entry) {
        if (entry.leaderId === election.winnerId) slot = entry;
      });
    }
    if (!slot) return storyPartySnapshot(null, personName);
    return storyPartySnapshot({
      partyId: slot.partyId || slot.deletedPartyId || '',
      name: core.isIndependentSlot(slot)
        ? historyIndependentDisplayName(personName || slot.candidateName)
        : slot.name,
      colour: partyColourValue(slot),
      logoId: slot.logoId,
      isIndependent: core.isIndependentSlot(slot)
    }, personName);
  }

  /* A government party as recorded at formation. The stored
     governing snapshot wins, then a cabinet announcement for
     the same key, then the live party only as a last resort
     for records that carry no snapshot at all. */
  function storyGovernmentParty(state, election, partyKey,
      personName) {
    var formation = election && election.formation;
    var found = null;
    ((formation && formation.governingParties) || [])
      .forEach(function (entry) {
        if (entry.key === partyKey || entry.partyId === partyKey) {
          found = entry;
        }
      });
    if (found) return storyPartySnapshot(found, personName);
    ((formation && formation.cabinet) || []).forEach(
      function (entry) {
        if (!found && entry.ministerPartyKey === partyKey) {
          found = {
            partyId: core.isIndependentPartyKey(partyKey)
              ? '' : partyKey,
            name: entry.ministerPartyName,
            colour: entry.colour,
            logoId: entry.logoId,
            isIndependent: core.isIndependentPartyKey(partyKey)
          };
        }
      });
    if (found) return storyPartySnapshot(found, personName);
    if (core.isIndependentPartyKey(partyKey || '')) {
      return storyPartySnapshot({ isIndependent: true }, personName);
    }
    var party = partyInState(state, partyKey);
    if (party) {
      return storyPartySnapshot({
        partyId: party.id, name: party.name,
        colour: partyColourValue(party), logoId: party.logoId,
        isIndependent: false
      }, personName);
    }
    return storyPartySnapshot(null, personName);
  }

  function storyGovernmentTitle(election, role, portfolioId) {
    if (role === 'president') return leaderTitleOf(election);
    var title = '';
    (((election || {}).formation || {}).cabinet || [])
      .forEach(function (entry) {
        if (entry.id === portfolioId) title = entry.title || '';
      });
    return title || 'Portfolio';
  }

  function storyGoverningLeaders(state, election) {
    var formation = election && election.formation;
    var leaders = ((formation && formation.governingParties) || [])
      .map(function (entry) {
        var party = storyPartySnapshot(entry, entry.leaderName);
        return {
          personId: entry.leaderId || '',
          name: entry.leaderName || entry.candidateName || '',
          partyId: party.partyId,
          partyName: party.name,
          colour: party.colour,
          logoId: party.logoId,
          isIndependent: party.isIndependent
        };
      })
      .filter(function (leader) { return leader.name; });
    if (!leaders.length && formation && formation.presidentName) {
      leaders = [storyLeader(formation.presidentId,
        formation.presidentName,
        storyGovernmentParty(state, election,
          formation.presidentPartyKey, formation.presidentName))];
    }
    return leaders;
  }

  function storyGoverningNames(election) {
    var formation = election && election.formation;
    return ((formation && formation.governingParties) || [])
      .map(function (entry) {
        return storyPartySnapshot(entry, entry.leaderName).name;
      })
      .filter(Boolean);
  }

  function storyJoinNames(names) {
    var clean = (names || []).filter(Boolean);
    if (clean.length < 2) return clean.join('');
    return clean.slice(0, -1).join(', ') + ' and ' +
      clean[clean.length - 1];
  }

  function storyVacatedNote(cause, personName, title) {
    var kind = cause && cause.kind;
    if (kind === 'mayor-election' || kind === 'mayor-appointment' ||
        kind === 'mayor-transfer') {
      return personName + ' vacated the role after becoming ' +
        'Mayor.';
    }
    if (kind === 'government-formation' ||
        kind === 'government-appointment' ||
        kind === 'government-transfer') {
      return personName + ' vacated the ' + title +
        ' office after taking a government role.';
    }
    return '';
  }


  /* ---------- Appointment attribution ----------
     Sean's rule: an appointment is made by the current
     government. With no formed government, a President-elect
     appoints; with neither, the island appoints. The snapshot
     is captured at appointment time for new records and
     derived from lifecycle timing for older records, never
     from current party names alone. */
  function appointerPossessive(name) {
    var clean = String(name || '').trim();
    if (!clean) return '';
    return clean + (/s$/i.test(clean) ? "'" : "'s");
  }

  function appointerLabel(appointer) {
    if (!appointer || typeof appointer !== 'object') return '';
    if (appointer.label) return appointer.label;
    if (appointer.kind === 'government') {
      var names = (appointer.governingParties || []).map(
        function (party) { return party.name; }).filter(Boolean);
      var parties = storyJoinNames(names);
      if (appointer.presidentName && parties &&
          !(names.length === 1 &&
            /^Independent \(/.test(names[0]))) {
        return appointerPossessive(appointer.presidentName) +
          ' ' + parties + ' government';
      }
      if (appointer.presidentName) {
        return appointerPossessive(appointer.presidentName) +
          ' government';
      }
      return parties ? 'the ' + parties + ' government'
        : 'the current government';
    }
    if (appointer.kind === 'president-elect') {
      return (appointer.leaderTitle || 'President') + '-elect ' +
        (appointer.presidentName || '');
    }
    if (appointer.kind === 'island') {
      return appointer.islandName || 'the island';
    }
    return '';
  }

  function appointerSentence(appointer) {
    var label = appointerLabel(appointer);
    return label ? 'Appointed by ' + label : '';
  }

  function governmentAppointerSnapshot(state, government, at) {
    var president = null;
    (government.president.terms || []).forEach(function (term) {
      if (term.startedAt <= at &&
          (!term.endAt || at < term.endAt ||
            (at === term.endAt && government.endAt === at))) {
        president = term;
      }
    });
    if (!president && government.president.holder &&
        typeof at !== 'number') {
      president = government.president.holder;
    }
    var parties = (government.governingParties || []).map(
      function (party) {
        var personName = party.leaderName || party.candidateName ||
          (president && president.partyKey === party.key
            ? president.holderName : '');
        var snapshot = storyPartySnapshot(party, personName);
        return {
          key: party.key || snapshot.partyId || '',
          partyId: snapshot.partyId,
          name: snapshot.name,
          colour: snapshot.colour,
          logoId: snapshot.logoId,
          isIndependent: snapshot.isIndependent,
          leaderId: party.leaderId || '',
          leaderName: party.leaderName || ''
        };
      });
    var appointer = {
      kind: 'government',
      at: at,
      electionId: government.electionId || '',
      formedAt: government.formedAt || null,
      presidentId: president ? president.holderId : '',
      presidentName: president ? president.holderName : '',
      leaderTitle: government.leaderTitle || 'President',
      governingParties: parties
    };
    appointer.label = appointerLabel(appointer);
    return appointer;
  }

  function presidentElectAt(state, at) {
    var pending = ((state && state.elections) || []).filter(
      function (election) {
        return core.isCabinetElection(election) &&
          election.countedAt && election.winnerId &&
          election.countedAt <= at &&
          (!election.formation ||
            (election.formation.formedAt || 0) > at);
      }).sort(function (a, b) {
        return b.countedAt - a.countedAt;
      });
    return pending[0] || null;
  }

  function appointerAt(state, at) {
    var when = typeof at === 'number' && isFinite(at)
      ? at : Date.now();
    var governments = core.buildGovernmentHistory(state);
    var government = null;
    governments.forEach(function (entry) {
      if (government) return;
      if (entry.formedAt <= when &&
          (!entry.endAt || when < entry.endAt ||
            when === entry.endAt)) {
        government = entry;
      }
    });
    /* At an exact successor formation moment the new
       government is the appointer for later actions in that
       same millisecond; an appointment that itself dissolved
       the old government is captured before mutation by the
       transition, so it keeps the old snapshot. */
    governments.forEach(function (entry) {
      if (entry.formedAt === when) government = entry;
    });
    if (government) {
      return governmentAppointerSnapshot(state, government, when);
    }
    var elect = presidentElectAt(state, when);
    if (elect) {
      var party = storyPartyForElection(state, elect.id,
        elect.winnerId, elect.winnerName);
      var appointer = {
        kind: 'president-elect',
        at: when,
        electionId: elect.id,
        presidentId: elect.winnerId || '',
        presidentName: elect.winnerName || '',
        leaderTitle: leaderTitleOf(elect),
        governingParties: [Object.assign({ key: party.partyId },
          party)]
      };
      appointer.label = appointerLabel(appointer);
      return appointer;
    }
    var island = {
      kind: 'island', at: when,
      islandName: state && state.islandName
        ? state.islandName : '',
      presidentId: '', presidentName: '',
      governingParties: []
    };
    island.label = appointerLabel(island);
    return island;
  }

  function currentAppointer(state, at) {
    return appointerAt(state,
      typeof at === 'number' ? at : Date.now());
  }

  function appointerParticipants(appointer) {
    if (!appointer) return [];
    var ids = [appointer.presidentId];
    (appointer.governingParties || []).forEach(function (party) {
      ids.push(party.leaderId);
    });
    return ids.filter(Boolean);
  }

  function storedAppointer(value) {
    return value && typeof value === 'object' &&
      (value.kind === 'government' ||
        value.kind === 'president-elect' ||
        value.kind === 'island')
      ? value : null;
  }

  /* Appointer for a current or historical term. Stored
     snapshots win; older terms derive from who held power
     when the term started. Elected and ordinary party
     transfer terms return null. */
  function appointerForTerm(state, term) {
    if (!term) return null;
    if (storedAppointer(term.appointer)) return term.appointer;
    var startedAt = typeof term.startedAt === 'number'
      ? term.startedAt : term.electedAt;
    if (term.viaAppointment || term.appointed) {
      return appointerAt(state, startedAt);
    }
    if (term.termId &&
        String(term.termId).indexOf('appointment:') === 0) {
      return appointerAt(state, startedAt);
    }
    return null;
  }

  function officeBenchKind(office) {
    var title = String((office && office.displayTitle) ||
      (office && office.title) || '').trim().toLocaleLowerCase();
    if (office && office.titleKey === MAYOR_TITLE_KEY) return 'mayor';
    if (title === 'opposition leader' ||
        title === 'leader of the opposition') return 'opposition';
    if (title === 'supreme judge' || title === 'chief justice' ||
        /(^|\s)judge$/.test(title) ||
        title === 'associate justice' || title === 'justice') {
      return 'judicial';
    }
    return office && office.appointed ? 'appointed' : 'elected';
  }

  /* Chamber seat geometry (v253). Positions are percentages
     of the stage, ordered left to right along the back arc
     then the front arc, so cabinet order grouped by governing
     party stays contiguous around the chamber. Arcs sit low
     over the desk rows in the background photo, back arc
     clear of the wall; narrow seats use two arcs from four
     portfolios so label plates never collide at phone width.
     President sits front centre at the central desk. */
  /* Horseshoe around a central President: ministers sit
     in an arc facing the middle, open at the bottom. */
  var CHAMBER_SEATS_WIDE = {
    1: [[50, 20]],
    2: [[28, 26], [72, 26]],
    3: [[18, 44], [50, 20], [82, 44]],
    4: [[14, 52], [32, 24], [68, 24], [86, 52]],
    5: [[12, 60], [22, 30], [50, 18], [78, 30], [88, 60]],
    6: [[11, 68], [17, 34], [36, 17], [64, 17], [83, 34],
        [89, 68]],
    7: [[11, 66], [15, 38], [32, 19], [50, 15], [68, 19],
        [85, 38], [89, 66]],
    8: [[10, 72], [13, 48], [24, 20], [42, 14], [58, 14],
        [76, 20], [87, 48], [90, 72]]
  };
  var CHAMBER_SEATS_NARROW = {
    1: [[50, 18]],
    2: [[26, 24], [74, 24]],
    3: [[16, 42], [50, 18], [84, 42]],
    4: [[14, 50], [34, 22], [66, 22], [86, 50]],
    5: [[12, 58], [20, 28], [50, 16], [80, 28], [88, 58]],
    6: [[12, 66], [15, 34], [33, 14], [67, 14], [85, 34],
        [88, 66]],
    7: [[12, 68], [14, 40], [26, 14], [50, 12], [74, 14],
        [86, 40], [88, 68]],
    8: [[12, 76], [12, 52], [16, 26], [38, 11], [62, 11],
        [84, 26], [88, 52], [88, 76]]
  };
  function chamberSeatPositions(count, narrow) {
    var table = narrow ? CHAMBER_SEATS_NARROW
      : CHAMBER_SEATS_WIDE;
    var seats = table[Math.max(1, Math.min(8, count || 1))] || [];
    return {
      seats: seats.map(function (pair) {
        return { x: pair[0], y: pair[1] };
      }),
      president: { x: 50, y: 58 }
    };
  }

  /* Adaptive chamber model: cabinet arcs sized by portfolio
     count, then only the benches that actually exist. */
  function chamberModel(state) {
    var government = core.currentGovernment(state);
    var pending = ((state && state.elections) || []).filter(
      function (election) {
        return core.isCabinetElection(election) &&
          election.countedAt && election.winnerId &&
          !election.formation;
      }).sort(function (a, b) {
        return b.countedAt - a.countedAt;
      })[0] || null;
    var offices = core.officesFor(state).filter(function (office) {
      return !office.ended;
    });
    var benches = {
      mayor: [], opposition: [], judicial: [],
      elected: [], appointed: []
    };
    offices.forEach(function (office) {
      benches[officeBenchKind(office)].push(office);
    });
    var cabinet = government ? government.cabinet.slice() : [];
    /* Group cabinet seats by governing party order, keeping
       portfolio order inside each party and vacant seats in
       place within their last holder party where known. */
    if (government) {
      var order = {};
      government.governingPartyKeys.forEach(function (key, index) {
        order[key] = index;
      });
      cabinet = cabinet.map(function (entry, index) {
        var holder = entry.holder || entry.lastHolder;
        var key = holder ? holder.partyKey : '';
        return { entry: entry, index: index,
          group: typeof order[key] === 'number' ? order[key] : 99 };
      }).sort(function (a, b) {
        return a.group - b.group || a.index - b.index;
      }).map(function (item) { return item.entry; });
    }
    var rows = cabinet.length <= 6 ? 1 : 2;
    return {
      government: government,
      presidentElect: government ? null : pending,
      pendingFormation: pending,
      cabinet: cabinet,
      cabinetRows: rows,
      cabinetArc: cabinet.length <= 3 ? 'shallow'
        : cabinet.length <= 6 ? 'wide' : 'double',
      benches: benches,
      offices: offices,
      appointer: currentAppointer(state)
    };
  }

  /* Store the publication snapshot for one new event. The
     reporter is the deterministic non-participant pick used
     for counted results, settled now and stored by name; when
     nobody is eligible the article is credited to the MNN
     Editorial, the same byline retroactive articles carry.
     One source key, one story: a repeated registration or a
     cross-tab write never duplicates the article. */
  function recordAppointmentStory(state, fields) {
    if (!ensureStateArrays(state) || !fields || !fields.sourceKey) {
      return null;
    }
    var existing = state.appointmentStories.filter(function (story) {
      return story && story.sourceKey === fields.sourceKey;
    })[0];
    if (existing) return existing;
    var appointer = storedAppointer(fields.appointer);
    var participants = (fields.participants || [])
      .concat(appointerParticipants(appointer)).filter(Boolean);
    var reporter = chooseReporter(state,
      { id: fields.sourceKey, parties: [] }, participants, false);
    var story = {
      id: fields.sourceKey,
      sourceKey: fields.sourceKey,
      kind: fields.kind,
      at: fields.at,
      title: fields.title || '',
      titleKey: fields.titleKey || '',
      personId: fields.personId || '',
      personName: fields.personName || '',
      party: storyPartySnapshot(fields.party, fields.personName),
      predecessorId: fields.predecessorId || '',
      predecessorName: fields.predecessorName || '',
      note: fields.note || '',
      governingNames: fields.governingNames || [],
      appointer: appointer,
      coverLeaders: (fields.coverLeaders && fields.coverLeaders.length
        ? fields.coverLeaders
        : [storyLeader(fields.personId, fields.personName,
            fields.party)]),
      electionId: fields.electionId || '',
      termId: fields.termId || '',
      islandName: state.islandName || '',
      flagIndex: storyFlagIndex(state),
      reporterId: reporter ? reporter.id : '',
      reporterName: reporter ? reporter.name : '',
      editorial: !reporter
    };
    state.appointmentStories.push(story);
    return story;
  }

  function removeAppointmentStories(state, predicate) {
    if (!ensureStateArrays(state)) return;
    state.appointmentStories = state.appointmentStories
      .filter(function (story) { return !predicate(story); });
  }

  var APPOINTMENT_KICKERS = {
    'appointment': 'Appointment',
    'government-appointment': 'Government appointment',
    'transfer': 'Transfer',
    'government-transfer': 'Government transfer',
    'retirement': 'Retirement',
    'government-retirement': 'Government retirement',
    'dissolution': 'Government dissolved',
    'ended-role': 'Role ended'
  };

  /* One story in publication form: straight headline, two or
     three factual sentences, no invented reason or reaction. */
  function normalizeAppointmentStory(state, story, retroactive,
      sequence) {
    var person = story.personName || 'Island official';
    var title = story.title || 'Office';
    var party = storyPartySnapshot(story.party, person);
    var predecessor = story.predecessorName || '';
    var appointer = storedAppointer(story.appointer);
    if (!appointer && (story.kind === 'appointment' ||
        story.kind === 'government-appointment' ||
        (story.kind === 'transfer' && story.appointed))) {
      appointer = appointerAt(state, story.at);
    }
    var appointedBy = appointerSentence(appointer);
    var headline;
    var cardHeadline = '';
    var cardSummary = '';
    var body = [];
    var partySentence = party.isIndependent
      ? person + ' holds the role as ' + party.name + '.'
      : person + ' is recorded with ' + party.name + '.';
    if (story.kind === 'appointment' ||
        story.kind === 'government-appointment') {
      headline = person + ' appointed ' + title +
        (appointer ? ' by ' + appointerLabel(appointer) : '');
      cardHeadline = person + ' appointed ' + title;
      cardSummary = person + ' has been appointed ' + title + '.';
      body.push(person + ' has been appointed ' + title +
        (appointer ? ' by ' + appointerLabel(appointer) : '') +
        '.');
      if (predecessor) {
        body.push('The appointment fills the vacancy left by ' +
          predecessor + '.');
      }
      body.push(partySentence);
    } else if (story.kind === 'transfer' ||
        story.kind === 'government-transfer') {
      headline = predecessor
        ? person + ' succeeds ' + predecessor + ' as ' + title
        : person + ' takes over as ' + title;
      body.push(predecessor
        ? person + ' has succeeded ' + predecessor + ' as ' +
          title + '.'
        : person + ' has taken over as ' + title + '.');
      if (appointedBy) body.push(appointedBy + '.');
      body.push(partySentence);
    } else if (story.kind === 'retirement' ||
        story.kind === 'government-retirement') {
      headline = person + ' retires as ' + title;
      body.push(person + ' has retired as ' + title + '.');
      body.push(story.note || ('The ' + title +
        ' office is now vacant.'));
      body.push(partySentence.replace('holds the role as',
        'held the role as').replace('is recorded with',
        'was recorded with'));
    } else if (story.kind === 'dissolution') {
      headline = 'Government dissolved';
      body.push(person
        ? 'The government led by ' + person +
          ' has been dissolved.'
        : 'The government has been dissolved.');
      if (story.governingNames && story.governingNames.length) {
        body.push('The governing ' +
          (story.governingNames.length === 1 ? 'party was '
            : 'parties were ') +
          storyJoinNames(story.governingNames) + '.');
      }
      if (story.note) body.push(story.note);
    } else {
      headline = /role$/i.test(title)
        ? title + ' ended' : title + ' role ended';
      body.push('The ' + title + ' role has ended.');
      if (person && story.personName) {
        body.push(person + ' was the last holder of the role.');
      }
      if (story.note) body.push(story.note);
    }
    if (story.note && story.kind !== 'retirement' &&
        story.kind !== 'government-retirement' &&
        story.kind !== 'dissolution' &&
        story.kind !== 'ended-role' &&
        body.indexOf(story.note) === -1) {
      body.push(story.note);
    }
    var editorial = retroactive || story.editorial ||
      !story.reporterName;
    return {
      id: story.id || story.sourceKey,
      sourceKey: story.sourceKey,
      kind: story.kind,
      kicker: APPOINTMENT_KICKERS[story.kind] || 'Appointment',
      headline: headline,
      cardHeadline: cardHeadline || headline,
      cardSummary: cardSummary || body[0] || headline,
      summary: body[0] || headline,
      body: body.slice(0, 3),
      at: story.at,
      sequence: sequence,
      title: title,
      titleKey: story.titleKey || '',
      personId: story.personId || '',
      personName: story.personName || '',
      party: party,
      predecessorId: story.predecessorId || '',
      predecessorName: predecessor,
      appointer: appointer,
      appointedBy: appointedBy,
      coverLeaders: (story.coverLeaders && story.coverLeaders.length
        ? story.coverLeaders
        : [storyLeader(story.personId, story.personName, party)]),
      electionId: story.electionId || '',
      termId: story.termId || '',
      islandName: story.islandName || state.islandName || '',
      flagIndex: typeof story.flagIndex === 'number'
        ? story.flagIndex : storyFlagIndex(state),
      reporterId: editorial ? '' : (story.reporterId || ''),
      reporterName: editorial ? '' : story.reporterName,
      editorial: editorial,
      byline: editorial
        ? 'By the MNN Editorial' : 'By ' + story.reporterName,
      retroactive: !!retroactive
    };
  }

  /* Retroactive stories from the lifecycle records, in
     registration order. Formation cabinet ministers are not
     here: they share the government article. */
  function retroactiveAppointmentStories(state) {
    var stories = [];
    (state.appointments || []).forEach(function (appointment) {
      if (typeof appointment.appointedAt !== 'number') return;
      stories.push({
        id: 'appointment:' + appointment.id,
        sourceKey: 'appointment:' + appointment.id,
        kind: 'appointment',
        at: appointment.appointedAt,
        title: appointment.title || 'Office',
        titleKey: appointment.titleKey || '',
        personId: appointment.personId || '',
        personName: appointment.personName || '',
        party: appointment.party,
        appointer: storedAppointer(appointment.appointer),
        termId: 'appointment:' + appointment.id
      });
    });
    (state.transfers || []).forEach(function (transfer) {
      if (typeof transfer.transferredAt !== 'number') return;
      stories.push({
        id: 'transfer:' + transfer.id,
        sourceKey: 'transfer:' + transfer.id,
        kind: 'transfer',
        at: transfer.transferredAt,
        title: transfer.title || 'Office',
        titleKey: transfer.titleKey || '',
        personId: transfer.toId || '',
        personName: transfer.toName || '',
        party: transfer.party || storyPartyForElection(state,
          transfer.electionId, transfer.fromId, transfer.fromName),
        predecessorId: transfer.fromId || '',
        predecessorName: transfer.fromName || '',
        appointed: !!transfer.appointmentId,
        appointer: storedAppointer(transfer.appointer),
        electionId: transfer.electionId || '',
        termId: 'transfer:' + transfer.id
      });
    });
    (state.retirements || []).forEach(function (retirement) {
      if (typeof retirement.retiredAt !== 'number') return;
      var key = 'retirement:' + retirement.termId + ':' +
        retirement.retiredAt;
      stories.push({
        id: key,
        sourceKey: key,
        kind: 'retirement',
        at: retirement.retiredAt,
        title: retirement.title || 'Office',
        titleKey: retirement.titleKey || '',
        personId: retirement.holderId || '',
        personName: retirement.holderName || '',
        party: storyPartyForTermId(state, retirement.termId,
          retirement.holderId, retirement.holderName),
        note: storyVacatedNote(retirement.vacatedFor,
          retirement.holderName || 'The holder',
          retirement.title || 'Office'),
        termId: retirement.termId || ''
      });
    });
    (state.endedOffices || []).forEach(function (ended) {
      if (typeof ended.endedAt !== 'number') return;
      var key = 'ended:' + ended.titleKey + ':' + ended.endedAt;
      stories.push({
        id: key,
        sourceKey: key,
        kind: 'ended-role',
        at: ended.endedAt,
        title: ended.title || 'Office',
        titleKey: ended.titleKey || '',
        personId: ended.lastHolderId || '',
        personName: ended.lastHolderName || '',
        party: storyPartyForTermId(state, ended.lastTermId,
          ended.lastHolderId, ended.lastHolderName),
        termId: ended.lastTermId || ''
      });
    });
    (state.governmentTransfers || []).forEach(function (transfer) {
      if (typeof transfer.transferredAt !== 'number') return;
      var election = electionInState(state, transfer.electionId);
      stories.push({
        id: 'government-transfer:' + transfer.id,
        sourceKey: 'government-transfer:' + transfer.id,
        kind: transfer.appointment
          ? 'government-appointment' : 'government-transfer',
        at: transfer.transferredAt,
        title: storyGovernmentTitle(election, transfer.role,
          transfer.portfolioId),
        personId: transfer.toId || '',
        personName: transfer.toName || '',
        party: storyGovernmentParty(state, election,
          transfer.partyKey, transfer.toName),
        predecessorId: transfer.fromId || '',
        predecessorName: transfer.fromName || '',
        appointer: transfer.appointment
          ? storedAppointer(transfer.appointer) : null,
        electionId: transfer.electionId || '',
        termId: 'government-transfer:' + transfer.id
      });
    });
    (state.governmentRetirements || []).forEach(
      function (retirement) {
        if (typeof retirement.retiredAt !== 'number') return;
        var election = electionInState(state, retirement.electionId);
        var key = 'government-retirement:' +
          (retirement.id || retirement.termId + ':' +
            retirement.retiredAt);
        stories.push({
          id: key,
          sourceKey: key,
          kind: 'government-retirement',
          at: retirement.retiredAt,
          title: storyGovernmentTitle(election, retirement.role,
            retirement.portfolioId),
          personId: retirement.holderId || '',
          personName: retirement.holderName || '',
          party: storyGovernmentParty(state, election,
            retirement.partyKey, retirement.holderName),
          note: storyVacatedNote(retirement.vacatedFor,
            retirement.holderName || 'The holder',
            storyGovernmentTitle(election, retirement.role,
              retirement.portfolioId)),
          electionId: retirement.electionId || '',
          termId: retirement.termId || ''
        });
      });
    (state.dissolvedGovernments || []).forEach(function (entry) {
      if (typeof entry.dissolvedAt !== 'number') return;
      var election = electionInState(state, entry.electionId);
      var key = 'dissolution:' +
        (entry.id || entry.electionId + ':' + entry.dissolvedAt);
      stories.push({
        id: key,
        sourceKey: key,
        kind: 'dissolution',
        at: entry.dissolvedAt,
        title: leaderTitleOf(election),
        personId: entry.presidentId || '',
        personName: entry.presidentName || '',
        party: storyGovernmentParty(state, election,
          election && election.formation
            ? election.formation.presidentPartyKey : '',
          entry.presidentName),
        note: storyVacatedNote(entry.vacatedFor,
          entry.presidentName || 'The President',
          leaderTitleOf(election)),
        governingNames: storyGoverningNames(election),
        coverLeaders: storyGoverningLeaders(state, election),
        electionId: entry.electionId || ''
      });
    });
    return stories;
  }

  /* Every appointment story, newest first: stored snapshots
     plus retroactive derivations for events that predate
     snapshots, deduplicated by source key. Sequence breaks
     same-moment ties by registration order, so the latest
     registered event leads the front page. */
  function appointmentStories(state) {
    /* Read-only: MNN models call this on the live save, so
       deriving stories must never add arrays to it. */
    if (!state || typeof state !== 'object' ||
        Array.isArray(state)) return [];
    var stored = (Array.isArray(state.appointmentStories)
      ? state.appointmentStories : []).filter(function (story) {
      return story && story.sourceKey &&
        typeof story.at === 'number' && isFinite(story.at);
    });
    var storedKeys = {};
    stored.forEach(function (story) {
      storedKeys[story.sourceKey] = true;
    });
    var combined = stored.map(function (story, index) {
      return normalizeAppointmentStory(state, story, false,
        1000000 + index);
    });
    retroactiveAppointmentStories(state).forEach(
      function (story, index) {
        if (storedKeys[story.sourceKey]) return;
        combined.push(normalizeAppointmentStory(
          state, story, true, index));
      });
    combined.sort(function (a, b) {
      return b.at - a.at || b.sequence - a.sequence ||
        a.headline.localeCompare(b.headline);
    });
    return combined;
  }

  function appointmentStoryById(state, id) {
    var found = null;
    appointmentStories(state).forEach(function (story) {
      if (story.id === id) found = story;
    });
    return found;
  }

  /* What appointing this person to this title would vacate,
     when the title resolves to the Mayor office and they hold
     a government role. East Mayor and every other title
     vacate nothing. */
  function appointMayorConflict(state, title, personId) {
    var requestedKey = String(title || '').trim().toLocaleLowerCase();
    if (!requestedKey || !personId) return '';
    var existing = core.officesFor(state).filter(function (office) {
      return office.titleKey === requestedKey ||
        office.displayTitle.toLocaleLowerCase() === requestedKey;
    })[0];
    var titleKey = existing ? existing.titleKey : requestedKey;
    if (titleKey !== MAYOR_TITLE_KEY) return '';
    if (existing && existing.holder) return '';
    var person = islanderInState(state, personId);
    return mayorWinConsequence(state, personId,
      person ? person.name : '');
  }

  /* Appoint someone to a position. Using a renamed vacant
     office's display title fills the original office instead
     of creating a duplicate. Appointing the President or a
     minister as Mayor vacates their government role. */
  function appointOfficial(state, title, personId, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    title = String(title || '').trim();
    var person = islanderInState(state, personId);
    if (!title) {
      return transitionError('Give the position a title, for ' +
        'example Governor or Chief Justice.', { field: 'title' });
    }
    if (!person) {
      return transitionError('Choose who to appoint.',
        { field: 'person' });
    }
    var requestedKey = title.toLocaleLowerCase();
    var existing = core.officesFor(state).filter(function (office) {
      return office.titleKey === requestedKey ||
        office.displayTitle.toLocaleLowerCase() === requestedKey;
    })[0];
    var titleKey = existing ? existing.titleKey : requestedKey;
    if (existing) title = existing.title;
    if (existing && existing.holder) {
      return transitionError(existing.displayTitle +
        ' already has a current holder, ' +
        existing.holder.winnerName +
        '. Retire them or transfer the role first.',
        { field: 'title' });
    }
    var presidentBefore = sittingPresidentId(state);
    var appointedAt = nowValue(now);
    var appointer = appointerAt(state, appointedAt);
    var appointment = {
      id: domainUid('a', makeId), title: title,
      titleKey: titleKey, personId: person.id,
      personName: person.name,
      party: affiliationSnapshot(state, person),
      appointedAt: appointedAt,
      appointer: appointer
    };
    state.appointments.push(appointment);
    recordAppointmentStory(state, {
      sourceKey: 'appointment:' + appointment.id,
      kind: 'appointment', at: appointment.appointedAt,
      title: existing ? existing.displayTitle : title,
      titleKey: titleKey,
      personId: person.id, personName: person.name,
      party: appointment.party,
      appointer: appointer,
      termId: 'appointment:' + appointment.id,
      participants: [person.id]
    });
    if (titleKey === MAYOR_TITLE_KEY) {
      vacateGovernmentRoleForMayor(state, person.id,
        appointment.appointedAt,
        { kind: 'mayor-appointment',
          appointmentId: appointment.id });
      refreshCabinetAutoVotesAfterGovernmentChange(
        state, presidentBefore, appointment.appointedAt);
    }
    return { appointment: appointment };
  }

  /* Retire the occupier of an office, not the office itself.
     The office is vacant until the next election or
     appointment for that title, and the title stays free. */
  function retireOccupier(state, titleKey, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var holder = core.currentLeaderForTitle(state, titleKey);
    if (!holder) {
      return transitionError('That office has no current holder.');
    }
    var office = null;
    core.listOffices(state).forEach(function (entry) {
      if (entry.titleKey === titleKey) office = entry;
    });
    if (!office || core.retirementFor(state, holder.termId)) {
      return transitionError('That office has no current holder.');
    }
    var retirement = {
      termId: holder.termId, title: office.title,
      titleKey: titleKey, holderId: holder.winnerId || '',
      holderName: holder.winnerName || '',
      retiredAt: nowValue(now)
    };
    state.retirements.push(retirement);
    recordAppointmentStory(state, {
      sourceKey: 'retirement:' + retirement.termId + ':' +
        retirement.retiredAt,
      kind: 'retirement', at: retirement.retiredAt,
      title: office.displayTitle || office.title,
      titleKey: titleKey,
      personId: retirement.holderId,
      personName: retirement.holderName,
      party: storyPartyForTermId(state, retirement.termId,
        retirement.holderId, retirement.holderName),
      termId: retirement.termId,
      participants: [retirement.holderId]
    });
    return { retirement: retirement };
  }

  /* End a vacant role permanently. The office card goes,
     history is unchanged, and the title can be used fresh
     later with no link to past holders. No undo. */
  function endRole(state, titleKey, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var office = null;
    core.listOffices(state).forEach(function (entry) {
      if (entry.titleKey === titleKey) office = entry;
    });
    if (!office || core.isOfficeEnded(state, titleKey)) {
      return transitionError('That office no longer exists.');
    }
    var sitting = core.officesFor(state).filter(function (entry) {
      return entry.titleKey === titleKey && !entry.ended;
    })[0];
    if (sitting && sitting.holder) {
      return transitionError('Retire the holder before ending ' +
        'this role. End role is only for a vacant office.');
    }
    var lastHolder = core.currentHolderForTitle(state, titleKey);
    var ended = {
      title: office.title, titleKey: titleKey,
      endedAt: nowValue(now),
      lastHolderId: lastHolder ? (lastHolder.winnerId || '') : '',
      lastHolderName: lastHolder ? (lastHolder.winnerName || '') : '',
      lastTermId: lastHolder ? (lastHolder.termId || '') : ''
    };
    state.endedOffices.push(ended);
    recordAppointmentStory(state, {
      sourceKey: 'ended:' + titleKey + ':' + ended.endedAt,
      kind: 'ended-role', at: ended.endedAt,
      title: office.displayTitle || office.title,
      titleKey: titleKey,
      personId: ended.lastHolderId,
      personName: ended.lastHolderName,
      party: storyPartyForTermId(state, ended.lastTermId,
        ended.lastHolderId, ended.lastHolderName),
      termId: ended.lastTermId,
      participants: [ended.lastHolderId]
    });
    return { endedOffice: ended };
  }

  /* Hand an office to another islander. The election record is
     not changed: the original winner stays the winner.
     Transferring the Mayor office to the President or a
     minister vacates their government role. */
  function transferOffice(state, titleKey, toId, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var holder = core.currentLeaderForTitle(state, titleKey);
    var candidate = islanderInState(state, toId);
    if (!holder || !candidate) {
      return transitionError('Choose who to transfer to.');
    }
    if (holder.winnerId === toId) {
      return transitionError(candidate.name +
        ' already holds this office.');
    }
    var office = null;
    core.listOffices(state).forEach(function (entry) {
      if (entry.titleKey === titleKey) office = entry;
    });
    var presidentBefore = sittingPresidentId(state);
    var transferredAt = nowValue(now);
    var appointer = holder.appointed
      ? appointerAt(state, transferredAt) : null;
    var transfer = {
      id: domainUid('t', makeId),
      title: holder.election ? holder.election.winnerTitle
        : (office ? office.title : titleKey),
      titleKey: titleKey, fromId: holder.winnerId,
      fromName: holder.winnerName, toId: candidate.id,
      toName: candidate.name, transferredAt: transferredAt,
      electionId: holder.election ? holder.election.id : '',
      appointmentId: holder.appointment ? holder.appointment.id : '',
      party: holder.appointed
        ? affiliationSnapshot(state, candidate) : null,
      appointer: appointer
    };
    state.transfers.push(transfer);
    recordAppointmentStory(state, {
      sourceKey: 'transfer:' + transfer.id,
      kind: 'transfer', at: transfer.transferredAt,
      title: office ? (office.displayTitle || transfer.title)
        : transfer.title,
      titleKey: titleKey,
      personId: candidate.id, personName: candidate.name,
      party: transfer.party || affiliationSnapshot(state, candidate),
      predecessorId: transfer.fromId,
      predecessorName: transfer.fromName,
      appointed: !!holder.appointed,
      appointer: appointer,
      electionId: transfer.electionId,
      termId: 'transfer:' + transfer.id,
      participants: [candidate.id, transfer.fromId]
    });
    if (titleKey === MAYOR_TITLE_KEY) {
      vacateGovernmentRoleForMayor(state, candidate.id,
        transfer.transferredAt,
        { kind: 'mayor-transfer', transferId: transfer.id });
      refreshCabinetAutoVotesAfterGovernmentChange(
        state, presidentBefore, transfer.transferredAt);
    }
    return { transfer: transfer };
  }

  /* Rename an office's display name. The original title stays
     the identity; result reports keep the original title and
     election names are unchanged. Blank or clashing names are
     blocked; renaming back clears the entry. */
  function saveOfficeRename(state, titleKey, rawValue) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    if (!state.officeRenames ||
        typeof state.officeRenames !== 'object' ||
        Array.isArray(state.officeRenames)) {
      state.officeRenames = {};
    }
    var value = String(rawValue == null ? '' : rawValue).trim();
    var offices = core.listOffices(state);
    var office = null;
    offices.forEach(function (entry) {
      if (entry.titleKey === titleKey) office = entry;
    });
    if (!office) {
      return transitionError('That office no longer exists.');
    }
    if (!value) {
      return transitionError('Give the office a name.',
        { field: 'name' });
    }
    var lower = value.toLocaleLowerCase();
    if (lower === titleKey) {
      delete state.officeRenames[titleKey];
    } else {
      var clash = null;
      offices.forEach(function (entry) {
        if (entry.titleKey === titleKey) return;
        if (entry.titleKey === lower ||
            entry.displayTitle.toLocaleLowerCase() === lower) {
          clash = entry;
        }
      });
      if (clash) {
        return transitionError('There is already an office ' +
          'called ' + clash.displayTitle +
          '. Choose a different name.', { field: 'name' });
      }
      state.officeRenames[titleKey] = value;
    }
    return { office: office, displayTitle: value };
  }

  /* Vacate the mayoralty of someone who has just taken a
     government role. */
  function vacateMayorForGovernmentRole(state, personId, at, cause) {
    if (!ensureStateArrays(state)) return null;
    var holder = currentMayorHolder(state);
    if (!holder || holder.winnerId !== personId) return null;
    if (core.retirementFor(state, holder.termId)) return null;
    var office = mayorOfficeRecord(state);
    var record = {
      termId: holder.termId,
      title: office ? office.title : 'Mayor',
      titleKey: MAYOR_TITLE_KEY,
      holderId: holder.winnerId || '',
      holderName: holder.winnerName || '',
      retiredAt: at,
      vacatedFor: cause
    };
    state.retirements.push(record);
    recordAppointmentStory(state, {
      sourceKey: 'retirement:' + record.termId + ':' + record.retiredAt,
      kind: 'retirement', at: at,
      title: office ? office.displayTitle : 'Mayor',
      titleKey: MAYOR_TITLE_KEY,
      personId: record.holderId,
      personName: record.holderName,
      party: storyPartyForTermId(state, record.termId,
        record.holderId, record.holderName),
      note: storyVacatedNote(cause, record.holderName,
        office ? office.displayTitle : 'Mayor'),
      termId: record.termId,
      participants: [personId]
    });
    return record;
  }

  function applyDualOfficeRuleAfterFormation(state, election) {
    if (!election || !election.formation) return null;
    var at = election.formation.formedAt || Date.now();
    var cause = { kind: 'government-formation',
      electionId: election.id };
    var people = [election.formation.presidentId];
    (election.formation.cabinet || []).forEach(function (entry) {
      people.push(entry.ministerId);
    });
    var vacated = null;
    people.forEach(function (personId) {
      if (!vacated && personId) {
        vacated = vacateMayorForGovernmentRole(
          state, personId, at, cause);
      }
    });
    return vacated;
  }

  function leaderTitleOf(election) {
    return election && typeof election.winnerTitle === 'string' &&
      election.winnerTitle.trim()
      ? election.winnerTitle.trim() : 'President';
  }

  /* Whether forming this draft government would vacate the
     mayoralty, and the words to warn with. */
  function formationMayorConflict(state, election, draft) {
    var holder = currentMayorHolder(state);
    if (!holder || !election || !draft) return null;
    var role = '';
    if (election.winnerId === holder.winnerId) {
      role = leaderTitleOf(election);
    } else {
      (draft.cabinet || []).forEach(function (entry) {
        if (entry.ministerId === holder.winnerId) {
          role = entry.title && entry.title.trim()
            ? entry.title.trim() : 'a minister';
        }
      });
    }
    if (!role) return null;
    return {
      holder: holder,
      text: holder.winnerName + ' is the current ' +
        mayorDisplayTitle(state) + '. Forming this government ' +
        'makes ' + holder.winnerName + ' ' +
        (role === 'a minister' ? 'a minister' : 'the ' + role) +
        ', so the ' + mayorDisplayTitle(state) +
        ' office will be vacated and stay vacant until the ' +
        'next ' + mayorDisplayTitle(state) +
        ' election or appointment.'
    };
  }

  /* What giving a government role to this person would
     vacate, when they are the sitting Mayor. */
  function governmentRoleMayorConflict(state, personId, personName,
      roleLabel) {
    var holder = currentMayorHolder(state);
    if (!holder || holder.winnerId !== personId) return '';
    var name = personName || holder.winnerName;
    return name + ' is the current ' + mayorDisplayTitle(state) +
      '. Taking ' + roleLabel + ' will vacate the ' +
      mayorDisplayTitle(state) +
      ' office, which will stay vacant until the next ' +
      mayorDisplayTitle(state) + ' election or appointment.';
  }

  /* Which party a person belongs to for cabinet purposes:
     their saved party, or their own independent key. */
  function ministerPartyKeyFor(state, personId) {
    var party = partyForIslander(state, personId);
    return party ? party.id : 'independent:' + personId;
  }

  /* The governing party snapshot stored at formation, so the
     announcement, banner and History keep the party as it was
     even if the party record is later edited or deleted. An
     independent is stored under their own key and named. */
  function governingSnapshotFor(state, partyKey, election) {
    if (core.isIndependentPartyKey(partyKey)) {
      var personId = partyKey.slice('independent:'.length);
      var person = islanderInState(state, personId);
      var slot = null;
      ((election && election.parties) || []).forEach(function (entry) {
        if (entry.leaderId === personId &&
            core.isIndependentSlot(entry)) slot = entry;
      });
      var snapshot = {
        key: partyKey, partyId: '', name: 'Independent',
        colour: slot ? partyColourValue(slot) : '',
        logoId: slot && typeof slot.logoId === 'number'
          ? slot.logoId : null,
        isIndependent: true, leaderId: personId,
        deputyLeaderId: '', leaderLikeability: 0,
        deputyLeaderLikeability: 0, memberIds: [personId],
        slogan: '', policy: '', policyKind: 'presidential',
        candidateName: person ? person.name
          : (slot && typeof slot.candidateName === 'string'
            ? slot.candidateName : ''),
        leaderName: person ? person.name
          : (slot && typeof slot.candidateName === 'string'
            ? slot.candidateName : '')
      };
      if (slot && typeof slot.independentIdentityAuto === 'boolean') {
        snapshot.independentIdentityAuto =
          slot.independentIdentityAuto;
      }
      return snapshot;
    }
    var party = partyInState(state, partyKey);
    var electionSlot = null;
    ((election && election.parties) || []).forEach(function (entry) {
      if (entry.partyId === partyKey ||
          entry.deletedPartyId === partyKey ||
          core.governmentPartyKey(entry) === partyKey) {
        electionSlot = entry;
      }
    });
    function likeability(value) {
      var clean = core.normaliseLikeability(value);
      return clean === null ? 0 : clean;
    }
    if (party) {
      return {
        key: partyKey, partyId: partyKey, name: party.name,
        colour: partyColourValue(party), logoId: party.logoId,
        isIndependent: false,
        leaderId: partyLeaderId(party),
        deputyLeaderId: partyDeputyLeaderId(party),
        leaderLikeability: likeability(party.leaderLikeability),
        deputyLeaderLikeability:
          likeability(party.deputyLeaderLikeability),
        memberIds: core.rankedMemberIds(party.memberIds || [],
          partyLeaderId(party), partyDeputyLeaderId(party)),
        slogan: (electionSlot && electionSlot.slogan) ||
          party.slogan || '',
        presidentialPolicy: party.presidentialPolicy || '',
        mayoralPolicy: party.mayoralPolicy || '',
        policy: party.presidentialPolicy || '',
        policyKind: 'presidential',
        candidateName: electionSlot &&
          typeof electionSlot.candidateName === 'string'
          ? electionSlot.candidateName : '',
        leaderName: (function () {
          var leader = islanderInState(state, partyLeaderId(party));
          return leader ? leader.name : '';
        })()
      };
    }
    return {
      key: partyKey,
      partyId: electionSlot
        ? (electionSlot.partyId || electionSlot.deletedPartyId || '')
        : partyKey,
      name: electionSlot ? electionSlot.name : 'Party',
      colour: electionSlot ? partyColourValue(electionSlot) : '',
      logoId: electionSlot ? electionSlot.logoId : null,
      isIndependent: false,
      leaderId: electionSlot
        ? slotPartyLeaderId(electionSlot) || electionSlot.leaderId : '',
      deputyLeaderId: electionSlot
        ? slotPartyDeputyLeaderId(electionSlot) : '',
      leaderLikeability: electionSlot
        ? likeability(electionSlot.leaderLikeability) : 0,
      deputyLeaderLikeability: electionSlot
        ? likeability(electionSlot.deputyLeaderLikeability) : 0,
      memberIds: electionSlot ? core.rankedMemberIds(
        electionSlot.memberIds || [],
        slotPartyLeaderId(electionSlot),
        slotPartyDeputyLeaderId(electionSlot)) : [],
      slogan: electionSlot ? (electionSlot.slogan || '') : '',
      presidentialPolicy: electionSlot
        ? (electionSlot.presidentialPolicy || '') : '',
      mayoralPolicy: electionSlot
        ? (electionSlot.mayoralPolicy || '') : '',
      policy: electionSlot
        ? historyRecordPolicyText(electionSlot, 'presidential') : '',
      policyKind: 'presidential',
      candidateName: electionSlot &&
        typeof electionSlot.candidateName === 'string'
        ? electionSlot.candidateName : '',
      leaderName: (function () {
        var leaderId = electionSlot
          ? slotPartyLeaderId(electionSlot) || electionSlot.leaderId
          : '';
        if (electionSlot && leaderId === electionSlot.leaderId &&
            typeof electionSlot.candidateName === 'string') {
          return electionSlot.candidateName;
        }
        var leader = islanderInState(state, leaderId);
        return leader ? leader.name : '';
      })()
    };
  }

  /* The party key a candidate would take a government role
     for: the President's own party for a transfer, the
     governing party they belong to for a President
     appointment, and their own party (or independent key) for
     a minister appointment. */
  function governmentCandidatePartyKey(state, government, role,
      portfolioId, candidateId) {
    if (role === 'president' && government.president.holder) {
      return government.president.holder.partyKey;
    }
    if (role === 'portfolio') {
      return ministerPartyKeyFor(state, candidateId);
    }
    var found = '';
    government.governingPartyKeys.forEach(function (partyKey) {
      if (found) return;
      if (core.governmentPartyMemberIds(
          state, government, partyKey).indexOf(candidateId) !== -1) {
        found = partyKey;
      }
    });
    return found || ministerPartyKeyFor(state, candidateId);
  }

  /* Transfer a government role within its party, or appoint
     into a vacant one. The sitting Mayor taking the role
     vacates the mayoralty at the same moment. */
  function transferGovernmentRole(state, role, portfolioId, toId,
      makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var presidentBefore = sittingPresidentId(state);
    var government = core.currentGovernment(state);
    var candidate = islanderInState(state, toId);
    if (!government || !candidate) {
      return transitionError('Choose who to appoint.');
    }
    var allowed = core.governmentTransferCandidates(
      state, government, role, portfolioId)
      .some(function (person) { return person.id === toId; });
    if (!allowed) {
      return transitionError(candidate.name +
        ' cannot take this role right now.');
    }
    var record = role === 'president' ? government.president : null;
    if (role === 'portfolio') {
      government.cabinet.forEach(function (entry) {
        if (entry.portfolioId === portfolioId) record = entry;
      });
    }
    if (!record) {
      return transitionError('That role no longer exists.');
    }
    var appointment = !record.holder;
    var transferredAt = nowValue(now);
    var appointer = appointment
      ? appointerAt(state, transferredAt) : null;
    var from = record.holder || record.lastHolder;
    if (!from && !appointment) {
      return transitionError('That role no longer exists.');
    }
    var govTransfer = {
      id: domainUid('gt', makeId),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: role,
      portfolioId: role === 'portfolio' ? portfolioId : null,
      fromId: from ? from.holderId : '',
      fromName: from ? from.holderName : '',
      toId: candidate.id, toName: candidate.name,
      partyKey: governmentCandidatePartyKey(
        state, government, role, portfolioId, candidate.id),
      appointment: appointment,
      transferredAt: transferredAt,
      appointer: appointer
    };
    state.governmentTransfers.push(govTransfer);
    recordAppointmentStory(state, {
      sourceKey: 'government-transfer:' + govTransfer.id,
      kind: appointment ? 'government-appointment'
        : 'government-transfer',
      at: govTransfer.transferredAt,
      title: role === 'president' ? government.leaderTitle
        : (record.displayTitle || record.title),
      personId: candidate.id, personName: candidate.name,
      party: storyGovernmentParty(state, government.election,
        govTransfer.partyKey, candidate.name),
      predecessorId: govTransfer.fromId,
      predecessorName: govTransfer.fromName,
      appointer: appointer,
      electionId: government.electionId,
      termId: 'government-transfer:' + govTransfer.id,
      participants: [candidate.id, govTransfer.fromId]
    });
    vacateMayorForGovernmentRole(state, candidate.id,
      govTransfer.transferredAt,
      { kind: appointment ? 'government-appointment'
          : 'government-transfer',
        electionId: government.electionId,
        transferId: govTransfer.id });
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, govTransfer.transferredAt);
    return { transfer: govTransfer, government: government };
  }

  /* Retire the President or a minister. The role or portfolio
     stays vacant until a replacement is appointed; retiring
     the President leaves the cabinet in place. */
  function retireGovernmentRole(state, role, portfolioId, makeId,
      now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var presidentBefore = sittingPresidentId(state);
    var government = core.currentGovernment(state);
    if (!government) {
      return transitionError('No government is in office.');
    }
    var holder = null;
    if (role === 'president') {
      holder = government.president.holder;
    } else {
      government.cabinet.forEach(function (entry) {
        if (entry.portfolioId === portfolioId) holder = entry.holder;
      });
    }
    if (!holder) {
      return transitionError('That role is already vacant.');
    }
    var retirement = {
      id: domainUid('gr', makeId),
      electionId: government.electionId,
      formedAt: government.formedAt,
      role: role,
      portfolioId: role === 'portfolio' ? portfolioId : null,
      termId: holder.termId, holderId: holder.holderId,
      holderName: holder.holderName, partyKey: holder.partyKey,
      retiredAt: nowValue(now)
    };
    state.governmentRetirements.push(retirement);
    recordAppointmentStory(state, {
      sourceKey: 'government-retirement:' + retirement.id,
      kind: 'government-retirement', at: retirement.retiredAt,
      title: role === 'president' ? government.leaderTitle
        : (function () {
            var found = null;
            government.cabinet.forEach(function (entry) {
              if (entry.portfolioId === portfolioId) found = entry;
            });
            return found
              ? (found.displayTitle || found.title) : 'Portfolio';
          })(),
      personId: retirement.holderId,
      personName: retirement.holderName,
      party: storyGovernmentParty(state, government.election,
        retirement.partyKey, retirement.holderName),
      electionId: government.electionId,
      termId: retirement.termId,
      participants: [retirement.holderId]
    });
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, retirement.retiredAt);
    return { retirement: retirement, government: government };
  }

  /* Dissolve the sitting government early. Its history stays;
     a newer government is formed from a new election. */
  function dissolveGovernment(state, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var presidentBefore = sittingPresidentId(state);
    var government = core.currentGovernment(state);
    if (!government) {
      return transitionError('No government is in office.');
    }
    var president = government.president.holder ||
      government.president.lastHolder;
    var dissolution = {
      id: domainUid('gd', makeId),
      electionId: government.electionId,
      formedAt: government.formedAt,
      dissolvedAt: nowValue(now),
      presidentId: president ? president.holderId : '',
      presidentName: president ? president.holderName : ''
    };
    state.dissolvedGovernments.push(dissolution);
    recordAppointmentStory(state, {
      sourceKey: 'dissolution:' + dissolution.id,
      kind: 'dissolution', at: dissolution.dissolvedAt,
      title: government.leaderTitle,
      personId: dissolution.presidentId,
      personName: dissolution.presidentName,
      party: storyGovernmentParty(state, government.election,
        government.election && government.election.formation
          ? government.election.formation.presidentPartyKey : '',
        dissolution.presidentName),
      governingNames: storyGoverningNames(government.election),
      coverLeaders: storyGoverningLeaders(state,
        government.election),
      electionId: government.electionId,
      participants: [dissolution.presidentId].concat(
        (government.cabinet || []).map(function (entry) {
          return entry.holder && entry.holder.holderId;
        }))
    });
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, dissolution.dissolvedAt);
    return { dissolution: dissolution, government: government };
  }

  /* Rename a current portfolio. Only the display name changes:
     Manage officials, the main page and History use the new
     name while the result report keeps the announced name.
     Blank reverts to the announced name. */
  function savePortfolioRename(state, portfolioId, rawValue) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var government = core.currentGovernment(state);
    var election = government ? government.election : null;
    var portfolio = null;
    ((election && election.formation &&
      election.formation.cabinet) || []).forEach(function (item) {
      if (item.id === portfolioId) portfolio = item;
    });
    if (!portfolio) {
      return transitionError('That portfolio no longer exists.');
    }
    var value = String(rawValue == null ? '' : rawValue)
      .trim().slice(0, 60);
    if (!value) value = portfolio.title;
    var clash = null;
    (election.formation.cabinet || []).forEach(function (item) {
      if (item.id === portfolio.id) return;
      var otherName = item.displayTitle || item.title;
      if (otherName &&
          otherName.toLocaleLowerCase() ===
            value.toLocaleLowerCase()) {
        clash = otherName;
      }
    });
    if (clash) {
      return transitionError('There is already a portfolio ' +
        'called ' + clash + '. Choose a different name.',
        { field: 'name' });
    }
    portfolio.displayTitle = value;
    return { portfolio: portfolio, displayTitle: value };
  }

  function presidentPartyKeyOf(election) {
    if (election.formation &&
        election.formation.presidentPartyKey) {
      return election.formation.presidentPartyKey;
    }
    var slot = historyPresidentSlotOf(election);
    return slot ? core.governmentPartyKey(slot) : '';
  }

  /* Coalition choices: every saved party and each independent
     who stood. The President's party is always in. */
  function coalitionOptionsFor(state, election) {
    var options = [];
    var seen = {};
    function add(key, label, colour, logoId, isIndependent,
        slogan, policy) {
      if (!key || seen[key]) return;
      seen[key] = true;
      options.push({
        key: key, label: label, colour: colour || '',
        logoId: typeof logoId === 'number' ? logoId : null,
        isIndependent: !!isIndependent,
        slogan: slogan || '',
        presidentialPolicy: policy || '', policy: policy || ''
      });
    }
    var presidentKey = presidentPartyKeyOf(election);
    var presidentSlot = historyPresidentSlotOf(election);
    if (presidentKey) {
      add(presidentKey,
        historySlotPartyDisplayName(state, presidentSlot,
          election.winnerName),
        presidentSlot ? partyColourValue(presidentSlot) : '',
        presidentSlot ? presidentSlot.logoId : null,
        core.isIndependentPartyKey(presidentKey),
        presidentSlot
          ? historyPartyInfoWithFallback(
              state, presidentSlot, election).slogan : '',
        presidentSlot
          ? historyPartyInfoWithFallback(
              state, presidentSlot, election).policy : '');
    }
    ((state && state.parties) || []).forEach(function (party) {
      add(party.id, party.name, partyColourValue(party),
        party.logoId, false, party.slogan,
        party.presidentialPolicy);
    });
    ((election && election.parties) || []).forEach(function (slot) {
      if (slot.partyId || !slot.leaderId) return;
      var person = islanderInState(state, slot.leaderId);
      add(core.governmentPartyKey(slot),
        historySlotPartyDisplayName(state, slot,
          person ? person.name : ''),
        partyColourValue(slot), slot.logoId,
        core.isIndependentSlot(slot), slot.slogan, slot.policy);
    });
    return options;
  }

  /* Minister picker order: governing party members first, in
     party ranking order, then everyone else in name order.
     The President is never a minister. */
  function cabinetPickerOrder(state, election, partyKeys) {
    var ordered = [];
    var seen = {};
    function add(id) {
      if (!id || seen[id] || id === election.winnerId) return;
      var person = islanderInState(state, id);
      if (!person) return;
      seen[id] = true;
      ordered.push(person);
    }
    (partyKeys || []).forEach(function (partyKey) {
      if (core.isIndependentPartyKey(partyKey)) {
        add(partyKey.slice('independent:'.length));
        return;
      }
      var party = partyInState(state, partyKey);
      if (party) {
        core.rankedMemberIds(party.memberIds || [],
          partyLeaderId(party), partyDeputyLeaderId(party))
          .forEach(add);
      } else {
        ((election && election.parties) || [])
          .forEach(function (slot) {
            if (core.governmentPartyKey(slot) === partyKey) {
              core.rankedMemberIds(slot.memberIds || [],
                slotPartyLeaderId(slot) || slot.leaderId,
                slotPartyDeputyLeaderId(slot)).forEach(add);
            }
          });
      }
    });
    ((state && state.islanders) || []).slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en-AU',
        { sensitivity: 'base' });
    }).forEach(function (person) { add(person.id); });
    return ordered;
  }

  function newFormationDraft(state, election) {
    var draft = {
      partyKeys: [presidentPartyKeyOf(election)],
      cabinet: []
    };
    for (var i = 0; i < core.CABINET_DEFAULT_PORTFOLIOS; i++) {
      draft.cabinet.push({ title: '', ministerId: '' });
    }
    return draft;
  }

  /* Form the government from a counted President and
     government election. Coalition partners are the user's
     choice with no majority rule; the cabinet holds 1 to 8
     portfolios. Formation is when the President-elect and
     chosen ministers take their roles, so a sitting Mayor
     among them vacates the mayoralty then, not at the count. */
  function formGovernment(state, electionId, draft, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var election = typeof electionId === 'string'
      ? electionInState(state, electionId) : electionId;
    if (!election) {
      return transitionError('That election no longer exists.');
    }
    draft = draft || {};
    var presidentBefore = sittingPresidentId(state);
    var check = core.validateCabinetFormation({
      presidentId: election.winnerId,
      presidentPartyKey: presidentPartyKeyOf(election),
      partyKeys: draft.partyKeys,
      cabinet: draft.cabinet
    });
    if (!check.ok) {
      return { ok: false, errors: check.errors,
        error: check.errors[0] || 'The government cannot form yet.',
        election: election };
    }
    var at = nowValue(now);
    election.formation = {
      formedAt: at,
      partyKeys: check.partyKeys,
      governingParties: check.partyKeys.map(function (partyKey) {
        return governingSnapshotFor(state, partyKey, election);
      }),
      presidentId: election.winnerId,
      presidentName: election.winnerName || '',
      presidentPartyKey: presidentPartyKeyOf(election),
      cabinet: (draft.cabinet || []).map(function (entry, index) {
        var minister = islanderInState(state, entry.ministerId);
        var partyKey = ministerPartyKeyFor(state, entry.ministerId);
        var snapshot = governingSnapshotFor(state, partyKey, election);
        return {
          id: 'portfolio-' + (index + 1) + '-' +
            domainUid('pf', makeId),
          title: String(entry.title || '').trim(),
          displayTitle: String(entry.title || '').trim(),
          ministerId: entry.ministerId,
          ministerName: minister ? minister.name : '',
          ministerPartyKey: partyKey,
          ministerPartyName: snapshot.isIndependent
            ? 'Independent' : snapshot.name,
          colour: snapshot.colour,
          logoId: snapshot.logoId
        };
      })
    };
    applyDualOfficeRuleAfterFormation(state, election);
    refreshCabinetAutoVotesAfterGovernmentChange(
      state, presidentBefore, at);
    return { ok: true, errors: [], partyKeys: check.partyKeys,
      election: election, formation: election.formation };
  }

  /* A fresh island state in main's exact shape, for onboarding
     when no save exists. No beta-only fields, ever. */
  function newIslandState(now) {
    return {
      formatVersion: 1, islandName: '', islanders: [],
      parties: [], elections: [], referendums: [], polls: [],
      retirements: [], endedOffices: [], officialNotes: {},
      officeRenames: {}, transfers: [], appointments: [],
      governmentTransfers: [], governmentRetirements: [],
      dissolvedGovernments: [], appointmentStories: [],
      activeElectionId: null,
      createdAt: nowValue(now), islandFlagId: null
    };
  }

  function islandHasContent(state) {
    return !!(state && (String(state.islandName || '').trim() ||
      (state.islanders || []).length ||
      (state.parties || []).length ||
      (state.elections || []).length));
  }

  /* Finish setup exactly as main does: finishing is never
     blocked by having too few islanders. The first election is
     created only when at least one islander exists and no
     election does yet, sized by the starting candidate count
     (at least 2, no maximum, default 4). Re-running setup with
     an un-run first election resizes its slots; a counted
     election keeps its count and result. */
  function finishOnboarding(state, candidateCount, makeId, now) {
    if (!ensureStateArrays(state)) {
      return transitionError('No island state to change.');
    }
    var count = Number(candidateCount);
    if (!isFinite(count)) count = DEFAULT_CANDIDATE_COUNT;
    count = Math.max(MIN_CANDIDATE_COUNT, Math.floor(count));
    var at = nowValue(now);
    var created = null;
    if (state.islanders.length > 0 && state.elections.length === 0) {
      var result = createElection(state, {
        kind: 'office', candidateCount: count, now: at
      }, makeId);
      if (result.error) return result;
      created = result.election;
    } else if (state.elections.length > 0 &&
        state.islanders.length > 0) {
      var first = state.elections[0];
      if (first && !first.countResult) {
        first.candidateCount = count;
      }
    }
    if (!state.createdAt) state.createdAt = at;
    return { election: created, candidateCount: count };
  }

  /* The demo island behind "Try a demo election" on the first
     setup screen, shared so main and beta load exactly the same
     island: 12 residents, four parties, one uncounted Demo
     Election (a Mayor election, Deputy Leaders standing, votes
     generated so it can be counted straight away), a counted
     referendum, and a counted President and government election
     with a formed ministry. Building it only returns a fresh
     state; it never touches the current island, so the caller
     decides whether replacing the current island is allowed
     and confirms first when one exists. IDs are fixed demo ids
     whatever makeId is passed, so the demo is the same every
     time; makeId is accepted for parity with the other
     creators. Counted records go through the ordinary count
     and formation transitions, so their electorate snapshots,
     breakdowns, candidate names and MNN reporters are settled
     exactly as a real count settles them. */
  function buildDemoState(makeId, now) {
    var at = nowValue(now != null ? now : makeId);
    var state = newIslandState(at);
    state.islandName = 'Demo Island';
    state.islanders = [
      { id: 'demo-maya', name: 'Maya', type: 'Leader',
        family: 'Confident', ideology: -1 },
      { id: 'demo-leo', name: 'Leo', type: 'Charmer',
        family: 'Energetic', ideology: 0 },
      { id: 'demo-ruby', name: 'Ruby', type: 'Carer',
        family: 'Easy-going', ideology: -2 },
      { id: 'demo-finn', name: 'Finn', type: 'Thinker',
        family: 'Reserved', ideology: 1 },
      { id: 'demo-sam', name: 'Sam', type: 'Dreamer',
        family: 'Easy-going', ideology: -2 },
      { id: 'demo-alex', name: 'Alex', type: 'Bubbly',
        family: 'Energetic', ideology: -1 },
      { id: 'demo-priya', name: 'Priya', type: 'Busy Bee',
        family: 'Confident', ideology: 1 },
      { id: 'demo-tom', name: 'Tom', type: 'Introvert',
        family: 'Reserved', ideology: 0 },
      { id: 'demo-jess', name: 'Jess', type: 'Optimist',
        family: 'Easy-going', ideology: -1 },
      { id: 'demo-max', name: 'Max', type: 'Adventurer',
        family: 'Energetic', ideology: 0 },
      { id: 'demo-zoe', name: 'Zoe', type: 'Headstrong',
        family: 'Confident', ideology: 2 },
      { id: 'demo-eli', name: 'Eli', type: 'Patient',
        family: 'Reserved', ideology: -1 }
    ];
    /* Member lists are rankings: the Leader first, then the
       Deputy Leader, then the other members in order. Priya is
       in no party. */
    state.parties = [
      { id: 'demo-p1', name: 'The Big Plans Party',
        leaderId: 'demo-maya', deputyLeaderId: 'demo-jess',
        slogan: 'Let us build it properly.',
        presidentialPolicy:
          'Free community hall upgrades for everyone',
        mayoralPolicy:
          'Fix the town paths and keep the hall open late',
        memberIds: ['demo-maya', 'demo-jess', 'demo-sam'],
        colour: '#0f766e', ideology: -1,
        leaderLikeability: 1, deputyLeaderLikeability: 2 },
      { id: 'demo-p2', name: 'The Fun Party',
        leaderId: 'demo-leo', deputyLeaderId: 'demo-max',
        slogan: 'More fun, less fuss.',
        presidentialPolicy: 'Free pizza for everyone on Fridays',
        mayoralPolicy: 'A monthly street party on the main road',
        memberIds: ['demo-leo', 'demo-max', 'demo-alex'],
        colour: '#ff6b5e', ideology: 0,
        leaderLikeability: 2, deputyLeaderLikeability: 1 },
      { id: 'demo-p3', name: 'The Kind Island Party',
        leaderId: 'demo-ruby', deputyLeaderId: 'demo-eli',
        slogan: 'Look after each other.',
        presidentialPolicy: 'Free warm fuzzies for every neighbour',
        mayoralPolicy: 'Check in on every neighbour each week',
        memberIds: ['demo-ruby', 'demo-eli'],
        colour: '#fbbf24', ideology: -2,
        leaderLikeability: 2, deputyLeaderLikeability: 1 },
      { id: 'demo-p4', name: 'The Quiet Ideas Party',
        leaderId: 'demo-finn', deputyLeaderId: 'demo-zoe',
        slogan: 'Think first, then act.',
        presidentialPolicy: 'A new library corner in every home',
        mayoralPolicy:
          'Quiet hours and a reading bench in every park',
        memberIds: ['demo-finn', 'demo-zoe', 'demo-tom'],
        colour: '#7c5cbf', ideology: 1,
        leaderLikeability: 0, deputyLeaderLikeability: -1 }
    ];
    state.parties.forEach(function (party) {
      party.logoId = defaultPartyLogoIdValue(party.id);
      party.swing = {};
    });
    function fixedId(id) {
      return function () { return id; };
    }
    var demoElection = createElection(state, {
      kind: 'mayoral', name: 'Demo Election', now: at
    }, fixedId('demo-election')).election;
    /* A counted referendum, so the feature is visible in the
       demo: the Big Plans and Fun parties back the beach, the
       Kind Island party is undecided, and the Quiet Ideas party
       is against it. The ballots use a seeded draw, so the
       demo result is the same every time. */
    var referendum = createReferendum(state, {
      question: 'Should Demo Island build a new beach?',
      now: at
    }, fixedId('demo-referendum')).referendum;
    referendum.stances = {
      'demo-p1': 'yes', 'demo-p2': 'yes',
      'demo-p3': 'maybe', 'demo-p4': 'no'
    };
    referendum.ideologyStances = {
      '-2': 'yes', '-1': 'yes', '0': 'maybe',
      '1': 'no', '2': 'no'
    };
    var draw = 0;
    setGeneratedVotes(state, referendum, generateReferendumBallots({
      referendum: referendum,
      voters: state.islanders,
      partyForIslander: function (id) {
        return partyForIslander(state, id);
      },
      random: function () {
        draw++;
        return core.seededRandom('demo-referendum|' + draw);
      }
    }), 'counted', at);
    countReferendum(state, referendum.id, at);
    /* A counted President and government election with a formed
       ministry, so the government is visible straight away.
       Maya wins the presidency for The Big Plans Party and
       governs in coalition with The Kind Island Party. The
       ballots are set by hand so Maya wins every time, and the
       portfolios mix realistic and whimsical ones. */
    var presidential = createElection(state, {
      kind: 'cabinet', name: 'Demo Presidential Election',
      now: at
    }, fixedId('demo-presidential-election')).election;
    setGeneratedVotes(state, presidential, {
      'demo-maya': ['demo-maya', 'demo-ruby', 'demo-leo', 'demo-finn'],
      'demo-leo': ['demo-leo', 'demo-maya', 'demo-ruby', 'demo-finn'],
      'demo-ruby': ['demo-ruby', 'demo-maya', 'demo-leo', 'demo-finn'],
      'demo-finn': ['demo-finn', 'demo-maya', 'demo-ruby', 'demo-leo'],
      'demo-sam': ['demo-maya', 'demo-ruby', 'demo-leo', 'demo-finn'],
      'demo-alex': ['demo-leo', 'demo-maya', 'demo-finn', 'demo-ruby'],
      'demo-priya': ['demo-maya', 'demo-finn', 'demo-ruby', 'demo-leo'],
      'demo-tom': ['demo-finn', 'demo-maya', 'demo-leo', 'demo-ruby'],
      'demo-jess': ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn'],
      'demo-max': ['demo-leo', 'demo-maya', 'demo-ruby', 'demo-finn'],
      'demo-zoe': ['demo-finn', 'demo-leo', 'demo-maya', 'demo-ruby'],
      'demo-eli': ['demo-ruby', 'demo-maya', 'demo-finn', 'demo-leo']
    }, 'counted', at);
    commitElectionCount(state, presidential.id, null, at);
    var portfolioIds = [
      'demo-portfolio-deputy', 'demo-portfolio-treasurer',
      'demo-portfolio-health', 'demo-portfolio-beaches',
      'demo-portfolio-snacks', 'demo-portfolio-naps'
    ];
    formGovernment(state, presidential.id, {
      partyKeys: ['demo-p1', 'demo-p3'],
      cabinet: [
        { title: 'Deputy President', ministerId: 'demo-ruby' },
        { title: 'Treasurer', ministerId: 'demo-priya' },
        { title: 'Minister for Health', ministerId: 'demo-eli' },
        { title: 'Minister for Beaches', ministerId: 'demo-sam' },
        { title: 'Minister for Snacks', ministerId: 'demo-alex' },
        { title: 'Minister for Naps', ministerId: 'demo-tom' }
      ]
    }, fixedId('demo-portfolio'), at);
    if (presidential.formation) {
      presidential.formation.cabinet.forEach(
        function (portfolio, index) {
          portfolio.id = portfolioIds[index];
        });
    }
    /* The uncounted Demo Election is the one ready to run. */
    state.activeElectionId = demoElection.id;
    return state;
  }

  /* The officials page title and summary, shared so beta and
     main never contradict themselves about a government
     beside a zero single-office count. */
  function officialsTitle(government, multiLeadership) {
    return multiLeadership || government
      ? 'Manage officials' : 'Manage official';
  }

  function officialsSummary(officeCount, vacantCount, government,
      hasPastGovernment) {
    var offices = officeCount === 0
      ? 'no single offices'
      : officeCount + (officeCount === 1
          ? ' single office' : ' single offices') +
        (vacantCount > 0 ? ', ' + vacantCount + ' vacant' : '');
    if (government) {
      return 'Government in office · ' + offices +
        (government.president.holder ? ''
          : (government.president.terms.length === 0
            ? ' · leader to be appointed'
            : ' · ' + government.leaderTitle + ' vacant'));
    }
    if (hasPastGovernment) {
      return (officeCount === 0 ? 'No single offices' : offices) +
        ' · No government in office';
    }
    return officeCount === 0 ? 'No single offices yet' : offices;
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
    pollableItems: pollableItems,
    conductPoll: conductPoll,
    deletePolls: deletePolls,
    settleReporter: settleReporter,
    previewReporter: previewReporter,
    pollingShareLabel: pollingShareLabel,
    pollingShareExactLabel: pollingShareExactLabel,
    pollingPointsLabel: pollingPointsLabel,
    pollingKindLabel: pollingKindLabel,
    pollingPartyDisplayName: pollingPartyDisplayName,
    pollingProjectedWinnerLabel: pollingProjectedWinnerLabel,
    pollingLeadingText: pollingLeadingText,
    pollingLeanRoleInfo: pollingLeanRoleInfo,
    pollingChange: pollingChange,
    pollingGroups: pollingGroups,
    pollingSeries: pollingSeries,
    pollingLean: pollingLean,
    pollingHypothetical: pollingHypothetical,
    pollingSaved: pollingSaved,
    pollingFinalResult: pollingFinalResult,
    pollingDeskChoices: pollingDeskChoices,
    pollingDeskChoiceForRoute: pollingDeskChoiceForRoute,
    buildPollingDeskModel: buildPollingDeskModel,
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
    setPolicyStatus: setPolicyStatus,
    isMayoralElection: isMayoralElection,
    nextMayoralElectionName: nextMayoralElectionName,
    defaultElectionName: defaultElectionName,
    blankCandidateSlot: blankCandidateSlot,
    slotFromParty: slotFromParty,
    electorateSnapshotFor: electorateSnapshotFor,
    eligibleVoterIdsFor: eligibleVoterIdsFor,
    purgeGovernmentLifecycle: purgeGovernmentLifecycle,
    clearGovernmentResult: clearGovernmentResult,
    governmentRoleOf: governmentRoleOf,
    mayorWinConsequence: mayorWinConsequence,
    mayoralCountConflicts: mayoralCountConflicts,
    vacatedRestorationNote: vacatedRestorationNote,
    restoreVacatedOfficesForElection: restoreVacatedOfficesForElection,
    createElection: createElection,
    updateElection: updateElection,
    setCandidateSlot: setCandidateSlot,
    updateCandidateSlot: updateCandidateSlot,
    saveCandidateSlotToParties: saveCandidateSlotToParties,
    addCandidateSlot: addCandidateSlot,
    removeCandidateSlot: removeCandidateSlot,
    setElectionVoteMode: setElectionVoteMode,
    setManualRanking: setManualRanking,
    regenerateElectionVotes: regenerateElectionVotes,
    previewElectionCount: previewElectionCount,
    setElectionTieBreak: setElectionTieBreak,
    commitElectionCount: commitElectionCount,
    deleteElection: deleteElection,
    referendumIsCounted: referendumIsCounted,
    createReferendum: createReferendum,
    updateReferendum: updateReferendum,
    setReferendumStance: setReferendumStance,
    setReferendumIdeologyStance: setReferendumIdeologyStance,
    setReferendumVoteMode: setReferendumVoteMode,
    setReferendumManualVote: setReferendumManualVote,
    regenerateReferendumVotes: regenerateReferendumVotes,
    referendumIdeologyBreakdown: referendumIdeologyBreakdown,
    referendumPartyBreakdown: referendumPartyBreakdown,
    countReferendum: countReferendum,
    deleteReferendum: deleteReferendum,
    regenerateUncountedAutoVotes: regenerateUncountedAutoVotes,
    saveIslander: saveIslander,
    describeIslanderInvolvement: describeIslanderInvolvement,
    removeIslander: removeIslander,
    affiliationSnapshot: affiliationSnapshot,
    appointerAt: appointerAt,
    currentAppointer: currentAppointer,
    appointerLabel: appointerLabel,
    appointerSentence: appointerSentence,
    appointerForTerm: appointerForTerm,
    officeBenchKind: officeBenchKind,
    chamberModel: chamberModel,
    chamberSeatPositions: chamberSeatPositions,
    appointMayorConflict: appointMayorConflict,
    appointOfficial: appointOfficial,
    appointmentStories: appointmentStories,
    appointmentStoryById: appointmentStoryById,
    recordAppointmentStory: recordAppointmentStory,
    retireOccupier: retireOccupier,
    endRole: endRole,
    transferOffice: transferOffice,
    saveOfficeRename: saveOfficeRename,
    vacateMayorForGovernmentRole: vacateMayorForGovernmentRole,
    applyDualOfficeRuleAfterFormation:
      applyDualOfficeRuleAfterFormation,
    formationMayorConflict: formationMayorConflict,
    governmentRoleMayorConflict: governmentRoleMayorConflict,
    ministerPartyKeyFor: ministerPartyKeyFor,
    governingSnapshotFor: governingSnapshotFor,
    governmentCandidatePartyKey: governmentCandidatePartyKey,
    transferGovernmentRole: transferGovernmentRole,
    retireGovernmentRole: retireGovernmentRole,
    dissolveGovernment: dissolveGovernment,
    savePortfolioRename: savePortfolioRename,
    presidentPartyKeyOf: presidentPartyKeyOf,
    coalitionOptionsFor: coalitionOptionsFor,
    cabinetPickerOrder: cabinetPickerOrder,
    newFormationDraft: newFormationDraft,
    formGovernment: formGovernment,
    newIslandState: newIslandState,
    islandHasContent: islandHasContent,
    finishOnboarding: finishOnboarding,
    buildDemoState: buildDemoState,
    officialsTitle: officialsTitle,
    officialsSummary: officialsSummary,
    sittingPresidentId: sittingPresidentId,
    refreshCabinetAutoVotesAfterGovernmentChange:
      refreshCabinetAutoVotesAfterGovernmentChange,
    mayorOfficeRecord: mayorOfficeRecord,
    currentMayorHolder: currentMayorHolder,
    mayorDisplayTitle: mayorDisplayTitle,
    vacateGovernmentRoleForMayor: vacateGovernmentRoleForMayor,
    applyDualOfficeRuleAfterMayoralWin:
      applyDualOfficeRuleAfterMayoralWin,
    leaderTitleOf: leaderTitleOf
  };
});
