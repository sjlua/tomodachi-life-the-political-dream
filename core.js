/* The Political Dream core: pure logic behind one seam.
   No DOM access and no global state: data goes in as arguments
   and results come out, so the same code runs in the browser
   (window.TLPLCore, loaded before app.js) and in Node unit tests
   (module.exports). Extracted from app.js behaviour-identically
   as groundwork for President and government elections. */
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

  /* Ideology: a five-point outlook scale stored as an integer from
     -2 (Progressive) to 2 (Traditional), with 0 as Centre. Islanders
     carry a personal ideology; parties carry their own, chosen when
     the party is made. A party candidate is judged on the party
     ideology, an independent on their personal ideology. */
  var IDEOLOGY_LABELS = [
    'Progressive',
    'Leaning Progressive',
    'Centre',
    'Leaning Traditional',
    'Traditional'
  ];
  var IDEOLOGY_MIN = -2;
  var IDEOLOGY_MAX = 2;

  /* Likeability: a five-point scale stored as an integer
     from -2 (Very disliked) to 2 (Very liked), with 0 as Neutral.
     It belongs to the party leader and shapes how electable the
     whole party looks to every islander, not only its members.
     Each step is worth half a point for any candidate of the
     party, and another half point when the candidate is the
     leader themself, so a Very liked leader adds 1 point to a
     party candidate and 2 points to their own score, while a
     Very disliked leader takes the same away. That is noticeable
     next to ideology (up to 5), family affinity (4 to 1), swing
     (one point per step) and the President incumbency bonus, without
     overriding absolute party loyalty. */
  var LIKEABILITY_LABELS = [
    'Very disliked',
    'Disliked',
    'Neutral',
    'Liked',
    'Very liked'
  ];
  var LIKEABILITY_MIN = -2;
  var LIKEABILITY_MAX = 2;
  var LIKEABILITY_PARTY_WEIGHT = 0.5;
  var LIKEABILITY_OWN_WEIGHT = 0.5;

  /* Reserved swing key for a party's general lean towards all
     independent candidates. Party ids are generated with a p
     prefix, so this key cannot collide with a real party id in
     the swing map. A missing key reads as Neutral. */
  var SWING_INDEPENDENTS_KEY = '__independents__';

  function normaliseLikeability(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    return Math.max(LIKEABILITY_MIN, Math.min(LIKEABILITY_MAX, Math.round(value)));
  }

  function likeabilityLabel(value) {
    var clean = normaliseLikeability(value);
    return clean === null ? '' : LIKEABILITY_LABELS[clean - LIKEABILITY_MIN];
  }

  /* Points a leader's likeability adds to a candidate's score
     for any voter. candidateIsLeader adds the leader's own
     component on top of the party electability component. An
     unreadable value, such as an independent with no party
     leader, scores nothing. */
  function likeabilityBonus(value, candidateIsLeader) {
    var clean = normaliseLikeability(value);
    if (clean === null) return 0;
    var bonus = clean * LIKEABILITY_PARTY_WEIGHT;
    if (candidateIsLeader) bonus += clean * LIKEABILITY_OWN_WEIGHT;
    return bonus;
  }

  /* The typical outlook of each personality type, as the centre the
     generated ideology usually sits near. Types spread out within
     each family, so family alone does not fix an outlook: a Thinker
     usually leans Progressive while a Patient usually leans
     Traditional, and both are Reserved. */
  var TYPE_IDEOLOGY_CENTRE = {
    'Softie': 0,
    'Optimist': -1,
    'Carer': -1,
    'Dreamer': -2,
    'Charmer': 0,
    'Adventurer': -1,
    'Bubbly': -1,
    'Hot-Blooded': 1,
    'Busy Bee': 1,
    'Leader': 0,
    'Individualist': 1,
    'Headstrong': 2,
    'Patient': 1,
    'Perfectionist': 1,
    'Introvert': 0,
    'Thinker': -1
  };

  /* A stored ideology cleaned to an integer on the scale, or null
     when the value cannot be read as one. Numbers are rounded and
     clamped, so a hand-edited save still loads. */
  function normaliseIdeology(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    return Math.max(IDEOLOGY_MIN, Math.min(IDEOLOGY_MAX, Math.round(value)));
  }

  function ideologyLabel(value) {
    var clean = normaliseIdeology(value);
    return clean === null ? '' : IDEOLOGY_LABELS[clean - IDEOLOGY_MIN];
  }

  /* Distance between two outlooks: 0 for the same point on the
     scale, up to 4 for opposite ends. Null when either side cannot
     be read. */
  function ideologyDistance(a, b) {
    var left = normaliseIdeology(a);
    var right = normaliseIdeology(b);
    if (left === null || right === null) return null;
    return Math.abs(left - right);
  }

  /* Closeness is the mirror of distance: 4 for the same outlook,
     0 for opposite ends. Null when either side cannot be read. */
  function ideologyCloseness(a, b) {
    var distance = ideologyDistance(a, b);
    return distance === null ? null : (IDEOLOGY_MAX - IDEOLOGY_MIN) - distance;
  }

  /* Generate an islander's outlook from their personality type.
     Most of the time it sits near the type's typical outlook, with
     a wide spread around it (about half exactly on the centre, the
     rest one or two steps away). One time in five it is drawn
     evenly from the whole scale instead, so a genuinely surprising
     outlook, such as a Traditional Dreamer, is a real chance and
     not a rounding error. randomFn defaults to Math.random and is
     called with no arguments, returning a number in [0, 1). */
  function generateIdeology(personalityType, randomFn) {
    var rand = typeof randomFn === 'function' ? randomFn : Math.random;
    if (rand() < 0.2) {
      return IDEOLOGY_MIN + Math.floor(rand() * (IDEOLOGY_MAX - IDEOLOGY_MIN + 1));
    }
    var centre = TYPE_IDEOLOGY_CENTRE[personalityType];
    if (typeof centre !== 'number') centre = 0;
    var roll = rand();
    var offset = 0;
    if (roll < 0.05) offset = -2;
    else if (roll < 0.25) offset = -1;
    else if (roll < 0.75) offset = 0;
    else if (roll < 0.95) offset = 1;
    else offset = 2;
    return Math.max(IDEOLOGY_MIN, Math.min(IDEOLOGY_MAX, centre + offset));
  }

  /* The same generation, seeded by a stable key, so an islander
     from an older save gets the same outlook every time the save
     is read until it is stored. */
  function generateIdeologySeeded(personalityType, key) {
    var step = 0;
    return generateIdeology(personalityType, function () {
      step += 1;
      return seededRandom(String(key) + '|ideology|' + step);
    });
  }

  /* The outlook a candidate is judged on: the party ideology for a
     party candidate (the election slot's copy), otherwise the
     candidate's personal ideology. Null when neither can be read. */
  function candidateIdeology(candidate, slot) {
    if (slot && !isIndependentSlot(slot)) {
      var fromSlot = normaliseIdeology(slot.ideology);
      if (fromSlot !== null) return fromSlot;
    }
    return candidate ? normaliseIdeology(candidate.ideology) : null;
  }

  /* An election slot standing as an independent, rather than for
     a saved, draft or deleted party. New slots carry the explicit
     flag. Older saves recorded the same thing as a slot with no
     party id and the name Independent, so that shape still counts.
     A deleted party keeps its party name and deletedPartyId, and
     is never relabelled as an independent. */
  function isIndependentSlot(slot) {
    if (!slot || slot.partyId || slot.partyDeleted) return false;
    return slot.isIndependent === true || slot.name === 'Independent';
  }

  /* A sensible default ideology for a party that predates the
     field: the average outlook of its members, leader included,
     rounded to the nearest point on the scale. Centre when the
     party has no members to average. */
  function defaultPartyIdeology(members) {
    var values = (members || []).map(function (member) {
      return member ? normaliseIdeology(member.ideology) : null;
    }).filter(function (value) { return value !== null; });
    if (values.length === 0) return 0;
    var sum = values.reduce(function (total, value) { return total + value; }, 0);
    return normaliseIdeology(sum / values.length);
  }

  /* A party's member ranking. The ranking is stored as the ordered
     memberIds list itself: rank 1 is the leader, then the other
     members in the order they were ranked. This cleans a stored
     list into that shape, keeping the existing order of the other
     members, dropping duplicates and blanks, and putting the
     leader first even when an older save listed them later or not
     at all. The cabinet picker lists governing party members in this order. */
  function rankedMemberIds(memberIds, leaderId, deputyLeaderId) {
    var ranked = [];
    (memberIds || []).forEach(function (id) {
      if (typeof id === 'string' && id && ranked.indexOf(id) === -1) ranked.push(id);
    });
    var front = [];
    if (typeof leaderId === 'string' && leaderId) front.push(leaderId);
    if (typeof deputyLeaderId === 'string' && deputyLeaderId && deputyLeaderId !== leaderId) {
      front.push(deputyLeaderId);
    }
    return front.concat(ranked.filter(function (id) { return front.indexOf(id) === -1; }));
  }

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

  /* Text ink on a party colour: whichever of dark ink and white
     actually contrasts more. A fixed luminance crossover picked
     dark ink on saturated reds where white passes AA and dark
     ink does not. */
  function inkOn(colour) {
    if (typeof colour !== 'string' ||
        !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour)) return '#1c1c1c';
    return contrastRatio(colour, '#1c1c1c') >= contrastRatio(colour, '#ffffff')
      ? '#1c1c1c' : '#ffffff';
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

  /* A chart-safe version of a party colour for lines, dots, bars
     and end labels drawn on a card background. A white party is
     invisible on a light card and a near-black party vanishes on
     a dark one, so shift the colour's lightness, keeping its hue
     and saturation, until it reaches the wanted contrast against
     the background. Colours that already pass come back unchanged,
     so most parties keep their exact colour in charts. */
  function chartSafeColour(colour, background, minRatio) {
    var target = typeof minRatio === 'number' && minRatio > 1 ? minRatio : 4.5;
    var bg = /^#[0-9a-f]{6}$/i.test(background || '') ? background : '#ffffff';
    if (!/^#[0-9a-f]{6}$/i.test(colour || '')) {
      return relativeLuminance(bg) > 0.179 ? '#1c1c1c' : '#ffffff';
    }
    if (contrastRatio(colour, bg) >= target) return colour.toLowerCase();
    var r = parseInt(colour.substr(1, 2), 16) / 255;
    var g = parseInt(colour.substr(3, 2), 16) / 255;
    var b = parseInt(colour.substr(5, 2), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var lightness = (max + min) / 2;
    var delta = max - min;
    var saturation = delta === 0 ? 0
      : delta / (1 - Math.abs(2 * lightness - 1));
    var hue = 0;
    if (delta !== 0) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    function hslToHex(h, s, l) {
      var c = (1 - Math.abs(2 * l - 1)) * s;
      var x = c * (1 - Math.abs((h / 60) % 2 - 1));
      var m = l - c / 2;
      var parts = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0]
        : h < 180 ? [0, c, x] : h < 240 ? [0, x, c]
        : h < 300 ? [x, 0, c] : [c, 0, x];
      return '#' + parts.map(function (part) {
        var value = Math.round((part + m) * 255);
        value = Math.max(0, Math.min(255, value));
        return (value < 16 ? '0' : '') + value.toString(16);
      }).join('');
    }
    /* Darken against a light background, lighten against a dark
       one, stepping until the target is met. The end of the scale
       (black or white) always passes 4.5:1 on the site's cards. */
    var darken = relativeLuminance(bg) > 0.179;
    var stepped = lightness;
    for (var i = 0; i < 200; i++) {
      stepped += darken ? -0.01 : 0.01;
      if (stepped < 0 || stepped > 1) break;
      var candidate = hslToHex(hue, saturation, stepped);
      if (contrastRatio(candidate, bg) >= target) return candidate;
    }
    return darken ? '#000000' : '#ffffff';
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

  /* An ideology group's stance on a referendum question, keyed by
     the ideology value as a string ("-2" to "2"). Anything unset
     or unreadable is Maybe: that outlook has not taken a position,
     so its islanders are the undecided voters. */
  function referendumIdeologyStanceFor(ref, ideology) {
    var clean = normaliseIdeology(ideology);
    if (clean === null || !ref.ideologyStances) return 'maybe';
    var stance = ref.ideologyStances[String(clean)];
    return stance === 'yes' || stance === 'no' ? stance : 'maybe';
  }

  /* The chance a generated referendum vote is Yes, from the
     voter's party stance and their own ideology stance.
     Party loyalty is the strong force: a Yes party member votes
     Yes 80% of the time, 90% when their ideology also stands for
     Yes, and still 70% when their ideology stands for No, so an
     opposing outlook only adds a small defection chance. A No
     party mirrors that. Undecided voters, meaning Maybe party
     members and independents, are swayed by ideology instead:
     70% Yes when their outlook stands for Yes, 30% when it stands
     for No, and about even when it is Maybe, with a small
     per-person lean of up to 10 points either way. */
  function referendumYesChance(partyStance, ideologyStance, lean) {
    var party = partyStance === 'yes' || partyStance === 'no' ? partyStance : 'maybe';
    var ideology = ideologyStance === 'yes' || ideologyStance === 'no' ? ideologyStance : 'maybe';
    if (party === 'yes') {
      return ideology === 'yes' ? 0.9 : (ideology === 'no' ? 0.7 : 0.8);
    }
    if (party === 'no') {
      return ideology === 'no' ? 0.1 : (ideology === 'yes' ? 0.3 : 0.2);
    }
    if (ideology === 'yes') return 0.7;
    if (ideology === 'no') return 0.3;
    var offset = typeof lean === 'number' && isFinite(lean)
      ? Math.max(-0.1, Math.min(0.1, lean)) : 0;
    return 0.5 + offset;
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

  /* Yes needs more than 50% to pass. Exactly 50% is not enough, and a tie is not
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

  /* ---------- Electoral swing ----------
     Swing compares a counted election with the previous counted
     election of the same type: same office title for single
     offices, previous President and government election for
     cabinet elections. This is electoral swing, not the party
     relationship swing settings. Parties match by party id, then
     by recorded name; independents match by candidate id and are
     named Independent (Name). A converted legacy government has
     no presidential vote, so it is never used to invent one. */
  function swingCleanName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ');
  }
  function swingNameKey(name) {
    return swingCleanName(name).toLocaleLowerCase();
  }
  function swingSlotKey(slot, comparisonElection) {
    if (slot && (slot.partyId || slot.deletedPartyId)) {
      return 'party:' + (slot.partyId || slot.deletedPartyId);
    }
    if (isIndependentSlot(slot)) {
      return 'independent:' + (slot ? slot.leaderId : '');
    }
    if (slot && slot.name && slot.name !== 'Independent' &&
        !/^Independent \(/.test(slot.name)) {
      /* Legacy slots can lack a party id. If the comparison
         election recorded the same party name with an id,
         use that stable id rather than splitting one party
         into New plus Did not stand. A renamed legacy slot
         with no id cannot be matched safely. */
      var match = ((comparisonElection &&
        comparisonElection.parties) || []).filter(function (other) {
        return other && (other.partyId || other.deletedPartyId) &&
          swingNameKey(other.name) === swingNameKey(slot.name);
      })[0];
      if (match) {
        return 'party:' + (match.partyId || match.deletedPartyId);
      }
      return 'party-name:' + swingNameKey(slot.name);
    }
    return 'independent:' + (slot ? slot.leaderId : '');
  }
  function swingSlotLabel(slot, state) {
    if (!slot) return '';
    if (isIndependentSlot(slot) || (!slot.partyId && !slot.deletedPartyId &&
        (!slot.name || /^Independent \(/.test(slot.name)))) {
      var person = findById(state.islanders, slot.leaderId);
      var recorded = typeof slot.candidateName === 'string' &&
        slot.candidateName.trim() && slot.candidateName.trim() !== 'Independent'
        ? swingCleanName(slot.candidateName) : '';
      var fromName = swingCleanName(String(slot.name || '')
        .replace(/^Independent \(|\)$/g, ''));
      return 'Independent (' + (recorded ||
        (person ? person.name :
          (fromName && fromName !== 'Independent'
            ? fromName : 'Candidate'))) + ')';
    }
    return swingCleanName(slot.name) || 'Party';
  }
  function swingFormerLabel(currentLabel, previousLabel, key) {
    var current = swingCleanName(currentLabel);
    var previous = swingCleanName(previousLabel);
    if (!current || !previous ||
        String(key || '').indexOf('independent:') === 0 ||
        swingNameKey(current) === swingNameKey(previous)) {
      return current || previous;
    }
    return current + ' (formerly ' + previous + ')';
  }
  function electionFirstShares(election, comparisonElection) {
    var result = election && election.countResult;
    if (!result || !result.rounds || !result.rounds[0] ||
        !result.rounds[0].counts || !(Number(result.formal) > 0)) return null;
    var counts = result.rounds[0].counts;
    var rows = {};
    (election.parties || []).forEach(function (slot) {
      if (!slot.leaderId) return;
      var key = swingSlotKey(slot, comparisonElection);
      rows[key] = {
        key: key, candidateId: slot.leaderId,
        share: (Number(counts[slot.leaderId]) || 0) / Number(result.formal) * 100,
        colour: slot.colour || '#757575'
      };
    });
    return rows;
  }
  function previousComparableElection(state, election) {
    var cabinet = isCabinetElection(election);
    var earlier = (state.elections || []).filter(function (other) {
      if (other.id === election.id || !other.countedAt ||
          other.countedAt >= election.countedAt) return false;
      if (cabinet) return isCabinetElection(other);
      return !isCabinetElection(other) &&
        titleKeyOf(other.winnerTitle) === titleKeyOf(election.winnerTitle);
    }).sort(function (a, b) { return b.countedAt - a.countedAt; });
    return earlier[0] || null;
  }
  function electoralSwing(state, election) {
    if (!election || !election.countResult || !election.countedAt) return null;
    var previous = previousComparableElection(state, election);
    if (!previous) return null;
    var currentRows = electionFirstShares(election, previous);
    var previousRows = electionFirstShares(previous, election);
    if (!currentRows || !previousRows) {
      return { previous: previous, comparable: false,
        note: previous.convertedFromSeats
          ? 'No electoral swing is shown against ' + previous.name +
            ': it was converted from seat results, so there was no single presidential vote to compare with.'
          : 'No comparable previous vote is recorded for electoral swing.' };
    }
    var currentLabels = {};
    var previousLabels = {};
    (previous.parties || []).forEach(function (slot) {
      previousLabels[swingSlotKey(slot, election)] =
        swingSlotLabel(slot, state);
    });
    (election.parties || []).forEach(function (slot) {
      currentLabels[swingSlotKey(slot, previous)] =
        swingSlotLabel(slot, state);
    });
    var keys = {};
    Object.keys(currentRows).forEach(function (k) { keys[k] = true; });
    Object.keys(previousRows).forEach(function (k) { keys[k] = true; });
    var rows = Object.keys(keys).map(function (key) {
      var cur = currentRows[key], prev = previousRows[key];
      var status = cur && prev ? 'stood'
        : (cur ? 'new' : 'did-not-stand');
      return {
        key: key,
        label: status === 'stood'
          ? swingFormerLabel(currentLabels[key],
              previousLabels[key], key)
          : (cur ? currentLabels[key] : previousLabels[key]) || key,
        currentLabel: currentLabels[key] || '',
        previousLabel: previousLabels[key] || '',
        candidateId: cur ? cur.candidateId : prev.candidateId,
        colour: cur ? cur.colour : prev.colour,
        currentShare: cur ? cur.share : null,
        previousShare: prev ? prev.share : null,
        swing: cur && prev ? cur.share - prev.share : null,
        status: status
      };
    }).sort(function (a, b) {
      return (b.currentShare || 0) - (a.currentShare || 0);
    });
    /* Two-candidate-preferred swing only where the same two
       parties or independents made the final two both times. */
    function tcpShares(e, comparisonElection) {
      var tcp = e.countResult && e.countResult.tcp;
      if (!tcp || !tcp.candidates || tcp.candidates.length !== 2) return null;
      var total = (Number(tcp.counts[tcp.candidates[0]]) || 0) +
        (Number(tcp.counts[tcp.candidates[1]]) || 0);
      if (!(total > 0)) return null;
      var out = {};
      tcp.candidates.forEach(function (id) {
        var slot = (e.parties || []).filter(function (p) {
          return p.leaderId === id;
        })[0];
        if (slot) out[swingSlotKey(slot, comparisonElection)] =
          (Number(tcp.counts[id]) || 0) / total * 100;
      });
      return Object.keys(out).length === 2 ? out : null;
    }
    var curTcp = tcpShares(election, previous),
      prevTcp = tcpShares(previous, election);
    var tcpSwing = null;
    if (curTcp && prevTcp) {
      var samePair = Object.keys(curTcp).every(function (k) {
        return k in prevTcp;
      });
      if (samePair) {
        tcpSwing = Object.keys(curTcp).map(function (key) {
          return { key: key,
            label: swingFormerLabel(currentLabels[key],
              previousLabels[key], key) || key,
            currentShare: curTcp[key], previousShare: prevTcp[key],
            swing: curTcp[key] - prevTcp[key] };
        });
      }
    }
    return { previous: previous, comparable: true, rows: rows,
      tcpSwing: tcpSwing };
  }
  function referendumSwing(state, referendum) {
    if (!referendum || !referendum.result || !referendum.countedAt) return null;
    var question = String(referendum.question || '').trim().toLocaleLowerCase();
    var earlier = (state.referendums || []).filter(function (other) {
      return other.id !== referendum.id && other.result && other.countedAt &&
        other.countedAt < referendum.countedAt &&
        String(other.question || '').trim().toLocaleLowerCase() === question;
    }).sort(function (a, b) { return b.countedAt - a.countedAt; });
    if (!earlier.length) return null;
    var previous = earlier[0];
    function yesShare(ref) {
      var total = (Number(ref.result.yes) || 0) + (Number(ref.result.no) || 0);
      return total > 0 ? (Number(ref.result.yes) || 0) / total * 100 : null;
    }
    var cur = yesShare(referendum), prev = yesShare(previous);
    if (cur === null || prev === null) return null;
    return { previous: previous, yesSwing: cur - prev,
      noSwing: (100 - cur) - (100 - prev),
      currentYesShare: cur, previousYesShare: prev };
  }

  /* ---------- MNN polling ---------- */

  /* MNN polls a share of the electorate, chosen on a slider from
     10% to 70% in 10% steps. Polling more than 70% would give
     away the result, so 70% is the cap. */
  var POLL_MIN_PERCENT = 10;
  var POLL_MAX_PERCENT = 70;
  var POLL_STEP_PERCENT = 10;
  var POLL_DEFAULT_PERCENT = 30;

  /* How many islanders a poll of the given share asks, out of an
     electorate of the given size: the share rounded to the
     nearest islander, at least 1 when anyone can vote, and never
     more than 70% of the electorate. The cap can pull the sample
     below the rounded share in a small electorate, where rounding
     up would pass 70%; a one-person electorate still polls that
     one person. */
  function pollSampleSize(electorateSize, percent) {
    var size = Math.floor(Number(electorateSize));
    if (!isFinite(size) || size <= 0) return 0;
    var share = Number(percent);
    if (!isFinite(share)) share = POLL_DEFAULT_PERCENT;
    share = Math.max(POLL_MIN_PERCENT, Math.min(POLL_MAX_PERCENT, share));
    var rounded = Math.round(size * share / 100);
    var cap = Math.max(1, Math.floor(size * POLL_MAX_PERCENT / 100));
    return Math.max(1, Math.min(rounded, cap, size));
  }

  /* A random sample without replacement: nobody is polled twice.
     The input list is left untouched. randomFn is injectable for
     tests and defaults to Math.random. */
  function sampleWithoutReplacement(items, count, randomFn) {
    var pool = (items || []).slice();
    var wanted = Math.max(0, Math.min(Math.floor(Number(count)) || 0, pool.length));
    var random = typeof randomFn === 'function' ? randomFn : Math.random;
    var sample = [];
    while (sample.length < wanted) {
      var index = Math.floor(random() * pool.length);
      if (index < 0) index = 0;
      if (index >= pool.length) index = pool.length - 1;
      sample.push(pool.splice(index, 1)[0]);
    }
    return sample;
  }

  /* A candidate's broad personal appeal, stable per person: some
     islanders are simply liked by more of the island. Worth up to
     1.5 points, so a well-liked independent can draw support from
     across the outlook scale. */
  function personalAppeal(cand) {
    return seededRandom('appeal|' + (cand.id || cand.name)) * 1.5;
  }

  /* How much a voter favours a candidate in a single-office
     election, before party swing. The parts, largest first:
     ideology closeness is the major factor, worth 5 points for the
     same outlook and 1.25 points less for each step apart, so
     opposite ends score 0. Personality family affinity is worth
     4 points for the voter's own family down to 1 for the most
     distant. The standing role's likeability adds half a point
     per step for every voter, and another half point per step
     when the candidate is that role, so a liked role helps
     the whole party and helps themself most. Personal appeal
     adds up to 1.5, a seeded liking for
     this pairing up to 1, and a fresh random jitter up to 1.5, so
     generated ballots still vary. Ideology outweighs family, but
     family and appeal together can still carry a candidate whose
     outlook is further away, which is how an independent can win.
     Party loyalty is not scored here: a member always ranks their
     own party candidate first, whatever the score (see
     orderBallotForVoter).
     options.candidateIdeology overrides the candidate's personal
     ideology, for a party candidate judged on the party outlook.
     options.leaderLikeability is the rating of the role
     standing in this election (the Leader, or the Deputy
     Leader in a mayoral election), with
     options.candidateIsLeader for that role's own extra
     component. options.randomFn replaces Math.random for
     the jitter. When
     either outlook cannot be read, ideology scores a neutral 2.5,
     the middle of its range. */
  function scoreCandidateForVoter(cand, voter, options) {
    options = options || {};
    var prio = FAMILY_PRIORITY[voter.family] || Object.keys(PERSONALITIES);
    var familyScore = 4 - prio.indexOf(cand.family);
    var candIdeology = typeof options.candidateIdeology !== 'undefined'
      ? normaliseIdeology(options.candidateIdeology)
      : normaliseIdeology(cand.ideology);
    var closeness = ideologyCloseness(voter.ideology, candIdeology);
    var ideologyScore = closeness === null ? 2.5 : closeness * 1.25;
    var rand = typeof options.randomFn === 'function' ? options.randomFn : Math.random;
    var jitter = seededRandom(voter.name + '|' + cand.name) + rand() * 1.5;
    return ideologyScore + familyScore +
      likeabilityBonus(options.leaderLikeability, !!options.candidateIsLeader) +
      personalAppeal(cand) + jitter;
  }

  /* Order one voter's ballot. Party loyalty is absolute: when the
     voter belongs to a party in the race, that party's candidate
     (ownPartyCandidateId, which is the voter themself when they
     lead the party) is ranked first whatever the scores say. The
     rest follow scoreFor, then the lower preferences are re-ordered
     by lowScoreFor so the tail of the ballot varies more. Ties
     break on name, so the order is always settled. */
  function orderBallotForVoter(candidates, ownPartyCandidateId, scoreFor, lowScoreFor) {
    function byScore(scoreFn) {
      return function (a, b) {
        var sa = scoreFn(a);
        var sb = scoreFn(b);
        if (sb !== sa) return sb - sa;
        return a.name.localeCompare(b.name);
      };
    }
    var ranked = candidates.slice().sort(byScore(scoreFor));
    if (ownPartyCandidateId) {
      var ownIndex = -1;
      ranked.forEach(function (cand, index) {
        if (cand.id === ownPartyCandidateId) ownIndex = index;
      });
      if (ownIndex > 0) {
        var own = ranked.splice(ownIndex, 1)[0];
        ranked.unshift(own);
      }
    }
    var top = ranked[0];
    var rest = ranked.slice(1).sort(byScore(lowScoreFor || scoreFor));
    return top ? [top].concat(rest) : rest;
  }

  /* How the voter's own party leans towards the candidate's party,
     in further preferences. 0 when the voter has no party, or the
     candidate's party has no swing set towards it. An independent
     candidate takes the party's general independents swing. This
     is a nudge on top of the family score, not a guarantee. */
  function swingBonus(ownSlot, cand, election) {
    if (!ownSlot || !ownSlot.swing || isIndependentSlot(ownSlot)) return 0;
    var targetSlot = null;
    for (var i = 0; i < election.parties.length; i++) {
      if (election.parties[i].leaderId === cand.id) { targetSlot = election.parties[i]; break; }
    }
    if (!targetSlot) return 0;
    var targetKey = isIndependentSlot(targetSlot)
      ? SWING_INDEPENDENTS_KEY
      : (targetSlot.partyId || targetSlot.deletedPartyId ||
        (targetSlot.name && targetSlot.name !== 'Independent'
          ? 'named-party:' + targetSlot.leaderId
          : SWING_INDEPENDENTS_KEY));
    var v = ownSlot.swing[targetKey];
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
     are tied too and options.eliminationTieByLot is set, one tied
     candidate is eliminated by lot, using options.randomFn when
     given, and the note names the tied candidates and who went.
     The app sets the option for real counts and MNN polling alike,
     so the user is only asked to decide a final-two tie, which
     pauses the count (status 'tie') either way. A majority winner
     is decided as soon as they pass half the formal votes, but
     distribution continues until a final two remains so the
     two-candidate-preferred result is always recorded; ties in
     those extra rounds are decided by lot, and a tied final two
     after a majority does not overturn the winner or ask the
     user to choose. tieBreaks maps a round number to
     { winner: id } for that final choice. Older
     saves may hold { eliminate: id } choices for non-final rounds
     from before the lot rule; with the lot option set they are
     ignored on a recount, while results already counted stay as
     recorded. Without the option the count pauses on any tie first
     preferences cannot break, as it always did. */
  /* Hypothetical two-candidate-preferred count for one named pair,
     from the same sampled ballots as a poll. A ballot counts for
     whichever of the pair it ranks first. Ballots with no valid
     preference for either are exhausted for this pairing; empty,
     duplicated or unknown-candidate ballots are informal. Shares
     use only ballots that prefer one of the pair, so the two
     shares add to 100 before display rounding. */
  function hypotheticalTcp(ballots, candidateIds, pairIds) {
    var counts = {};
    (pairIds || []).forEach(function (id) { counts[id] = 0; });
    var exhausted = 0;
    var informal = 0;
    (ballots || []).forEach(function (ballot) {
      if (!Array.isArray(ballot) || ballot.length === 0) {
        informal++;
        return;
      }
      var seen = {};
      var valid = true;
      ballot.forEach(function (id) {
        if (!id || candidateIds.indexOf(id) === -1 || seen[id]) valid = false;
        seen[id] = true;
      });
      if (!valid) {
        informal++;
        return;
      }
      var choice = null;
      for (var i = 0; i < ballot.length; i++) {
        if (pairIds.indexOf(ballot[i]) !== -1) {
          choice = ballot[i];
          break;
        }
      }
      if (choice) counts[choice]++;
      else exhausted++;
    });
    var total = (pairIds || []).reduce(function (sum, id) {
      return sum + (counts[id] || 0);
    }, 0);
    var shares = {};
    (pairIds || []).forEach(function (id) {
      shares[id] = total ? counts[id] / total * 100 : 0;
    });
    return {
      candidates: (pairIds || []).slice(),
      counts: counts,
      shares: shares,
      total: total,
      exhausted: exhausted,
      informal: informal,
      tied: pairIds && pairIds.length === 2 &&
        counts[pairIds[0]] === counts[pairIds[1]]
    };
  }

  function countPreferential(ballots, candidateIds, tieBreaks, nameFor, options) {
    tieBreaks = tieBreaks || {};
    options = options || {};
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
    var majorityRound = null;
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
      if (winnerId && !majorityWinner) {
        majorityWinner = winnerId;
        majorityRound = round.round;
        round.majority = winnerId;
      }
      /* A strict majority decides the winner on the spot: their
         votes can only grow as others are eliminated. Distribution
         still continues to a final two so every counted election
         with at least two candidates records a
         two-candidate-preferred result. The majority round stays
         marked, and the winner never changes in the extra rounds. */
      if (remaining.length === 1) {
        round.winner = remaining[0];
        rounds.push(round);
        var sole = majorityWinner || remaining[0];
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: sole, tcp: null, notes: notes, tie: null };
      }
      if (remaining.length === 2) {
        var a = remaining[0], b = remaining[1];
        if (counts[a] === counts[b]) {
          if (majorityWinner) {
            notes.push('The two-candidate-preferred count tied at ' + counts[a] +
              ' votes each. ' + displayId(majorityWinner) +
              ' had already reached a majority in round ' + majorityRound +
              ', so the winner was already decided.');
            round.winner = majorityWinner;
            round.eliminated = majorityWinner === a ? b : a;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: majorityWinner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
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
          if (options.eliminationTieByLot || majorityWinner) {
            var lotRandom = typeof options.randomFn === 'function'
              ? options.randomFn : Math.random;
            var lotIndex = Math.floor(lotRandom() * fLowest.length);
            if (!(lotIndex >= 0)) lotIndex = 0;
            if (lotIndex >= fLowest.length) lotIndex = fLowest.length - 1;
            toEliminate = fLowest[lotIndex];
            notes.push('Tied at ' + min + ' votes each in round ' + round.round +
              ': ' + fLowest.map(displayId).join(', ') + '. ' +
              displayId(toEliminate) + ' eliminated by lot.');
          } else if (tb2.eliminate && lowest.indexOf(tb2.eliminate) !== -1) {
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

  /* ---------- President and government (cabinet) elections ----------

     One preferential vote elects a President, exactly like a
     single-office election. After the count the user forms the
     government: they choose the governing parties (the President's
     party alone, or a coalition) and build the cabinet by naming
     portfolios and picking a minister for each. There are no seats,
     no seat electorates and no majority maths. A formed government
     stays in office until it is dissolved early or a newer
     government is formed, which supersedes it. The President can
     be transferred within their party or retired; a retired
     minister's portfolio sits vacant until a replacement is
     appointed. Nothing beyond the formation on the election and
     three lifecycle record lists on state (governmentTransfers,
     governmentRetirements, dissolvedGovernments) is stored: terms
     are derived, the same way office terms are derived. Each
     lifecycle record names the election and the formedAt of the
     government it belongs to, so records from a cleared or re-run
     government never attach to a new one. */

  var CABINET_MIN_PORTFOLIOS = 1;
  var CABINET_MAX_PORTFOLIOS = 8;
  var CABINET_DEFAULT_PORTFOLIOS = 4;

  /* Portfolio name suggestions in the formation builder: a mix of
     realistic and whimsical. Suggestions only, free text always
     allowed. */
  var PORTFOLIO_SUGGESTIONS = [
    'Deputy President',
    'Treasurer',
    'Minister for Health',
    'Minister for Education',
    'Minister for Beaches',
    'Minister for Snacks',
    'Minister for Naps',
    'Minister for Parties',
    'Minister for Parks',
    'Minister for the Library'
  ];

  /* A sitting President standing again gets this bonus in
     generated votes, the same weight a sitting seat holder had
     under the old seat system. Ministers get no bonus. */
  var PRESIDENT_INCUMBENCY_BONUS = 1.5;

  function isCabinetElection(election) {
    return !!election && election.kind === 'cabinet';
  }

  function isOfficeElection(election) {
    /* Older saves have no kind on single-office elections. */
    return !!election && (!election.kind || election.kind === 'office');
  }

  /* The governing identity of a candidate slot or a legacy seat
     candidate. A party candidate counts for their party, kept as
     a party key so the record still holds together if the party
     record is later deleted. An independent is a single-person
     party, keyed by the person, so Independent (Name) is always
     a distinct governing entry. */
  function governmentPartyKey(candidate) {
    if (!candidate) return '';
    if (typeof candidate.partyKey === 'string' && candidate.partyKey) return candidate.partyKey;
    if (candidate.partyId || candidate.deletedPartyId) {
      return candidate.partyId || candidate.deletedPartyId;
    }
    var personId = candidate.candidateId || candidate.leaderId || candidate.id || '';
    if (!personId) return '';
    if (isIndependentSlot(candidate) || !candidate.name ||
        candidate.name === 'Independent') {
      return 'independent:' + personId;
    }
    return 'named-party:' + personId;
  }

  function isIndependentPartyKey(partyKey) {
    return typeof partyKey === 'string' && partyKey.indexOf('independent:') === 0;
  }

  /* Check a proposed formation before it is stored. The President
     is the count winner; their party (or Independent (Name)) must
     govern, coalition partners are the user's choice with no
     majority or vote-share rule, and the cabinet holds 1 to 8
     portfolios, each named, each with a different minister, and
     the President holds no portfolio. A minister from outside the
     governing parties is allowed and flagged by the caller, not
     blocked here. Returns plain-language reasons when it cannot
     form. */
  function validateCabinetFormation(input) {
    input = input || {};
    var errors = [];
    var partyKeys = [];
    (input.partyKeys || []).forEach(function (key) {
      if (typeof key === 'string' && key && partyKeys.indexOf(key) === -1) {
        partyKeys.push(key);
      }
    });
    if (!input.presidentId) {
      errors.push('The President must be elected before a government can form.');
    }
    if (partyKeys.length === 0) {
      errors.push('Choose at least one party to form the government.');
    }
    if (input.presidentPartyKey &&
        partyKeys.indexOf(input.presidentPartyKey) === -1) {
      errors.push('The President\'s party must be in the government.');
    }
    var cabinet = Array.isArray(input.cabinet) ? input.cabinet : [];
    if (cabinet.length < CABINET_MIN_PORTFOLIOS) {
      errors.push('Add at least one portfolio to the cabinet.');
    }
    if (cabinet.length > CABINET_MAX_PORTFOLIOS) {
      errors.push('A cabinet can have at most ' + CABINET_MAX_PORTFOLIOS + ' portfolios.');
    }
    var seenTitles = {};
    var seenMinisters = {};
    cabinet.forEach(function (entry, index) {
      var title = entry && typeof entry.title === 'string' ? entry.title.trim() : '';
      var ministerId = entry && typeof entry.ministerId === 'string' ? entry.ministerId : '';
      var label = title || ('Portfolio ' + (index + 1));
      if (!title) errors.push('Give portfolio ' + (index + 1) + ' a name.');
      if (title && seenTitles[title.toLocaleLowerCase()]) {
        errors.push('There are two portfolios called ' + title + '. Give each portfolio a different name.');
      }
      if (title) seenTitles[title.toLocaleLowerCase()] = true;
      if (!ministerId) errors.push('Choose a minister for ' + label + '.');
      if (ministerId && ministerId === input.presidentId) {
        errors.push('The President cannot also hold a portfolio. Choose a different minister for ' + label + '.');
      }
      if (ministerId && seenMinisters[ministerId]) {
        errors.push('One person can only hold one portfolio. Choose a different minister for ' + label + '.');
      }
      if (ministerId) seenMinisters[ministerId] = true;
    });
    return { ok: errors.length === 0, errors: errors, partyKeys: partyKeys };
  }

  function governmentFormedAt(election) {
    var formation = election && election.formation;
    if (formation && typeof formation.formedAt === 'number' &&
        isFinite(formation.formedAt) && formation.formedAt > 0) {
      return formation.formedAt;
    }
    return election && typeof election.countedAt === 'number' ? election.countedAt : null;
  }

  function isFormedGovernment(election) {
    return isCabinetElection(election) && !!election.countedAt &&
      !!election.formation && Array.isArray(election.formation.partyKeys) &&
      election.formation.partyKeys.length > 0 &&
      Array.isArray(election.formation.cabinet);
  }

  function governmentRecordMatches(record, election) {
    if (!record || record.electionId !== election.id) return false;
    if (typeof record.formedAt === 'number' && isFinite(record.formedAt) &&
        record.formedAt > 0 && record.formedAt !== governmentFormedAt(election)) {
      return false;
    }
    return true;
  }

  function governmentLeaderTitle(election) {
    var title = String((election && election.winnerTitle) || '').trim();
    return title || 'President';
  }

  /* Party snapshots for one government, keyed by party key: the
     governing parties as announced at formation, plus any party a
     minister or the President belongs to, so names, colours and
     member lists survive the party record being deleted. */
  function governmentPartySnapshots(election) {
    var formation = (election && election.formation) || {};
    var byKey = {};
    function add(snapshot) {
      if (!snapshot || !snapshot.key || byKey[snapshot.key]) return;
      byKey[snapshot.key] = {
        key: snapshot.key,
        partyId: snapshot.partyId || '',
        name: snapshot.name || 'Independent',
        colour: snapshot.colour || '',
        logoId: typeof snapshot.logoId === 'number' ? snapshot.logoId : null,
        isIndependent: !!snapshot.isIndependent || isIndependentPartyKey(snapshot.key),
        leaderId: snapshot.leaderId || '',
        memberIds: Array.isArray(snapshot.memberIds) ? snapshot.memberIds.slice() : [],
        slogan: snapshot.slogan || '',
        policy: snapshot.presidentialPolicy || snapshot.policy || '',
        policyKind: 'presidential',
        candidateName: typeof snapshot.candidateName === 'string'
          ? snapshot.candidateName : '',
        leaderName: typeof snapshot.leaderName === 'string'
          ? snapshot.leaderName : ''
      };
    }
    (formation.governingParties || []).forEach(add);
    (formation.cabinet || []).forEach(function (entry) {
      add({
        key: entry.ministerPartyKey,
        partyId: isIndependentPartyKey(entry.ministerPartyKey) ? '' : entry.ministerPartyKey,
        name: entry.ministerPartyName,
        colour: entry.colour,
        logoId: entry.logoId,
        isIndependent: isIndependentPartyKey(entry.ministerPartyKey),
        leaderId: isIndependentPartyKey(entry.ministerPartyKey)
          ? entry.ministerPartyKey.slice('independent:'.length) : '',
        memberIds: isIndependentPartyKey(entry.ministerPartyKey)
          ? [entry.ministerPartyKey.slice('independent:'.length)] : [],
        candidateName: entry.ministerName || '',
        leaderName: isIndependentPartyKey(entry.ministerPartyKey)
          ? entry.ministerName || '' : ''
      });
    });
    (election.parties || []).forEach(function (slot) {
      add({
        key: governmentPartyKey(slot),
        partyId: slot.partyId || '',
        name: slot.name || 'Independent',
        colour: slot.colour,
        logoId: slot.logoId,
        isIndependent: isIndependentSlot(slot),
        leaderId: slot.leaderId || '',
        memberIds: slot.memberIds || [],
        slogan: slot.slogan || '',
        policy: slot.presidentialPolicy || slot.policy || '',
        policyKind: 'presidential',
        candidateName: typeof slot.candidateName === 'string'
          ? slot.candidateName : '',
        leaderName: typeof slot.leaderName === 'string'
          ? slot.leaderName : ''
      });
    });
    return byKey;
  }

  function governmentPartySnapshotFor(byKey, partyKey, fallbackName) {
    var snapshot = byKey[partyKey];
    if (snapshot) return snapshot;
    var independent = isIndependentPartyKey(partyKey);
    return {
      key: partyKey || '',
      partyId: independent ? '' : (partyKey || ''),
      name: fallbackName || (independent ? 'Independent' : 'Party'),
      colour: '',
      logoId: null,
      isIndependent: independent,
      leaderId: independent ? partyKey.slice('independent:'.length) : '',
      memberIds: independent ? [partyKey.slice('independent:'.length)] : [],
      slogan: '',
      policy: '',
      policyKind: 'presidential'
    };
  }

  /* One government, with its President and cabinet terms worked
     out from the formation plus lifecycle records. endInfo is
     { at, reason, outcome, supersededBy } when a dissolution or
     a newer government ended it, or null while it is latest
     government and has not been dissolved. Events after the
     government ended are ignored, as they cannot have happened.
     A converted legacy government may have the President also
     holding a portfolio (their old seat); that is preserved as
     announced, even though a new formation cannot create it. */
  function deriveGovernment(state, election, endInfo) {
    var formation = election.formation;
    var formedAt = governmentFormedAt(election);
    var snapshots = governmentPartySnapshots(election);
    var governingKeys = [];
    formation.partyKeys.forEach(function (key) {
      if (typeof key === 'string' && key && governingKeys.indexOf(key) === -1) {
        governingKeys.push(key);
      }
    });
    var governingParties = governingKeys.map(function (key) {
      return governmentPartySnapshotFor(snapshots, key);
    });

    function partyFor(partyKey, fallbackName) {
      return governmentPartySnapshotFor(snapshots, partyKey, fallbackName);
    }
    function makeTerm(fields) {
      var person = fields.holderId ? findById(state.islanders || [], fields.holderId) : null;
      return {
        termId: fields.termId,
        role: fields.role,
        portfolioId: fields.portfolioId || null,
        portfolioTitle: fields.portfolioTitle || '',
        title: fields.title || '',
        holderId: fields.holderId || '',
        holderName: person ? person.name : (fields.holderName || ''),
        islander: person || null,
        partyKey: fields.partyKey || '',
        party: partyFor(fields.partyKey, fields.partyName),
        startedAt: fields.startedAt,
        endAt: null,
        endReason: null,
        transferredTo: '',
        transferredFrom: fields.transferredFrom || '',
        viaTransfer: !!fields.viaTransfer,
        viaAppointment: !!fields.viaAppointment,
        appointer: fields.appointer || null,
        electionId: election.id,
        electionName: election.name
      };
    }

    var hasInitialPresident = typeof formation.presidentId === 'string' &&
      !!formation.presidentId;
    var president = {
      title: governmentLeaderTitle(election),
      terms: hasInitialPresident ? [makeTerm({
        termId: 'government-president:' + election.id + ':' + formedAt,
        role: 'president',
        title: governmentLeaderTitle(election),
        holderId: formation.presidentId,
        holderName: formation.presidentName || '',
        partyKey: formation.presidentPartyKey || '',
        startedAt: formedAt
      })] : [],
      holder: null,
      lastHolder: null,
      vacant: !hasInitialPresident,
      vacantReason: hasInitialPresident ? null : 'no-leader',
      retirement: null
    };
    president.holder = president.terms[0] || null;
    president.lastHolder = president.terms[0] || null;

    var cabinet = (formation.cabinet || []).map(function (entry) {
      var record = {
        portfolioId: entry.id,
        title: entry.title || '',
        displayTitle: entry.displayTitle || entry.title || '',
        announcedTitle: entry.title || '',
        ministerId: entry.ministerId || '',
        ministerName: entry.ministerName || '',
        terms: [],
        holder: null,
        lastHolder: null,
        vacant: false,
        vacantReason: null,
        retirement: null
      };
      if (entry.ministerId) {
        var term = makeTerm({
          termId: 'government-portfolio:' + election.id + ':' + formedAt + ':' + entry.id,
          role: 'portfolio',
          portfolioId: entry.id,
          portfolioTitle: record.displayTitle,
          title: record.displayTitle,
          holderId: entry.ministerId,
          holderName: entry.ministerName || '',
          partyKey: entry.ministerPartyKey || '',
          partyName: entry.ministerPartyName || '',
          startedAt: formedAt
        });
        record.terms.push(term);
        record.holder = term;
        record.lastHolder = term;
      } else {
        record.vacant = true;
        record.vacantReason = 'never-filled';
      }
      return record;
    });
    var portfolioById = {};
    cabinet.forEach(function (entry) { portfolioById[entry.portfolioId] = entry; });

    /* Who holds a portfolio right now, and who has retired from
       this government. A retired person cannot take another role
       in the same government, and nobody holds two portfolios. */
    var ministerIds = {};
    cabinet.forEach(function (entry) {
      if (entry.holder) ministerIds[entry.holder.holderId] = entry.portfolioId;
    });
    var retiredIds = {};

    /* Transfers, appointments and retirements in the order they
       happened. Within the same moment, a transfer is applied
       before a retirement (so the new holder can retire straight
       away) and an appointment after a retirement (it fills the
       vacancy the retirement left). */
    var events = [];
    (state.governmentTransfers || []).forEach(function (transfer, index) {
      if (!governmentRecordMatches(transfer, election)) return;
      if (typeof transfer.transferredAt !== 'number' || !isFinite(transfer.transferredAt)) return;
      events.push({
        type: transfer.appointment ? 'appointment' : 'transfer',
        at: transfer.transferredAt,
        phase: transfer.appointment ? 2 : 0,
        index: index,
        record: transfer
      });
    });
    (state.governmentRetirements || []).forEach(function (retirement, index) {
      if (!governmentRecordMatches(retirement, election)) return;
      if (typeof retirement.retiredAt !== 'number' || !isFinite(retirement.retiredAt)) return;
      events.push({ type: 'retirement', at: retirement.retiredAt, phase: 1, index: index, record: retirement });
    });
    events.sort(function (a, b) {
      if (a.at !== b.at) return a.at - b.at;
      if (a.phase !== b.phase) return a.phase - b.phase;
      return a.index - b.index;
    });

    function roleRecordFor(record) {
      if (record.role === 'president') return president;
      if (record.role === 'portfolio' && record.portfolioId) {
        return portfolioById[record.portfolioId] || null;
      }
      return null;
    }

    events.forEach(function (event) {
      if (endInfo && event.at > endInfo.at) return;
      var record = event.record;
      var role = roleRecordFor(record);
      if (!role) return;
      if (event.type === 'retirement') {
        var active = role.holder;
        if (!active) return;
        var matches = record.termId
          ? record.termId === active.termId
          : (!record.holderId || record.holderId === active.holderId);
        if (!matches) return;
        active.endAt = event.at;
        active.endReason = 'retired';
        role.holder = null;
        role.vacant = true;
        role.vacantReason = 'retired';
        role.retirement = record;
        retiredIds[active.holderId] = true;
        if (role !== president) delete ministerIds[active.holderId];
        return;
      }
      var toId = typeof record.toId === 'string' ? record.toId : '';
      if (!toId || retiredIds[toId]) return;
      if (event.type === 'appointment') {
        /* Appointments fill a vacant President or portfolio role,
           and only while it has no holder. The appointee cannot
           already hold a portfolio, and a minister cannot be the
           President (a converted ministry where the President
           also holds their old seat is the one exception, and it
           arrives through the formation, not an appointment). */
        if (role.holder) return;
        if (ministerIds[toId]) return;
        if (role !== president && president.holder &&
            president.holder.holderId === toId) return;
        if (record.fromId && role.lastHolder && record.fromId !== role.lastHolder.holderId) return;
        var appointed = makeTerm({
          termId: 'government-transfer:' + record.id,
          role: role === president ? 'president' : 'portfolio',
          portfolioId: role === president ? null : role.portfolioId,
          portfolioTitle: role === president ? '' : role.displayTitle,
          title: role === president ? president.title : role.displayTitle,
          holderId: toId,
          holderName: record.toName || '',
          partyKey: record.partyKey || '',
          startedAt: event.at,
          transferredFrom: record.fromName || (role.lastHolder ? role.lastHolder.holderName : ''),
          viaAppointment: true,
          appointer: record.appointer || null
        });
        role.terms.push(appointed);
        role.holder = appointed;
        role.lastHolder = appointed;
        role.vacant = false;
        role.vacantReason = null;
        role.retirement = null;
        if (role !== president) ministerIds[toId] = role.portfolioId;
        return;
      }
      /* A transfer hands the Presidency to another member of the
         President's party. Portfolios change hands by retiring
         the minister and appointing a replacement, so a portfolio
         transfer record never applies. */
      if (role !== president) return;
      var current = role.holder;
      if (!current) return;
      if (record.fromId && record.fromId !== current.holderId) return;
      if (toId === current.holderId) return;
      if (ministerIds[toId]) return;
      current.endAt = event.at;
      current.endReason = 'transferred';
      current.transferredTo = record.toName || '';
      var next = makeTerm({
        termId: 'government-transfer:' + record.id,
        role: 'president',
        title: president.title,
        holderId: toId,
        holderName: record.toName || '',
        partyKey: record.partyKey || current.partyKey,
        startedAt: event.at,
        transferredFrom: record.fromName || current.holderName,
        viaTransfer: true
      });
      role.terms.push(next);
      role.holder = next;
      role.lastHolder = next;
    });

    /* The government ending ends every term still running. */
    if (endInfo) {
      [president].concat(cabinet).forEach(function (role) {
        if (role.holder && !role.holder.endReason) {
          role.holder.endAt = endInfo.at;
          role.holder.endReason = endInfo.reason;
          role.holder.endOutcome = endInfo.outcome || null;
        }
        role.holder = null;
        role.vacant = true;
        if (!role.vacantReason) role.vacantReason = endInfo.reason;
      });
    }

    var vacantPortfolios = 0;
    cabinet.forEach(function (entry) {
      if (!entry.holder && !endInfo) vacantPortfolios += 1;
    });

    return {
      election: election,
      formation: formation,
      electionId: election.id,
      electionName: election.name,
      leaderTitle: governmentLeaderTitle(election),
      formedAt: formedAt,
      countedAt: election.countedAt,
      governingParties: governingParties,
      governingPartyKeys: governingKeys,
      isCoalition: governingKeys.length > 1,
      president: president,
      cabinet: cabinet,
      vacantPortfolios: vacantPortfolios,
      retiredIds: Object.keys(retiredIds),
      dissolved: !!endInfo && endInfo.reason === 'dissolved',
      dissolvedAt: endInfo && endInfo.reason === 'dissolved' ? endInfo.at : null,
      supersededBy: endInfo && endInfo.supersededBy ? endInfo.supersededBy : null,
      endAt: endInfo ? endInfo.at : null,
      endReason: endInfo ? endInfo.reason : null,
      endOutcome: endInfo ? (endInfo.outcome || null) : null,
      isCurrent: !endInfo
    };
  }

  /* The cabinet derivation under its spec name. */
  function cabinetFor(state, election, endInfo) {
    return deriveGovernment(state, election, endInfo || null);
  }

  function governingPartyKeysOf(election) {
    var keys = [];
    (((election || {}).formation || {}).partyKeys || []).forEach(function (key) {
      if (typeof key === 'string' && key && keys.indexOf(key) === -1) {
        keys.push(key);
      }
    });
    return keys;
  }

  function sameGoverningPartyKeys(a, b) {
    if (a.length !== b.length) return false;
    return a.every(function (key) { return b.indexOf(key) !== -1; });
  }

  /* Every formed government, most recent first, with President
     and cabinet terms. A government ends when it is dissolved or
     when a newer government is formed, whichever comes first. A
     counted election with no government formed yet ends nothing:
     the sitting government carries on. When the newer government
     came from an election counted while this government was
     sitting, the outcome is lost if the governing parties change
     and returned if exactly the same governing parties form again.
     Imported or legacy records whose successor election cannot be
     shown to have been counted during this government keep the
     neutral replaced outcome. Dissolution before the successor
     forms stays dissolved, even if an election had been held. */
  function buildGovernmentHistory(state, excludeElectionId) {
    var formed = (state.elections || []).filter(function (election) {
      return isFormedGovernment(election) && election.id !== excludeElectionId;
    });
    formed = formed.map(function (election, index) {
      return { election: election, index: index, formedAt: governmentFormedAt(election) };
    }).sort(function (a, b) {
      if (a.formedAt !== b.formedAt) return a.formedAt - b.formedAt;
      var counted = (a.election.countedAt || 0) - (b.election.countedAt || 0);
      if (counted !== 0) return counted;
      return a.index - b.index;
    });
    var governments = formed.map(function (entry, position) {
      var election = entry.election;
      var dissolution = null;
      (state.dissolvedGovernments || []).forEach(function (record) {
        if (!governmentRecordMatches(record, election)) return;
        if (typeof record.dissolvedAt !== 'number' || !isFinite(record.dissolvedAt)) return;
        if (record.dissolvedAt < entry.formedAt) return;
        if (!dissolution || record.dissolvedAt < dissolution.dissolvedAt) dissolution = record;
      });
      var next = formed[position + 1] || null;
      var endInfo = null;
      if (dissolution && (!next || dissolution.dissolvedAt <= next.formedAt)) {
        endInfo = {
          at: dissolution.dissolvedAt,
          reason: 'dissolved',
          outcome: 'dissolved',
          supersededBy: null
        };
      } else if (next) {
        var nextCountedAt = next.election.countedAt;
        var electionHeldWhileSitting =
          typeof nextCountedAt === 'number' && isFinite(nextCountedAt) &&
          nextCountedAt >= entry.formedAt &&
          nextCountedAt <= next.formedAt;
        var nextPartyKeys = governingPartyKeysOf(next.election);
        var outcome = !electionHeldWhileSitting ? 'replaced'
          : sameGoverningPartyKeys(
              governingPartyKeysOf(election), nextPartyKeys)
            ? 'returned' : 'lost';
        endInfo = {
          at: next.formedAt,
          reason: 'superseded',
          outcome: outcome,
          supersededBy: {
            electionId: next.election.id,
            electionName: next.election.name,
            countedAt: typeof nextCountedAt === 'number' ? nextCountedAt : null,
            formedAt: next.formedAt,
            governingPartyKeys: nextPartyKeys,
            presidentId: next.election.formation.presidentId || '',
            presidentPartyKey: next.election.formation.presidentPartyKey || ''
          }
        };
      }
      return deriveGovernment(state, election, endInfo);
    });
    governments.reverse();
    return governments;
  }

  /* The current government: the latest formed government, while
     it has not been dissolved. A dissolved government is not
     current, and the government it replaced does not come back. */
  function currentGovernment(state, excludeElectionId) {
    var governments = buildGovernmentHistory(state, excludeElectionId);
    var latest = governments[0] || null;
    if (!latest || latest.endReason) return null;
    return latest;
  }

  /* The members of one party in a government, in ranking order:
     the current party record when it still exists, otherwise the
     snapshot taken at formation. An independent is a
     single-person party. Party ranking is kept for this ordering
     and for the cabinet picker. */
  function governmentPartyMemberIds(state, government, partyKey) {
    if (!partyKey) return [];
    if (isIndependentPartyKey(partyKey)) {
      return [partyKey.slice('independent:'.length)];
    }
    var record = findById(state.parties || [], partyKey);
    if (record && Array.isArray(record.memberIds) && record.memberIds.length) {
      return rankedMemberIds(record.memberIds, record.leaderId, record.deputyLeaderId);
    }
    var snapshot = null;
    government.governingParties.forEach(function (party) {
      if (party.key === partyKey) snapshot = party;
    });
    if (!snapshot) {
      government.cabinet.forEach(function (entry) {
        entry.terms.forEach(function (term) {
          if (term.partyKey === partyKey) snapshot = term.party;
        });
      });
    }
    return snapshot ? snapshot.memberIds.slice() : [];
  }

  /* Who a government role can pass to. The Presidency passes
     within the President's party to someone who does not already
     hold a portfolio; a vacant Presidency is appointed from the
     governing parties; a vacant portfolio can be filled by any
     islander who is not the President and does not already hold
     a portfolio. An independent President has nobody to pass to.
     Anyone who retired from this government is out, and only
     current islanders can take a role. Returns islander records,
     governing party members in ranking order first. */
  function governmentTransferCandidates(state, government, role, portfolioId) {
    if (!government || government.endReason) return [];
    var retired = {};
    government.retiredIds.forEach(function (id) { retired[id] = true; });
    var ministerIds = {};
    government.cabinet.forEach(function (entry) {
      if (entry.holder) ministerIds[entry.holder.holderId] = true;
    });
    var presidentId = government.president.holder
      ? government.president.holder.holderId : '';
    var candidates = [];
    var seen = {};
    function add(id) {
      if (!id || seen[id] || retired[id] || ministerIds[id]) return;
      if (id === presidentId) return;
      var person = findById(state.islanders || [], id);
      if (!person) return;
      seen[id] = true;
      candidates.push(person);
    }
    if (role === 'president') {
      var president = government.president;
      if (president.holder) {
        if (president.holder.party.isIndependent) return [];
        governmentPartyMemberIds(state, government, president.holder.partyKey)
          .forEach(add);
      } else {
        government.governingPartyKeys.forEach(function (partyKey) {
          governmentPartyMemberIds(state, government, partyKey).forEach(add);
        });
      }
      return candidates;
    }
    var entry = null;
    government.cabinet.forEach(function (item) {
      if (item.portfolioId === portfolioId) entry = item;
    });
    if (!entry || entry.holder) return [];
    government.governingPartyKeys.forEach(function (partyKey) {
      governmentPartyMemberIds(state, government, partyKey).forEach(add);
    });
    (state.islanders || []).slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    }).forEach(function (person) { add(person.id); });
    return candidates;
  }

  /* ---------- Legacy seat government conversion ----------

     Older saves held government seat elections. On load each one
     converts to a President and government election so no
     government is lost when the seat system goes away:
     - A formed government keeps its President, governing parties
       (named independents included), counted and formed dates.
       The seat winners become the initial cabinet, with
       portfolios named from their seats, so West Mayor, North
       Mayor and the rest survive as portfolios held by the same
       people for the same parties. The President may also hold
       their old seat as a portfolio; that mirrors the ministry
       as it stood.
     - A counted election with no government formed yet becomes a
       President-elect result: the leader of the party that won
       the most seats (first seat winner on a tie) is the
       President-elect, and the user forms the government from
       there. A load warning says so.
     - An uncounted election becomes an uncounted President and
       government election whose candidates are one per party that
       stood (its leader where they stood, otherwise its first
       standing candidate) plus each independent who stood. Votes
       start fresh in Generate mode, with a load warning, because
       per-seat ballots do not map to one presidential ballot.
     Candidate slots for a counted conversion are the seat
     winners, one per party, so the result page can name the
     President and their party. No presidential votes are
     invented: the converted result carries no count, and the
     results page says it was converted from the seat results.
     parties and islanders supply current party details (slogan,
     presidential policy, ranking) for snapshots where they still exist. */
  function convertLegacyGovernmentElection(election, parties, islanders) {
    var warnings = [];
    var seats = Array.isArray(election.seats) ? election.seats : [];
    var partyByIdMap = {};
    (parties || []).forEach(function (party) { partyByIdMap[party.id] = party; });
    var islanderByIdMap = {};
    (islanders || []).forEach(function (person) { islanderByIdMap[person.id] = person; });

    function snapshotFor(candidate) {
      var key = governmentPartyKey(candidate);
      var linked = candidate.partyId ? partyByIdMap[candidate.partyId] : null;
      var independent = isIndependentPartyKey(key);
      return {
        key: key,
        partyId: independent ? '' : (candidate.partyId || ''),
        name: candidate.partyName || (linked ? linked.name : 'Independent'),
        colour: candidate.colour || (linked ? linked.colour : ''),
        logoId: typeof candidate.logoId === 'number' ? candidate.logoId
          : (linked && typeof linked.logoId === 'number' ? linked.logoId : null),
        isIndependent: independent,
        leaderId: candidate.leaderId || (linked ? linked.leaderId : ''),
        deputyLeaderId: linked ? (linked.deputyLeaderId || '') : '',
        leaderLikeability: linked &&
          typeof linked.leaderLikeability === 'number'
          ? linked.leaderLikeability : 0,
        deputyLeaderLikeability: linked &&
          typeof linked.deputyLeaderLikeability === 'number'
          ? linked.deputyLeaderLikeability : 0,
        memberIds: linked && Array.isArray(linked.memberIds) && linked.memberIds.length
          ? rankedMemberIds(linked.memberIds, linked.leaderId)
          : (Array.isArray(candidate.memberIds) ? candidate.memberIds.slice() : []),
        slogan: linked ? (linked.slogan || '') : '',
        policy: linked ? (linked.presidentialPolicy || linked.policy || '') : '',
        policyKind: 'presidential',
        candidateName: candidate.candidateName || '',
        leaderName: candidate.candidateId &&
          candidate.candidateId === (candidate.leaderId ||
            (linked ? linked.leaderId : ''))
          ? candidate.candidateName || ''
          : (linked && islanderByIdMap[linked.leaderId]
              ? islanderByIdMap[linked.leaderId].name : '')
      };
    }
    function slotFor(candidate) {
      var snapshot = snapshotFor(candidate);
      var linked = candidate.partyId ? partyByIdMap[candidate.partyId] : null;
      return {
        partyId: snapshot.partyId,
        name: snapshot.isIndependent ? 'Independent' : snapshot.name,
        leaderId: candidate.candidateId,
        slogan: snapshot.slogan,
        presidentialPolicy: snapshot.policy,
        mayoralPolicy: '',
        policy: snapshot.policy,
        policyKind: 'presidential',
        memberIds: snapshot.memberIds.slice(),
        colour: snapshot.colour,
        logoId: snapshot.logoId,
        swing: linked && linked.swing ? Object.assign({}, linked.swing) : {},
        ideology: typeof candidate.ideology === 'number' ? candidate.ideology
          : (linked ? linked.ideology : null),
        leaderLikeability: typeof candidate.leaderLikeability === 'number'
          ? candidate.leaderLikeability
          : (linked && typeof linked.leaderLikeability === 'number'
            ? linked.leaderLikeability : 0),
        deputyLeaderLikeability:
          typeof candidate.deputyLeaderLikeability === 'number'
            ? candidate.deputyLeaderLikeability
            : (linked &&
              typeof linked.deputyLeaderLikeability === 'number'
              ? linked.deputyLeaderLikeability : 0),
        isIndependent: snapshot.isIndependent,
        isDraft: false
      };
    }
    function seatWinner(seat) {
      var winner = null;
      (seat.candidates || []).forEach(function (candidate) {
        if (candidate.candidateId === seat.winnerId) winner = candidate;
      });
      return winner;
    }

    var allCounted = seats.length > 0 && seats.every(function (seat) {
      return !!seat.countResult && !!seat.winnerId;
    });
    var formation = election.formation && Array.isArray(election.formation.partyIds) &&
      election.formation.partyIds.length > 0 ? election.formation : null;
    var converted = {
      id: election.id,
      kind: 'cabinet',
      name: election.name,
      createdAt: election.createdAt,
      winnerTitle: String(election.winnerTitle || '').trim() || 'President',
      voteMode: 'auto',
      votes: {},
      tieBreaks: {},
      countResult: null,
      countedAt: null,
      winnerId: null,
      winnerName: null,
      formation: null,
      resultStale: false,
      convertedFromSeats: true
    };

    if (!allCounted) {
      /* Uncounted: one candidate per party that stood, plus each
         independent. The party leader stands where they were
         standing in a seat; otherwise the first standing member
         of that party is the candidate. */
      var slots = [];
      var seenKeys = {};
      seats.forEach(function (seat) {
        (seat.candidates || []).forEach(function (candidate) {
          var key = governmentPartyKey(candidate);
          if (!key || seenKeys[key]) return;
          seenKeys[key] = true;
          var chosen = candidate;
          if (candidate.partyId && candidate.leaderId &&
              candidate.leaderId !== candidate.candidateId) {
            seats.forEach(function (otherSeat) {
              (otherSeat.candidates || []).forEach(function (other) {
                if (other.candidateId === candidate.leaderId &&
                    other.partyId === candidate.partyId) chosen = other;
              });
            });
          }
          slots.push(slotFor(chosen));
        });
      });
      converted.parties = slots;
      converted.candidateCount = Math.max(2, slots.length);
      warnings.push(election.name + ' was a government seat election that had not been counted. ' +
        'It is now a President and government election with the same parties standing, and its votes start fresh.');
      return { election: converted, warnings: warnings };
    }

    /* Counted: candidate slots are the seat winners, one per
       party, in seat order. */
    var winnerSlots = [];
    var winnerKeys = {};
    var cabinet = [];
    var seatResults = [];
    seats.forEach(function (seat) {
      var winner = seatWinner(seat);
      if (!winner) return;
      var key = governmentPartyKey(winner);
      if (!winnerKeys[key]) {
        winnerKeys[key] = true;
        winnerSlots.push(slotFor(winner));
      }
      cabinet.push({
        id: seat.id,
        title: seat.name || 'Portfolio',
        displayTitle: seat.displayName || seat.name || 'Portfolio',
        ministerId: winner.candidateId,
        ministerName: winner.candidateName || seat.winnerName || '',
        ministerPartyKey: key,
        ministerPartyName: winner.partyName || 'Independent',
        colour: winner.colour || '',
        logoId: typeof winner.logoId === 'number' ? winner.logoId : null
      });
      /* Preserve the full original seat count so the converted
         results page can show the same vote statistics as a
         single-office election, without inventing a presidential
         count. Ballots are kept for two-candidate-preferred flow. */
      var seatVotes = {};
      if (seat.votes && typeof seat.votes === 'object' && !Array.isArray(seat.votes)) {
        Object.keys(seat.votes).forEach(function (voterId) {
          if (Array.isArray(seat.votes[voterId])) {
            seatVotes[voterId] = seat.votes[voterId].filter(function (id) {
              return typeof id === 'string';
            });
          }
        });
      }
      seatResults.push({
        seatName: seat.name || '',
        winnerId: winner.candidateId || seat.winnerId || '',
        winnerName: winner.candidateName || seat.winnerName || '',
        partyName: winner.partyName || 'Independent',
        partyKey: key,
        families: Array.isArray(seat.families)
          ? seat.families.filter(function (family) { return typeof family === 'string'; })
          : [],
        electorateSize: Object.keys(seatVotes).length ||
          ((seat.countResult && seat.countResult.formal) || 0) +
          ((seat.countResult && seat.countResult.informal) || 0),
        candidates: (seat.candidates || []).map(function (candidate) {
          return {
            candidateId: candidate.candidateId || '',
            candidateName: candidate.candidateName || '',
            partyId: candidate.partyId || '',
            partyKey: governmentPartyKey(candidate),
            partyName: candidate.partyName || 'Independent',
            colour: candidate.colour || '',
            logoId: typeof candidate.logoId === 'number' ? candidate.logoId : null,
            isIndependent: !!candidate.isIndependent ||
              isIndependentPartyKey(governmentPartyKey(candidate))
          };
        }),
        votes: seatVotes,
        countResult: seat.countResult
          ? JSON.parse(JSON.stringify(seat.countResult)) : null
      });
    });
    converted.parties = winnerSlots;
    converted.candidateCount = Math.max(2, winnerSlots.length);
    converted.countedAt = typeof election.countedAt === 'number' && election.countedAt > 0
      ? election.countedAt : null;
    converted.convertedSeatResults = seatResults;

    if (formation) {
      var presidentId = typeof formation.primeMinisterId === 'string'
        ? formation.primeMinisterId : '';
      var presidentCandidate = null;
      seats.forEach(function (seat) {
        (seat.candidates || []).forEach(function (candidate) {
          if (candidate.candidateId === presidentId) presidentCandidate = candidate;
        });
      });
      var governingParties = [];
      formation.partyIds.forEach(function (key) {
        var found = null;
        seats.forEach(function (seat) {
          (seat.candidates || []).forEach(function (candidate) {
            if (!found && governmentPartyKey(candidate) === key) found = candidate;
          });
        });
        if (found) governingParties.push(snapshotFor(found));
        else if (isIndependentPartyKey(key)) {
          var personId = key.slice('independent:'.length);
          var person = islanderByIdMap[personId];
          governingParties.push({
            key: key, partyId: '', name: 'Independent', colour: '',
            logoId: null, isIndependent: true, leaderId: personId,
            memberIds: [personId], slogan: '', policy: '', policyKind: 'presidential',
            candidateName: person ? person.name : '',
            leaderName: person ? person.name : ''
          });
        } else if (partyByIdMap[key]) {
          var linkedParty = partyByIdMap[key];
          governingParties.push({
            key: key, partyId: key, name: linkedParty.name,
            colour: linkedParty.colour, logoId: linkedParty.logoId,
            isIndependent: false, leaderId: linkedParty.leaderId,
            memberIds: rankedMemberIds(linkedParty.memberIds || [], linkedParty.leaderId),
            slogan: linkedParty.slogan || '', policy: linkedParty.presidentialPolicy || linkedParty.policy || '', policyKind: 'presidential',
            leaderName: islanderByIdMap[linkedParty.leaderId]
              ? islanderByIdMap[linkedParty.leaderId].name : ''
          });
        }
      });
      converted.formation = {
        formedAt: typeof formation.formedAt === 'number' && formation.formedAt > 0
          ? formation.formedAt : converted.countedAt,
        partyKeys: formation.partyIds.slice(),
        governingParties: governingParties,
        presidentId: presidentId,
        presidentName: formation.primeMinisterName ||
          (presidentCandidate ? presidentCandidate.candidateName : ''),
        presidentPartyKey: formation.primeMinisterPartyId ||
          (presidentCandidate ? governmentPartyKey(presidentCandidate) : ''),
        cabinet: cabinet
      };
      converted.winnerId = presidentId || null;
      converted.winnerName = converted.formation.presidentName || null;
      return { election: converted, warnings: warnings };
    }

    /* Counted with no government formed: the party that won the
       most seats supplies the President-elect, so the user can
       form the government from the President-elect state. */
    var seatsByKey = {};
    var firstWinnerByKey = {};
    seats.forEach(function (seat) {
      var winner = seatWinner(seat);
      if (!winner) return;
      var key = governmentPartyKey(winner);
      seatsByKey[key] = (seatsByKey[key] || 0) + 1;
      if (!firstWinnerByKey[key]) firstWinnerByKey[key] = winner;
    });
    var bestKey = '';
    var bestSeats = -1;
    Object.keys(seatsByKey).forEach(function (key) {
      if (seatsByKey[key] > bestSeats) {
        bestSeats = seatsByKey[key];
        bestKey = key;
      }
    });
    var presidentElect = firstWinnerByKey[bestKey] || null;
    /* The President-elect is their party leader where the leader
       won a seat, otherwise the party's first seat winner. */
    if (presidentElect && presidentElect.leaderId &&
        presidentElect.leaderId !== presidentElect.candidateId) {
      seats.forEach(function (seat) {
        var winner = seatWinner(seat);
        if (winner && winner.candidateId === presidentElect.leaderId &&
            governmentPartyKey(winner) === bestKey) presidentElect = winner;
      });
    }
    if (presidentElect) {
      converted.winnerId = presidentElect.candidateId;
      converted.winnerName = presidentElect.candidateName || '';
      /* The seat winners become the suggested cabinet only once
         the user forms the government, so they are kept as the
         converted seat results, not as a formation. */
      warnings.push(election.name + ' had been counted as a government seat election with no government formed. ' +
        converted.winnerName + ' is now the President-elect. Form the government to choose the coalition and cabinet.');
    }
    return { election: converted, warnings: warnings };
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
      return isOfficeElection(election) && election.countedAt && election.winnerName &&
        titleKeyOf(election.winnerTitle) === titleKey &&
        election.countedAt > endedAt;
    }) || (state.appointments || []).some(function (appointment) {
      return appointment.titleKey === titleKey &&
        appointment.appointedAt > endedAt;
    });
    return !rebuilt;
  }

  /* The latest counted election for an office title. Retirement is
     checked separately, so a retired occupier's last election is
     still findable here. */
  function latestCountedElectionForTitle(state, titleKey) {
    var counted = state.elections.filter(function (e) {
      return isOfficeElection(e) && e.countedAt && e.winnerName && titleKeyOf(e.winnerTitle) === titleKey;
    });
    counted.sort(function (a, b) { return b.countedAt - a.countedAt; });
    return counted[0] || null;
  }

  /* The latest appointment for an office title. An appointed term
     starts when the user appoints someone in Manage officials; a
     later counted election for the same title supersedes it, and
     appointing over a vacant elected office fills it until then. */
  function latestAppointmentForTitle(state, titleKey) {
    var best = null;
    (state.appointments || []).forEach(function (appointment) {
      if (appointment.titleKey !== titleKey) return;
      if (!best || appointment.appointedAt >= best.appointedAt) best = appointment;
    });
    return best;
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
  function latestTransferForTitle(state, titleKey, election, appointment) {
    var best = null;
    var bestIndex = -1;
    (state.transfers || []).forEach(function (transfer, index) {
      if (transfer.titleKey !== titleKey) return;
      if (appointment) {
        if (transfer.appointmentId !== appointment.id) return;
        if (transfer.transferredAt < (appointment.appointedAt || 0)) return;
      } else {
        if (!election) return;
        var matchesElection = !!transfer.electionId && transfer.electionId === election.id &&
          transfer.fromId === election.winnerId;
        var afterCount = transfer.transferredAt >= (election.countedAt || 0) &&
          (!transfer.electionId || transfer.electionId === election.id);
        if (!matchesElection && !afterCount) return;
      }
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
  function transferBlockedByRetirement(state, transfer, election, appointment) {
    var base = retirementFor(state, appointment
      ? 'appointment:' + appointment.id
      : 'election:' + election.id);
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
      if (prior && (appointment ? prior.appointmentId === appointment.id : prior.electionId === election.id)) return true;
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
    var appointment = latestAppointmentForTitle(state, titleKey);
    var appointed = !!appointment &&
      (!election || appointment.appointedAt >= (election.countedAt || 0));
    if (!election && !appointment) return null;
    if (appointed) {
      var aTransfer = latestTransferForTitle(state, titleKey, null, appointment);
      if (aTransfer && transferBlockedByRetirement(state, aTransfer, null, appointment)) aTransfer = null;
      if (aTransfer) {
        return {
          election: null, appointment: appointment, appointed: true,
          transfer: aTransfer, termId: 'transfer:' + aTransfer.id,
          islander: findById(state.islanders, aTransfer.toId) || null,
          winnerId: aTransfer.toId, winnerName: aTransfer.toName,
          party: aTransfer.party || appointment.party || null,
          appointer: aTransfer.appointer || null,
          startedAt: aTransfer.transferredAt
        };
      }
      return {
        election: null, appointment: appointment, appointed: true,
        transfer: null, termId: 'appointment:' + appointment.id,
        islander: findById(state.islanders, appointment.personId) || null,
        winnerId: appointment.personId || '',
        winnerName: appointment.personName,
        party: appointment.party || null,
        appointer: appointment.appointer || null,
        startedAt: appointment.appointedAt
      };
    }
    var transfer = latestTransferForTitle(state, titleKey, election);
    if (transfer && transferBlockedByRetirement(state, transfer, election)) transfer = null;
    if (transfer) {
      return {
        election: election, appointment: null, appointed: false,
        transfer: transfer,
        termId: 'transfer:' + transfer.id,
        islander: findById(state.islanders, transfer.toId) || null,
        winnerId: transfer.toId,
        winnerName: transfer.toName,
        party: winningPartyOf(election),
        startedAt: transfer.transferredAt
      };
    }
    return {
      election: election, appointment: null, appointed: false,
      transfer: null,
      termId: 'election:' + election.id,
      islander: findById(state.islanders, election.winnerId) || null,
      winnerId: election.winnerId || '',
      winnerName: election.winnerName,
      party: winningPartyOf(election),
      startedAt: election.countedAt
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
    if (!holder) return [];
    if (holder.appointed) {
      return state.islanders.filter(function (person) {
        return person.id !== holder.winnerId;
      });
    }
    if (!holder.election) return [];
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
      /* A President and government election is not a single
         office. Its President title belongs to the government, so
         it never becomes an office card, a history wing or a
         current leader here. */
      if (!isOfficeElection(election)) return;
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var key = title.toLocaleLowerCase();
      if (!byKey[key]) byKey[key] = { title: title, titleKey: key, displayTitle: officeDisplayTitle(state, key, title) };
    });
    (state.appointments || []).forEach(function (appointment) {
      var title = String(appointment.title || '').trim();
      if (!title) return;
      var key = typeof appointment.titleKey === 'string' && appointment.titleKey.trim()
        ? appointment.titleKey.trim().toLocaleLowerCase()
        : title.toLocaleLowerCase();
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
    var leaders = [];
    allOfficeTitles(state).forEach(function (office) {
      if (isOfficeEnded(state, office.titleKey)) return;
      var holder = currentHolderForTitle(state, office.titleKey);
      if (!holder) return;
      if (retirementFor(state, holder.termId)) return;
      leaders.push({
        election: holder.election,
        appointment: holder.appointment || null,
        appointed: !!holder.appointed,
        islander: holder.islander,
        title: office.title,
        titleKey: office.titleKey,
        displayTitle: office.displayTitle,
        winnerId: holder.winnerId,
        winnerName: holder.winnerName,
        transfer: holder.transfer,
        party: holder.party || null,
        appointer: holder.appointer || null,
        startedAt: holder.startedAt || 0
      });
    });
    /* Elected offices before appointed officials, newest first
       within each group. The government card sits before both. */
    leaders.sort(function (a, b) {
      if (!!a.appointed !== !!b.appointed) return a.appointed ? 1 : -1;
      return b.startedAt - a.startedAt;
    });
    return leaders;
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
    var counted = state.elections.filter(function (e) { return isOfficeElection(e) && e.countedAt && e.winnerName; });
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
    (state.appointments || []).forEach(function (appointment) {
      var title = String(appointment.title || '').trim();
      if (!title) return;
      var key = title.toLocaleLowerCase();
      if (!byTitle[key]) byTitle[key] = { title: officeDisplayTitle(state, key, title), titleKey: key, terms: [] };
      byTitle[key].terms.push({
        termId: 'appointment:' + appointment.id,
        title: officeDisplayTitle(state, key, title),
        titleKey: key,
        winnerId: appointment.personId || '',
        winnerName: appointment.personName,
        electionId: '',
        appointmentId: appointment.id,
        electionName: 'Appointed',
        electedAt: appointment.appointedAt,
        endAt: null,
        endReason: null,
        replacedBy: '',
        transferredTo: '',
        transferredFrom: '',
        viaTransfer: false,
        appointed: true,
        appointer: appointment.appointer || null,
        party: appointment.party || null,
        formalVotes: null
      });
    });
    Object.keys(byTitle).forEach(function (key) {
      byTitle[key].terms.sort(function (a, b) { return a.electedAt - b.electedAt; });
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
        if (transfer.appointmentId && term.appointmentId === transfer.appointmentId && !term.viaTransfer) active = term;
        else if (!transfer.appointmentId && term.electionId && term.electionId === transfer.electionId && !term.viaTransfer) active = term;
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
        electionId: transfer.electionId || '',
        appointmentId: transfer.appointmentId || '',
        electionName: active.electionName,
        electedAt: transfer.transferredAt,
        endAt: null,
        endReason: null,
        replacedBy: '',
        transferredTo: '',
        transferredFrom: transfer.fromName,
        viaTransfer: true,
        appointed: !!active.appointed,
        appointer: transfer.appointer || null,
        party: transfer.party || active.party,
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
        appointed: !!(holder && holder.appointed),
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
    IDEOLOGY_LABELS: IDEOLOGY_LABELS,
    IDEOLOGY_MIN: IDEOLOGY_MIN,
    IDEOLOGY_MAX: IDEOLOGY_MAX,
    TYPE_IDEOLOGY_CENTRE: TYPE_IDEOLOGY_CENTRE,
    normaliseIdeology: normaliseIdeology,
    ideologyLabel: ideologyLabel,
    ideologyDistance: ideologyDistance,
    ideologyCloseness: ideologyCloseness,
    generateIdeology: generateIdeology,
    generateIdeologySeeded: generateIdeologySeeded,
    candidateIdeology: candidateIdeology,
    defaultPartyIdeology: defaultPartyIdeology,
    LIKEABILITY_LABELS: LIKEABILITY_LABELS,
    LIKEABILITY_MIN: LIKEABILITY_MIN,
    LIKEABILITY_MAX: LIKEABILITY_MAX,
    LIKEABILITY_PARTY_WEIGHT: LIKEABILITY_PARTY_WEIGHT,
    LIKEABILITY_OWN_WEIGHT: LIKEABILITY_OWN_WEIGHT,
    normaliseLikeability: normaliseLikeability,
    likeabilityLabel: likeabilityLabel,
    likeabilityBonus: likeabilityBonus,
    rankedMemberIds: rankedMemberIds,
    seededRandom: seededRandom,
    findById: findById,
    inkOn: inkOn,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    partyColourPasses: partyColourPasses,
    chartSafeColour: chartSafeColour,
    winningPartyOf: winningPartyOf,
    referendumStanceFor: referendumStanceFor,
    referendumIdeologyStanceFor: referendumIdeologyStanceFor,
    referendumYesChance: referendumYesChance,
    tallyReferendumVotes: tallyReferendumVotes,
    referendumOutcome: referendumOutcome,
    electoralSwing: electoralSwing,
    referendumSwing: referendumSwing,
    referendumOutcomeLabel: referendumOutcomeLabel,
    POLL_MIN_PERCENT: POLL_MIN_PERCENT,
    POLL_MAX_PERCENT: POLL_MAX_PERCENT,
    POLL_STEP_PERCENT: POLL_STEP_PERCENT,
    POLL_DEFAULT_PERCENT: POLL_DEFAULT_PERCENT,
    pollSampleSize: pollSampleSize,
    sampleWithoutReplacement: sampleWithoutReplacement,
    personalAppeal: personalAppeal,
    scoreCandidateForVoter: scoreCandidateForVoter,
    orderBallotForVoter: orderBallotForVoter,
    swingBonus: swingBonus,
    SWING_INDEPENDENTS_KEY: SWING_INDEPENDENTS_KEY,
    CABINET_MIN_PORTFOLIOS: CABINET_MIN_PORTFOLIOS,
    CABINET_MAX_PORTFOLIOS: CABINET_MAX_PORTFOLIOS,
    CABINET_DEFAULT_PORTFOLIOS: CABINET_DEFAULT_PORTFOLIOS,
    PORTFOLIO_SUGGESTIONS: PORTFOLIO_SUGGESTIONS,
    PRESIDENT_INCUMBENCY_BONUS: PRESIDENT_INCUMBENCY_BONUS,
    isCabinetElection: isCabinetElection,
    isOfficeElection: isOfficeElection,
    governmentPartyKey: governmentPartyKey,
    isIndependentPartyKey: isIndependentPartyKey,
    isIndependentSlot: isIndependentSlot,
    validateCabinetFormation: validateCabinetFormation,
    governmentFormedAt: governmentFormedAt,
    isFormedGovernment: isFormedGovernment,
    governmentLeaderTitle: governmentLeaderTitle,
    cabinetFor: cabinetFor,
    buildGovernmentHistory: buildGovernmentHistory,
    currentGovernment: currentGovernment,
    governmentPartyMemberIds: governmentPartyMemberIds,
    governmentTransferCandidates: governmentTransferCandidates,
    convertLegacyGovernmentElection: convertLegacyGovernmentElection,
    isFormalBallot: isFormalBallot,
    countPreferential: countPreferential,
    hypotheticalTcp: hypotheticalTcp,
    titleKeyOf: titleKeyOf,
    officeDisplayTitle: officeDisplayTitle,
    retirementFor: retirementFor,
    isOfficeEnded: isOfficeEnded,
    latestCountedElectionForTitle: latestCountedElectionForTitle,
    latestAppointmentForTitle: latestAppointmentForTitle,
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
