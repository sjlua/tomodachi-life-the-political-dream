/* The Political Dream identity visuals: portraits, party emblems,
   island flags and party-colour helpers. Shared by the main site
   and the beta redesign so both shells draw the same identity.
   Classic script, no state or storage access: callers pass the
   document and the colours they resolved from state. */
(function (root, factory) {
  var core = root && root.TLPLCore;
  if (!core && typeof module !== 'undefined' && module.exports) {
    try { core = require('./core.js'); } catch (e) { core = null; }
  }
  var identity = factory(core || {});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = identity;
  }
  if (root) root.TLPLIdentity = identity;
})(typeof window !== 'undefined' ? window : null, function (core) {
  'use strict';
  var inkOn = core.inkOn || function () { return '#ffffff'; };
  var chartSafeColour = core.chartSafeColour || function (c) { return c; };
  var generatedSvgCounter = 0;
  var DEFAULT_PARTY_COLOURS = ['#0f766e', '#ff6b5e', '#fbbf24', '#7c5cbf'];
  /* Personality family identity fills follow the LTD
     themes and match the --family-*-fill tokens in
     css/tokens.css. This is the one JS copy: avatar
     backgrounds and portrait rings need a literal colour,
     including in generated images where CSS variables do
     not resolve. Text uses the darker AA ink tokens. */
  var FAMILY_COLOURS = {
    'Easy-going': '#ffd23f',
    'Energetic': '#ff5d73',
    'Reserved': '#2fbf8f',
    'Confident': '#38bdf8'
  };

  function familyColour(family) {
    return FAMILY_COLOURS[family] || '';
  }

  function partyColour(party) {
    if (party && typeof party.colour === 'string' && party.colour) return party.colour;
    return DEFAULT_PARTY_COLOURS[0];
  }

  function islandFlagIndex(state) {
    if (state && Number.isInteger(state.islandFlagId) &&
        state.islandFlagId >= 0 && state.islandFlagId < 30) {
      return state.islandFlagId;
    }
    return (Number(state && state.createdAt) >>> 0) % 30;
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

  function createTemplateAvatar(doc, person, size, preferredColour) {
  var name = person && person.name ? person.name : '?';
  /* Send only a stable hash of the local ID to DiceBear, never resident details. */
  var id = String((person && person.id) || 'resident');
  var background = preferredColour || '';
  background = /^#[0-9a-f]{6}$/i.test(background) ? background.slice(1) : 'e5eaff';
  var hash = 2166136261;
  for (var i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  var avatar = doc.createElement('span');
  avatar.className = 'template-avatar template-avatar-' + (size || 'regular');
  avatar.setAttribute('aria-hidden', 'true');
  avatar.style.backgroundColor = '#' + background;
  var image = doc.createElement('img');
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.loading = 'lazy';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  var micahUrl = 'https://api.dicebear.com/11.x/micah/svg?seed=resident-' + (hash >>> 0).toString(36) + '&backgroundColor=' + background;
  var shareMii = person && person.miiShareUrl ? parseTomodachiShareMiiUrl(person.miiShareUrl) : null;
  var usingShareMii = !!shareMii;
  if (usingShareMii) {
    /* Linked TomodachiShare images bring their own background,
       so the party or family colour cannot sit behind the
       portrait. A story-style ring carries it instead, in the
       same colour the generated background would have used,
       chart-safe in light and dark. */
    avatar.classList.add('template-avatar-external');
    setChartColourVars(avatar, '#' + background);
  }
  image.src = shareMii ? shareMii.imageUrl : micahUrl;
  image.addEventListener('error', function () {
    if (usingShareMii) {
      usingShareMii = false;
      avatar.classList.remove('template-avatar-external');
      image.src = micahUrl;
      return;
    }
    avatar.classList.add('template-avatar-unavailable');
  });

  var fallback = doc.createElement('span');
  fallback.className = 'template-avatar-fallback';
  fallback.style.color = inkOn('#' + background);
  fallback.setAttribute('aria-hidden', 'true');
  fallback.textContent = name.trim().charAt(0).toUpperCase() || '?';
  avatar.appendChild(image);
  avatar.appendChild(fallback);
  return avatar;
}

  function createIslandFlag(doc, flagIndex) {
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
    var element = doc.createElementNS(ns, tag);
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

/* An independent gets their own colour and logo, seeded from
   the candidate so every surface agrees and a converted party
   slot never keeps that party identity. The colour reuses the
   polling seed, so polling and the final result match the
   slot exactly. With no candidate yet, the election and slot
   seed a placeholder identity instead of a blank colour.
   independentIdentityAuto is true while that seeded identity
   is untouched, false once the colour is edited by hand, and
   absent on older independent slots, whose recorded colour
   and logo are kept exactly as they are. */
  function createPartyLogo(doc, colour, logoIndex, size) {
  var ns = 'http://www.w3.org/2000/svg';
  var base = /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0];
  var ink = inkOn(base);
  var index = Number.isInteger(logoIndex) && logoIndex >= 0 && logoIndex < PARTY_LOGO_COUNT ? logoIndex : 0;
  var pattern = index % PARTY_LOGO_PATTERNS;
  var emblem = Math.floor(index / PARTY_LOGO_PATTERNS);
  function makeElement(tag, attributes, parent) {
    var element = doc.createElementNS(ns, tag);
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

/* Blend party colours into the active theme's surface so their
   overlaid text remains legible in both light and dark modes. */
  function tintColour(colour, lightMix, dark) {
  var c = (colour || '').replace('#', '');
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  var r = parseInt(c.substr(0, 2), 16);
  var g = parseInt(c.substr(2, 2), 16);
  var b = parseInt(c.substr(4, 2), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return '#eef2ee';
  var target = dark ? 0 : 255;
  var amount = dark ? 0.55 : lightMix;
  function mix(v) { return Math.round(v + (target - v) * amount); }
  function hex(v) { var h = v.toString(16); return h.length === 1 ? '0' + h : h; }
  return '#' + hex(mix(r)) + hex(mix(g)) + hex(mix(b));
}

/* Chart-safe display colours for party-colour bars, segments,
   dots, swatches, bands and winner accents. A white party fill
   is invisible on a light card or track and a near-black party
   vanishes on a dark one, so each visual carries CSS variables:
   the party colour adjusted to pass 4.5:1 against the light
   card and against the dark card, hue preserved, plus the ink
   to write on each adjusted colour. CSS picks the variable for
   the active theme, so toggling the theme updates every visual
   without a re-render. The polling variable names are set too,
   as aliases for the polling chart rules. Party identity
   surfaces that carry their own contrasting emblem or ink,
   such as party logos and full-colour leader cards, keep the
   exact colour. */
var CHART_CARD_LIGHT = '#ffffff';
var CHART_CARD_DARK = '#24292e';
  function setChartColourVars(element, colour) {
  var light = chartSafeColour(colour, CHART_CARD_LIGHT, 4.5);
  var dark = chartSafeColour(colour, CHART_CARD_DARK, 4.5);
  element.style.setProperty('--chart-colour', light);
  element.style.setProperty('--chart-colour-dark', dark);
  element.style.setProperty('--chart-ink', inkOn(light));
  element.style.setProperty('--chart-ink-dark', inkOn(dark));
  element.style.setProperty('--poll-colour', light);
  element.style.setProperty('--poll-colour-dark', dark);
  return element;
}


  return {
    DEFAULT_PARTY_COLOURS: DEFAULT_PARTY_COLOURS,
    PARTY_LOGO_PATTERNS: PARTY_LOGO_PATTERNS,
    PARTY_LOGO_EMBLEMS: PARTY_LOGO_EMBLEMS,
    PARTY_LOGO_COUNT: PARTY_LOGO_COUNT,
    PARTY_LOGO_EMBLEM_NAMES: PARTY_LOGO_EMBLEM_NAMES,
    PARTY_LOGO_PATTERN_NAMES: PARTY_LOGO_PATTERN_NAMES,
    FAMILY_COLOURS: FAMILY_COLOURS,
    familyColour: familyColour,
    partyColour: partyColour,
    islandFlagIndex: islandFlagIndex,
    parseTomodachiShareMiiUrl: parseTomodachiShareMiiUrl,
    createTemplateAvatar: createTemplateAvatar,
    createIslandFlag: createIslandFlag,
    defaultPartyLogoId: defaultPartyLogoId,
    createPartyLogo: createPartyLogo,
    tintColour: tintColour,
    setChartColourVars: setChartColourVars,
    CHART_CARD_LIGHT: CHART_CARD_LIGHT,
    CHART_CARD_DARK: CHART_CARD_DARK
  };
});
