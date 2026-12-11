/* The Political Dream: paginated onboarding wizard, then a main page, plus
   resident management and election management pages.
   First launch walks the user through island
   details, then adding islanders, then lands on the main page: a stats
   card, a manage-islanders card, and the elections list. The first
   election is created at setup only if at least one islander exists;
   the plus button adds more. Each election can be edited: race type,
   candidate count,
   parties (leader, slogan, key policy), votes (generated or manual),
   and a preferential count with a timer. Counted elections have a
   results page (first preferences, two-candidate preferred, round by
   round, and an editable vote breakdown). Data is saved locally under
   tlpl-v1.
   Add ?onboarding to the URL to force the wizard open again for testing.
   Segmented controls and primary actions use an accessible dark
   green with white text, not the brand green with dark text. */
(function () {
  'use strict';

  var STORAGE_KEY = 'tlpl-v1';
  var THEME_KEY = 'tlpl-theme';
  var MULTI_LEADERSHIP_KEY = 'tlpl-multi-leadership';
  var multiLeadershipMode = false;
  try { multiLeadershipMode = localStorage.getItem(MULTI_LEADERSHIP_KEY) === 'true'; } catch (e) {}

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

  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var DEFAULT_CANDIDATE_COUNT = 4;
  var state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], referendums: [], retirements: [], endedOffices: [], officialNotes: {}, officeRenames: {}, transfers: [], activeElectionId: null, createdAt: null, islandFlagId: null };
  var generatedSvgCounter = 0;
  var editingPartyLogoId = 0;
  var editingElectionId = null;
  var electionEditMode = false;
  var editingReferendumId = null;
  var pendingDeleteElectionId = null;
  var editingPartyId = null;
  var addingFamily = null;
  var editingResidentId = null;
  var partyFormPreviousLeaderId = '';
  var miiWarningFor = '';
  var returnToElectionAfterPartyPage = false;
  function isValidCandidateCount(count) {
    return Number.isInteger(count) && count >= 2 && count <= 8;
  }
  /* Election party cards are collapsed by default; this tracks which
     slot indexes are open, so re-rendering keeps them open. */
  var expandedPartySlots = {};
  var countTimerId = null;
  var countState = null;

  /* Names shared by two or more residents need their personality
     type shown beside them so the two people can be told apart.
     Unique names are shown on their own. */
  function duplicateNameSet() {
    var counts = Object.create(null);
    state.islanders.forEach(function (islander) {
      counts[islander.name] = (counts[islander.name] || 0) + 1;
    });
    var dupes = Object.create(null);
    Object.keys(counts).forEach(function (name) {
      if (counts[name] > 1) dupes[name] = true;
    });
    return dupes;
  }
  function displayName(person) {
    if (!person) return '';
    var dupes = duplicateNameSet();
    return dupes[person.name] && person.type ? person.name + ' \u00b7 ' + person.type : person.name;
  }
  function displayNameForId(id) {
    var person = islanderById(id);
    return person ? displayName(person) : '';
  }

  var onboardingEl = document.getElementById('onboarding');
  var mainPageEl = document.getElementById('mainPage');
  var residentPageEl = document.getElementById('residentPage');
  var partyPageEl = document.getElementById('partyPage');
  var electionPageEl = document.getElementById('electionPage');
  var referendumPageEl = document.getElementById('referendumPage');
  var resultsPageEl = document.getElementById('resultsPage');
  var historyPageEl = document.getElementById('historyPage');
  var officialsPageEl = document.getElementById('officialsPage');
  var resultsElectionId = null;
  var pageIslandEl = document.getElementById('pageIsland');
  var pageIslandersEl = document.getElementById('pageIslanders');
  var progressFill = document.getElementById('progressFill');
  var progressText = document.getElementById('progressText');
  var islandNameInput = document.getElementById('islandName');
  var islandNameError = document.getElementById('islandNameError');
  var islanderNameInput = document.getElementById('islanderName');
  var islanderPersonalitySelect = document.getElementById('islanderPersonality');
  var islanderForm = document.getElementById('islanderForm');
  var islanderFormError = document.getElementById('islanderFormError');
  var islanderListEl = document.getElementById('islanderList');
  var islanderHintEl = document.getElementById('islanderHint');
  var finishBtn = document.getElementById('finishSetup');

  function $(id) { return document.getElementById(id); }

  /* Icons use the hand-coded SVG sprite in index.html, not Material Symbols.
     icon-back is a left
     chevron; pass 'icon-flip' for right, 'icon-up' for up and
     'icon-down' for down. Every icon carries its own viewBox and
     24x24 size, so it has a definite 1:1 intrinsic ratio even if a
     stylesheet fails to load: without them an SVG with no viewBox
     falls back to a 300x150 ratio, and the glyph inside can render
     far smaller than the CSS box (seen on iPhone, where the hamburger
     rendered about a third of its intended size). The CSS sizes below
     still win over these attributes wherever they apply. */
  function svgIcon(name, extraClass) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.appendChild(use);
    return svg;
  }

  function uid(prefix) {
    return (prefix || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function islanderById(id) {
    for (var i = 0; i < state.islanders.length; i++) {
      if (state.islanders[i].id === id) return state.islanders[i];
    }
    return null;
  }

  function electionById(id) {
    for (var i = 0; i < state.elections.length; i++) {
      if (state.elections[i].id === id) return state.elections[i];
    }
    return null;
  }

  function partyById(id) {
    for (var i = 0; i < state.parties.length; i++) {
      if (state.parties[i].id === id) return state.parties[i];
    }
    return null;
  }

  /* Party colours, matching the main site's defaults. A party's colour
     is stored on the party and copied into an election slot when the
     party is picked, so a past election keeps its colours as history. */
  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];

  function partyColour(party) {
    if (party && typeof party.colour === 'string' && party.colour) return party.colour;
    return DEFAULT_PARTY_COLOURS[0];
  }

  function personalityColour(family) {
    var tokens = {
      'Confident': '--family-confident',
      'Energetic': '--family-energetic',
      'Easy-going': '--family-easy-going',
      'Reserved': '--family-reserved'
    };
    var token = tokens[family];
    return token ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() : '';
  }

  function partyColourForPerson(person) {
    if (!person || !person.id) return '';
    for (var i = 0; i < state.parties.length; i++) {
      var party = state.parties[i];
      if (party.leaderId === person.id || (party.memberIds || []).indexOf(person.id) !== -1) return partyColour(party);
    }
    return '';
  }

  function parseTomodachiShareMiiUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    var url;
    try { url = new URL(value.trim()); } catch (e) { return null; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

    var match;
    if (url.hostname === 'tomodachishare.com') {
      match = url.pathname.match(/^\/mii\/([0-9]+)\/?$/);
      if (!match) return null;
      var pageUrl = 'https://tomodachishare.com/mii/' + match[1];
      return {
        value: pageUrl,
        imageUrl: 'https://api.tomodachishare.com/mii/' + match[1] + '/image?type=mii'
      };
    }
    if (url.hostname === 'api.tomodachishare.com') {
      match = url.pathname.match(/^\/mii\/([0-9]+)\/image\/?$/);
      var params = Array.from(url.searchParams.entries());
      if (!match || params.length !== 1 || params[0][0] !== 'type' || params[0][1] !== 'mii') return null;
      var imageUrl = 'https://api.tomodachishare.com/mii/' + match[1] + '/image?type=mii';
      return { value: imageUrl, imageUrl: imageUrl };
    }
    return null;
  }

  function createTemplateAvatar(person, size, preferredColour) {
    var name = person && person.name ? person.name : '?';
    /* Send only a stable hash of the local ID to DiceBear, never resident details. */
    var id = String((person && person.id) || 'resident');
    var background = preferredColour || partyColourForPerson(person) || personalityColour(person && person.family);
    background = /^#[0-9a-f]{6}$/i.test(background) ? background.slice(1) : 'e5eaff';
    var hash = 2166136261;
    for (var i = 0; i < id.length; i++) {
      hash ^= id.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    var avatar = document.createElement('span');
    avatar.className = 'template-avatar template-avatar-' + (size || 'regular');
    avatar.style.backgroundColor = '#' + background;
    var image = document.createElement('img');
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    var micahUrl = 'https://api.dicebear.com/11.x/micah/svg?seed=resident-' + (hash >>> 0).toString(36) + '&backgroundColor=' + background;
    var shareMii = person && person.miiShareUrl ? parseTomodachiShareMiiUrl(person.miiShareUrl) : null;
    var usingShareMii = !!shareMii;
    image.src = shareMii ? shareMii.imageUrl : micahUrl;
    image.addEventListener('error', function () {
      if (usingShareMii) {
        usingShareMii = false;
        image.src = micahUrl;
        return;
      }
      avatar.classList.add('template-avatar-unavailable');
    });

    var fallback = document.createElement('span');
    fallback.className = 'template-avatar-fallback';
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = name.trim().charAt(0).toUpperCase() || '?';
    avatar.appendChild(image);
    avatar.appendChild(fallback);
    return avatar;
  }

  function createIslandFlag(flagIndex) {
    var ns = 'http://www.w3.org/2000/svg';
    var palettes = [
      ['#234e70', '#f4d35e', '#f7f4e8'],
      ['#2d6a4f', '#f6bd60', '#f1f5e9'],
      ['#5a3e85', '#eabf9f', '#f5f0e8'],
      ['#b23a48', '#f6bd60', '#f7ede2'],
      ['#15616d', '#ffe1a8', '#f8f4e3'],
      ['#3d405b', '#e07a5f', '#f4f1de'],
      ['#006d77', '#83c5be', '#edf6f9'],
      ['#354f52', '#cad2c5', '#f6bd60']
    ];
    var index = Number.isInteger(flagIndex) && flagIndex >= 0 && flagIndex < 30 ? flagIndex : 0;
    function makeElement(tag, attributes, parent) {
      var element = document.createElementNS(ns, tag);
      Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
      if (parent) parent.appendChild(element);
      return element;
    }
    var palette = palettes[Math.floor(index / 6) % palettes.length];
    var design = index % 6;
    var clipId = 'island-flag-clip-' + (++generatedSvgCounter);
    var svg = makeElement('svg', { viewBox: '0 0 96 64', focusable: 'false', 'aria-hidden': 'true' });
    var defs = makeElement('defs', {}, svg);
    var clip = makeElement('clipPath', { id: clipId }, defs);
    makeElement('rect', { x: 0, y: 0, width: 96, height: 64, rx: 9 }, clip);
    var field = makeElement('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    makeElement('rect', { width: 96, height: 64, fill: palette[0] }, field);

    if (design === 0) {
      makeElement('rect', { y: 21, width: 96, height: 22, fill: palette[1] }, field);
      makeElement('rect', { y: 43, width: 96, height: 21, fill: palette[2] }, field);
    } else if (design === 1) {
      makeElement('rect', { x: 32, width: 32, height: 64, fill: palette[1] }, field);
      makeElement('rect', { x: 64, width: 32, height: 64, fill: palette[2] }, field);
    } else if (design === 2) {
      makeElement('path', { d: 'M0 0H96L0 64Z', fill: palette[1] }, field);
      makeElement('path', { d: 'M96 0V64H0Z', fill: palette[2] }, field);
    } else if (design === 3) {
      makeElement('path', { d: 'M0 0H36L96 64H60Z', fill: palette[1] }, field);
      makeElement('path', { d: 'M0 64H36L96 0H60Z', fill: palette[2] }, field);
    } else if (design === 4) {
      makeElement('rect', { width: 38, height: 30, fill: palette[1] }, field);
      makeElement('path', { d: 'M38 0H96V64H0V30H38Z', fill: palette[2] }, field);
    } else {
      makeElement('rect', { y: 24, width: 96, height: 16, fill: palette[1] }, field);
      makeElement('rect', { x: 40, width: 16, height: 64, fill: palette[1] }, field);
      makeElement('rect', { y: 28, width: 96, height: 8, fill: palette[2] }, field);
      makeElement('rect', { x: 44, width: 8, height: 64, fill: palette[2] }, field);
    }

    var emblem = Math.floor(index / 4) % 3;
    if (emblem === 0) {
      makeElement('circle', { cx: 48, cy: 32, r: 10, fill: palette[2], stroke: palette[1], 'stroke-width': 3 }, field);
    } else if (emblem === 1) {
      makeElement('path', { d: 'M48 18 61 32 48 46 35 32Z', fill: palette[2], stroke: palette[1], 'stroke-width': 3, 'stroke-linejoin': 'round' }, field);
    } else {
      makeElement('path', { d: 'M48 18 52 27 62 28 54 35 56 45 48 40 40 45 42 35 34 28 44 27Z', fill: palette[2], stroke: palette[1], 'stroke-width': 2, 'stroke-linejoin': 'round' }, field);
    }
    makeElement('rect', { x: 1, y: 1, width: 94, height: 62, rx: 8, fill: 'none', stroke: '#000000', 'stroke-opacity': 0.18, 'stroke-width': 2 }, svg);
    return svg;
  }

  /* Party emblems: 12 icons x 8 background patterns = 96 emblems.
     The index splits as pattern = index % 8, emblem = index / 8.
     Older saves used 6 icons x 5 patterns (30 emblems); those ids are
     migrated to the new scheme in normaliseState so a saved logo keeps
     the same icon and pattern. */
  var PARTY_LOGO_PATTERNS = 8;
  var PARTY_LOGO_EMBLEMS = 12;
  var PARTY_LOGO_COUNT = PARTY_LOGO_PATTERNS * PARTY_LOGO_EMBLEMS;
  var PARTY_LOGO_EMBLEM_NAMES = ['Star', 'Shield', 'Sun', 'Leaf', 'Skull', 'Cross', 'Heart', 'Bolt', 'Moon', 'Crown', 'Diamond', 'Flower'];
  var PARTY_LOGO_PATTERN_NAMES = ['Plain', 'Bottom band', 'Right band', 'Diagonal top left', 'Vertical stripe', 'Top band', 'Horizontal stripe', 'Diagonal bottom right'];

  function defaultPartyLogoId(partyId) {
    var value = String(partyId || 'party');
    var hash = 2166136261;
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % PARTY_LOGO_COUNT;
  }

  function createPartyLogo(colour, logoIndex, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var base = /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0];
    var ink = inkOn(base);
    var index = Number.isInteger(logoIndex) && logoIndex >= 0 && logoIndex < PARTY_LOGO_COUNT ? logoIndex : 0;
    var pattern = index % PARTY_LOGO_PATTERNS;
    var emblem = Math.floor(index / PARTY_LOGO_PATTERNS);
    function makeElement(tag, attributes, parent) {
      var element = document.createElementNS(ns, tag);
      Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
      if (parent) parent.appendChild(element);
      return element;
    }
    var svg = makeElement('svg', {
      viewBox: '0 0 64 64',
      focusable: 'false',
      'aria-hidden': 'true',
      'class': 'party-logo' + (size ? ' party-logo-size-' + size : '')
    });
    var clipId = 'party-logo-clip-' + (++generatedSvgCounter);
    var defs = makeElement('defs', {}, svg);
    var clip = makeElement('clipPath', { id: clipId }, defs);
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12 }, clip);
    var field = makeElement('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12, fill: base }, field);

    if (pattern === 1) {
      makeElement('rect', { x: 2, y: 33, width: 60, height: 29, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 2) {
      makeElement('rect', { x: 33, y: 2, width: 29, height: 60, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 3) {
      makeElement('path', { d: 'M2 2H62L2 62Z', fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 4) {
      makeElement('rect', { x: 25, y: 2, width: 14, height: 60, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 5) {
      makeElement('rect', { x: 2, y: 2, width: 60, height: 29, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 6) {
      makeElement('rect', { x: 2, y: 25, width: 60, height: 14, fill: ink, 'fill-opacity': 0.18 }, field);
    } else if (pattern === 7) {
      makeElement('path', { d: 'M62 62 H2 L62 2 Z', fill: ink, 'fill-opacity': 0.18 }, field);
    }

    if (emblem === 0) {
      makeElement('path', { d: 'M32 14 36.5 26 49 26.5 39.5 34 43 46 32 39 21 46 24.5 34 15 26.5 27.5 26Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 1) {
      makeElement('path', { d: 'M32 12 49 19V31C49 40 42 47 32 52 22 47 15 40 15 31V19Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 2) {
      makeElement('path', { d: 'M32 13V18M32 46V51M13 32H18M46 32H51M18.5 18.5 22 22M42 42 45.5 45.5M45.5 18.5 42 22M22 42 18.5 45.5', fill: 'none', stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, field);
      makeElement('circle', { cx: 32, cy: 32, r: 10, fill: ink }, field);
    } else if (emblem === 3) {
      makeElement('path', { d: 'M17 43C17 28 29 18 48 17 47 36 37 48 22 48Z', fill: ink }, field);
      makeElement('path', { d: 'M21 45 40 26', fill: 'none', stroke: base, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, field);
    } else if (emblem === 4) {
      makeElement('path', { d: 'M32 13C22 13 16 21 16 30 16 37 19 41 23 43V49H41V43C45 41 48 37 48 30 48 21 42 13 32 13Z', fill: ink }, field);
      makeElement('circle', { cx: 26, cy: 30, r: 4, fill: base }, field);
      makeElement('circle', { cx: 38, cy: 30, r: 4, fill: base }, field);
      makeElement('path', { d: 'M32 34 28 39H36Z', fill: base }, field);
    } else if (emblem === 6) {
      makeElement('circle', { cx: 23, cy: 24, r: 10, fill: ink }, field);
      makeElement('circle', { cx: 41, cy: 24, r: 10, fill: ink }, field);
      makeElement('path', { d: 'M14 30 L50 30 L32 50 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 7) {
      makeElement('path', { d: 'M37 12 L18 36 H29 L26 52 L46 28 H35 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 8) {
      makeElement('circle', { cx: 30, cy: 32, r: 17, fill: ink }, field);
      makeElement('circle', { cx: 39, cy: 27, r: 14, fill: base }, field);
    } else if (emblem === 9) {
      makeElement('path', { d: 'M15 46 V24 L23 32 L32 16 L41 32 L49 24 V46 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    } else if (emblem === 10) {
      makeElement('path', { d: 'M32 12 L50 30 L32 52 L14 30 Z', fill: ink, 'stroke-linejoin': 'round' }, field);
      makeElement('path', { d: 'M14 30 H50', fill: 'none', stroke: base, 'stroke-width': 2, 'stroke-linecap': 'round' }, field);
    } else if (emblem === 11) {
      makeElement('circle', { cx: 32, cy: 20, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 44, cy: 32, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 32, cy: 44, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 20, cy: 32, r: 8, fill: ink }, field);
      makeElement('circle', { cx: 32, cy: 32, r: 6, fill: base }, field);
    } else {
      makeElement('path', { d: 'M27 14H37V27H50V37H37V50H27V37H14V27H27Z', fill: ink, 'stroke-linejoin': 'round' }, field);
    }
    makeElement('rect', { x: 2, y: 2, width: 60, height: 60, rx: 12, fill: 'none', stroke: ink, 'stroke-opacity': 0.36, 'stroke-width': 2 }, svg);
    return svg;
  }

  function renderPartyLogoPreview() {
    var preview = $('partyLogoPreview');
    while (preview.firstChild) preview.removeChild(preview.firstChild);
    preview.appendChild(createPartyLogo($('partyColour').value, editingPartyLogoId, 'preview'));
  }

  function renderPartyLogoOptions() {
    var options = $('partyLogoOptions');
    while (options.firstChild) options.removeChild(options.firstChild);
    var selectedIndex = editingPartyLogoId;
    var colour = $('partyColour').value;
    Array.from({ length: PARTY_LOGO_COUNT }, function (_, index) { return index; }).forEach(function (logoIndex) {
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'party-logo-option';
      option.setAttribute('aria-label', 'Party emblem ' + (logoIndex + 1) + ', ' + PARTY_LOGO_EMBLEM_NAMES[Math.floor(logoIndex / PARTY_LOGO_PATTERNS)] + ', ' + PARTY_LOGO_PATTERN_NAMES[logoIndex % PARTY_LOGO_PATTERNS]);
      option.setAttribute('aria-pressed', String(logoIndex === selectedIndex));
      option.appendChild(createPartyLogo(colour, logoIndex, 'option'));
      var label = document.createElement('span');
      label.className = 'party-logo-option-label';
      label.textContent = 'Emblem ' + (logoIndex + 1);
      option.appendChild(label);
      option.addEventListener('click', function () {
        editingPartyLogoId = logoIndex;
        renderPartyLogoPreview();
        $('partyLogoDialog').close();
      });
      options.appendChild(option);
    });
  }

  function getIslandFlagIndex() {
    if (Number.isInteger(state.islandFlagId) && state.islandFlagId >= 0 && state.islandFlagId < 30) return state.islandFlagId;
    return (Number(state.createdAt) >>> 0) % 30;
  }

  function renderIslandFlagOptions() {
    var options = $('islandFlagOptions');
    while (options.firstChild) options.removeChild(options.firstChild);
    var selectedIndex = getIslandFlagIndex();
    Array.from({ length: 30 }, function (_, index) { return index; }).forEach(function (flagIndex) {
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'island-flag-option';
      option.setAttribute('aria-label', 'Flag ' + (flagIndex + 1));
      option.setAttribute('aria-pressed', String(flagIndex === selectedIndex));
      option.appendChild(createIslandFlag(flagIndex));
      var label = document.createElement('span');
      label.className = 'island-flag-option-label';
      label.textContent = 'Flag ' + (flagIndex + 1);
      option.appendChild(label);
      option.addEventListener('click', function () {
        state.islandFlagId = flagIndex;
        save();
        renderMainPage();
        $('islandFlagDialog').close();
      });
      options.appendChild(option);
    });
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

  /* Blend party colours into the active theme's surface so their
     overlaid text remains legible in both light and dark modes. */
  function tintColour(colour, lightMix) {
    var c = (colour || '').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16);
    var g = parseInt(c.substr(2, 2), 16);
    var b = parseInt(c.substr(4, 2), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return '#eef2ee';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var target = dark ? 0 : 255;
    var amount = dark ? 0.55 : lightMix;
    function mix(v) { return Math.round(v + (target - v) * amount); }
    function hex(v) { var h = v.toString(16); return h.length === 1 ? '0' + h : h; }
    return '#' + hex(mix(r)) + hex(mix(g)) + hex(mix(b));
  }

  function refreshTintedSurfaces() {
    Array.prototype.forEach.call(document.querySelectorAll('.fp-bar[data-party-colour], .party-card[data-party-colour]'), function (el) {
      var colour = el.dataset.partyColour;
      if (el.classList.contains('fp-bar')) {
        el.style.background = tintColour(colour, 0.85);
      } else {
        var toggle = el.querySelector('.party-card-toggle');
        el.style.background = toggle && toggle.getAttribute('aria-expanded') === 'true'
          ? ''
          : tintColour(colour, 0.85);
      }
    });
  }

  /* The party that won an election: the slot whose leader is the winner. */
  function winningPartyOf(election) {
    if (!election || !election.winnerId || !Array.isArray(election.parties)) return null;
    for (var i = 0; i < election.parties.length; i++) {
      if (election.parties[i].leaderId === election.winnerId) return election.parties[i];
    }
    return null;
  }

  function getEditingElection() { return electionById(editingElectionId); }

  /* ---------- Storage ---------- */

  var dataStatusTimer = null;
  function setDataStatus(message, isError) {
    var status = $('dataStatus');
    status.textContent = message;
    status.className = 'data-status' + (isError ? ' is-error' : '');
    status.hidden = !message;
    if (dataStatusTimer) clearTimeout(dataStatusTimer);
    /* Errors stay until the user dismisses them, so a data-loss
       notice cannot vanish unread. Only success messages hide. */
    if (message && !isError) {
      dataStatusTimer = setTimeout(function () { status.hidden = true; }, 6000);
    }
    var dismiss = status.querySelector('.data-status-dismiss');
    if (dismiss) dismiss.remove();
    if (message && isError) {
      var dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'data-status-dismiss';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.addEventListener('click', function () { status.hidden = true; });
      status.appendChild(dismissBtn);
    }
  }

  /* The raw text of a save that could not be read, kept so the
     user can download it before anything overwrites it. Null when
     the stored save is fine or there is none. */
  var corruptSaveRaw = null;
  var corruptSaveAcknowledged = false;

  /* A wizard draft, saved as the user types, so a reload or a
     closed tab does not lose an island that has not been finished
     yet. Only used when no saved island exists. */
  var WIZARD_DRAFT_KEY = 'tlpl-wizard-draft';

  function onboardingCandidateCount() {
    var checked = document.querySelector('input[name="onboardingCandidateCount"]:checked');
    var count = checked ? parseInt(checked.value, 10) : DEFAULT_CANDIDATE_COUNT;
    return isValidCandidateCount(count) ? count : DEFAULT_CANDIDATE_COUNT;
  }

  function saveWizardDraft() {
    try {
      localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify({
        islandName: islandNameInput.value.trim() || state.islandName || '',
        candidateCount: onboardingCandidateCount(),
        islanders: state.islanders
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearWizardDraft() {
    try { localStorage.removeItem(WIZARD_DRAFT_KEY); } catch (e) {}
  }

  function loadWizardDraft() {
    try {
      var raw = localStorage.getItem(WIZARD_DRAFT_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !Array.isArray(data.islanders)) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function showCorruptSaveNotice() {
    var notice = $('corruptSaveNotice');
    if (notice) notice.hidden = false;
  }

  $('downloadCorruptSaveBtn').addEventListener('click', function () {
    if (!corruptSaveRaw) return;
    download('tomodachi-political-dream-damaged-' + saveFileTimestamp(new Date()) + '.json', corruptSaveRaw);
    /* A downloaded copy is safe, so finishing setup may now
       replace the damaged save. */
    corruptSaveAcknowledged = true;
    setDataStatus('Damaged data downloaded. You can finish setup now; the damaged copy is safe in the download.', false);
  });
  $('discardCorruptSaveBtn').addEventListener('click', function () {
    corruptSaveRaw = null;
    corruptSaveAcknowledged = true;
    $('corruptSaveNotice').hidden = true;
    setDataStatus('Damaged data discarded. Finishing setup will start a fresh island.', false);
  });

  function loadSaved() {
    var raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Browser storage is unavailable. Use Save data to download a backup.', true);
      return null;
    }
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Saved data must be a JSON object.');
      return data;
    } catch (e) {
      /* Keep the raw text: finishing setup would otherwise
         overwrite the only copy. */
      corruptSaveRaw = raw;
      corruptSaveAcknowledged = false;
      setDataStatus('Saved data could not be read: ' + e.message, true);
      showCorruptSaveNotice();
      return null;
    }
  }

  /* A file only counts as Political Dream data when it names an
     island or lists islanders. Anything else is rejected rather
     than loaded as a blank island. */
  function looksLikeIslandData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (typeof data.islandName === 'string' && data.islandName.trim()) return true;
    return Array.isArray(data.islanders);
  }

  /* Anything worth keeping: a named island, residents, parties or
     elections. Used to decide whether a replace needs a confirm
     and a backup first. */
  function hasSavedIsland() {
    return !!(state.islandName || state.islanders.length || state.parties.length || state.elections.length);
  }

  /* Download the current island as a backup file, in the same
     format as Save data. Returns false when the download could
     not be started. */
  function downloadBackup() {
    try {
      normaliseState();
      download('tomodachi-political-dream-backup-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(state, null, 2));
      return true;
    } catch (e) {
      return false;
    }
  }

  function save() {
    try {
      normaliseState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      setDataStatus('Changes could not be saved in this browser: ' + e.message, true);
      return false;
    }
  }

  /* ---------- Elections ---------- */

  /* The default winner title for a new election. Titles are never
     blocked: retiring an occupier leaves the title free for a
     future election. */
  function defaultWinnerTitle() {
    return 'Mayor';
  }

  function createElection(candidateCount, name) {
    var parties = [];
    for (var i = 0; i < candidateCount; i++) {
      parties.push({ partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: i % PARTY_LOGO_COUNT });
    }
    return {
      id: uid('e'),
      name: name || ('Election ' + (state.elections.length + 1)),
      candidateCount: candidateCount,
      createdAt: Date.now(),
      countedAt: null,
      winnerName: null,
      winnerTitle: defaultWinnerTitle(),
      parties: parties,
      voteMode: 'auto',
      votes: {},
      tieBreaks: {},
      countResult: null
    };
  }

  /* ---------- Referendums ---------- */

  /* A referendum is a Yes/No vote on a question, just for the
     record. Each party takes a stance (Yes, Maybe or No); Maybe
     means the party has not taken a position. The result never
     creates, changes or ends an office, a leader, a transfer or a
     retirement, and never appears in the History of officials. */
  function createReferendum(question) {
    return {
      id: uid('r'),
      question: question || ('Referendum ' + (state.referendums.length + 1)),
      createdAt: Date.now(),
      countedAt: null,
      stances: {},
      voteMode: 'auto',
      votes: {},
      result: null
    };
  }

  function referendumById(id) {
    for (var i = 0; i < state.referendums.length; i++) {
      if (state.referendums[i].id === id) return state.referendums[i];
    }
    return null;
  }

  function getEditingReferendum() { return referendumById(editingReferendumId); }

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

  /* The demo island for "Try a demo election" on the first setup
     screen. It mirrors the main site demo: 12 residents, four
     candidates and parties, and one election with votes already
     generated, so the count can run straight away. Loading it
     replaces the current island, so it is only offered on the
     first screen before any island is set up. */
  function loadDemo() {
    var demoIslanders = [
      { id: 'demo-maya', name: 'Maya', type: 'Leader', family: 'Confident' },
      { id: 'demo-leo', name: 'Leo', type: 'Charmer', family: 'Energetic' },
      { id: 'demo-ruby', name: 'Ruby', type: 'Carer', family: 'Easy-going' },
      { id: 'demo-finn', name: 'Finn', type: 'Thinker', family: 'Reserved' },
      { id: 'demo-sam', name: 'Sam', type: 'Dreamer', family: 'Easy-going' },
      { id: 'demo-alex', name: 'Alex', type: 'Bubbly', family: 'Energetic' },
      { id: 'demo-priya', name: 'Priya', type: 'Busy Bee', family: 'Confident' },
      { id: 'demo-tom', name: 'Tom', type: 'Introvert', family: 'Reserved' },
      { id: 'demo-jess', name: 'Jess', type: 'Optimist', family: 'Easy-going' },
      { id: 'demo-max', name: 'Max', type: 'Adventurer', family: 'Energetic' },
      { id: 'demo-zoe', name: 'Zoe', type: 'Headstrong', family: 'Confident' },
      { id: 'demo-eli', name: 'Eli', type: 'Patient', family: 'Reserved' }
    ];
    var demoParties = [
      { id: 'demo-p1', name: 'The Big Plans Party', leaderId: 'demo-maya', slogan: 'Let us build it properly.', policy: 'Free community hall upgrades for everyone', memberIds: [], colour: '#0f766e' },
      { id: 'demo-p2', name: 'The Fun Party', leaderId: 'demo-leo', slogan: 'More fun, less fuss.', policy: 'Free pizza for everyone on Fridays', memberIds: [], colour: '#ff6b5e' },
      { id: 'demo-p3', name: 'The Kind Island Party', leaderId: 'demo-ruby', slogan: 'Look after each other.', policy: 'Free warm fuzzies for every neighbour', memberIds: [], colour: '#fbbf24' },
      { id: 'demo-p4', name: 'The Quiet Ideas Party', leaderId: 'demo-finn', slogan: 'Think first, then act.', policy: 'A new library corner in every home', memberIds: [], colour: '#7c5cbf' }
    ];
    var election = createElection(4, 'Demo Election');
    election.parties = demoParties.map(function (p) {
      return { partyId: p.id, name: p.name, leaderId: p.leaderId, slogan: p.slogan, policy: p.policy, memberIds: [], colour: p.colour, logoId: defaultPartyLogoId(p.id) };
    });
    state = {
      islandName: 'Demo Island',
      islanders: demoIslanders,
      parties: demoParties,
      elections: [election],
      activeElectionId: election.id,
      createdAt: Date.now(),
      islandFlagId: null
    };
    /* Votes are generated after the demo islanders are in state,
       since generateVotes ranks a candidate for every islander. */
    election.votes = generateVotes(election);
    /* A demo referendum, already counted, so the feature is visible
       in the demo: the Big Plans and Fun parties back the beach,
       the Kind Island party is undecided, and the Quiet Ideas
       party is against it. */
    var demoReferendum = createReferendum('Should Demo Island build a new beach?');
    demoReferendum.stances = { 'demo-p1': 'yes', 'demo-p2': 'yes', 'demo-p3': 'maybe', 'demo-p4': 'no' };
    demoReferendum.votes = generateReferendumVotes(demoReferendum);
    demoReferendum.result = tallyReferendumVotes(demoReferendum);
    demoReferendum.countedAt = Date.now();
    state.referendums = [demoReferendum];
    normaliseState();
    save();
    clearWizardDraft();
    showMainPage();
  }

  /* Warnings collected while cleaning a loaded file, so the load
     can report what was dropped or reset instead of failing. */
  var normaliseWarnings = [];

  /* Make sure the state has a first-used date and a valid active
     election. Used after loading a save and on Finish. */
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
      });
      state.partyLogoScheme = 2;
    }

    if (!isRecord(state)) throw new Error('The data file must contain a JSON object.');
    if (Number(state.formatVersion) > 1) throw new Error('This data file was made by a newer version of the app.');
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
      if (typeof entry.titleKey !== 'string' || !entry.titleKey.trim()) entry.titleKey = entry.title.toLocaleLowerCase();
      entry.titleKey = entry.titleKey.trim().toLocaleLowerCase();
      if (typeof entry.holderId !== 'string') entry.holderId = '';
      if (typeof entry.holderName !== 'string') entry.holderName = '';
      if (typeof entry.retiredAt !== 'number' || !isFinite(entry.retiredAt) || entry.retiredAt <= 0) entry.retiredAt = Date.now();
      return true;
    });

    /* Official notes: a free-text note per official (per term), keyed
       by the term id ('election:<id>' or 'transfer:<id>'). Anything
       that is not a string is dropped, so an old or hand-edited save
       cannot break the history page. */
    if (!isRecord(state.officialNotes) || Array.isArray(state.officialNotes)) state.officialNotes = {};
    Object.keys(state.officialNotes).forEach(function (key) {
      var note = state.officialNotes[key];
      if (typeof note !== 'string') { delete state.officialNotes[key]; return; }
      var cleanKey = key.trim();
      if (!cleanKey) { delete state.officialNotes[key]; return; }
      if (cleanKey !== key) {
        if (typeof state.officialNotes[cleanKey] !== 'string') state.officialNotes[cleanKey] = note;
        delete state.officialNotes[key];
      }
    });

    /* Office renames: a display name per office, keyed by the
       lowercased original title. The original title stays the
       office's identity, so a rename only changes what the office is
       called going forward; history and stored records keep the
       original. Bad values are dropped. */
    if (!isRecord(state.officeRenames) || Array.isArray(state.officeRenames)) state.officeRenames = {};
    Object.keys(state.officeRenames).forEach(function (key) {
      var renamed = state.officeRenames[key];
      if (typeof renamed !== 'string' || !renamed.trim()) { delete state.officeRenames[key]; return; }
      var cleanRenameKey = key.trim().toLocaleLowerCase();
      if (!cleanRenameKey) { delete state.officeRenames[key]; return; }
      if (cleanRenameKey !== key) {
        if (typeof state.officeRenames[cleanRenameKey] !== 'string') state.officeRenames[cleanRenameKey] = renamed.trim();
        delete state.officeRenames[key];
      } else {
        state.officeRenames[key] = renamed.trim();
      }
    });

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
      if (typeof entry.titleKey !== 'string' || !entry.titleKey.trim()) entry.titleKey = entry.title.toLocaleLowerCase();
      entry.titleKey = entry.titleKey.trim().toLocaleLowerCase();
      if (typeof entry.fromId !== 'string') entry.fromId = '';
      if (typeof entry.fromName !== 'string') entry.fromName = '';
      if (typeof entry.toId !== 'string') entry.toId = '';
      if (typeof entry.toName !== 'string') entry.toName = '';
      if (typeof entry.transferredAt !== 'number' || !isFinite(entry.transferredAt) || entry.transferredAt <= 0) return false;
      if (typeof entry.electionId !== 'string') entry.electionId = '';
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
    if (droppedResidents > 0) normaliseWarnings.push(droppedResidents + (droppedResidents === 1 ? ' resident' : ' residents') + ' could not be read, so ' + (droppedResidents === 1 ? 'it was' : 'they were') + ' left out.');
    state.islanders.forEach(function (islander, index) {
      islander.name = islander.name.trim();
      islander.family = TYPE_TO_FAMILY[islander.type];
      setUniqueId(islander, 'm', islanderIds);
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
    if (droppedParties > 0) normaliseWarnings.push(droppedParties + (droppedParties === 1 ? ' party' : ' parties') + ' could not be read, so ' + (droppedParties === 1 ? 'it was' : 'they were') + ' left out.');
    state.parties.forEach(function (party, index) {
      setUniqueId(party, 'p', partyIds);
      if (typeof party.name !== 'string') party.name = '';
      if (typeof party.leaderId !== 'string' || !islanderIds[party.leaderId]) party.leaderId = '';
      if (typeof party.slogan !== 'string') party.slogan = '';
      if (typeof party.policy !== 'string') party.policy = '';
      ensureArray(party, 'memberIds', 'Party members');
      party.memberIds = party.memberIds.filter(function (id, memberIndex, members) {
        return typeof id === 'string' && !!islanderIds[id] && members.indexOf(id) === memberIndex;
      });
      if (party.leaderId && party.memberIds.indexOf(party.leaderId) === -1) party.memberIds.push(party.leaderId);
      if (!isRecord(party.swing)) party.swing = {};
      if (!validColour(party.colour) || !partyColourPasses(party.colour)) {
        if (validColour(party.colour)) normaliseWarnings.push((party.name || 'A party') + ' had a colour without enough contrast for its text, so it was replaced.');
        party.colour = DEFAULT_PARTY_COLOURS[index % DEFAULT_PARTY_COLOURS.length];
      }
      if (!Number.isInteger(party.logoId) || party.logoId < 0 || party.logoId >= PARTY_LOGO_COUNT) party.logoId = defaultPartyLogoId(party.id);
    });

    state.parties.forEach(function (party) {
      var swing = {};
      Object.keys(party.swing).forEach(function (targetId) {
        if (!partyIds[targetId]) return;
        var value = Number(party.swing[targetId]);
        if (!isFinite(value)) return;
        swing[targetId] = Math.max(-2, Math.min(2, Math.round(value)));
      });
      party.swing = swing;
    });

    var electionIds = Object.create(null);
    var droppedElections = 0;
    state.elections = state.elections.filter(function (election) {
      if (!isRecord(election)) { droppedElections++; return false; }
      return true;
    });
    if (droppedElections > 0) normaliseWarnings.push(droppedElections + (droppedElections === 1 ? ' election' : ' elections') + ' could not be read, so ' + (droppedElections === 1 ? 'it was' : 'they were') + ' left out.');
    state.elections.forEach(function (election, electionIndex) {
      setUniqueId(election, 'e', electionIds);
      if (typeof election.name !== 'string' || !election.name.trim()) election.name = 'Election ' + (electionIndex + 1);
      if (!isValidCandidateCount(election.candidateCount)) election.candidateCount = DEFAULT_CANDIDATE_COUNT;
      if (typeof election.createdAt !== 'number' || !isFinite(election.createdAt) || election.createdAt <= 0) election.createdAt = state.createdAt;
      if (typeof election.countedAt !== 'number' || !isFinite(election.countedAt) || election.countedAt <= 0) election.countedAt = null;
      if (typeof election.winnerTitle !== 'string' || !election.winnerTitle) election.winnerTitle = 'Mayor';
      if (typeof election.voteMode !== 'string' || (election.voteMode !== 'manual' && election.voteMode !== 'auto')) election.voteMode = 'auto';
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
        election.parties.push({ partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: election.parties.length % PARTY_LOGO_COUNT, swing: {} });
      }
      if (election.parties.length > election.candidateCount) election.parties.length = election.candidateCount;

      var candidateIds = [];
      var usedPartyIds = Object.create(null);
      var usedLeaderIds = Object.create(null);
      election.parties.forEach(function (slot, index) {
        if (!isRecord(slot)) {
          normaliseWarnings.push('A party slot in ' + election.name + ' could not be read, so it was reset.');
          election.parties[index] = { partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: index % PARTY_LOGO_COUNT, swing: {} };
          slot = election.parties[index];
        }
        if (typeof slot.partyId !== 'string' || !partyIds[slot.partyId] || usedPartyIds[slot.partyId]) slot.partyId = '';
        if (slot.partyId) usedPartyIds[slot.partyId] = true;
        if (typeof slot.name !== 'string') slot.name = '';
        if (!slot.name && slot.partyId) {
          var linkedName = partyById(slot.partyId);
          if (linkedName) slot.name = linkedName.name;
        }
        if (typeof slot.slogan !== 'string') slot.slogan = '';
        if (typeof slot.policy !== 'string') slot.policy = '';
        /* A counted election keeps its winner even after that
           islander is deleted: the winner's name stays on the
           result and in history, as a former islander. The slot
           keeps the id so the stored rounds still match. */
        var isPreservedWinner = election.countResult && isRecord(election.countResult) &&
          typeof election.countResult.winner === 'string' &&
          election.countResult.winner === slot.leaderId && !islanderIds[slot.leaderId];
        if (typeof slot.leaderId !== 'string' || (!islanderIds[slot.leaderId] && !isPreservedWinner) || usedLeaderIds[slot.leaderId]) slot.leaderId = '';
        if (slot.leaderId) {
          usedLeaderIds[slot.leaderId] = true;
          candidateIds.push(slot.leaderId);
        }
        ensureArray(slot, 'memberIds', 'Election party members');
        slot.memberIds = slot.memberIds.filter(function (id, memberIndex, members) {
          return typeof id === 'string' && !!islanderIds[id] && members.indexOf(id) === memberIndex;
        });
        if (slot.leaderId && slot.memberIds.indexOf(slot.leaderId) === -1) slot.memberIds.push(slot.leaderId);
        if (!isRecord(slot.swing)) slot.swing = {};
        var slotSwing = {};
        Object.keys(slot.swing).forEach(function (targetId) {
          if (!partyIds[targetId]) return;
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
          slot.isDraft = !slot.partyId && !!(slot.name || slot.leaderId || slot.slogan || slot.policy || slot.memberIds.length);
        }
        if (slot.partyId) slot.isDraft = false;
      });

      if (!isRecord(election.votes)) election.votes = {};
      var normalizedVotes = {};
      Object.keys(election.votes).forEach(function (voterId) {
        if (!islanderIds[voterId] || !Array.isArray(election.votes[voterId])) return;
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
      } else {
        election.winnerId = null;
        election.winnerName = null;
        election.countedAt = null;
        /* A result that did not survive leaves no preserved
           winner: any slot leader who is no longer an islander
           is cleared so the lineup can be rebuilt. */
        election.parties.forEach(function (slot) {
          if (slot.leaderId && !islanderIds[slot.leaderId]) slot.leaderId = '';
        });
      }
      if (!election.countResult) election.resultStale = false;
      else if (typeof election.resultStale !== 'boolean') election.resultStale = false;
    });
    if (!electionById(state.activeElectionId)) {
      state.activeElectionId = state.elections.length > 0 ? state.elections[0].id : null;
    }

    /* Referendums: a Yes/No vote on a question, just for the
       record. Stances name a real party and are Yes, No or Maybe;
       anything else is Maybe. Votes name a real islander and are
       Yes or No. A counted referendum keeps its result, recomputed
       from the votes that remain so the tally always matches. */
    var referendumIds = Object.create(null);
    var droppedReferendums = 0;
    state.referendums = state.referendums.filter(function (ref) {
      if (!isRecord(ref)) { droppedReferendums++; return false; }
      return true;
    });
    if (droppedReferendums > 0) normaliseWarnings.push(droppedReferendums + (droppedReferendums === 1 ? ' referendum' : ' referendums') + ' could not be read, so ' + (droppedReferendums === 1 ? 'it was' : 'they were') + ' left out.');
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
        if (!partyIds[partyId]) return;
        var stance = ref.stances[partyId];
        cleanStances[partyId] = stance === 'yes' || stance === 'no' ? stance : 'maybe';
      });
      ref.stances = cleanStances;
      if (!isRecord(ref.votes)) ref.votes = {};
      var cleanVotes = {};
      Object.keys(ref.votes).forEach(function (voterId) {
        if (!islanderIds[voterId]) return;
        if (ref.votes[voterId] === 'yes' || ref.votes[voterId] === 'no') cleanVotes[voterId] = ref.votes[voterId];
      });
      ref.votes = cleanVotes;
      if (isRecord(ref.result) && isFinite(ref.result.yes) && isFinite(ref.result.no)) {
        ref.result = tallyReferendumVotes(ref);
        if (!ref.countedAt) ref.countedAt = Date.now();
      } else {
        ref.result = null;
        ref.countedAt = null;
      }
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
        var termId = holder.transfer ? 'transfer:' + holder.transfer.id : 'election:' + holder.election.id;
        if (migratedKeys[termId]) return;
        migratedKeys[termId] = true;
        var title = typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : String(holder.election.winnerTitle || 'Mayor').trim();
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
      if (typeof entry.titleKey !== 'string' || !entry.titleKey.trim()) entry.titleKey = entry.title.toLocaleLowerCase();
      entry.titleKey = entry.titleKey.trim().toLocaleLowerCase();
      if (endedOfficeKeys[entry.titleKey]) return false;
      endedOfficeKeys[entry.titleKey] = true;
      if (typeof entry.endedAt !== 'number' || !isFinite(entry.endedAt) || entry.endedAt <= 0) entry.endedAt = Date.now();
      if (typeof entry.lastHolderId !== 'string') entry.lastHolderId = '';
      if (typeof entry.lastHolderName !== 'string') entry.lastHolderName = '';
      if (typeof entry.lastTermId !== 'string') entry.lastTermId = '';
      /* A counted election after the ending rebuilds the office, so
         the entry is stale and can go. */
      var rebuilt = state.elections.some(function (election) {
        return election.countedAt && election.winnerName &&
          titleKeyOf(election.winnerTitle) === entry.titleKey &&
          election.countedAt > entry.endedAt;
      });
      return !rebuilt;
    });

    /* Prune retirements and notes whose term no longer exists (the
       election was deleted, or its result was lost when a candidate
       was removed). Otherwise orphaned records pile up in the save
       and can never be reached again. */
    var liveTermIds = Object.create(null);
    state.elections.forEach(function (election) {
      if (election.countedAt && election.winnerName) liveTermIds['election:' + election.id] = true;
    });
    (state.transfers || []).forEach(function (transfer) {
      if (transfer.id) liveTermIds['transfer:' + transfer.id] = true;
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
  function officeDisplayTitle(titleKey, fallbackTitle) {
    var renames = state.officeRenames || {};
    var renamed = renames[titleKey];
    if (typeof renamed === 'string' && renamed.trim()) return renamed.trim();
    return fallbackTitle;
  }

  function retirementFor(termId) {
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
  function isOfficeEnded(titleKey) {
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

  /* Rebuild an ended office when an election for its title is
     counted: drop the ended entry so the office reappears with the
     new winner. Called from the count finalisation paths. */
  function rebuildOfficeIfEnded(election) {
    var key = titleKeyOf(election.winnerTitle);
    if (!isOfficeEnded(key)) return;
    state.endedOffices = (state.endedOffices || []).filter(function (entry) { return entry.titleKey !== key; });
  }

  /* The latest result for each office, with the most recently counted
     election taking precedence when an office has been elected more than once. */
  function getCurrentLeaders() {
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
      if (isOfficeEnded(titleKey)) return;
      var holder = currentHolderForTitle(titleKey);
      if (!holder) return;
      /* A retired occupier leaves the office vacant: no leader for
         this title until the next election for it. */
      if (retirementFor(holder.termId)) return;
      leaders.push({
        election: holder.election,
        islander: holder.islander,
        title: title,
        displayTitle: officeDisplayTitle(titleKey, title),
        winnerId: holder.winnerId,
        winnerName: holder.winnerName,
        transfer: holder.transfer
      });
    });
    return leaders.slice(0, 3);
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
  function latestTransferForTitle(titleKey, election) {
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
  function transferBlockedByRetirement(transfer, election) {
    var base = retirementFor('election:' + election.id);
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
  function currentHolderForTitle(titleKey) {
    var election = latestCountedElectionForTitle(titleKey);
    if (!election) return null;
    var transfer = latestTransferForTitle(titleKey, election);
    if (transfer && transferBlockedByRetirement(transfer, election)) transfer = null;
    if (transfer) {
      return {
        election: election,
        transfer: transfer,
        termId: 'transfer:' + transfer.id,
        islander: islanderById(transfer.toId) || null,
        winnerId: transfer.toId,
        winnerName: transfer.toName
      };
    }
    return {
      election: election,
      transfer: null,
      termId: 'election:' + election.id,
      islander: islanderById(election.winnerId) || null,
      winnerId: election.winnerId || '',
      winnerName: election.winnerName
    };
  }

  /* Offices left vacant by retiring the occupier. A title that has
     never been elected is not counted: it has no leader yet, but
     nobody vacated it. */
  function countRetirementVacancies() {
    return listOffices().filter(function (office) {
      var holder = currentHolderForTitle(office.titleKey);
      return !!holder && !!retirementFor(holder.termId);
    }).length;
  }

  /* The person currently leading an office, or null when the office
     is vacant: no election has been counted for it yet, or the
     latest occupier was retired. */
  function currentLeaderForTitle(titleKey) {
    var holder = currentHolderForTitle(titleKey);
    if (!holder) return null;
    if (retirementFor(holder.termId)) return null;
    return holder;
  }

  /* The other members of the current holder's party, who a position
     can be transferred to. The standalone party record is preferred;
     the election slot's copied members are the fallback when the
     party record is gone. */
  function transferCandidatesForTitle(titleKey) {
    var holder = currentHolderForTitle(titleKey);
    if (!holder || !holder.election) return [];
    var party = winningPartyOf(holder.election);
    if (!party) return [];
    var memberIds = [];
    if (party.partyId) {
      var record = partyById(party.partyId);
      if (record && Array.isArray(record.memberIds)) memberIds = record.memberIds.slice();
    }
    if (!memberIds.length && Array.isArray(party.memberIds)) memberIds = party.memberIds.slice();
    return memberIds.filter(function (id) { return id && id !== holder.winnerId; })
      .map(function (id) { return islanderById(id); })
      .filter(function (person) { return !!person; });
  }

  /* All office titles ever used, from every election's winner title
     (counted or not), deduped case-insensitively. Display casing comes
     from the most recent election using that title. */
  function listOffices() {
    var byKey = Object.create(null);
    var sorted = state.elections.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    sorted.forEach(function (election) {
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var key = title.toLocaleLowerCase();
      if (!byKey[key]) byKey[key] = { title: title, titleKey: key, displayTitle: officeDisplayTitle(key, title) };
    });
    var offices = Object.keys(byKey).map(function (key) { return byKey[key]; })
      /* An ended office is deleted from the Manage officials page,
         so it is not listed until a new counted election rebuilds it. */
      .filter(function (office) { return !isOfficeEnded(office.titleKey); });
    offices.sort(function (a, b) {
      var at = a.title.toLocaleLowerCase();
      var bt = b.title.toLocaleLowerCase();
      return at < bt ? -1 : (at > bt ? 1 : 0);
    });
    return offices;
  }

  /* The latest counted election for an office title. Retirement is
     checked separately, so a retired occupier's last election is
     still findable here. */
  function latestCountedElectionForTitle(titleKey) {
    var counted = state.elections.filter(function (e) {
      return e.countedAt && e.winnerName && titleKeyOf(e.winnerTitle) === titleKey;
    });
    counted.sort(function (a, b) { return b.countedAt - a.countedAt; });
    return counted[0] || null;
  }

  /* Which office is waiting for a retire confirmation on the Manage
     officials page. Only one confirmation is shown at a time. */
  var pendingRetireTitleKey = null;

  /* Which office is waiting to be renamed on the Manage officials
     page. Only one rename form is shown at a time. */
  var pendingRenameTitleKey = null;

  /* Which office is waiting for an End role confirmation on the
     Manage officials page. Only one confirmation is shown at a time. */
  var pendingEndRoleTitleKey = null;

  /* Which official (term) on the History page is having its note
     edited, and which office on the Manage officials page is having
     its position transferred. Only one editor is open at a time. */
  var pendingNoteTermId = null;
  var pendingTransferTitleKey = null;
  var pendingTransferCandidateId = null;

  /* Retire the occupier of an office (the person), not the office
     itself. The office is vacant until the next election for that
     title, and the title stays free for future elections. */
  function retireOccupier(titleKey) {
    var holder = currentLeaderForTitle(titleKey);
    if (!holder) return;
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office || retirementFor(holder.termId)) return;
    state.retirements.push({
      termId: holder.termId,
      title: office.title,
      titleKey: titleKey,
      holderId: holder.winnerId || '',
      holderName: holder.winnerName || '',
      retiredAt: Date.now()
    });
    pendingEndRoleTitleKey = null;
    pendingRetireTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* End a role permanently. The office card is deleted from the
     Manage officials page, but past history is not changed. The
     title stays free, and a new counted election for it rebuilds
     the office. There is no undo. The occupier is already retired
     (or never existed), so this does not touch retirements. */
  function endRole(titleKey) {
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office || isOfficeEnded(titleKey)) return;
    var lastHolder = currentHolderForTitle(titleKey);
    state.endedOffices.push({
      title: office.title,
      titleKey: titleKey,
      endedAt: Date.now(),
      lastHolderId: lastHolder ? (lastHolder.winnerId || '') : '',
      lastHolderName: lastHolder ? (lastHolder.winnerName || '') : '',
      lastTermId: lastHolder ? (lastHolder.termId || '') : ''
    });
    pendingEndRoleTitleKey = null;
    pendingRetireTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* Hand a position from its current holder to another member of the
     holder's party. The election record itself is not changed: the
     original winner stays the election winner. */
  function transferOffice(titleKey, toId) {
    var holder = currentLeaderForTitle(titleKey);
    var candidate = islanderById(toId);
    if (!holder || !candidate) return;
    if (holder.winnerId === toId) return;
    state.transfers.push({
      id: uid('t'),
      title: holder.election.winnerTitle,
      titleKey: titleKey,
      fromId: holder.winnerId,
      fromName: holder.winnerName,
      toId: candidate.id,
      toName: candidate.name,
      transferredAt: Date.now(),
      electionId: holder.election.id
    });
    pendingEndRoleTitleKey = null;
    pendingTransferTitleKey = null;
    pendingTransferCandidateId = null;
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
  }

  /* Return focus to an office card's Rename button after the rename
     form closes. */
  function focusOfficeRenameButton(titleKey) {
    var rows = document.querySelectorAll('.leadership-office');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-title-key') !== titleKey) continue;
      var btn = rows[i].querySelector('.office-rename-btn');
      if (btn) btn.focus();
      return;
    }
  }

  /* Rename an office's display name. The original title stays the
     office's identity: history, results and stored records keep it,
     and only the office's name going forward changes. Renaming back
     to the original clears the rename. */
  function saveOfficeRename(titleKey, rawValue, errorEl) {
    if (!state.officeRenames || typeof state.officeRenames !== 'object' || Array.isArray(state.officeRenames)) state.officeRenames = {};
    var value = String(rawValue == null ? '' : rawValue).trim();
    var offices = listOffices();
    var office = null;
    for (var i = 0; i < offices.length; i++) {
      if (offices[i].titleKey === titleKey) { office = offices[i]; break; }
    }
    if (!office) {
      pendingRenameTitleKey = null;
      renderOfficialsList();
      return;
    }
    if (!value) {
      errorEl.textContent = 'Give the office a name.';
      errorEl.hidden = false;
      return;
    }
    var lower = value.toLocaleLowerCase();
    if (lower === titleKey) {
      delete state.officeRenames[titleKey];
    } else {
      var clash = null;
      for (var j = 0; j < offices.length; j++) {
        if (offices[j].titleKey === titleKey) continue;
        if (offices[j].titleKey === lower || offices[j].displayTitle.toLocaleLowerCase() === lower) { clash = offices[j]; break; }
      }
      if (clash) {
        errorEl.textContent = 'There is already an office called ' + clash.displayTitle + '. Choose a different name.';
        errorEl.hidden = false;
        return;
      }
      state.officeRenames[titleKey] = value;
    }
    pendingRenameTitleKey = null;
    save();
    renderOfficialsPage();
    renderMainPage();
    focusOfficeRenameButton(titleKey);
  }

  /* The offices list on the Manage officials page: every office
     title, its status, its current holder (or Vacant), and Retire,
     End role or Transfer buttons. A retired occupier leaves the
     office vacant; the title stays free for a future election. */
  function renderOfficialsPage() {
    var offices = listOffices();
    var vacantCount = countRetirementVacancies();
    var officialsTitle = multiLeadershipMode ? 'Manage officials' : 'Manage official';
    $('officialsPageTitle').textContent = officialsTitle;
    officialsPageEl.setAttribute('aria-label', officialsTitle);
    $('officialsCountSub').textContent = offices.length + (offices.length === 1 ? ' office' : ' offices') +
      (vacantCount > 0 ? ', ' + vacantCount + ' vacant' : '');
    renderOfficialsList();
  }

  function renderOfficialsList() {
    var container = $('officialsList');
    if (!container) return;
    container.innerHTML = '';
    var offices = listOffices();
    if (offices.length === 0) {
      var hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.textContent = 'No offices yet. Offices appear here once an election has a winner title.';
      container.appendChild(hint);
      return;
    }
    var heading = document.createElement('p');
    heading.className = 'leadership-offices-title';
    heading.textContent = 'Offices';
    container.appendChild(heading);
    offices.forEach(function (office) {
      /* holder is the current leader, or null when the office is
         vacant. lastHolder is the latest occupier regardless, so a
         vacant office can still show who held it last. */
      var holder = currentLeaderForTitle(office.titleKey);
      var lastHolder = currentHolderForTitle(office.titleKey);
      var retirement = lastHolder ? retirementFor(lastHolder.termId) : null;
      var vacant = !holder;
      var holderName = holder ? (holder.islander ? displayName(holder.islander) : holder.winnerName) : '';
      var party = holder ? winningPartyOf(holder.election) : null;
      var colour = party ? partyColour(party) : '';
      var candidates = holder ? transferCandidatesForTitle(office.titleKey) : [];
      var row = document.createElement('div');
      row.className = 'leadership-office' + (vacant ? ' is-vacant' : '');
      row.setAttribute('data-title-key', office.titleKey);
      if (!vacant && colour) row.style.setProperty('--office-colour', colour);
      var band = document.createElement('div');
      band.className = 'leadership-office-band';
      band.setAttribute('aria-hidden', 'true');
      row.appendChild(band);
      var head = document.createElement('div');
      head.className = 'leadership-office-head';
      var name = document.createElement('span');
      name.className = 'leadership-office-title';
      name.textContent = office.displayTitle;
      head.appendChild(name);
      var status = document.createElement('span');
      status.className = 'leadership-office-status' + (vacant ? ' is-vacant' : ' is-active');
      status.textContent = vacant ? 'Vacant' : 'Active';
      head.appendChild(status);
      row.appendChild(head);
      var profile = document.createElement('div');
      profile.className = 'leadership-office-profile';
      if (holder && holder.islander) profile.appendChild(createTemplateAvatar(holder.islander, 'large', colour));
      var profileCopy = document.createElement('div');
      profileCopy.className = 'leadership-office-profile-copy';
      var holderEl = document.createElement('h3');
      holderEl.className = 'leadership-office-holder';
      holderEl.textContent = holderName || 'Vacant';
      profileCopy.appendChild(holderEl);
      if (party && party.name) {
        var partyLine = document.createElement('p');
        partyLine.className = 'leadership-office-party';
        partyLine.appendChild(createPartyLogo(colour, party.logoId, 'small'));
        partyLine.appendChild(document.createTextNode(' ' + party.name));
        profileCopy.appendChild(partyLine);
      }
      profile.appendChild(profileCopy);
      row.appendChild(profile);
      var detail = document.createElement('p');
      detail.className = 'leadership-office-detail';
      if (holder && holder.transfer) {
        detail.textContent = 'Held by ' + holderName + ' · Transferred from ' + holder.transfer.fromName + ' on ' + formatShortDate(holder.transfer.transferredAt);
      } else if (holder) {
        detail.textContent = 'Held by ' + holderName + ' · Elected ' + formatShortDate(holder.election.countedAt);
      } else if (retirement) {
        detail.textContent = 'Last held by ' + (retirement.holderName || (lastHolder ? lastHolder.winnerName : '')) + ' · Vacant since ' + formatShortDate(retirement.retiredAt);
      } else {
        detail.textContent = 'No leader yet';
      }
      row.appendChild(detail);
      if (pendingRetireTitleKey === office.titleKey) {
        var confirm = document.createElement('div');
        confirm.className = 'delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Retire ' + holderName + ' as ' + office.displayTitle + '? ' + holderName + ' will no longer be shown as the leader, and the office will be vacant until the next ' + office.displayTitle + ' election. The title can still be used for future elections. This cannot be undone.';
        confirm.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () {
          pendingRetireTitleKey = null;
          renderOfficialsList();
        });
        var retireBtn = document.createElement('button');
        retireBtn.type = 'button';
        retireBtn.className = 'btn btn-danger';
        retireBtn.textContent = 'Retire ' + holderName;
        retireBtn.addEventListener('click', function () { retireOccupier(office.titleKey); });
        actions.appendChild(cancelBtn);
        actions.appendChild(retireBtn);
        confirm.appendChild(actions);
        row.appendChild(confirm);
      } else if (pendingEndRoleTitleKey === office.titleKey) {
        var endConfirm = document.createElement('div');
        endConfirm.className = 'delete-confirm';
        var endConfirmText = document.createElement('p');
        if (retirement) {
          var endedHolderName = retirement.holderName || (lastHolder ? lastHolder.winnerName : '');
          endConfirmText.textContent = 'End the ' + office.displayTitle + ' role? This permanently deletes this office. ' + endedHolderName + '\'s time as ' + office.displayTitle + ' will stay in the history, but the role will be gone. This cannot be undone. You can create a new election for the ' + office.displayTitle + ' office later, but it will start fresh and will not be linked to the past holders.';
        } else {
          endConfirmText.textContent = 'End the ' + office.displayTitle + ' role? This permanently deletes this office. Past history will not change. You can create a new election for the ' + office.displayTitle + ' office later, but it will start fresh and will not be linked to past history. This cannot be undone.';
        }
        endConfirm.appendChild(endConfirmText);
        var endActions = document.createElement('div');
        endActions.className = 'form-actions';
        var endCancelBtn = document.createElement('button');
        endCancelBtn.type = 'button';
        endCancelBtn.className = 'btn btn-secondary';
        endCancelBtn.textContent = 'Cancel';
        endCancelBtn.addEventListener('click', function () {
          pendingEndRoleTitleKey = null;
          renderOfficialsList();
        });
        var endRoleBtn = document.createElement('button');
        endRoleBtn.type = 'button';
        endRoleBtn.className = 'btn btn-danger';
        endRoleBtn.textContent = 'End role';
        endRoleBtn.addEventListener('click', function () { endRole(office.titleKey); });
        endActions.appendChild(endCancelBtn);
        endActions.appendChild(endRoleBtn);
        endConfirm.appendChild(endActions);
        row.appendChild(endConfirm);
      } else if (pendingRenameTitleKey === office.titleKey) {
        /* Rename this office's display name. The original title stays
           the identity, so history and stored records keep it. */
        var renameForm = document.createElement('div');
        renameForm.className = 'office-rename-form';
        var renameInput = document.createElement('input');
        renameInput.type = 'text';
        renameInput.className = 'office-rename-input';
        renameInput.value = office.displayTitle;
        renameInput.setAttribute('aria-label', 'New name for the ' + office.displayTitle + ' office');
        var renameError = document.createElement('p');
        renameError.className = 'field-error office-rename-error';
        renameError.hidden = true;
        renameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); saveOfficeRename(office.titleKey, renameInput.value, renameError); }
        });
        renameForm.appendChild(renameInput);
        renameForm.appendChild(renameError);
        var renameActions = document.createElement('div');
        renameActions.className = 'form-actions';
        var renameSaveBtn = document.createElement('button');
        renameSaveBtn.type = 'button';
        renameSaveBtn.className = 'btn btn-primary';
        renameSaveBtn.textContent = 'Save';
        renameSaveBtn.addEventListener('click', function () { saveOfficeRename(office.titleKey, renameInput.value, renameError); });
        var renameCancelBtn = document.createElement('button');
        renameCancelBtn.type = 'button';
        renameCancelBtn.className = 'btn btn-secondary';
        renameCancelBtn.textContent = 'Cancel';
        renameCancelBtn.addEventListener('click', function () {
          pendingRenameTitleKey = null;
          renderOfficialsList();
          focusOfficeRenameButton(office.titleKey);
        });
        renameActions.appendChild(renameSaveBtn);
        renameActions.appendChild(renameCancelBtn);
        renameForm.appendChild(renameActions);
        row.appendChild(renameForm);
      } else {
        var rowActions = document.createElement('div');
        rowActions.className = 'leadership-office-actions';
        var renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'btn btn-secondary office-rename-btn';
        renameBtn.textContent = 'Rename';
        renameBtn.setAttribute('data-title-key', office.titleKey);
        renameBtn.setAttribute('aria-label', 'Rename the ' + office.displayTitle + ' office');
        renameBtn.addEventListener('click', function () {
          pendingRetireTitleKey = null;
          pendingEndRoleTitleKey = null;
          pendingTransferTitleKey = null;
          pendingTransferCandidateId = null;
          pendingRenameTitleKey = office.titleKey;
          renderOfficialsList();
          var input = document.querySelector('.office-rename-input');
          if (input) input.focus();
        });
        rowActions.appendChild(renameBtn);
        if (holder) {
          var transferBtn = document.createElement('button');
          transferBtn.type = 'button';
          transferBtn.className = 'btn btn-secondary';
          transferBtn.textContent = 'Transfer';
          transferBtn.disabled = candidates.length === 0;
          transferBtn.addEventListener('click', function () {
            pendingRetireTitleKey = null;
            pendingTransferTitleKey = office.titleKey;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            renderOfficialsList();
          });
          rowActions.appendChild(transferBtn);
          var retireActionBtn = document.createElement('button');
          retireActionBtn.type = 'button';
          retireActionBtn.className = 'btn btn-secondary';
          retireActionBtn.textContent = 'Retire';
          retireActionBtn.addEventListener('click', function () {
            pendingTransferTitleKey = null;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            pendingRetireTitleKey = office.titleKey;
            renderOfficialsList();
          });
          rowActions.appendChild(retireActionBtn);
        } else {
          /* A vacant office has one option: End role. It permanently
             deletes the office; there is no undo. */
          var endRoleActionBtn = document.createElement('button');
          endRoleActionBtn.type = 'button';
          endRoleActionBtn.className = 'btn btn-danger';
          endRoleActionBtn.textContent = 'End role';
          endRoleActionBtn.addEventListener('click', function () {
            pendingRetireTitleKey = null;
            pendingTransferTitleKey = null;
            pendingTransferCandidateId = null;
            pendingRenameTitleKey = null;
            pendingEndRoleTitleKey = office.titleKey;
            renderOfficialsList();
          });
          rowActions.appendChild(endRoleActionBtn);
        }
        row.appendChild(rowActions);
        if (holder && candidates.length === 0) {
          var noTransfer = document.createElement('p');
          noTransfer.className = 'field-hint transfer-hint';
          noTransfer.textContent = party ? 'No other members in this party to transfer to.' : 'This official has no party to transfer within.';
          row.appendChild(noTransfer);
        }
        if (pendingTransferTitleKey === office.titleKey) {
          var picker = document.createElement('div');
          picker.className = 'transfer-picker';
          var pickerTitle = document.createElement('p');
          pickerTitle.className = 'transfer-picker-title';
          pickerTitle.textContent = 'Transfer the ' + office.displayTitle + ' office to:';
          picker.appendChild(pickerTitle);
          candidates.forEach(function (candidate) {
            var candidateBtn = document.createElement('button');
            candidateBtn.type = 'button';
            candidateBtn.className = 'transfer-candidate' + (pendingTransferCandidateId === candidate.id ? ' is-selected' : '');
            candidateBtn.setAttribute('aria-pressed', String(pendingTransferCandidateId === candidate.id));
            candidateBtn.appendChild(createTemplateAvatar(candidate, 'small', colour));
            var candidateName = document.createElement('span');
            candidateName.textContent = displayName(candidate);
            candidateBtn.appendChild(candidateName);
            candidateBtn.addEventListener('click', function () {
              pendingTransferCandidateId = candidate.id;
              renderOfficialsList();
            });
            picker.appendChild(candidateBtn);
          });
          var selected = pendingTransferCandidateId ? islanderById(pendingTransferCandidateId) : null;
          if (selected) {
            var confirmRow = document.createElement('div');
            confirmRow.className = 'transfer-confirm';
            var confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'btn btn-primary';
            confirmBtn.textContent = 'Transfer to ' + selected.name;
            confirmBtn.addEventListener('click', function () { transferOffice(office.titleKey, selected.id); });
            var pickerCancel = document.createElement('button');
            pickerCancel.type = 'button';
            pickerCancel.className = 'btn btn-secondary';
            pickerCancel.textContent = 'Cancel';
            pickerCancel.addEventListener('click', function () {
              pendingTransferTitleKey = null;
              pendingTransferCandidateId = null;
              renderOfficialsList();
            });
            confirmRow.appendChild(confirmBtn);
            confirmRow.appendChild(pickerCancel);
            picker.appendChild(confirmRow);
          } else {
            var closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'btn btn-secondary';
            closeBtn.textContent = 'Cancel';
            closeBtn.addEventListener('click', function () {
              pendingTransferTitleKey = null;
              pendingTransferCandidateId = null;
              renderOfficialsList();
            });
            picker.appendChild(closeBtn);
          }
          row.appendChild(picker);
        }
      }
      container.appendChild(row);
    });
  }

  /* ---------- Auto-fill (ported from the main site) ---------- */

  function seededRandom(key) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /* Personality family, party swing and jitter shape preferences. */
  function scoreCandidateForVoter(cand, voter) {
    var prio = FAMILY_PRIORITY[voter.family] || Object.keys(PERSONALITIES);
    var familyScore = 4 - prio.indexOf(cand.family);
    var jitter = seededRandom(voter.name + '|' + cand.name) * 2 + Math.random() * 2;
    return familyScore + jitter;
  }

  /* The word for a swing value: -2 to +2, one point per step. */
  function swingWord(v) {
    if (v <= -2) return 'Strongly against';
    if (v === -1) return 'Against';
    if (v === 1) return 'Favourable';
    if (v >= 2) return 'Strongly favourable';
    return 'Neutral';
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

  /* The candidate ids (party leaders) for an election, in party order. */
  function getCandidateIds(election) {
    return election.parties.map(function (p) { return p.leaderId; }).filter(function (id) { return !!id; });
  }

  /* Generate every voter's ranking from the algorithm. Party loyalty
     comes first: if the voter leads a party in this election, they put
     themselves first; if they are a member of a running party, that
     party's candidate goes first, regardless of personality family.
     Everyone else is scored by family closeness and party swing, with
     seeded and random jitters to vary generated ballots. */
  function generateVotes(election) {
    var candidateIds = getCandidateIds(election);
    var candidates = candidateIds.map(islanderById).filter(function (c) { return !!c; });
    var votes = {};
    state.islanders.forEach(function (voter) {
      var ranked = candidates.slice();
      var ownPartyCandidate = null;
      var ownSlot = null;
      var i;
      for (i = 0; i < election.parties.length; i++) {
        if (election.parties[i].leaderId === voter.id) { ownPartyCandidate = voter.id; ownSlot = election.parties[i]; break; }
      }
      if (!ownPartyCandidate) {
        for (i = 0; i < election.parties.length; i++) {
          var slot = election.parties[i];
          if (!slot.leaderId) continue;
          if ((slot.memberIds || []).indexOf(voter.id) !== -1) { ownPartyCandidate = slot.leaderId; ownSlot = slot; break; }
        }
      }
      /* Cache one randomised score per candidate so sorting stays
         consistent while regenerating votes can still vary. */
      var scoreByCandidate = {};
      candidates.forEach(function (cand) {
        scoreByCandidate[cand.id] =
          scoreCandidateForVoter(cand, voter) + swingBonus(ownSlot, cand, election);
      });
      function scoreWithSwing(cand) { return scoreByCandidate[cand.id]; }
      function byScore(a, b) {
        if (ownPartyCandidate) {
          if (a.id === ownPartyCandidate) return -1;
          if (b.id === ownPartyCandidate) return 1;
        }
        var sa = scoreWithSwing(a);
        var sb = scoreWithSwing(b);
        if (sb !== sa) return sb - sa;
        return a.name.localeCompare(b.name);
      }
      ranked.sort(byScore);
      /* Re-order everything below the top choice with extra seeded
         jitter, so the lower preferences differ more. */
      var top = ranked[0];
      var rest = ranked.slice(1);
      rest.sort(function (a, b) {
        var sa = scoreWithSwing(a) + seededRandom(voter.name + '|low|' + a.name) * 2;
        var sb = scoreWithSwing(b) + seededRandom(voter.name + '|low|' + b.name) * 2;
        if (sb !== sa) return sb - sa;
        return a.name.localeCompare(b.name);
      });
      ranked = top ? [top].concat(rest) : rest;
      votes[voter.id] = ranked.map(function (c) { return c.id; });
    });
    return votes;
  }

  /* Generate every voter's Yes/No from their party's stance, with
     a little randomness so results can vary between generations.
     A member of a Yes party votes Yes about 80% of the time, a
     member of a No party votes No about 80%, and a member of a
     Maybe party, or an islander with no party, splits about
     evenly, leaning a little one way or the other per person. */
  function generateReferendumVotes(ref) {
    var votes = {};
    state.islanders.forEach(function (voter) {
      var party = partyForIslander(voter.id);
      var stance = party ? referendumStanceFor(ref, party.id) : 'maybe';
      var yesChance = stance === 'yes' ? 0.8 : (stance === 'no' ? 0.2 : 0.5);
      if (stance === 'maybe') {
        yesChance += (seededRandom(voter.name + '|ref') - 0.5) * 0.2;
      }
      votes[voter.id] = Math.random() < yesChance ? 'yes' : 'no';
    });
    return votes;
  }

  /* ---------- Preferential count (ported from the main site) ---------- */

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
  function countPreferential(ballots, candidateIds, tieBreaks) {
    tieBreaks = tieBreaks || {};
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
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. ' + (islanderById(fpLoser) ? islanderById(fpLoser).name : fpLoser) + ' eliminated on first preferences (' + Math.min(fa, fb) + ' against ' + Math.max(fa, fb) + ').');
            round.eliminated = fpLoser;
            round.winner = majorityWinner || fpWinner;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
          var tb = tieBreaks[String(round.round)] || {};
          if (tb.winner && (tb.winner === a || tb.winner === b)) {
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. You picked ' + (islanderById(tb.winner) ? islanderById(tb.winner).name : tb.winner) + ' to win.');
            round.winner = tb.winner;
            round.eliminated = tb.winner === a ? b : a;
            rounds.push(round);
            return { status: 'done', rounds: rounds, formal: formal.length, informal: ballots.length - formal.length, winner: round.winner, tcp: { candidates: [a, b], counts: counts }, notes: notes, tie: null };
          }
          if (tb.eliminate && (tb.eliminate === a || tb.eliminate === b)) {
            var other = tb.eliminate === a ? b : a;
            notes.push('Tied at ' + counts[a] + ' votes each in the final round. You eliminated ' + (islanderById(tb.eliminate) ? islanderById(tb.eliminate).name : tb.eliminate) + '.');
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
          notes.push('Tied at ' + min + ' votes each in round ' + round.round + '. ' + (islanderById(toEliminate) ? islanderById(toEliminate).name : toEliminate) + ' eliminated on first preferences (' + fMin + ' against ' + Math.max.apply(null, lowest.map(function (id) { return firstPrefs[id] || 0; })) + ').');
        } else {
          var tb2 = tieBreaks[String(round.round)] || {};
          if (tb2.eliminate && lowest.indexOf(tb2.eliminate) !== -1) {
            toEliminate = tb2.eliminate;
            notes.push('Tied at ' + min + ' votes each in round ' + round.round + '. You eliminated ' + (islanderById(toEliminate) ? islanderById(toEliminate).name : toEliminate) + '.');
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

  /* Two-candidate races get one short reveal because first preferences
     are already the final count. Longer counts scale with the final margin. */
  function countDurationMs(result) {
    if (result.rounds.length === 1 && result.rounds[0].remaining.length === 2) return 8000;
    var margin = 0;
    if (result.tcp) {
      var a = result.tcp.counts[result.tcp.candidates[0]];
      var b = result.tcp.counts[result.tcp.candidates[1]];
      margin = Math.abs(a - b) / result.formal;
    } else if (result.rounds.length > 0) {
      var last = result.rounds[result.rounds.length - 1];
      var vals = Object.keys(last.counts).map(function (k) { return last.counts[k]; }).sort(function (x, y) { return y - x; });
      if (vals.length >= 2) margin = (vals[0] - vals[1]) / result.formal;
    }
    var closeness = 1 - Math.min(margin, 0.5) / 0.5;
    return Math.round((30 + closeness * 90) * 1000);
  }

  /* ---------- Pages ---------- */

  function hideAllPages() {
    onboardingEl.hidden = true;
    mainPageEl.hidden = true;
    residentPageEl.hidden = true;
    partyPageEl.hidden = true;
    electionPageEl.hidden = true;
    referendumPageEl.hidden = true;
    resultsPageEl.hidden = true;
    historyPageEl.hidden = true;
    officialsPageEl.hidden = true;
  }

  /* Move keyboard focus to the page title on navigation, so keyboard
     users do not have to Tab from the top on every page change. */
  function focusPageTitle(id) {
    var heading = $(id);
    if (heading) heading.focus();
  }

  function showMainPage() {
    hideAllPages();
    mainPageEl.hidden = false;
    renderMainPage();
    focusPageTitle('statsIslandName');
    window.scrollTo(0, 0);
  }

  function showOnboarding(page) {
    hideAllPages();
    onboardingEl.hidden = false;
    goToPage(page || 1);
  }

  function showResidentPage() {
    hideAllPages();
    residentPageEl.hidden = false;
    renderResidentPage();
    focusPageTitle('residentPageTitle');
    window.scrollTo(0, 0);
  }

  function showPartyPage() {
    hideAllPages();
    partyPageEl.hidden = false;
    renderPartyPage();
    focusPageTitle('partyPageTitle');
    window.scrollTo(0, 0);
  }

  /* Copy a party's swing into every uncounted election slot that
     uses it, regenerating auto-mode votes when the swing changed. */
  function syncPartySwingToElections(party) {
    state.elections.forEach(function (election) {
      if (election.countResult) return;
      var changed = false;
      election.parties.forEach(function (slot) {
        if (slot.partyId !== party.id) return;
        if (JSON.stringify(slot.swing || {}) !== JSON.stringify(party.swing || {})) {
          slot.swing = Object.assign({}, party.swing || {});
          changed = true;
        }
      });
      if (changed && election.voteMode === 'auto') {
        election.votes = generateVotes(election);
        election.tieBreaks = {};
      }
    });
  }

  function syncElectionSwingFromManagedParties() {
    var election = getEditingElection();
    if (!election) return;
    var changed = false;
    election.parties.forEach(function (slot) {
      if (!slot.partyId) return;
      var savedParty = partyById(slot.partyId);
      if (!savedParty) return;
      var swing = savedParty.swing || {};
      if (JSON.stringify(slot.swing || {}) !== JSON.stringify(swing)) {
        slot.swing = Object.assign({}, swing);
        changed = true;
      }
    });
    if (!changed) return;
    if (election.voteMode === 'auto') {
      election.votes = generateVotes(election);
      election.countResult = null;
      election.countedAt = null;
      election.winnerName = null;
      election.winnerId = null;
      election.tieBreaks = {};
    }
    save();
  }

  function showElectionPage(electionId) {
    editingElectionId = electionId;
    hideAllPages();
    electionPageEl.hidden = false;
    renderElectionPage();
    focusPageTitle('electionPageTitle');
    window.scrollTo(0, 0);
  }

  function showReferendumPage(referendumId) {
    editingReferendumId = referendumId;
    hideAllPages();
    referendumPageEl.hidden = false;
    renderReferendumPage();
    focusPageTitle('referendumPageTitle');
    window.scrollTo(0, 0);
  }

  function showResultsPage(electionId) {
    resultsElectionId = electionId;
    hideAllPages();
    resultsPageEl.hidden = false;
    renderResultsPage();
    focusPageTitle('resultsPageTitle');
    window.scrollTo(0, 0);
  }

  function showHistoryPage() {
    hideAllPages();
    historyPageEl.hidden = false;
    renderHistoryPage();
    focusPageTitle('historyPageTitle');
    window.scrollTo(0, 0);
  }

  function showOfficialsPage() {
    hideAllPages();
    officialsPageEl.hidden = false;
    renderOfficialsPage();
    focusPageTitle('officialsPageTitle');
    window.scrollTo(0, 0);
  }

  /* ---------- History of officials ---------- */

  /* One term per counted election, grouped by office title. A term ends
     when the next counted election for the same office is held
     (replaced), when the occupier is transferred (transferred), or
     when the occupier is retired (retired). A retirement applies to
     one term only; the title stays free for a future election, and a
     later election for the same title starts a fresh term. A term
     with no end is still in office. Nothing here is stored; it is
     all derived from the counted elections, the transfers and the
     retirements. */
  function buildHistoryTerms() {
    var byTitle = Object.create(null);
    var counted = state.elections.filter(function (e) { return e.countedAt && e.winnerName; });
    counted.sort(function (a, b) { return a.countedAt - b.countedAt; });
    counted.forEach(function (election) {
      var title = String(election.winnerTitle || 'Mayor').trim() || 'Mayor';
      var key = title.toLocaleLowerCase();
      if (!byTitle[key]) byTitle[key] = { title: officeDisplayTitle(key, title), titleKey: key, terms: [] };
      byTitle[key].terms.push({
        termId: 'election:' + election.id,
        title: officeDisplayTitle(key, title),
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
      var activeRetirement = retirementFor(active.termId);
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
        var retirement = retirementFor(term.termId);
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

  /* A free-text note per official (per term), keyed by the term id.
     The note explains why an official left office or any other
     context. It is stored on state, so save() keeps it. */
  function officialNoteFor(termId) {
    var notes = state.officialNotes || {};
    return typeof notes[termId] === 'string' ? notes[termId] : '';
  }

  function saveOfficialNote(termId, value) {
    if (!state.officialNotes || typeof state.officialNotes !== 'object' || Array.isArray(state.officialNotes)) state.officialNotes = {};
    var note = String(value == null ? '' : value).trim();
    if (note) state.officialNotes[termId] = note;
    else delete state.officialNotes[termId];
    pendingNoteTermId = null;
    save();
    renderHistoryPage();
    focusNoteButton(termId);
  }

  /* Return focus to the exhibit's Add/Edit note button after the
     editor closes. */
  function focusNoteButton(termId) {
    var card = document.querySelector('.history-exhibit[data-term-id="' + termId + '"]');
    var btn = card && card.querySelector('.history-note-row-btn');
    if (btn) btn.focus();
  }

  /* History stats, all computed from the real terms: headline tiles
     and donut charts for terms by party, officials by personality
     family, and by how they ended. No data is invented; a chart
     with one slice is 100%. */
  var HISTORY_FAMILY_COLOURS = { 'Confident': '#386ec4', 'Energetic': '#dc3718', 'Easy-going': '#a35c00', 'Reserved': '#007a4d' };
  var HISTORY_ENDING_COLOURS = { current: '#0b6e00', replaced: '#1565c0', retired: '#424242', transferred: '#6a1b9a' };
  var HISTORY_ENDING_LABELS = { current: 'Currently in office', replaced: 'Replaced', retired: 'Retired', transferred: 'Transferred' };

  function buildHistoryStats(wings) {
    var terms = [];
    wings.forEach(function (wing) { wing.terms.forEach(function (term) { terms.push(term); }); });
    var totalTerms = terms.length;
    var officials = Object.create(null);
    terms.forEach(function (term) { officials[term.winnerId || term.winnerName] = true; });
    var now = Date.now();
    var longest = null;
    terms.forEach(function (term) {
      var end = term.endAt || now;
      var days = Math.floor((end - term.electedAt) / 86400000);
      if (days < 0) days = 0;
      if (!longest || days > longest.days) longest = { name: term.winnerName, title: term.title, days: days };
    });
    function slicesFrom(map) {
      var slices = Object.keys(map).map(function (key) { return map[key]; }).sort(function (a, b) { return b.count - a.count; }).map(function (slice) {
        slice.pct = totalTerms ? Math.round(slice.count / totalTerms * 100) : 0;
        return slice;
      });
      /* Rounded slices must add to 100: put the rounding remainder
         on the largest slice. */
      if (totalTerms && slices.length > 1) {
        var sum = 0;
        slices.forEach(function (slice) { sum += slice.pct; });
        slices[0].pct += 100 - sum;
      }
      return slices;
    }
    var byPartyMap = Object.create(null);
    terms.forEach(function (term) {
      var name = term.party && term.party.name ? term.party.name : 'Independent';
      if (!byPartyMap[name]) byPartyMap[name] = { label: name, colour: term.party && term.party.name ? partyColour(term.party) : '#757575', count: 0 };
      byPartyMap[name].count++;
    });
    /* The winner's personality family: from the islander record, or
       from an islander with the same name if the record is gone
       (removed, or re-added under a new id). A term whose family
       cannot be recovered is counted as Unknown, so the chart stays
       consistent with the total number of terms. Families with no
       officials are left out entirely. */
    function familyForTerm(term) {
      var islander = term.winnerId ? islanderById(term.winnerId) : null;
      if (islander) return islander.family || TYPE_TO_FAMILY[islander.type] || '';
      if (term.winnerName) {
        var byName = null;
        state.islanders.forEach(function (isl) { if (isl.name === term.winnerName) byName = isl; });
        if (byName) return byName.family || TYPE_TO_FAMILY[byName.type] || '';
      }
      return '';
    }
    var byFamilyMap = Object.create(null);
    terms.forEach(function (term) {
      var family = familyForTerm(term) || 'Unknown';
      if (!byFamilyMap[family]) byFamilyMap[family] = { label: family, colour: HISTORY_FAMILY_COLOURS[family] || '#757575', count: 0 };
      byFamilyMap[family].count++;
    });
    var byEndingMap = Object.create(null);
    terms.forEach(function (term) {
      var key = term.endReason || 'current';
      if (!byEndingMap[key]) byEndingMap[key] = { label: HISTORY_ENDING_LABELS[key], colour: HISTORY_ENDING_COLOURS[key], count: 0 };
      byEndingMap[key].count++;
    });
    return {
      totalOfficials: Object.keys(officials).length,
      totalOffices: wings.length,
      totalTerms: totalTerms,
      longest: longest,
      byParty: slicesFrom(byPartyMap),
      byFamily: slicesFrom(byFamilyMap),
      byEnding: slicesFrom(byEndingMap)
    };
  }

  /* A donut chart: a conic-gradient div with an inner card-coloured
     disc showing the total, plus a text legend so the data is
     readable and accessible without colour alone. */
  function historyDonutChart(title, slices, total) {
    var figure = document.createElement('div');
    figure.className = 'history-chart';
    var heading = document.createElement('h4');
    heading.className = 'history-chart-title';
    heading.textContent = title;
    figure.appendChild(heading);
    var donut = document.createElement('div');
    donut.className = 'history-donut';
    donut.setAttribute('role', 'img');
    donut.setAttribute('aria-label', title + ': ' + slices.map(function (s) { return s.label + ' ' + s.count + ' of ' + total; }).join(', ') + '.');
    var stops = [];
    var acc = 0;
    slices.forEach(function (s) {
      var from = acc / total * 100;
      acc += s.count;
      var to = acc / total * 100;
      stops.push(s.colour + ' ' + from.toFixed(2) + '% ' + to.toFixed(2) + '%');
    });
    donut.style.background = 'conic-gradient(' + stops.join(', ') + ')';
    var centre = document.createElement('div');
    centre.className = 'history-donut-centre';
    var totalEl = document.createElement('span');
    totalEl.className = 'history-donut-total';
    totalEl.textContent = String(total);
    centre.appendChild(totalEl);
    var caption = document.createElement('span');
    caption.className = 'history-donut-caption';
    caption.textContent = total === 1 ? 'term' : 'terms';
    centre.appendChild(caption);
    donut.appendChild(centre);
    figure.appendChild(donut);
    var legend = document.createElement('ul');
    legend.className = 'history-legend';
    slices.forEach(function (s) {
      var item = document.createElement('li');
      var swatch = document.createElement('span');
      swatch.className = 'history-legend-swatch';
      swatch.style.background = s.colour;
      swatch.setAttribute('aria-hidden', 'true');
      item.appendChild(swatch);
      var label = document.createElement('span');
      label.className = 'history-legend-label';
      label.textContent = s.label;
      item.appendChild(label);
      var value = document.createElement('span');
      value.className = 'history-legend-value';
      value.textContent = s.count + ' · ' + s.pct + '%';
      item.appendChild(value);
      legend.appendChild(item);
    });
    figure.appendChild(legend);
    return figure;
  }

  /* The museum gallery: an MNN archive masthead, a lede built from the
     real counts, then one wing per office with a framed exhibit for
     each term. Only dates, names and counts from the real elections
     and retired occupiers are shown; nothing is invented. */
  function renderHistoryPage() {
    var content = $('historyContent');
    content.innerHTML = '';
    var wings = buildHistoryTerms();

    var header = document.createElement('div');
    header.className = 'mnn-broadcast-header';
    var masthead = document.createElement('div');
    masthead.className = 'mnn-masthead';
    var bug = document.createElement('div');
    bug.className = 'mnn-bug';
    bug.appendChild(svgIcon('news', 'mnn-bug-icon'));
    var bugName = document.createElement('span');
    bugName.className = 'mnn-bug-name';
    bugName.textContent = 'Mii News Network';
    bug.appendChild(bugName);
    var bugNet = document.createElement('span');
    bugNet.className = 'mnn-bug-net';
    bugNet.textContent = 'MNN';
    bug.appendChild(bugNet);
    masthead.appendChild(bug);
    header.appendChild(masthead);
    var banner = document.createElement('div');
    banner.className = 'mnn-breaking';
    banner.appendChild(svgIcon('book', 'icon-small'));
    banner.appendChild(document.createTextNode(' MNN Archive'));
    header.appendChild(banner);
    content.appendChild(header);

    var totalTerms = 0;
    var officials = Object.create(null);
    var firstElected = null;
    wings.forEach(function (wing) {
      wing.terms.forEach(function (term) {
        totalTerms++;
        officials[term.winnerId || term.winnerName] = true;
        if (!firstElected || term.electedAt < firstElected) firstElected = term.electedAt;
      });
    });
    var totalOfficials = Object.keys(officials).length;

    var intro = document.createElement('div');
    intro.className = 'history-intro';
    var headline = document.createElement('h3');
    headline.className = 'history-headline';
    headline.textContent = 'The Elected Officials of ' + (state.islandName || 'the island');
    intro.appendChild(headline);
    var lede = document.createElement('p');
    lede.className = 'history-lede';
    if (totalTerms === 0) {
      lede.textContent = 'No officials have been elected yet.';
    } else {
      lede.textContent = totalOfficials + (totalOfficials === 1 ? ' official has' : ' officials have') + ' held ' + wings.length + (wings.length === 1 ? ' office' : ' offices') + ' on ' + (state.islandName || 'the island') + (firstElected ? ', beginning with the first election on ' + formatShortDate(firstElected) + '.' : '.');
    }
    intro.appendChild(lede);
    content.appendChild(intro);

    if (totalTerms === 0) {
      var empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'No officials have been elected yet. Run an election and its winner will appear here.';
      content.appendChild(empty);
      return;
    }

    var stats = buildHistoryStats(wings);
    var statsSection = document.createElement('section');
    statsSection.className = 'history-stats';
    var statsTitle = document.createElement('h3');
    statsTitle.className = 'history-stats-title';
    statsTitle.textContent = 'History at a glance';
    statsSection.appendChild(statsTitle);
    var tiles = document.createElement('div');
    tiles.className = 'history-stat-tiles';
    function statTile(value, label, sub, isName) {
      var tile = document.createElement('div');
      tile.className = 'history-stat-tile' + (isName ? ' history-stat-tile-name' : '');
      var valueEl = document.createElement('div');
      valueEl.className = 'history-stat-value';
      valueEl.textContent = value;
      tile.appendChild(valueEl);
      var labelEl = document.createElement('div');
      labelEl.className = 'history-stat-label';
      labelEl.textContent = label;
      tile.appendChild(labelEl);
      if (sub) {
        var subEl = document.createElement('div');
        subEl.className = 'history-stat-sub';
        subEl.textContent = sub;
        tile.appendChild(subEl);
      }
      tiles.appendChild(tile);
    }
    statTile(String(stats.totalOfficials), stats.totalOfficials === 1 ? 'Official' : 'Officials');
    statTile(String(stats.totalOffices), stats.totalOffices === 1 ? 'Office' : 'Offices');
    statTile(String(stats.totalTerms), stats.totalTerms === 1 ? 'Term' : 'Terms');
    if (stats.longest) statTile(stats.longest.name, 'Longest serving', stats.longest.title + ' · ' + stats.longest.days + (stats.longest.days === 1 ? ' day' : ' days'), true);
    statsSection.appendChild(tiles);
    var charts = document.createElement('div');
    charts.className = 'history-charts';
    charts.appendChild(historyDonutChart('Terms by party', stats.byParty, stats.totalTerms));
    charts.appendChild(historyDonutChart('Officials by personality family', stats.byFamily, stats.totalTerms));
    charts.appendChild(historyDonutChart('How terms ended', stats.byEnding, stats.totalTerms));
    statsSection.appendChild(charts);
    content.appendChild(statsSection);

    wings.forEach(function (wing) {
      var section = document.createElement('section');
      section.className = 'history-wing';
      var wingHead = document.createElement('div');
      wingHead.className = 'history-wing-head';
      var wingTitle = document.createElement('h3');
      wingTitle.className = 'history-wing-title';
      wingTitle.textContent = wing.title;
      wingHead.appendChild(wingTitle);
      section.appendChild(wingHead);
      var grid = document.createElement('div');
      grid.className = 'history-exhibits';
      wing.terms.forEach(function (term) {
        var status = term.endReason === 'replaced' ? 'Replaced' : (term.endReason === 'retired' ? 'Retired' : (term.endReason === 'transferred' ? 'Transferred' : 'Current'));
        var card = document.createElement('article');
        card.className = 'history-exhibit';
        card.dataset.termId = term.termId;
        var badge = document.createElement('span');
        badge.className = 'history-status history-status-' + status.toLowerCase();
        badge.textContent = status;
        card.appendChild(badge);
        var islander = term.winnerId ? islanderById(term.winnerId) : null;
        var party = term.party;
        var colour = partyColour(party);
        if (islander) card.appendChild(createTemplateAvatar(islander, 'large', colour));
        var name = document.createElement('h4');
        name.className = 'history-exhibit-name';
        name.textContent = islander ? displayName(islander) : term.winnerName;
        card.appendChild(name);
        var office = document.createElement('p');
        office.className = 'history-exhibit-office';
        office.textContent = term.title;
        card.appendChild(office);
        var partyLine = document.createElement('p');
        partyLine.className = 'history-exhibit-party';
        var swatch = document.createElement('span');
        swatch.className = 'party-swatch';
        swatch.style.background = colour;
        swatch.setAttribute('aria-hidden', 'true');
        partyLine.appendChild(swatch);
        partyLine.appendChild(document.createTextNode(' ' + (party && party.name ? party.name : 'Independent')));
        card.appendChild(partyLine);
        var panel = document.createElement('div');
        panel.className = 'history-plaque-panel';
        var plaque = document.createElement('dl');
        plaque.className = 'history-plaque';
        function plaqueLine(label, value) {
          var dt = document.createElement('dt');
          dt.textContent = label;
          var dd = document.createElement('dd');
          dd.textContent = value;
          plaque.appendChild(dt);
          plaque.appendChild(dd);
        }
        if (term.viaTransfer) plaqueLine('Took office', 'By transfer from ' + term.transferredFrom + ' · ' + formatShortDate(term.electedAt));
        else plaqueLine('Elected', formatShortDate(term.electedAt) + ' · ' + term.electionName);
        if (term.endReason === 'replaced') plaqueLine('Replaced', formatShortDate(term.endAt) + ' by ' + term.replacedBy);
        if (term.endReason === 'retired') plaqueLine('Retired', formatShortDate(term.endAt));
        if (term.endReason === 'transferred') plaqueLine('Transferred', formatShortDate(term.endAt) + ' to ' + term.transferredTo);
        if (!term.endReason) plaqueLine('Status', 'Currently in office');
        if (term.formalVotes !== null) plaqueLine('Formal votes', String(term.formalVotes));
        /* The note is a plaque row like the others, after Formal
           votes. It only shows text when the official has a note;
           otherwise the row offers a small Add a note button. */
        var termNote = officialNoteFor(term.termId);
        var noteDt = document.createElement('dt');
        noteDt.textContent = 'Note';
        plaque.appendChild(noteDt);
        var noteDd = document.createElement('dd');
        noteDd.className = 'history-plaque-note';
        function openNoteEditor() {
          pendingNoteTermId = term.termId;
          renderHistoryPage();
          var input = document.querySelector('.history-note-editor .history-note-input');
          if (input) input.focus();
        }
        if (termNote) {
          var noteText = document.createElement('span');
          noteText.className = 'history-plaque-note-text';
          noteText.textContent = termNote;
          noteDd.appendChild(noteText);
          var noteEditBtn = document.createElement('button');
          noteEditBtn.type = 'button';
          noteEditBtn.className = 'history-note-row-btn';
          noteEditBtn.setAttribute('aria-label', 'Edit note for ' + term.winnerName);
          noteEditBtn.textContent = 'Edit';
          noteEditBtn.addEventListener('click', openNoteEditor);
          noteDd.appendChild(noteEditBtn);
        } else {
          var noteAddBtn = document.createElement('button');
          noteAddBtn.type = 'button';
          noteAddBtn.className = 'history-note-row-btn is-text';
          noteAddBtn.setAttribute('aria-label', 'Add a note for ' + term.winnerName);
          noteAddBtn.textContent = 'Add a note';
          noteAddBtn.addEventListener('click', openNoteEditor);
          noteDd.appendChild(noteAddBtn);
        }
        plaque.appendChild(noteDd);
        panel.appendChild(plaque);
        card.appendChild(panel);
        if (pendingNoteTermId === term.termId) {
          var editor = document.createElement('div');
          editor.className = 'history-note-editor';
          var noteInput = document.createElement('textarea');
          noteInput.className = 'history-note-input';
          noteInput.rows = 3;
          noteInput.maxLength = 500;
          noteInput.placeholder = 'Why did this official leave office? Any other context.';
          noteInput.setAttribute('aria-label', 'Note for ' + term.winnerName);
          noteInput.value = termNote;
          editor.appendChild(noteInput);
          var editorActions = document.createElement('div');
          editorActions.className = 'form-actions';
          var noteCancel = document.createElement('button');
          noteCancel.type = 'button';
          noteCancel.className = 'btn btn-secondary';
          noteCancel.textContent = 'Cancel';
          noteCancel.addEventListener('click', function () {
            pendingNoteTermId = null;
            renderHistoryPage();
            focusNoteButton(term.termId);
          });
          var noteSave = document.createElement('button');
          noteSave.type = 'button';
          noteSave.className = 'btn btn-primary';
          noteSave.textContent = 'Save note';
          noteSave.addEventListener('click', function () {
            saveOfficialNote(term.termId, noteInput.value);
          });
          editorActions.appendChild(noteCancel);
          editorActions.appendChild(noteSave);
          editor.appendChild(editorActions);
          card.appendChild(editor);
        }
        grid.appendChild(card);
      });
      section.appendChild(grid);
      content.appendChild(section);
    });
  }

  /* ---------- Results page ---------- */

  /* Ballot insights: add a line here for each new factual reaction.
     The results page shows six insights, picked from a pool built
     from the real count: candidate finishes, first preferences, and
     ballots that transferred to the winner. The finalists always
     appear; transfer insights are prioritized in the remaining slots.
     To add a new reaction, add a small function to REACTION_LINES
     below, then use it where the pool is built in renderResultsPage
     (search for REACTION_LINES). Each function takes the people and
     numbers it needs and returns one plain sentence. Keep it factual
     and grounded in the count: no made-up quotes, and no emojis. */
  var REACTION_LINES = {
    /* The winner, e.g. "Melinda takes the win with 14 of 25 votes." */
    won: function (cand, votes, formal) {
      return cand.name + ' takes the win with ' + votes + ' of ' + formal + ' votes.';
    },
    /* The runner-up, e.g. "Josef finished second, 11 votes to Melinda's 14." */
    second: function (cand, votes, winName, winVotes) {
      return cand.name + ' finished second, ' + votes + ' votes to ' + winName + (winVotes ? "'s " + winVotes : '') + '.';
    },
    /* A candidate eliminated in a round, e.g. "Kaos was eliminated in round 1 with 4 votes." */
    eliminated: function (cand, round, votes) {
      return cand.name + ' was eliminated in round ' + round + ' with ' + votes + ' votes.';
    },
    /* A resident whose first preference won, e.g. "Wanda backed Melinda from the start." */
    backedWinner: function (voter, pick) {
      return voter.name + ' backed ' + pick.name + ' from the start.';
    },
    /* A resident whose first preference did not win, e.g. "Larry voted for Josef first." */
    votedFirst: function (voter, pick) {
      return voter.name + ' voted for ' + pick.name + ' first.';
    },
    transferred: function (voter, firstPick, winner, runner) {
      return 'After ranking ' + firstPick.name + ' first, ' + voter.name + "'s ballot transferred to " + winner.name + ' ahead of ' + runner.name + '.';
    }
  };

  var resultsTie = null;

  function escapeShareText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character];
    });
  }

  function wrapShareText(value, maxChars, maxLines) {
    var words = String(value || '').trim().split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      if (word.length > maxChars) {
        if (line) lines.push(line);
        line = '';
        lines.push(word.slice(0, maxChars - 1) + '…');
        return;
      }
      var next = line ? line + ' ' + word : word;
      if (next.length > maxChars && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    if (!lines.length) lines.push('');
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      lines[maxLines - 1] = last.slice(0, Math.max(0, maxChars - 1)).replace(/\s+$/, '') + '…';
    }
    return lines;
  }

  function shareSvgText(value, x, y, fontSize, fill, weight, maxChars, maxLines, anchor) {
    var lines = wrapShareText(value, maxChars, maxLines);
    var tspans = lines.map(function (line, index) {
      return '<tspan x="' + x + '" dy="' + (index ? Math.round(fontSize * 1.15) : 0) + '">' + escapeShareText(line) + '</tspan>';
    }).join('');
    return '<text x="' + x + '" y="' + y + '" fill="' + fill + '" font-family="Arial, Helvetica, sans-serif" font-size="' + fontSize + '" font-weight="' + weight + '" text-anchor="' + (anchor || 'start') + '">' + tspans + '</text>';
  }

  function shareSvgAsset(svg, x, y, width, height) {
    svg.setAttribute('x', String(x));
    svg.setAttribute('y', String(y));
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    return new XMLSerializer().serializeToString(svg);
  }

  function shareSafeColour(colour) {
    return /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0];
  }

  function reporterForElection(election) {
    var candidateIds = getCandidateIds(election);
    var partyAffiliates = Object.create(null);
    (election.parties || []).concat(state.parties || []).forEach(function (party) {
      if (party.leaderId) partyAffiliates[party.leaderId] = true;
      (party.memberIds || []).forEach(function (id) {
        partyAffiliates[id] = true;
      });
    });
    var reporters = state.islanders.filter(function (islander) {
      return candidateIds.indexOf(islander.id) === -1 && !partyAffiliates[islander.id];
    });
    if (!reporters.length) return null;
    var seed = String(election.id || election.name || 'election');
    var hash = 0;
    for (var i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return reporters[hash % reporters.length];
  }

  function createMnnShareSvg(election) {
    var result = election && election.countResult;
    if (!result || !result.winner) throw new Error('Election results are not available.');
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || 'Winner');
    var winnerParty = election.parties.filter(function (party) { return party.leaderId === result.winner; })[0] || null;
    var winnerColour = shareSafeColour(partyColour(winnerParty));
    var winnerPartyName = winnerParty ? (winnerParty.name || 'Winning party') : 'Winning party';
    var resultRounds = Array.isArray(result.rounds) ? result.rounds : [];
    var firstCounts = resultRounds[0] && resultRounds[0].counts ? resultRounds[0].counts : {};
    var totalVotes = Number(result.formal) || 0;
    var ranked = getCandidateIds(election).map(function (id) {
      var person = islanderById(id);
      return { id: id, name: person ? person.name : 'Candidate', votes: Number(firstCounts[id]) || 0, party: election.parties.filter(function (slot) { return slot.leaderId === id; })[0] || null };
    }).sort(function (a, b) { return b.votes - a.votes; }).slice(0, 3);
    var counted = election.countedAt ? new Date(election.countedAt) : new Date();
    var dateLabel = counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var islandLabel = state.islandName || 'Your island';
    var winnerTitle = election.winnerTitle || 'Mayor';
    var reporter = reporterForElection(election);
    var winnerLogo = winnerParty ? shareSvgAsset(createPartyLogo(winnerColour, winnerParty.logoId), 88, 215, 72, 72) : '';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1070, 20, 86, 58);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720">',
      '<defs><linearGradient id="share-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8eef8"/><stop offset="1" stop-color="#f8fafc"/></linearGradient><clipPath id="tcp-share-clip"><rect x="835" y="557" width="250" height="14" rx="7"/></clipPath></defs>',
      '<rect width="1200" height="720" fill="url(#share-bg)"/>',
      '<rect width="1200" height="102" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 64, 40, '#ffffff', 800, 18, 1),
      '<rect x="260" y="34" width="74" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 297, 57, 18, '#ffffff', 800, 6, 1, 'middle'),
      shareSvgText(islandLabel, 1045, 58, 19, '#ffffff', 700, 22, 1, 'end'),
      islandFlag,
      '<rect y="102" width="1200" height="44" fill="#c62828"/>',
      shareSvgText('OFFICIAL ELECTION RESULT', 58, 131, 16, '#ffffff', 800, 28, 1),
      shareSvgText(dateLabel, 1140, 131, 16, '#ffffff', 700, 24, 1, 'end'),
      '<rect x="52" y="174" width="1096" height="500" rx="24" fill="#ffffff"/>',
      '<rect x="52" y="174" width="10" height="500" rx="5" fill="' + winnerColour + '"/>',
      winnerLogo,
      shareSvgText('ELECTION WINNER', 180, 236, 15, winnerColour, 800, 24, 1),
      shareSvgText(winnerName, 180, 282, 38, '#142033', 800, 27, 2),
      shareSvgText('Elected ' + (winnerTitle ? 'as ' + winnerTitle : '') + ' of ' + islandLabel, 180, 350, 19, '#536174', 600, 48, 1),
      shareSvgText(winnerPartyName, 180, 377, 18, winnerColour, 700, 36, 1),
      reporter ? '<circle cx="98" cy="407" r="15" fill="' + shareSafeColour(partyColour(winnerParty)) + '"/>' : '',
      reporter ? shareSvgText(reporter.name.trim().charAt(0).toUpperCase(), 98, 413, 16, '#ffffff', 800, 1, 1, 'middle') : '',
      reporter ? shareSvgText('MNN REPORTER · ' + reporter.name, 122, 413, 14, '#536174', 700, 42, 1) : '',
      shareSvgText('FIRST-PREFERENCE LEADERS', 88, 436, 14, '#536174', 800, 28, 1),
      '<rect x="805" y="210" width="310" height="428" rx="20" fill="#f3f6fb"/>',
      shareSvgText('COUNT SNAPSHOT', 835, 246, 14, '#536174', 800, 24, 1)
    ];
    ranked.forEach(function (candidate, index) {
      var y = 466 + index * 64;
      var percentage = totalVotes ? candidate.votes / totalVotes * 100 : 0;
      var colour = shareSafeColour(partyColour(candidate.party));
      var barWidth = Math.max(0, Math.min(640, 640 * percentage / 100));
      parts.push(shareSvgText(candidate.name, 88, y, 17, '#142033', 700, 26, 1));
      parts.push(shareSvgText(candidate.votes + ' · ' + percentage.toFixed(1) + '%', 760, y, 16, '#536174', 700, 18, 1, 'end'));
      parts.push('<rect x="88" y="' + (y + 10) + '" width="640" height="12" rx="6" fill="#e7edf5"/>');
      parts.push('<rect x="88" y="' + (y + 10) + '" width="' + barWidth.toFixed(1) + '" height="12" rx="6" fill="' + colour + '"/>');
    });
    [
      { y: 282, value: String(totalVotes), label: 'FORMAL VOTES' },
      { y: 366, value: String(getCandidateIds(election).length), label: 'CANDIDATES' },
      { y: 450, value: String(resultRounds.length), label: 'COUNT ROUNDS' }
    ].forEach(function (stat) {
      parts.push('<rect x="835" y="' + (stat.y - 20) + '" width="250" height="66" rx="14" fill="#ffffff"/>');
      parts.push(shareSvgText(stat.label, 855, stat.y, 12, '#68778d', 800, 20, 1));
      parts.push(shareSvgText(stat.value, 855, stat.y + 28, 24, '#142033', 800, 12, 1));
    });
    var finalists = result.tcp && Array.isArray(result.tcp.candidates) ? result.tcp.candidates : [];
    if (finalists.length === 2) {
      var tcpA = finalists[0] === result.winner ? finalists[0] : finalists[1];
      var tcpB = tcpA === finalists[0] ? finalists[1] : finalists[0];
      var tcpVotesA = Number(result.tcp.counts[tcpA]) || 0;
      var tcpVotesB = Number(result.tcp.counts[tcpB]) || 0;
      var tcpTotal = tcpVotesA + tcpVotesB;
      var tcpShareA = tcpTotal ? tcpVotesA / tcpTotal * 100 : 50;
      var tcpPersonA = islanderById(tcpA);
      var tcpPersonB = islanderById(tcpB);
      var tcpPartyA = election.parties.filter(function (party) { return party.leaderId === tcpA; })[0];
      var tcpPartyB = election.parties.filter(function (party) { return party.leaderId === tcpB; })[0];
      parts.push(shareSvgText('TWO-CANDIDATE PREFERRED', 835, 524, 12, '#68778d', 800, 30, 1));
      parts.push(shareSvgText(tcpPersonA ? tcpPersonA.name : 'Winner', 835, 548, 12, '#142033', 700, 18, 1));
      parts.push(shareSvgText(tcpPersonB ? tcpPersonB.name : 'Runner-up', 1085, 548, 12, '#142033', 700, 18, 1, 'end'));
      parts.push('<rect x="835" y="557" width="250" height="14" rx="7" fill="#e7edf5"/>');
      parts.push('<g clip-path="url(#tcp-share-clip)">');
      parts.push('<rect x="835" y="557" width="' + (250 * tcpShareA / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcpPartyA)) + '"/>');
      parts.push('<rect x="' + (835 + 250 * tcpShareA / 100).toFixed(1) + '" y="557" width="' + (250 * (100 - tcpShareA) / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcpPartyB)) + '"/>');
      parts.push('</g>');
      parts.push(shareSvgText(tcpVotesA + ' votes · ' + tcpShareA.toFixed(1) + '%', 835, 596, 11, '#536174', 700, 22, 1));
      parts.push(shareSvgText(tcpVotesB + ' votes · ' + (100 - tcpShareA).toFixed(1) + '%', 1085, 596, 11, '#536174', 700, 22, 1, 'end'));
    }
    parts.push(shareSvgText('Mii News Network · The Political Dream', 600, 702, 13, '#68778d', 600, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
  }

  function createLineupShareSvg(election) {
    if (!election || !hasCompleteCandidateLineup(election)) throw new Error('The candidate lineup is incomplete.');
    var candidates = election.parties.slice(0, election.candidateCount).map(function (party, index) {
      var leader = islanderById(party.leaderId);
      return {
        number: index + 1,
        name: leader ? leader.name : 'Candidate',
        partyName: party.name || 'Party ' + (index + 1),
        colour: shareSafeColour(partyColour(party)),
        logoId: party.logoId
      };
    });
    var rows = Math.ceil(candidates.length / 2);
    var rowHeight = 144;
    var rowGap = 14;
    var height = lineupShareHeight(candidates.length);
    var cardTop = 250;
    var electionDate = election.countedAt || election.createdAt;
    var dateLabel = electionDate
      ? new Date(electionDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Date not recorded';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1080, 10, 72, 48);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="lineup-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#101e42"/><stop offset="1" stop-color="#172b55"/></linearGradient></defs>',
      '<rect width="1200" height="' + height + '" fill="#eef2f8"/>',
      '<rect width="1200" height="76" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 50, 33, '#ffffff', 800, 18, 1),
      '<rect x="245" y="24" width="66" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 278, 47, 17, '#ffffff', 800, 6, 1, 'middle'),
      islandFlag,
      shareSvgText(state.islandName || 'Your island', 1058, 70, 16, '#ffffff', 700, 22, 1, 'end'),
      '<rect y="76" width="1200" height="40" fill="#c62828"/>',
      shareSvgText('ELECTION PREVIEW · CANDIDATE LINEUP', 58, 102, 15, '#ffffff', 800, 50, 1),
      shareSvgText('ELECTION DATE · ' + dateLabel, 1142, 102, 15, '#ffffff', 700, 30, 1, 'end'),
      '<rect y="116" width="1200" height="110" fill="url(#lineup-bg)"/>',
      shareSvgText('THE RACE IS ON', 58, 164, 40, '#ffffff', 800, 28, 1),
      shareSvgText(election.name, 58, 201, 22, '#dbe7ff', 700, 42, 1),
      shareSvgText((election.winnerTitle || 'Mayor') + ' · ' + candidates.length + ' candidates', 1142, 199, 15, '#9fc5ff', 700, 38, 1, 'end')
    ];
    candidates.forEach(function (candidate, index) {
      var column = index % 2;
      var row = Math.floor(index / 2);
      var x = 56 + column * 556;
      var y = cardTop + row * (rowHeight + rowGap);
      var logo = shareSvgAsset(createPartyLogo(candidate.colour, candidate.logoId), x + 22, y + 39, 66, 66);
      parts.push('<rect x="' + x + '" y="' + y + '" width="532" height="' + rowHeight + '" rx="22" fill="#ffffff"/>');
      parts.push('<path d="M' + (x + 22) + ' ' + y + 'H' + (x + 8) + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + 8) + 'V' + (y + rowHeight - 8) + 'Q' + x + ' ' + (y + rowHeight) + ' ' + (x + 8) + ' ' + (y + rowHeight) + 'H' + (x + 22) + 'Z" fill="' + candidate.colour + '"/>');
      parts.push(logo);
      parts.push(shareSvgText('CANDIDATE ' + String(candidate.number).padStart(2, '0'), x + 108, y + 34, 12, candidate.colour, 800, 18, 1));
      parts.push(shareSvgText(candidate.name, x + 108, y + 69, 25, '#172033', 800, 26, 2));
      parts.push(shareSvgText(candidate.partyName, x + 108, y + 119, 16, '#58677d', 700, 36, 1));
    });
    parts.push('<line x1="56" y1="' + (height - 43) + '" x2="1144" y2="' + (height - 43) + '" stroke="#d7dfeb" stroke-width="2"/>');
    parts.push(shareSvgText('MII NEWS NETWORK · THE POLITICAL DREAM', 600, height - 18, 12, '#52627a', 700, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
  }

  function lineupShareHeight(candidateCount) {
    var rows = Math.ceil(candidateCount / 2);
    return Math.max(480, 250 + rows * 144 + Math.max(0, rows - 1) * 14 + 86);
  }

  function renderShareSvgToPng(svgMarkup, width, height) {
    return new Promise(function (resolve, reject) {
      var svgUrl = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }));
      var image = new Image();
      var settled = false;
      var timeoutId = setTimeout(function () {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(svgUrl);
        reject(new Error('Share image rendering timed out.'));
      }, 12000);
      image.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        URL.revokeObjectURL(svgUrl);
        var canvas = document.createElement('canvas');
        var scale = 2;
        canvas.width = width * scale;
        canvas.height = height * scale;
        try {
          var context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas is unavailable.');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          var dataUrl = canvas.toDataURL('image/png');
          var encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
          var binary = window.atob(encoded);
          var bytes = new Uint8Array(binary.length);
          for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          resolve(new Blob([bytes], { type: 'image/png' }));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        URL.revokeObjectURL(svgUrl);
        reject(new Error('Share image could not be rendered.'));
      };
      image.src = svgUrl;
    });
  }

  function downloadSharePng(blob, fileName) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  function safeShareFileName(value) {
    var name = String(value || 'election').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return name || 'election';
  }

  function isMobileDevice() {
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
      return navigator.userAgentData.mobile;
    }
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function shareSvgImage(svgMarkup, width, height, fileName, title, caption) {
    setDataStatus('Preparing share image…', false);
    renderShareSvgToPng(svgMarkup, width, height).then(function (blob) {
      if (isMobileDevice() && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
        setDataStatus('Opening share options…', false);
        var file = new File([blob], fileName, { type: 'image/png' });
        var canShareFile = false;
        try {
          canShareFile = navigator.canShare({ files: [file] });
        } catch (error) {
          console.error(error);
        }
        if (canShareFile) {
          return navigator.share({ files: [file], title: title, text: caption }).then(function () {
            setDataStatus('Share image ready.', false);
          }, function (error) {
            if (error && error.name === 'AbortError') return;
            console.error(error);
            downloadSharePng(blob, fileName);
            setDataStatus('Sharing was unavailable; the PNG was downloaded instead.', false);
          });
        }
      }
      downloadSharePng(blob, fileName);
      setDataStatus('PNG downloaded. Attach it to your post.', false);
    }).catch(function (error) {
      if (error && error.name === 'AbortError') return;
      console.error(error);
      setDataStatus('Could not create or share the image. Please try again.', true);
    });
  }

  function renderResultsPage() {
    var election = electionById(resultsElectionId);
    var content = $('resultsContent');
    content.innerHTML = '';
    if (!election) { showMainPage(); return; }
    $('resultsPageTitle').textContent = election.name + ' results';
    var result = election.countResult;
    if (!result || !election.winnerName) {
      var none = document.createElement('p');
      none.className = 'page-sub';
      none.textContent = 'This election has not been counted yet.';
      content.appendChild(none);
      return;
    }
    var staleBanner = document.createElement('p');
    staleBanner.id = 'resultsStaleBanner';
    staleBanner.className = 'stale-result-note';
    staleBanner.textContent = 'Votes changed since this result was counted. Rerun the count to update it.';
    staleBanner.hidden = !election.resultStale;
    content.appendChild(staleBanner);
    var candidateIds = getCandidateIds(election);
    var reporter = reporterForElection(election);
    var winner = islanderById(result.winner);
    var winParty = winningPartyOf(election);
    var winColour = winParty ? partyColour(winParty) : DEFAULT_PARTY_COLOURS[0];
    var winInk = inkOn(winColour);
    var firstCounts = (result.rounds[0] && result.rounds[0].counts) || {};

    /* MNN broadcast: a studio masthead, an editorial winner card,
       then visual summaries of the count. */
    var broadcastHeader = document.createElement('div');
    broadcastHeader.className = 'mnn-broadcast-header';
    var masthead = document.createElement('div');
    masthead.className = 'mnn-masthead';
    var bug = document.createElement('div');
    bug.className = 'mnn-bug';
    bug.appendChild(svgIcon('news', 'mnn-bug-icon'));
    var bugName = document.createElement('span');
    bugName.className = 'mnn-bug-name';
    bugName.textContent = 'Mii News Network';
    bug.appendChild(bugName);
    var bugNet = document.createElement('span');
    bugNet.className = 'mnn-bug-net';
    bugNet.textContent = 'MNN';
    bug.appendChild(bugNet);
    masthead.appendChild(bug);
    var clock = document.createElement('div');
    clock.className = 'mnn-clock';
    var counted = election.countedAt ? new Date(election.countedAt) : null;
    var clockText = counted ? counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + counted.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '';
    clock.textContent = clockText;
    masthead.appendChild(clock);
    broadcastHeader.appendChild(masthead);

    var breaking = document.createElement('div');
    breaking.className = 'mnn-breaking';
    breaking.appendChild(svgIcon('zap', 'icon-small'));
    breaking.appendChild(document.createTextNode(' Official election result'));
    broadcastHeader.appendChild(breaking);
    content.appendChild(broadcastHeader);

    /* Top story: the winner as the headline, with a lede built from
       the count and the winning party's slogan. */
    var article = document.createElement('article');
    article.className = 'mnn-article';
    var story = document.createElement('div');
    story.className = 'mnn-story';
    story.style.setProperty('--winner-colour', winColour);
    var storyHeading = document.createElement('div');
    storyHeading.className = 'mnn-story-heading';
    var winnerMark = document.createElement('span');
    winnerMark.className = 'mnn-winner-mark';
    winnerMark.style.background = winColour;
    winnerMark.appendChild(svgIcon('trophy'));
    storyHeading.appendChild(winnerMark);
    if (winner) storyHeading.appendChild(createTemplateAvatar(winner, 'large', winColour));
    var storyHeadingCopy = document.createElement('div');
    storyHeadingCopy.className = 'mnn-story-heading-copy';
    var headline = document.createElement('h3');
    headline.className = 'mnn-headline';
    var headlineWinner = document.createElement('span');
    headlineWinner.className = 'mnn-headline-winner';
    headlineWinner.textContent = winner ? winner.name : election.winnerName;
    headline.appendChild(headlineWinner);
    headline.appendChild(document.createTextNode(' wins ' + election.name));
    storyHeadingCopy.appendChild(headline);
    storyHeading.appendChild(storyHeadingCopy);
    story.appendChild(storyHeading);
    var standfirst = document.createElement('p');
    standfirst.className = 'mnn-standfirst';
    var winSlot = null;
    election.parties.forEach(function (p) { if (p.leaderId === result.winner) winSlot = p; });
    var storyMeta = document.createElement('p');
    storyMeta.className = 'mnn-story-meta';
    var sw2 = document.createElement('span');
    sw2.className = 'party-swatch';
    sw2.style.background = winColour;
    sw2.setAttribute('aria-hidden', 'true');
    storyMeta.appendChild(sw2);
    var winPartyName2 = winSlot && winSlot.name ? winSlot.name : '';
    storyMeta.appendChild(document.createTextNode(' ' + winPartyName2));
    storyHeading.appendChild(storyMeta);
    var runnerId = null;
    if (result.tcp && result.tcp.candidates && result.tcp.candidates.length === 2) {
      runnerId = result.tcp.candidates[0] === result.winner ? result.tcp.candidates[1] : result.tcp.candidates[0];
    }
    var runner = runnerId ? islanderById(runnerId) : null;
    var lede = (winner ? winner.name : election.winnerName) + ' has won ' + election.name + ' and will be the ' + election.winnerTitle + ' of ' + (state.islandName || 'the island') + '.';
    if (runner) lede += ' ' + (winner ? winner.name : election.winnerName) + ' finished ahead of ' + runner.name + ' in the final count.';
    if (winSlot) {
      var winPartyName = winSlot.name || 'winning party';
      var partyDetails = [];
      if (winSlot.slogan) partyDetails.push('the slogan "' + winSlot.slogan + '"');
      if (winSlot.policy) partyDetails.push('the key policy "' + winSlot.policy + '"');
      if (partyDetails.length) lede += ' The ' + winPartyName + ' campaigned on ' + partyDetails.join(' and ') + '.';
    }
    standfirst.textContent = lede;
    story.appendChild(standfirst);
    if (reporter) {
      var reporterByline = document.createElement('div');
      reporterByline.className = 'mnn-reporter';
      reporterByline.appendChild(createTemplateAvatar(reporter, 'small'));
      var reporterText = document.createElement('span');
      reporterText.textContent = 'Reported by ' + displayName(reporter);
      reporterByline.appendChild(reporterText);
      story.appendChild(reporterByline);
    }
    var storyStats = document.createElement('div');
    storyStats.className = 'mnn-story-stats';
    [
      { icon: 'ballot', value: result.formal, label: 'formal votes' },
      { icon: 'users', value: candidateIds.length, label: candidateIds.length === 1 ? 'candidate' : 'candidates' },
      { icon: 'list', value: result.rounds.length, label: result.rounds.length === 1 ? 'count round' : 'count rounds' }
    ].forEach(function (stat) {
      var statItem = document.createElement('div');
      statItem.className = 'mnn-story-stat';
      statItem.appendChild(svgIcon(stat.icon, 'icon-small'));
      var statText = document.createElement('span');
      statText.textContent = stat.value + ' ' + stat.label;
      statItem.appendChild(statText);
      storyStats.appendChild(statItem);
    });
    story.appendChild(storyStats);
    article.appendChild(story);
    content.appendChild(article);
    var articleResults = document.createElement('div');
    articleResults.className = 'mnn-article-results';
    var articleResultsTitle = document.createElement('h3');
    articleResultsTitle.className = 'mnn-article-results-title';
    articleResultsTitle.textContent = 'How the vote landed';
    articleResults.appendChild(articleResultsTitle);

    /* First preferences, as bar cards in the style of a broadcast
       results graphic: each row is the candidate's party colour,
       filled to their vote share, with the Mii name and party on the
       bar and the vote and swing on the right. */
    var ordered = candidateIds.slice().sort(function (a, b) { return (firstCounts[b] || 0) - (firstCounts[a] || 0); });
    /* Swing vs the most recent earlier counted election where the
       same Mii also ran, as on the main site. Null when they have
       not run before. */
    function swingFor(id) {
      var currentShare = result.formal > 0 ? ((firstCounts[id] || 0) / result.formal * 100) : 0;
      var earlier = state.elections.filter(function (e) {
        return e.id !== election.id && e.countResult && e.countedAt && e.countedAt < election.countedAt;
      }).sort(function (a, b) { return b.countedAt - a.countedAt; });
      for (var ei = 0; ei < earlier.length; ei++) {
        var er = earlier[ei].countResult;
        if (!er || !er.rounds || !er.rounds[0] || !er.rounds[0].counts) continue;
        if (!(id in er.rounds[0].counts)) continue;
        var earlierShare = er.formal > 0 ? (er.rounds[0].counts[id] / er.formal * 100) : 0;
        return currentShare - earlierShare;
      }
      return null;
    }
    var tableCard = document.createElement('div');
    tableCard.className = 'results-card results-first-preferences' + (result.tcp ? '' : ' results-full');
    var tableTitle = document.createElement('h3');
    tableTitle.className = 'results-card-title';
    tableTitle.appendChild(svgIcon('chart', 'icon-small'));
    tableTitle.appendChild(document.createTextNode(' First preferences'));
    tableCard.appendChild(tableTitle);
    var fpHead = document.createElement('div');
    fpHead.className = 'fp-head';
    var fpHeadCandidate = document.createElement('span');
    fpHeadCandidate.className = 'fp-head-candidate';
    fpHeadCandidate.textContent = 'Candidate';
    fpHead.appendChild(fpHeadCandidate);
    var fpHeadVote = document.createElement('span');
    fpHeadVote.className = 'fp-head-vote';
    fpHeadVote.textContent = 'Vote';
    fpHead.appendChild(fpHeadVote);
    var fpHeadSwing = document.createElement('span');
    fpHeadSwing.className = 'fp-head-swing';
    fpHeadSwing.textContent = 'Swing';
    fpHead.appendChild(fpHeadSwing);
    tableCard.appendChild(fpHead);
    var fpList = document.createElement('div');
    fpList.className = 'fp-list';
    ordered.forEach(function (id) {
      var cand = islanderById(id);
      var slot = null;
      election.parties.forEach(function (p) { if (p.leaderId === id) slot = p; });
      var votes = firstCounts[id] || 0;
      var share = result.formal > 0 ? (votes / result.formal * 100) : 0;
      var colour = slot ? partyColour(slot) : DEFAULT_PARTY_COLOURS[0];
      var partyName = (slot && slot.name) ? slot.name : (slot ? 'Party ' + (election.parties.indexOf(slot) + 1) : '');
      var swing = swingFor(id);
      var row = document.createElement('div');
      row.className = 'fp-row';
      /* The bar fills to the vote share in a theme-matched party tint,
         with a solid stripe of the full colour at the left. */
      var bar = document.createElement('div');
      bar.className = 'fp-bar';
      bar.dataset.partyColour = colour;
      bar.style.width = Math.max(share, 0) + '%';
      bar.style.background = tintColour(colour, 0.85);
      bar.style.borderLeftColor = colour;
      row.appendChild(bar);
      var body = document.createElement('div');
      body.className = 'fp-body';
      if (cand) body.appendChild(createTemplateAvatar(cand, 'small', colour));
      var names = document.createElement('div');
      names.className = 'fp-names';
      var candName = document.createElement('div');
      candName.className = 'fp-candidate';
      candName.textContent = cand ? displayName(cand) : (id === result.winner ? election.winnerName : id);
      if (id === result.winner) {
        var tag = document.createElement('span');
        tag.className = 'results-winner-tag';
        tag.textContent = 'Elected';
        candName.appendChild(document.createTextNode(' '));
        candName.appendChild(tag);
      }
      names.appendChild(candName);
      var partyLine = document.createElement('div');
      partyLine.className = 'fp-party';
      partyLine.textContent = partyName;
      names.appendChild(partyLine);
      body.appendChild(names);
      var nums = document.createElement('div');
      nums.className = 'fp-nums';
      var voteCol = document.createElement('div');
      voteCol.className = 'fp-vote';
      var pct = document.createElement('div');
      pct.className = 'fp-pct';
      pct.textContent = share.toFixed(1) + '%';
      voteCol.appendChild(pct);
      var count = document.createElement('div');
      count.className = 'fp-count';
      count.textContent = String(votes);
      voteCol.appendChild(count);
      nums.appendChild(voteCol);
      var swingCol = document.createElement('div');
      swingCol.className = 'fp-swing';
      swingCol.textContent = swing === null ? 'New' : (swing >= 0 ? '+' : '') + swing.toFixed(1) + '%';
      nums.appendChild(swingCol);
      body.appendChild(nums);
      row.appendChild(body);
      fpList.appendChild(row);
    });
    tableCard.appendChild(fpList);
    articleResults.appendChild(tableCard);

    /* Two-candidate-preferred bar, when there is a final two. */
    if (result.tcp && result.tcp.candidates && result.tcp.candidates.length === 2) {
      var tcpCard = document.createElement('div');
      tcpCard.className = 'results-card results-tcp';
      var tcpTitle = document.createElement('h3');
      tcpTitle.className = 'results-card-title';
      tcpTitle.appendChild(svgIcon('vote', 'icon-small'));
      tcpTitle.appendChild(document.createTextNode(' Two-candidate preferred'));
      tcpCard.appendChild(tcpTitle);
      var a = result.tcp.candidates[0];
      var b = result.tcp.candidates[1];
      var ca = result.tcp.counts[a] || 0;
      var cb = result.tcp.counts[b] || 0;
      var total = ca + cb;
      var pa = total > 0 ? (ca / total * 100) : 50;
      var slotA = (election.parties || []).filter(function (p) { return p.leaderId === a; })[0] || null;
      var slotB = (election.parties || []).filter(function (p) { return p.leaderId === b; })[0] || null;
      var bar = document.createElement('div');
      bar.className = 'tcp-bar';
      var segA = document.createElement('div');
      segA.className = 'tcp-seg';
      segA.style.width = pa + '%';
      segA.style.background = partyColour(slotA);
      bar.appendChild(segA);
      var segB = document.createElement('div');
      segB.className = 'tcp-seg';
      segB.style.width = (100 - pa) + '%';
      segB.style.background = partyColour(slotB);
      bar.appendChild(segB);
      tcpCard.appendChild(bar);
      var candA = islanderById(a);
      var candB = islanderById(b);
      var tcpCandidates = document.createElement('div');
      tcpCandidates.className = 'tcp-candidates';
      [
        { person: candA, id: a, votes: ca, share: pa, party: slotA },
        { person: candB, id: b, votes: cb, share: 100 - pa, party: slotB }
      ].forEach(function (candidate) {
        var candidateLabel = document.createElement('div');
        candidateLabel.className = 'tcp-candidate';
        if (candidate.person) candidateLabel.appendChild(createTemplateAvatar(candidate.person, 'small', partyColour(candidate.party)));
        var candidateCopy = document.createElement('div');
        candidateCopy.className = 'tcp-candidate-copy';
        var candidateName = document.createElement('strong');
        candidateName.textContent = candidate.person ? displayName(candidate.person) : (candidate.id === result.winner ? election.winnerName : candidate.id);
        var candidateVotes = document.createElement('span');
        candidateVotes.textContent = candidate.votes + ' votes · ' + candidate.share.toFixed(1) + '%';
        candidateCopy.appendChild(candidateName);
        candidateCopy.appendChild(candidateVotes);
        candidateLabel.appendChild(candidateCopy);
        tcpCandidates.appendChild(candidateLabel);
      });
      tcpCard.appendChild(tcpCandidates);
      var firstPreferenceFlow = Object.create(null);
      candidateIds.forEach(function (id) {
        firstPreferenceFlow[id] = { a: 0, b: 0, total: 0 };
      });
      state.islanders.forEach(function (voter) {
        var ballot = election.votes[voter.id] || [];
        if (!isFormalBallot(ballot, candidateIds)) return;
        var firstChoice = ballot[0];
        var flow = firstPreferenceFlow[firstChoice];
        if (!flow) return;
        flow.total += 1;
        if (ballot.indexOf(a) < ballot.indexOf(b)) flow.a += 1;
        else flow.b += 1;
      });
      var transferFirstChoices = candidateIds.filter(function (id) {
        return id !== a && id !== b && firstPreferenceFlow[id].total > 0;
      }).sort(function (left, right) {
        return (firstCounts[right] || 0) - (firstCounts[left] || 0);
      });
      if (transferFirstChoices.length) {
        var flowTitle = document.createElement('h4');
        flowTitle.className = 'tcp-flow-title';
        flowTitle.textContent = "Eliminated candidates' first preferences";
        tcpCard.appendChild(flowTitle);
        var flowLegend = document.createElement('div');
        flowLegend.className = 'tcp-flow-legend';
        [
          { name: candA ? candA.name : a, party: slotA },
          { name: candB ? candB.name : b, party: slotB }
        ].forEach(function (candidate) {
          var legendItem = document.createElement('span');
          var swatch = document.createElement('i');
          swatch.style.backgroundColor = partyColour(candidate.party);
          swatch.setAttribute('aria-hidden', 'true');
          legendItem.appendChild(swatch);
          legendItem.appendChild(document.createTextNode(candidate.name));
          flowLegend.appendChild(legendItem);
        });
        tcpCard.appendChild(flowLegend);
        var flowList = document.createElement('div');
        flowList.className = 'tcp-flow-list';
        transferFirstChoices.forEach(function (firstChoice) {
          var flow = firstPreferenceFlow[firstChoice];
          var firstChoicePerson = islanderById(firstChoice);
          var firstChoiceParty = election.parties.filter(function (party) { return party.leaderId === firstChoice; })[0] || null;
          var aShare = flow.a / flow.total * 100;
          var flowRow = document.createElement('div');
          flowRow.className = 'tcp-flow-row';
          var flowHeading = document.createElement('div');
          flowHeading.className = 'tcp-flow-heading';
          var flowName = document.createElement('strong');
          flowName.textContent = firstChoicePerson ? firstChoicePerson.name : firstChoice;
          flowHeading.appendChild(flowName);
          var partyLabel = document.createElement('span');
          partyLabel.className = 'tcp-flow-party';
          var partySwatch = document.createElement('i');
          partySwatch.style.backgroundColor = partyColour(firstChoiceParty);
          partySwatch.setAttribute('aria-hidden', 'true');
          partyLabel.appendChild(partySwatch);
          partyLabel.appendChild(document.createTextNode(firstChoiceParty
            ? (firstChoiceParty.name || (firstChoiceParty.partyId ? 'Unnamed party' : 'Independent'))
            : 'Independent'));
          flowHeading.appendChild(partyLabel);
          var flowTotal = document.createElement('span');
          flowTotal.textContent = flow.total + ' first preference' + (flow.total === 1 ? '' : 's');
          flowHeading.appendChild(flowTotal);
          flowRow.appendChild(flowHeading);
          var flowBar = document.createElement('div');
          flowBar.className = 'tcp-flow-bar';
          var flowA = document.createElement('span');
          flowA.style.width = aShare + '%';
          flowA.style.backgroundColor = partyColour(slotA);
          flowBar.appendChild(flowA);
          var flowB = document.createElement('span');
          flowB.style.width = (100 - aShare) + '%';
          flowB.style.backgroundColor = partyColour(slotB);
          flowBar.appendChild(flowB);
          flowRow.appendChild(flowBar);
          var flowCounts = document.createElement('div');
          flowCounts.className = 'tcp-flow-counts';
          var flowCountA = document.createElement('span');
          flowCountA.textContent = flow.a + ' to ' + (candA ? candA.name : a);
          var flowCountB = document.createElement('span');
          flowCountB.textContent = flow.b + ' to ' + (candB ? candB.name : b);
          flowCounts.appendChild(flowCountA);
          flowCounts.appendChild(flowCountB);
          flowRow.appendChild(flowCounts);
          flowList.appendChild(flowRow);
        });
        tcpCard.appendChild(flowList);
      }
      articleResults.insertBefore(tcpCard, tableCard);
    }
    article.appendChild(articleResults);

    /* Round by round: every round of the preferential count. */
    var roundsCard = document.createElement('div');
    roundsCard.className = 'results-card results-rounds';
    var roundsTitle = document.createElement('h3');
    roundsTitle.className = 'results-card-title';
    roundsTitle.appendChild(svgIcon('list', 'icon-small'));
    roundsTitle.appendChild(document.createTextNode(' Round by round'));
    roundsCard.appendChild(roundsTitle);
    var roundsTable = document.createElement('table');
    roundsTable.className = 'results-table';
    var rhead = document.createElement('tr');
    var rh0 = document.createElement('th');
    rh0.textContent = 'Round';
    rhead.appendChild(rh0);
    ordered.forEach(function (id) {
      var cand = islanderById(id);
      var th = document.createElement('th');
      th.className = 'num';
      th.textContent = cand ? cand.name : id;
      rhead.appendChild(th);
    });
    var rhE = document.createElement('th');
    rhE.textContent = 'Eliminated';
    rhead.appendChild(rhE);
    roundsTable.appendChild(rhead);
    result.rounds.forEach(function (round) {
      var tr = document.createElement('tr');
      var rd = document.createElement('td');
      rd.textContent = String(round.round);
      tr.appendChild(rd);
      ordered.forEach(function (id) {
        var td = document.createElement('td');
        td.className = 'num';
        td.textContent = round.remaining.indexOf(id) === -1 ? '-' : String(round.counts[id] || 0);
        tr.appendChild(td);
      });
      var ed = document.createElement('td');
      var elim = round.eliminated ? islanderById(round.eliminated) : null;
      ed.textContent = elim ? elim.name : (round.winner ? 'Winner' : '');
      tr.appendChild(ed);
      roundsTable.appendChild(tr);
    });
    var roundsWrap = document.createElement('div');
    roundsWrap.className = 'results-table-wrap';
    roundsWrap.appendChild(roundsTable);
    roundsCard.appendChild(roundsWrap);
    var majorityRound = null;
    result.rounds.forEach(function (round) {
      if (round.majority && !majorityRound) majorityRound = round;
    });
    if (majorityRound) {
      var majorityNote = document.createElement('p');
      majorityNote.className = 'count-detail';
      var majorityPerson = islanderById(majorityRound.majority);
      majorityNote.textContent = (majorityPerson ? displayName(majorityPerson) : (majorityRound.majority === result.winner ? election.winnerName : majorityRound.majority)) + ' reached a majority in round ' + majorityRound.round + '.';
      roundsCard.appendChild(majorityNote);
    }
    (result.notes || []).forEach(function (note) {
      var n = document.createElement('p');
      n.className = 'count-detail';
      n.textContent = note;
      roundsCard.appendChild(n);
    });
    content.appendChild(roundsCard);

    /* Ballot insights, the MNN signoff: candidate finishes and voter
       preferences, including transfers to the final winner. The
       seeded selection keeps each election's stories consistent. */
    var reactCard = document.createElement('div');
    reactCard.className = 'results-card results-reactions';
    var reactTitle = document.createElement('h3');
    reactTitle.className = 'results-card-title';
    reactTitle.appendChild(svgIcon('users', 'icon-small'));
    reactTitle.appendChild(document.createTextNode(' Ballot insights'));
    reactCard.appendChild(reactTitle);
    var reactIntro = document.createElement('p');
    reactIntro.className = 'mnn-reactions-intro';
    reactIntro.textContent = "Residents' preferences show how the final count took shape.";
    reactCard.appendChild(reactIntro);
    var reactList = document.createElement('div');
    reactList.className = 'mnn-reactions';
    /* Where each candidate finished, from the rounds. */
    function candidateFinish(id) {
      if (id === result.winner) return { outcome: 'won', votes: (result.tcp && result.tcp.counts) ? (result.tcp.counts[id] || 0) : (firstCounts[id] || 0) };
      if (runnerId && id === runnerId) return { outcome: 'second', votes: (result.tcp && result.tcp.counts) ? (result.tcp.counts[id] || 0) : (firstCounts[id] || 0) };
      for (var r = 0; r < result.rounds.length; r++) {
        if (result.rounds[r].eliminated === id) {
          return { outcome: 'eliminated', round: result.rounds[r].round, votes: result.rounds[r].counts[id] || 0 };
        }
      }
      return { outcome: 'eliminated', round: result.rounds.length, votes: firstCounts[id] || 0 };
    }
    var reactPool = [];
    candidateIds.forEach(function (id) {
      /* A deleted winner is kept as a former islander, so their
         reaction still shows with the stored name. */
      var cand = islanderById(id) || (id === result.winner ? { id: id, name: election.winnerName || 'Winner' } : null);
      if (!cand) return;
      var fin = candidateFinish(id);
      var line;
      if (fin.outcome === 'won') {
        line = REACTION_LINES.won(cand, fin.votes, result.formal);
      } else if (fin.outcome === 'second') {
        var winName = winner ? winner.name : election.winnerName;
        var winVotes = (result.tcp && result.tcp.counts) ? (result.tcp.counts[result.winner] || 0) : 0;
        line = REACTION_LINES.second(cand, fin.votes, winName, winVotes);
      } else {
        line = REACTION_LINES.eliminated(cand, fin.round, fin.votes);
      }
      var reactionParty = election.parties.filter(function (party) { return party.leaderId === id; })[0];
      reactPool.push({
        id: id,
        name: displayName(cand),
        person: cand,
        colour: reactionParty ? partyColour(reactionParty) : '',
        line: line,
        icon: fin.outcome === 'won' ? 'trophy' : fin.outcome === 'second' ? 'chart' : 'close',
        kind: fin.outcome === 'won' ? 'winner' : fin.outcome === 'second' ? 'runner-up' : 'eliminated'
      });
    });
    state.islanders.forEach(function (voter) {
      if (candidateIds.indexOf(voter.id) !== -1) return;
      var ranking = election.votes[voter.id] || [];
      var pick = ranking[0] ? islanderById(ranking[0]) : null;
      if (!pick) return;
      var winnerRank = ranking.indexOf(result.winner);
      var runnerRank = runnerId ? ranking.indexOf(runnerId) : -1;
      var transferredToWinner = isFormalBallot(ranking, candidateIds) &&
        pick.id !== result.winner &&
        winnerRank !== -1 &&
        runnerRank !== -1 &&
        winnerRank < runnerRank;
      var line2;
      var reactionKind;
      var reactionIcon;
      if (transferredToWinner && winner && runner) {
        line2 = REACTION_LINES.transferred(voter, pick, winner, runner);
        reactionKind = 'transfer';
        reactionIcon = 'chart';
      } else {
        line2 = pick.id === result.winner
          ? REACTION_LINES.backedWinner(voter, pick)
          : REACTION_LINES.votedFirst(voter, pick);
        reactionKind = pick.id === result.winner ? 'backed-winner' : 'first-choice';
        reactionIcon = pick.id === result.winner ? 'check' : 'vote';
      }
      reactPool.push({
        id: voter.id,
        name: displayName(voter),
        person: voter,
        line: line2,
        icon: reactionIcon,
        kind: reactionKind
      });
    });
    /* Keep results repeatable, show both finalists, and prioritize
       actual transfers before filling any remaining slots at random. */
    var seedStr = election.id + '|' + (election.countedAt || 0);
    var seed = 0;
    for (var si = 0; si < seedStr.length; si++) seed = ((seed * 31) + seedStr.charCodeAt(si)) >>> 0;
    function seededRandom() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function shuffle(arr) {
      for (var sh = arr.length - 1; sh > 0; sh--) {
        var j = Math.floor(seededRandom() * (sh + 1));
        var tmp = arr[sh];
        arr[sh] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }
    var finalists = reactPool.filter(function (rp) {
      return rp.id === result.winner || (runnerId && rp.id === runnerId);
    });
    var rest = reactPool.filter(function (rp) { return finalists.indexOf(rp) === -1; });
    var transfers = shuffle(rest.filter(function (rp) { return rp.kind === 'transfer'; }));
    var otherReactions = shuffle(rest.filter(function (rp) { return rp.kind !== 'transfer'; }));
    var shown = finalists.concat(transfers.slice(0, 4));
    shown = shown.concat(otherReactions.slice(0, Math.max(0, 6 - shown.length)));
    shown.forEach(function (rp) {
      var row = document.createElement('div');
      row.className = 'mnn-reaction mnn-reaction--' + rp.kind;
      if (rp.person) row.appendChild(createTemplateAvatar(rp.person, 'small', rp.colour));
      else row.appendChild(svgIcon(rp.icon, 'mnn-reaction-icon'));
      var copy = document.createElement('div');
      copy.className = 'mnn-reaction-copy';
      var who = document.createElement('p');
      who.className = 'mnn-reaction-name';
      who.textContent = rp.name;
      copy.appendChild(who);
      var what = document.createElement('p');
      what.className = 'mnn-reaction-text';
      what.textContent = rp.line;
      copy.appendChild(what);
      row.appendChild(copy);
      reactList.appendChild(row);
    });
    reactCard.appendChild(reactList);
    content.appendChild(reactCard);

    /* Signoff, as the broadcast closes. */
    var signoff = document.createElement('p');
    signoff.className = 'mnn-signoff';
    signoff.appendChild(svgIcon('news', 'icon-small'));
    signoff.appendChild(document.createTextNode(' Thanks for watching! This has been Mii News Network.'));
    content.appendChild(signoff);
    var shareResultsButton = document.createElement('button');
    shareResultsButton.type = 'button';
    shareResultsButton.className = 'btn btn-secondary share-image-button';
    shareResultsButton.appendChild(svgIcon('share', 'icon-small'));
    shareResultsButton.appendChild(document.createTextNode(isMobileDevice() ? ' Share MNN report' : ' Download MNN report'));
    shareResultsButton.addEventListener('click', function () {
      try {
        shareSvgImage(
          createMnnShareSvg(election),
          1200,
          720,
          safeShareFileName(election.name) + '-mnn-results.png',
          'MNN results: ' + election.name,
          (winner ? winner.name : election.winnerName) + ' wins ' + election.name + ' on ' + (state.islandName || 'the island') + '.'
        );
      } catch (error) {
        console.error(error);
        setDataStatus('Could not prepare the MNN report image.', true);
      }
    });
    content.appendChild(shareResultsButton);

    /* Vote breakdown: minimised by default. Expand it to see and
       change each voter's ranking, then rerun the count. */
    var votesCard = document.createElement('div');
    votesCard.className = 'results-card results-votes';
    var votesToggle = document.createElement('button');
    votesToggle.type = 'button';
    votesToggle.className = 'results-votes-toggle';
    votesToggle.setAttribute('aria-expanded', 'false');
    votesToggle.setAttribute('aria-controls', 'resultsVotesBody');
    var votesToggleText = document.createElement('span');
    votesToggleText.appendChild(svgIcon('ballot', 'icon-small'));
    var votesToggleLabel = document.createElement('span');
    votesToggleLabel.textContent = 'Vote breakdown';
    votesToggleText.appendChild(votesToggleLabel);
    var votesTotal = document.createElement('span');
    votesTotal.className = 'results-votes-total';
    votesTotal.textContent = state.islanders.length + (state.islanders.length === 1 ? ' resident' : ' residents');
    votesToggleText.appendChild(votesTotal);
    var votesToggleIcon = svgIcon('back', 'icon-down');
    votesToggle.appendChild(votesToggleText);
    votesToggle.appendChild(votesToggleIcon);
    votesCard.appendChild(votesToggle);
    var votesBody = document.createElement('div');
    votesBody.className = 'results-votes-body';
    votesBody.id = 'resultsVotesBody';
    votesBody.hidden = true;
    var votesRendered = false;
    votesToggle.addEventListener('click', function () {
      votesBody.hidden = !votesBody.hidden;
      votesToggle.setAttribute('aria-expanded', votesBody.hidden ? 'false' : 'true');
      votesToggleIcon.setAttribute('class', 'icon ' + (votesBody.hidden ? 'icon-down' : 'icon-up'));
      /* The breakdown is built on first expand, not when the page
         loads, so a long voter list costs nothing until it is
         opened. */
      if (!votesBody.hidden && !votesRendered) {
        votesRendered = true;
        renderManualVotes(election, manual, true);
      }
    });
    var votesHint = document.createElement('p');
    votesHint.className = 'results-votes-hint';
    votesHint.appendChild(svgIcon('info', 'icon-small'));
    votesHint.appendChild(document.createTextNode(' Drag candidates or use the arrow controls to change a ranking, then rerun the count to update this result.'));
    votesBody.appendChild(votesHint);
    var manual = document.createElement('div');
    manual.className = 'results-votes-list';
    votesBody.appendChild(manual);
    var rerunBtn = document.createElement('button');
    rerunBtn.type = 'button';
    rerunBtn.className = 'btn btn-primary';
    rerunBtn.appendChild(svgIcon('reset', 'icon-small'));
    rerunBtn.appendChild(document.createTextNode(' Rerun the count'));
    rerunBtn.addEventListener('click', function () {
      /* A fresh rerun starts from the current votes, so any
         tie-break choice made for earlier votes must not decide
         this one. (A choice made in the tie area below is set
         after this, by that button's own handler.) */
      election.tieBreaks = {};
      save();
      rerunResultsCount();
    });
    votesBody.appendChild(rerunBtn);
    /* A rerun that ties is decided here, on the results page:
       the same choice the election page offers, with the rule
       stated, so a counted election never needs a dead end. */
    var rerunTieArea = document.createElement('div');
    rerunTieArea.className = 'tie-break-area';
    rerunTieArea.hidden = !resultsTie;
    var rerunTieText = document.createElement('p');
    rerunTieText.className = 'tie-break-text';
    if (resultsTie) {
      var tieVotes = resultsTie.counts[resultsTie.candidates[0]];
      rerunTieText.textContent = (resultsTie.final
        ? 'The rerun tied at ' + tieVotes + ' votes each in the final round. Choose the winner.'
        : 'The rerun tied at ' + tieVotes + ' votes each in round ' + resultsTie.round + '. Choose who to eliminate.') +
        ' Ties are broken by first preferences. If first preferences are also tied, you choose.';
    }
    rerunTieArea.appendChild(rerunTieText);
    var rerunTieOptions = document.createElement('div');
    rerunTieOptions.className = 'tie-break-options';
    if (resultsTie) {
      resultsTie.candidates.forEach(function (id) {
        var cand = islanderById(id);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-secondary';
        btn.textContent = resultsTie.final
          ? (cand ? displayName(cand) : (id === election.winnerId ? election.winnerName : id)) + ' wins'
          : 'Eliminate ' + (cand ? displayName(cand) : id);
        btn.addEventListener('click', function () {
          if (!election.tieBreaks) election.tieBreaks = {};
          if (resultsTie.final) election.tieBreaks[String(resultsTie.round)] = { winner: id };
          else election.tieBreaks[String(resultsTie.round)] = { eliminate: id };
          resultsTie = null;
          save();
          rerunResultsCount();
        });
        rerunTieOptions.appendChild(btn);
      });
    }
    rerunTieArea.appendChild(rerunTieOptions);
    votesBody.appendChild(rerunTieArea);
    votesCard.appendChild(votesBody);
    content.appendChild(votesCard);

    /* A counted election can be deleted too, from its results page.
       The confirm is inline, as on the election page. */
    var danger = document.createElement('div');
    danger.className = 'danger-zone';
    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.appendChild(svgIcon('trash', 'icon-small'));
    delBtn.appendChild(document.createTextNode(' Delete election'));
    var delConfirm = document.createElement('div');
    delConfirm.className = 'delete-confirm';
    delConfirm.hidden = true;
    var delText = document.createElement('p');
    delText.textContent = 'Delete this election? Its results and history entries will disappear too. This cannot be undone.';
    delConfirm.appendChild(delText);
    var delActions = document.createElement('div');
    delActions.className = 'form-actions';
    var delCancel = document.createElement('button');
    delCancel.type = 'button';
    delCancel.className = 'btn btn-secondary';
    delCancel.textContent = 'Cancel';
    var delConfirmBtn = document.createElement('button');
    delConfirmBtn.type = 'button';
    delConfirmBtn.className = 'btn btn-danger';
    delConfirmBtn.appendChild(svgIcon('trash', 'icon-small'));
    delConfirmBtn.appendChild(document.createTextNode(' Delete'));
    delActions.appendChild(delCancel);
    delActions.appendChild(delConfirmBtn);
    delConfirm.appendChild(delActions);
    danger.appendChild(delBtn);
    danger.appendChild(delConfirm);
    content.appendChild(danger);
    delBtn.addEventListener('click', function () { delConfirm.hidden = false; delBtn.hidden = true; });
    delCancel.addEventListener('click', function () { delConfirm.hidden = true; delBtn.hidden = false; });
    delConfirmBtn.addEventListener('click', function () {
      deleteElection(election.id);
      showMainPage();
    });
  }

  /* Rerun the count from the results page, without the timer: the
     result is already on screen, so the new count lands at once. */
  function rerunResultsCount() {
    var election = electionById(resultsElectionId);
    if (!election) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
    var ballots = state.islanders.map(function (v) { return election.votes[v.id]; }).filter(function (b) { return !!b; });
    var result = countPreferential(ballots, candidateIds, election.tieBreaks || {});
    if (result.status === 'tie') {
      resultsTie = result.tie;
      renderResultsPage();
      return;
    }
    if (!result.winner) {
      /* No formal votes: the old result no longer describes this
         election, so it is cleared rather than left on display. */
      resultsTie = null;
      election.countResult = null;
      election.countedAt = null;
      election.winnerName = null;
      election.winnerId = null;
      election.resultStale = false;
      election.tieBreaks = {};
      save();
      renderResultsPage();
      renderMainPage();
      setDataStatus('No formal votes. Complete the rankings, then rerun the count.', true);
      return;
    }
    var previousWinnerId = election.winnerId;
    var winner = islanderById(result.winner);
    election.countResult = result;
    election.countedAt = Date.now();
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : (election.winnerName || '');
    election.resultStale = false;
    election.activeElectionId = election.id;
    state.activeElectionId = election.id;
    rebuildOfficeIfEnded(election);
    save();
    renderResultsPage();
    renderMainPage();
    /* A winner change leaves the earlier transfer behind; say so
       rather than quietly dropping it. */
    if (previousWinnerId && previousWinnerId !== result.winner) {
      var staleTransfers = (state.transfers || []).filter(function (transfer) { return transfer.electionId === election.id; });
      if (staleTransfers.length) setDataStatus('The winner changed, so the earlier transfer for this election no longer applies.', false);
    }
  }

  $('resultsBack').addEventListener('click', function () { showMainPage(); });

  $('historyBack').addEventListener('click', function () { showMainPage(); });

  $('officialsBack').addEventListener('click', function () { showMainPage(); });

  function goToPage(n) {
    var isPage1 = n === 1;
    pageIslandEl.hidden = !isPage1;
    pageIslandersEl.hidden = isPage1;
    progressFill.style.width = isPage1 ? '50%' : '100%';
    progressText.textContent = isPage1 ? 'Step 1 of 2' : 'Step 2 of 2';
    var heading = document.getElementById(isPage1 ? 'pageIslandHeading' : 'pageIslandersHeading');
    if (heading) heading.focus();
    window.scrollTo(0, 0);
  }

  function prefillWizard() {
    islandNameInput.value = state.islandName || '';
    renderIslanders();
    updateFinishState();
  }

  /* ---------- Main page ---------- */

  function renderMainPage() {
    var statsNameEl = $('statsIslandName');
    if (statsNameEl) statsNameEl.textContent = state.islandName || 'Your island';
    var islandFlag = $('islandFlag');
    while (islandFlag.firstChild) islandFlag.removeChild(islandFlag.firstChild);
    islandFlag.appendChild(createIslandFlag(getIslandFlagIndex()));
    $('statsResidents').textContent = String(state.islanders.length);
    $('statsResidentsLabel').textContent = state.islanders.length === 1 ? 'Resident' : 'Residents';
    $('statsElections').textContent = String(state.elections.length);
    $('statsElectionsLabel').textContent = state.elections.length === 1 ? 'Election' : 'Elections';
    $('statsReferendums').textContent = String(state.referendums.length);
    $('statsReferendumsLabel').textContent = state.referendums.length === 1 ? 'Referendum' : 'Referendums';
    $('statsFirstUsed').textContent = state.createdAt ? formatMonthYear(state.createdAt) : '-';
    $('manageIslandersSub').textContent = state.islanders.length + ' resident' + (state.islanders.length === 1 ? '' : 's') + (state.islandName ? ' on ' + state.islandName : '');
    var residentAvatarStack = $('manageIslandersAvatars');
    while (residentAvatarStack.firstChild) residentAvatarStack.removeChild(residentAvatarStack.firstChild);
    residentAvatarStack.hidden = state.islanders.length === 0;
    state.islanders.slice(0, 3).forEach(function (islander) {
      residentAvatarStack.appendChild(createTemplateAvatar(islander, 'small'));
    });
    if (state.islanders.length > 3) {
      var overflow = document.createElement('span');
      overflow.className = 'resident-avatar-overflow';
      overflow.textContent = '+' + (state.islanders.length - 3);
      residentAvatarStack.appendChild(overflow);
    }
    var partyLogoStack = $('managePartiesLogos');
    while (partyLogoStack.firstChild) partyLogoStack.removeChild(partyLogoStack.firstChild);
    partyLogoStack.hidden = state.parties.length === 0;
    state.parties.slice(0, 3).forEach(function (party) {
      partyLogoStack.appendChild(createPartyLogo(partyColour(party), party.logoId, 'nav'));
    });
    if (state.parties.length > 3) {
      var partyOverflow = document.createElement('span');
      partyOverflow.className = 'party-logo-overflow';
      partyOverflow.textContent = '+' + (state.parties.length - 3);
      partyLogoStack.appendChild(partyOverflow);
    }
    $('managePartiesSub').textContent = state.parties.length + ' part' + (state.parties.length === 1 ? 'y' : 'ies');
    var officeCount = listOffices().length;
    var vacantCount = countRetirementVacancies();
    $('manageOfficialsTitle').textContent = multiLeadershipMode ? 'Manage officials' : 'Manage official';
    $('manageOfficialsSub').textContent = officeCount + (officeCount === 1 ? ' office' : ' offices') +
      (vacantCount > 0 ? ', ' + vacantCount + ' vacant' : '');
    var canCreateElection = state.islanders.length > 0;
    $('addElectionBtn').disabled = !canCreateElection;
    $('electionCreateHint').hidden = canCreateElection;
    $('addReferendumBtn').disabled = !canCreateElection;
    $('referendumCreateHint').hidden = canCreateElection;

    var leaderCard = $('leaderCard');
    var leadersMulti = $('leadersMulti');
    var currentLeaders = getCurrentLeaders();
    leaderCard.hidden = true;
    leadersMulti.hidden = true;
    leadersMulti.innerHTML = '';
    if (multiLeadershipMode) {
      if (currentLeaders.length) {
        leadersMulti.hidden = false;
        leadersMulti.style.setProperty('--office-count', String(currentLeaders.length));
        currentLeaders.forEach(function (leader) {
          var winner = leader.islander;
          var winnerName = winner ? displayName(winner) : (leader.winnerName || leader.election.winnerName);
          var winParty = winningPartyOf(leader.election);
          var leaderColour = partyColour(winParty);
          var partyName = winParty && winParty.name ? winParty.name : 'Independent';
          var card = document.createElement('button');
          card.type = 'button';
          card.className = 'leader-mini-card';
          card.style.setProperty('--office-colour', leaderColour);
          card.setAttribute('aria-label', 'See results for ' + leader.displayTitle + ': ' + leader.election.name);
          var visuals = document.createElement('span');
          visuals.className = 'leader-mini-visuals';
          visuals.setAttribute('aria-hidden', 'true');
          if (winner) visuals.appendChild(createTemplateAvatar(winner, 'small', leaderColour));
          if (winParty) visuals.appendChild(createPartyLogo(leaderColour, winParty.logoId, 'small'));
          var copy = document.createElement('span');
          copy.className = 'leader-mini-copy';
          var office = document.createElement('span');
          office.className = 'leader-mini-office';
          office.textContent = leader.displayTitle;
          var official = document.createElement('strong');
          official.className = 'leader-mini-name';
          official.textContent = winnerName;
          var party = document.createElement('span');
          party.className = 'leader-mini-party';
          party.textContent = partyName;
          copy.appendChild(office);
          copy.appendChild(official);
          copy.appendChild(party);
          card.appendChild(visuals);
          card.appendChild(copy);
          card.style.background = leaderColour;
          card.style.color = inkOn(leaderColour);
          card.addEventListener('click', function () { showResultsPage(leader.election.id); });
          leadersMulti.appendChild(card);
        });
      }
    } else {
      var leader = currentLeaders[0] || null;
      if (leader) {
        leaderCard.hidden = false;
        var winner = leader.islander;
        var winnerName = winner ? displayName(winner) : (leader.winnerName || leader.election.winnerName);
        $('leaderName').textContent = leader.displayTitle + ' ' + winnerName;
        var winParty = winningPartyOf(leader.election);
        var partyName = winParty ? (winParty.name || '') : '';
        $('leaderDetail').textContent = (partyName || winnerName) + ' forms government.';
        var leaderColour = partyColour(winParty);
        leaderCard.style.background = leaderColour;
        leaderCard.style.color = inkOn(leaderColour);
        leaderCard.classList.add('has-colour');
        var leaderVisuals = $('leaderVisuals');
        leaderVisuals.innerHTML = '';
        if (winner) leaderVisuals.appendChild(createTemplateAvatar(winner, 'regular', leaderColour));
        if (winParty) leaderVisuals.appendChild(createPartyLogo(leaderColour, winParty.logoId, 'small'));
        leaderVisuals.hidden = !winner && !winParty;
        leaderCard.setAttribute('aria-label', 'See results for ' + leader.election.name);
        leaderCard.onclick = function () { showResultsPage(leader.election.id); };
      } else {
        $('leaderVisuals').innerHTML = '';
        leaderCard.onclick = null;
      }
    }

    renderElections();
    renderReferendums();
  }

  function renderElections() {
    var list = $('electionList');
    var editButton = $('editElectionsBtn');
    editButton.setAttribute('aria-pressed', String(electionEditMode));
    var editButtonLabel = electionEditMode ? 'Done managing elections' : 'Manage elections';
    editButton.setAttribute('aria-label', editButtonLabel);
    editButton.title = editButtonLabel;
    list.innerHTML = '';
    var sorted = state.elections.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    sorted.forEach(function (election) {
      var li = document.createElement('li');
      li.className = 'election-item' + (electionEditMode ? ' is-managing' : '') + (election.winnerName ? ' has-winner' : '');
      var winningParty = winningPartyOf(election);
      if (election.winnerName && winningParty) li.style.setProperty('--winner-colour', partyColour(winningParty));
      li.addEventListener('click', function (event) {
        if (electionEditMode || event.target.closest('button, input, form')) return;
        if (election.winnerName) showResultsPage(election.id);
        else showElectionPage(election.id);
      });
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var nameInput = null;
      if (electionEditMode) {
        nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'election-home-name-input';
        nameInput.value = election.name;
        nameInput.maxLength = 60;
        nameInput.required = true;
        nameInput.setAttribute('aria-label', 'Rename ' + election.name);
      } else {
        var name = document.createElement('div');
        name.className = 'election-item-name';
        name.textContent = election.name;
      }
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      var electionDateLabel = election.countedAt
        ? 'Voted ' + formatShortDate(election.countedAt)
        : 'Created ' + formatShortDate(election.createdAt);
      sub.textContent = election.candidateCount + ' candidates · ' + electionDateLabel;
      text.appendChild(electionEditMode ? nameInput : name);
      text.appendChild(sub);

      var actions = document.createElement('span');
      actions.className = 'election-item-actions';
      if (electionEditMode) {
        if (pendingDeleteElectionId === election.id) {
          /* Inline confirm in place of the rename controls: deleting
             a counted election also removes its history entries. */
          sub.textContent = 'Delete "' + election.name + '"?' + (election.winnerName ? ' Its results and history entries will disappear too.' : '') + ' This cannot be undone.';
          var cancelDelete = document.createElement('button');
          cancelDelete.type = 'button';
          cancelDelete.className = 'btn btn-secondary';
          cancelDelete.textContent = 'Cancel';
          cancelDelete.addEventListener('click', function () {
            pendingDeleteElectionId = null;
            renderElections();
          });
          var confirmDelete = document.createElement('button');
          confirmDelete.type = 'button';
          confirmDelete.className = 'btn btn-danger';
          confirmDelete.appendChild(svgIcon('trash', 'icon-small'));
          confirmDelete.appendChild(document.createTextNode('Delete'));
          confirmDelete.addEventListener('click', function () {
            pendingDeleteElectionId = null;
            deleteElection(election.id);
            renderMainPage();
          });
          actions.appendChild(cancelDelete);
          actions.appendChild(confirmDelete);
        } else {
          var saveName = document.createElement('button');
          saveName.type = 'button';
          saveName.className = 'btn btn-secondary';
          saveName.appendChild(svgIcon('check', 'icon-small'));
          saveName.appendChild(document.createTextNode('Save'));
          var commitElectionName = function () {
            var newName = nameInput.value.trim();
            if (!newName) {
              nameInput.setCustomValidity('Enter an election name.');
              nameInput.reportValidity();
              return;
            }
            nameInput.setCustomValidity('');
            election.name = newName;
            electionEditMode = false;
            save();
            renderElections();
          };
          nameInput.addEventListener('input', function () { nameInput.setCustomValidity(''); });
          nameInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitElectionName();
            }
          });
          saveName.addEventListener('click', commitElectionName);
          var remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'btn btn-danger';
          remove.appendChild(svgIcon('trash', 'icon-small'));
          remove.appendChild(document.createTextNode('Delete'));
          remove.addEventListener('click', function () {
            pendingDeleteElectionId = election.id;
            renderElections();
          });
          actions.appendChild(saveName);
          actions.appendChild(remove);
        }
      } else if (election.winnerName) {
        var status = document.createElement('span');
        status.className = 'election-item-status is-winner';
        var winner = election.winnerId ? islanderById(election.winnerId) : null;
        if (winner) status.appendChild(createTemplateAvatar(winner, 'small', winningParty ? partyColour(winningParty) : undefined));
        var winnerName = document.createElement('span');
        winnerName.className = 'election-item-winner-name';
        winnerName.textContent = winner ? displayName(winner) : election.winnerName;
        status.appendChild(winnerName);
        actions.appendChild(status);
        var results = document.createElement('button');
        results.type = 'button';
        results.className = 'election-results-btn';
        results.textContent = 'See results';
        results.addEventListener('click', function () { showResultsPage(election.id); });
        actions.appendChild(results);
      } else {
        var status2 = document.createElement('span');
        status2.className = 'election-item-status';
        status2.textContent = 'Not run yet';
        actions.appendChild(status2);
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'election-edit-btn';
        var icon = svgIcon('edit');
        edit.appendChild(icon);
        edit.appendChild(document.createTextNode('Edit'));
        edit.addEventListener('click', function () { showElectionPage(election.id); });
        actions.appendChild(edit);
      }
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  /* ---------- Referendums ---------- */

  /* Referendums on the main page, most recent first. A counted
     referendum is locked: no Edit button, just the result and a
     "See result" button. Clicking a row opens the referendum page. */
  function renderReferendums() {
    var list = $('referendumList');
    list.innerHTML = '';
    var sorted = state.referendums.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    sorted.forEach(function (ref) {
      var li = document.createElement('li');
      li.className = 'election-item';
      li.addEventListener('click', function (event) {
        if (event.target.closest('button, input, form')) return;
        showReferendumPage(ref.id);
      });
      var text = document.createElement('div');
      text.className = 'election-item-text';
      var name = document.createElement('div');
      name.className = 'election-item-name';
      name.textContent = ref.question;
      var sub = document.createElement('div');
      sub.className = 'election-item-sub';
      var dateLabel = ref.countedAt
        ? 'Voted ' + formatShortDate(ref.countedAt)
        : 'Created ' + formatShortDate(ref.createdAt);
      if (ref.result) {
        sub.textContent = referendumOutcomeLabel(referendumOutcome(ref.result)) +
          ' · ' + ref.result.yes + ' Yes, ' + ref.result.no + ' No · ' + dateLabel;
      } else {
        sub.textContent = 'Not run yet · ' + dateLabel;
      }
      text.appendChild(name);
      text.appendChild(sub);
      var actions = document.createElement('span');
      actions.className = 'election-item-actions';
      if (ref.result) {
        var outcome = referendumOutcome(ref.result);
        var status = document.createElement('span');
        status.className = 'election-item-status referendum-status--' + outcome;
        status.textContent = referendumOutcomeLabel(outcome);
        actions.appendChild(status);
        var seeResult = document.createElement('button');
        seeResult.type = 'button';
        seeResult.className = 'election-results-btn';
        seeResult.textContent = 'See result';
        seeResult.addEventListener('click', function () { showReferendumPage(ref.id); });
        actions.appendChild(seeResult);
      } else {
        var status2 = document.createElement('span');
        status2.className = 'election-item-status';
        status2.textContent = 'Not run yet';
        actions.appendChild(status2);
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'election-edit-btn';
        edit.appendChild(svgIcon('edit'));
        edit.appendChild(document.createTextNode('Edit'));
        edit.addEventListener('click', function () { showReferendumPage(ref.id); });
        actions.appendChild(edit);
      }
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  function renderReferendumPage() {
    var ref = getEditingReferendum();
    if (!ref) { showMainPage(); return; }
    $('referendumPageTitle').textContent = ref.question;
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
    $('referendumQuestionInput').value = ref.question;
    $('referendumQuestionInput').disabled = !!ref.result;
    renderReferendumStances();
    renderReferendumVoteMode();
    renderReferendumCountArea();
  }

  /* One Yes / Maybe / No stance picker per party. Leaderless
     parties can still take a stance; a party with no members
     simply has no voters. Counted referendums are locked, so the
     pickers are disabled once there is a result. */
  function renderReferendumStances() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var list = $('referendumStanceList');
    list.innerHTML = '';
    var counted = !!ref.result;
    if (state.parties.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'field-hint';
      empty.textContent = 'No parties yet. Add a party on the Manage parties page, then come back to set its stance.';
      list.appendChild(empty);
      return;
    }
    state.parties.forEach(function (party) {
      var row = document.createElement('div');
      row.className = 'ref-stance-row';
      var label = document.createElement('div');
      label.className = 'ref-stance-party';
      label.appendChild(createPartyLogo(partyColour(party), party.logoId, 'small'));
      var name = document.createElement('span');
      name.className = 'ref-stance-name';
      name.textContent = party.name || 'Unnamed party';
      label.appendChild(name);
      var memberCount = (party.memberIds || []).length;
      var count = document.createElement('span');
      count.className = 'ref-stance-count';
      count.textContent = memberCount + (memberCount === 1 ? ' member' : ' members');
      label.appendChild(count);
      row.appendChild(label);
      var segmented = document.createElement('div');
      segmented.className = 'candidate-segmented ref-stance-segmented';
      ['yes', 'maybe', 'no'].forEach(function (value) {
        var segLabel = document.createElement('label');
        segLabel.className = 'candidate-segment';
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'refStance-' + party.id;
        input.value = value;
        input.checked = referendumStanceFor(ref, party.id) === value;
        input.disabled = counted;
        input.addEventListener('change', function () {
          ref.stances[party.id] = value;
          /* Stances shape the generated votes, so an auto-mode
             referendum is regenerated to match. */
          if (ref.voteMode === 'auto') ref.votes = generateReferendumVotes(ref);
          save();
          renderReferendumVoteMode();
          renderReferendumCountArea();
        });
        var span = document.createElement('span');
        span.textContent = value === 'yes' ? 'Yes' : (value === 'no' ? 'No' : 'Maybe');
        segLabel.appendChild(input);
        segLabel.appendChild(span);
        segmented.appendChild(segLabel);
      });
      row.appendChild(segmented);
      list.appendChild(row);
    });
  }

  function renderReferendumVoteMode() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var counted = !!ref.result;
    var radio = document.querySelector('input[name="referendumVoteMode"][value="' + ref.voteMode + '"]');
    if (radio) radio.checked = true;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="referendumVoteMode"]'), function (r) { r.disabled = counted; });
    var hint = $('referendumVoteModeHint');
    var summary = $('referendumVoteSummary');
    var manual = $('referendumManualVotes');
    var draftButton = $('generateDraftReferendumVotesBtn');
    var draftLabel = $('generateDraftReferendumVotesLabel');
    var draftConfirmText = $('generateDraftReferendumConfirmText');
    /* Auto mode always has votes: generate them the first time the
       page is shown, so the count can run straight away. */
    if (ref.voteMode === 'auto' && Object.keys(ref.votes).length === 0) {
      ref.votes = generateReferendumVotes(ref);
      save();
    }
    if (counted) {
      hint.textContent = 'This referendum has been counted. Regenerate the votes to run it again.';
      var countedVotes = Object.keys(ref.votes).length;
      summary.textContent = countedVotes + ' vote' + (countedVotes === 1 ? '' : 's') + ' counted.';
      manual.hidden = true;
      draftButton.hidden = false;
      draftLabel.textContent = 'Regenerate votes';
      draftConfirmText.textContent = 'Replace the counted votes with new generated votes? The result will be cleared.';
      return;
    }
    if (ref.voteMode === 'auto') {
      hint.textContent = 'Votes are generated from each party\'s stance, with a little randomness so results can vary. Yes parties mostly vote Yes, No parties mostly vote No, and Maybe parties split about evenly.';
      var votes = Object.keys(ref.votes).length;
      summary.textContent = votes > 0 ? votes + ' vote' + (votes === 1 ? '' : 's') + ' generated.' : '';
      manual.hidden = true;
      draftButton.hidden = true;
    } else {
      hint.textContent = 'Set each islander\'s vote below. Islanders without a vote are not counted.';
      summary.textContent = '';
      manual.hidden = false;
      draftButton.hidden = false;
      draftLabel.textContent = 'Generate draft votes';
      draftConfirmText.textContent = 'Replace your current votes with generated draft votes? Your hand-made votes will be lost.';
      renderReferendumManualVotes();
    }
  }

  /* One Yes/No control per islander, simpler than election
     rankings: a single vote each. */
  function renderReferendumManualVotes() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var container = $('referendumManualVotes');
    container.innerHTML = '';
    state.islanders.forEach(function (voter) {
      var row = document.createElement('div');
      row.className = 'ref-manual-row';
      var who = document.createElement('div');
      who.className = 'ref-manual-voter';
      who.appendChild(createTemplateAvatar(voter, 'small'));
      var name = document.createElement('span');
      name.className = 'ref-manual-name';
      name.textContent = displayName(voter);
      who.appendChild(name);
      var party = partyForIslander(voter.id);
      var chip = document.createElement('span');
      chip.className = 'voter-party-chip';
      chip.textContent = party ? (party.name || 'Unnamed party') : 'Independent';
      who.appendChild(chip);
      row.appendChild(who);
      var segmented = document.createElement('div');
      segmented.className = 'candidate-segmented ref-vote-segmented';
      ['yes', 'no'].forEach(function (value) {
        var segLabel = document.createElement('label');
        segLabel.className = 'candidate-segment';
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'refVote-' + voter.id;
        input.value = value;
        input.checked = ref.votes[voter.id] === value;
        input.addEventListener('change', function () {
          ref.votes[voter.id] = value;
          save();
          renderReferendumCountArea();
        });
        var span = document.createElement('span');
        span.textContent = value === 'yes' ? 'Yes' : 'No';
        segLabel.appendChild(input);
        segLabel.appendChild(span);
        segmented.appendChild(segLabel);
      });
      row.appendChild(segmented);
      container.appendChild(row);
    });
  }

  function renderReferendumCountArea() {
    var ref = getEditingReferendum();
    if (!ref) return;
    var votes = Object.keys(ref.votes).filter(function (id) {
      return ref.votes[id] === 'yes' || ref.votes[id] === 'no';
    }).length;
    var summary = $('referendumCountSummary');
    var countBtn = $('countReferendumBtn');
    if (ref.result) {
      summary.textContent = '';
      countBtn.hidden = true;
      showReferendumResult(ref);
    } else {
      $('referendumCountResult').hidden = true;
      $('referendumCountResult').innerHTML = '';
      countBtn.hidden = false;
      countBtn.disabled = votes === 0;
      summary.textContent = votes > 0
        ? votes + ' vote' + (votes === 1 ? '' : 's') + ' recorded. A strict majority of Yes is needed for the motion to pass.'
        : 'No votes yet. Generate or set the votes first.';
    }
  }

  /* Count the votes and store the result. No timed reveal: a
     referendum is a straight Yes/No tally. */
  function countReferendum() {
    var ref = getEditingReferendum();
    if (!ref || ref.result) return;
    var tally = tallyReferendumVotes(ref);
    if (tally.yes + tally.no === 0) return;
    ref.result = tally;
    ref.countedAt = Date.now();
    save();
    renderReferendumPage();
  }

  /* The result, just for the record: the outcome, a Yes/No bar,
     and how each party's members actually voted, so it is clear
     which parties held together and which split. */
  function showReferendumResult(ref) {
    var area = $('referendumCountResult');
    area.innerHTML = '';
    area.hidden = false;
    var tally = ref.result;
    var outcome = referendumOutcome(tally);
    var total = tally.yes + tally.no;
    var card = document.createElement('div');
    card.className = 'count-winner-card';
    card.appendChild(svgIcon('vote', 'count-winner-icon'));
    var copy = document.createElement('div');
    copy.className = 'count-winner-copy';
    var kicker = document.createElement('p');
    kicker.className = 'count-winner-kicker';
    kicker.textContent = 'Referendum complete';
    copy.appendChild(kicker);
    var headline = document.createElement('p');
    headline.className = 'count-winner';
    headline.textContent = referendumOutcomeLabel(outcome);
    copy.appendChild(headline);
    var detail = document.createElement('p');
    detail.className = 'count-detail';
    detail.textContent = (outcome === 'yes'
      ? 'The motion passes.'
      : (outcome === 'no' ? 'The motion does not pass.' : 'The motion needs a strict majority of Yes to pass.')) +
      ' ' + tally.yes + ' Yes, ' + tally.no + ' No · ' + formatShortDate(ref.countedAt);
    copy.appendChild(detail);
    card.appendChild(copy);
    area.appendChild(card);
    var yesPct = total > 0 ? Math.round((tally.yes / total) * 100) : 0;
    var noPct = total > 0 ? 100 - yesPct : 0;
    var bar = document.createElement('div');
    bar.className = 'ref-bar';
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', tally.yes + ' Yes votes and ' + tally.no + ' No votes');
    var yesSeg = document.createElement('div');
    yesSeg.className = 'ref-bar-yes';
    yesSeg.style.width = yesPct + '%';
    var noSeg = document.createElement('div');
    noSeg.className = 'ref-bar-no';
    noSeg.style.width = noPct + '%';
    bar.appendChild(yesSeg);
    bar.appendChild(noSeg);
    area.appendChild(bar);
    var barLabels = document.createElement('p');
    barLabels.className = 'ref-bar-labels';
    barLabels.textContent = 'Yes ' + yesPct + '% (' + tally.yes + ') · No ' + noPct + '% (' + tally.no + ')';
    area.appendChild(barLabels);
    var breakdownTitle = document.createElement('h4');
    breakdownTitle.className = 'count-rounds-title';
    breakdownTitle.textContent = 'How each party voted';
    area.appendChild(breakdownTitle);
    var breakdown = document.createElement('div');
    breakdown.className = 'ref-breakdown';
    state.parties.forEach(function (party) {
      var members = (party.memberIds || []).filter(function (id) { return !!islanderById(id); });
      if (members.length === 0) return;
      var yes = 0, no = 0;
      members.forEach(function (id) {
        if (ref.votes[id] === 'yes') yes++;
        else if (ref.votes[id] === 'no') no++;
      });
      breakdown.appendChild(refBreakdownRow(party.name || 'Unnamed party', partyColour(party), party.logoId, yes, no));
    });
    var independents = state.islanders.filter(function (isl) { return !partyForIslander(isl.id); });
    if (independents.length > 0) {
      var indYes = 0, indNo = 0;
      independents.forEach(function (isl) {
        if (ref.votes[isl.id] === 'yes') indYes++;
        else if (ref.votes[isl.id] === 'no') indNo++;
      });
      breakdown.appendChild(refBreakdownRow('Independent', null, null, indYes, indNo));
    }
    area.appendChild(breakdown);
  }

  function refBreakdownRow(name, colour, logoId, yes, no) {
    var row = document.createElement('div');
    row.className = 'ref-breakdown-row';
    var label = document.createElement('span');
    label.className = 'ref-breakdown-party';
    if (colour) label.appendChild(createPartyLogo(colour, logoId, 'small'));
    var nameEl = document.createElement('span');
    nameEl.textContent = name;
    label.appendChild(nameEl);
    row.appendChild(label);
    var counts = document.createElement('span');
    counts.className = 'ref-breakdown-votes';
    counts.textContent = 'Yes ' + yes + ' · No ' + no;
    row.appendChild(counts);
    return row;
  }

  /* Deleting a referendum touches nothing else: no election,
     party or resident is involved in one. */
  function deleteReferendum(id) {
    state.referendums = state.referendums.filter(function (r) { return r.id !== id; });
    save();
  }

  /* ---------- Resident management ---------- */

  /* What a resident is involved in, for delete confirmations:
     party leader or member, candidate, winner, office holder. */
  function describeIslanderInvolvement(id) {
    var person = islanderById(id);
    var name = person ? person.name : 'This resident';
    var lines = [];
    state.parties.forEach(function (party) {
      if (party.leaderId === id) lines.push(name + ' leads the ' + (party.name || 'Unnamed party') + '.');
      else if ((party.memberIds || []).indexOf(id) !== -1) lines.push(name + ' is a member of the ' + (party.name || 'Unnamed party') + '.');
    });
    state.elections.forEach(function (election) {
      var isCandidate = false;
      var isWinner = election.winnerId === id;
      election.parties.forEach(function (slot) {
        if (slot.leaderId === id) isCandidate = true;
      });
      if (isWinner) lines.push(name + ' is the winner of ' + election.name + '. The result will keep ' + name + '\'s name, but ' + name + ' will no longer be an islander.');
      else if (isCandidate && election.countResult) lines.push(name + ' is a candidate in ' + election.name + '. Deleting ' + name + ' will erase that election\'s result.');
      else if (isCandidate) lines.push(name + ' is a candidate in ' + election.name + '.');
    });
    listOffices().forEach(function (office) {
      var holder = currentHolderForTitle(office.titleKey);
      if (holder && holder.winnerId === id && holder.election.winnerId !== id) lines.push(name + ' currently holds the ' + office.displayTitle + ' office.');
    });
    return lines;
  }

  /* Recompute a counted election's formal/informal totals from the
     ballots that remain, after a voter is removed. */
  function recomputeCountTotals(election) {
    if (!election.countResult) return;
    var candidateIds = getCandidateIds(election);
    var ballots = state.islanders.map(function (v) { return election.votes[v.id]; }).filter(function (b) { return !!b; });
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); }).length;
    election.countResult.formal = formal;
    election.countResult.informal = ballots.length - formal;
  }

  function removeIslander(id) {
    /* Elections that lose a candidate need their votes repaired so
       the remaining ballots stay usable. */
    var removedCandidateFrom = [];
    state.elections.forEach(function (election) {
      election.parties.forEach(function (p) {
        if (p.leaderId === id) removedCandidateFrom.push(election);
      });
    });
    state.islanders = state.islanders.filter(function (isl) { return isl.id !== id; });
    /* Clean up any party that used them as a leader or a member. */
    state.parties.forEach(function (party) {
      if (party.leaderId === id) party.leaderId = '';
      party.memberIds = (party.memberIds || []).filter(function (m) { return m !== id; });
    });
    /* Clean up any election that used them as a leader or a voter. */
    state.elections.forEach(function (election) {
      election.parties.forEach(function (p) {
        /* A counted election keeps its winner's slot so the result
           survives; normaliseState preserves the winner as a
           former islander. */
        if (p.leaderId === id && !(election.countResult && election.winnerId === id)) p.leaderId = '';
        p.memberIds = (p.memberIds || []).filter(function (m) { return m !== id; });
      });
      if (election.votes) delete election.votes[id];
    });
    /* Clean up any referendum that used them as a voter. A counted
       referendum keeps its result, recomputed from the votes that
       remain. */
    state.referendums.forEach(function (ref) {
      if (ref.votes) delete ref.votes[id];
      if (ref.result) ref.result = tallyReferendumVotes(ref);
    });
    /* Repair the votes of elections that lost a candidate. A counted
       election whose winner was removed keeps its result; any other
       counted election loses its result when its lineup changes. */
    removedCandidateFrom.forEach(function (election) {
      if (election.countResult && election.winnerId === id) return;
      if (election.countResult) {
        election.countResult = null;
        election.countedAt = null;
        election.winnerName = null;
        election.winnerId = null;
        election.tieBreaks = {};
        election.resultStale = false;
      }
      election.tieBreaks = {};
      if (election.voteMode === 'auto') election.votes = generateVotes(election);
      else {
        Object.keys(election.votes).forEach(function (voterId) {
          election.votes[voterId] = election.votes[voterId].filter(function (candidateId) { return candidateId !== id; });
        });
      }
    });
    /* A voter removed from a counted election changes its totals. */
    state.elections.forEach(function (election) {
      if (election.countResult) recomputeCountTotals(election);
    });
    save();
  }

  function renderResidentPage() {
    $('residentCountSub').textContent = state.islanders.length + ' resident' + (state.islanders.length === 1 ? '' : 's') + (state.islandName ? ' on ' + state.islandName : '');
    var groups = $('familyGroups');
    /* Move the add/edit form out of the groups before rebuilding, or
       clearing the groups would destroy the form element. */
    var form = $('residentAddForm');
    if (form.parentNode && form.parentNode !== $('residentPage')) {
      $('residentPage').appendChild(form);
    }
    groups.innerHTML = '';
    Object.keys(PERSONALITIES).forEach(function (family) {
      var members = state.islanders.filter(function (isl) { return isl.family === family; });
      members.sort(function (a, b) {
        var typeOrder = a.type.localeCompare(b.type, 'en-AU', { sensitivity: 'base' });
        return typeOrder || a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
      });
      var section = document.createElement('section');
      section.className = 'family-group';
      section.setAttribute('data-family', family);
      var header = document.createElement('div');
      header.className = 'family-header';
      var name = document.createElement('h3');
      name.className = 'family-name';
      name.textContent = family;
      var count = document.createElement('span');
      count.className = 'family-count';
      count.textContent = members.length + (members.length === 1 ? ' resident' : ' residents');
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'family-add-btn';
      addBtn.setAttribute('aria-label', 'Add a ' + family + ' islander');
      var addIcon = svgIcon('plus');
      addBtn.appendChild(addIcon);
      addBtn.addEventListener('click', function () { openResidentAddForm(family); });
      header.appendChild(name);
      header.appendChild(count);
      header.appendChild(addBtn);
      section.appendChild(header);
      if (members.length === 0) {
        var empty = document.createElement('p');
        empty.className = 'family-empty';
        empty.textContent = 'No ' + family.toLowerCase() + ' residents yet.';
        section.appendChild(empty);
      } else {
        var list = document.createElement('ul');
        list.className = 'resident-list';
        members.forEach(function (islander) {
          var li = document.createElement('li');
          li.className = 'resident-item';
          li.setAttribute('data-islander-id', islander.id);
          li.setAttribute('data-family', islander.family);
          li.appendChild(createTemplateAvatar(islander, 'regular'));
          var text = document.createElement('div');
          text.className = 'resident-item-text';
          var nm = document.createElement('div');
          nm.className = 'resident-item-name';
          nm.textContent = islander.name;
          var sub = document.createElement('div');
          sub.className = 'resident-item-sub';
          sub.textContent = islander.type + ' · ' + islander.family;
          text.appendChild(nm);
          text.appendChild(sub);
          var editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'resident-edit';
          editBtn.setAttribute('aria-label', 'Edit ' + islander.name);
          var editIcon = svgIcon('edit');
          editBtn.appendChild(editIcon);
          editBtn.addEventListener('click', function () { openResidentEditForm(islander.id); });
          var remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'resident-remove';
          remove.setAttribute('aria-label', 'Remove ' + islander.name);
          var icon = svgIcon('trash');
          remove.appendChild(icon);
          remove.addEventListener('click', function () {
            var involvement = describeIslanderInvolvement(islander.id);
            var confirmBox = document.createElement('div');
            confirmBox.className = 'delete-confirm resident-delete-confirm';
            var confirmText = document.createElement('p');
            confirmText.textContent = 'Remove ' + islander.name + '?' + (involvement.length ? ' ' + involvement.join(' ') : '') + ' This cannot be undone.';
            confirmBox.appendChild(confirmText);
            var actions = document.createElement('div');
            actions.className = 'form-actions';
            var cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'btn btn-secondary';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.addEventListener('click', function () { renderResidentPage(); });
            var confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'btn btn-danger';
            confirmBtn.textContent = 'Remove';
            confirmBtn.addEventListener('click', function () {
              removeIslander(islander.id);
              renderResidentPage();
            });
            actions.appendChild(cancelBtn);
            actions.appendChild(confirmBtn);
            confirmBox.appendChild(actions);
            var confirmLi = document.createElement('li');
            confirmLi.className = 'delete-confirm-row';
            confirmLi.appendChild(confirmBox);
            li.parentNode.insertBefore(confirmLi, li.nextSibling);
            remove.disabled = true;
            confirmBtn.focus();
          });
          li.appendChild(text);
          li.appendChild(editBtn);
          li.appendChild(remove);
          list.appendChild(li);
        });
        section.appendChild(list);
      }
      groups.appendChild(section);
    });
    placeResidentForm();
  }

  /* Put the add/edit form where it belongs: in place of the resident
     being edited (that card hides while the form is open), at the end
     of the family group when adding, or back at the end of the page
     when the form is closed. */
  function placeResidentForm() {
    var form = $('residentAddForm');
    var page = $('residentPage');
    var prev = page.querySelector('.resident-item.is-editing');
    if (prev) prev.classList.remove('is-editing');
    if (form.hidden) {
      if (form.parentNode !== page) page.appendChild(form);
      return;
    }
    if (editingResidentId) {
      var item = page.querySelector('.resident-item[data-islander-id="' + editingResidentId + '"]');
      if (item) {
        item.classList.add('is-editing');
        item.parentNode.insertBefore(form, item);
        return;
      }
    }
    if (addingFamily) {
      var group = page.querySelector('.family-group[data-family="' + addingFamily + '"]');
      if (group) {
        group.appendChild(form);
        return;
      }
    }
    if (form.parentNode !== page) page.appendChild(form);
  }

  function openResidentAddForm(family) {
    miiWarningFor = '';
    $('residentAddMiiWarning').hidden = true;
    addingFamily = family;
    $('residentAddTitle').textContent = 'Add a ' + family + ' islander';
    var select = $('residentAddPersonality');
    select.innerHTML = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a personality';
    select.appendChild(placeholder);
    PERSONALITIES[family].forEach(function (type) {
      var opt = document.createElement('option');
      opt.value = type;
      opt.textContent = type;
      select.appendChild(opt);
    });
    $('residentAddName').value = '';
    $('residentAddMiiShareUrl').value = '';
    $('residentAddError').hidden = true;
    $('residentAddForm').hidden = false;
    placeResidentForm();
    $('residentAddName').focus();
  }

  function openResidentEditForm(id) {
    var islander = islanderById(id);
    if (!islander) return;
    editingResidentId = id;
    addingFamily = islander.family;
    $('residentAddTitle').textContent = 'Edit ' + islander.name;
    var select = $('residentAddPersonality');
    select.innerHTML = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a personality';
    select.appendChild(placeholder);
    Object.keys(PERSONALITIES).forEach(function (family) {
      var group = document.createElement('optgroup');
      group.label = family;
      PERSONALITIES[family].forEach(function (type) {
        var opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        if (type === islander.type) opt.selected = true;
        group.appendChild(opt);
      });
      select.appendChild(group);
    });
    $('residentAddName').value = islander.name;
    miiWarningFor = '';
    $('residentAddMiiWarning').hidden = true;
    $('residentAddMiiShareUrl').value = islander.miiShareUrl || '';
    $('residentAddSubmit').textContent = 'Save';
    $('residentAddError').hidden = true;
    $('residentAddForm').hidden = false;
    placeResidentForm();
    $('residentAddName').focus();
  }

  function closeResidentAddForm() {
    $('residentAddMiiWarning').hidden = true;
    miiWarningFor = '';
    $('residentAddForm').hidden = true;
    addingFamily = null;
    editingResidentId = null;
    $('residentAddSubmit').textContent = 'Add islander';
    placeResidentForm();
  }

  $('residentBack').addEventListener('click', function () {
    closeResidentAddForm();
    showMainPage();
  });
  $('residentAddCancel').addEventListener('click', function () { closeResidentAddForm(); });
  $('residentAddForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('residentAddName').value.trim();
    var type = $('residentAddPersonality').value;
    var miiShareInput = $('residentAddMiiShareUrl').value.trim();
    if (!name || !type) {
      $('residentAddError').textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      $('residentAddError').hidden = false;
      if (!name) $('residentAddName').focus(); else $('residentAddPersonality').focus();
      return;
    }
    var miiShare = miiShareInput ? parseTomodachiShareMiiUrl(miiShareInput) : null;
    if (miiShareInput && !miiShare) {
      $('residentAddError').textContent = 'Use a Tomodachi Share Mii page URL or its direct Mii image URL.';
      $('residentAddError').hidden = false;
      $('residentAddMiiShareUrl').focus();
      return;
    }
    var miiShareUrl = miiShare ? miiShare.value : '';
    /* Two residents sharing one Mii is allowed (twins are a real
       case), but it is usually a mistake, so warn and save only
       once the warning has been seen for this URL. */
    if (miiShareUrl) {
      var otherUser = null;
      state.islanders.forEach(function (other) {
        if (other.id !== editingResidentId && other.miiShareUrl === miiShareUrl) otherUser = other;
      });
      if (otherUser && miiWarningFor !== miiShareUrl) {
        $('residentAddMiiWarning').textContent = otherUser.name + ' already uses this Mii. If they are twins, that is fine. Save again to confirm.';
        $('residentAddMiiWarning').hidden = false;
        miiWarningFor = miiShareUrl;
        $('residentAddMiiShareUrl').focus();
        return;
      }
    }
    $('residentAddError').hidden = true;
    if (editingResidentId) {
      var existing = islanderById(editingResidentId);
      if (existing) {
        existing.name = name;
        existing.type = type;
        existing.family = TYPE_TO_FAMILY[type];
        existing.miiShareUrl = miiShareUrl;
      }
    } else {
      state.islanders.push({ id: uid('m'), name: name, type: type, family: TYPE_TO_FAMILY[type], miiShareUrl: miiShareUrl });
    }
    save();
    closeResidentAddForm();
    renderResidentPage();
  });
  $('residentAddName').addEventListener('input', function () { $('residentAddError').hidden = true; });
  $('residentAddPersonality').addEventListener('change', function () { $('residentAddError').hidden = true; });
  $('residentAddMiiShareUrl').addEventListener('input', function () {
    $('residentAddError').hidden = true;
    var value = $('residentAddMiiShareUrl').value.trim();
    var parsed = value ? parseTomodachiShareMiiUrl(value) : null;
    var warning = $('residentAddMiiWarning');
    if (parsed) {
      var other = null;
      state.islanders.forEach(function (resident) {
        if (resident.id !== editingResidentId && resident.miiShareUrl === parsed.value) other = resident;
      });
      if (other) {
        warning.textContent = other.name + ' already uses this Mii. If they are twins, that is fine.';
        warning.hidden = false;
        return;
      }
    }
    warning.hidden = true;
    miiWarningFor = '';
  });

  /* ---------- Party management ---------- */

  function renderPartyPage() {
    $('partyCountSub').textContent = state.parties.length + ' part' + (state.parties.length === 1 ? 'y' : 'ies');
    var list = $('partyList');
    var sortMode = $('partySortMode').value;
    var parties = state.parties.slice();
    if (sortMode === 'alphabetical') {
      parties.sort(function (a, b) {
        return (a.name || 'Unnamed party').localeCompare(b.name || 'Unnamed party', 'en-AU', { sensitivity: 'base' });
      });
    }
    /* Move the form out of the list before rebuilding, or clearing
       the list would destroy the form element. */
    var form = $('partyForm');
    if (form.parentNode && form.parentNode !== $('partyPage')) {
      $('partyPage').appendChild(form);
    }
    list.innerHTML = '';
    if (state.parties.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'family-empty';
      empty.textContent = 'No parties yet. Create one to reuse it in an election.';
      list.appendChild(empty);
    }
    parties.forEach(function (party, index) {
      var item = document.createElement('div');
      item.className = 'party-item';
      item.setAttribute('data-party-id', party.id);
      item.appendChild(createPartyLogo(partyColour(party), party.logoId, 'list'));
      var text = document.createElement('div');
      text.className = 'party-item-text';
      var name = document.createElement('div');
      name.className = 'party-item-name';
      name.textContent = party.name || 'Unnamed party';
      var sub = document.createElement('div');
      sub.className = 'party-item-sub';
      var leader = islanderById(party.leaderId);
      var partyMembers = state.islanders.filter(function (islander) {
        return (party.memberIds || []).indexOf(islander.id) !== -1;
      });
      var memberCount = partyMembers.length;
      sub.textContent = (leader ? displayName(leader) : 'No leader') + ' · ' + memberCount + ' member' + (memberCount === 1 ? '' : 's');
      text.appendChild(name);
      text.appendChild(sub);
      if (!leader) {
        var noLeaderBadge = document.createElement('span');
        noLeaderBadge.className = 'party-flag-badge';
        noLeaderBadge.textContent = 'No leader';
        text.appendChild(noLeaderBadge);
      }
      var memberAvatars = document.createElement('span');
      memberAvatars.className = 'resident-avatar-stack party-member-avatars';
      memberAvatars.hidden = memberCount === 0;
      memberAvatars.setAttribute('role', 'img');
      memberAvatars.setAttribute('aria-label', 'Party members: ' + partyMembers.map(function (member) { return member.name; }).join(', '));
      memberAvatars.title = 'Party members: ' + partyMembers.map(function (member) { return member.name; }).join(', ');
      partyMembers.slice(0, 3).forEach(function (member) {
        memberAvatars.appendChild(createTemplateAvatar(member, 'small'));
      });
      if (memberCount > 3) {
        var memberOverflow = document.createElement('span');
        memberOverflow.className = 'resident-avatar-overflow';
        memberOverflow.textContent = '+' + (memberCount - 3);
        memberAvatars.appendChild(memberOverflow);
      }
      item.appendChild(memberAvatars);
      var actions = document.createElement('span');
      actions.className = 'party-item-actions';
      if (sortMode === 'custom') {
        var orderActions = document.createElement('span');
        orderActions.className = 'party-order-actions';
        var moveUp = document.createElement('button');
        moveUp.type = 'button';
        moveUp.className = 'party-move-btn party-move-up';
        moveUp.disabled = index === 0;
        moveUp.setAttribute('aria-label', 'Move ' + (party.name || 'unnamed party') + ' up');
        moveUp.appendChild(svgIcon('back', 'icon-up'));
        moveUp.addEventListener('click', function () { moveParty(party.id, -1); });
        var moveDown = document.createElement('button');
        moveDown.type = 'button';
        moveDown.className = 'party-move-btn party-move-down';
        moveDown.disabled = index === parties.length - 1;
        moveDown.setAttribute('aria-label', 'Move ' + (party.name || 'unnamed party') + ' down');
        moveDown.appendChild(svgIcon('back', 'icon-down'));
        moveDown.addEventListener('click', function () { moveParty(party.id, 1); });
        orderActions.appendChild(moveUp);
        orderActions.appendChild(moveDown);
        actions.appendChild(orderActions);
      }
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'party-edit-btn';
      var editIcon = svgIcon('edit');
      edit.appendChild(editIcon);
      edit.appendChild(document.createTextNode('Edit'));
      edit.addEventListener('click', function () { openPartyForm(party.id); });
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'party-remove';
      remove.setAttribute('aria-label', 'Delete ' + (party.name || 'party'));
      var removeIcon = svgIcon('trash');
      remove.appendChild(removeIcon);
      remove.addEventListener('click', function () {
        var confirmBox = document.createElement('div');
        confirmBox.className = 'delete-confirm party-delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Delete ' + (party.name || 'this party') + '? Existing elections keep their saved party details; it will no longer be available for future elections. This cannot be undone.';
        confirmBox.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () { renderPartyPage(); });
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-danger';
        confirmBtn.textContent = 'Delete';
        confirmBtn.addEventListener('click', function () {
          removeParty(party.id);
          renderPartyPage();
        });
        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        confirmBox.appendChild(actions);
        item.parentNode.insertBefore(confirmBox, item.nextSibling);
        remove.disabled = true;
        confirmBtn.focus();
      });
      actions.appendChild(edit);
      actions.appendChild(remove);
      item.appendChild(text);
      item.appendChild(actions);
      list.appendChild(item);
    });
    placePartyForm();
  }

  function moveParty(id, offset) {
    var from = state.parties.findIndex(function (party) { return party.id === id; });
    var to = from + offset;
    if (from < 0 || to < 0 || to >= state.parties.length) return;
    var moved = state.parties.splice(from, 1)[0];
    state.parties.splice(to, 0, moved);
    save();
    renderPartyPage();
    var items = $('partyList').querySelectorAll('.party-item');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-party-id') !== id) continue;
      var preferred = offset < 0 ? '.party-move-up:not(:disabled)' : '.party-move-down:not(:disabled)';
      var alternate = offset < 0 ? '.party-move-down:not(:disabled)' : '.party-move-up:not(:disabled)';
      var focusTarget = items[i].querySelector(preferred) || items[i].querySelector(alternate);
      if (focusTarget) focusTarget.focus();
      break;
    }
  }

  /* Put the party form where it belongs: in place of the party being
     edited (that card hides while the form is open), or back at the
     end of the page when the form is closed or adding a new party. */
  function placePartyForm() {
    var form = $('partyForm');
    var page = $('partyPage');
    var prev = page.querySelector('.party-item.is-editing');
    if (prev) prev.classList.remove('is-editing');
    if (form.hidden) {
      if (form.parentNode !== page) page.appendChild(form);
      return;
    }
    if (editingPartyId) {
      var item = page.querySelector('.party-item[data-party-id="' + editingPartyId + '"]');
      if (item) {
        item.classList.add('is-editing');
        item.parentNode.insertBefore(form, item);
        return;
      }
    }
    if (form.parentNode !== page) page.appendChild(form);
  }

  function removeParty(id) {
    state.parties = state.parties.filter(function (p) { return p.id !== id; });
    /* Elections keep their own copy of the party details, so they are
       unaffected; only the link back to the party is cleared. */
    state.elections.forEach(function (election) {
      election.parties.forEach(function (slot) {
        if (slot.partyId === id) slot.partyId = '';
      });
    });
    /* Referendums only store the party's stance, so the stance goes
       with the party. Its members' votes stay as they were cast. */
    state.referendums.forEach(function (ref) {
      if (ref.stances) delete ref.stances[id];
    });
    save();
  }

  /* The leader is always a member, so their box is checked and locked
     while they lead. When the leader changes, the ex-leader's box is
     unchecked (see the leader change handler), so they leave the
     party unless they are ticked again. */
  function syncLeaderMember() {
    var leaderId = $('partyLeader').value;
    Array.prototype.forEach.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]'),
      function (box) {
        if (leaderId && box.value === leaderId) {
          box.checked = true;
          box.disabled = true;
        } else {
          box.disabled = false;
        }
      }
    );
  }

  function updatePartyMemberSummary() {
    var boxes = Array.prototype.slice.call(document.querySelectorAll('#partyMembers input[type="checkbox"]'));
    var selectedCount = boxes.filter(function (box) { return box.checked; }).length;
    $('partyMemberSummary').querySelector('span').textContent = boxes.length
      ? 'Choose residents · ' + selectedCount + ' selected'
      : 'No residents to select';
  }

  function openPartyForm(partyId) {
    editingPartyId = partyId || null;
    var party = partyId ? partyById(partyId) : null;
    partyFormPreviousLeaderId = party ? party.leaderId : '';
    $('partyMemberSelection').open = false;
    $('partyFormTitle').textContent = party ? 'Edit party' : 'New party';
    $('partyName').value = party ? party.name : '';
    var colour = party ? partyColour(party) : DEFAULT_PARTY_COLOURS[state.parties.length % DEFAULT_PARTY_COLOURS.length];
    $('partyColour').value = colour;
    $('partyColourValue').textContent = colour;
    editingPartyLogoId = party ? party.logoId : (state.parties.length * 7) % PARTY_LOGO_COUNT;
    renderPartyLogoPreview();
    var leaderSelect = $('partyLeader');
    leaderSelect.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = 'Choose a leader';
    leaderSelect.appendChild(none);
    state.islanders.forEach(function (isl) {
      var opt = document.createElement('option');
      opt.value = isl.id;
      /* Show the party an islander already belongs to, so it is
         clear before saving. Islanders are not hidden: the save
         check still blocks picking someone from another party. */
      var otherParty = partyForIslander(isl.id, party ? party.id : null);
      opt.textContent = displayName(isl) + (otherParty ? ' \u00b7 ' + otherParty.name : '');
      if (party && isl.id === party.leaderId) opt.selected = true;
      leaderSelect.appendChild(opt);
    });
    $('partySlogan').value = party ? party.slogan : '';
    $('partyPolicy').value = party ? party.policy : '';
    var members = $('partyMembers');
    members.innerHTML = '';
    var hasResidents = false;
    Object.keys(PERSONALITIES).forEach(function (family) {
      var residents = state.islanders.filter(function (islander) { return islander.family === family; });
      if (residents.length === 0) return;
      hasResidents = true;
      var group = document.createElement('section');
      group.className = 'member-family-group';
      group.dataset.family = family;
      var heading = document.createElement('div');
      heading.className = 'member-family-heading';
      var familyName = document.createElement('h4');
      familyName.className = 'member-family-title';
      familyName.textContent = family;
      var count = document.createElement('span');
      count.textContent = residents.length + (residents.length === 1 ? ' resident' : ' residents');
      heading.appendChild(familyName);
      heading.appendChild(count);
      group.appendChild(heading);
      var options = document.createElement('div');
      options.className = 'member-family-options';
      residents.forEach(function (islander) {
        var label = document.createElement('label');
        label.className = 'member-check';
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.value = islander.id;
        if (party && (party.memberIds || []).indexOf(islander.id) !== -1) box.checked = true;
        var text = document.createElement('span');
        text.className = 'member-check-copy';
        var residentName = document.createElement('strong');
        residentName.className = 'member-check-name';
        residentName.textContent = islander.name;
        residentName.title = islander.name;
        var personality = document.createElement('span');
        personality.className = 'member-check-personality';
        personality.textContent = islander.type;
        text.appendChild(residentName);
        text.appendChild(personality);
        /* Show the party an islander already belongs to, so it is
           clear before saving. Islanders are not hidden. */
        var memberParty = partyForIslander(islander.id, party ? party.id : null);
        if (memberParty) {
          var partyName = document.createElement('span');
          partyName.className = 'member-check-party';
          partyName.textContent = memberParty.name;
          text.appendChild(partyName);
        }
        label.appendChild(box);
        label.appendChild(createTemplateAvatar(islander, 'small'));
        label.appendChild(text);
        options.appendChild(label);
      });
      group.appendChild(options);
      members.appendChild(group);
    });
    if (!hasResidents) members.textContent = 'Add islanders first to choose party members.';
    syncLeaderMember();
    updatePartyMemberSummary();

    /* Swing: one slider per other party, -2 to +2, default neutral.
       Only non-zero values are stored; a missing key reads as 0. */
    var swingWrap = $('partySwing');
    swingWrap.innerHTML = '';
    var others = state.parties.filter(function (p) { return !party || p.id !== party.id; });
    if (others.length === 0) {
      swingWrap.textContent = 'Add another party to set swing.';
    } else {
      others.forEach(function (other) {
        var row = document.createElement('div');
        row.className = 'swing-row';
        var label = document.createElement('label');
        var swatch = document.createElement('span');
        swatch.className = 'party-swatch';
        swatch.style.background = partyColour(other);
        swatch.setAttribute('aria-hidden', 'true');
        var labelText = document.createElement('span');
        labelText.textContent = other.name;
        label.appendChild(swatch);
        label.appendChild(labelText);
        var slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '-2';
        slider.max = '2';
        slider.step = '1';
        slider.setAttribute('aria-label', 'Swing towards ' + other.name);
        slider.dataset.targetId = other.id;
        var current = (party && party.swing && typeof party.swing[other.id] === 'number') ? party.swing[other.id] : 0;
        slider.value = String(current);
        var valueLabel = document.createElement('span');
        valueLabel.className = 'swing-value';
        valueLabel.textContent = swingWord(current);
        slider.addEventListener('input', function () {
          valueLabel.textContent = swingWord(parseInt(slider.value, 10));
        });
        row.appendChild(label);
        row.appendChild(slider);
        row.appendChild(valueLabel);
        swingWrap.appendChild(row);
      });
    }
    $('partyFormError').hidden = true;
    $('deletePartyConfirm').hidden = true;
    $('partyDeleteZone').hidden = !party;
    $('partyForm').hidden = false;
    placePartyForm();
    $('partyName').focus();
  }

  function closePartyForm() {
    $('partyForm').hidden = true;
    $('partyDeleteZone').hidden = true;
    $('deletePartyConfirm').hidden = true;
    $('deletePartyBtn').hidden = false;
    editingPartyId = null;
    placePartyForm();
  }

  /* Delete the party being edited, from the button at the bottom
     of the party form. */
  $('deletePartyBtn').addEventListener('click', function () {
    $('deletePartyConfirm').hidden = false;
    $('deletePartyBtn').hidden = true;
  });
  $('deletePartyCancelBtn').addEventListener('click', function () {
    $('deletePartyConfirm').hidden = true;
    $('deletePartyBtn').hidden = false;
  });
  $('deletePartyConfirmBtn').addEventListener('click', function () {
    if (editingPartyId) removeParty(editingPartyId);
    closePartyForm();
    renderPartyPage();
  });

  $('partyBack').addEventListener('click', function () {
    closePartyForm();
    if (returnToElectionAfterPartyPage && getEditingElection()) {
      returnToElectionAfterPartyPage = false;
      syncElectionSwingFromManagedParties();
      showElectionPage(editingElectionId);
    } else {
      returnToElectionAfterPartyPage = false;
      showMainPage();
    }
  });
  $('managePartiesCard').addEventListener('click', function () {
    returnToElectionAfterPartyPage = false;
    showPartyPage();
  });
  $('managePartiesFromElection').addEventListener('click', function () {
    returnToElectionAfterPartyPage = true;
    showPartyPage();
  });
  $('addPartyBtn').addEventListener('click', function () { openPartyForm(null); });
  $('partySortMode').addEventListener('change', renderPartyPage);
  $('partyFormCancel').addEventListener('click', function () { closePartyForm(); });
  $('partyLogoPreview').addEventListener('click', function () {
    renderPartyLogoOptions();
    $('partyLogoDialog').showModal();
  });
  $('closePartyLogoDialog').addEventListener('click', function () {
    $('partyLogoDialog').close();
  });
  /* Clicking the backdrop (the dialog element itself, not its
     content) closes the picker. */
  $('partyLogoDialog').addEventListener('click', function (e) {
    if (e.target === $('partyLogoDialog')) $('partyLogoDialog').close();
  });
  /* One person, one party. Returns the first person in this party
     (leader or member) who already belongs to a different party, or
     null when everyone is free. The party being edited is excluded,
     so its own leader and members never conflict with themselves. */
  function findPartyConflict(leaderId, memberIds, excludePartyId) {
    var people = {};
    if (leaderId) people[leaderId] = true;
    memberIds.forEach(function (id) { people[id] = true; });
    for (var i = 0; i < state.parties.length; i++) {
      var other = state.parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId && people[other.leaderId]) {
        return { personId: other.leaderId, otherPartyName: other.name };
      }
      for (var j = 0; j < (other.memberIds || []).length; j++) {
        if (people[other.memberIds[j]]) {
          return { personId: other.memberIds[j], otherPartyName: other.name };
        }
      }
    }
    return null;
  }

  /* The party an islander already belongs to (as leader or member),
     or null when they are in no party. The party being edited is
     skipped, so its own leader and members never show as belonging
     elsewhere. Same membership check as findPartyConflict. */
  function partyForIslander(islanderId, excludePartyId) {
    if (!islanderId) return null;
    for (var i = 0; i < state.parties.length; i++) {
      var other = state.parties[i];
      if (other.id === excludePartyId) continue;
      if (other.leaderId === islanderId) return other;
      if ((other.memberIds || []).indexOf(islanderId) !== -1) return other;
    }
    return null;
  }

  $('partyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('partyName').value.trim();
    var leaderId = $('partyLeader').value;
    var slogan = $('partySlogan').value.trim();
    var policy = $('partyPolicy').value.trim();
    var colour = $('partyColour').value || DEFAULT_PARTY_COLOURS[0];
    var logoId = editingPartyLogoId;
    var memberIds = Array.prototype.map.call(
      document.querySelectorAll('#partyMembers input[type="checkbox"]:checked'),
      function (box) { return box.value; }
    );
    /* The leader is always a member, even if the box state is stale. */
    if (leaderId && memberIds.indexOf(leaderId) === -1) memberIds.push(leaderId);
    var swing = {};
    Array.prototype.forEach.call(
      document.querySelectorAll('#partySwing input[type="range"]'),
      function (slider) {
        var v = parseInt(slider.value, 10);
        if (v) swing[slider.dataset.targetId] = v;
      }
    );
    if (!name || !leaderId) {
      $('partyFormError').textContent = !name ? 'Give the party a name.' : 'Choose a leader.';
      $('partyFormError').hidden = false;
      if (!name) $('partyName').focus(); else $('partyLeader').focus();
      return;
    }
    if (!partyColourPasses(colour)) {
      $('partyFormError').textContent = 'Choose a darker or lighter colour. This one does not have enough contrast for its text.';
      $('partyFormError').hidden = false;
      $('partyColour').focus();
      return;
    }
    var conflict = findPartyConflict(leaderId, memberIds, editingPartyId);
    if (conflict) {
      var person = islanderById(conflict.personId);
      $('partyFormError').textContent = (person ? person.name : 'That person') + ' is already in ' + conflict.otherPartyName + '. A person can only be in one party.';
      $('partyFormError').hidden = false;
      return;
    }
    $('partyFormError').hidden = true;
    var savedParty = editingPartyId ? partyById(editingPartyId) : null;
    if (savedParty) {
      savedParty.name = name;
      savedParty.leaderId = leaderId;
      savedParty.slogan = slogan;
      savedParty.policy = policy;
      savedParty.colour = colour;
      savedParty.logoId = logoId;
      savedParty.memberIds = memberIds;
      savedParty.swing = swing;
    } else {
      savedParty = { id: uid('p'), name: name, leaderId: leaderId, slogan: slogan, policy: policy, colour: colour, logoId: logoId, memberIds: memberIds, swing: swing };
      state.parties.push(savedParty);
    }
    syncPartySwingToElections(savedParty);
    save();
    closePartyForm();
    renderPartyPage();
  });
  $('partyName').addEventListener('input', function () { $('partyFormError').hidden = true; });
  $('partyLeader').addEventListener('change', function () {
    $('partyFormError').hidden = true;
    /* The previous leader leaves the party when a new leader is
       chosen: their member box is unchecked, so a later conflict
       error names the person just picked, not the ex-leader. */
    var nextLeaderId = $('partyLeader').value;
    if (partyFormPreviousLeaderId && partyFormPreviousLeaderId !== nextLeaderId) {
      var exBox = document.querySelector('#partyMembers input[type="checkbox"][value="' + partyFormPreviousLeaderId + '"]');
      if (exBox) exBox.checked = false;
    }
    partyFormPreviousLeaderId = nextLeaderId;
    syncLeaderMember();
    updatePartyMemberSummary();
  });
  $('partyMembers').addEventListener('change', updatePartyMemberSummary);
  $('partyColour').addEventListener('input', function () {
    $('partyColourValue').textContent = $('partyColour').value;
    renderPartyLogoPreview();
  });

  /* ---------- Election management ---------- */

  function renderElectionPage() {
    var election = getEditingElection();
    if (!election) { showMainPage(); return; }
    $('electionPageTitle').textContent = election.name;
    $('tieBreakArea').hidden = true;
    $('countedElectionWarning').hidden = !election.countResult;
    $('countArea').hidden = true;
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
    $('electionNameInput').value = election.name;
    $('raceTypeInput').value = election.winnerTitle || 'Mayor';
    var deleteElectionText = document.querySelector('#deleteElectionConfirm p');
    if (deleteElectionText) {
      deleteElectionText.textContent = election.countResult
        ? 'Delete this election? Its results and history entries will disappear too. This cannot be undone.'
        : 'Delete this election? This cannot be undone.';
    }
    var countRadio = document.querySelector('input[name="electionCandidateCount"][value="' + election.candidateCount + '"]');
    if (countRadio) countRadio.checked = true;
    renderParties();
    renderVoteMode();
    renderCountArea();
  }

  function hasCompleteCandidateLineup(election) {
    if (!election || !isValidCandidateCount(election.candidateCount)) return false;
    var candidateIds = getCandidateIds(election);
    return candidateIds.length === election.candidateCount && candidateIds.every(function (id, index) {
      return !!islanderById(id) && candidateIds.indexOf(id) === index;
    });
  }

  function renderParties() {
    var election = getEditingElection();
    if (!election) return;
    var list = $('electionPartyList');
    list.innerHTML = '';
    election.parties.forEach(function (party, i) {
      var card = document.createElement('div');
      card.className = 'party-card';
      /* Collapsible by default: the header shows the slot and its
         leader, and the fields hide until it is opened. A collapsed
         card carries a theme-matched tint of its party colour, so the party
         is recognisable even before it is opened. */
      var isOpen = !!expandedPartySlots[i];
      card.dataset.partyColour = partyColour(party);
      if (!isOpen) card.style.background = tintColour(card.dataset.partyColour, 0.85);
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'party-card-toggle';
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      var toggleTitle = document.createElement('span');
      toggleTitle.className = 'party-card-title';
      var leader = party.leaderId ? islanderById(party.leaderId) : null;
      /* Collapsed: the leader and their party, so the slot reads
         like "Party 1 · Melinda of the Elite Party". */
      var title = 'Party ' + (i + 1);
      if (leader) {
        title += ' · ' + leader.name;
        if (party.name) title += ' of the ' + party.name;
      } else if (party.name) {
        title += ' · ' + party.name;
      }
      if (party.partyId || party.name || party.leaderId) toggleTitle.appendChild(createPartyLogo(party.colour, party.logoId, 'small'));
      if (leader) toggleTitle.appendChild(createTemplateAvatar(leader, 'small', partyColour(party)));
      var titleText = document.createElement('span');
      titleText.className = 'party-card-title-text';
      titleText.textContent = title;
      toggleTitle.appendChild(titleText);
      toggle.appendChild(toggleTitle);
      var chevron = svgIcon('back', isOpen ? 'icon-up' : 'icon-down');
      toggle.appendChild(chevron);
      toggle.addEventListener('click', function () {
        if (expandedPartySlots[i]) delete expandedPartySlots[i]; else expandedPartySlots[i] = true;
        renderParties();
      });
      card.appendChild(toggle);
      var body = document.createElement('div');
      body.className = 'party-card-body';
      body.hidden = !isOpen;
      card.appendChild(body);

      /* Choose a saved party or explicitly start a new one before
         showing the party details form. */
      var partyField = document.createElement('div');
      partyField.className = 'field';
      var partyLabel = document.createElement('label');
      partyLabel.textContent = 'Choose a party';
      var partySelect = document.createElement('select');
      partySelect.className = 'party-picker';
      var hasDraftDetails = !!(party.name || party.leaderId || party.slogan || party.policy ||
        (party.memberIds || []).length || party.colour);
      var isNewDraft = !party.partyId && (!!party.isDraft || hasDraftDetails);
      var hasPartyChoice = !!party.partyId || isNewDraft;
      var partyNone = document.createElement('option');
      partyNone.value = '';
      partyNone.textContent = state.parties.length === 0 ? 'Choose how to add a party' : 'Choose a saved party or create one';
      partyNone.selected = !hasPartyChoice;
      partyNone.disabled = hasPartyChoice;
      partySelect.appendChild(partyNone);
      state.parties.forEach(function (savedParty) {
        /* A party can only run once in an election. Skip parties
           already in another slot, but always list this slot's own
           party so it can be kept or changed away (an older save may
           hold the same party in two slots). */
        var usedElsewhere = election.parties.some(function (other, j) {
          return j !== i && other.partyId === savedParty.id;
        });
        if (usedElsewhere && savedParty.id !== party.partyId) return;
        /* A party with no leader has no candidate, so it is not
           offered here (except this slot's own, so an older save
           can be fixed). */
        if (!islanderById(savedParty.leaderId) && savedParty.id !== party.partyId) return;
        var opt = document.createElement('option');
        opt.value = savedParty.id;
        opt.textContent = savedParty.name;
        if (savedParty.id === party.partyId) opt.selected = true;
        partySelect.appendChild(opt);
      });
      var partyNew = document.createElement('option');
      partyNew.value = '__new__';
      partyNew.textContent = isNewDraft ? 'New party' : 'Create a new party';
      partyNew.selected = isNewDraft;
      partySelect.appendChild(partyNew);
      partySelect.addEventListener('change', function () {
        if (partySelect.value === '__new__') {
          /* Make a new party right here: clear the slot to a blank
             party, open the card, and focus the name field so the
             new party can be typed in. */
          party.partyId = '';
          party.name = '';
          party.leaderId = '';
          party.slogan = '';
          party.policy = '';
          party.memberIds = [];
          party.colour = '';
          party.logoId = defaultPartyLogoId(election.id + '-' + i);
          party.swing = {};
          party.isDraft = true;
          expandedPartySlots[i] = true;
          refreshVotesAfterLeaderChange();
          save();
          renderParties();
          var cardEl = $('electionPartyList').children[i];
          if (cardEl) {
            var nameInputEl = cardEl.querySelector('.party-card-body input[type="text"]');
            if (nameInputEl) nameInputEl.focus();
          }
          return;
        }
        var savedParty = partyById(partySelect.value);
        if (!savedParty) {
          return;
        }
        party.partyId = savedParty.id;
        party.isDraft = false;
        party.name = savedParty.name;
        party.leaderId = savedParty.leaderId;
        party.slogan = savedParty.slogan;
        party.policy = savedParty.policy;
        party.colour = partyColour(savedParty);
        party.logoId = savedParty.logoId;
        party.memberIds = (savedParty.memberIds || []).slice();
        party.swing = Object.assign({}, savedParty.swing || {});
        refreshVotesAfterLeaderChange();
        save();
        renderParties();
      });
      partyField.appendChild(partyLabel);
      partyField.appendChild(partySelect);
      body.appendChild(partyField);
      var choicePrompt = document.createElement('p');
      choicePrompt.className = 'party-choice-prompt';
      choicePrompt.hidden = hasPartyChoice;
      choicePrompt.textContent = state.parties.length === 0
        ? 'Create a new party to enter its details.'
        : 'Choose a saved party above, or select “Create a new party” to enter its details.';
      body.appendChild(choicePrompt);
      var details = document.createElement('div');
      details.className = 'party-details';
      details.hidden = !hasPartyChoice;
      body.appendChild(details);

      /* These fields edit the election's copy of the selected party.
         New parties can also be saved to Manage Parties from here. */
      var nameField = document.createElement('div');
      nameField.className = 'field party-name-field';
      var nameLabel = document.createElement('label');
      nameLabel.textContent = 'Party name';
      var nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 60;
      nameInput.placeholder = 'e.g. Build Party';
      nameInput.value = party.name || '';
      nameInput.addEventListener('change', function () { party.name = nameInput.value.trim(); save(); renderParties(); });
      nameField.appendChild(nameLabel);
      nameField.appendChild(nameInput);
      details.appendChild(nameField);

      var colourField = document.createElement('div');
      colourField.className = 'field party-colour-field';
      var colourLabel = document.createElement('label');
      colourLabel.textContent = 'Colour';
      var colourWrap = document.createElement('div');
      colourWrap.className = 'colour-field';
      var colourInput = document.createElement('input');
      colourInput.type = 'color';
      colourInput.className = 'colour-swatch';
      colourInput.value = partyColour(party);
      colourInput.setAttribute('aria-label', 'Party colour for party ' + (i + 1));
      var colourValue = document.createElement('span');
      colourValue.className = 'colour-value';
      colourValue.textContent = partyColour(party);
      colourInput.addEventListener('input', function () {
        /* A colour whose text would not have enough contrast
           cannot be saved: put the old colour back and say why. */
        if (!partyColourPasses(colourInput.value)) {
          setDataStatus('That colour does not have enough contrast for its text. Choose a darker or lighter colour.', true);
          colourInput.value = partyColour(party);
          colourValue.textContent = partyColour(party);
          return;
        }
        party.colour = colourInput.value;
        colourValue.textContent = colourInput.value;
        save();
      });
      colourWrap.appendChild(colourInput);
      colourWrap.appendChild(colourValue);
      colourField.appendChild(colourLabel);
      colourField.appendChild(colourWrap);
      details.appendChild(colourField);

      var leaderField = document.createElement('div');
      leaderField.className = 'field party-leader-field';
      var leaderLabel = document.createElement('label');
      leaderLabel.textContent = 'Leader';
      var leaderSelect = document.createElement('select');
      leaderSelect.className = 'party-leader';
      var none = document.createElement('option');
      none.value = '';
      none.textContent = 'Choose a leader';
      leaderSelect.appendChild(none);
      state.islanders.forEach(function (isl) {
        var opt = document.createElement('option');
        opt.value = isl.id;
        /* Show the party an islander already belongs to. The slot's
           own linked party is skipped: its members are the right
           leaders for this slot. */
        var slotParty = partyForIslander(isl.id, party.partyId || null);
        opt.textContent = displayName(isl) + (slotParty ? ' \u00b7 ' + slotParty.name : '');
        if (isl.id === party.leaderId) opt.selected = true;
        leaderSelect.appendChild(opt);
      });
      leaderSelect.addEventListener('change', function () {
        var chosenId = leaderSelect.value;
        var duplicateSlot = -1;
        if (chosenId) {
          election.parties.forEach(function (other, j) {
            if (j !== i && other.leaderId === chosenId) duplicateSlot = j;
          });
        }
        if (duplicateSlot !== -1) {
          var dupPerson = islanderById(chosenId);
          setDataStatus((dupPerson ? dupPerson.name : 'That islander') + ' already leads Party ' + (duplicateSlot + 1) + '. Choose a different leader.', true);
          leaderSelect.value = party.leaderId || '';
          return;
        }
        party.leaderId = chosenId;
        refreshVotesAfterLeaderChange();
        save();
        /* Re-render so the card header picks up the new leader name. */
        renderParties();
      });
      leaderField.appendChild(leaderLabel);
      leaderField.appendChild(leaderSelect);
      details.appendChild(leaderField);

      var sloganField = document.createElement('div');
      sloganField.className = 'field party-slogan-field';
      var sloganLabel = document.createElement('label');
      sloganLabel.textContent = 'Slogan';
      var sloganInput = document.createElement('input');
      sloganInput.type = 'text';
      sloganInput.maxLength = 80;
      sloganInput.placeholder = 'e.g. Buildings for everyone.';
      sloganInput.value = party.slogan || '';
      sloganInput.addEventListener('change', function () { party.slogan = sloganInput.value.trim(); save(); });
      sloganField.appendChild(sloganLabel);
      sloganField.appendChild(sloganInput);
      details.appendChild(sloganField);

      var policyField = document.createElement('div');
      policyField.className = 'field party-policy-field';
      var policyLabel = document.createElement('label');
      policyLabel.textContent = 'Key policy';
      var policyInput = document.createElement('input');
      policyInput.type = 'text';
      policyInput.maxLength = 80;
      policyInput.placeholder = 'e.g. Build a new library.';
      policyInput.value = party.policy || '';
      policyInput.addEventListener('change', function () { party.policy = policyInput.value.trim(); save(); });
      policyField.appendChild(policyLabel);
      policyField.appendChild(policyInput);
      details.appendChild(policyField);

      var saveActions = document.createElement('div');
      saveActions.className = 'party-save-actions';
      var saveButton = document.createElement('button');
      saveButton.type = 'button';
      saveButton.className = 'btn btn-secondary';
      saveButton.textContent = party.partyId ? 'Save changes' : 'Save party';
      saveButton.title = 'Save this party to Manage Parties so you can adjust its swing there.';
      saveButton.setAttribute('aria-label', 'Save this party to Manage Parties, where you can adjust its swing.');
      var saveStatus = document.createElement('span');
      saveStatus.className = 'party-save-status';
      saveStatus.setAttribute('role', 'status');
      saveStatus.setAttribute('aria-live', 'polite');
      saveButton.addEventListener('click', function () {
        var name = (party.name || '').trim();
        if (!name || !party.leaderId) {
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = !name ? 'Give the party a name before saving.' : 'Choose a leader before saving.';
          return;
        }
        var memberIds = (party.memberIds || []).slice();
        if (memberIds.indexOf(party.leaderId) === -1) memberIds.push(party.leaderId);
        var savedParty = party.partyId ? partyById(party.partyId) : null;
        var conflict = findPartyConflict(party.leaderId, memberIds, savedParty ? savedParty.id : null);
        if (conflict) {
          var conflictPerson = islanderById(conflict.personId);
          saveStatus.className = 'party-save-status field-error';
          saveStatus.textContent = (conflictPerson ? conflictPerson.name : 'That person') + ' is already in ' + conflict.otherPartyName + '. A person can only be in one party.';
          return;
        }
        var isNew = !savedParty;
        if (!savedParty) {
          savedParty = {
            id: uid('p'),
            name: name,
            leaderId: party.leaderId,
            slogan: party.slogan || '',
            policy: party.policy || '',
            colour: partyColour(party),
            logoId: party.logoId,
            memberIds: memberIds,
            swing: {}
          };
          state.parties.push(savedParty);
        } else {
          savedParty.name = name;
          savedParty.leaderId = party.leaderId;
          savedParty.slogan = party.slogan || '';
          savedParty.policy = party.policy || '';
          savedParty.colour = partyColour(party);
          savedParty.logoId = party.logoId;
          savedParty.memberIds = memberIds;
        }
        party.partyId = savedParty.id;
        party.isDraft = false;
        party.swing = Object.assign({}, savedParty.swing || {});
        save();
        renderParties();
        var updatedCard = list.children[i];
        var updatedStatus = updatedCard && updatedCard.querySelector('.party-save-status');
        if (updatedStatus) updatedStatus.textContent = isNew ? 'Saved to Manage Parties.' : 'Changes saved.';
      });
      saveActions.appendChild(saveButton);
      saveActions.appendChild(saveStatus);
      details.appendChild(saveActions);

      list.appendChild(card);
    });
    $('shareLineupBtn').hidden = !hasCompleteCandidateLineup(election);
    $('shareLineupLabel').textContent = isMobileDevice() ? 'Share candidate lineup' : 'Download candidate lineup';
  }

  /* When leaders or the candidate count change, the stored votes can
     point at candidates who no longer exist. Regenerate them so the
     votes always match the current parties. */
  function refreshVotesAfterLeaderChange() {
    var election = getEditingElection();
    if (!election) return;
    /* Manual rankings survive a lineup change for the candidates
       who stay, in order; a new candidate simply starts unranked.
       Generated votes are rebuilt from scratch. */
    if (election.voteMode === 'manual') {
      var candidateIds = getCandidateIds(election);
      Object.keys(election.votes).forEach(function (voterId) {
        election.votes[voterId] = election.votes[voterId].filter(function (candidateId) {
          return candidateIds.indexOf(candidateId) !== -1;
        });
      });
    } else {
      election.votes = generateVotes(election);
    }
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.tieBreaks = {};
    election.resultStale = false;
    $('tieBreakArea').hidden = true;
    renderVoteMode();
    renderCountArea();
  }

  function renderVoteMode() {
    var election = getEditingElection();
    if (!election) return;
    var radio = document.querySelector('input[name="voteMode"][value="' + election.voteMode + '"]');
    if (radio) radio.checked = true;
    var candidateIds = getCandidateIds(election);
    var hint = $('voteModeHint');
    var summary = $('voteSummary');
    var manual = $('manualVotes');
    var draftButton = $('generateDraftVotesBtn');
    if (candidateIds.length < election.candidateCount) {
      hint.textContent = 'Choose a leader for every party first, then the votes can be set.';
      summary.textContent = '';
      manual.hidden = true;
      draftButton.hidden = true;
      return;
    }
    if (election.voteMode === 'auto') {
      hint.textContent = 'Votes are generated from each islander\'s personality and party swing, with a little randomness so results can vary between elections. Party members vote along party lines, putting their party\'s candidate first.';
      var autoBallots = Object.keys(election.votes).map(function (voterId) { return election.votes[voterId]; });
      var formal = autoBallots.filter(function (b) { return isFormalBallot(b, candidateIds); }).length;
      var informal = autoBallots.length - formal;
      summary.textContent = formal > 0
        ? formal + ' formal vote' + (formal === 1 ? '' : 's') + (informal > 0 ? ' · ' + informal + ' incomplete' : '') + '.'
        : '';
      manual.hidden = true;
      draftButton.hidden = true;
    } else {
      hint.textContent = 'Set each islander\'s ranking below. Drag candidates to reorder, or use the arrow buttons. Every candidate must be ranked once for the ballot to count.';
      summary.textContent = '';
      manual.hidden = false;
      draftButton.hidden = false;
      renderManualVotes();
    }
  }

  /* Build one voter card. Extracted from renderManualVotes so a
     ranking change can rebuild just that card instead of the whole
     list, keeping the other cards open and focus in place. */
  function buildManualVoterCard(election, voter, candidateIds, isResultsBreakdown, manual, wasOpen) {
    var savedRanking = Array.isArray(election.votes[voter.id]) ? election.votes[voter.id] : [];
    var ranking = [];
    savedRanking.forEach(function (id) {
      if (candidateIds.indexOf(id) !== -1 && ranking.indexOf(id) === -1) ranking.push(id);
    });
    var unrankedIds = candidateIds.filter(function (id) { return ranking.indexOf(id) === -1; });

    var card = document.createElement('details');
    card.className = 'manual-voter-card';
    card.dataset.voterId = voter.id;
    card.open = wasOpen;

    var cardSummary = document.createElement('summary');
    cardSummary.className = 'manual-voter-summary';
    cardSummary.appendChild(createTemplateAvatar(voter, 'small'));
    var summaryCopy = document.createElement('span');
    summaryCopy.className = 'manual-voter-summary-copy';
    var name = document.createElement('span');
    name.className = 'manual-voter-name';
    name.textContent = voter.name;
    summaryCopy.appendChild(name);
    var profile = document.createElement('span');
    profile.className = 'voter-profile';
    var personality = document.createElement('span');
    personality.className = 'voter-personality';
    var family = voter.family || TYPE_TO_FAMILY[voter.type] || '';
    personality.dataset.family = family;
    personality.textContent = [voter.type, family].filter(Boolean).join(' · ');
    profile.appendChild(personality);
    var voterParties = state.parties.filter(function (party) {
      return (party.memberIds || []).indexOf(voter.id) !== -1 || party.leaderId === voter.id;
    });
    if (voterParties.length === 0) {
      var independent = document.createElement('span');
      independent.className = 'voter-party-chip';
      independent.textContent = 'Independent';
      profile.appendChild(independent);
    } else {
      voterParties.forEach(function (party) {
        var partyChip = document.createElement('span');
        partyChip.className = 'voter-party-chip';
        var partySwatch = document.createElement('span');
        partySwatch.className = 'voter-party-swatch';
        partySwatch.style.background = partyColour(party);
        partySwatch.setAttribute('aria-hidden', 'true');
        var partyName = document.createElement('span');
        partyName.textContent = party.name || 'Unnamed party';
        partyChip.appendChild(partySwatch);
        partyChip.appendChild(partyName);
        profile.appendChild(partyChip);
      });
    }
    summaryCopy.appendChild(profile);
    var rankCount = document.createElement('span');
    rankCount.className = 'voter-rank-count' + (ranking.length === candidateIds.length ? ' is-complete' : '');
    rankCount.textContent = ranking.length + ' of ' + candidateIds.length + ' ranked';
    if (ranking.length > 0 && ranking.length < candidateIds.length) {
      var rankWarning = document.createElement('span');
      rankWarning.className = 'voter-rank-warning';
      rankWarning.textContent = 'Incomplete, will not count';
      summaryCopy.appendChild(rankWarning);
    }
    var disclosureIcon = svgIcon('back', 'icon-down');
    cardSummary.appendChild(summaryCopy);
    cardSummary.appendChild(rankCount);
    cardSummary.appendChild(disclosureIcon);
    card.appendChild(cardSummary);

    var editor = document.createElement('div');
    editor.className = 'voter-editor';
    var editorHeading = document.createElement('div');
    editorHeading.className = 'voter-editor-heading';
    var rankingTitle = document.createElement('h4');
    rankingTitle.textContent = 'Preferences';
    editorHeading.appendChild(rankingTitle);
    var rankedList = document.createElement('ol');
    rankedList.className = 'manual-voter-ranks';
    rankedList.setAttribute('aria-label', voter.name + '\'s ranked preferences');

    function saveRanking(nextRanking, focusCandidateId, focusAction) {
      election.votes[voter.id] = nextRanking;
      /* A ranking changed after the count: the stored result is
         stale until the count is rerun, and a tie-break choice
         made against the old votes must not decide the new ones. */
      if (election.countResult) {
        election.resultStale = true;
        var staleBanner = document.getElementById('resultsStaleBanner');
        if (staleBanner) staleBanner.hidden = false;
      }
      election.tieBreaks = {};
      save();
      /* Only the card that changed is rebuilt, so the other
         cards keep their open state and focus stays put. */
      var freshCard = buildManualVoterCard(election, voter, getCandidateIds(election), isResultsBreakdown, manual, true);
      card.replaceWith(freshCard);
      if (!isResultsBreakdown) renderCountArea();
      if (!focusCandidateId) return;
      var updatedCard = Array.prototype.find.call(manual.querySelectorAll('.manual-voter-card'), function (item) {
        return item.dataset.voterId === voter.id;
      });
      var updatedRow = updatedCard && Array.prototype.find.call(updatedCard.querySelectorAll('.voter-rank-item'), function (item) {
        return item.dataset.candidateId === focusCandidateId;
      });
      var focusButton = updatedRow && updatedRow.querySelector('[data-move="' + focusAction + '"]');
      if (!focusButton || focusButton.disabled) focusButton = updatedRow && updatedRow.querySelector('button:not(:disabled)');
      if (focusButton) focusButton.focus();
      else if (updatedCard) updatedCard.querySelector('.manual-voter-summary').focus();
    }

    function makeCandidateRow(candidateId, rankIndex) {
      var candidate = islanderById(candidateId);
      var candidateParty = election.parties.filter(function (party) { return party.leaderId === candidateId; })[0];
      var candidatePartyName = candidateParty
        ? (candidateParty.name || 'Unnamed party')
        : 'Independent';
      var row = document.createElement('li');
      row.className = 'voter-rank-item';
      row.dataset.candidateId = candidateId;
      row.draggable = true;
      var position = document.createElement('span');
      position.className = 'voter-rank-number';
      position.textContent = rankIndex === null ? '-' : String(rankIndex + 1);
      var candidateInfo = document.createElement('span');
      candidateInfo.className = 'voter-candidate-info';
      if (candidate) candidateInfo.appendChild(createTemplateAvatar(candidate, 'small', candidateParty ? partyColour(candidateParty) : undefined));
      var candidateCopy = document.createElement('span');
      candidateCopy.className = 'voter-candidate-copy';
      var candidateName = document.createElement('span');
      candidateName.className = 'voter-candidate-name';
      candidateName.textContent = candidate ? candidate.name : 'Unknown candidate';
      var candidatePartyLabel = document.createElement('span');
      candidatePartyLabel.className = 'voter-candidate-party';
      if (candidateParty) {
        var candidateSwatch = document.createElement('span');
        candidateSwatch.className = 'voter-party-swatch';
        candidateSwatch.style.background = partyColour(candidateParty);
        candidateSwatch.setAttribute('aria-hidden', 'true');
        candidatePartyLabel.appendChild(candidateSwatch);
      }
      candidatePartyLabel.appendChild(document.createTextNode(candidatePartyName));
      candidateCopy.appendChild(candidateName);
      candidateCopy.appendChild(candidatePartyLabel);
      candidateInfo.appendChild(candidateCopy);
      row.appendChild(position);
      row.appendChild(candidateInfo);
      var dragHandle = document.createElement('span');
      dragHandle.className = 'voter-drag-handle';
      dragHandle.setAttribute('aria-hidden', 'true');
      dragHandle.appendChild(svgIcon('list', 'icon-small'));
      row.appendChild(dragHandle);

      var actions = document.createElement('span');
      actions.className = 'voter-rank-actions';
      if (rankIndex === null) {
        var addButton = document.createElement('button');
        addButton.type = 'button';
        addButton.className = 'voter-add-rank-btn';
        addButton.setAttribute('aria-label', 'Add ' + (candidate ? candidate.name : 'candidate') + ' to the ranking');
        addButton.appendChild(svgIcon('plus', 'icon-small'));
        addButton.addEventListener('click', function () {
          var next = ranking.concat([candidateId]);
          saveRanking(next, candidateId, 'up');
        });
        actions.appendChild(addButton);
      } else {
        ['up', 'down'].forEach(function (direction) {
          var moveButton = document.createElement('button');
          moveButton.type = 'button';
          moveButton.className = 'voter-move-btn';
          moveButton.dataset.move = direction;
          moveButton.disabled = direction === 'up' ? rankIndex === 0 : rankIndex === ranking.length - 1;
          moveButton.setAttribute('aria-label', 'Move ' + (candidate ? candidate.name : 'candidate') + ' ' + direction);
          moveButton.appendChild(svgIcon('back', direction === 'up' ? 'icon-up' : 'icon-down'));
          moveButton.addEventListener('click', function () {
            var next = ranking.slice();
            var nextIndex = rankIndex + (direction === 'up' ? -1 : 1);
            var moved = next.splice(rankIndex, 1)[0];
            next.splice(nextIndex, 0, moved);
            saveRanking(next, candidateId, direction);
          });
          actions.appendChild(moveButton);
        });
      }
      row.appendChild(actions);

      row.addEventListener('dragstart', function (event) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', candidateId);
        row.classList.add('is-dragging');
      });
      row.addEventListener('dragend', function () { row.classList.remove('is-dragging'); });
      return row;
    }

    ranking.forEach(function (candidateId, rankIndex) {
      rankedList.appendChild(makeCandidateRow(candidateId, rankIndex));
    });
    rankedList.addEventListener('dragover', function (event) { event.preventDefault(); });
    rankedList.addEventListener('drop', function (event) {
      event.preventDefault();
      var draggedId = event.dataTransfer.getData('text/plain');
      if (candidateIds.indexOf(draggedId) === -1) return;
      var target = event.target.closest('.voter-rank-item');
      if (target && target.dataset.candidateId === draggedId) return;
      var next = ranking.filter(function (id) { return id !== draggedId; });
      var insertAt = next.length;
      if (target) {
        var targetIndex = next.indexOf(target.dataset.candidateId);
        if (targetIndex !== -1) {
          var targetBounds = target.getBoundingClientRect();
          insertAt = targetIndex + (event.clientY > targetBounds.top + targetBounds.height / 2 ? 1 : 0);
        }
      }
      next.splice(insertAt, 0, draggedId);
      saveRanking(next);
    });

    editor.appendChild(editorHeading);
    editor.appendChild(rankedList);
    if (unrankedIds.length > 0) {
      var unrankedTitle = document.createElement('h4');
      unrankedTitle.className = 'voter-unranked-title';
      unrankedTitle.textContent = 'Not ranked yet';
      var unrankedList = document.createElement('ul');
      unrankedList.className = 'manual-voter-ranks voter-unranked-list';
      unrankedIds.forEach(function (candidateId) {
        unrankedList.appendChild(makeCandidateRow(candidateId, null));
      });
      editor.appendChild(unrankedTitle);
      editor.appendChild(unrankedList);
    }
    card.appendChild(editor);
    return card;
  }

  function renderManualVotes(electionOverride, manualOverride, isResultsBreakdown) {
    var election = electionOverride || getEditingElection();
    if (!election) return;
    var candidateIds = getCandidateIds(election);
    var manual = manualOverride || $('manualVotes');
    var hasRenderedCards = !!manual.querySelector('.manual-voter-card');
    var openVoterIds = {};
    Array.prototype.forEach.call(manual.querySelectorAll('.manual-voter-card[open]'), function (card) {
      openVoterIds[card.dataset.voterId] = true;
    });
    manual.innerHTML = '';
    var voters = state.islanders.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
    });
    voters.forEach(function (voter, voterIndex) {
      manual.appendChild(buildManualVoterCard(election, voter, candidateIds, isResultsBreakdown, manual, hasRenderedCards ? !!openVoterIds[voter.id] : voterIndex === 0));
    });
  }

  function renderCountArea() {
    var election = getEditingElection();
    if (!election) return;
    var candidateIds = getCandidateIds(election);
    var ballots = state.islanders.map(function (v) { return election.votes[v.id]; }).filter(function (b) { return !!b; });
    var formal = ballots.filter(function (b) { return isFormalBallot(b, candidateIds); }).length;
    var countBtn = $('countBtn');
    var ready = candidateIds.length === election.candidateCount && formal > 0;
    countBtn.disabled = !ready;
    /* The card has no title (the button says it), so a short summary
       fills the space instead: how many formal votes are ready. */
    var summary = $('countSummary');
    var informal = ballots.length - formal;
    if (ready) {
      summary.textContent = formal + ' formal vote' + (formal === 1 ? '' : 's') +
        (informal > 0 ? ' · ' + informal + ' incomplete' : '') +
        ' · ' + candidateIds.length + ' candidate' + (candidateIds.length === 1 ? '' : 's');
    } else if (candidateIds.length < election.candidateCount) {
      summary.textContent = 'Choose a leader for every party first.';
    } else if (formal === 0 && ballots.length > 0) {
      summary.textContent = 'No formal votes yet. ' + informal + ' ballot' + (informal === 1 ? ' is' : 's are') + ' incomplete and will not count.';
    } else {
      summary.textContent = 'No formal votes yet.';
    }
    if (election.countResult) {
      showCountResult(election);
      if (election.resultStale) {
        var staleNote = document.createElement('p');
        staleNote.className = 'stale-result-note';
        staleNote.textContent = 'Votes changed since this result was counted. Rerun the count to update it.';
        var area = $('countResult');
        area.insertBefore(staleNote, area.firstChild);
      }
    } else {
      $('countResult').hidden = true;
      $('countResult').innerHTML = '';
    }
    if (!ready) {
      $('countResult').hidden = true;
    }
  }

  function showCountResult(election) {
    var result = election.countResult;
    if (!result) return;
    var area = $('countResult');
    area.innerHTML = '';
    area.hidden = false;
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || '');
    var winnerCard = document.createElement('div');
    winnerCard.className = 'count-winner-card';
    winnerCard.appendChild(svgIcon('trophy', 'count-winner-icon'));
    var winnerCopy = document.createElement('div');
    winnerCopy.className = 'count-winner-copy';
    var winnerKicker = document.createElement('p');
    winnerKicker.className = 'count-winner-kicker';
    winnerKicker.textContent = 'Election complete';
    winnerCopy.appendChild(winnerKicker);
    var w = document.createElement('p');
    w.className = 'count-winner';
    w.textContent = winnerName + ' wins';
    winnerCopy.appendChild(w);
    var d = document.createElement('p');
    d.className = 'count-detail';
    d.textContent = election.winnerTitle + ' of ' + election.name + ' · ' + result.formal + ' votes' + (result.informal > 0 ? ' · ' + result.informal + ' informal votes' : '');
    winnerCopy.appendChild(d);
    winnerCard.appendChild(winnerCopy);
    area.appendChild(winnerCard);
    (result.notes || []).forEach(function (note) {
      var n = document.createElement('p');
      n.className = 'count-result-note';
      n.textContent = note;
      area.appendChild(n);
    });
    var roundsTitle = document.createElement('h4');
    roundsTitle.className = 'count-rounds-title';
    roundsTitle.textContent = 'Round-by-round count';
    area.appendChild(roundsTitle);
    var roundsWrap = document.createElement('div');
    roundsWrap.className = 'count-rounds';
    result.rounds.forEach(function (round) {
      var roundCard = document.createElement('section');
      roundCard.className = 'count-round';
      var roundHeader = document.createElement('div');
      roundHeader.className = 'count-round-header';
      var roundLabel = document.createElement('h5');
      roundLabel.className = 'count-round-label';
      roundLabel.textContent = 'Round ' + round.round;
      roundHeader.appendChild(roundLabel);
      if (round.eliminated) {
        var eliminated = document.createElement('span');
        eliminated.className = 'count-eliminated';
        eliminated.textContent = ((islanderById(round.eliminated) || {}).name || 'Candidate') + ' eliminated';
        roundHeader.appendChild(eliminated);
      }
      if (round.majority) {
        var majorityTag = document.createElement('span');
        majorityTag.className = 'count-majority';
        majorityTag.textContent = 'Majority';
        roundHeader.appendChild(majorityTag);
      }
      roundCard.appendChild(roundHeader);
      var voteRows = document.createElement('div');
      voteRows.className = 'count-round-votes';
      round.remaining.forEach(function (id) {
        var cand = islanderById(id);
        var voteRow = document.createElement('div');
        voteRow.className = 'count-round-vote';
        var candidateName = document.createElement('span');
        candidateName.className = 'count-round-candidate';
        candidateName.textContent = cand ? cand.name : id;
        var candidateVotes = document.createElement('span');
        candidateVotes.className = 'count-round-vote-total';
        candidateVotes.textContent = String(round.counts[id] || 0);
        voteRow.appendChild(candidateName);
        voteRow.appendChild(candidateVotes);
        voteRows.appendChild(voteRow);
      });
      roundCard.appendChild(voteRows);
      roundsWrap.appendChild(roundCard);
    });
    area.appendChild(roundsWrap);
    /* Once the results are in, a card-wide button leads to the MNN
       results page for this election. */
    var resultsBtn = document.createElement('button');
    resultsBtn.type = 'button';
    resultsBtn.className = 'btn btn-primary count-results-btn';
    resultsBtn.textContent = 'See the MNN results';
    resultsBtn.addEventListener('click', function () { showResultsPage(election.id); });
    area.appendChild(resultsBtn);
  }

  function startCount() {
    var election = getEditingElection();
    if (!election) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
    var ballots = state.islanders.map(function (v) { return election.votes[v.id]; }).filter(function (b) { return !!b; });
    var result = countPreferential(ballots, candidateIds, election.tieBreaks);
    if (result.status === 'no-ballots' || !result.winner) {
      if (result.status === 'tie') {
        showTieBreak(election, result);
        return;
      }
      return;
    }
    if (result.status === 'tie') {
      showTieBreak(election, result);
      return;
    }
    $('tieBreakArea').hidden = true;
    var duration = countDurationMs(result);
    var startedAt = Date.now();
    var roundCount = Math.max(1, result.rounds.length);
    var roundInterval = Math.max(700, duration / roundCount);
    duration = Math.max(duration, roundInterval * roundCount);
    countState = {
      election: election,
      result: result,
      start: startedAt,
      endAt: startedAt + duration,
      roundInterval: roundInterval,
      nextRoundAt: startedAt,
      shownRound: -1
    };
    $('countResult').hidden = true;
    $('countResult').innerHTML = '';
    $('countArea').hidden = false;
    $('countBtn').disabled = true;
    $('countStatus').textContent = 'Revealing the count';
    $('countLiveRound').innerHTML = '';
    $('countProgressFill').style.width = '0%';
    $('countTimer').textContent = '';
    if (countTimerId) clearInterval(countTimerId);
    countTimerId = setInterval(tickCount, 100);
    tickCount();
  }

  /* A tie the first preferences could not break. Let the user pick
     the loser of the round (or the winner, in a final-two tie), then
     run the count again with that choice recorded. */
  function showTieBreak(election, result) {
    var tie = result.tie;
    if (!tie) return;
    $('countArea').hidden = true;
    $('countResult').hidden = true;
    var area = $('tieBreakArea');
    area.hidden = false;
    var votes = tie.counts[tie.candidates[0]];
    $('tieBreakText').textContent = (tie.final
      ? 'Tied at ' + votes + ' votes each in the final round. Choose the winner.'
      : 'Tied at ' + votes + ' votes each in round ' + tie.round + '. Choose who to eliminate.') +
      ' Ties are broken by first preferences. If first preferences are also tied, you choose.';
    var options = $('tieBreakOptions');
    options.innerHTML = '';
    tie.candidates.forEach(function (id) {
      var cand = islanderById(id);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary';
      btn.textContent = tie.final
        ? (cand ? cand.name : id) + ' wins'
        : 'Eliminate ' + (cand ? cand.name : id);
      btn.addEventListener('click', function () {
        if (!election.tieBreaks) election.tieBreaks = {};
        if (tie.final) {
          election.tieBreaks[String(tie.round)] = { winner: id };
        } else {
          election.tieBreaks[String(tie.round)] = { eliminate: id };
        }
        save();
        area.hidden = true;
        startCount();
      });
      options.appendChild(btn);
    });
  }

  function renderCountRound(round, election) {
    var chart = document.createElement('div');
    chart.className = 'count-live-bars';
    chart.setAttribute('role', 'group');
    chart.setAttribute('aria-label', 'Round ' + round.round + ' vote totals');
    round.remaining.forEach(function (id) {
      var candidate = islanderById(id);
      var party = election.parties.filter(function (slot) { return slot.leaderId === id; })[0];
      var votes = round.counts[id] || 0;
      var percentage = round.total ? Math.round((votes / round.total) * 100) : 0;
      var row = document.createElement('div');
      row.className = 'count-live-row';

      var label = document.createElement('span');
      label.className = 'count-live-label';
      label.textContent = candidate ? candidate.name : id;

      var total = document.createElement('span');
      total.className = 'count-live-total';
      total.textContent = votes + ' vote' + (votes === 1 ? '' : 's') + ' · ' + percentage + '%';

      var track = document.createElement('span');
      track.className = 'count-live-track';
      track.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('span');
      fill.className = 'count-live-fill';
      fill.style.width = percentage + '%';
      fill.style.backgroundColor = partyColour(party);
      track.appendChild(fill);

      row.appendChild(label);
      row.appendChild(total);
      row.appendChild(track);
      chart.appendChild(row);
    });
    return chart;
  }

  function tickCount() {
    if (!countState) return;
    var now = Date.now();
    var roundCount = countState.result.rounds.length;
    var elapsed = now - countState.start;
    // Reveal one round at a time so delayed timer ticks cannot skip ahead.
    if (countState.shownRound < roundCount - 1 && now >= countState.nextRoundAt) {
      countState.shownRound += 1;
      var round = countState.result.rounds[countState.shownRound];
      var chart = $('countLiveRound');
      chart.innerHTML = '';
      if (roundCount === 1 && round.remaining.length === 2) {
        $('countStatus').textContent = 'Revealing first preferences…';
      } else {
        $('countStatus').textContent = 'Round ' + round.round + ' vote totals';
        chart.appendChild(renderCountRound(round, countState.election));
      }
      countState.nextRoundAt = now + countState.roundInterval;
    }
    var effectiveDuration = countState.endAt - countState.start;
    var progress = Math.min(elapsed / effectiveDuration, 1);
    $('countProgressFill').style.width = Math.round(progress * 100) + '%';
    var remainingSeconds = Math.max(0, Math.ceil((countState.endAt - now) / 1000));
    var minutes = Math.floor(remainingSeconds / 60);
    var seconds = remainingSeconds % 60;
    $('countTimer').textContent = minutes + ':' + (seconds < 10 ? '0' : '') + seconds + ' remaining';
    if (now >= countState.endAt && countState.shownRound >= roundCount - 1) finishCount();
  }

  function finishCount() {
    if (countTimerId) { clearInterval(countTimerId); countTimerId = null; }
    if (!countState) return;
    var election = countState.election;
    var result = countState.result;
    var winner = islanderById(result.winner);
    election.countResult = result;
    election.countedAt = Date.now();
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : (election.winnerName || '');
    election.resultStale = false;
    election.activeElectionId = election.id;
    state.activeElectionId = election.id;
    rebuildOfficeIfEnded(election);
    save();
    $('countArea').hidden = true;
    $('countBtn').disabled = false;
    countState = null;
    showCountResult(election);
    renderMainPage();
  }

  $('skipCountBtn').addEventListener('click', function () { finishCount(); });
  $('countBtn').addEventListener('click', function () { startCount(); });
  $('shareLineupBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!hasCompleteCandidateLineup(election)) {
      setDataStatus('Select each candidate before sharing the lineup.', true);
      return;
    }
    try {
      shareSvgImage(
        createLineupShareSvg(election),
        1200,
        lineupShareHeight(election.candidateCount),
        safeShareFileName(election.name) + '-candidate-lineup.png',
        'The race is on: ' + election.name,
        'The candidates are set for ' + election.name + ' on ' + (state.islandName || 'the island') + '. Who will win?'
      );
    } catch (error) {
      console.error(error);
      setDataStatus('Could not prepare the candidate lineup image.', true);
    }
  });

  $('electionBack').addEventListener('click', function () { showMainPage(); });

  /* Delete this election, from the button at the bottom of its page. */
  function deleteElection(id) {
    var transferIds = [];
    (state.transfers || []).forEach(function (transfer) {
      if (transfer.electionId === id) transferIds.push(transfer.id);
    });
    state.transfers = (state.transfers || []).filter(function (transfer) { return transfer.electionId !== id; });
    state.retirements = (state.retirements || []).filter(function (entry) {
      if (entry.termId === 'election:' + id) return false;
      if (typeof entry.termId === 'string' && entry.termId.indexOf('transfer:') === 0 &&
          transferIds.indexOf(entry.termId.slice('transfer:'.length)) !== -1) return false;
      return true;
    });
    Object.keys(state.officialNotes || {}).forEach(function (key) {
      if (key === 'election:' + id) delete state.officialNotes[key];
      if (key.indexOf('transfer:') === 0 && transferIds.indexOf(key.slice('transfer:'.length)) !== -1) delete state.officialNotes[key];
    });
    state.elections = state.elections.filter(function (e) { return e.id !== id; });
    if (state.activeElectionId === id) {
      var remaining = state.elections.slice().sort(function (x, y) { return (y.createdAt || 0) - (x.createdAt || 0); });
      state.activeElectionId = remaining.length > 0 ? remaining[0].id : null;
    }
    save();
  }
  $('deleteElectionBtn').addEventListener('click', function () {
    $('deleteElectionConfirm').hidden = false;
    $('deleteElectionBtn').hidden = true;
  });
  $('deleteElectionCancelBtn').addEventListener('click', function () {
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
  });
  $('deleteElectionConfirmBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (election) deleteElection(election.id);
    $('deleteElectionConfirm').hidden = true;
    $('deleteElectionBtn').hidden = false;
    showMainPage();
  });

  /* The election name is editable here, so an election can be
     renamed after it was created. */
  $('electionNameInput').addEventListener('change', function () {
    var election = getEditingElection();
    if (!election) return;
    var name = $('electionNameInput').value.trim();
    if (!name) {
      $('electionNameInput').value = election.name;
      return;
    }
    election.name = name;
    $('electionPageTitle').textContent = name;
    save();
  });

  /* Any title can be used for a race: retiring an occupier never
     blocks the title. */
  $('raceTypeInput').addEventListener('change', function () {
    var election = getEditingElection();
    if (!election) return;
    var title = $('raceTypeInput').value.trim();
    election.winnerTitle = title || 'Mayor';
    save();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="electionCandidateCount"]'), function (radio) {
    radio.addEventListener('change', function () {
      var election = getEditingElection();
      if (!election) return;
      election.candidateCount = parseInt(radio.value, 10);
      while (election.parties.length < election.candidateCount) {
        election.parties.push({ partyId: '', name: '', leaderId: '', slogan: '', policy: '', memberIds: [], colour: '', logoId: election.parties.length % PARTY_LOGO_COUNT });
      }
      if (election.parties.length > election.candidateCount) {
        election.parties.length = election.candidateCount;
      }
      election.countResult = null;
      election.countedAt = null;
      election.winnerName = null;
      election.winnerId = null;
      election.tieBreaks = {};
      refreshVotesAfterLeaderChange();
      save();
      renderElectionPage();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="voteMode"]'), function (radio) {
    radio.addEventListener('change', function () {
      var election = getEditingElection();
      if (!election) return;
      election.voteMode = radio.value;
      /* Switching to Generate replaces the votes, so any stored
         result no longer matches them. Tie-break choices belong
         to the old votes either way. */
      if (election.voteMode === 'auto') {
        election.votes = generateVotes(election);
        election.countResult = null;
        election.countedAt = null;
        election.winnerName = null;
        election.winnerId = null;
        election.resultStale = false;
      }
      election.tieBreaks = {};
      if (election.voteMode === 'manual' && Object.keys(election.votes).length === 0) {
        election.votes = generateVotes(election);
      }
      save();
      renderVoteMode();
      renderCountArea();
    });
  });

  /* Generating draft votes replaces hand-made rankings, so it
     asks first. The count is cleared with the votes. */
  $('generateDraftVotesBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!election) return;
    $('generateDraftConfirm').hidden = false;
  });
  $('generateDraftCancelBtn').addEventListener('click', function () {
    $('generateDraftConfirm').hidden = true;
  });
  $('generateDraftConfirmBtn').addEventListener('click', function () {
    var election = getEditingElection();
    if (!election) return;
    $('generateDraftConfirm').hidden = true;
    election.votes = generateVotes(election);
    election.countResult = null;
    election.countedAt = null;
    election.winnerName = null;
    election.winnerId = null;
    election.resultStale = false;
    election.tieBreaks = {};
    $('tieBreakArea').hidden = true;
    save();
    renderVoteMode();
    renderCountArea();
  });

  /* ---------- Onboarding: islanders ---------- */

  function renderIslanders() {
    islanderListEl.innerHTML = '';
    state.islanders.forEach(function (islander, i) {
      var li = document.createElement('li');
      li.className = 'resident-item';
      li.setAttribute('data-family', islander.family);
      li.appendChild(createTemplateAvatar(islander, 'regular'));
      var text = document.createElement('div');
      text.className = 'resident-item-text';
      var name = document.createElement('div');
      name.className = 'resident-item-name';
      name.textContent = islander.name;
      var sub = document.createElement('div');
      sub.className = 'resident-item-sub';
      sub.textContent = islander.type + ' · ' + islander.family;
      text.appendChild(name);
      text.appendChild(sub);
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'resident-remove';
      remove.setAttribute('aria-label', 'Remove ' + islander.name);
      var icon = svgIcon('trash');
      remove.appendChild(icon);
      remove.addEventListener('click', function () {
        /* During setup the islander may already belong to parties
           or elections (when setup is re-run). Deleting them goes
           through the same removal as the resident page, with a
           confirm naming what they are involved in. */
        var involvement = describeIslanderInvolvement(islander.id);
        if (involvement.length === 0) {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
          return;
        }
        var confirmBox = document.createElement('div');
        confirmBox.className = 'delete-confirm resident-delete-confirm';
        var confirmText = document.createElement('p');
        confirmText.textContent = 'Remove ' + islander.name + '? ' + involvement.join(' ') + ' This cannot be undone.';
        confirmBox.appendChild(confirmText);
        var actions = document.createElement('div');
        actions.className = 'form-actions';
        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', function () {
          confirmLi.remove();
          remove.disabled = false;
        });
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn btn-danger';
        confirmBtn.textContent = 'Remove';
        confirmBtn.addEventListener('click', function () {
          removeIslander(islander.id);
          renderIslanders();
          updateFinishState();
          saveWizardDraft();
        });
        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        confirmBox.appendChild(actions);
        var confirmLi = document.createElement('li');
        confirmLi.className = 'delete-confirm-row';
        confirmLi.appendChild(confirmBox);
        li.parentNode.insertBefore(confirmLi, li.nextSibling);
        remove.disabled = true;
        confirmBtn.focus();
      });
      li.appendChild(text);
      li.appendChild(remove);
      islanderListEl.appendChild(li);
    });
  }

  function updateFinishState() {
    var have = state.islanders.length;
    finishBtn.disabled = false;
    islanderHintEl.textContent = have === 0
      ? 'You can finish now and add islanders later. Add at least one before creating an election.'
      : have + ' islander' + (have === 1 ? '' : 's') + ' added. You can finish now or add more.';
  }

  function buildPersonalityOptions() {
    Object.keys(PERSONALITIES).forEach(function (family) {
      var group = document.createElement('optgroup');
      group.label = family;
      PERSONALITIES[family].forEach(function (type) {
        var opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        group.appendChild(opt);
      });
      islanderPersonalitySelect.appendChild(group);
    });
  }

  /* ---------- Settings drawer (hamburger on mobile, sidebar on desktop) ---------- */

  var menuToggle = $('menuToggle');
  var menuClose = $('menuClose');
  var navBackdrop = $('navBackdrop');

  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    navBackdrop.hidden = !open;
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) menuClose.focus(); else menuToggle.focus();
  }

  menuToggle.addEventListener('click', function () {
    setNav(!document.body.classList.contains('nav-open'));
  });
  menuClose.addEventListener('click', function () { setNav(false); });
  navBackdrop.addEventListener('click', function () { setNav(false); });
  document.addEventListener('keydown', function (e) {
    if (!document.body.classList.contains('nav-open')) return;
    if (e.key === 'Escape') { setNav(false); return; }
    if (e.key !== 'Tab') return;
    var sidebar = $('mobileNav');
    var items = Array.prototype.filter.call(
      sidebar.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null && !el.disabled; }
    );
    if (items.length === 0) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- Save and load data ---------- */

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    try {
      document.body.appendChild(a);
      a.click();
    } finally {
      if (a.parentNode) a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
  }

  function saveFileTimestamp(date) {
    function pad(value) { return String(value).padStart(2, '0'); }
    return pad(date.getDate()) + '-' + pad(date.getMonth() + 1) + '-' + date.getFullYear() +
      '_' + pad(date.getHours()) + '-' + pad(date.getMinutes()) + '-' + pad(date.getSeconds());
  }

  $('saveDataBtn').addEventListener('click', function () {
    var savedLocally = save();
    try {
      normaliseState();
      download('tomodachi-political-dream-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(state, null, 2));
      setDataStatus(savedLocally ? 'Backup downloaded.' : 'Backup downloaded, but browser storage is unavailable.', !savedLocally);
      setNav(false);
    } catch (e) {
      setDataStatus('Could not export data: ' + e.message, true);
    }
  });

  var loadDataFile = $('loadDataFile');
  $('loadDataBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      $('loadDataConfirm').hidden = false;
    } else {
      loadDataFile.click();
    }
  });
  $('loadDataCancelBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
  });
  $('loadDataConfirmBtn').addEventListener('click', function () {
    $('loadDataConfirm').hidden = true;
    if (!downloadBackup()) {
      setDataStatus('Could not download a backup of your current island. Load cancelled.', true);
      return;
    }
    loadDataFile.click();
  });
  loadDataFile.addEventListener('change', function () {
    var file = loadDataFile.files && loadDataFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var previousState = state;
      try {
        var data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The selected file must contain a JSON object.');
        if (!looksLikeIslandData(data)) throw new Error('That file does not look like Political Dream data. It needs an island name or a list of islanders.');
        state = data;
        normaliseState();
        /* save() normalises again, which clears the warnings, so
           keep this load's warnings before saving. */
        var loadWarnings = normaliseWarnings.slice();
        prefillWizard();
        var savedLocally = save();
        clearWizardDraft();
        showMainPage();
        setNav(false);
        var message = savedLocally ? 'Data loaded successfully.' : 'Data loaded, but could not be saved in browser storage.';
        if (loadWarnings.length) message += ' ' + loadWarnings.join(' ');
        setDataStatus(message, !savedLocally || loadWarnings.length > 0);
      } catch (e) {
        state = previousState;
        setDataStatus('Could not load data: ' + e.message, true);
      }
      loadDataFile.value = '';
    };
    reader.onerror = function () {
      setDataStatus('Could not read the selected data file.', true);
      loadDataFile.value = '';
    };
    try {
      reader.readAsText(file);
    } catch (e) {
      setDataStatus('Could not read the selected data file: ' + e.message, true);
      loadDataFile.value = '';
    }
  });

  /* Clear data sits under Save and Load. It asks twice over, in the
     button's own warning: clearing deletes the island, residents,
     parties and every election, and it cannot be undone. */
  $('clearDataBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = false;
    $('clearDataBtn').hidden = true;
  });
  $('clearDataCancelBtn').addEventListener('click', function () {
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
  });
  $('clearDataConfirmBtn').addEventListener('click', function () {
    if (hasSavedIsland() && !downloadBackup()) {
      setDataStatus('Could not download a backup of your current island. Clear cancelled.', true);
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Could not clear saved data from this browser: ' + e.message, true);
      return;
    }
    state = { formatVersion: 1, islandName: '', islanders: [], parties: [], elections: [], activeElectionId: null, createdAt: null, islandFlagId: null };
    $('clearDataConfirm').hidden = true;
    $('clearDataBtn').hidden = false;
    setNav(false);
    clearWizardDraft();
    prefillWizard();
    showOnboarding(1);
    setDataStatus('Saved data cleared.');
  });

  /* ---------- Island rename (S5) ---------- */

  $('renameIslandBtn').addEventListener('click', function () {
    var nameEl = $('statsIslandName');
    if (!nameEl || nameEl.tagName === 'INPUT') return;
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'rename-island-input';
    input.value = state.islandName || '';
    input.setAttribute('aria-label', 'Island name');
    input.maxLength = 60;
    nameEl.replaceWith(input);
    input.focus();
    input.select();
    var finished = false;
    var done = function (keep) {
      if (finished) return;
      finished = true;
      var next = input.value.trim();
      if (keep && !next) {
        finished = false;
        setDataStatus('Give the island a name.', true);
        input.focus();
        return;
      }
      var heading = document.createElement('h2');
      heading.id = 'statsIslandName';
      heading.className = 'stats-island-name';
      heading.tabIndex = -1;
      heading.textContent = keep ? next : (state.islandName || 'Your island');
      input.replaceWith(heading);
      if (keep) {
        state.islandName = next;
        if (!save()) return;
        renderMainPage();
        focusPageTitle('statsIslandName');
      }
    };
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
    });
    input.addEventListener('blur', function () { done(true); });
  });

  /* ---------- Appearance ---------- */

  function applyTheme(mode) {
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    refreshTintedSurfaces();
  }

  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; }
  }

  function initAppearance() {
    var current = storedTheme();
    var radio = document.querySelector('input[name="appearance"][value="' + current + '"]');
    if (radio) radio.checked = true;
    applyTheme(current);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="appearance"]'), function (r) {
      r.addEventListener('change', function () {
        try { localStorage.setItem(THEME_KEY, r.value); } catch (e) {}
        applyTheme(r.value);
      });
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      applyTheme(storedTheme());
    });
  }

  function initLeadershipMode() {
    var selectedValue = multiLeadershipMode ? 'multiple' : 'single';
    var selectedMode = document.querySelector('input[name="leadershipMode"][value="' + selectedValue + '"]');
    if (selectedMode) selectedMode.checked = true;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="leadershipMode"]'), function (mode) {
      mode.addEventListener('change', function () {
        if (!mode.checked) return;
        multiLeadershipMode = mode.value === 'multiple';
        try {
          localStorage.setItem(MULTI_LEADERSHIP_KEY, String(multiLeadershipMode));
        } catch (error) {
          setDataStatus('Could not save the leadership display preference: ' + error.message, true);
        }
        renderMainPage();
      });
    });
  }

  /* ---------- Main page actions ---------- */

  $('manageIslandersCard').addEventListener('click', function () {
    showResidentPage();
  });

  $('officialsCard').addEventListener('click', function () {
    showOfficialsPage();
  });

  $('historyCard').addEventListener('click', function () {
    showHistoryPage();
  });

  $('islandFlag').addEventListener('click', function () {
    renderIslandFlagOptions();
    $('islandFlagDialog').showModal();
  });
  $('closeIslandFlagDialog').addEventListener('click', function () {
    $('islandFlagDialog').close();
  });
  /* Clicking the backdrop (the dialog element itself, not its
     content) closes the picker. */
  $('islandFlagDialog').addEventListener('click', function (e) {
    if (e.target === $('islandFlagDialog')) $('islandFlagDialog').close();
  });

  $('editElectionsBtn').addEventListener('click', function () {
    electionEditMode = !electionEditMode;
    pendingDeleteElectionId = null;
    renderElections();
  });

  /* The plus button opens a small form so the election can be named
     as it is created, instead of always starting as "Election N". */
  $('addElectionBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('electionCreateHint').hidden = false;
      return;
    }
    $('newElectionName').value = 'Election ' + (state.elections.length + 1);
    $('newElectionForm').hidden = false;
    $('newElectionName').focus();
    $('newElectionName').select();
  });
  $('newElectionCancel').addEventListener('click', function () {
    $('newElectionForm').hidden = true;
  });
  $('newElectionForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newElectionForm').hidden = true;
      $('electionCreateHint').hidden = false;
      return;
    }
    var name = $('newElectionName').value.trim() || ('Election ' + (state.elections.length + 1));
    var election = createElection(DEFAULT_CANDIDATE_COUNT, name);
    state.elections.push(election);
    state.activeElectionId = election.id;
    save();
    $('newElectionForm').hidden = true;
    renderMainPage();
  });

  /* ---------- Referendum listeners ---------- */

  $('referendumBack').addEventListener('click', function () { showMainPage(); });

  /* The plus button opens a small form so the referendum can be
     named as it is created, instead of always starting as
     "Referendum N". */
  $('addReferendumBtn').addEventListener('click', function () {
    if (state.islanders.length === 0) {
      $('referendumCreateHint').hidden = false;
      return;
    }
    $('newReferendumQuestion').value = 'Referendum ' + (state.referendums.length + 1);
    $('newReferendumForm').hidden = false;
    $('newReferendumQuestion').focus();
    $('newReferendumQuestion').select();
  });
  $('newReferendumCancel').addEventListener('click', function () {
    $('newReferendumForm').hidden = true;
  });
  $('newReferendumForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.islanders.length === 0) {
      $('newReferendumForm').hidden = true;
      $('referendumCreateHint').hidden = false;
      return;
    }
    var question = $('newReferendumQuestion').value.trim() || ('Referendum ' + (state.referendums.length + 1));
    var ref = createReferendum(question);
    state.referendums.push(ref);
    save();
    $('newReferendumForm').hidden = true;
    renderMainPage();
  });

  /* The question is editable until the referendum is counted. */
  $('referendumQuestionInput').addEventListener('change', function () {
    var ref = getEditingReferendum();
    if (!ref || ref.result) return;
    var question = $('referendumQuestionInput').value.trim();
    if (!question) {
      $('referendumQuestionInput').value = ref.question;
      return;
    }
    ref.question = question.slice(0, 120);
    $('referendumPageTitle').textContent = ref.question;
    save();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="referendumVoteMode"]'), function (radio) {
    radio.addEventListener('change', function () {
      var ref = getEditingReferendum();
      if (!ref || ref.result) return;
      ref.voteMode = radio.value;
      /* Switching to Generate replaces the votes, so any stored
         result no longer matches them. */
      if (ref.voteMode === 'auto') {
        ref.votes = generateReferendumVotes(ref);
        ref.result = null;
        ref.countedAt = null;
      }
      if (ref.voteMode === 'manual' && Object.keys(ref.votes).length === 0) {
        ref.votes = generateReferendumVotes(ref);
      }
      save();
      renderReferendumVoteMode();
      renderReferendumCountArea();
    });
  });

  /* Generating draft votes replaces hand-made votes, so it asks
     first. On a counted referendum it also clears the result. */
  $('generateDraftReferendumVotesBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    $('generateDraftReferendumConfirm').hidden = false;
  });
  $('generateDraftReferendumCancelBtn').addEventListener('click', function () {
    $('generateDraftReferendumConfirm').hidden = true;
  });
  $('generateDraftReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (!ref) return;
    $('generateDraftReferendumConfirm').hidden = true;
    ref.votes = generateReferendumVotes(ref);
    ref.result = null;
    ref.countedAt = null;
    save();
    renderReferendumPage();
  });

  $('countReferendumBtn').addEventListener('click', function () {
    countReferendum();
  });

  $('deleteReferendumBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = false;
    $('deleteReferendumBtn').hidden = true;
  });
  $('deleteReferendumCancelBtn').addEventListener('click', function () {
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
  });
  $('deleteReferendumConfirmBtn').addEventListener('click', function () {
    var ref = getEditingReferendum();
    if (ref) deleteReferendum(ref.id);
    $('deleteReferendumConfirm').hidden = true;
    $('deleteReferendumBtn').hidden = false;
    showMainPage();
  });

  /* ---------- Onboarding listeners ---------- */

  /* Page 1 -> Page 2. The island name is required. */
  document.getElementById('toIslanders').addEventListener('click', function () {
    var name = islandNameInput.value.trim();
    if (!name) {
      islandNameError.hidden = false;
      islandNameInput.focus();
      return;
    }
    islandNameError.hidden = true;
    state.islandName = name;
    updateFinishState();
    saveWizardDraft();
    goToPage(2);
  });
  islandNameInput.addEventListener('input', function () {
    islandNameError.hidden = true;
    saveWizardDraft();
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="onboardingCandidateCount"]'), function (radio) {
    radio.addEventListener('change', function () { saveWizardDraft(); });
  });

  /* The first screen also offers a demo or a saved island, like a
     login page. "Try a demo election" loads a ready-made island so
     the election can be counted straight away; "Load saved island
     data" opens the same file picker as the sidebar Load data. */
  /* "Try a demo election" and "Load saved island data" replace
     whatever is already here, so when an island exists they ask
     first and download a backup before replacing it. */
  var pendingOnboardingReplace = null;
  document.getElementById('tryDemoBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'demo';
      $('onboardingReplaceText').textContent = 'Try a demo election? This will replace your current island. A backup of your current island will be downloaded first.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      loadDemo();
    }
  });
  document.getElementById('onboardingLoadBtn').addEventListener('click', function () {
    if (hasSavedIsland()) {
      pendingOnboardingReplace = 'load';
      $('onboardingReplaceText').textContent = 'Load a saved island? This will replace your current island. A backup of your current island will be downloaded first.';
      $('onboardingReplaceConfirm').hidden = false;
    } else {
      $('loadDataFile').click();
    }
  });
  document.getElementById('onboardingReplaceCancelBtn').addEventListener('click', function () {
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
  });
  document.getElementById('onboardingReplaceConfirmBtn').addEventListener('click', function () {
    var action = pendingOnboardingReplace;
    pendingOnboardingReplace = null;
    $('onboardingReplaceConfirm').hidden = true;
    if (!downloadBackup()) {
      setDataStatus('Could not download a backup of your current island. Cancelled.', true);
      return;
    }
    if (action === 'demo') loadDemo();
    else $('loadDataFile').click();
  });

  /* Page 2 -> Page 1. */
  document.getElementById('backToIsland').addEventListener('click', function () {
    goToPage(1);
  });

  /* Add an islander to the list. */
  islanderForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = islanderNameInput.value.trim();
    var type = islanderPersonalitySelect.value;
    if (!name || !type) {
      islanderFormError.textContent = !name ? 'Give the islander a name.' : 'Choose a personality.';
      islanderFormError.hidden = false;
      if (!name) islanderNameInput.focus(); else islanderPersonalitySelect.focus();
      return;
    }
    islanderFormError.hidden = true;
    state.islanders.push({ id: uid('m'), name: name, type: type, family: TYPE_TO_FAMILY[type] });
    islanderNameInput.value = '';
    islanderPersonalitySelect.value = '';
    renderIslanders();
    updateFinishState();
    saveWizardDraft();
    islanderNameInput.focus();
  });
  islanderNameInput.addEventListener('input', function () {
    islanderFormError.hidden = true;
  });
  islanderPersonalitySelect.addEventListener('change', function () {
    islanderFormError.hidden = true;
  });

  /* Finish: create the first election only when there is at least one
     islander, then land on the main page. */
  finishBtn.addEventListener('click', function () {
    /* A damaged save that has not been dealt with must not be
       overwritten by finishing setup. */
    if (corruptSaveRaw && !corruptSaveAcknowledged) {
      setDataStatus('Your saved island data looks damaged. Download a copy from the notice at the top before finishing setup.', true);
      var notice = $('corruptSaveNotice');
      if (notice) notice.hidden = false;
      return;
    }
    if (state.islanders.length > 0 && state.elections.length === 0) {
      var firstElection = createElection(onboardingCandidateCount());
      state.elections.push(firstElection);
      state.activeElectionId = firstElection.id;
    } else if (state.elections.length > 0 && state.islanders.length > 0) {
      /* Re-running setup: an un-run first election takes the
         candidate count chosen this time. A counted election
         keeps its count. */
      var first = state.elections[0];
      if (first && !first.countResult) first.candidateCount = onboardingCandidateCount();
    }
    normaliseState();
    /* A failed save is not a finished setup: stay here and say so. */
    if (!save()) return;
    clearWizardDraft();
    showMainPage();
  });

  /* If the wizard draft could not be saved (storage full or
     unavailable), warn before the page is left, so the island is
     not lost without the user knowing. */
  window.addEventListener('beforeunload', function (event) {
    if (onboardingEl.hidden) return;
    if (state.islanders.length === 0 && !islandNameInput.value.trim()) return;
    if (!saveWizardDraft()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* Boot. */
  buildPersonalityOptions();
  initAppearance();
  initLeadershipMode();
  var forceOnboarding = new URLSearchParams(window.location.search).has('onboarding');
  var saved = loadSaved();
  if (saved) {
    var initialState = state;
    try {
      state = saved;
      normaliseState();
      prefillWizard();
      save();
    } catch (e) {
      state = initialState;
      saved = null;
      setDataStatus('Saved data could not be loaded: ' + e.message, true);
    }
  }
  if (saved && !forceOnboarding) {
    showMainPage();
  } else {
    if (!saved) {
      var draft = loadWizardDraft();
      if (draft) {
        state.islandName = draft.islandName || '';
        state.islanders = draft.islanders || [];
        islandNameInput.value = state.islandName;
        var draftCount = document.querySelector('input[name="onboardingCandidateCount"][value="' + draft.candidateCount + '"]');
        if (draftCount) draftCount.checked = true;
      }
    }
    renderIslanders();
    updateFinishState();
    showOnboarding(1);
  }
})();
