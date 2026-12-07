/* Tomodachi Life: The Political Life
   Static, client-side only. Data is saved in localStorage under 'tlpl-v1'.
   Australian English throughout. No emojis as UI icons.
*/
(function () {
  'use strict';

  var STORAGE_KEY = 'tlpl-v1';

  var PERSONALITIES = {
    'Easy-going': ['Softie', 'Optimist', 'Carer', 'Dreamer'],
    'Energetic': ['Charmer', 'Adventurer', 'Bubbly', 'Hot-Blooded'],
    'Confident': ['Busy Bee', 'Leader', 'Individualist', 'Headstrong'],
    'Reserved': ['Patient', 'Perfectionist', 'Introvert', 'Thinker']
  };

  var FAMILIES = Object.keys(PERSONALITIES);

  // House rule for auto-fill, not a game rule. Neighbouring families first.
  var FAMILY_PRIORITY = {
    'Easy-going': ['Easy-going', 'Energetic', 'Confident', 'Reserved'],
    'Energetic': ['Energetic', 'Confident', 'Easy-going', 'Reserved'],
    'Confident': ['Confident', 'Energetic', 'Reserved', 'Easy-going'],
    'Reserved': ['Reserved', 'Confident', 'Easy-going', 'Energetic']
  };

  var PRESET_SLIDERS = {
    'Leader': [8, 8, 4, 4],
    'Charmer': [5, 5, 8, 8],
    'Carer': [1, 1, 5, 5],
    'Thinker': [4, 4, 1, 1]
  };

  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];

  var FAMILY_ICONS = { 'Easy-going': 'sun', 'Energetic': 'zap', 'Confident': 'crown', 'Reserved': 'book' };
  var FAMILY_TAG_CLASS = { 'Easy-going': 'tag-easygoing', 'Energetic': 'tag-energetic', 'Confident': 'tag-confident', 'Reserved': 'tag-reserved' };
  function icon(name, cls) { return '<svg class="icon' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#icon-' + name + '"></use></svg>'; }
  function familyIcon(family) { return icon(FAMILY_ICONS[family] || 'users', 'icon-small'); }
  function winnerTitle() { var t = (state && state.winnerTitle ? String(state.winnerTitle).trim() : ''); return t || 'Mayor'; }

  /* Hand-coded SVG Mii-style faces. No photos, no AI images, no Nintendo art.
     Skin, hair style and hair colour vary deterministically by name. */
  var MII_SKINS = ['#ffd9b3', '#f2c89b', '#e8b88a', '#ffe0c2'];
  var MII_HAIRS = ['#1c1c1c', '#7c3aed', '#92400e', '#0f766e', '#b3261e', '#d97706'];
  function miiFaceSVG(m, size) {
    var name = (m && m.name) || '?';
    var seed = 0; for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) >>> 0;
    var skin = MII_SKINS[seed % MII_SKINS.length];
    var hair = MII_HAIRS[(seed >> 3) % MII_HAIRS.length];
    var style = seed % 4;
    var hairPath = '';
    if (style === 0) hairPath = '<path d="M14 34a26 26 0 0 1 52-4l-5 3a20 20 0 0 0-42 3z" fill="' + hair + '"/>';
    else if (style === 1) hairPath = '<path d="M12 36q4-28 28-26t28 24l-8 2q-4-16-20-16t-20 14z" fill="' + hair + '"/>';
    else if (style === 2) hairPath = '<path d="M18 30l6-14 6 10 8-12 8 12 6-8 4 14a24 24 0 0 0-38-2z" fill="' + hair + '"/>';
    else hairPath = '<circle cx="28" cy="22" r="9" fill="' + hair + '"/><circle cx="52" cy="18" r="10" fill="' + hair + '"/><circle cx="70" cy="26" r="8" fill="' + hair + '"/>';
    return '<svg class="mii-svg mii-svg-' + (size || 'large') + '" viewBox="0 0 80 80" role="img" aria-label="Drawn face of ' + escapeHtml(name) + '">' +
      '<circle cx="40" cy="42" r="30" fill="' + skin + '" stroke="#1c1c1c" stroke-width="3"/>' + hairPath +
      '<circle cx="30" cy="42" r="3" fill="#1c1c1c"/><circle cx="50" cy="42" r="3" fill="#1c1c1c"/>' +
      '<path d="M30 56q10 8 20 0" fill="none" stroke="#1c1c1c" stroke-width="3" stroke-linecap="round"/></svg>';
  }
  function trophySVG() {
    return '<svg class="trophy-svg" viewBox="0 0 200 160" role="img" aria-label="A trophy and a ballot box">' +
      '<g stroke="#1c1c1c" stroke-width="4" stroke-linejoin="round" fill="none">' +
      '<path d="M70 20h60v38a30 30 0 0 1-60 0V20z" fill="#ffd94d"/>' +
      '<path d="M70 30H48a12 12 0 0 0 12 24h10M130 30h22a12 12 0 0 1-12 24h-10"/>' +
      '<path d="M100 88v18M78 128h44M88 106h24" stroke-width="5"/>' +
      '<path d="m88 42 4 8 9 1-6 6 2 9-9-5-9 5 2-9-6-6 9-1 4-8z" fill="#ff8c1a" stroke="none"/>' +
      '<rect x="128" y="96" width="56" height="40" rx="6" fill="#ffffff"/><rect x="122" y="88" width="68" height="12" rx="4" fill="#0f766e"/>' +
      '<path d="m140 120 6 6 12-12" stroke="#2e7d32" stroke-width="5" stroke-linecap="round"/></g></svg>';
  }

  var NEWS_HEADLINES = [
    'Warm Fuzzies as a Clean Energy Source?',
    'Islanders Debate the Best Pizza Topping',
    'A Mii-Sized Cloud Spotted Over the Island',
    'New Bench Installed, Locals Delighted',
    'Treasure Meteor Shower Expected Tonight',
    'Who Makes the Best Cup of Tea on the Island?',
    'Island Cat Convention Grows in Popularity',
    'Local Mii Forgets a Word, Island Laughs Kindly'
  ];

  /* ---------- Pure preferential count logic (also tested in Node) ---------- */
  /* Tie rule, following the Victorian Electoral Commission approach:
     when candidates tie for last, first look back through earlier rounds:
     the tied candidate who had the fewest votes in the most recent earlier
     round drops out, then the round before that, back to Round 1. Only if
     they are still tied on every earlier round do we ask the user to choose
     (standing in for the returning officer), or let them decide by lot.
     The VEC also does a full distribution to the last 2 candidates in every
     seat, even when one candidate already has more than half the votes, so
     this count always finishes with a final head-to-head table too. */
  function lookBackLoser(tied, rounds) {
    for (var r = rounds.length - 1; r >= 0; r--) {
      var counts = rounds[r].counts;
      var min = Math.min.apply(null, tied.map(function (id) { return counts[id] || 0; }));
      var losers = tied.filter(function (id) { return (counts[id] || 0) === min; });
      if (losers.length === 1) return losers[0];
    }
    return null;
  }

  function normaliseTieBreak(tb) {
    if (!tb) return null;
    if (typeof tb === 'string') return { eliminate: tb, winner: null };
    if (typeof tb === 'object') return { eliminate: tb.eliminate || null, winner: tb.winner || null };
    return null;
  }

  function countPreferential(ballots, candidateIds, tieBreaks) {
    tieBreaks = tieBreaks || {};
    var remaining = candidateIds.slice();
    var rounds = [];
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); });

    if (formal.length === 0) {
      return { status: 'no-ballots', rounds: [], formal: 0, informal: ballots.length, winner: null, tie: null, tcp: null };
    }

    var majorityWinner = null;
    while (remaining.length > 0) {
      var counts = {};
      remaining.forEach(function (id) { counts[id] = 0; });
      formal.forEach(function (ballot) {
        for (var i = 0; i < ballot.length; i++) {
          if (remaining.indexOf(ballot[i]) !== -1) { counts[ballot[i]] += 1; break; }
        }
      });
      var total = formal.length;
      var round = {
        round: rounds.length + 1,
        counts: counts,
        total: total,
        remaining: remaining.slice(),
        eliminated: null,
        eliminatedBy: null,
        winner: null,
        majority: null
      };

      // Majority: more than 50% of formal votes. Record it, but do NOT stop:
      // like the VEC, keep distributing to the final 2 so the final
      // head-to-head is always shown.
      var winnerId = null;
      remaining.forEach(function (id) {
        if (counts[id] > total / 2) winnerId = id;
      });
      if (winnerId && !majorityWinner) { majorityWinner = winnerId; round.majority = winnerId; }

      if (remaining.length === 1) {
        round.winner = remaining[0];
        rounds.push(round);
        var sole = majorityWinner || remaining[0];
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: sole, tie: null, tcp: null };
      }

      // Final 2: the head-to-head round.
      if (remaining.length === 2) {
        var a = remaining[0], b = remaining[1];
        if (counts[a] === counts[b]) {
          var loser = lookBackLoser([a, b], rounds);
          if (loser) {
            var tcpWinner = loser === a ? b : a;
            round.eliminated = loser;
            round.eliminatedBy = 'lookback';
            round.winner = majorityWinner || tcpWinner;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          var tb = normaliseTieBreak(tieBreaks[String(round.round)]);
          if (tb && tb.winner && (tb.winner === a || tb.winner === b)) {
            round.winner = tb.winner;
            round.eliminated = tb.winner === a ? b : a;
            round.eliminatedBy = 'choice';
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: tb.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          if (tb && tb.eliminate && (tb.eliminate === a || tb.eliminate === b)) {
            var other = tb.eliminate === a ? b : a;
            round.eliminated = tb.eliminate;
            round.eliminatedBy = 'choice';
            round.winner = majorityWinner || other;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
          }
          // Still tied on every earlier round: show this round, then pause.
          round.tie = [a, b];
          rounds.push(round);
          return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tie: { round: round.round, candidates: [a, b], counts: counts, final: true } };
        }
        var tcpW = counts[a] > counts[b] ? a : b;
        round.winner = majorityWinner || tcpW;
        rounds.push(round);
        return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tie: null, tcp: { candidates: [a, b], counts: counts } };
      }

      // More than 2 left: eliminate the lowest.
      var min = Math.min.apply(null, remaining.map(function (id) { return counts[id]; }));
      var lowest = remaining.filter(function (id) { return counts[id] === min; });
      var toEliminate = null;
      var elimBy = null;
      if (lowest.length === 1) {
        toEliminate = lowest[0];
      } else {
        var lb = lookBackLoser(lowest, rounds);
        if (lb) { toEliminate = lb; elimBy = 'lookback'; }
        else {
          var tb2 = normaliseTieBreak(tieBreaks[String(round.round)]);
          if (tb2 && tb2.eliminate && lowest.indexOf(tb2.eliminate) !== -1) { toEliminate = tb2.eliminate; elimBy = 'choice'; }
          else {
            round.tie = lowest.slice();
            rounds.push(round);
            return { status: 'tie', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: null, tie: { round: round.round, candidates: lowest, counts: counts, final: false } };
          }
        }
      }
      round.eliminated = toEliminate;
      round.eliminatedBy = elimBy;
      rounds.push(round);
      remaining = remaining.filter(function (id) { return id !== toEliminate; });
    }
    return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: majorityWinner, tie: null, tcp: null };
  }

  /* TomodachiShare links (item 11). No public API, no direct Mii transfer:
     a page link is a recreation guide, so the site cannot pull a design or
     picture from it. A direct picture link can be shown as the Mii's photo. */
  function isTomodachiShareUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try { return /(^|\.)tomodachishare\.com$/i.test(new URL(url).hostname); } catch (e) { return false; }
  }
  function isShareImageUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /\.(png|jpe?g|webp)(\?|#|$)/i.test(url.trim());
  }
  function validShareUrl(url) {
    if (!url) return true;
    return /^https?:\/\//i.test(url.trim());
  }
  function miiPhotoHTML(m, size) {
    var name = (m && m.name) || '?';
    var url = (m && m.shareUrl) ? String(m.shareUrl).trim() : '';
    var face = miiFaceSVG(m, size);
    if (url && isShareImageUrl(url)) {
      return '<span class="mii-photo">' +
        '<img class="mii-img mii-img-' + (size || 'large') + '" src="' + escapeHtml(url) + '" alt="Photo of ' + escapeHtml(name) + ' from TomodachiShare" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">' +
        '<span class="mii-fallback" style="display:none">' + face + '</span></span>';
    }
    return face;
  }
  function shareLinkHTML(m) {
    var url = (m && m.shareUrl) ? String(m.shareUrl).trim() : '';
    if (!url) return '';
    return ' <a class="share-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + icon('globe', 'icon-small') + ' View on TomodachiShare</a>';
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

  // Expose for Node testing without breaking the browser.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { countPreferential: countPreferential, isFormalBallot: isFormalBallot, lookBackLoser: lookBackLoser, isTomodachiShareUrl: isTomodachiShareUrl, isShareImageUrl: isShareImageUrl, validShareUrl: validShareUrl };
  }

  /* ---------- State ---------- */
  function emptyState() {
    return {
      islandName: '',
      islanders: [],
      candidateIds: [],
      candidateCount: 4,
      winnerTitle: 'Mayor',
      parkedCandidateIds: [],
      parties: {},
      preferences: {},
      tieBreaks: {},
      lastCount: null
    };
  }

  // How many main candidates this election uses: 3 or 4.
  function electionSize() {
    return state.candidateCount === 3 ? 3 : 4;
  }

  function demoState() {
    var demo = emptyState();
    demo.islandName = 'Demo Island (DEMO)';
    var people = [
      ['Demo Maya', 'Confident', 'Leader', 12, 'DEMO candidate. Serious and organised.'],
      ['Demo Leo', 'Energetic', 'Charmer', 9, 'DEMO candidate. The fun one.'],
      ['Demo Ruby', 'Easy-going', 'Carer', 10, 'DEMO candidate. Looks after everyone.'],
      ['Demo Finn', 'Reserved', 'Thinker', 7, 'DEMO candidate. Quiet, full of ideas.'],
      ['Demo Sam', 'Easy-going', 'Dreamer', 5, 'DEMO voter.'],
      ['Demo Alex', 'Energetic', 'Bubbly', 6, 'DEMO voter.'],
      ['Demo Priya', 'Confident', 'Busy Bee', 8, 'DEMO voter.'],
      ['Demo Tom', 'Reserved', 'Introvert', 4, 'DEMO voter.'],
      ['Demo Jess', 'Easy-going', 'Optimist', 6, 'DEMO voter.'],
      ['Demo Max', 'Energetic', 'Adventurer', 3, 'DEMO voter.'],
      ['Demo Zoe', 'Confident', 'Headstrong', 5, 'DEMO voter.'],
      ['Demo Eli', 'Reserved', 'Patient', 4, 'DEMO voter.']
    ];
    people.forEach(function (p) {
      demo.islanders.push({ id: uid(), name: p[0], family: p[1], type: p[2], level: p[3], notes: p[4], isCandidate: false });
    });
    demo.candidateCount = 4;
    demo.parkedCandidateIds = [];
    demo.candidateIds = demo.islanders.slice(0, 4).map(function (m) { return m.id; });
    demo.islanders.forEach(function (m) { m.isCandidate = demo.candidateIds.indexOf(m.id) !== -1; });
    var partyData = [
      ['The Big Plans Party', '#0f766e', 'Let us build it properly.', 'Free community hall upgrades for everyone'],
      ['The Fun Party', '#ff6b5e', 'More fun, less fuss.', 'Free pizza for everyone on Fridays'],
      ['The Kind Island Party', '#fbbf24', 'Look after each other.', 'Free warm fuzzies for every neighbour'],
      ['The Quiet Ideas Party', '#7c5cbf', 'Think first, then act.', 'A new library corner in every home']
    ];
    demo.candidateIds.forEach(function (id, i) {
      demo.parties[id] = { name: partyData[i][0], colour: partyData[i][1], slogan: partyData[i][2], pledge: partyData[i][3] };
    });
    return demo;
  }

  var state = load();
  var editingId = null;
  var lastNewsText = '';

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.islanders)) return emptyState();
      parsed.candidateIds = parsed.candidateIds || [];
      // Migrate older saves: winnerTitle defaults to Mayor; source and
      // candidateMode were removed (they never affected the count).
      parsed.winnerTitle = parsed.winnerTitle && String(parsed.winnerTitle).trim() ? String(parsed.winnerTitle).trim().slice(0, 40) : 'Mayor';
      delete parsed.candidateMode;
      parsed.islanders.forEach(function (m) { delete m.source; });
      parsed.candidateCount = parsed.candidateCount === 3 ? 3 : 4;
      parsed.parkedCandidateIds = Array.isArray(parsed.parkedCandidateIds) ? parsed.parkedCandidateIds : [];
      parsed.candidateIds = parsed.candidateIds.slice(0, parsed.candidateCount);
      parsed.parties = parsed.parties || {};
      parsed.preferences = parsed.preferences || {};
      parsed.tieBreaks = parsed.tieBreaks || {};
      return parsed;
    } catch (e) { return emptyState(); }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or unavailable */ }
  }

  function uid() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function islanderById(id) {
    return state.islanders.find(function (m) { return m.id === id; });
  }

  function candidates() {
    return state.candidateIds.map(islanderById).filter(Boolean);
  }

  // Switch between 3 and 4 candidates. Going 4 to 3 parks the 4th
  // candidate (it is not deleted) so switching back restores it.
  // Going 3 to 4 restores a parked candidate, or leaves an empty slot.
  function setCandidateCount(newCount) {
    newCount = newCount === 3 ? 3 : 4;
    if (newCount === state.candidateCount) return;
    if (newCount === 3 && state.candidateIds.length > 3) {
      var parked = state.candidateIds[3];
      state.parkedCandidateIds = [parked].concat(state.parkedCandidateIds.filter(function (id) { return id !== parked; }));
      state.candidateIds = state.candidateIds.slice(0, 3);
    } else if (newCount === 4 && state.candidateIds.length < 4) {
      var restored = state.parkedCandidateIds.filter(function (id) { return islanderById(id) && state.candidateIds.indexOf(id) === -1; })[0];
      if (restored) {
        state.parkedCandidateIds = state.parkedCandidateIds.filter(function (id) { return id !== restored; });
        state.candidateIds.push(restored);
      }
    }
    state.candidateCount = newCount;
    state.islanders.forEach(function (m) { m.isCandidate = state.candidateIds.indexOf(m.id) !== -1; });
    state.preferences = {};
    state.tieBreaks = {};
    state.lastCount = null;
    save();
  }

  function partyFor(candidateId) {
    return state.parties[candidateId] || { name: '', colour: '#0f766e', slogan: '', pledge: '' };
  }

  function candidateLabel(id) {
    var m = islanderById(id);
    if (!m) return 'Unknown';
    var p = partyFor(id);
    return p.name ? m.name + ' (' + p.name + ')' : m.name;
  }

  /* ---------- Auto-fill preferences ---------- */
  function autoFillPreferences() {
    var cands = candidates();
    if (cands.length !== electionSize()) return false;
    state.islanders.forEach(function (voter) {
      var ranked = cands.slice();
      if (voter.isCandidate) {
        // Candidate first, then the rest by family priority.
        ranked.sort(function (a, b) {
          if (a.id === voter.id) return -1;
          if (b.id === voter.id) return 1;
          return compareCandidatesForVoter(a, b, voter);
        });
      } else {
        ranked.sort(function (a, b) { return compareCandidatesForVoter(a, b, voter); });
      }
      state.preferences[voter.id] = ranked.map(function (c) { return c.id; });
    });
    state.tieBreaks = {};
    save();
    return true;
  }

  function compareCandidatesForVoter(a, b, voter) {
    var prio = FAMILY_PRIORITY[voter.family] || FAMILIES;
    var pa = prio.indexOf(a.family);
    var pb = prio.indexOf(b.family);
    if (pa !== pb) return pa - pb;
    if (b.level !== a.level) return b.level - a.level;
    return a.name.localeCompare(b.name);
  }

  function ballotsFromState() {
    var ballots = [];
    var informal = 0;
    state.islanders.forEach(function (voter) {
      var pref = state.preferences[voter.id];
      if (isFormalBallot(pref, state.candidateIds)) ballots.push(pref.slice());
      else informal += 1;
    });
    return { ballots: ballots, informal: informal };
  }

  /* ---------- Rendering ---------- */
  var $ = function (id) { return document.getElementById(id); };

  function renderAll() {
    renderHeader();
    renderIslanders();
    renderCandidates();
    renderParties();
    renderVoters();
    updatePreferenceSummary();
  }

  function renderHeader() {
    $('islandNameDisplay').textContent = state.islandName || 'Unnamed Island';
    $('islanderCountDisplay').textContent = String(state.islanders.length);
    $('candidateCountDisplay').textContent = String(state.candidateIds.length);
    $('candidateTotalDisplay').textContent = String(electionSize());
    // Keep the settings radios in sync with state.
    document.querySelectorAll('input[name="candidateCount"]').forEach(function (r) { r.checked = Number(r.value) === electionSize(); });
    if ($('winnerTitle') && $('winnerTitle').value !== winnerTitle()) $('winnerTitle').value = winnerTitle();
    var parked = $('parkedNote');
    if (state.candidateCount === 3 && state.parkedCandidateIds.length > 0) {
      var parkedMii = islanderById(state.parkedCandidateIds[0]);
      parked.textContent = 'Parked, not deleted: ' + (parkedMii ? parkedMii.name : 'a candidate') + ' is sitting out while you run a 3-candidate race. Switch back to 4 candidates to restore them.';
    } else {
      parked.textContent = 'Switching to 3 parks the 4th candidate. It is not deleted.';
    }
    var intro = $('candidateIntro');
    if (intro) intro.textContent = 'Choose ' + electionSize() + ' islanders to run. For the fairest preferential race, pick one from each personality family.';
    var voterIntro = $('voterIntro');
    if (voterIntro) voterIntro.textContent = 'Every non-candidate islander is a voter. Candidates vote too, and they put themselves first. Each voter ranks all ' + electionSize() + ' parties from 1 to ' + electionSize() + '.';
    if ($('islandName').value !== state.islandName) $('islandName').value = state.islandName || '';
  }

  function renderIslanders() {
    var list = $('islanderList');
    list.innerHTML = '';
    $('islanderEmpty').hidden = state.islanders.length !== 0;
    state.islanders.forEach(function (m) {
      var div = document.createElement('div');
      div.className = 'islander-item';
      var isDemo = m.name.indexOf('Demo ') === 0;
      div.innerHTML =
        '<div class="islander-head">' + miiPhotoHTML(m, 'large') +
        '<div class="meta"><strong>' + escapeHtml(m.name) + '</strong>' + shareLinkHTML(m) +
        (isDemo ? ' <span class="tag tag-demo">DEMO</span>' : '') +
        (m.isCandidate ? ' <span class="tag">' + icon('vote', 'icon-small') + ' Candidate</span>' : '') +
        '</div></div>' +
        '<div class="islander-personality"><span class="tag ' + (FAMILY_TAG_CLASS[m.family] || '') + '">' + familyIcon(m.family) + ' ' + escapeHtml(m.family) + ' &middot; ' + escapeHtml(m.type) + '</span><span> &middot; Level ' + m.level + '</span></div>' +
        (m.notes ? '<p class="hint">' + escapeHtml(m.notes) + '</p>' : '') +
        '<div class="actions">' +
        '<button type="button" class="btn btn-secondary btn-small" data-edit="' + m.id + '">' + icon('edit', 'icon-small') + ' Edit</button>' +
        '<button type="button" class="btn btn-danger btn-small" data-delete="' + m.id + '">' + icon('trash', 'icon-small') + ' Delete</button>' +
        '</div>';
      list.appendChild(div);
    });
    list.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () { startEdit(btn.getAttribute('data-edit')); });
    });
    list.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteIslander(btn.getAttribute('data-delete')); });
    });
  }

  function startEdit(id) {
    var m = islanderById(id);
    if (!m) return;
    editingId = id;
    $('newName').value = m.name;
    $('newFamily').value = m.family;
    fillTypeOptions();
    $('newType').value = m.type;
    $('newLevel').value = m.level;
    $('newNotes').value = m.notes || '';
    $('newShareUrl').value = m.shareUrl || '';
    $('newName').focus();
    window.scrollTo({ top: $('addIslanderForm').offsetTop - 20, behavior: 'smooth' });
  }

  function deleteIslander(id) {
    var m = islanderById(id);
    if (!m) return;
    if (!window.confirm('Delete ' + m.name + '? This also removes them as a candidate or voter.')) return;
    state.islanders = state.islanders.filter(function (x) { return x.id !== id; });
    state.candidateIds = state.candidateIds.filter(function (x) { return x !== id; });
    state.parkedCandidateIds = state.parkedCandidateIds.filter(function (x) { return x !== id; });
    delete state.parties[id];
    delete state.preferences[id];
    state.tieBreaks = {};
    state.lastCount = null;
    save(); renderAll(); renderCountResults();
  }

  function renderCandidates() {
    var picker = $('candidatePicker');
    picker.innerHTML = '';
    var n = electionSize();
    for (var slot = 0; slot < n; slot++) {
      (function (slotIndex) {
        var row = document.createElement('div');
        row.className = 'candidate-row';
        var label = document.createElement('label');
        label.setAttribute('for', 'candidate-' + slotIndex);
        label.textContent = 'Candidate ' + (slotIndex + 1);
        var select = document.createElement('select');
        select.id = 'candidate-' + slotIndex;
        var empty = document.createElement('option');
        empty.value = '';
        empty.textContent = 'Choose an islander';
        select.appendChild(empty);
        state.islanders.forEach(function (m) {
          var opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = m.name + ' (Level ' + m.level + ')';
          if (state.candidateIds[slotIndex] === m.id) opt.selected = true;
          select.appendChild(opt);
        });
        select.addEventListener('change', function () {
          var val = select.value;
          // Prevent the same islander in two slots.
          state.candidateIds = state.candidateIds.filter(function (id, i) { return i !== slotIndex; });
          if (val) {
            state.candidateIds = state.candidateIds.filter(function (id) { return id !== val; });
            state.candidateIds[slotIndex] = val;
          }
          // Compact the list, keeping slot order.
          state.candidateIds = state.candidateIds.filter(Boolean);
          state.islanders.forEach(function (m) { m.isCandidate = state.candidateIds.indexOf(m.id) !== -1; });
          state.candidateIds.forEach(function (id, i) {
            if (!state.parties[id]) state.parties[id] = { name: '', colour: DEFAULT_PARTY_COLOURS[i % 4], slogan: '', pledge: '' };
          });
          state.tieBreaks = {};
          state.lastCount = null;
          save(); renderAll(); renderCountResults();
        });
        row.appendChild(label);
        row.appendChild(select);
        picker.appendChild(row);
      })(slot);
    }

    var cands = candidates();
    var warning = $('candidateWarning');
    if (cands.length === n) {
      var families = cands.map(function (c) { return c.family; });
      var unique = families.filter(function (f, i) { return families.indexOf(f) === i; });
      if (unique.length < n) {
        warning.hidden = false;
        warning.className = 'notice';
        warning.textContent = 'Warning: two or more candidates share the same personality family (' + families.join(', ') + '). For a fairer preferential race, try one candidate from each family: Easy-going, Energetic, Confident and Reserved.';
      } else {
        warning.hidden = false;
        warning.className = 'notice notice-info';
        warning.textContent = 'Nice balance: one candidate from each family. Second preferences should flow in an interesting way.';
      }
    } else {
      warning.hidden = true;
    }

  }

  function renderParties() {
    var grid = $('partyEditor');
    grid.innerHTML = '';
    var cands = candidates();
    $('partyEmpty').hidden = cands.length !== 0;
    cands.forEach(function (cand, i) {
      var party = partyFor(cand.id);
      var card = document.createElement('article');
      card.className = 'party-card';
      card.style.borderTopColor = party.colour || DEFAULT_PARTY_COLOURS[i % 4];
      card.innerHTML =
        miiPhotoHTML(cand, 'large') + shareLinkHTML(cand) +
        '<h3>' + icon('flag', 'icon-small') + ' <span class="party-swatch" style="background:' + escapeHtml(party.colour || '#0f766e') + '"></span> ' + escapeHtml(cand.name) + '</h3>' +
        '<p class="hint"><span class="tag ' + (FAMILY_TAG_CLASS[cand.family] || '') + '">' + familyIcon(cand.family) + ' ' + escapeHtml(cand.family) + ' &middot; ' + escapeHtml(cand.type) + '</span> &middot; Level ' + cand.level + '</p>' +
        '<label for="party-name-' + cand.id + '">Party name</label>' +
        '<input id="party-name-' + cand.id + '" type="text" maxlength="60" value="' + escapeHtml(party.name) + '" placeholder="e.g. The Fun Party">' +
        '<label for="party-colour-' + cand.id + '">Party colour</label>' +
        '<input id="party-colour-' + cand.id + '" type="color" value="' + escapeHtml(party.colour || DEFAULT_PARTY_COLOURS[i % 4]) + '">' +
        '<label for="party-slogan-' + cand.id + '">Slogan</label>' +
        '<input id="party-slogan-' + cand.id + '" type="text" maxlength="100" value="' + escapeHtml(party.slogan) + '" placeholder="e.g. More fun, less fuss.">' +
        '<label for="party-pledge-' + cand.id + '">Pledge</label>' +
        '<input id="party-pledge-' + cand.id + '" type="text" maxlength="140" value="' + escapeHtml(party.pledge) + '" placeholder="e.g. Free pizza for everyone on Fridays">';
      grid.appendChild(card);
      card.querySelector('#party-name-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); state.parties[cand.id].name = e.target.value; save(); renderHeader(); });
      card.querySelector('#party-colour-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); state.parties[cand.id].colour = e.target.value; save(); card.style.borderTopColor = e.target.value; });
      card.querySelector('#party-slogan-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); state.parties[cand.id].slogan = e.target.value; save(); });
      card.querySelector('#party-pledge-' + cand.id).addEventListener('input', function (e) { ensureParty(cand.id, i); state.parties[cand.id].pledge = e.target.value; save(); });
    });
  }

  function ensureParty(id, index) {
    if (!state.parties[id]) state.parties[id] = { name: '', colour: DEFAULT_PARTY_COLOURS[(index || 0) % 4], slogan: '', pledge: '' };
  }

  function renderVoters() {
    var list = $('voterList');
    list.innerHTML = '';
    var cands = candidates();
    var n = electionSize();
    $('voterEmpty').hidden = cands.length === n;
    if (cands.length !== n) return;
    state.islanders.forEach(function (voter) {
      var div = document.createElement('div');
      div.className = 'voter-item';
      var pref = state.preferences[voter.id] || [];
      while (pref.length < n) pref.push('');
      var isCandidateVoter = voter.isCandidate;
      var meta = '<div class="voter-head">' + miiPhotoHTML(voter, 'small') +
        '<div class="meta"><strong>' + escapeHtml(voter.name) + '</strong>' + shareLinkHTML(voter) +
        (isCandidateVoter ? ' <span class="tag">' + icon('vote', 'icon-small') + ' Candidate, votes self first</span>' : '') +
        '<br><span class="hint"><span class="tag ' + (FAMILY_TAG_CLASS[voter.family] || '') + '">' + familyIcon(voter.family) + ' ' + escapeHtml(voter.family) + ' &middot; ' + escapeHtml(voter.type) + '</span> &middot; Level ' + voter.level + '</span></div></div>';
      var grid = document.createElement('div');
      grid.className = 'pref-grid grid cols-' + n;
      ['1st', '2nd', '3rd', '4th'].slice(0, n).forEach(function (labelText, pos) {
        var field = document.createElement('div');
        field.className = 'pref-field';
        var label = document.createElement('label');
        label.textContent = labelText;
        label.setAttribute('for', 'pref-' + voter.id + '-' + pos);
        var select = document.createElement('select');
        select.id = 'pref-' + voter.id + '-' + pos;
        var emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'Choose';
        select.appendChild(emptyOpt);
        cands.forEach(function (c) {
          var opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = (islanderById(c.id) || {}).name || candidateLabel(c.id);
          if (pref[pos] === c.id) opt.selected = true;
          select.appendChild(opt);
        });
        if (isCandidateVoter && pos === 0) {
          select.value = voter.id;
          select.disabled = true;
          // Keep the stored value in sync.
          if (!state.preferences[voter.id]) state.preferences[voter.id] = Array(electionSize()).fill('');
          state.preferences[voter.id][0] = voter.id;
        }
        select.addEventListener('change', function () {
          if (!state.preferences[voter.id]) state.preferences[voter.id] = Array(electionSize()).fill('');
          state.preferences[voter.id][pos] = select.value;
          state.tieBreaks = {};
          state.lastCount = null;
          save(); updatePreferenceSummary();
        });
        field.appendChild(label);
        field.appendChild(select);
        grid.appendChild(field);
      });
      div.innerHTML = meta;
      div.appendChild(grid);
      list.appendChild(div);
    });
  }

  function updatePreferenceSummary() {
    var cands = candidates();
    var el = $('preferenceSummary');
    if (cands.length !== electionSize()) { el.textContent = ''; return; }
    var result = ballotsFromState();
    var formal = result.ballots.length;
    var total = state.islanders.length;
    el.textContent = formal + ' of ' + total + ' people have voted so far. ' + (result.informal ? result.informal + ' vote' + (result.informal === 1 ? '' : 's') + ' didn\'t count, because the ranking was incomplete or had a repeat.' : 'Every vote counted.');
  }

  /* ---------- Count display ---------- */
  function runCount() {
    var cands = candidates();
    if (cands.length !== electionSize()) {
      $('countResults').innerHTML = '<p class="notice notice-danger">Pick exactly ' + electionSize() + ' candidates before running the count.</p>';
      return;
    }
    var result = ballotsFromState();
    if (result.ballots.length === 0) {
      $('countResults').innerHTML = '<p class="notice notice-danger">No votes to count yet. Rank all ' + electionSize() + ' parties for at least one voter, or use \'Fill in my votes for me\'.</p>';
      $('tieBreaker').hidden = true;
      return;
    }
    var count = countPreferential(result.ballots, state.candidateIds, state.tieBreaks);
    state.lastCount = count;
    save();
    renderCountResults();
  }

  function renderCountResults() {
    var box = $('countResults');
    var tieBox = $('tieBreaker');
    tieBox.hidden = true;
    tieBox.innerHTML = '';
    if (!state.lastCount) { box.innerHTML = ''; return; }
    var count = state.lastCount;
    if (count.status === 'no-ballots') {
      box.innerHTML = '<p>No votes to count yet.</p>';
      return;
    }
    var html = '';
    html += '<p><strong>Votes counted:</strong> ' + count.formal + ' &middot; <strong>Votes that didn\'t count:</strong> ' + count.informal + '. To win, a candidate needs more than half the counted votes: more than ' + (count.formal / 2) + ' votes.</p>';

    count.rounds.forEach(function (round) {
      html += '<h3>Round ' + round.round + '</h3>';
      html += '<div class="table-scroll"><table><thead><tr><th>Candidate</th><th>Party</th><th class="num">Votes</th><th class="num">Share</th><th>Status</th></tr></thead><tbody>';
      round.remaining.forEach(function (id) {
        var votes = round.counts[id] || 0;
        var pct = count.formal ? ((votes / count.formal) * 100).toFixed(1) : '0.0';
        var status = '';
        if (round.winner === id) status = 'Winner';
        else if (round.eliminated === id) status = 'Eliminated';
        html += '<tr class="' + (round.winner === id ? 'winner' : '') + '"><td>' + escapeHtml(islanderById(id) ? islanderById(id).name : id) + '</td><td>' + escapeHtml(partyFor(id).name || 'No party name') + '</td><td class="num">' + votes + '</td><td class="num">' + pct + '%</td><td>' + status + '</td></tr>';
      });
      html += '</tbody></table></div>';
      // Bar chart for this round.
      var colours = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];
      round.remaining.forEach(function (id, i) {
        var votes = round.counts[id] || 0;
        var pct = count.formal ? (votes / count.formal) * 100 : 0;
        var colour = (partyFor(id).colour || colours[i % 4]);
        html += '<div class="bar-row"><span>' + escapeHtml(islanderById(id) ? islanderById(id).name : id) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(pct, 2) + '%;background:' + escapeHtml(colour) + '"></div></div><span>' + votes + ' votes</span></div>';
      });
      if (round.majority) {
        html += '<p><strong>' + escapeHtml(candidateLabel(round.majority)) + '</strong> has more than half the votes. The count keeps going so you can see the final head-to-head.</p>';
      }
      if (round.eliminated) {
        html += '<p>Eliminated this round: <strong>' + escapeHtml(candidateLabel(round.eliminated)) + '</strong>' +
          (round.eliminatedBy === 'lookback' ? ' (they had the fewest votes in an earlier round, so they drop out first)' : round.eliminatedBy === 'choice' ? ' (you picked them to drop out)' : '') +
          '. Their ballots move to the next available preference.</p>';
      }
    });

    if (count.status === 'tie' && count.tie) {
      var isFinal = !!count.tie.final;
      html += '<p class="notice"><strong>' + (isFinal ? 'Final two are tied.' : 'Tie for last place.') + '</strong> The count has paused. ' +
        (isFinal ? 'Both candidates have the same votes, and they were tied on every earlier round too, so the look-back could not split them.' : 'They were tied on every earlier round too, so the look-back could not split them.') +
        ' Pick what happens next.</p>';
      tieBox.hidden = false;
      tieBox.innerHTML = '';
      var tieHead = document.createElement('p');
      tieHead.innerHTML = '<strong>Tie-breaker, round ' + count.tie.round + ':</strong>';
      tieBox.appendChild(tieHead);
      var tieActions = document.createElement('div');
      tieActions.className = 'tie-actions';
      count.tie.candidates.forEach(function (id) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-small';
        btn.textContent = 'Eliminate ' + candidateLabel(id) + ' (' + (count.tie.counts[id] || 0) + ' votes)';
        btn.addEventListener('click', function () {
          state.tieBreaks[String(count.tie.round)] = { eliminate: id };
          save();
          runCount();
        });
        tieActions.appendChild(btn);
      });
      var lotBtn = document.createElement('button');
      lotBtn.type = 'button';
      lotBtn.className = 'btn btn-small btn-secondary';
      lotBtn.textContent = 'Decide by lot (pick one at random)';
      lotBtn.addEventListener('click', function () {
        var pick = count.tie.candidates[Math.floor(Math.random() * count.tie.candidates.length)];
        state.tieBreaks[String(count.tie.round)] = { eliminate: pick };
        save();
        runCount();
      });
      tieActions.appendChild(lotBtn);
      tieBox.appendChild(tieActions);
      if (isFinal) {
        var winHead = document.createElement('p');
        winHead.textContent = 'Or pick the winner directly:';
        tieBox.appendChild(winHead);
        var winActions = document.createElement('div');
        winActions.className = 'tie-actions';
        count.tie.candidates.forEach(function (id) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-small';
          btn.textContent = 'Pick ' + candidateLabel(id) + ' as winner';
          btn.addEventListener('click', function () {
            state.tieBreaks[String(count.tie.round)] = { winner: id };
            save();
            runCount();
          });
          winActions.appendChild(btn);
        });
        tieBox.appendChild(winActions);
      }
    }

    if (count.status === 'done' && count.winner) {
      var winner = islanderById(count.winner);
      var winnerParty = partyFor(count.winner);
      var title = winnerTitle();
      var island = state.islandName || 'the island';
      html += '<div class="winner-banner">' + trophySVG() +
        (winner ? miiPhotoHTML(winner, 'large') : '') +
        '<div class="winner-text"><h3>' + icon('trophy') + ' ' + escapeHtml(winner ? winner.name : count.winner) + ' wins</h3>' +
        '<p class="winner-title-line">' + escapeHtml(title) + ' of ' + escapeHtml(island) + '</p>' +
        (winner ? shareLinkHTML(winner) : '') + '</div></div>';
      html += '<p><strong>Winner: ' + escapeHtml(winner ? winner.name : count.winner) + '</strong> (' + escapeHtml(title) + ' of ' + escapeHtml(island) + ', ' + escapeHtml(winnerParty.name || 'No party name') + '). ' +
        (winnerParty.slogan ? '“' + escapeHtml(winnerParty.slogan) + '” ' : '') +
        (winnerParty.pledge ? 'Pledge: ' + escapeHtml(winnerParty.pledge) + '.' : '') + '</p>';
      // Final head-to-head: always shown, even if the winner already had
      // more than half the votes in an earlier round (VEC full distribution).
      var tcp = count.tcp;
      if (!tcp) {
        var lastRound = count.rounds[count.rounds.length - 1];
        if (lastRound && lastRound.remaining.length === 2) tcp = { candidates: lastRound.remaining, counts: lastRound.counts };
      }
      if (tcp) {
        html += '<h3>Final head-to-head</h3><p>' +
          tcp.candidates.map(function (id) {
            var v = tcp.counts[id] || 0;
            var pct = count.formal ? ((v / count.formal) * 100).toFixed(1) : '0.0';
            return escapeHtml(candidateLabel(id)) + ' ' + v + ' (' + pct + '%)';
          }).join(' vs ') + '.</p>';
      }
    }
    box.innerHTML = html;
  }

  /* ---------- Mii News ---------- */
  function generateNews() {
    var cands = candidates();
    if (cands.length !== electionSize()) {
      $('newsOutput').value = 'Pick exactly ' + electionSize() + ' candidates first, then generate a bulletin.';
      $('copyNews').disabled = true;
      return;
    }
    var island = state.islandName || 'the island';
    var headline = NEWS_HEADLINES[Math.floor(Math.random() * NEWS_HEADLINES.length)];
    var lines = [];
    lines.push('MII NEWS: ' + island.toUpperCase());
    lines.push('Hello, and welcome to the Mii News bulletin for ' + island + '.');
    lines.push('');
    var title = winnerTitle();
    lines.push(title.toUpperCase() + ' RACE HEATS UP');
    lines.push('Now here is a hot topic the entire island is talking about: the ' + island + ' ' + title.toLowerCase() + ' race.');
    lines.push('Today, ' + cands.map(function (c) { return c.name; }).join(', ') + ' all announced their candidacy.');
    lines.push('');
    cands.forEach(function (c) {
      var p = partyFor(c.id);
      lines.push('- ' + c.name + ' (' + (p.name || 'No party name') + '): ' + (p.slogan ? '“' + p.slogan + '” ' : '') + (p.pledge ? 'Pledge: ' + p.pledge + '.' : 'No pledge yet.'));
    });
    lines.push('');
    var first = cands[0];
    var firstParty = partyFor(first.id);
    lines.push(first.name + ' is gathering strong support from younger voters, thanks in large part to the campaign pledge to give everyone ' + (firstParty.pledge || 'something nice') + '.');
    lines.push('The other candidates were caught on live microphones saying, "Not bad. I will pledge that too." So, we guess we will all get ' + (firstParty.pledge || 'something nice') + ' no matter who wins?');
    lines.push('');
    lines.push('Whoever wins becomes the ' + title + ' of ' + island + '.');
    lines.push('');
    lines.push('ALSO TODAY: ' + headline);
    lines.push('We asked residents for their reactions. Thanks for watching, this has been Mii News.');
    lines.push('');
    lines.push('Note: this bulletin is fan-made for fun. The "Mayoral Race Heats Up" story is a random Mii News joke in Tomodachi Life: Living the Dream, not a real election in the game.');
    lastNewsText = lines.join('\n');
    $('newsOutput').value = lastNewsText;
    $('copyNews').disabled = false;
  }

  /* ---------- Export / import / reset ---------- */
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
  }

  function resultsText() {
    var lines = [];
    lines.push('Tomodachi Life: The Political Life: Election Results');
    lines.push('Island: ' + (state.islandName || 'Unnamed Island'));
    lines.push('Winner title: ' + winnerTitle());
    lines.push('');
    candidates().forEach(function (c) {
      var p = partyFor(c.id);
      lines.push('- ' + c.name + ' (' + (p.name || 'No party name') + '): ' + (p.slogan || '') + ' Pledge: ' + (p.pledge || ''));
    });
    lines.push('');
    if (!state.lastCount) { lines.push('No count has been run yet.'); return lines.join('\n'); }
    var count = state.lastCount;
    lines.push('Votes counted: ' + count.formal + ', Votes that didn\'t count: ' + count.informal);
    count.rounds.forEach(function (round) {
      lines.push('Round ' + round.round + ': ' + round.remaining.map(function (id) {
        return candidateLabel(id) + ' ' + (round.counts[id] || 0);
      }).join(', ') + (round.eliminated ? ', eliminated: ' + candidateLabel(round.eliminated) : '') + (round.winner ? ', winner: ' + candidateLabel(round.winner) : ''));
    });
    if (count.winner) lines.push('Winner: ' + candidateLabel(count.winner) + ' (' + winnerTitle() + ' of ' + (state.islandName || 'the island') + ')');
    if (count.tcp) lines.push('Final head-to-head: ' + count.tcp.candidates.map(function (id) { return candidateLabel(id) + ' ' + (count.tcp.counts[id] || 0); }).join(' vs '));
    if (count.status === 'tie') lines.push('Count paused on a tie for last place. Use the tie-breaker in the app to continue.');
    return lines.join('\n');
  }

  function fillTypeOptions() {
    var family = $('newFamily').value;
    var select = $('newType');
    select.innerHTML = '';
    PERSONALITIES[family].forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      select.appendChild(opt);
    });
  }

  /* ---------- Wire up ---------- */
  function init() {
    fillTypeOptions();
    $('newFamily').addEventListener('change', fillTypeOptions);

    document.querySelectorAll('input[name="candidateCount"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        setCandidateCount(Number(radio.value));
        renderAll(); renderCountResults();
      });
    });
    $('winnerTitle').addEventListener('input', function () {
      state.winnerTitle = $('winnerTitle').value.trim().slice(0, 40) || 'Mayor';
      save();
    });
    $('winnerTitle').addEventListener('change', function () {
      state.winnerTitle = $('winnerTitle').value.trim().slice(0, 40) || 'Mayor';
      save(); renderCountResults();
    });

    $('saveIslandName').addEventListener('click', function () {
      state.islandName = $('islandName').value.trim();
      save(); renderHeader();
    });

    $('addIslanderForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('newName').value.trim();
      if (!name) return;
      if (state.islanders.length >= 70 && !editingId) {
        window.alert('Your island is full at 70 islanders, the same as in the game.');
        return;
      }
      var level = Math.max(1, Math.min(20, parseInt($('newLevel').value, 10) || 1));
      var shareUrl = $('newShareUrl').value.trim();
      if (shareUrl && !validShareUrl(shareUrl)) {
        window.alert('That TomodachiShare link does not look right. Links need to start with http:// or https://');
        return;
      }
      if (shareUrl && !isTomodachiShareUrl(shareUrl) && !isShareImageUrl(shareUrl)) {
        if (!window.confirm('That link is not a TomodachiShare link. Save it anyway?')) return;
      }
      var data = {
        name: name,
        family: $('newFamily').value,
        type: $('newType').value,
        level: level,
        notes: $('newNotes').value.trim(),
        shareUrl: shareUrl
      };
      if (editingId) {
        var existing = islanderById(editingId);
        if (existing) Object.assign(existing, data);
        editingId = null;
      } else {
        data.id = uid();
        data.isCandidate = false;
        state.islanders.push(data);
      }
      save();
      e.target.reset();
      $('newLevel').value = '1';
      $('newShareUrl').value = '';
      fillTypeOptions();
      renderAll();
    });

    $('loadDemo').addEventListener('click', function () {
      if (state.islanders.length && !window.confirm('Load the DEMO island? This replaces your current island, candidates, parties and preferences. Export first if you want to keep them.')) return;
      state = demoState();
      autoFillPreferences();
      save();
      renderAll();
      runCount();
    });

    $('clearAll').addEventListener('click', function () {
      if (!window.confirm('Reset everything? This clears your island, candidates, parties and preferences.')) return;
      state = emptyState();
      editingId = null;
      save(); renderAll(); renderCountResults();
      $('newsOutput').value = '';
    });

    $('resetElection').addEventListener('click', function () {
      if (!window.confirm('Reset the election? This clears preferences, tie-breakers and the last count, but keeps your islanders and candidates.')) return;
      state.preferences = {};
      state.tieBreaks = {};
      state.lastCount = null;
      save(); renderAll(); renderCountResults();
    });

    $('autoFill').addEventListener('click', function () {
      if (!autoFillPreferences()) {
        window.alert('Pick exactly ' + electionSize() + ' candidates first.');
        return;
      }
      renderAll();
    });

    $('clearPreferences').addEventListener('click', function () {
      state.preferences = {};
      state.tieBreaks = {};
      state.lastCount = null;
      save(); renderAll(); renderCountResults();
    });

    $('runCount').addEventListener('click', runCount);
    $('generateNews').addEventListener('click', generateNews);
    $('copyNews').addEventListener('click', function () {
      var text = $('newsOutput').value;
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { $('copyNews').innerHTML = icon('copy', 'icon-small') + ' Copied'; setTimeout(function () { $('copyNews').innerHTML = icon('copy', 'icon-small') + ' Copy my bulletin'; }, 2000); });
      } else {
        $('newsOutput').select();
        document.execCommand('copy');
      }
    });

    $('exportJson').addEventListener('click', function () {
      var clean = JSON.parse(JSON.stringify(state));
      delete clean.candidateMode;
      clean.winnerTitle = winnerTitle();
      clean.islanders.forEach(function (m) { delete m.source; });
      download('tomodachi-political-life.json', JSON.stringify(clean, null, 2), 'application/json');
    });

    $('exportText').addEventListener('click', function () {
      download('tomodachi-political-life-results.txt', resultsText(), 'text/plain');
    });

    $('importFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.islanders)) throw new Error('bad file');
          parsed.candidateIds = parsed.candidateIds || [];
          parsed.candidateCount = parsed.candidateCount === 3 ? 3 : 4;
          parsed.winnerTitle = parsed.winnerTitle && String(parsed.winnerTitle).trim() ? String(parsed.winnerTitle).trim().slice(0, 40) : 'Mayor';
          delete parsed.candidateMode;
          parsed.islanders.forEach(function (m) { delete m.source; if (m.shareUrl && typeof m.shareUrl !== 'string') delete m.shareUrl; });
          parsed.parkedCandidateIds = Array.isArray(parsed.parkedCandidateIds) ? parsed.parkedCandidateIds : [];
          parsed.candidateIds = parsed.candidateIds.slice(0, parsed.candidateCount);
          parsed.parties = parsed.parties || {};
          parsed.preferences = parsed.preferences || {};
          parsed.tieBreaks = parsed.tieBreaks || {};
          state = parsed;
          save(); renderAll(); renderCountResults();
        } catch (err) {
          window.alert('That file could not be opened. Please choose a copy you saved from this app.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    renderAll();
    if (state.lastCount) renderCountResults();
  }

  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else if (typeof document !== 'undefined') init();
})();
