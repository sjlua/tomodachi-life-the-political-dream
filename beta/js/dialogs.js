/* Beta dialog and control consolidation (Phase 6). One shell
   for inline confirmations, info tooltips, segmented controls
   and screen heads, shared by the islanders, officials and
   onboarding screens. The backup modal in beta/index.html uses
   the same dialog classes, so radius, padding, close target
   and action geometry match everywhere. No native dialogs, no
   native title tooltips. */
(function (root, factory) {
  var deps = root || {};
  if (typeof module !== 'undefined' && module.exports &&
      !deps.TLPLDomain) {
    try {
      deps = {
        TLPLCore: require('../../core.js'),
        TLPLDomain: require('../../domain.js'),
        TLPLIdentity: require('../../identity.js')
      };
    } catch (e) { deps = root || {}; }
  }
  var api = factory(deps);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.TLPLBetaDialogs = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  var core = root.TLPLCore || {};
  var domain = root.TLPLDomain || {};
  var identity = root.TLPLIdentity || {};

  var FAMILY_COLOURS = {
    'Confident': '#386ec4',
    'Energetic': '#d64541',
    'Easy-going': '#2e9e6b',
    'Reserved': '#7c5cbf'
  };

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-AU',
      { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* Helpers bound to one document, state and write mode. The
     caller owns ui state and persistence through callbacks, so
     in-place rerenders can keep scroll, focus and drafts. */
  function createHelpers(doc, state, options) {
    options = options || {};
    var writes = options.writesEnabled !== false;
    var ui = options.ui || {};
    var setUi = options.onUi || function () {};
    var rerender = options.onRerender || function () {};
    var persist = options.onPersist || function () {};
    var tooltipCounter = 0;

    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    }
    function icon(name, cls) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = doc.createElementNS
        ? doc.createElementNS(ns, 'svg') : doc.createElement('svg');
      svg.setAttribute('class', cls || 'icon');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      var use = doc.createElementNS
        ? doc.createElementNS(ns, 'use') : doc.createElement('use');
      use.setAttribute('href', '#icon-' + name);
      svg.appendChild(use);
      return svg;
    }
    function button(label, cls, focusKey, handler, iconName) {
      var btn = el('button', cls || 'btn btn-outline-primary');
      btn.type = 'button';
      if (iconName) btn.appendChild(icon(iconName));
      btn.appendChild(el('span', '', label));
      if (focusKey) btn.setAttribute('data-focus-key', focusKey);
      btn.disabled = !writes;
      btn.addEventListener('click', handler);
      return btn;
    }
    function iconButton(label, focusKey, handler, iconName) {
      var btn = el('button', 'icon-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', label);
      if (focusKey) btn.setAttribute('data-focus-key', focusKey);
      btn.disabled = !writes;
      btn.appendChild(icon(iconName));
      btn.addEventListener('click', handler);
      return btn;
    }
    function link(label, href, cls, focusKey, iconName) {
      var a = el('a', cls || 'btn btn-outline-primary');
      a.href = href;
      if (iconName) a.appendChild(icon(iconName));
      a.appendChild(el('span', '', label));
      if (focusKey) a.setAttribute('data-focus-key', focusKey);
      return a;
    }
    function person(id) {
      return ((state && state.islanders) || []).filter(
        function (entry) { return entry.id === id; })[0] || null;
    }
    function displayName(entry) {
      return domain.historyDisplayName
        ? domain.historyDisplayName(state, entry)
        : (entry ? entry.name : '');
    }
    function partyFor(entry) {
      return entry && domain.partyForIslander
        ? domain.partyForIslander(state, entry.id) : null;
    }
    function avatar(entry, size, colour) {
      var party = partyFor(entry);
      var background = colour ||
        (party ? identity.partyColour(party)
          : FAMILY_COLOURS[entry && entry.family] || '');
      return identity.createTemplateAvatar(
        doc, entry, size || 'regular', background);
    }
    function partyName(party, personName) {
      return domain.partyDisplayName
        ? domain.partyDisplayName(state, party, personName)
        : (party ? party.name : 'Independent');
    }
    /* Political standing is the islander's recorded outlook
       on the Progressive to Traditional scale. It is never
       inferred from party membership, and a missing or
       unreadable value invents nothing. */
    function standingLabel(entry) {
      if (!entry || !core.ideologyLabel) return '';
      return core.ideologyLabel(entry.ideology) || '';
    }
    /* Under-name identity line: personality type alongside
       political standing, party kept separate after them. */
    function identityMeta(entry, partyText, showMissing) {
      var parts = [entry && entry.type,
        standingLabel(entry) ||
          (showMissing ? 'No outlook set' : ''), partyText];
      return parts.filter(Boolean).join(' · ');
    }
    function pickerLabel(entry) {
      var party = partyFor(entry);
      return displayName(entry) + ' · ' +
        identityMeta(entry, party ? party.name
          : domain.independentDisplayName(entry.name));
    }
    function ideologyBadge(value) {
      var badge = el('span', 'status-chip ideology-badge');
      var clean = core.normaliseIdeology
        ? core.normaliseIdeology(value) : null;
      if (clean === null) {
        badge.textContent = 'No outlook set';
        return badge;
      }
      badge.setAttribute('data-ideology', String(clean));
      badge.textContent = core.ideologyLabel(clean);
      return badge;
    }
    function band(colour) {
      var strip = el('span', 'party-band');
      strip.setAttribute('aria-hidden', 'true');
      if (colour) strip.style.setProperty('--party-colour', colour);
      return strip;
    }
    /* Screen head: kicker, Fraunces title, one consistent back
       button. Intentional navigation focuses the title. */
    function head(kicker, title, backHref, backLabel) {
      var wrap = el('div', 'editor-head people-head');
      var copy = el('div', 'editor-head-copy');
      if (kicker) copy.appendChild(el('p', 'editor-kicker', kicker));
      var heading = el('h1', 'screen-title', title);
      heading.setAttribute('tabindex', '-1');
      heading.setAttribute('data-screen-title', '');
      copy.appendChild(heading);
      wrap.appendChild(copy);
      if (backHref) {
        wrap.appendChild(link(backLabel || 'Back', backHref,
          'back-btn', 'screen-back', 'back'));
      }
      return wrap;
    }
    function field(labelText, control, hint, tooltip) {
      var wrap = el('div', 'editor-field');
      var labelRow = el('div', 'field-label-row');
      var label = el('label', '', labelText);
      if (control.id) label.setAttribute('for', control.id);
      labelRow.appendChild(label);
      if (tooltip) labelRow.appendChild(infoTooltip(
        'About ' + labelText, tooltip));
      wrap.appendChild(labelRow);
      wrap.appendChild(control);
      if (hint) wrap.appendChild(el('small', 'editor-note', hint));
      return wrap;
    }
    /* Accessible info tooltip: 48px target, hover and focus
       open, tap pins, Escape dismisses, clamped inside the
       card by CSS. Two to three sentences, never a paragraph
       that also sits beside it as a hint. */
    function infoTooltip(label, text) {
      tooltipCounter++;
      var id = 'betaInfoTooltip' + tooltipCounter;
      var wrap = el('span', 'info-tooltip-anchor');
      var btn = el('button', 'info-tooltip-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-describedby', id);
      btn.appendChild(icon('info'));
      var tip = el('span', 'info-tooltip', text);
      tip.id = id;
      tip.setAttribute('role', 'tooltip');
      tip.hidden = true;
      var pinned = false;
      function setOpen(open) {
        tip.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
      }
      btn.addEventListener('mouseenter', function () {
        setOpen(true);
      });
      btn.addEventListener('mouseleave', function () {
        if (!pinned) setOpen(false);
      });
      btn.addEventListener('focus', function () { setOpen(true); });
      btn.addEventListener('blur', function () {
        if (!pinned) setOpen(false);
      });
      btn.addEventListener('click', function () {
        pinned = !pinned;
        setOpen(pinned);
      });
      btn.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
          pinned = false;
          setOpen(false);
        }
      });
      wrap.appendChild(btn);
      wrap.appendChild(tip);
      return wrap;
    }
    function draftValue(key, fallback) {
      return ui.drafts && Object.prototype.hasOwnProperty.call(
        ui.drafts, key) ? ui.drafts[key] : fallback;
    }
    function setDraft(key, value) {
      ui.drafts = ui.drafts || {};
      ui.drafts[key] = value;
      setUi(ui);
    }
    function textInput(id, value, focusKey, onChange, maxLength) {
      var input = el('input', 'form-control');
      input.id = id;
      input.type = 'text';
      input.value = value || '';
      if (maxLength) input.maxLength = maxLength;
      input.disabled = !writes;
      input.setAttribute('data-focus-key', focusKey);
      input.addEventListener('input', function () {
        setDraft(focusKey, input.value);
        if (onChange) onChange(input.value, false);
      });
      input.addEventListener('change', function () {
        if (onChange) onChange(input.value, true);
      });
      return input;
    }
    function select(id, focusKey, choices, value, onChange) {
      var node = el('select', 'form-select');
      node.id = id;
      node.disabled = !writes;
      node.setAttribute('data-focus-key', focusKey);
      choices.forEach(function (choice) {
        if (choice.group) {
          var group = el('optgroup');
          group.label = choice.group;
          choice.options.forEach(function (option) {
            var opt = el('option', '', option.label);
            opt.value = option.value;
            opt.selected = String(option.value) === String(value);
            if (option.disabled) opt.disabled = true;
            group.appendChild(opt);
          });
          node.appendChild(group);
          return;
        }
        var opt = el('option', '', choice.label);
        opt.value = choice.value;
        opt.selected = String(choice.value) === String(value);
        if (choice.disabled) opt.disabled = true;
        node.appendChild(opt);
      });
      node.value = value === null || value === undefined
        ? '' : String(value);
      node.addEventListener('change', function () {
        onChange(node.value);
      });
      return node;
    }
    /* One horizontal row of equal segments at every width. */
    function segmented(label, choices, value, focusPrefix, onChange) {
      var wrap = el('div', 'segmented');
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', label);
      choices.forEach(function (choice) {
        var btn = button(choice.label, 'segmented-btn',
          focusPrefix + '-' + choice.value,
          function () { onChange(choice.value); });
        btn.setAttribute('aria-pressed',
          String(String(value) === String(choice.value)));
        wrap.appendChild(btn);
      });
      return wrap;
    }
    /* The one inline confirmation shell. Destructive and
       vacating actions state the consequence, then ask once
       more here instead of a native dialog. */
    function confirmBox(key, text, confirmLabel, onConfirm,
        cancelFocusKey) {
      if (ui.confirm !== key) return null;
      var box = el('div', 'confirm-box beta-dialog');
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', confirmLabel);
      box.appendChild(el('p', 'confirm-copy', text));
      var actions = el('div', 'editor-actions confirm-actions');
      actions.appendChild(button(confirmLabel, 'btn btn-danger',
        'confirm-' + key, function () {
          ui.confirm = '';
          setUi(ui);
          onConfirm();
        }));
      actions.appendChild(button('Cancel',
        'btn btn-outline-primary', 'cancel-' + key, function () {
          ui.confirm = '';
          setUi(ui);
          rerender(cancelFocusKey || ('cancel-' + key));
        }));
      box.appendChild(actions);
      return box;
    }
    function askConfirm(key, focusKey) {
      ui.confirm = key;
      setUi(ui);
      rerender(focusKey || ('confirm-' + key));
    }
    /* Run a domain transition: error stays on screen, success
       persists through the save guard and rerenders in place. */
    function act(result, focusKey) {
      if (result && result.error) {
        ui.error = result.error;
        setUi(ui);
        rerender(focusKey);
        return false;
      }
      ui.error = '';
      setUi(ui);
      persist(focusKey);
      return true;
    }
    function errorNode() {
      return ui.error
        ? el('p', 'editor-error', ui.error) : null;
    }
    function emptyNote(text) {
      return el('p', 'empty-note', text);
    }

    return {
      el: el, icon: icon, button: button, iconButton: iconButton,
      link: link, person: person, displayName: displayName,
      partyFor: partyFor, avatar: avatar, partyName: partyName,
      pickerLabel: pickerLabel, ideologyBadge: ideologyBadge,
      standingLabel: standingLabel, identityMeta: identityMeta,
      band: band, head: head, field: field,
      infoTooltip: infoTooltip, draftValue: draftValue,
      setDraft: setDraft, textInput: textInput, select: select,
      segmented: segmented, confirmBox: confirmBox,
      askConfirm: askConfirm, act: act, errorNode: errorNode,
      emptyNote: emptyNote, writes: writes, ui: ui,
      rerender: rerender, persist: persist, setUi: setUi,
      formatDate: formatDate
    };
  }

  return {
    FAMILY_COLOURS: FAMILY_COLOURS,
    formatDate: formatDate,
    createHelpers: createHelpers
  };
});
