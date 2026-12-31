/* The Political Dream: Identity display, save and load, election and referendum creation, demo island.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['state'] = 193;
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

  function islanderById(id) { return findById(state.islanders, id); }

  function electionById(id) { return findById(state.elections, id); }

  function partyById(id) { return findById(state.parties, id); }

  /* Party colours and identity visuals live in shared identity.js
     so the beta redesign draws the same portraits, emblems and
     flags. These wrappers keep main call sites unchanged. */
  var DEFAULT_PARTY_COLOURS = TLPLIdentity.DEFAULT_PARTY_COLOURS;
  function partyColour(party) { return TLPLIdentity.partyColour(party); }
  var CHART_CARD_LIGHT = TLPLIdentity.CHART_CARD_LIGHT;
  var CHART_CARD_DARK = TLPLIdentity.CHART_CARD_DARK;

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

  /* An ideology badge: the outlook label on a tinted pill. The
     label carries the meaning; the tint only separates the five
     points on the scale. Colours are in app.css and pass WCAG AA
     in both themes. */
  function ideologyBadge(value) {
    var badge = document.createElement('span');
    badge.className = 'ideology-badge';
    var clean = normaliseIdeology(value);
    if (clean === null) {
      badge.textContent = 'No ideology set';
      return badge;
    }
    badge.setAttribute('data-ideology', String(clean));
    badge.textContent = ideologyLabel(clean);
    return badge;
  }

  /* Fill a select with the five ideology options, Progressive to
     Traditional. With a placeholder, the empty option comes first
     and must be replaced by a real choice before saving; without
     one, the given value is selected. */
  function fillIdeologyOptions(select, value, placeholder) {
    select.innerHTML = '';
    if (placeholder) {
      var none = document.createElement('option');
      none.value = '';
      none.textContent = placeholder;
      select.appendChild(none);
    }
    IDEOLOGY_LABELS.forEach(function (label, index) {
      var opt = document.createElement('option');
      opt.value = String(index - 2);
      opt.textContent = label;
      if (normaliseIdeology(value) === index - 2) opt.selected = true;
      select.appendChild(opt);
    });
    if (placeholder && normaliseIdeology(value) === null) select.value = '';
  }

  /* A likeability badge for the party list: the rating
     label on a tinted pill, prefixed so it reads as the leader's
     rating rather than a party outlook. */
  function likeabilityBadge(value, roleLabel) {
    var badge = document.createElement('span');
    badge.className = 'likeability-badge';
    var clean = normaliseLikeability(value);
    if (clean === null) clean = 0;
    badge.setAttribute('data-likeability', String(clean));
    badge.textContent = (roleLabel || 'Leader') + ': ' +
      likeabilityLabel(clean);
    return badge;
  }

  /* Fill a select with the five likeability options, Very
     disliked to Very liked. Neutral is the default for a new
     party and for parties from older saves. */
  function fillLikeabilityOptions(select, value) {
    select.innerHTML = '';
    var clean = normaliseLikeability(value);
    if (clean === null) clean = 0;
    LIKEABILITY_LABELS.forEach(function (label, index) {
      var opt = document.createElement('option');
      opt.value = String(index - 2);
      opt.textContent = label;
      if (clean === index - 2) opt.selected = true;
      select.appendChild(opt);
    });
    select.value = String(clean);
  }

  function parseTomodachiShareMiiUrl(value) {
    return TLPLIdentity.parseTomodachiShareMiiUrl(value);
  }

  function createTemplateAvatar(person, size, preferredColour) {
    var background = preferredColour || partyColourForPerson(person) ||
      personalityColour(person && person.family);
    return TLPLIdentity.createTemplateAvatar(
      document, person, size, background);
  }

  function createIslandFlag(flagIndex) {
    return TLPLIdentity.createIslandFlag(document, flagIndex);
  }

  var PARTY_LOGO_PATTERNS = TLPLIdentity.PARTY_LOGO_PATTERNS;
  var PARTY_LOGO_EMBLEMS = TLPLIdentity.PARTY_LOGO_EMBLEMS;
  var PARTY_LOGO_COUNT = TLPLIdentity.PARTY_LOGO_COUNT;
  var PARTY_LOGO_EMBLEM_NAMES = TLPLIdentity.PARTY_LOGO_EMBLEM_NAMES;
  var PARTY_LOGO_PATTERN_NAMES = TLPLIdentity.PARTY_LOGO_PATTERN_NAMES;
  function defaultPartyLogoId(partyId) {
    return TLPLIdentity.defaultPartyLogoId(partyId);
  }

  function assignIndependentIdentity(slot, election, slotIndex) {
    var seed = slot.leaderId ||
      ((election && election.id ? election.id : 'election') +
        '-slot-' + slotIndex);
    slot.colour = pollIndependentColour(seed, '');
    slot.logoId = defaultPartyLogoId('independent:' + seed);
    slot.independentIdentityAuto = true;
  }

  function clearIndependentIdentity(slot) {
    if (slot) delete slot.independentIdentityAuto;
  }

  /* The colour to show for an independent record. A record with
     the auto flag, true or false, carries its exact colour, so
     a hand-picked default teal stays teal. Older records with
     no flag keep the seeded fallback for a blank or default
     colour, as before. */
  function independentColourForRecord(record, candidateId, colour) {
    if (record && typeof record.independentIdentityAuto === 'boolean' &&
        colour) return colour;
    return pollIndependentColour(candidateId, colour);
  }

  function createPartyLogo(colour, logoIndex, size) {
    return TLPLIdentity.createPartyLogo(document, colour, logoIndex, size);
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
    return TLPLIdentity.islandFlagIndex(state);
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

  function tintColour(colour, lightMix) {
    return TLPLIdentity.tintColour(colour, lightMix,
      document.documentElement.getAttribute('data-theme') === 'dark');
  }

  function setChartColourVars(element, colour) {
    return TLPLIdentity.setChartColourVars(element, colour);
  }

  function refreshTintedSurfaces() {
    Array.prototype.forEach.call(document.querySelectorAll('.party-card[data-party-colour]'), function (el) {
      var colour = el.dataset.partyColour;
      var toggle = el.querySelector('.party-card-toggle');
      el.style.background = toggle && toggle.getAttribute('aria-expanded') === 'true'
        ? ''
        : tintColour(colour, 0.85);
    });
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

  /* The exact stored text this tab last read or wrote. If the
     stored text no longer matches, another tab (or an older build
     still open) saved in between, and this tab writing its older
     in-memory island would silently undo that save. save() checks
     this and refuses, unless the user has just confirmed replacing
     the island outright, as Load data and the demo do. */
  var lastKnownStoredRaw = null;
  var saveBlockedByOtherTab = false;

  /* A wizard draft, saved as the user types, so a reload or a
     closed tab does not lose an island that has not been finished
     yet. Only used when no saved island exists. */
  var WIZARD_DRAFT_KEY = 'tlpl-wizard-draft';

  function onboardingCandidateCount() {
    var input = $('onboardingCandidateCount');
    var count = input ? Number(input.value) : NaN;
    if (!isFinite(count)) return DEFAULT_CANDIDATE_COUNT;
    return Math.max(MIN_CANDIDATE_COUNT, Math.floor(count));
  }

  /* Keep the onboarding stepper honest: the minus button stops at
     the minimum of 2, there is no maximum, and a field of more
     than 8 shows the large-field note. */
  function renderOnboardingCandidateCount() {
    var input = $('onboardingCandidateCount');
    if (!input) return;
    var count = onboardingCandidateCount();
    var minus = $('onboardingCandidateMinus');
    if (minus) minus.disabled = count <= MIN_CANDIDATE_COUNT;
    var note = $('onboardingLargeFieldNote');
    if (note) note.hidden = count <= LARGE_FIELD_THRESHOLD;
  }

  function setOnboardingCandidateCount(count) {
    var input = $('onboardingCandidateCount');
    if (!input) return;
    input.value = String(isValidCandidateCount(count) ? count : DEFAULT_CANDIDATE_COUNT);
    renderOnboardingCandidateCount();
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

  /* Load errors the user can act on, in plain words. Designed
     messages pass through; anything else (a raw TypeError from a
     mismatched build, say) becomes one honest sentence instead of
     code-speak. */
  function friendlyLoadMessage(error) {
    var message = error && error.message ? error.message : '';
    if (/newer version of the app/.test(message)) {
      return 'This island was saved by a newer version of the app. ' +
        'Reload the page to update, then it should load. Nothing ' +
        'has been changed.';
    }
    if (/^(The selected file|That file does not look|The data file|Saved data must)/.test(message)) {
      return message;
    }
    return 'The island data could not be read safely, so nothing ' +
      'has been changed. Reload the page and try again.';
  }

  /* A stored save this build cannot load, for any reason, gets the
     same protection as a damaged one: setup shows, but finishing
     setup cannot replace the stored island until the user downloads
     a copy or discards it on purpose. */
  function protectStoredSave(raw, heading) {
    corruptSaveRaw = raw;
    corruptSaveAcknowledged = false;
    lastKnownStoredRaw = raw;
    var notice = $('corruptSaveNotice');
    if (notice) {
      var text = notice.querySelector('p');
      if (text) {
        text.textContent = heading + ' Setup is showing instead. ' +
          'Download a copy before you finish setup, or it will be replaced.';
      }
      $('downloadCorruptSaveBtn').textContent = 'Download a copy';
      $('discardCorruptSaveBtn').textContent = 'Discard it';
      notice.hidden = false;
    }
  }

  $('downloadCorruptSaveBtn').addEventListener('click', function () {
    if (!corruptSaveRaw) return;
    download('tomodachi-political-dream-damaged-' + saveFileTimestamp(new Date()) + '.json', corruptSaveRaw);
    /* A downloaded copy is safe, so finishing setup may now
       replace the damaged save. */
    corruptSaveAcknowledged = true;
    setDataStatus('Copy downloaded. You can finish setup now; the stored island is safe in the download.', false);
  });
  $('discardCorruptSaveBtn').addEventListener('click', function () {
    corruptSaveRaw = null;
    corruptSaveAcknowledged = true;
    $('corruptSaveNotice').hidden = true;
    setDataStatus('Stored island discarded. Finishing setup will start a fresh island.', false);
  });

  function loadSaved() {
    var raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      setDataStatus('Browser storage is unavailable. Use Save data to download a backup.', true);
      return null;
    }
    lastKnownStoredRaw = raw || null;
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Saved data must be a JSON object.');
      if (Number(data.formatVersion) > 1 ||
          Number(data.schemaVersion) > TLPLStorage.SCHEMA_VERSION) return data;
      var migrated = TLPLStorage.migrateSave(data);
      lastMigrationWarnings = migrated.warnings;
      return migrated.state;
    } catch (e) {
      /* Keep the raw text: finishing setup would otherwise
         overwrite the only copy. */
      protectStoredSave(raw, 'Your saved island data looks damaged.');
      setDataStatus('Saved data could not be read safely, so nothing ' +
        'has been changed.', true);
      return null;
    }
  }

  function looksLikeIslandData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (data.state && typeof data.state === 'object') data = data.state;
    if (typeof data.islandName === 'string' && data.islandName.trim()) return true;
    return Array.isArray(data.islanders);
  }

  /* Anything worth keeping: a named island, residents, parties or
     elections. Used to decide whether replacing or clearing the
     island needs a confirm first. */
  function hasSavedIsland() {
    return !!(state.islandName || state.islanders.length || state.parties.length || state.elections.length);
  }

  /* Download the current island as a backup file, in the same
     format as Save data. Only Clear data does this automatically,
     because it deletes the island; Load data and the demo replace
     the island after a confirm, with no automatic download.
     Returns false when the download could not be started. */
  function downloadBackup() {
    try {
      normaliseState();
      download('tomodachi-political-dream-backup-' + saveFileTimestamp(new Date()) + '.json', JSON.stringify(TLPLStorage.exportEnvelope(state), null, 2));
      return true;
    } catch (e) {
      return false;
    }
  }

  function save(force) {
    saveBlockedByOtherTab = false;
    try {
      if (!force && localStorage.getItem(STORAGE_KEY) !== lastKnownStoredRaw) {
        saveBlockedByOtherTab = true;
        setDataStatus('Your island was changed in another tab, so this ' +
          'tab has not saved over it. Reload this page to see the ' +
          'latest island before making more changes.', true);
        return false;
      }
      normaliseState();
      var raw = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, raw);
      lastKnownStoredRaw = raw;
      return true;
    } catch (e) {
      setDataStatus('Changes could not be saved in this browser: ' + e.message, true);
      return false;
    }
  }

  /* ---------- Elections ---------- */

  /* One empty candidate slot: a party card with no party or leader
     chosen yet. Slots are added and removed on the election page,
     so the field can grow or shrink without a fixed maximum. */
  function blankCandidateSlot(index) {
    return { partyId: '', name: '', leaderId: '', partyLeaderId: '', partyDeputyLeaderId: '', candidateExplicit: false, slogan: '', policy: '', presidentialPolicy: '', mayoralPolicy: '', policyKind: 'mayoral', memberIds: [], colour: '', logoId: index % PARTY_LOGO_COUNT, swing: {}, ideology: null, leaderLikeability: 0, deputyLeaderLikeability: 0, isIndependent: false, isDraft: false };
  }

  function createElection(candidateCount, name) {
    if (!isValidCandidateCount(candidateCount)) candidateCount = DEFAULT_CANDIDATE_COUNT;
    var parties = [];
    for (var i = 0; i < candidateCount; i++) {
      parties.push(blankCandidateSlot(i));
    }
    return {
      id: uid('e'),
      kind: 'office',
      name: name || ('Election ' + (state.elections.length + 1)),
      candidateCount: candidateCount,
      createdAt: Date.now(),
      countedAt: null,
      winnerName: null,
      winnerTitle: 'Mayor',
      parties: parties,
      voteMode: 'auto',
      votes: {},
      tieBreaks: {},
      countResult: null
    };
  }

