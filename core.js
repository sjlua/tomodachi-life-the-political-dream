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

  /* Leader likeability: a five-point scale stored as an integer
     from -2 (Very disliked) to 2 (Very liked), with 0 as Neutral.
     It belongs to the party leader and shapes how electable the
     whole party looks to every islander, not only its members.
     Each step is worth half a point for any candidate of the
     party, and another half point when the candidate is the
     leader themself, so a Very liked leader adds 1 point to a
     party candidate and 2 points to their own score, while a
     Very disliked leader takes the same away. That is noticeable
     next to ideology (up to 5), family affinity (4 to 1), swing
     (one point per step) and the government bonuses, without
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
    if (slot) {
      var fromSlot = normaliseIdeology(slot.ideology);
      if (fromSlot !== null) return fromSlot;
    }
    return candidate ? normaliseIdeology(candidate.ideology) : null;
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
     at all. Government elections will fill seats from this order. */
  function rankedMemberIds(memberIds, leaderId) {
    var ranked = [];
    (memberIds || []).forEach(function (id) {
      if (typeof id === 'string' && id && ranked.indexOf(id) === -1) ranked.push(id);
    });
    if (typeof leaderId === 'string' && leaderId) {
      ranked = ranked.filter(function (id) { return id !== leaderId; });
      ranked.unshift(leaderId);
    }
    return ranked;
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
     distant. The party leader's likeability adds half a point
     per step for every voter, and another half point per step
     when the candidate is the leader, so a liked leader helps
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
     options.leaderLikeability is the candidate's party leader
     rating, with options.candidateIsLeader for the leader's own
     extra component. options.randomFn replaces Math.random for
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
    if (!ownSlot || !ownSlot.swing) return 0;
    var targetSlot = null;
    for (var i = 0; i < election.parties.length; i++) {
      if (election.parties[i].leaderId === cand.id) { targetSlot = election.parties[i]; break; }
    }
    if (!targetSlot) return 0;
    var v = ownSlot.swing[targetSlot.partyId || SWING_INDEPENDENTS_KEY];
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
     pauses the count (status 'tie') either way. tieBreaks maps a
     round number to { winner: id } for that final choice. Older
     saves may hold { eliminate: id } choices for non-final rounds
     from before the lot rule; with the lot option set they are
     ignored on a recount, while results already counted stay as
     recorded. Without the option the count pauses on any tie first
     preferences cannot break, as it always did. */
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
          if (options.eliminationTieByLot) {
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

  /* ---------- Government elections ---------- */

  /* A government election fills 2 to 7 seats. A new government
     starts with one seat for each personality family, voted on
     only by islanders of that family, plus island-wide seats
     voted on by everyone. Setup chooses which personality
     families can vote for each seat, one family, a combination
     such as Confident and Energetic, or all four, which is the
     island-wide seat. Duplicate combinations are allowed for a
     district-style setup. A candidate need not belong to a
     selected family. The party or parties that together hold
     more than half the seats form the government; there is no
     minority government. */
  var GOVERNMENT_FAMILIES = ['Confident', 'Energetic', 'Easy-going', 'Reserved'];
  var GOVERNMENT_MIN_SEATS = 2;
  var GOVERNMENT_MAX_SEATS = 7;

  /* Extra points in a government seat, on top of the usual
     candidate score (ideology up to 5, family affinity, leader
     likeability, appeal and jitter). Standing in the seat for
     your own family helps most,
     holding the seat already helps just as much, and leading
     your party helps a little. Party swing adds its usual
     -2 to +2 on top, and party loyalty still puts a member's
     own party candidate first whatever the score. */
  var GOVERNMENT_BONUSES = { homeFamily: 1.5, leader: 1, incumbent: 1.5 };

  function normaliseSeatCount(value) {
    if (typeof value !== 'number' || !isFinite(value)) return 5;
    return Math.max(GOVERNMENT_MIN_SEATS, Math.min(GOVERNMENT_MAX_SEATS, Math.round(value)));
  }

  /* The default seat definitions for a government of the given
     size, in display order: family seats first, then island-wide
     seats. A government of four is the four family seats, a
     smaller one starts with the first families, and seats past
     four are island-wide. These are only the starting defaults:
     setup can change any seat's electorate, so a saved election
     keeps its own seat list rather than being rebuilt from its
     size. Ids are stable for the defaults, so existing saves
     keep the seat identities they were counted with. */
  function governmentSeatDefinitions(seatCount) {
    var total = normaliseSeatCount(seatCount);
    var seats = GOVERNMENT_FAMILIES.slice(0, Math.min(total, GOVERNMENT_FAMILIES.length))
      .map(function (family) {
        return {
          id: 'seat-' + family.toLocaleLowerCase(),
          kind: 'family',
          family: family,
          families: [family],
          name: family + ' seat'
        };
      });
    for (var i = 1; i <= total - GOVERNMENT_FAMILIES.length; i++) {
      seats.push({
        id: 'seat-island-' + i,
        kind: 'island',
        family: null,
        families: GOVERNMENT_FAMILIES.slice(),
        name: 'Island-wide seat ' + i
      });
    }
    return seats;
  }

  /* Which personality families can vote for a seat, in family
     order. A stored families list is cleaned to real families;
     an older family seat becomes that one family and an older
     island-wide seat becomes all four. Anything unreadable is
     all four, voted on by everyone, and the list is never
     empty, so a seat always has an electorate. */
  function governmentSeatFamilies(seat) {
    if (seat && Array.isArray(seat.families)) {
      var selected = GOVERNMENT_FAMILIES.filter(function (family) {
        return seat.families.indexOf(family) !== -1;
      });
      if (selected.length > 0) return selected;
    }
    if (seat && seat.kind === 'family' &&
        GOVERNMENT_FAMILIES.indexOf(seat.family) !== -1) {
      return [seat.family];
    }
    return GOVERNMENT_FAMILIES.slice();
  }

  /* A list of families in plain words: Confident, Confident
     and Energetic, or Confident, Energetic and Easy-going. */
  function governmentFamilyListLabel(families) {
    var list = (families || []).slice();
    if (list.length <= 1) return list[0] || '';
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  /* The default name for each seat in a list, in seat order,
     from who can vote for it. One family gives Confident seat,
     a combination gives Confident and Energetic seat, and all
     four gives Island-wide seat, numbered from 1 as island-wide
     seats have always been. The first seat with a given
     selection keeps the plain name and extra seats with the
     same selection are numbered from 2, so duplicate selections
     never share a default name and the first seat keeps its
     name when a duplicate appears. */
  function governmentSeatDefaultNames(seats) {
    var seen = {};
    return (seats || []).map(function (seat) {
      var families = governmentSeatFamilies(seat);
      var key = families.join('|');
      seen[key] = (seen[key] || 0) + 1;
      if (families.length === GOVERNMENT_FAMILIES.length) {
        return 'Island-wide seat ' + seen[key];
      }
      var base = governmentFamilyListLabel(families) + ' seat';
      return seen[key] === 1 ? base : base + ' ' + seen[key];
    });
  }

  /* The name shown for a seat in Manage government and History.
     A seat can be renamed there after counting, which sets
     displayName; the counted name stays in name for result
     reports. Before any rename the two are the same. */
  function seatDisplayName(seat) {
    if (!seat) return '';
    var display = typeof seat.displayName === 'string' ? seat.displayName.trim() : '';
    if (display) return display;
    return typeof seat.name === 'string' ? seat.name.trim() : '';
  }

  /* Who votes for a seat: islanders whose personality family
     is selected for it. All four families selected is the
     island-wide seat, so every islander votes. */
  function seatElectorate(seat, islanders) {
    var all = islanders || [];
    var families = governmentSeatFamilies(seat);
    if (families.length === GOVERNMENT_FAMILIES.length) return all.slice();
    return all.filter(function (islander) {
      return families.indexOf(islander.family) !== -1;
    });
  }

  /* Seats needed to govern: more than half. */
  function majoritySeats(totalSeats) {
    if (typeof totalSeats !== 'number' || !isFinite(totalSeats) || totalSeats <= 0) return 0;
    return Math.floor(totalSeats / 2) + 1;
  }

  /* The tally identity of a seat candidate. A party candidate
     counts for their party, kept as partyKey so the tally still
     holds together if the party record is later deleted. An
     independent is a single-person party, keyed by the person. */
  function governmentPartyKey(candidate) {
    if (!candidate) return '';
    if (typeof candidate.partyKey === 'string' && candidate.partyKey) return candidate.partyKey;
    if (candidate.partyId) return candidate.partyId;
    return 'independent:' + (candidate.candidateId || candidate.id || '');
  }

  function seatCandidateIds(seat) {
    return ((seat && seat.candidates) || []).map(function (candidate) {
      return candidate.candidateId;
    }).filter(function (id) { return !!id; });
  }

  /* People standing in more than one seat of the same government
     election. One person, one seat. Returns the candidate ids
     that appear twice or more. */
  function governmentCandidateConflicts(seats) {
    var seen = {};
    var conflicts = [];
    (seats || []).forEach(function (seat) {
      seatCandidateIds(seat).forEach(function (id) {
        if (seen[id] && conflicts.indexOf(id) === -1) conflicts.push(id);
        seen[id] = true;
      });
    });
    return conflicts;
  }

  /* Auto-nomination from party rankings. Each party contests as
     many seats as it has ranked members, up to the number of
     seats. Members are assigned to seats to maximise matches
     between a member's personality family and the families
     selected for a seat.
     The leader stands whenever the party contests a seat and is
     placed in their family seat where that fits the best
     assignment. Remaining ties prefer higher-ranked members
     standing, then higher-ranked members in matching seats,
     then earlier seats with higher-ranked members in them.
     Island-wide seats have no family match, so they take the
     highest-ranked members left by that ordering. Nobody is
     nominated twice: a member already standing for another
     party is skipped, which can only happen in a hand-edited
     save, since a person can only be in one party. islanders
     supplies each member's family; without it, ranking and
     seat order decide. seats is the election's seat list, so
     duplicate family seats and island-wide seats are matched as
     set up; a plain seat count is also accepted and uses the
     default definitions for that size. Returns one entry per
     seat, in seat order, each a list of
     { partyId, candidateId, rank }. */
  function governmentAutoNominations(parties, seats, islanders) {
    var definitions = Array.isArray(seats)
      ? seats.slice(0, GOVERNMENT_MAX_SEATS).map(function (seat, index) {
          return {
            id: seat && typeof seat.id === 'string' && seat.id
              ? seat.id : 'seat-' + (index + 1),
            families: governmentSeatFamilies(seat)
          };
        })
      : governmentSeatDefinitions(seats);
    var bySeat = definitions.map(function () { return []; });
    var standing = {};
    var familyById = {};
    (islanders || []).forEach(function (islander) {
      if (islander && islander.id) {
        familyById[islander.id] = islander.family || TYPE_TO_FAMILY[islander.type] || null;
      }
    });

    function bitCount(mask) {
      var count = 0;
      while (mask) {
        count += mask & 1;
        mask >>= 1;
      }
      return count;
    }

    /* A member matches a seat when their family is selected for
       it and the seat is narrower than the whole island. An
       island-wide seat matches nobody in particular, as before,
       so it takes the highest-ranked members left. */
    function seatMatchesFamily(definition, family) {
      return definition.families.length < GOVERNMENT_FAMILIES.length &&
        definition.families.indexOf(family) !== -1;
    }

    /* Compare two partial assignments for one party after the
       same ranked members have been considered. Positive means
       the first is better. */
    function compareAssignments(a, b, considered) {
      if (a.matches !== b.matches) return a.matches - b.matches;
      for (var i = 0; i < considered; i++) {
        var aIn = a.included.indexOf(i) !== -1;
        var bIn = b.included.indexOf(i) !== -1;
        if (aIn !== bIn) return aIn ? 1 : -1;
      }
      for (var rankIndex = 0; rankIndex < considered; rankIndex++) {
        var aMatched = a.assignment.some(function (entry, seatIndex) {
          return entry && entry.rankIndex === rankIndex &&
            seatMatchesFamily(definitions[seatIndex], entry.family);
        });
        var bMatched = b.assignment.some(function (entry, seatIndex) {
          return entry && entry.rankIndex === rankIndex &&
            seatMatchesFamily(definitions[seatIndex], entry.family);
        });
        if (aMatched !== bMatched) return aMatched ? 1 : -1;
      }
      /* Then narrower electorates: a member who matches a seat
         voted on by fewer families is preferred there over a
         broader seat, once who stands and who matches is
         settled. */
      if (a.specificity !== b.specificity) return a.specificity - b.specificity;
      for (var seatIndex = 0; seatIndex < definitions.length; seatIndex++) {
        var aEntry = a.assignment[seatIndex];
        var bEntry = b.assignment[seatIndex];
        if (!!aEntry !== !!bEntry) return aEntry ? 1 : -1;
        if (aEntry && bEntry && aEntry.rankIndex !== bEntry.rankIndex) {
          return bEntry.rankIndex - aEntry.rankIndex;
        }
      }
      return 0;
    }

    /* Exact small search: seats are at most seven, so a mask of
       filled seats is the state while ranked members are
       considered in order. This finds the best assignment
       without trying every combination of a large party. */
    function bestAssignment(party, entries) {
      var target = Math.min(entries.length, definitions.length);
      if (target === 0) return null;
      var dp = new Array(1 << definitions.length).fill(null);
      dp[0] = {
        matches: 0,
        specificity: 0,
        included: [],
        assignment: definitions.map(function () { return null; })
      };
      entries.forEach(function (entry, entryIndex) {
        var next = dp.slice();
        if (entry.candidateId === party.leaderId) {
          next = new Array(dp.length).fill(null);
        }
        dp.forEach(function (state, mask) {
          if (!state || bitCount(mask) >= target) return;
          definitions.forEach(function (definition, seatIndex) {
            if (mask & (1 << seatIndex)) return;
            var assignment = state.assignment.slice();
            assignment[seatIndex] = entry;
            var matched = seatMatchesFamily(definition, entry.family);
            var candidate = {
              matches: state.matches + (matched ? 1 : 0),
              specificity: state.specificity +
                (matched ? GOVERNMENT_FAMILIES.length - definition.families.length : 0),
              included: state.included.concat(entryIndex),
              assignment: assignment
            };
            var nextMask = mask | (1 << seatIndex);
            if (!next[nextMask] ||
                compareAssignments(candidate, next[nextMask], entryIndex + 1) > 0) {
              next[nextMask] = candidate;
            }
          });
        });
        dp = next;
      });
      var best = null;
      dp.forEach(function (state, mask) {
        if (!state || bitCount(mask) !== target) return;
        if (!best || compareAssignments(state, best, entries.length) > 0) best = state;
      });
      return best;
    }

    (parties || []).forEach(function (party) {
      if (!party || !party.id) return;
      var entries = rankedMemberIds(party.memberIds, party.leaderId)
        .map(function (candidateId, rankIndex) {
          return {
            candidateId: candidateId,
            rank: rankIndex + 1,
            rankIndex: rankIndex,
            family: familyById[candidateId] || null
          };
        })
        .filter(function (entry) { return !standing[entry.candidateId]; });
      var best = bestAssignment(party, entries);
      if (!best) return;
      best.assignment.forEach(function (entry, seatIndex) {
        if (!entry) return;
        standing[entry.candidateId] = true;
        bySeat[seatIndex].push({
          partyId: party.id,
          candidateId: entry.candidateId,
          rank: entry.rank
        });
      });
    });
    return definitions.map(function (definition, index) {
      return { seatId: definition.id, nominations: bySeat[index] };
    });
  }

  /* The seat tally after counting: how many seats each party (or
     independent) won, who won them, and how many seats a
     government needs. Only counted seats with a winner add to
     the tally. Party details come from the winning candidate's
     snapshot, so the tally reads correctly even if the party
     record has changed or gone. */
  function governmentSeatTally(seats) {
    var list = seats || [];
    var byParty = {};
    var order = [];
    var countedSeats = 0;
    list.forEach(function (seat) {
      if (!seat || !seat.winnerId) return;
      var winner = null;
      (seat.candidates || []).forEach(function (candidate) {
        if (candidate.candidateId === seat.winnerId) winner = candidate;
      });
      if (!winner) return;
      countedSeats += 1;
      var key = governmentPartyKey(winner);
      if (!byParty[key]) {
        byParty[key] = {
          key: key,
          partyId: winner.partyId || '',
          name: winner.partyName || winner.candidateName || 'Independent',
          colour: winner.colour || '',
          logoId: typeof winner.logoId === 'number' ? winner.logoId : null,
          isIndependent: !winner.partyKey || winner.partyKey.indexOf('independent:') === 0,
          seats: 0,
          winnerIds: [],
          seatIds: []
        };
        order.push(key);
      }
      byParty[key].seats += 1;
      byParty[key].winnerIds.push(seat.winnerId);
      byParty[key].seatIds.push(seat.id);
    });
    var parties = order.map(function (key) { return byParty[key]; });
    parties.sort(function (a, b) {
      if (b.seats !== a.seats) return b.seats - a.seats;
      return a.name.localeCompare(b.name);
    });
    return {
      totalSeats: list.length,
      countedSeats: countedSeats,
      majority: majoritySeats(list.length),
      byParty: byParty,
      parties: parties
    };
  }

  function coalitionSeatCount(tally, partyKeys) {
    if (!tally || !tally.byParty) return 0;
    var total = 0;
    var seen = {};
    (partyKeys || []).forEach(function (key) {
      if (seen[key]) return;
      seen[key] = true;
      if (tally.byParty[key]) total += tally.byParty[key].seats;
    });
    return total;
  }

  /* Who could lead a government made of the given parties: the
     seat winners from those parties, party leaders first. The
     leader of the government must have won a seat. */
  function governmentLeaderOptions(seats, partyKeys) {
    var wanted = {};
    (partyKeys || []).forEach(function (key) { wanted[key] = true; });
    var options = [];
    (seats || []).forEach(function (seat) {
      if (!seat || !seat.winnerId) return;
      (seat.candidates || []).forEach(function (candidate) {
        if (candidate.candidateId !== seat.winnerId) return;
        var key = governmentPartyKey(candidate);
        if (!wanted[key]) return;
        options.push({
          candidateId: candidate.candidateId,
          candidateName: candidate.candidateName || '',
          partyKey: key,
          partyName: candidate.partyName || 'Independent',
          colour: candidate.colour || '',
          logoId: typeof candidate.logoId === 'number' ? candidate.logoId : null,
          isLeader: !!candidate.leaderId && candidate.leaderId === candidate.candidateId,
          seatId: seat.id,
          seatName: seat.name
        });
      });
    });
    options.sort(function (a, b) {
      if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
      return a.candidateName.localeCompare(b.candidateName);
    });
    return options;
  }

  /* Check a proposed government: every seat counted, the
     parties together reach a majority (no minority government)
     and a leader is chosen. The leader must have won a seat
     for one of those parties. opts.allowLeaderless is only
     for reading a government formed before a leader was
     required, so it still loads and a leader can be appointed.
     Returns the seat count and plain-language reasons when it
     cannot form. */
  function validateFormation(seats, partyKeys, leaderId, opts) {
    var tally = governmentSeatTally(seats);
    var keys = [];
    (partyKeys || []).forEach(function (key) {
      if (typeof key === 'string' && key && keys.indexOf(key) === -1) keys.push(key);
    });
    var errors = [];
    if (tally.countedSeats < tally.totalSeats) {
      errors.push('Every seat must be counted before a government can form.');
    }
    if (keys.length === 0) {
      errors.push('Choose at least one party to form the government.');
    }
    keys.forEach(function (key) {
      if (!tally.byParty[key]) errors.push('A chosen party won no seats, so it cannot be in the government.');
    });
    var seatsHeld = coalitionSeatCount(tally, keys);
    if (keys.length > 0 && seatsHeld < tally.majority) {
      errors.push('That adds up to ' + seatsHeld + ' of ' + tally.totalSeats +
        ' seats. A government needs at least ' + tally.majority + ' seats, more than half.');
    }
    var options = governmentLeaderOptions(seats, keys);
    var leader = null;
    options.forEach(function (option) {
      if (option.candidateId === leaderId) leader = option;
    });
    if (!leaderId && !(opts && opts.allowLeaderless)) {
      errors.push('Choose a leader. A government must have one.');
    } else if (leaderId && !leader) {
      errors.push('The leader must have won a seat for one of the governing parties.');
    }
    return {
      ok: errors.length === 0,
      errors: errors,
      seatsHeld: seatsHeld,
      majority: tally.majority,
      totalSeats: tally.totalSeats,
      partyKeys: keys,
      leader: leader,
      tally: tally
    };
  }

  /* How much a voter favours a candidate in one government seat.
     The usual score (ideology closeness to the party outlook, or
     the personal outlook for an independent, plus family
     affinity, appeal and jitter) with three seat bonuses: a
     family-seat bonus when the candidate belongs to the seat's
     family, a leader bonus for a party leader, and an
     incumbency bonus for the islander who currently holds this
     seat. Party swing is added by the caller through
     options.swing, as in a single-office election.
     candidate carries the snapshot fields (candidateId,
     candidateName, family, ideology, leaderId, leaderLikeability);
     voter is the
     islander record. options.incumbentId names the current
     holder of the seat, if any. */
  function scoreGovernmentCandidateForVoter(candidate, voter, seat, options) {
    options = options || {};
    var person = {
      id: candidate.candidateId || candidate.id,
      name: candidate.candidateName || candidate.name || '',
      family: candidate.family,
      ideology: candidate.ideology
    };
    var score = scoreCandidateForVoter(person, voter, {
      candidateIdeology: candidate.ideology,
      leaderLikeability: candidate.partyId ? candidate.leaderLikeability : null,
      candidateIsLeader: !!candidate.partyId && !!candidate.leaderId &&
        candidate.leaderId === person.id,
      randomFn: options.randomFn
    });
    var seatFamilies = governmentSeatFamilies(seat);
    if (seatFamilies.length < GOVERNMENT_FAMILIES.length &&
        seatFamilies.indexOf(candidate.family) !== -1) {
      score += GOVERNMENT_BONUSES.homeFamily;
    }
    if (candidate.leaderId && candidate.leaderId === person.id) {
      score += GOVERNMENT_BONUSES.leader;
    }
    if (options.incumbentId && options.incumbentId === person.id) {
      score += GOVERNMENT_BONUSES.incumbent;
    }
    if (typeof options.swing === 'number' && isFinite(options.swing)) {
      score += options.swing;
    }
    return score;
  }

  /* Order one voter's ballot for one seat. Party loyalty is
     absolute: a member ranks their own party's candidate in
     this seat first, and an independent ranks themself first.
     Everyone else is ordered by score, with extra seeded jitter
     in the lower preferences, exactly as in a single-office
     election. candidates are snapshot entries; options carries
     incumbentId and randomFn through to the scoring. Returns
     candidate ids, best first. */
  function orderGovernmentBallotForVoter(candidates, voter, seat, options) {
    options = options || {};
    var list = (candidates || []).filter(function (candidate) {
      return candidate && candidate.candidateId;
    });
    var own = null;
    list.forEach(function (candidate) {
      if (own) return;
      var members = candidate.memberIds || [];
      if (candidate.candidateId === voter.id && (!candidate.partyId || candidate.leaderId === voter.id)) {
        own = candidate;
      } else if (candidate.partyId && members.indexOf(voter.id) !== -1) {
        own = candidate;
      }
    });
    var swingByKey = {};
    if (own && own.swing) swingByKey = own.swing;
    var scoreByCandidate = {};
    list.forEach(function (candidate) {
      var swing = 0;
      if (own && own.partyId && candidate !== own) {
        var value = swingByKey[candidate.partyId || SWING_INDEPENDENTS_KEY];
        if (typeof value === 'number' && isFinite(value)) swing = value;
      }
      scoreByCandidate[candidate.candidateId] =
        scoreGovernmentCandidateForVoter(candidate, voter, seat, {
          incumbentId: options.incumbentId,
          randomFn: options.randomFn,
          swing: swing
        });
    });
    var people = list.map(function (candidate) {
      return {
        id: candidate.candidateId,
        name: candidate.candidateName || candidate.name || candidate.candidateId
      };
    });
    var ranked = orderBallotForVoter(people, own ? own.candidateId : null, function (person) {
      return scoreByCandidate[person.id];
    }, function (person) {
      return scoreByCandidate[person.id] + seededRandom(voter.name + '|low|' + person.name) * 2;
    });
    return ranked.map(function (person) { return person.id; });
  }

  /* ---------- Government lifecycle ----------
     A formed government stays in office until it is dissolved
     early or a newer government is formed, which supersedes it.
     A government must have a leader (the election's winner
     title, Prime Minister by default). The leader and each
     seat holder can be transferred within their party, or
     retired. Retiring is for the occupier, not the role, and
     is permanent for that government: a retired seat stays
     vacant until the next government election, while a
     government whose leader retired, or an older government
     formed before a leader was required, can appoint a member
     of a governing party so the government can carry on.
     Nothing here is stored beyond three record lists on state:
     governmentTransfers, governmentRetirements and
     dissolvedGovernments. Each record names the election and
     the formedAt of the government it belongs to, so records
     from a cleared or re-run government never attach to a new
     one. Terms are derived from the formation plus the records,
     the same way office terms are derived. */

  function governmentFormedAt(election) {
    var formation = election && election.formation;
    if (formation && typeof formation.formedAt === 'number' &&
        isFinite(formation.formedAt) && formation.formedAt > 0) {
      return formation.formedAt;
    }
    return election && typeof election.countedAt === 'number' ? election.countedAt : null;
  }

  function isFormedGovernment(election) {
    return !!election && election.kind === 'government' && !!election.countedAt &&
      !!election.formation && Array.isArray(election.formation.partyIds) &&
      election.formation.partyIds.length > 0;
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
    return title || 'Prime Minister';
  }

  /* Party snapshots for one government election, keyed by party
     key: the tally entry plus the winning candidate's member
     list and party leader, so transfer candidates can still be
     found after the party record is deleted. */
  function governmentPartySnapshots(election) {
    var tally = governmentSeatTally(election.seats);
    var byKey = {};
    tally.parties.forEach(function (party) {
      byKey[party.key] = {
        key: party.key,
        partyId: party.partyId,
        name: party.name,
        colour: party.colour,
        logoId: party.logoId,
        isIndependent: party.isIndependent,
        seats: party.seats,
        leaderId: '',
        memberIds: []
      };
    });
    (election.seats || []).forEach(function (seat) {
      (seat.candidates || []).forEach(function (candidate) {
        if (candidate.candidateId !== seat.winnerId) return;
        var snapshot = byKey[governmentPartyKey(candidate)];
        if (!snapshot) return;
        if (!snapshot.leaderId && candidate.leaderId) snapshot.leaderId = candidate.leaderId;
        (candidate.memberIds || []).forEach(function (id) {
          if (snapshot.memberIds.indexOf(id) === -1) snapshot.memberIds.push(id);
        });
      });
    });
    return { tally: tally, byKey: byKey };
  }

  function governmentPartySnapshotFor(snapshots, partyKey, fallbackName) {
    var snapshot = snapshots.byKey[partyKey];
    if (snapshot) return snapshot;
    var independent = typeof partyKey === 'string' && partyKey.indexOf('independent:') === 0;
    return {
      key: partyKey || '',
      partyId: independent ? '' : (partyKey || ''),
      name: fallbackName || (independent ? 'Independent' : 'Party'),
      colour: '',
      logoId: null,
      isIndependent: independent,
      seats: 0,
      leaderId: independent ? partyKey.slice('independent:'.length) : '',
      memberIds: independent ? [partyKey.slice('independent:'.length)] : []
    };
  }

  /* One government, with its leader and seat terms worked out.
     endInfo is { at, reason, supersededBy } when a dissolution
     or a newer government ended it, or null while it is the
     latest government and has not been dissolved. Events after
     the government ended are ignored, as they cannot have
     happened. */
  function deriveGovernment(state, election, endInfo) {
    var formation = election.formation;
    var formedAt = governmentFormedAt(election);
    var snapshots = governmentPartySnapshots(election);
    var tally = snapshots.tally;
    var governingKeys = [];
    formation.partyIds.forEach(function (key) {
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
        seatId: fields.seatId || null,
        seatName: fields.seatName || '',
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
        electionId: election.id,
        electionName: election.name
      };
    }

    var pmPartyKey = formation.primeMinisterPartyId || '';
    if (!pmPartyKey) {
      (election.seats || []).forEach(function (seat) {
        (seat.candidates || []).forEach(function (candidate) {
          if (candidate.candidateId === formation.primeMinisterId) {
            pmPartyKey = governmentPartyKey(candidate);
          }
        });
      });
    }
    var hasInitialLeader = typeof formation.primeMinisterId === 'string' &&
      !!formation.primeMinisterId;
    var primeMinister = {
      title: governmentLeaderTitle(election),
      terms: hasInitialLeader ? [makeTerm({
        termId: 'government-pm:' + election.id + ':' + formedAt,
        role: 'prime-minister',
        title: governmentLeaderTitle(election),
        holderId: formation.primeMinisterId,
        holderName: formation.primeMinisterName || '',
        partyKey: pmPartyKey,
        startedAt: formedAt
      })] : [],
      holder: null,
      lastHolder: null,
      vacant: !hasInitialLeader,
      vacantReason: hasInitialLeader ? null : 'no-leader',
      retirement: null
    };
    primeMinister.holder = primeMinister.terms[0] || null;
    primeMinister.lastHolder = primeMinister.terms[0] || null;

    var seats = (election.seats || []).map(function (seat) {
      var winner = null;
      (seat.candidates || []).forEach(function (candidate) {
        if (candidate.candidateId === seat.winnerId) winner = candidate;
      });
      var record = {
        seatId: seat.id,
        seatName: seatDisplayName(seat),
        kind: seat.kind,
        family: seat.family || null,
        families: governmentSeatFamilies(seat),
        winnerId: seat.winnerId || '',
        winnerName: seat.winnerName || (winner ? winner.candidateName : ''),
        terms: [],
        holder: null,
        lastHolder: null,
        vacant: false,
        vacantReason: null,
        retirement: null
      };
      if (seat.winnerId && winner) {
        var term = makeTerm({
          termId: 'government-seat:' + election.id + ':' + formedAt + ':' + seat.id,
          role: 'seat',
          seatId: seat.id,
          seatName: seatDisplayName(seat),
          holderId: seat.winnerId,
          holderName: record.winnerName,
          partyKey: governmentPartyKey(winner),
          partyName: winner.partyName,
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
    var seatById = {};
    seats.forEach(function (seat) { seatById[seat.seatId] = seat; });

    /* Who holds a seat right now, and who has retired from this
       government. A retired person cannot take another role in
       the same government, and nobody holds two seats. */
    var seatHolderIds = {};
    seats.forEach(function (seat) {
      if (seat.holder) seatHolderIds[seat.holder.holderId] = seat.seatId;
    });
    var retiredIds = {};

    /* Transfers and retirements in the order they happened.
       Within the same moment, a transfer is applied before a
       retirement (so the new holder can retire straight away)
       and an appointment after a retirement (it fills the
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
      if (record.role === 'prime-minister') return primeMinister;
      if (record.role === 'seat' && record.seatId) return seatById[record.seatId] || null;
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
        if (role !== primeMinister) delete seatHolderIds[active.holderId];
        return;
      }
      var toId = typeof record.toId === 'string' ? record.toId : '';
      if (!toId || retiredIds[toId]) return;
      if (event.type === 'appointment') {
        /* Only the leader role is filled by appointment, and
           only while it has no holder, whether it is an older
           government still to appoint one or the leader retired. */
        if (role !== primeMinister || role.holder) return;
        if (record.fromId && role.lastHolder && record.fromId !== role.lastHolder.holderId) return;
        var appointed = makeTerm({
          termId: 'government-transfer:' + record.id,
          role: 'prime-minister',
          title: primeMinister.title,
          holderId: toId,
          holderName: record.toName || '',
          partyKey: record.partyKey || '',
          startedAt: event.at,
          transferredFrom: record.fromName || (role.lastHolder ? role.lastHolder.holderName : ''),
          viaAppointment: true
        });
        role.terms.push(appointed);
        role.holder = appointed;
        role.lastHolder = appointed;
        role.vacant = false;
        role.vacantReason = null;
        role.retirement = null;
        return;
      }
      var current = role.holder;
      if (!current) return;
      if (record.fromId && record.fromId !== current.holderId) return;
      if (toId === current.holderId) return;
      if (role !== primeMinister && seatHolderIds[toId]) return;
      current.endAt = event.at;
      current.endReason = 'transferred';
      current.transferredTo = record.toName || '';
      var next = makeTerm({
        termId: 'government-transfer:' + record.id,
        role: current.role,
        seatId: current.seatId,
        seatName: current.seatName,
        title: current.title,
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
      if (role !== primeMinister) {
        delete seatHolderIds[current.holderId];
        seatHolderIds[toId] = role.seatId;
      }
    });

    /* The government ending ends every term still running. */
    if (endInfo) {
      [primeMinister].concat(seats).forEach(function (role) {
        if (role.holder && !role.holder.endReason) {
          role.holder.endAt = endInfo.at;
          role.holder.endReason = endInfo.reason;
        }
        role.holder = null;
        role.vacant = true;
        if (!role.vacantReason) role.vacantReason = endInfo.reason;
      });
    }

    var holders = {};
    var vacantSeats = 0;
    var governingSeatsFilled = 0;
    seats.forEach(function (seat) {
      if (seat.holder) {
        holders[seat.seatId] = seat.holder.holderId;
        if (governingKeys.indexOf(seat.holder.partyKey) !== -1) governingSeatsFilled += 1;
      } else {
        vacantSeats += 1;
      }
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
      seatsHeld: coalitionSeatCount(tally, governingKeys),
      seatsFilled: governingSeatsFilled,
      totalSeats: tally.totalSeats,
      majority: tally.majority,
      tally: tally,
      primeMinister: primeMinister,
      seats: seats,
      holders: holders,
      vacantSeats: vacantSeats,
      retiredIds: Object.keys(retiredIds),
      dissolved: !!endInfo && endInfo.reason === 'dissolved',
      dissolvedAt: endInfo && endInfo.reason === 'dissolved' ? endInfo.at : null,
      supersededBy: endInfo && endInfo.supersededBy ? endInfo.supersededBy : null,
      endAt: endInfo ? endInfo.at : null,
      endReason: endInfo ? endInfo.reason : null,
      isCurrent: !endInfo
    };
  }

  /* Every formed government, most recent first, with leader and
     seat terms. A government ends when it is dissolved or when
     a newer government is formed, whichever comes first. A
     counted election with no government formed yet ends
     nothing: the sitting government carries on. */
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
        endInfo = { at: dissolution.dissolvedAt, reason: 'dissolved', supersededBy: null };
      } else if (next) {
        endInfo = {
          at: next.formedAt,
          reason: 'superseded',
          supersededBy: {
            electionId: next.election.id,
            electionName: next.election.name,
            formedAt: next.formedAt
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
     current, and the government it replaced does not come back.
     holders maps each filled seat to its current holder, after
     transfers and retirements, for the incumbency bonus. */
  function currentGovernment(state, excludeElectionId) {
    var governments = buildGovernmentHistory(state, excludeElectionId);
    var latest = governments[0] || null;
    if (!latest || latest.endReason) return null;
    return latest;
  }

  /* The members of one party in a government, in ranking order:
     the current party record when it still exists, otherwise
     the snapshot taken at the election. An independent is a
     single-person party. */
  function governmentPartyMemberIds(state, government, partyKey) {
    if (!partyKey) return [];
    if (partyKey.indexOf('independent:') === 0) {
      return [partyKey.slice('independent:'.length)];
    }
    var record = findById(state.parties || [], partyKey);
    if (record && Array.isArray(record.memberIds) && record.memberIds.length) {
      return rankedMemberIds(record.memberIds, record.leaderId);
    }
    var snapshot = null;
    government.governingParties.forEach(function (party) {
      if (party.key === partyKey) snapshot = party;
    });
    if (!snapshot) {
      government.seats.forEach(function (seat) {
        seat.terms.forEach(function (term) {
          if (term.partyKey === partyKey) snapshot = term.party;
        });
      });
    }
    return snapshot ? snapshot.memberIds.slice() : [];
  }

  /* Who a government role can pass to. The leader passes within
     their own party; a leaderless government appoints from
     any governing party; a seat passes within the holder's
     party to someone who does not already hold a seat. An
     independent has nobody to pass to. Anyone who retired
     from this government is out, and only current islanders
     can take a role. Returns islander records. */
  function governmentTransferCandidates(state, government, role, seatId) {
    if (!government || government.endReason) return [];
    var retired = {};
    government.retiredIds.forEach(function (id) { retired[id] = true; });
    var seatHolderIds = {};
    government.seats.forEach(function (seat) {
      if (seat.holder) seatHolderIds[seat.holder.holderId] = true;
    });
    var partyKeys = [];
    var excludeIds = {};
    var excludeSeatHolders = false;
    if (role === 'prime-minister') {
      var pm = government.primeMinister;
      if (pm.holder) {
        if (pm.holder.party.isIndependent) return [];
        partyKeys = [pm.holder.partyKey];
        excludeIds[pm.holder.holderId] = true;
      } else {
        partyKeys = government.governingPartyKeys.slice();
      }
    } else {
      var seat = null;
      government.seats.forEach(function (entry) {
        if (entry.seatId === seatId) seat = entry;
      });
      if (!seat || !seat.holder || seat.holder.party.isIndependent) return [];
      partyKeys = [seat.holder.partyKey];
      excludeIds[seat.holder.holderId] = true;
      excludeSeatHolders = true;
    }
    var candidates = [];
    var seen = {};
    partyKeys.forEach(function (partyKey) {
      governmentPartyMemberIds(state, government, partyKey).forEach(function (id) {
        if (!id || seen[id] || excludeIds[id] || retired[id]) return;
        if (excludeSeatHolders && seatHolderIds[id]) return;
        var person = findById(state.islanders || [], id);
        if (!person) return;
        seen[id] = true;
        candidates.push(person);
      });
    });
    return candidates;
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
      return election.kind !== 'government' && election.countedAt && election.winnerName &&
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
      return e.kind !== 'government' && e.countedAt && e.winnerName && titleKeyOf(e.winnerTitle) === titleKey;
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
      /* A government election is not an office. Its leader title
         belongs to the government, so it never becomes an office
         card, a history wing or a current leader here. */
      if (election.kind === 'government') return;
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
    var counted = state.elections.filter(function (e) { return e.kind !== 'government' && e.countedAt && e.winnerName; });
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
    var counted = state.elections.filter(function (e) { return e.kind !== 'government' && e.countedAt && e.winnerName; });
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
    tallyReferendumVotes: tallyReferendumVotes,
    referendumOutcome: referendumOutcome,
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
    GOVERNMENT_FAMILIES: GOVERNMENT_FAMILIES,
    GOVERNMENT_MIN_SEATS: GOVERNMENT_MIN_SEATS,
    GOVERNMENT_MAX_SEATS: GOVERNMENT_MAX_SEATS,
    GOVERNMENT_BONUSES: GOVERNMENT_BONUSES,
    normaliseSeatCount: normaliseSeatCount,
    governmentSeatDefinitions: governmentSeatDefinitions,
    governmentSeatFamilies: governmentSeatFamilies,
    governmentFamilyListLabel: governmentFamilyListLabel,
    governmentSeatDefaultNames: governmentSeatDefaultNames,
    seatDisplayName: seatDisplayName,
    seatElectorate: seatElectorate,
    majoritySeats: majoritySeats,
    governmentPartyKey: governmentPartyKey,
    seatCandidateIds: seatCandidateIds,
    governmentCandidateConflicts: governmentCandidateConflicts,
    governmentAutoNominations: governmentAutoNominations,
    governmentSeatTally: governmentSeatTally,
    coalitionSeatCount: coalitionSeatCount,
    governmentLeaderOptions: governmentLeaderOptions,
    validateFormation: validateFormation,
    scoreGovernmentCandidateForVoter: scoreGovernmentCandidateForVoter,
    orderGovernmentBallotForVoter: orderGovernmentBallotForVoter,
    governmentFormedAt: governmentFormedAt,
    isFormedGovernment: isFormedGovernment,
    buildGovernmentHistory: buildGovernmentHistory,
    currentGovernment: currentGovernment,
    governmentPartyMemberIds: governmentPartyMemberIds,
    governmentTransferCandidates: governmentTransferCandidates,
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
