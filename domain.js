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

  return {
    candidateIds: candidateIds,
    generateElectionBallots: generateElectionBallots,
    generateReferendumBallots: generateReferendumBallots,
    tallyElection: tallyElection,
    tallyReferendum: tallyReferendum,
    convertLegacyGovernmentElection: core.convertLegacyGovernmentElection,
    hypotheticalTcp: core.hypotheticalTcp,
    pollMath: pollMath
  };
});