/* A candidate slot linked to a saved party, as picking that
     party in the election page fills it. Until the election is
     counted the slot mirrors Manage parties; counting locks it. */
  function slotFromParty(party, election) {
    var policyKind = electionPolicyKind(election);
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
      policy: recordPolicyText(party, policyKind),
      policyKind: policyKind,
      memberIds: rankedMemberIds(party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party)),
      colour: partyColour(party),
      logoId: party.logoId,
      swing: Object.assign({}, party.swing || {}),
      ideology: normaliseIdeology(party.ideology),
      leaderLikeability: normaliseLikeability(party.leaderLikeability) === null
        ? 0 : normaliseLikeability(party.leaderLikeability),
      deputyLeaderLikeability:
        normaliseLikeability(party.deputyLeaderLikeability) === null
          ? 0 : normaliseLikeability(party.deputyLeaderLikeability),
      isIndependent: false,
      isDraft: false
    };
  }

  /* A President and government election. Candidates, votes and
     the count are the single-office machinery; the difference is
     what happens after the count, when the user forms the
     government and builds the cabinet. Parties with a leader are
     prefilled as candidates, up to four, so the race is ready to
     adjust rather than blank. The President title defaults to
     President and is editable like any winner title. */
  function createCabinetElection(name) {
    var standing = state.parties.filter(function (party) {
      return !!islanderById(party.leaderId);
    }).slice(0, DEFAULT_CANDIDATE_COUNT);
    var candidateCount = Math.max(MIN_CANDIDATE_COUNT, standing.length);
    var election = createElection(candidateCount, name);
    election.kind = 'cabinet';
    election.winnerTitle = 'President';
    election.formation = null;
    election.resultStale = false;
    standing.forEach(function (party, index) {
      election.parties[index] = slotFromParty(party, election);
    });
    if (standing.length === candidateCount && candidateCount >= MIN_CANDIDATE_COUNT) {
      setElectionVotes(election, generateVotes(election), 'generated');
    }
    return election;
  }

  /* The mayoral preset is not a new election type. The Mayor is
     the elected local office beside the island-wide President and
     government, so a mayoral election is a single-office election
     whose winner title is Mayor. That keeps every existing path
     working with no save change: counting, policy tracker,
     polling, electoral swing against the previous Mayor election
     and History office continuity all key on the winner title.
     Single-office elections created before the preset existed
     already default to Mayor, so they are recognised as mayoral
     history at read time, never rewritten. A distinct office
     such as East Mayor or West Mayor is not the Mayor and is
     never merged into it. */
  function normalisedOfficeTitle(title) {
    return String(title || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }
  function isMayoralElection(election) {
    return !!election && !isCabinetElection(election) &&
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
    String(text || '').toUpperCase().split('').reverse().forEach(function (letter) {
      var value = values[letter] || 0;
      total += value < previous ? -value : value;
      previous = Math.max(previous, value);
    });
    return total;
  }
  /* The next mayoral election name continues the existing run:
     Mayoral Election I already on the island makes the preset
     offer Mayoral Election II. The count of mayoral elections
     and the highest numeral already used both count, so a
     deleted or differently named earlier mayoral election does
     not restart the numbering. */
  function nextMayoralElectionName() {
    var mayoral = (state.elections || []).filter(isMayoralElection);
    var highest = mayoral.length;
    mayoral.forEach(function (election) {
      var match = /^\s*mayoral election\s+([ivxlcdm]+)\s*$/i
        .exec(String(election.name || ''));
      if (match) highest = Math.max(highest, romanValue(match[1]));
    });
    return 'Mayoral Election ' + romanNumeral(highest + 1);
  }
  function defaultElectionNameForKind(kind) {
    return kind === 'mayoral'
      ? nextMayoralElectionName()
      : 'Election ' + (state.elections.length + 1);
  }
  /* Parties with a Deputy Leader are prefilled with that
     Mayoral candidate, up to four. A party with only a Leader
     is still prefilled, with the Leader standing in and the
     slot saying there is no Deputy Leader yet. Independents
     can still be added on the election page. */
  function createMayoralElection(name) {
    var standing = state.parties.filter(function (party) {
      return !!islanderById(partyCandidateIdForElection(party, { kind: 'office', winnerTitle: 'Mayor' }));
    }).slice(0, DEFAULT_CANDIDATE_COUNT);
    var candidateCount = Math.max(MIN_CANDIDATE_COUNT, standing.length);
    var election = createElection(candidateCount, name || nextMayoralElectionName());
    election.winnerTitle = 'Mayor';
    standing.forEach(function (party, index) {
      election.parties[index] = slotFromParty(party, election);
    });
    if (standing.length === candidateCount && candidateCount >= MIN_CANDIDATE_COUNT) {
      setElectionVotes(election, generateVotes(election), 'generated');
    }
    return election;
  }

  /* The governing party snapshot stored at formation, so the
     announcement, banner and History keep the party as it was
     even if the party record is later edited or deleted. An
     independent is stored under their own key and named. */
  function governingSnapshotFor(partyKey, election) {
    if (isIndependentPartyKey(partyKey)) {
      var personId = partyKey.slice('independent:'.length);
      var person = islanderById(personId);
      var slot = null;
      (election && election.parties || []).forEach(function (entry) {
        if (entry.leaderId === personId && isIndependentSlot(entry)) slot = entry;
      });
      var snapshot = {
        key: partyKey,
        partyId: '',
        name: 'Independent',
        colour: slot ? partyColour(slot) : '',
        logoId: slot && typeof slot.logoId === 'number' ? slot.logoId : null,
        isIndependent: true,
        leaderId: personId,
        deputyLeaderId: '',
        leaderLikeability: 0,
        deputyLeaderLikeability: 0,
        memberIds: [personId],
        slogan: '',
        policy: '',
        policyKind: 'presidential',
        candidateName: person ? person.name :
          (slot && typeof slot.candidateName === 'string'
            ? slot.candidateName : '')
      };
      if (slot && typeof slot.independentIdentityAuto === 'boolean') {
        snapshot.independentIdentityAuto = slot.independentIdentityAuto;
      }
      return snapshot;
    }
    var party = partyById(partyKey);
    var electionSlot = null;
    (election && election.parties || []).forEach(function (entry) {
      if (entry.partyId === partyKey || entry.deletedPartyId === partyKey ||
          governmentPartyKey(entry) === partyKey) electionSlot = entry;
    });
    if (party) {
      return {
        key: partyKey,
        partyId: partyKey,
        name: party.name,
        colour: partyColour(party),
        logoId: party.logoId,
        isIndependent: false,
        leaderId: partyLeaderId(party),
        deputyLeaderId: partyDeputyLeaderId(party),
        leaderLikeability: normaliseLikeability(party.leaderLikeability) || 0,
        deputyLeaderLikeability:
          normaliseLikeability(party.deputyLeaderLikeability) || 0,
        memberIds: rankedMemberIds(party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party)),
        slogan: (electionSlot && electionSlot.slogan) || party.slogan || '',
        presidentialPolicy: party.presidentialPolicy || '',
        mayoralPolicy: party.mayoralPolicy || '',
        policy: party.presidentialPolicy || '',
        policyKind: 'presidential',
        candidateName: electionSlot &&
          typeof electionSlot.candidateName === 'string'
          ? electionSlot.candidateName : ''
      };
    }
    return {
      key: partyKey,
      partyId: electionSlot ? (electionSlot.partyId ||
        electionSlot.deletedPartyId || '') : partyKey,
      name: electionSlot ? electionSlot.name : 'Party',
      colour: electionSlot ? partyColour(electionSlot) : '',
      logoId: electionSlot ? electionSlot.logoId : null,
      isIndependent: false,
      leaderId: electionSlot ? slotPartyLeaderId(electionSlot) || electionSlot.leaderId : '',
      deputyLeaderId: electionSlot ? slotPartyDeputyLeaderId(electionSlot) : '',
      leaderLikeability: electionSlot
        ? normaliseLikeability(electionSlot.leaderLikeability) || 0 : 0,
      deputyLeaderLikeability: electionSlot
        ? normaliseLikeability(electionSlot.deputyLeaderLikeability) || 0 : 0,
      memberIds: electionSlot ? rankedMemberIds(electionSlot.memberIds || [], slotPartyLeaderId(electionSlot), slotPartyDeputyLeaderId(electionSlot)) : [],
      slogan: electionSlot ? (electionSlot.slogan || '') : '',
      presidentialPolicy: electionSlot ? (electionSlot.presidentialPolicy || '') : '',
      mayoralPolicy: electionSlot ? (electionSlot.mayoralPolicy || '') : '',
      policy: electionSlot ? recordPolicyText(electionSlot, 'presidential') : '',
      policyKind: 'presidential',
      candidateName: electionSlot &&
        typeof electionSlot.candidateName === 'string'
        ? electionSlot.candidateName : ''
    };
  }

  /* Which party a person belongs to for cabinet purposes: their
     saved party, or Independent (Name) when they are in none. */
  function ministerPartyKeyFor(personId) {
    var party = partyForIslander(personId);
    return party ? party.id : 'independent:' + personId;
  }

  /* ---------- Referendums ---------- */

  /* A referendum is a Yes/No vote on a question, just for the
     record. Each party and each ideology group takes a stance
     (Yes, Maybe or No); Maybe means no position has been taken.
     The result never
     creates, changes or ends an office, a leader, a transfer or a
     retirement, and never appears in the History of officials. */
  function createReferendum(question) {
    return {
      id: uid('r'),
      question: question || ('Referendum ' + (state.referendums.length + 1)),
      createdAt: Date.now(),
      countedAt: null,
      stances: {},
      ideologyStances: {},
      voteMode: 'auto',
      votes: {},
      result: null
    };
  }

  function referendumById(id) { return findById(state.referendums, id); }

  /* The electorate for a vote is the islanders who could vote when
     its ballots were generated, when its manual ballot set was
     started, or when it was counted. Later arrivals do not join
     that vote and later departures do not shrink its denominator,
     so ballots cast and turnout describe the vote that happened,
     not the island as it stands now. The snapshot keeps voter ids
     even after an islander is deleted. Deleting a voter removes
     their live ballot from an uncounted vote; a counted result,
     its cast totals and its denominator stay as recorded. Polling is separate: each poll
     already snapshots the electorate it sampled. */
  function electorateSnapshotFromIds(voterIds, source, capturedAt) {
    var ids = [];
    (voterIds || []).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) ids.push(id);
    });
    if (ids.length === 0) return null;
    return {
      voterIds: ids,
      size: ids.length,
      capturedAt: typeof capturedAt === 'number' && isFinite(capturedAt) &&
        capturedAt > 0 ? capturedAt : null,
      source: ['generated', 'manual', 'counted', 'derived'].indexOf(source) !== -1
        ? source : 'derived'
    };
  }

  function currentElectorateSnapshot(source) {
    return electorateSnapshotFromIds(
      state.islanders.map(function (islander) { return islander.id; }),
      source, Date.now());
  }

  function cleanElectorateSnapshot(value, fallbackIds, fallbackSize,
      fallbackAt, fallbackSource) {
    var record = value && typeof value === 'object' && !Array.isArray(value)
      ? value : null;
    var ids = [];
    ((record && Array.isArray(record.voterIds)) ? record.voterIds
      : (fallbackIds || [])).forEach(function (id) {
      if (typeof id === 'string' && id && ids.indexOf(id) === -1) ids.push(id);
    });
    var storedSize = record && typeof record.size === 'number' &&
      isFinite(record.size) ? Math.max(0, Math.floor(record.size)) : 0;
    var size = Math.max(ids.length, storedSize,
      record ? 0 : Math.max(0, Math.floor(Number(fallbackSize) || 0)));
    if (size === 0) return null;
    var capturedAt = record && typeof record.capturedAt === 'number' &&
      isFinite(record.capturedAt) && record.capturedAt > 0
      ? record.capturedAt
      : (typeof fallbackAt === 'number' && isFinite(fallbackAt) &&
        fallbackAt > 0 ? fallbackAt : null);
    var source = record && ['generated', 'manual', 'counted', 'derived']
      .indexOf(record.source) !== -1 ? record.source
      : (['generated', 'manual', 'counted', 'derived']
        .indexOf(fallbackSource) !== -1 ? fallbackSource : 'derived');
    return {
      voterIds: ids,
      size: size,
      capturedAt: capturedAt,
      source: source
    };
  }

  /* Older saves have no snapshot. Derive the smallest honest
     denominator from what was stored: the recorded ballots, or
     formal plus informal for a counted election and Yes plus No
     for a counted referendum. That is why a counted 49-ballot
     result on a now-51 islander island reads 49 of 49, rather
     than inventing two abstentions by people who arrived later. */
  function electorateSnapshotFor(item, cast) {
    if (!item) return null;
    var voteIds = Object.keys(item.votes || {});
    var snapshot = cleanElectorateSnapshot(item.electorateSnapshot,
      voteIds, cast, item.countedAt || null, 'derived');
    if (!snapshot) return null;
    var castCount = Math.max(0, Math.floor(Number(cast) || 0));
    if (snapshot.size < castCount) snapshot.size = castCount;
    return snapshot;
  }

  function electorateSizeFor(item, cast) {
    var snapshot = electorateSnapshotFor(item, cast);
    return snapshot ? snapshot.size : Math.max(0, Math.floor(Number(cast) || 0));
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

  function electionBallots(election) {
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

  function tallyReferendumVotesForElectorate(ref) {
    return tallyReferendumVotes({ votes: referendumVotesForElectorate(ref) });
  }

  function setElectionVotes(election, votes, source) {
    var snapshot = currentElectorateSnapshot(source || 'generated');
    if (!syncStateStore().castBallots('election', election.id, votes,
        source || 'generated', snapshot)) {
      election.votes = votes;
      election.electorateSnapshot = snapshot;
    }
    if (!snapshot) delete election.electorateSnapshot;
    return votes;
  }

  function setReferendumVotes(ref, votes, source) {
    var snapshot = currentElectorateSnapshot(source || 'generated');
    if (!syncStateStore().castBallots('referendum', ref.id, votes,
        source || 'generated', snapshot)) {
      ref.votes = votes;
      ref.electorateSnapshot = snapshot;
    }
    if (!snapshot) delete ref.electorateSnapshot;
    return votes;
  }

  /* Starting manual votes fixes the eligible set. Switching from
     generated votes keeps the generated set, because those are the
     ballots being edited. An older manual save has no snapshot and
     abstainers may have no stored ballot, so its set is captured
     from the islanders present when manual votes are next opened. */
  function ensureManualElectorateSnapshot(item) {
    if (!item) return null;
    var existing = cleanElectorateSnapshot(item.electorateSnapshot,
      [], 0, null, 'manual');
    if (existing) {
      item.electorateSnapshot = existing;
      return existing;
    }
    item.electorateSnapshot = currentElectorateSnapshot('manual');
    if (!item.electorateSnapshot) delete item.electorateSnapshot;
    else save();
    return item.electorateSnapshot || null;
  }

  function lockElectorateSnapshotForCount(item, cast, countedAt) {
    if (!item) return null;
    var snapshot = electorateSnapshotFor(item, cast);
    if (!snapshot) {
      snapshot = cleanElectorateSnapshot(null, Object.keys(item.votes || {}),
        cast, countedAt, 'counted');
    }
    if (snapshot) {
      if (!snapshot.capturedAt) snapshot.capturedAt = countedAt || Date.now();
      item.electorateSnapshot = snapshot;
    }
    return snapshot;
  }

  function normaliseElectorateSnapshot(item, cast, countedAt) {
    var snapshot = electorateSnapshotFor(item, cast);
    if (snapshot) {
      if (countedAt && !snapshot.capturedAt) snapshot.capturedAt = countedAt;
      item.electorateSnapshot = snapshot;
    } else {
      delete item.electorateSnapshot;
    }
    return snapshot;
  }


  function getEditingReferendum() { return referendumById(editingReferendumId); }

  /* The demo island for "Try a demo election" on the first setup
     screen. It mirrors the main site demo: 12 residents, four
     candidates and parties, one election with votes already
     generated so the count can run straight away, a counted
     President and government election with a formed ministry,
     and a counted referendum. Loading it replaces the current
     island, so it is only offered on the first screen before any
     island is set up. */
  function loadDemo() {
    var demoIslanders = [
      { id: 'demo-maya', name: 'Maya', type: 'Leader', family: 'Confident', ideology: -1 },
      { id: 'demo-leo', name: 'Leo', type: 'Charmer', family: 'Energetic', ideology: 0 },
      { id: 'demo-ruby', name: 'Ruby', type: 'Carer', family: 'Easy-going', ideology: -2 },
      { id: 'demo-finn', name: 'Finn', type: 'Thinker', family: 'Reserved', ideology: 1 },
      { id: 'demo-sam', name: 'Sam', type: 'Dreamer', family: 'Easy-going', ideology: -2 },
      { id: 'demo-alex', name: 'Alex', type: 'Bubbly', family: 'Energetic', ideology: -1 },
      { id: 'demo-priya', name: 'Priya', type: 'Busy Bee', family: 'Confident', ideology: 1 },
      { id: 'demo-tom', name: 'Tom', type: 'Introvert', family: 'Reserved', ideology: 0 },
      { id: 'demo-jess', name: 'Jess', type: 'Optimist', family: 'Easy-going', ideology: -1 },
      { id: 'demo-max', name: 'Max', type: 'Adventurer', family: 'Energetic', ideology: 0 },
      { id: 'demo-zoe', name: 'Zoe', type: 'Headstrong', family: 'Confident', ideology: 2 },
      { id: 'demo-eli', name: 'Eli', type: 'Patient', family: 'Reserved', ideology: -1 }
    ];
    /* Member lists are rankings: the leader first, then the other
       members in order. Priya is in no party. */
    var demoParties = [
      { id: 'demo-p1', name: 'The Big Plans Party', leaderId: 'demo-maya', deputyLeaderId: 'demo-jess', slogan: 'Let us build it properly.', presidentialPolicy: 'Free community hall upgrades for everyone', mayoralPolicy: 'Fix the town paths and keep the hall open late', memberIds: ['demo-maya', 'demo-jess', 'demo-sam'], colour: '#0f766e', ideology: -1, leaderLikeability: 1, deputyLeaderLikeability: 2 },
      { id: 'demo-p2', name: 'The Fun Party', leaderId: 'demo-leo', deputyLeaderId: 'demo-max', slogan: 'More fun, less fuss.', presidentialPolicy: 'Free pizza for everyone on Fridays', mayoralPolicy: 'A monthly street party on the main road', memberIds: ['demo-leo', 'demo-max', 'demo-alex'], colour: '#ff6b5e', ideology: 0, leaderLikeability: 2, deputyLeaderLikeability: 1 },
      { id: 'demo-p3', name: 'The Kind Island Party', leaderId: 'demo-ruby', deputyLeaderId: 'demo-eli', slogan: 'Look after each other.', presidentialPolicy: 'Free warm fuzzies for every neighbour', mayoralPolicy: 'Check in on every neighbour each week', memberIds: ['demo-ruby', 'demo-eli'], colour: '#fbbf24', ideology: -2, leaderLikeability: 2, deputyLeaderLikeability: 1 },
      { id: 'demo-p4', name: 'The Quiet Ideas Party', leaderId: 'demo-finn', deputyLeaderId: 'demo-zoe', slogan: 'Think first, then act.', presidentialPolicy: 'A new library corner in every home', mayoralPolicy: 'Quiet hours and a reading bench in every park', memberIds: ['demo-finn', 'demo-zoe', 'demo-tom'], colour: '#7c5cbf', ideology: 1, leaderLikeability: 0, deputyLeaderLikeability: -1 }
    ];
    var election = createElection(4, 'Demo Election');
    election.parties = demoParties.map(function (p) {
      return { partyId: p.id, name: p.name, leaderId: p.deputyLeaderId, partyLeaderId: p.leaderId, partyDeputyLeaderId: p.deputyLeaderId, candidateExplicit: false, slogan: p.slogan, presidentialPolicy: p.presidentialPolicy, mayoralPolicy: p.mayoralPolicy, policy: p.mayoralPolicy, policyKind: 'mayoral', memberIds: p.memberIds.slice(), colour: p.colour, logoId: defaultPartyLogoId(p.id), ideology: p.ideology, leaderLikeability: normaliseLikeability(p.leaderLikeability) || 0, deputyLeaderLikeability: normaliseLikeability(p.deputyLeaderLikeability) || 0 };
    });
    state = {
      islandName: 'Demo Island',
      islanders: demoIslanders,
      parties: demoParties,
      elections: [election],
      polls: [],
      activeElectionId: election.id,
      createdAt: Date.now(),
      islandFlagId: null
    };
    /* Votes are generated after the demo islanders are in state,
       since generateVotes ranks a candidate for every islander. */
    setElectionVotes(election, generateVotes(election), 'generated');
    /* A demo referendum, already counted, so the feature is visible
       in the demo: the Big Plans and Fun parties back the beach,
       the Kind Island party is undecided, and the Quiet Ideas
       party is against it. */
    var demoReferendum = createReferendum('Should Demo Island build a new beach?');
    demoReferendum.stances = { 'demo-p1': 'yes', 'demo-p2': 'yes', 'demo-p3': 'maybe', 'demo-p4': 'no' };
    demoReferendum.ideologyStances = { '-2': 'yes', '-1': 'yes', '0': 'maybe', '1': 'no', '2': 'no' };
    setReferendumVotes(demoReferendum, generateReferendumVotes(demoReferendum), 'counted');
    demoReferendum.result = tallyReferendumVotesForElectorate(demoReferendum);
    demoReferendum.countedAt = Date.now();
    demoReferendum.ideologyBreakdown = referendumIdeologyBreakdown(demoReferendum);
    demoReferendum.partyBreakdown = referendumPartyBreakdown(demoReferendum);
    state.referendums = [demoReferendum];
    /* A demo President and government election, already counted
       and formed, so the ministry announcement is visible
       straight away. Maya wins the presidency for The Big Plans
       Party and governs in coalition with The Kind Island Party.
       The example portfolios mix realistic and whimsical ones:
       Deputy President, Treasurer and Minister for Health beside
       Minister for Beaches, Minister for Snacks and Minister for
       Naps. The ballots are set by hand so Maya wins every time. */
    var demoCabinetElection = createCabinetElection('Demo Presidential Election');
    demoCabinetElection.parties = demoParties.map(function (p) {
      return { partyId: p.id, name: p.name, leaderId: p.leaderId, partyLeaderId: p.leaderId, partyDeputyLeaderId: p.deputyLeaderId, candidateExplicit: false, slogan: p.slogan, presidentialPolicy: p.presidentialPolicy, mayoralPolicy: p.mayoralPolicy, policy: p.presidentialPolicy, policyKind: 'presidential', memberIds: p.memberIds.slice(), colour: p.colour, logoId: defaultPartyLogoId(p.id), ideology: p.ideology, leaderLikeability: normaliseLikeability(p.leaderLikeability) || 0, deputyLeaderLikeability: normaliseLikeability(p.deputyLeaderLikeability) || 0, swing: {}, isDraft: false };
    });
    demoCabinetElection.candidateCount = demoCabinetElection.parties.length;
    var demoRankings = {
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
    };
    setElectionVotes(demoCabinetElection, demoRankings, 'counted');
    var demoCount = countPreferential(
      Object.keys(demoRankings).map(function (id) { return demoRankings[id]; }),
      ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn'], {},
      lotCountOptions(Object.keys(demoRankings).map(function (id) { return demoRankings[id]; }),
        ['demo-maya', 'demo-leo', 'demo-ruby', 'demo-finn']));
    demoCabinetElection.countResult = demoCount;
    demoCabinetElection.countedAt = Date.now();
    demoCabinetElection.winnerId = demoCount.winner;
    var demoWinner = islanderById(demoCount.winner);
    demoCabinetElection.winnerName = demoWinner ? demoWinner.name : '';
    function demoPortfolio(id, title, ministerId) {
      var minister = islanderById(ministerId);
      var partyKey = ministerPartyKeyFor(ministerId);
      var snapshot = governingSnapshotFor(partyKey, demoCabinetElection);
      return {
        id: id, title: title, displayTitle: title,
        ministerId: ministerId,
        ministerName: minister ? minister.name : '',
        ministerPartyKey: partyKey,
        ministerPartyName: snapshot.isIndependent ? 'Independent' : snapshot.name,
        colour: snapshot.colour,
        logoId: snapshot.logoId
      };
    }
    demoCabinetElection.formation = {
      formedAt: Date.now(),
      partyKeys: ['demo-p1', 'demo-p3'],
      governingParties: [
        governingSnapshotFor('demo-p1', demoCabinetElection),
        governingSnapshotFor('demo-p3', demoCabinetElection)
      ],
      presidentId: 'demo-maya',
      presidentName: 'Maya',
      presidentPartyKey: 'demo-p1',
      cabinet: [
        demoPortfolio('demo-portfolio-deputy', 'Deputy President', 'demo-ruby'),
        demoPortfolio('demo-portfolio-treasurer', 'Treasurer', 'demo-priya'),
        demoPortfolio('demo-portfolio-health', 'Minister for Health', 'demo-eli'),
        demoPortfolio('demo-portfolio-beaches', 'Minister for Beaches', 'demo-sam'),
        demoPortfolio('demo-portfolio-snacks', 'Minister for Snacks', 'demo-alex'),
        demoPortfolio('demo-portfolio-naps', 'Minister for Naps', 'demo-tom')
      ]
    };
    state.elections.push(demoCabinetElection);
    normaliseState();
    /* Replacing the island was confirmed, or there was none. */
    save(true);
    clearWizardDraft();
    showMainPage();
  }

  /* If building the demo fails partway, put the previous island
     back in memory and in storage, the same as a failed load. */
  function tryLoadDemo() {
    var previousState = state;
    var previousStoredRaw = null;
    try { previousStoredRaw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    try {
      loadDemo();
    } catch (e) {
      state = previousState;
      syncStateStore('replaceState');
      try {
        if (localStorage.getItem(STORAGE_KEY) !== previousStoredRaw) {
          if (previousStoredRaw === null) localStorage.removeItem(STORAGE_KEY);
          else localStorage.setItem(STORAGE_KEY, previousStoredRaw);
        }
        lastKnownStoredRaw = previousStoredRaw;
      } catch (restoreError) { /* The message below still stands. */ }
      setDataStatus('The demo island could not be loaded. ' +
        friendlyLoadMessage(e), true);
    }
  }

  /* Warnings collected while cleaning a loaded file, so the load
     can report what was dropped or reset instead of failing. */
  var normaliseWarnings = [];

  /* Derive an entry's title key from its title, keeping the key
     lowercased. The title is already checked to be a non-empty
     string at each call site. */
  function normaliseTitleKey(entry) {
    if (typeof entry.titleKey !== 'string' || !entry.titleKey.trim()) entry.titleKey = entry.title.toLocaleLowerCase();
    entry.titleKey = entry.titleKey.trim().toLocaleLowerCase();
  }

  /* One dropped-items warning, shared by the residents, parties,
     elections and referendums clean-ups. */
  function droppedWarning(count, singular, plural) {
    return count + (count === 1 ? ' ' + singular : ' ' + plural) + ' could not be read, so ' + (count === 1 ? 'it was' : 'they were') + ' left out.';
  }

  /* Drop bad values from a string map keyed by a cleaned key,
     keeping the first value when two keys clean to the same one. */
  function cleanStringMap(map, lowercaseKeys, trimValues) {
    Object.keys(map).forEach(function (key) {
      var value = map[key];
      if (typeof value !== 'string' || (trimValues && !value.trim())) { delete map[key]; return; }
      var cleanKey = lowercaseKeys ? key.trim().toLocaleLowerCase() : key.trim();
      if (!cleanKey) { delete map[key]; return; }
      if (cleanKey !== key) {
        if (typeof map[cleanKey] !== 'string') map[cleanKey] = trimValues ? value.trim() : value;
        delete map[key];
      } else if (trimValues) {
        map[key] = value.trim();
      }
    });
  }

  /* Clean the formation on a President and government election
     from a loaded save. The formation only survives when the
     election is counted and the President is the count winner
     (or a converted legacy government still to appoint one).
     Cabinet entries keep their minister name and party snapshots
     even after that islander or party is deleted, so the
     announced ministry still renders; a portfolio whose minister
     is gone can be filled by appointing a replacement. Repairs
     are quiet where the intent is clear (a missing governing
     snapshot is rebuilt, a duplicate minister leaves the later
     portfolio vacant) and a formation that cannot be read is
     dropped with a warning, leaving a President-elect result. */
  function normaliseCabinetFormation(election, islanderIds) {
    function isRecord(value) {
      return !!value && typeof value === 'object' && !Array.isArray(value);
    }
    function validColour(colour) {
      return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
    }
    election.convertedFromSeats = election.convertedFromSeats === true;
    if (Array.isArray(election.convertedSeatResults)) {
      election.convertedSeatResults = election.convertedSeatResults
        .filter(isRecord).slice(0, CABINET_MAX_PORTFOLIOS).map(function (entry) {
          var candidates = (Array.isArray(entry.candidates) ? entry.candidates : [])
            .filter(isRecord).slice(0, 100).map(function (candidate) {
              return {
                candidateId: typeof candidate.candidateId === 'string' ? candidate.candidateId : '',
                candidateName: typeof candidate.candidateName === 'string' ? candidate.candidateName : '',
                partyId: typeof candidate.partyId === 'string' ? candidate.partyId : '',
                partyKey: typeof candidate.partyKey === 'string' ? candidate.partyKey : '',
                partyName: typeof candidate.partyName === 'string' ? candidate.partyName : '',
                colour: validColour(candidate.colour) ? candidate.colour : '',
                logoId: typeof candidate.logoId === 'number' ? candidate.logoId : null,
                isIndependent: candidate.isIndependent === true
              };
            }).filter(function (candidate) { return candidate.candidateId; });
          var candidateIds = candidates.map(function (candidate) {
            return candidate.candidateId;
          });
          var votes = {};
          if (isRecord(entry.votes)) {
            Object.keys(entry.votes).slice(0, 1000).forEach(function (voterId) {
              if (Array.isArray(entry.votes[voterId])) {
                votes[voterId] = entry.votes[voterId].filter(function (id) {
                  return typeof id === 'string' && candidateIds.indexOf(id) !== -1;
                });
              }
            });
          }
          var countResult = null;
          if (isRecord(entry.countResult) &&
              Array.isArray(entry.countResult.rounds) &&
              typeof entry.countResult.formal === 'number' &&
              isFinite(entry.countResult.formal) &&
              typeof entry.countResult.informal === 'number' &&
              isFinite(entry.countResult.informal)) {
            countResult = {
              status: typeof entry.countResult.status === 'string'
                ? entry.countResult.status : 'done',
              formal: Math.max(0, Math.floor(entry.countResult.formal)),
              informal: Math.max(0, Math.floor(entry.countResult.informal)),
              winner: typeof entry.countResult.winner === 'string'
                ? entry.countResult.winner : '',
              rounds: entry.countResult.rounds.filter(isRecord)
                .slice(0, 100).map(function (round) {
                  var counts = {};
                  if (isRecord(round.counts)) {
                    Object.keys(round.counts).forEach(function (id) {
                      if (candidateIds.indexOf(id) !== -1 &&
                          typeof round.counts[id] === 'number' &&
                          isFinite(round.counts[id])) {
                        counts[id] = Math.max(0, Math.floor(round.counts[id]));
                      }
                    });
                  }
                  return {
                    round: typeof round.round === 'number' && isFinite(round.round)
                      ? Math.max(1, Math.floor(round.round)) : 1,
                    counts: counts,
                    total: typeof round.total === 'number' && isFinite(round.total)
                      ? Math.max(0, Math.floor(round.total)) : 0,
                    remaining: (Array.isArray(round.remaining) ? round.remaining : [])
                      .filter(function (id) { return candidateIds.indexOf(id) !== -1; }),
                    eliminated: typeof round.eliminated === 'string' &&
                      candidateIds.indexOf(round.eliminated) !== -1
                      ? round.eliminated : null,
                    winner: typeof round.winner === 'string' &&
                      candidateIds.indexOf(round.winner) !== -1
                      ? round.winner : null,
                    majority: typeof round.majority === 'string' &&
                      candidateIds.indexOf(round.majority) !== -1
                      ? round.majority : null
                  };
                }),
              tcp: null,
              notes: (Array.isArray(entry.countResult.notes)
                ? entry.countResult.notes : [])
                .filter(function (note) { return typeof note === 'string'; })
                .slice(0, 100),
              tie: null
            };
            if (isRecord(entry.countResult.tcp) &&
                Array.isArray(entry.countResult.tcp.candidates) &&
                entry.countResult.tcp.candidates.length === 2 &&
                entry.countResult.tcp.candidates.every(function (id) {
                  return candidateIds.indexOf(id) !== -1;
                }) && isRecord(entry.countResult.tcp.counts)) {
              var tcpCounts = {};
              entry.countResult.tcp.candidates.forEach(function (id) {
                var value = entry.countResult.tcp.counts[id];
                tcpCounts[id] = typeof value === 'number' && isFinite(value)
                  ? Math.max(0, Math.floor(value)) : 0;
              });
              countResult.tcp = {
                candidates: entry.countResult.tcp.candidates.slice(),
                counts: tcpCounts
              };
            }
          }
          return {
            seatName: typeof entry.seatName === 'string' ? entry.seatName : '',
            winnerId: typeof entry.winnerId === 'string' ? entry.winnerId : '',
            winnerName: typeof entry.winnerName === 'string' ? entry.winnerName : '',
            partyName: typeof entry.partyName === 'string' ? entry.partyName : '',
            partyKey: typeof entry.partyKey === 'string' ? entry.partyKey : '',
            families: (Array.isArray(entry.families) ? entry.families : [])
              .filter(function (family) { return typeof family === 'string'; })
              .slice(0, 4),
            electorateSize: Math.max(
              typeof entry.electorateSize === 'number' &&
                isFinite(entry.electorateSize)
                ? Math.max(0, Math.floor(entry.electorateSize)) : 0,
              Object.keys(votes).length,
              countResult ? countResult.formal + countResult.informal : 0),
            candidates: candidates,
            votes: votes,
            countResult: countResult
          };
        });
    } else {
      delete election.convertedSeatResults;
    }
    var formation = isRecord(election.formation) ? election.formation : null;
    if (!formation || !election.countedAt) {
      election.formation = null;
      return;
    }
    var partyKeys = [];
    (Array.isArray(formation.partyKeys) ? formation.partyKeys : []).forEach(function (key) {
      if (typeof key === 'string' && key && partyKeys.indexOf(key) === -1) {
        partyKeys.push(key);
      }
    });
    var presidentId = typeof formation.presidentId === 'string'
      ? formation.presidentId : '';
    var presidentOk = presidentId
      ? presidentId === election.winnerId
      : election.convertedFromSeats;
    if (!presidentOk || partyKeys.length === 0 ||
        !Array.isArray(formation.cabinet) || formation.cabinet.length === 0) {
      normaliseWarnings.push('The government formed from ' + election.name +
        ' could not be read, so it was left unformed. The election result is unchanged.');
      election.formation = null;
      return;
    }
    var winnerSlot = null;
    (election.parties || []).forEach(function (slot) {
      if (slot.leaderId === presidentId) winnerSlot = slot;
    });
    var presidentPartyKey = typeof formation.presidentPartyKey === 'string' &&
      formation.presidentPartyKey
      ? formation.presidentPartyKey
      : (winnerSlot ? governmentPartyKey(winnerSlot) : partyKeys[0]);
    if (partyKeys.indexOf(presidentPartyKey) === -1) {
      partyKeys.unshift(presidentPartyKey);
    }
    var snapshotsByKey = Object.create(null);
    (Array.isArray(formation.governingParties)
      ? formation.governingParties : []).forEach(function (snapshot) {
      if (!isRecord(snapshot) || typeof snapshot.key !== 'string' ||
          !snapshot.key || snapshotsByKey[snapshot.key]) return;
      snapshotsByKey[snapshot.key] = {
        key: snapshot.key,
        partyId: typeof snapshot.partyId === 'string' ? snapshot.partyId : '',
        name: typeof snapshot.name === 'string' && snapshot.name
          ? snapshot.name : 'Independent',
        colour: validColour(snapshot.colour) ? snapshot.colour : '',
        logoId: Number.isInteger(snapshot.logoId) && snapshot.logoId >= 0 &&
          snapshot.logoId < PARTY_LOGO_COUNT ? snapshot.logoId : null,
        isIndependent: snapshot.isIndependent === true ||
          isIndependentPartyKey(snapshot.key),
        leaderId: typeof snapshot.leaderId === 'string' ? snapshot.leaderId : '',
        deputyLeaderId: typeof snapshot.deputyLeaderId === 'string' &&
          snapshot.deputyLeaderId !== snapshot.leaderId
          ? snapshot.deputyLeaderId : '',
        leaderLikeability:
          normaliseLikeability(snapshot.leaderLikeability) || 0,
        deputyLeaderLikeability:
          normaliseLikeability(snapshot.deputyLeaderLikeability) || 0,
        memberIds: Array.isArray(snapshot.memberIds)
          ? snapshot.memberIds.filter(function (id) {
              return typeof id === 'string' && !!islanderIds[id];
            }) : [],
        slogan: typeof snapshot.slogan === 'string' ? snapshot.slogan : '',
        presidentialPolicy: typeof snapshot.presidentialPolicy === 'string' ? snapshot.presidentialPolicy : (typeof snapshot.policy === 'string' ? snapshot.policy : ''),
        mayoralPolicy: typeof snapshot.mayoralPolicy === 'string' ? snapshot.mayoralPolicy : '',
        policy: typeof snapshot.presidentialPolicy === 'string' ? snapshot.presidentialPolicy : (typeof snapshot.policy === 'string' ? snapshot.policy : ''),
        policyKind: 'presidential',
        candidateName: typeof snapshot.candidateName === 'string'
          ? snapshot.candidateName : ''
      };
      if (typeof snapshot.independentIdentityAuto === 'boolean') {
        snapshotsByKey[snapshot.key].independentIdentityAuto =
          snapshot.independentIdentityAuto;
      }
    });
    var governingParties = partyKeys.map(function (key) {
      return partyInfoWithFallback(
        snapshotsByKey[key] || governingSnapshotFor(key, election), election);
    });

    var usedPortfolioIds = Object.create(null);
    var usedTitles = Object.create(null);
    var usedMinisters = Object.create(null);
    var cabinet = formation.cabinet.slice(0, CABINET_MAX_PORTFOLIOS)
      .filter(isRecord).map(function (entry, index) {
        var id = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!id || usedPortfolioIds[id]) id = 'portfolio-' + (index + 1);
        while (usedPortfolioIds[id]) id = id + '-2';
        usedPortfolioIds[id] = true;
        var title = typeof entry.title === 'string'
          ? entry.title.trim().slice(0, 60) : '';
        if (!title) title = 'Portfolio ' + (index + 1);
        var baseTitle = title;
        var suffix = 2;
        while (usedTitles[title.toLocaleLowerCase()]) {
          title = baseTitle + ' ' + suffix;
          suffix += 1;
        }
        usedTitles[title.toLocaleLowerCase()] = true;
        var displayTitle = typeof entry.displayTitle === 'string' &&
          entry.displayTitle.trim()
          ? entry.displayTitle.trim().slice(0, 60) : title;
        var ministerId = typeof entry.ministerId === 'string'
          ? entry.ministerId : '';
        var minister = ministerId ? islanderById(ministerId) : null;
        var ministerName = minister ? minister.name
          : (typeof entry.ministerName === 'string' ? entry.ministerName : '');
        if (ministerId && !minister && !ministerName) ministerId = '';
        if (ministerId && usedMinisters[ministerId]) {
          ministerId = '';
          ministerName = '';
          minister = null;
        }
        if (ministerId && ministerId === presidentId &&
            !election.convertedFromSeats) {
          ministerId = '';
          ministerName = '';
          minister = null;
        }
        if (ministerId) usedMinisters[ministerId] = true;
        var ministerPartyKey = '';
        var ministerPartyName = '';
        var colour = validColour(entry.colour) ? entry.colour : '';
        var logoId = Number.isInteger(entry.logoId) && entry.logoId >= 0 &&
          entry.logoId < PARTY_LOGO_COUNT ? entry.logoId : null;
        if (ministerId) {
          ministerPartyKey = typeof entry.ministerPartyKey === 'string' &&
            entry.ministerPartyKey
            ? entry.ministerPartyKey
            : (minister ? ministerPartyKeyFor(ministerId)
              : 'independent:' + ministerId);
          var snapshot = governingSnapshotFor(ministerPartyKey, election);
          ministerPartyName = typeof entry.ministerPartyName === 'string' &&
            entry.ministerPartyName
            ? entry.ministerPartyName
            : (snapshot.isIndependent ? 'Independent' : snapshot.name);
          if (!colour) colour = snapshot.colour;
          if (logoId === null) logoId = snapshot.logoId;
        }
        return {
          id: id,
          title: title,
          displayTitle: displayTitle,
          ministerId: ministerId,
          ministerName: ministerName,
          ministerPartyKey: ministerPartyKey,
          ministerPartyName: ministerPartyName,
          colour: colour,
          logoId: logoId
        };
      });
    if (cabinet.length === 0) {
      normaliseWarnings.push('The government formed from ' + election.name +
        ' could not be read, so it was left unformed. The election result is unchanged.');
      election.formation = null;
      return;
    }
    election.formation = {
      formedAt: typeof formation.formedAt === 'number' &&
        isFinite(formation.formedAt) && formation.formedAt > 0
        ? formation.formedAt : election.countedAt,
      partyKeys: partyKeys,
      governingParties: governingParties,
      presidentId: presidentId,
      presidentName: typeof formation.presidentName === 'string' &&
        formation.presidentName
        ? formation.presidentName : (election.winnerName || ''),
      presidentPartyKey: presidentPartyKey,
      cabinet: cabinet
    };
  }

  /* Make sure the state has a first-used date and a valid active
     election. Used after loading a save and on Finish. */
