/* The Political Dream: Loaded-save normalisation and date formatting.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['normalise'] = 220;
  function normaliseState() {
    normaliseWarnings = [];
    function isRecord(value) {
      return !!value && typeof value === 'object' && !Array.isArray(value);
    }
    function ensureArray(record, key, label) {
      if (typeof record[key] === 'undefined' || record[key] === null) record[key] = [];
      if (!Array.isArray(record[key])) {
        normaliseWarnings.push(label + ' was not a list, so it was reset.');
        record[key] = [];
      }
      return record[key];
    }
    function setUniqueId(record, prefix, seen) {
      if (typeof record.id !== 'string' || !record.id || seen[record.id]) record.id = uid(prefix);
      seen[record.id] = true;
    }
    /* A vacatedFor tag names the election, appointment or
       transfer that vacated another office, so regenerating or
       deleting that election can restore it while nothing has
       replaced it. Older saves have no tags. A malformed tag is
       dropped; the retirement or dissolution itself stays. */
    function cleanVacatedFor(entry) {
      if (typeof entry.vacatedFor === 'undefined') return;
      var tag = entry.vacatedFor;
      var kinds = ['mayor-election', 'government-formation',
        'government-appointment', 'government-transfer',
        'mayor-appointment', 'mayor-transfer'];
      if (!isRecord(tag) || kinds.indexOf(tag.kind) === -1) {
        delete entry.vacatedFor;
        return;
      }
      var clean = { kind: tag.kind };
      ['electionId', 'appointmentId', 'transferId'].forEach(function (key) {
        if (typeof tag[key] === 'string' && tag[key]) clean[key] = tag[key];
      });
      if (!clean.electionId && !clean.appointmentId && !clean.transferId) {
        delete entry.vacatedFor;
        return;
      }
      entry.vacatedFor = clean;
    }
    function validColour(colour) {
      return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
    }
    /* Party logos: older saves used 6 icons x 5 patterns (30 emblems).
       The picker now has 12 icons x 8 patterns (96 emblems), so an old
       id means a different emblem under the new scheme. Convert each
       old id to the new index with the same icon and pattern, once,
       and remember that the save is on the new scheme. */
    function migratePartyLogoIds() {
      if (state.partyLogoScheme === 2) return;
      function convertLogoId(oldId) {
        if (!Number.isInteger(oldId) || oldId < 0 || oldId >= 30) return oldId;
        return Math.floor(oldId / 5) * PARTY_LOGO_PATTERNS + (oldId % 5);
      }
      state.parties.forEach(function (party) {
        if (isRecord(party)) party.logoId = convertLogoId(party.logoId);
      });
      state.elections.forEach(function (election) {
        if (!isRecord(election)) return;
        if (Array.isArray(election.parties)) {
          election.parties.forEach(function (slot) {
            if (isRecord(slot)) slot.logoId = convertLogoId(slot.logoId);
          });
        } else if (isRecord(election.parties)) {
          Object.keys(election.parties).forEach(function (key) {
            var slot = election.parties[key];
            if (isRecord(slot)) slot.logoId = convertLogoId(slot.logoId);
          });
        }
        /* Legacy seat candidates convert to cabinet portfolios
           below, so their logos convert first. */
        if (Array.isArray(election.seats)) {
          election.seats.forEach(function (seat) {
            if (!isRecord(seat) || !Array.isArray(seat.candidates)) return;
            seat.candidates.forEach(function (candidate) {
              if (isRecord(candidate)) candidate.logoId = convertLogoId(candidate.logoId);
            });
          });
        }
        if (isRecord(election.formation)) {
          (election.formation.governingParties || []).forEach(function (party) {
            if (isRecord(party)) party.logoId = convertLogoId(party.logoId);
          });
          (election.formation.cabinet || []).forEach(function (entry) {
            if (isRecord(entry)) entry.logoId = convertLogoId(entry.logoId);
          });
        }
      });
      state.partyLogoScheme = 2;
    }

    if (!isRecord(state)) throw new Error('The data file must contain a JSON object.');
    if (Number(state.formatVersion) > 1) throw new Error('This data file was made by a newer version of the app.');
    /* Same downgrade guard for the logo scheme: a newer scheme
       means logo ids this build would remap wrongly and then stamp
       back down, so refuse the save instead of rewriting it. */
    if (Number(state.partyLogoScheme) > 2) throw new Error('This data file was made by a newer version of the app.');
    state.formatVersion = 1;
    if (typeof state.islandName !== 'string') state.islandName = '';
    if (typeof state.createdAt !== 'number' || !isFinite(state.createdAt) || state.createdAt <= 0) state.createdAt = Date.now();
    if (!Number.isInteger(state.islandFlagId) || state.islandFlagId < 0 || state.islandFlagId >= 30) state.islandFlagId = null;
    if (typeof state.activeElectionId !== 'string') state.activeElectionId = null;
    ensureArray(state, 'islanders', 'Islanders');
    ensureArray(state, 'parties', 'Parties');
    ensureArray(state, 'elections', 'Elections');
    ensureArray(state, 'referendums', 'Referendums');
    /* Migrate old party logo ids before any logo validation runs, so a
       saved logo keeps the same icon and pattern under the new scheme. */
    migratePartyLogoIds();
    /* Appointments: an official the user appointed rather than
       elected. The party or independent affiliation is recorded
       with the appointment, so deleting the resident or party
       later does not rewrite the term. */
    ensureArray(state, 'appointments', 'Appointments');
    var appointmentIds = Object.create(null);
    state.appointments = state.appointments.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.id !== 'string' || !entry.id || appointmentIds[entry.id]) return false;
      appointmentIds[entry.id] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.personId !== 'string') entry.personId = '';
      if (typeof entry.personName !== 'string' || !entry.personName.trim()) return false;
      entry.personName = entry.personName.trim();
      if (typeof entry.appointedAt !== 'number' || !isFinite(entry.appointedAt) || entry.appointedAt <= 0) return false;
      if (!isRecord(entry.party)) entry.party = null;
      if (entry.party) {
        if (typeof entry.party.name !== 'string') entry.party.name = '';
        if (typeof entry.party.colour !== 'string') entry.party.colour = '#757575';
        if (!Number.isInteger(entry.party.logoId)) entry.party.logoId = 0;
        entry.party.isIndependent = !!entry.party.isIndependent;
        entry.party.leaderId = entry.personId;
        if (!Array.isArray(entry.party.memberIds)) entry.party.memberIds = entry.personId ? [entry.personId] : [];
      }
      return true;
    });
    ensureArray(state, 'retirements', 'Retirements');
    /* A retirement applies to one occupier (one term), not to the
       office title. It keeps the term id, the office title, the
       holder, and the date the occupier retired. Entries without a
       term id or a title are dropped, and a term can only be
       retired once. */
    var retirementKeys = Object.create(null);
    state.retirements = state.retirements.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.termId !== 'string' || !entry.termId.trim()) return false;
      entry.termId = entry.termId.trim();
      if (retirementKeys[entry.termId]) return false;
      retirementKeys[entry.termId] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.holderId !== 'string') entry.holderId = '';
      if (typeof entry.holderName !== 'string') entry.holderName = '';
      if (typeof entry.retiredAt !== 'number' || !isFinite(entry.retiredAt) || entry.retiredAt <= 0) entry.retiredAt = Date.now();
      cleanVacatedFor(entry);
      return true;
    });

    /* Official notes: a free-text note per official (per term), keyed
       by the term id ('election:<id>' or 'transfer:<id>'). Anything
       that is not a string is dropped, so an old or hand-edited save
       cannot break the history page. */
    if (!isRecord(state.officialNotes) || Array.isArray(state.officialNotes)) state.officialNotes = {};
    cleanStringMap(state.officialNotes, false, false);

    /* Office renames: a display name per office, keyed by the
       lowercased original title. The original title stays the
       office's identity, so a rename only changes what the office is
       called going forward; history and stored records keep the
       original. Bad values are dropped. */
    if (!isRecord(state.officeRenames) || Array.isArray(state.officeRenames)) state.officeRenames = {};
    cleanStringMap(state.officeRenames, true, true);

    /* Transfers: a position handed from one party member to another.
       Each entry keeps the office title, both people, the time of the
       transfer and the election that put the first person in office.
       Entries without a title or a valid time are dropped, and each
       transfer id can only appear once. */
    ensureArray(state, 'transfers', 'Transfers');
    var transferIds = Object.create(null);
    state.transfers = state.transfers.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.id !== 'string' || !entry.id || transferIds[entry.id]) return false;
      transferIds[entry.id] = true;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (typeof entry.fromId !== 'string') entry.fromId = '';
      if (typeof entry.fromName !== 'string') entry.fromName = '';
      if (typeof entry.toId !== 'string') entry.toId = '';
      if (typeof entry.toName !== 'string') entry.toName = '';
      if (typeof entry.transferredAt !== 'number' || !isFinite(entry.transferredAt) || entry.transferredAt <= 0) return false;
      if (typeof entry.electionId !== 'string') entry.electionId = '';
      if (typeof entry.appointmentId !== 'string') entry.appointmentId = '';
      if (!isRecord(entry.party)) entry.party = null;
      if (entry.party) {
        if (typeof entry.party.name !== 'string') entry.party.name = '';
        if (typeof entry.party.colour !== 'string') entry.party.colour = '#757575';
        if (!Number.isInteger(entry.party.logoId)) entry.party.logoId = 0;
        entry.party.isIndependent = !!entry.party.isIndependent;
        entry.party.leaderId = entry.toId;
        if (!Array.isArray(entry.party.memberIds)) entry.party.memberIds = entry.toId ? [entry.toId] : [];
      }
      return true;
    });

    var islanderIds = Object.create(null);
    var droppedResidents = 0;
    state.islanders = state.islanders.filter(function (islander) {
      if (!isRecord(islander)) { droppedResidents++; return false; }
      if (typeof islander.name !== 'string' || !islander.name.trim()) { droppedResidents++; return false; }
      if (typeof islander.type !== 'string' || !TYPE_TO_FAMILY[islander.type]) { droppedResidents++; return false; }
      return true;
    });
    if (droppedResidents > 0) normaliseWarnings.push(droppedWarning(droppedResidents, 'resident', 'residents'));
    state.islanders.forEach(function (islander, index) {
      islander.name = islander.name.trim();
      islander.family = TYPE_TO_FAMILY[islander.type];
      setUniqueId(islander, 'm', islanderIds);
      /* Ideology always has a value. An islander from an older
         save gets a seeded outlook from their personality type,
         stable for their id and name, and it is stored from then
         on. */
      if (normaliseIdeology(islander.ideology) === null) {
        islander.ideology = generateIdeologySeeded(islander.type, islander.id + '|' + islander.name);
      } else {
        islander.ideology = normaliseIdeology(islander.ideology);
      }
      if (typeof islander.miiShareUrl !== 'string') islander.miiShareUrl = '';
      islander.miiShareUrl = islander.miiShareUrl.trim();
      if (islander.miiShareUrl) {
        var miiShare = parseTomodachiShareMiiUrl(islander.miiShareUrl);
        if (!miiShare) {
          normaliseWarnings.push(islander.name + ' had an invalid Tomodachi Share Mii URL, so the link was removed.');
          islander.miiShareUrl = '';
        } else {
          islander.miiShareUrl = miiShare.value;
        }
      }
    });

    var partyIds = Object.create(null);
    var droppedParties = 0;
    state.parties = state.parties.filter(function (party) {
      if (!isRecord(party)) { droppedParties++; return false; }
      return true;
    });
    if (droppedParties > 0) normaliseWarnings.push(droppedWarning(droppedParties, 'party', 'parties'));
    state.parties.forEach(function (party, index) {
      setUniqueId(party, 'p', partyIds);
      if (typeof party.name !== 'string') party.name = '';
      if (typeof party.leaderId !== 'string' || !islanderIds[party.leaderId]) party.leaderId = '';
      if (typeof party.deputyLeaderId !== 'string' ||
          !islanderIds[party.deputyLeaderId] ||
          party.deputyLeaderId === party.leaderId) party.deputyLeaderId = '';
      if (typeof party.slogan !== 'string') party.slogan = '';
      /* The old single key policy becomes the Presidential
         Policy. The Mayoral Policy starts empty; the old text
         was not written for the mayoralty, so it is not copied
         across and presented as if it were. */
      if (typeof party.presidentialPolicy !== 'string') {
        party.presidentialPolicy = typeof party.policy === 'string'
          ? party.policy : '';
      }
      if (typeof party.mayoralPolicy !== 'string') party.mayoralPolicy = '';
      delete party.policy;
      ensureArray(party, 'memberIds', 'Party members');
      party.memberIds = party.memberIds.filter(function (id, memberIndex, members) {
        return typeof id === 'string' && !!islanderIds[id] && members.indexOf(id) === memberIndex;
      });
      /* memberIds is the member ranking: Leader first, Deputy
         Leader second. An older save has no deputy field, so
         its rank 2 member becomes Deputy Leader. A leader-only
         party has no deputy yet. A stored deputy who is not in
         the member list is added at rank 2, never left as a
         role held by a non-member. */
      party.memberIds = rankedMemberIds(
        party.memberIds, party.leaderId, party.deputyLeaderId);
      if (party.leaderId) {
        party.deputyLeaderId = party.memberIds.length > 1
          ? party.memberIds[1] : '';
      }
      /* A party from an older save takes the average outlook of
         its members. A party made in the app always has the
         ideology chosen in the form. */
      if (normaliseIdeology(party.ideology) === null) {
        party.ideology = defaultPartyIdeology(party.memberIds.map(islanderById));
      } else {
        party.ideology = normaliseIdeology(party.ideology);
      }
      if (!isRecord(party.swing)) party.swing = {};
      /* Leader likeability defaults to Neutral for a party from
         an older save, so existing leaders are neither liked nor
         disliked until the rating is set in Manage parties. */
      party.leaderLikeability = normaliseLikeability(party.leaderLikeability) === null
        ? 0 : normaliseLikeability(party.leaderLikeability);
      /* Deputy Leader likeability is its own rating, Neutral
         for a party from an older save. It is never copied
         from the Leader rating. */
      party.deputyLeaderLikeability =
        normaliseLikeability(party.deputyLeaderLikeability) === null
          ? 0 : normaliseLikeability(party.deputyLeaderLikeability);
      if (!validColour(party.colour) || !partyColourPasses(party.colour)) {
        if (validColour(party.colour)) normaliseWarnings.push((party.name || 'A party') + ' had a colour without enough contrast for its text, so it was replaced.');
        party.colour = DEFAULT_PARTY_COLOURS[index % DEFAULT_PARTY_COLOURS.length];
      }
      if (!Number.isInteger(party.logoId) || party.logoId < 0 || party.logoId >= PARTY_LOGO_COUNT) party.logoId = defaultPartyLogoId(party.id);
    });

    /* A deleted party still standing in an election keeps its
       identity on that slot, so swing toward it stays in effect
       and must survive saving. Counted slots keep their recorded
       party id the same way. Collect those targets before any
       swing map is filtered, or the save after a party deletion
       would silently drop the swing while the stored ballots
       were generated with it. */
    var standingSwingTargetIds = Object.create(null);
    state.elections.forEach(function (election) {
      if (!isRecord(election) || !Array.isArray(election.parties)) return;
      election.parties.forEach(function (slot) {
        if (!isRecord(slot)) return;
        if (typeof slot.deletedPartyId === 'string' && slot.deletedPartyId) {
          standingSwingTargetIds[slot.deletedPartyId] = true;
        }
        if ((election.countResult || election.countedAt) &&
            typeof slot.partyId === 'string' && slot.partyId) {
          standingSwingTargetIds[slot.partyId] = true;
        }
      });
    });
    state.parties.forEach(function (party) {
      var swing = {};
      Object.keys(party.swing).forEach(function (targetId) {
        if (!partyIds[targetId] && !standingSwingTargetIds[targetId] &&
            targetId !== SWING_INDEPENDENTS_KEY) return;
        var value = Number(party.swing[targetId]);
        if (!isFinite(value)) return;
        swing[targetId] = Math.max(-2, Math.min(2, Math.round(value)));
      });
      party.swing = swing;
    });

    /* The recorded name for a counted candidate who is no
       longer an islander, from wherever this save still holds
       it: the winner name, a formation snapshot or cabinet
       entry, converted seat results, or a saved poll row.
       Nothing is invented when the save holds no name. */
    function recoveredCandidateName(election, candidateId) {
      if (!candidateId) return '';
      if (candidateId === election.winnerId && election.winnerName) {
        return election.winnerName;
      }
      if (isRecord(election.countResult) &&
          election.countResult.winner === candidateId &&
          election.winnerName) {
        return election.winnerName;
      }
      var formation = isRecord(election.formation)
        ? election.formation : null;
      if (formation) {
        if (formation.presidentId === candidateId &&
            formation.presidentName) return formation.presidentName;
        var fromFormation = '';
        (Array.isArray(formation.cabinet) ? formation.cabinet : [])
          .forEach(function (entry) {
            if (!fromFormation && isRecord(entry) &&
                entry.ministerId === candidateId &&
                entry.ministerName) fromFormation = entry.ministerName;
          });
        (Array.isArray(formation.governingParties)
          ? formation.governingParties : []).forEach(function (party) {
          if (!fromFormation && isRecord(party) &&
              party.leaderId === candidateId &&
              party.candidateName) fromFormation = party.candidateName;
        });
        if (fromFormation) return fromFormation;
      }
      var fromSeats = '';
      (Array.isArray(election.convertedSeatResults)
        ? election.convertedSeatResults : []).forEach(function (seat) {
        if (!isRecord(seat)) return;
        if (!fromSeats && seat.winnerId === candidateId &&
            seat.winnerName) fromSeats = seat.winnerName;
        (Array.isArray(seat.candidates) ? seat.candidates : [])
          .forEach(function (candidate) {
            if (!fromSeats && isRecord(candidate) &&
                candidate.candidateId === candidateId &&
                candidate.candidateName) {
              fromSeats = candidate.candidateName;
            }
          });
      });
      if (fromSeats) return fromSeats;
      var fromPolls = '';
      (Array.isArray(state.polls) ? state.polls : [])
        .forEach(function (poll) {
          if (!isRecord(poll) || poll.itemId !== election.id) return;
          ['candidates', 'partyShares', 'tcpShares',
            'hypotheticalTcp'].forEach(function (key) {
            var rows = Array.isArray(poll[key]) ? poll[key] : [];
            rows.forEach(function (row) {
              var shareRows = isRecord(row) && Array.isArray(row.rows)
                ? row.rows : [row];
              shareRows.forEach(function (shareRow) {
                if (isRecord(shareRow) &&
                    shareRow.candidateId === candidateId &&
                    shareRow.candidateName) {
                  fromPolls = shareRow.candidateName;
                }
              });
            });
          });
        });
      return fromPolls;
    }

    var electionIds = Object.create(null);
    var droppedElections = 0;
    state.elections = state.elections.filter(function (election) {
      if (!isRecord(election)) { droppedElections++; return false; }
      /* An election kind this build does not know (a newer save
         opened in an older build, or a hand-edited file) is left
         out with a warning rather than crashing the load. Older
         elections have no kind and are single-office elections. */
      if (typeof election.kind === 'string' && election.kind &&
          election.kind !== 'office' && election.kind !== 'cabinet' &&
          election.kind !== 'government') {
        droppedElections++;
        return false;
      }
      return true;
    });
    if (droppedElections > 0) normaliseWarnings.push(droppedWarning(droppedElections, 'election', 'elections'));
    state.elections.forEach(function (election, electionIndex) {
      setUniqueId(election, 'e', electionIds);
      if (typeof election.name !== 'string' || !election.name.trim()) election.name = 'Election ' + (electionIndex + 1);
      /* A legacy government seat election converts to a President
         and government election on load, preserving its President,
         coalition, dates and seat winners as the initial cabinet.
         The seat record itself is then gone for good. */
      if (election.kind === 'government') {
        var conversion = TLPLCore.convertLegacyGovernmentElection(
          election, state.parties, state.islanders);
        conversion.warnings.forEach(function (warning) {
          normaliseWarnings.push(warning);
        });
        var convertedId = election.id;
        Object.keys(election).forEach(function (key) { delete election[key]; });
        Object.keys(conversion.election).forEach(function (key) {
          election[key] = conversion.election[key];
        });
        election.id = convertedId;
      }
      if (!isValidCandidateCount(election.candidateCount)) election.candidateCount = DEFAULT_CANDIDATE_COUNT;
      if (typeof election.createdAt !== 'number' || !isFinite(election.createdAt) || election.createdAt <= 0) election.createdAt = state.createdAt;
      if (typeof election.countedAt !== 'number' || !isFinite(election.countedAt) || election.countedAt <= 0) election.countedAt = null;
      if (typeof election.winnerTitle !== 'string') election.winnerTitle = '';
      if (typeof election.voteMode !== 'string' || (election.voteMode !== 'manual' && election.voteMode !== 'auto')) election.voteMode = 'auto';
      /* Older elections have no kind: they are single-office
         elections. A President and government election reuses the
         candidate, vote and count cleaning below, then has its
         formation cleaned. */
      election.kind = election.kind === 'cabinet' ? 'cabinet' : 'office';
      if (!election.winnerTitle) {
        election.winnerTitle = election.kind === 'cabinet' ? 'President' : 'Mayor';
      }
      /* Old saves stored election parties as an object keyed by
         candidate id. Migrate it to a list instead of rejecting
         the whole file. */
      if (isRecord(election.parties)) {
        var migratedParties = [];
        Object.keys(election.parties).forEach(function (key) {
          if (isRecord(election.parties[key])) migratedParties.push(election.parties[key]);
        });
        election.parties = migratedParties;
        normaliseWarnings.push('An older election stored its parties in an old format, so it was converted.');
      }
      ensureArray(election, 'parties', 'Election parties');
      while (election.parties.length < election.candidateCount) {
        election.parties.push({ partyId: '', name: '', leaderId: '', partyLeaderId: '', partyDeputyLeaderId: '', candidateExplicit: false, slogan: '', policy: '', presidentialPolicy: '', mayoralPolicy: '', policyKind: 'mayoral', memberIds: [], colour: '', logoId: election.parties.length % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, deputyLeaderLikeability: 0, isIndependent: false, isDraft: false });
      }
      if (election.parties.length > election.candidateCount) election.parties.length = election.candidateCount;

      var candidateIds = [];
      var usedPartyIds = Object.create(null);
      var usedLeaderIds = Object.create(null);
      election.parties.forEach(function (slot, index) {
        if (!isRecord(slot)) {
          normaliseWarnings.push('A party slot in ' + election.name + ' could not be read, so it was reset.');
          election.parties[index] = { partyId: '', name: '', leaderId: '', partyLeaderId: '', partyDeputyLeaderId: '', candidateExplicit: false, slogan: '', policy: '', presidentialPolicy: '', mayoralPolicy: '', policyKind: 'mayoral', memberIds: [], colour: '', logoId: index % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, deputyLeaderLikeability: 0, isIndependent: false, isDraft: false };
          slot = election.parties[index];
        }
        var slotCounted = !!(election.countResult || election.countedAt);
        if (typeof slot.partyId !== 'string') slot.partyId = '';
        if (slot.partyId && !partyIds[slot.partyId] && !slotCounted) {
          /* The Manage parties record is gone. Keep the last party
             details on the slot and say so in the card. */
          slot.partyDeleted = true;
          slot.deletedPartyId = slot.partyId;
          slot.partyId = '';
        }
        if (slot.partyId && usedPartyIds[slot.partyId]) slot.partyId = '';
        if (slot.partyId) usedPartyIds[slot.partyId] = true;
        if (typeof slot.name !== 'string') slot.name = '';
        if (!slot.name && slot.partyId) {
          var linkedName = partyById(slot.partyId);
          if (linkedName) slot.name = linkedName.name;
        }
        if (typeof slot.slogan !== 'string') slot.slogan = '';
        if (typeof slot.policy !== 'string') slot.policy = '';
        /* Slot policies snapshot both commitments, with policy
           holding the one this election uses. A counted legacy
           slot keeps only its recorded key policy, untouched. An
           uncounted legacy slot takes both policies from its
           linked party; a draft slot's old key policy was typed
           for this election, so it becomes that election's kind. */
        var slotPolicyKind = electionPolicyKind(election);
        var slotHasSplitPolicy =
          typeof slot.presidentialPolicy === 'string' ||
          typeof slot.mayoralPolicy === 'string';
        if (!slotHasSplitPolicy && slotCounted) {
          delete slot.presidentialPolicy;
          delete slot.mayoralPolicy;
          delete slot.policyKind;
        } else {
          if (!slotHasSplitPolicy && slot.policy && !slot.partyId) {
            slot[policyFieldForKind(slotPolicyKind)] = slot.policy;
          }
          if (typeof slot.presidentialPolicy !== 'string') {
            slot.presidentialPolicy = '';
          }
          if (typeof slot.mayoralPolicy !== 'string') slot.mayoralPolicy = '';
          if (!slotCounted && slot.partyId) {
            var linkedParty = partyById(slot.partyId);
            if (linkedParty) {
              if (!slot.slogan && linkedParty.slogan) slot.slogan = linkedParty.slogan;
              slot.presidentialPolicy = linkedParty.presidentialPolicy || '';
              slot.mayoralPolicy = linkedParty.mayoralPolicy || '';
            }
          }
          refreshSlotPolicy(slot, election);
        }
        /* A counted election is fully historical: every named
           candidate keeps their slot after that islander is
           deleted, winner, runner-up, eliminated, independent
           or party candidate alike. The slot keeps the id so
           the stored rounds, totals and two-candidate-preferred
           figures still match, and candidateName keeps the
           recorded name for display. An older counted save with
           no snapshot gains one here while the candidate still
           exists; a candidate already gone keeps whatever name
           the save recorded elsewhere (winner name, formation,
           converted seat results or saved polls). Uncounted
           slots stay live: a deleted candidate clears the slot
           and no snapshot is kept. */
        if (typeof slot.leaderId !== 'string' ||
            (!islanderIds[slot.leaderId] && !slotCounted) ||
            usedLeaderIds[slot.leaderId]) slot.leaderId = '';
        if (slot.leaderId) {
          usedLeaderIds[slot.leaderId] = true;
          candidateIds.push(slot.leaderId);
        }
        if (slotCounted && slot.leaderId) {
          var countedCandidate = islanderById(slot.leaderId);
          if (typeof slot.candidateName === 'string' &&
              slot.candidateName.trim()) {
            /* The snapshot from count time stands: a later
               rename never rewrites a counted lineup. */
            slot.candidateName = slot.candidateName.trim();
          } else if (countedCandidate) {
            slot.candidateName = countedCandidate.name;
          } else if (typeof slot.candidateName !== 'string' ||
              !slot.candidateName.trim()) {
            slot.candidateName = recoveredCandidateName(
              election, slot.leaderId);
            if (!slot.candidateName) delete slot.candidateName;
          } else {
            slot.candidateName = slot.candidateName.trim();
          }
        } else {
          delete slot.candidateName;
        }
        ensureArray(slot, 'memberIds', 'Election party members');
        slot.memberIds = slot.memberIds.filter(function (id, memberIndex, members) {
          return typeof id === 'string' && !!id &&
            (slotCounted || !!islanderIds[id]) &&
            members.indexOf(id) === memberIndex;
        });
        if (typeof slot.candidateExplicit !== 'boolean') {
          var explicitParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.candidateExplicit = !!(explicitParty && slot.leaderId &&
            slot.leaderId !== partyCandidateIdForElection(explicitParty, election));
        }
        if (typeof slot.partyDeleted !== 'boolean') slot.partyDeleted = false;
        if (typeof slot.deletedPartyId !== 'string') slot.deletedPartyId = '';
        if (slot.partyId) slot.deletedPartyId = '';
        /* Independent candidacy is explicit on new slots. Older
           slots recorded it as no party id plus the name
           Independent. Canonicalise that shape without touching
           a counted slot's recorded detail beyond the flag and
           name. An uncounted independent has no party slogan,
           policy, ideology, likeability or swing of their own:
           voters judge their personal outlook, and parties use
           their Independents (all) swing towards them. */
        slot.isIndependent = isIndependentSlot(slot);
        /* Keep the auto flag only on an independent slot, and
           only as a real boolean. Older independent slots have
           no flag and keep their recorded colour and logo;
           counted slots are never reseeded here. */
        if (!slot.isIndependent ||
            typeof slot.independentIdentityAuto !== 'boolean') {
          delete slot.independentIdentityAuto;
        }
        if (slot.isIndependent) {
          slot.name = 'Independent';
          slot.partyDeleted = false;
          slot.deletedPartyId = '';
          slot.candidateExplicit = false;
          slot.partyLeaderId = '';
          slot.partyDeputyLeaderId = '';
          if (!slotCounted) {
            slot.slogan = '';
            slot.policy = '';
            slot.presidentialPolicy = '';
            slot.mayoralPolicy = '';
            delete slot.policyKind;
            slot.memberIds = slot.leaderId ? [slot.leaderId] : [];
            slot.ideology = null;
            slot.leaderLikeability = 0;
            slot.deputyLeaderLikeability = 0;
            slot.swing = {};
          }
        }
        if (typeof slot.partyLeaderId !== 'string') {
          var leaderParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.partyLeaderId = leaderParty ? partyLeaderId(leaderParty) : slot.leaderId;
        }
        if (typeof slot.partyDeputyLeaderId !== 'string' ||
            slot.partyDeputyLeaderId === slot.partyLeaderId ||
            (!slotCounted && slot.partyDeputyLeaderId &&
              !islanderIds[slot.partyDeputyLeaderId])) {
          var deputyParty = !slotCounted && slot.partyId
            ? partyById(slot.partyId) : null;
          slot.partyDeputyLeaderId = deputyParty
            ? partyDeputyLeaderId(deputyParty) : '';
        }
        slot.memberIds = rankedMemberIds(slot.memberIds,
          slot.partyId ? slot.partyLeaderId : slot.leaderId,
          slot.partyId ? slot.partyDeputyLeaderId : '');
        if (!slot.partyDeputyLeaderId && slot.partyId &&
            slot.partyLeaderId && slot.memberIds.length > 1) {
          /* A counted legacy slot keeps the deputy implied by
             its recorded ranking. An uncounted slot is corrected
             from Manage parties by the live sync. */
          slot.partyDeputyLeaderId = slot.memberIds[1];
        }
        /* The slot keeps its own copy of the party ideology, like
           the name and colour. An older slot linked to a party
           takes that party's ideology. A draft party with no
           ideology chosen yet stays unset, so saving it still asks
           for a choice; its candidate is judged on their personal
           ideology until then. */
        if (normaliseIdeology(slot.ideology) === null) {
          var linkedIdeologyParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.ideology = linkedIdeologyParty ? normaliseIdeology(linkedIdeologyParty.ideology) : null;
        } else {
          slot.ideology = normaliseIdeology(slot.ideology);
        }
        /* The slot keeps its own copy of the Leader likeability,
           like the ideology. An older slot linked to a party
           takes that party's rating; a draft defaults to Neutral. */
        if (normaliseLikeability(slot.leaderLikeability) === null) {
          var linkedLikeabilityParty = slot.partyId ? partyById(slot.partyId) : null;
          slot.leaderLikeability = linkedLikeabilityParty &&
            normaliseLikeability(linkedLikeabilityParty.leaderLikeability) !== null
            ? normaliseLikeability(linkedLikeabilityParty.leaderLikeability) : 0;
        } else {
          slot.leaderLikeability = normaliseLikeability(slot.leaderLikeability);
        }
        /* The slot snapshots the Deputy Leader rating beside
           the Leader rating. An uncounted older slot takes it
           from its linked party, as live sync would. A counted
           older slot never recorded it, so it reads Neutral
           rather than picking up a rating set after the count. */
        if (normaliseLikeability(slot.deputyLeaderLikeability) === null) {
          var linkedDeputyParty = !slotCounted && slot.partyId
            ? partyById(slot.partyId) : null;
          slot.deputyLeaderLikeability = linkedDeputyParty &&
            normaliseLikeability(linkedDeputyParty.deputyLeaderLikeability) !== null
            ? normaliseLikeability(linkedDeputyParty.deputyLeaderLikeability) : 0;
        } else {
          slot.deputyLeaderLikeability =
            normaliseLikeability(slot.deputyLeaderLikeability);
        }
        if (!isRecord(slot.swing)) slot.swing = {};
        var slotSwing = {};
        Object.keys(slot.swing).forEach(function (targetId) {
          if (!slotCounted && !partyIds[targetId] &&
              !standingSwingTargetIds[targetId] &&
              targetId !== SWING_INDEPENDENTS_KEY) return;
          var value = Number(slot.swing[targetId]);
          if (!isFinite(value)) return;
          slotSwing[targetId] = Math.max(-2, Math.min(2, Math.round(value)));
        });
        slot.swing = slotSwing;
        var linked = slot.partyId ? partyById(slot.partyId) : null;
        if (!validColour(slot.colour) || !partyColourPasses(slot.colour)) slot.colour = linked ? partyColour(linked) : DEFAULT_PARTY_COLOURS[index % DEFAULT_PARTY_COLOURS.length];
        if (!Number.isInteger(slot.logoId) || slot.logoId < 0 || slot.logoId >= PARTY_LOGO_COUNT) {
          slot.logoId = linked ? linked.logoId : defaultPartyLogoId(election.id + '-' + index);
        }
        if (typeof slot.isDraft !== 'boolean') {
          slot.isDraft = !slot.partyId && !!(slot.name || slot.leaderId || slot.slogan || slot.policy || slot.presidentialPolicy || slot.mayoralPolicy || slot.memberIds.length);
        }
        if (slot.partyId || slot.isIndependent) slot.isDraft = false;
      });

      /* An older save may hold a counted result whose candidate
         slot was already cleared when that candidate was
         deleted under the old rules, while the rounds still
         name them. When exactly one candidate is missing and
         exactly one slot is empty, the pairing is unambiguous:
         restore that candidate to the empty slot so the result
         stands, with their name recovered where the save still
         holds it. Anything more ambiguous is left to the
         result validation below, as before. */
      if (isRecord(election.countResult) &&
          Array.isArray(election.countResult.rounds)) {
        var missingCandidateIds = [];
        election.countResult.rounds.forEach(function (round) {
          (isRecord(round) && Array.isArray(round.remaining)
            ? round.remaining : []).forEach(function (id) {
            if (typeof id === 'string' && id &&
                candidateIds.indexOf(id) === -1 &&
                missingCandidateIds.indexOf(id) === -1) {
              missingCandidateIds.push(id);
            }
          });
        });
        if (typeof election.countResult.winner === 'string' &&
            election.countResult.winner &&
            candidateIds.indexOf(election.countResult.winner) === -1 &&
            missingCandidateIds.indexOf(election.countResult.winner) === -1) {
          missingCandidateIds.push(election.countResult.winner);
        }
        var emptySlots = election.parties.filter(function (slot) {
          return !slot.leaderId;
        });
        if (missingCandidateIds.length === 1 && emptySlots.length === 1) {
          var restoredSlot = emptySlots[0];
          restoredSlot.leaderId = missingCandidateIds[0];
          candidateIds.push(restoredSlot.leaderId);
          var restoredName = recoveredCandidateName(
            election, restoredSlot.leaderId);
          if (restoredName) restoredSlot.candidateName = restoredName;
          restoredSlot.memberIds = rankedMemberIds(
            restoredSlot.memberIds,
            restoredSlot.partyId ? restoredSlot.partyLeaderId
              : restoredSlot.leaderId,
            restoredSlot.partyId ? restoredSlot.partyDeputyLeaderId : '');
          restoredSlot.isIndependent = isIndependentSlot(restoredSlot);
          if (restoredSlot.isIndependent) {
            restoredSlot.name = 'Independent';
          }
        }
      }

      if (!isRecord(election.votes)) election.votes = {};
      var electionCounted = !!(election.countResult || election.countedAt);
      var normalizedVotes = {};
      Object.keys(election.votes).forEach(function (voterId) {
        /* Counted ballots are historical: a deleted voter's
           ballot and rankings naming a deleted candidate stay
           as recorded, so turnout, breakdowns and preference
           flow describe the count that happened. Uncounted
           ballots stay live and lose deleted voters. */
        if ((!electionCounted && !islanderIds[voterId]) ||
            !Array.isArray(election.votes[voterId])) return;
        normalizedVotes[voterId] = election.votes[voterId].slice(0, election.candidateCount).map(function (id) {
          return typeof id === 'string' && candidateIds.indexOf(id) !== -1 ? id : '';
        });
      });
      election.votes = normalizedVotes;
      if (!isRecord(election.tieBreaks)) election.tieBreaks = {};
      var savedResult = election.countResult;
      if (!isRecord(savedResult) || typeof savedResult.winner !== 'string' ||
          candidateIds.indexOf(savedResult.winner) === -1 ||
          !Array.isArray(savedResult.rounds) || savedResult.rounds.length === 0 ||
          typeof savedResult.formal !== 'number' || !isFinite(savedResult.formal) ||
          typeof savedResult.informal !== 'number' || !isFinite(savedResult.informal)) {
        election.countResult = null;
      } else {
        var validResult = savedResult.rounds.every(function (round) {
          return isRecord(round) && Array.isArray(round.remaining) && isRecord(round.counts) &&
            typeof round.round === 'number' && isFinite(round.round) &&
            round.remaining.every(function (id) {
              return candidateIds.indexOf(id) !== -1 && typeof round.counts[id] === 'number' && isFinite(round.counts[id]);
            });
        });
        if (validResult && savedResult.tcp) {
          validResult = isRecord(savedResult.tcp) && Array.isArray(savedResult.tcp.candidates) &&
            savedResult.tcp.candidates.length === 2 && isRecord(savedResult.tcp.counts) &&
            savedResult.tcp.candidates.every(function (id) {
              return candidateIds.indexOf(id) !== -1 && typeof savedResult.tcp.counts[id] === 'number' && isFinite(savedResult.tcp.counts[id]);
            });
        }
        if (!validResult) election.countResult = null;
      }
      if (election.countResult) {
        if (!Array.isArray(election.countResult.notes)) election.countResult.notes = [];
        else election.countResult.notes = election.countResult.notes.filter(function (note) { return typeof note === 'string'; });
        election.winnerId = election.countResult.winner;
        var winner = islanderById(election.winnerId);
        /* The winner may be a former islander (deleted after
           winning); the stored name is kept so the result and
           history still name them. */
        election.winnerName = winner ? winner.name : (election.winnerName || '');
        if (!election.countedAt) election.countedAt = Date.now();
      } else if (election.kind === 'cabinet' && election.convertedFromSeats &&
          election.countedAt && (election.winnerId || election.formation)) {
        /* A converted legacy government has no presidential count
           to validate: no votes are invented for it. Its counted
           date, President and formation stand as converted. */
        election.countResult = null;
        var convertedWinner = election.winnerId
          ? islanderById(election.winnerId) : null;
        if (convertedWinner) election.winnerName = convertedWinner.name;
        election.resultStale = false;
      } else {
        election.winnerId = null;
        election.winnerName = null;
        election.countedAt = null;
        /* A result that did not survive leaves no preserved
           candidate: any slot leader who is no longer an
           islander is cleared so the lineup can be rebuilt,
           and no counted name snapshot is kept. */
        election.parties.forEach(function (slot) {
          if (slot.leaderId && !islanderIds[slot.leaderId]) slot.leaderId = '';
          delete slot.candidateName;
        });
      }
      if (!election.countResult) election.resultStale = false;
      else if (typeof election.resultStale !== 'boolean') election.resultStale = false;
      if (election.kind === 'cabinet' && election.convertedFromSeats &&
          !election.countResult) {
        /* No single presidential vote was cast, so there is no
           presidential electorate to snapshot. Each converted seat
           keeps its own recorded electorate size. */
        delete election.electorateSnapshot;
      } else if (!election.countResult && election.voteMode === 'manual' &&
          !election.electorateSnapshot) {
        /* Manual abstainers may have no stored ballot in an older
           save, so do not derive eligibility from ballot keys. The
           set is captured when manual votes are next opened. */
        delete election.electorateSnapshot;
      } else {
        normaliseElectorateSnapshot(election,
          election.countResult
            ? (Number(election.countResult.formal) || 0) +
              (Number(election.countResult.informal) || 0)
            : Object.keys(election.votes || {}).length,
          election.countedAt);
      }
      /* Policy tracker snapshot for this election only. It keeps
         its own copy of the counted policy, so party edits or
         deletion do not move it. */
      if (isRecord(election.policyTracker) &&
          ['not-started', 'in-progress', 'delivered', 'broken']
            .indexOf(election.policyTracker.status) !== -1 &&
          typeof election.policyTracker.policy === 'string' &&
          election.policyTracker.policy) {
        election.policyTracker = {
          status: election.policyTracker.status,
          policy: election.policyTracker.policy,
          policyKind: ['presidential', 'mayoral', 'key']
            .indexOf(election.policyTracker.policyKind) !== -1
            ? election.policyTracker.policyKind : 'key',
          partyName: typeof election.policyTracker.partyName === 'string'
            ? election.policyTracker.partyName : '',
          winnerId: typeof election.policyTracker.winnerId === 'string'
            ? election.policyTracker.winnerId : '',
          winnerName: typeof election.policyTracker.winnerName === 'string'
            ? election.policyTracker.winnerName : '',
          updatedAt: typeof election.policyTracker.updatedAt === 'number' &&
            isFinite(election.policyTracker.updatedAt)
            ? election.policyTracker.updatedAt : null
        };
      } else {
        delete election.policyTracker;
      }
      if (election.kind === 'cabinet') {
        normaliseCabinetFormation(election, islanderIds);
      } else {
        delete election.formation;
        delete election.convertedFromSeats;
        delete election.convertedSeatResults;
      }
    });
    if (!electionById(state.activeElectionId)) {
      state.activeElectionId = state.elections.length > 0 ? state.elections[0].id : null;
    }

    /* Referendums: a Yes/No vote on a question, just for the
       record. Party stances name a real party and ideology
       stances name one of the five ideology points; both are Yes,
       No or Maybe, anything else is Maybe, and older saves with
       no ideology stances load as all Maybe. Votes name a real
       islander and are
       Yes or No. A counted referendum keeps its recorded result
       exactly; later resident deletion does not rewrite history. */
    var referendumIds = Object.create(null);
    var droppedReferendums = 0;
    state.referendums = state.referendums.filter(function (ref) {
      if (!isRecord(ref)) { droppedReferendums++; return false; }
      return true;
    });
    if (droppedReferendums > 0) normaliseWarnings.push(droppedWarning(droppedReferendums, 'referendum', 'referendums'));
    state.referendums.forEach(function (ref, refIndex) {
      setUniqueId(ref, 'r', referendumIds);
      if (typeof ref.question !== 'string' || !ref.question.trim()) ref.question = 'Referendum ' + (refIndex + 1);
      ref.question = ref.question.trim().slice(0, 120);
      if (typeof ref.createdAt !== 'number' || !isFinite(ref.createdAt) || ref.createdAt <= 0) ref.createdAt = state.createdAt;
      if (typeof ref.countedAt !== 'number' || !isFinite(ref.countedAt) || ref.countedAt <= 0) ref.countedAt = null;
      if (typeof ref.voteMode !== 'string' || (ref.voteMode !== 'manual' && ref.voteMode !== 'auto')) ref.voteMode = 'auto';
      if (!isRecord(ref.stances)) ref.stances = {};
      var cleanStances = {};
      Object.keys(ref.stances).forEach(function (partyId) {
        if (!partyIds[partyId] && !(ref.countedAt || ref.result)) return;
        var stance = ref.stances[partyId];
        cleanStances[partyId] = stance === 'yes' || stance === 'no' ? stance : 'maybe';
      });
      ref.stances = cleanStances;
      if (!isRecord(ref.ideologyStances)) ref.ideologyStances = {};
      var cleanIdeologyStances = {};
      Object.keys(ref.ideologyStances).forEach(function (key) {
        var ideology = normaliseIdeology(Number(key));
        if (ideology === null || String(ideology) !== key) return;
        var stance = ref.ideologyStances[key];
        cleanIdeologyStances[key] = stance === 'yes' || stance === 'no' ? stance : 'maybe';
      });
      ref.ideologyStances = cleanIdeologyStances;
      if (!isRecord(ref.votes)) ref.votes = {};
      var cleanVotes = {};
      Object.keys(ref.votes).forEach(function (voterId) {
        if (!islanderIds[voterId]) return;
        if (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no') cleanVotes[voterId] = ref.votes[voterId];
      });
      ref.votes = cleanVotes;
      if (isRecord(ref.result) && isFinite(ref.result.yes) && isFinite(ref.result.no)) {
        ref.result = {
          yes: Math.max(0, Math.round(ref.result.yes)),
          no: Math.max(0, Math.round(ref.result.no))
        };
        if (!ref.countedAt) ref.countedAt = Date.now();
        /* The ideology breakdown as counted, so later ideology
           edits do not rewrite a counted result. Older counted
           referendums have none and derive it once from the
           votes and islanders that remain. */
        if (Array.isArray(ref.ideologyBreakdown)) {
          ref.ideologyBreakdown = ref.ideologyBreakdown.filter(function (row) {
            return isRecord(row) && normaliseIdeology(row.ideology) !== null &&
              isFinite(row.yes) && isFinite(row.no);
          }).map(function (row) {
            return {
              ideology: normaliseIdeology(row.ideology),
              stance: row.stance === 'yes' || row.stance === 'no' ? row.stance : 'maybe',
              yes: Math.max(0, Math.round(row.yes)),
              no: Math.max(0, Math.round(row.no))
            };
          });
          if (ref.ideologyBreakdown.length === 0) delete ref.ideologyBreakdown;
        } else {
          ref.ideologyBreakdown = referendumIdeologyBreakdown(ref);
          if (ref.ideologyBreakdown.length === 0) delete ref.ideologyBreakdown;
        }
        /* The party breakdown as counted, with each party identity
           and voter assignment snapshotted. Older counted
           referendums have none, so derive it once from the parties
           and votes that remain; after that, renaming, recolouring,
           deleting a party or moving members cannot rewrite it. */
        /* The ballots as counted, snapshotted by voter id. The
           live votes map loses a resident when they are deleted,
           but the counted result and History leader vote stay as
           recorded. Older counted referendums derive the snapshot
           once from the votes and recorded party assignments that
           remain, without inventing ballots already gone. */
        var countedVotes = {};
        if (isRecord(ref.countedVotes)) {
          Object.keys(ref.countedVotes).forEach(function (voterId) {
            if (ref.countedVotes[voterId] === 'yes' ||
                ref.countedVotes[voterId] === 'no') {
              countedVotes[voterId] = ref.countedVotes[voterId];
            }
          });
        }
        (Array.isArray(ref.partyBreakdown) ? ref.partyBreakdown : [])
          .forEach(function (row) {
            ((row && row.voterIds) || []).forEach(function (voterId) {
              if (!countedVotes[voterId] &&
                  (ref.votes[voterId] === 'yes' ||
                   ref.votes[voterId] === 'no')) {
                countedVotes[voterId] = ref.votes[voterId];
              }
            });
          });
        Object.keys(ref.votes).forEach(function (voterId) {
          if (!countedVotes[voterId]) countedVotes[voterId] = ref.votes[voterId];
        });
        ref.countedVotes = countedVotes;
        ref.partyBreakdown = normaliseReferendumPartyBreakdown(ref);
      } else {
        ref.result = null;
        ref.countedAt = null;
        delete ref.ideologyBreakdown;
        delete ref.partyBreakdown;
        delete ref.countedVotes;
      }
      if (!ref.result && ref.voteMode === 'manual' &&
          !ref.electorateSnapshot) {
        delete ref.electorateSnapshot;
      } else {
        normaliseElectorateSnapshot(ref,
          ref.result ? ref.result.yes + ref.result.no
            : Object.keys(ref.votes || {}).length,
          ref.countedAt);
      }
    });

    /* MNN polling history: snapshot records saved when a poll is
       conducted, so sentiment can be shown over time even after
       the polled item, a party or a resident is deleted or
       renamed. Older saves have no list and gain an empty one.
       Records are cleaned field by field but never pruned for
       naming an item that no longer exists. */
    ensureArray(state, 'polls', 'Polling history');
    function pollNumber(value) {
      var number = Number(value);
      return isFinite(number) && number > 0 ? number : 0;
    }
    function pollText(value) {
      return typeof value === 'string' ? value : '';
    }
    function cleanPollShareRows(rows) {
      if (!Array.isArray(rows)) return [];
      return rows.filter(isRecord).map(function (row) {
        var clean = {
          partyKey: pollText(row.partyKey),
          partyId: pollText(row.partyId),
          partyName: pollText(row.partyName) || 'Independent',
          candidateId: pollText(row.candidateId),
          candidateName: pollText(row.candidateName),
          roleKind: ['leader', 'deputy', 'independent']
            .indexOf(row.roleKind) !== -1 ? row.roleKind : '',
          roleCandidateId: pollText(row.roleCandidateId),
          roleCandidateName: pollText(row.roleCandidateName),
          roleFallback: row.roleFallback === true,
          isIndependent: row.isIndependent === true,
          colour: validColour(row.colour) ? row.colour : DEFAULT_PARTY_COLOURS[0],
          logoId: Number.isInteger(row.logoId) && row.logoId >= 0 &&
            row.logoId < PARTY_LOGO_COUNT ? row.logoId : null,
          firstPrefs: pollNumber(row.firstPrefs),
          share: pollNumber(row.share)
        };
        if (row.votes !== undefined) clean.votes = pollNumber(row.votes);
        if (typeof row.independentIdentityAuto === 'boolean') {
          clean.independentIdentityAuto = row.independentIdentityAuto;
        }
        return clean;
      });
    }
    function cleanPollPreferenceFlow(matrix) {
      if (!isRecord(matrix)) return {};
      var clean = {};
      Object.keys(matrix).slice(0, 40).forEach(function (fromKey) {
        if (!isRecord(matrix[fromKey])) return;
        var row = {};
        Object.keys(matrix[fromKey]).slice(0, 40).forEach(function (toKey) {
          var count = pollNumber(matrix[fromKey][toKey]);
          if (count > 0 && toKey !== fromKey) row[toKey] = count;
        });
        if (Object.keys(row).length) clean[fromKey] = row;
      });
      return clean;
    }
    function cleanPollHypotheticalTcp(pairs) {
      if (!Array.isArray(pairs)) return [];
      return pairs.filter(isRecord).map(function (pair) {
        var rows = cleanPollShareRows(pair.rows);
        if (rows.length !== 2) return null;
        return {
          rows: rows,
          exhausted: pollNumber(pair.exhausted),
          informal: pollNumber(pair.informal),
          total: pollNumber(pair.total)
        };
      }).filter(function (pair) { return !!pair; }).slice(0, 12);
    }
    var pollIds = Object.create(null);
    var droppedPolls = 0;
    state.polls = state.polls.filter(function (poll) {
      if (!isRecord(poll)) { droppedPolls++; return false; }
      if (poll.kind !== 'office' && poll.kind !== 'cabinet' &&
          poll.kind !== 'government' && poll.kind !== 'referendum') {
        droppedPolls++;
        return false;
      }
      return true;
    });
    if (droppedPolls > 0) normaliseWarnings.push(droppedWarning(droppedPolls, 'saved poll', 'saved polls'));
    state.polls.forEach(function (poll) {
      /* A saved government seat poll becomes a President and
         government snapshot: its party shares and outcome text
         are kept exactly as recorded, and the per-seat detail
         goes with the seat system. It still renders in polling
         history beside newer cabinet polls of the same election. */
      if (poll.kind === 'government') {
        poll.kind = 'cabinet';
        poll.convertedFromSeats = true;
      } else {
        poll.convertedFromSeats = poll.convertedFromSeats === true;
      }
      delete poll.seats;
      delete poll.totalSeats;
      setUniqueId(poll, 'poll', pollIds);
      if (typeof poll.conductedAt !== 'number' || !isFinite(poll.conductedAt) || poll.conductedAt <= 0) {
        poll.conductedAt = state.createdAt;
      }
      poll.itemId = pollText(poll.itemId);
      poll.itemName = pollText(poll.itemName) || 'Untitled vote';
      poll.winnerTitle = pollText(poll.winnerTitle);
      poll.percent = Math.max(POLL_MIN_PERCENT, Math.min(POLL_MAX_PERCENT,
        pollNumber(poll.percent) || POLL_DEFAULT_PERCENT));
      poll.sampleSize = pollNumber(poll.sampleSize);
      poll.electorateSize = pollNumber(poll.electorateSize);
      poll.manual = poll.manual === true;
      poll.outcomeText = pollText(poll.outcomeText);
      poll.projectedWinnerId = pollText(poll.projectedWinnerId) || null;
      poll.projectedWinnerName = pollText(poll.projectedWinnerName);
      poll.projectedWinnerPartyName = pollText(poll.projectedWinnerPartyName);
      poll.candidates = Array.isArray(poll.candidates)
        ? poll.candidates.filter(isRecord).map(function (candidate) {
          var cleanCandidate = {
            candidateId: pollText(candidate.candidateId),
            candidateName: pollText(candidate.candidateName),
            roleKind: ['leader', 'deputy', 'independent']
              .indexOf(candidate.roleKind) !== -1
              ? candidate.roleKind : '',
            roleCandidateId: pollText(candidate.roleCandidateId),
            roleCandidateName: pollText(candidate.roleCandidateName),
            roleFallback: candidate.roleFallback === true,
            partyId: pollText(candidate.partyId),
            partyKey: pollText(candidate.partyKey),
            partyName: pollText(candidate.partyName) || 'Independent',
            isIndependent: candidate.isIndependent === true,
            colour: validColour(candidate.colour) ? candidate.colour : DEFAULT_PARTY_COLOURS[0],
            logoId: Number.isInteger(candidate.logoId) && candidate.logoId >= 0 &&
              candidate.logoId < PARTY_LOGO_COUNT ? candidate.logoId : null,
            firstPrefs: pollNumber(candidate.firstPrefs),
            share: pollNumber(candidate.share)
          };
          if (typeof candidate.independentIdentityAuto === 'boolean') {
            cleanCandidate.independentIdentityAuto =
              candidate.independentIdentityAuto;
          }
          return cleanCandidate;
        })
        : [];
      poll.partyShares = cleanPollShareRows(poll.partyShares);
      /* Two-candidate-preferred shares recorded from the sampled
         count. Polls saved before this was recorded have none,
         and stay honestly empty rather than being reconstructed
         from first preferences. */
      poll.tcpShares = cleanPollShareRows(poll.tcpShares);
      /* Hypothetical pairings are recorded only from the sampled
         ballots of polls conducted after this was added. Older
         polls stay empty: pairings are never reconstructed from
         first-preference or final-two shares. */
      poll.hypotheticalTcp = cleanPollHypotheticalTcp(poll.hypotheticalTcp);
      /* Inbound preference flow is recorded only from the sampled
         ballots of polls conducted after this was added. Older
         polls stay empty: next preferences are never reconstructed
         from first-preference or final-two shares. */
      poll.preferenceFlow = cleanPollPreferenceFlow(poll.preferenceFlow);
      poll.yes = pollNumber(poll.yes);
      poll.no = pollNumber(poll.no);
      poll.yesShare = pollNumber(poll.yesShare);
      poll.noShare = pollNumber(poll.noShare);
    });

    /* Migrate the old per-title retired offices onto the latest term
       of each title. The person stays retired, but the title is free
       for future elections. An office with no counted election has
       no term to retire, so its entry is dropped. */
    if (Array.isArray(state.retiredOffices)) {
      var oldRetired = state.retiredOffices;
      var migratedKeys = Object.create(null);
      state.retirements.forEach(function (entry) { migratedKeys[entry.termId] = true; });
      oldRetired.forEach(function (entry) {
        if (!isRecord(entry)) return;
        var titleKey = typeof entry.titleKey === 'string' && entry.titleKey.trim() ? entry.titleKey.trim().toLocaleLowerCase() : titleKeyOf(entry.title);
        if (!titleKey) return;
        var holder = currentHolderForTitle(titleKey);
        if (!holder) return;
        var termId = holder.termId;
        if (migratedKeys[termId]) return;
        migratedKeys[termId] = true;
        var title = typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : String((holder.election && holder.election.winnerTitle) || titleKey || 'Mayor').trim();
        state.retirements.push({
          termId: termId,
          title: title,
          titleKey: titleKey,
          holderId: holder.winnerId || '',
          holderName: holder.winnerName || '',
          retiredAt: typeof entry.retiredAt === 'number' && isFinite(entry.retiredAt) && entry.retiredAt > 0 ? entry.retiredAt : Date.now()
        });
      });
      delete state.retiredOffices;
    }

    /* Migrate the short-lived per-office notes onto the latest term of
       each office, then drop the old field. A note is only kept when
       the office has a term to attach it to. */
    if (isRecord(state.officeNotes)) {
      var oldOfficeNotes = state.officeNotes;
      var migrationWings = buildHistoryTerms();
      Object.keys(oldOfficeNotes).forEach(function (oldKey) {
        var oldNote = oldOfficeNotes[oldKey];
        if (typeof oldNote !== 'string' || !oldNote.trim()) return;
        for (var i = 0; i < migrationWings.length; i++) {
          if (migrationWings[i].titleKey === oldKey.trim().toLocaleLowerCase()) {
            var latestTerm = migrationWings[i].terms[0];
            if (latestTerm) state.officialNotes[latestTerm.termId] = oldNote;
            break;
          }
        }
      });
      delete state.officeNotes;
    }

    /* Repair appointments made through a renamed office's display
       title by an older build: they were stored under the display
       title as a duplicate office instead of filling the renamed
       vacant office. Map them, and their transfers and retirements,
       back to the original title identity. A separate election using
       the display title as its own winner title is left alone. */
    Object.keys(state.officeRenames || {}).forEach(function (originalKey) {
      var displayTitle = state.officeRenames[originalKey];
      var displayKey = displayTitle.toLocaleLowerCase();
      if (!displayKey || displayKey === originalKey) return;
      var originalTitle = '';
      state.elections.forEach(function (election) {
        if (election.kind === 'office' && titleKeyOf(election.winnerTitle) === originalKey) {
          originalTitle = election.winnerTitle;
        }
      });
      if (!originalTitle) {
        (state.appointments || []).forEach(function (appointment) {
          if (appointment.titleKey === originalKey) originalTitle = appointment.title;
        });
      }
      if (!originalTitle) return;
      var separateOffice = state.elections.some(function (election) {
        return election.kind === 'office' && titleKeyOf(election.winnerTitle) === displayKey;
      });
      if (separateOffice) return;
      [state.appointments, state.transfers, state.retirements].forEach(function (records) {
        (records || []).forEach(function (entry) {
          if (entry.titleKey === displayKey &&
              String(entry.title || '').trim().toLocaleLowerCase() === displayKey) {
            entry.title = originalTitle;
            entry.titleKey = originalKey;
          }
        });
      });
    });

    /* Ended offices: a role ended permanently with End role. The
       office card is deleted from the Manage officials page, past
       history is not changed, and the title stays free. A title can
       only be ended once. An entry is dropped when a later counted
       election for that title rebuilds the office. */
    ensureArray(state, 'endedOffices', 'Ended offices');
    var endedOfficeKeys = Object.create(null);
    state.endedOffices = state.endedOffices.filter(function (entry) {
      if (!isRecord(entry)) return false;
      if (typeof entry.title !== 'string' || !entry.title.trim()) return false;
      entry.title = entry.title.trim();
      normaliseTitleKey(entry);
      if (endedOfficeKeys[entry.titleKey]) return false;
      endedOfficeKeys[entry.titleKey] = true;
      if (typeof entry.endedAt !== 'number' || !isFinite(entry.endedAt) || entry.endedAt <= 0) entry.endedAt = Date.now();
      if (typeof entry.lastHolderId !== 'string') entry.lastHolderId = '';
      if (typeof entry.lastHolderName !== 'string') entry.lastHolderName = '';
      if (typeof entry.lastTermId !== 'string') entry.lastTermId = '';
      /* A counted election after the ending rebuilds the office, so
         the entry is stale and can go. */
      var rebuilt = state.elections.some(function (election) {
        return election.kind === 'office' && election.countedAt && election.winnerName &&
          titleKeyOf(election.winnerTitle) === entry.titleKey &&
          election.countedAt > entry.endedAt;
      }) || (state.appointments || []).some(function (appointment) {
        return appointment.titleKey === entry.titleKey &&
          appointment.appointedAt > entry.endedAt;
      });
      return !rebuilt;
    });

    /* Government lifecycle records: transfers and appointments of
       the President and ministers, retirements from those roles,
       and early dissolutions. Each record belongs to one formed
       government, named by its election and formedAt, so a record
       left behind by a cleared, re-run or deleted government is
       dropped here instead of attaching to a later one. Older
       saves have none of these lists and simply gain empty ones. */
    ensureArray(state, 'governmentTransfers', 'Government transfers');
    ensureArray(state, 'governmentRetirements', 'Government retirements');
    ensureArray(state, 'dissolvedGovernments', 'Dissolved governments');
    var formedGovernments = Object.create(null);
    state.elections.forEach(function (election) {
      if (TLPLCore.isFormedGovernment(election)) formedGovernments[election.id] = election;
    });
    function cleanGovernmentRecord(entry, seenIds) {
      if (!isRecord(entry)) return false;
      var election = typeof entry.electionId === 'string' ? formedGovernments[entry.electionId] : null;
      if (!election) return false;
      var formedAt = TLPLCore.governmentFormedAt(election);
      if (typeof entry.formedAt === 'number' && isFinite(entry.formedAt) &&
          entry.formedAt > 0 && entry.formedAt !== formedAt) return false;
      entry.formedAt = formedAt;
      if (typeof entry.id !== 'string' || !entry.id || seenIds[entry.id]) entry.id = uid('g');
      seenIds[entry.id] = true;
      return true;
    }
    /* Legacy lifecycle records named the leader prime-minister
       and each minister a seat. They convert with the government:
       the role becomes president or portfolio, and the seat id
       becomes the portfolio id, which conversion kept stable.
       Note keys convert the same way below. */
    function migrateGovernmentRole(entry) {
      if (entry.role === 'prime-minister') entry.role = 'president';
      if (entry.role === 'seat') {
        entry.role = 'portfolio';
        if (!entry.portfolioId) entry.portfolioId = entry.seatId;
      }
      delete entry.seatId;
      if (typeof entry.termId === 'string') {
        entry.termId = entry.termId
          .replace(/^government-pm:/, 'government-president:')
          .replace(/^government-seat:/, 'government-portfolio:');
      }
    }
    function portfolioKnown(entry) {
      var election = formedGovernments[entry.electionId];
      return !!(election && election.formation &&
        (election.formation.cabinet || []).some(function (portfolio) {
          return portfolio.id === entry.portfolioId;
        }));
    }
    var govTransferIds = Object.create(null);
    state.governmentTransfers = state.governmentTransfers.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, govTransferIds)) return false;
      migrateGovernmentRole(entry);
      if (entry.role !== 'president' && entry.role !== 'portfolio') return false;
      if (entry.role === 'portfolio') {
        if (!portfolioKnown(entry)) return false;
      } else {
        entry.portfolioId = null;
      }
      if (typeof entry.fromId !== 'string') entry.fromId = '';
      if (typeof entry.fromName !== 'string') entry.fromName = '';
      if (typeof entry.toId !== 'string' || !entry.toId) return false;
      if (typeof entry.toName !== 'string') entry.toName = '';
      if (typeof entry.partyKey !== 'string') entry.partyKey = '';
      entry.appointment = entry.appointment === true;
      if (typeof entry.transferredAt !== 'number' || !isFinite(entry.transferredAt) ||
          entry.transferredAt <= 0) return false;
      return true;
    });
    var govRetirementIds = Object.create(null);
    var govRetirementTerms = Object.create(null);
    state.governmentRetirements = state.governmentRetirements.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, govRetirementIds)) return false;
      migrateGovernmentRole(entry);
      if (entry.role !== 'president' && entry.role !== 'portfolio') return false;
      if (entry.role === 'portfolio') {
        if (!portfolioKnown(entry)) return false;
      } else {
        entry.portfolioId = null;
      }
      if (typeof entry.termId !== 'string') entry.termId = '';
      if (entry.termId && govRetirementTerms[entry.termId]) return false;
      if (entry.termId) govRetirementTerms[entry.termId] = true;
      if (typeof entry.holderId !== 'string') entry.holderId = '';
      if (typeof entry.holderName !== 'string') entry.holderName = '';
      if (typeof entry.partyKey !== 'string') entry.partyKey = '';
      if (typeof entry.retiredAt !== 'number' || !isFinite(entry.retiredAt) ||
          entry.retiredAt <= 0) return false;
      cleanVacatedFor(entry);
      return true;
    });
    var dissolvedIds = Object.create(null);
    var dissolvedElections = Object.create(null);
    state.dissolvedGovernments = state.dissolvedGovernments.filter(function (entry) {
      if (!cleanGovernmentRecord(entry, dissolvedIds)) return false;
      if (dissolvedElections[entry.electionId]) return false;
      if (typeof entry.dissolvedAt !== 'number' || !isFinite(entry.dissolvedAt) ||
          entry.dissolvedAt <= 0) return false;
      dissolvedElections[entry.electionId] = true;
      if (typeof entry.presidentId !== 'string') {
        entry.presidentId = typeof entry.primeMinisterId === 'string'
          ? entry.primeMinisterId : '';
      }
      if (typeof entry.presidentName !== 'string') {
        entry.presidentName = typeof entry.primeMinisterName === 'string'
          ? entry.primeMinisterName : '';
      }
      delete entry.primeMinisterId;
      delete entry.primeMinisterName;
      cleanVacatedFor(entry);
      return true;
    });

    /* Prune retirements and notes whose term no longer exists (the
       election was deleted, or its result was lost when a candidate
       was removed). Otherwise orphaned records pile up in the save
       and can never be reached again. President and portfolio
       terms count as live while their government is in history.
       Legacy government note keys convert to the new term ids. */
    Object.keys(state.officialNotes).forEach(function (key) {
      var migrated = key
        .replace(/^government-pm:/, 'government-president:')
        .replace(/^government-seat:/, 'government-portfolio:');
      if (migrated !== key) {
        if (typeof state.officialNotes[migrated] !== 'string') {
          state.officialNotes[migrated] = state.officialNotes[key];
        }
        delete state.officialNotes[key];
      }
    });
    var liveTermIds = Object.create(null);
    state.elections.forEach(function (election) {
      if (election.kind === 'office' && election.countedAt && election.winnerName) liveTermIds['election:' + election.id] = true;
    });
    (state.transfers || []).forEach(function (transfer) {
      if (transfer.id) liveTermIds['transfer:' + transfer.id] = true;
    });
    (state.appointments || []).forEach(function (appointment) {
      liveTermIds['appointment:' + appointment.id] = true;
    });
    buildGovernmentHistory().forEach(function (government) {
      government.president.terms.forEach(function (term) { liveTermIds[term.termId] = true; });
      government.cabinet.forEach(function (entry) {
        entry.terms.forEach(function (term) { liveTermIds[term.termId] = true; });
      });
    });
    state.retirements = state.retirements.filter(function (entry) {
      return liveTermIds[entry.termId];
    });
    Object.keys(state.officialNotes).forEach(function (key) {
      if (!liveTermIds[key]) delete state.officialNotes[key];
    });
  }

  function formatMonthYear(ts) {
    var d = new Date(ts);
    return MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  function formatShortDate(ts) {
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* Rebuild an ended office when an election for its title is
     counted: drop the ended entry so the office reappears with the
     new winner. Called from the count finalisation paths. */
