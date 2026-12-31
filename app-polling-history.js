/* The Political Dream: Polling history page, graphs, lean cards and final result.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['polling-history'] = 182;
  /* Polling history page, formatted like a polling aggregator:
     headline latest figures first, then a trend chart for one
     selected vote, then a compact table of saved polls. Detail
     lives in the chart data table, not in slabs of text. */
  function pollHistoryGroups(chronological) {
    var groups = {};
    var order = [];
    chronological.forEach(function (poll) {
      var key = poll.kind + ':' + poll.itemId;
      if (!groups[key]) {
        groups[key] = {
          key: key, kind: poll.kind, itemId: poll.itemId,
          itemName: poll.itemName, polls: []
        };
        order.push(key);
      }
      groups[key].itemName = poll.itemName;
      groups[key].convertedFromSeats = poll.convertedFromSeats === true;
      /* Renamed items show their current name; deleted items keep
         the snapshot name from their latest poll. Grouping is by
         kind and item id, so same-name elections stay separate. */
      var currentElection = poll.kind === 'referendum' ? null : electionById(poll.itemId);
      var currentReferendum = poll.kind === 'referendum'
        ? state.referendums.filter(function (ref) { return ref.id === poll.itemId; })[0]
        : null;
      if (currentElection) groups[key].itemName = currentElection.name;
      if (currentReferendum) groups[key].itemName = currentReferendum.question;
      groups[key].itemDeleted = !currentElection && !currentReferendum;
      groups[key].polls.push(poll);
    });
    return order.map(function (key) { return groups[key]; }).sort(function (a, b) {
      return b.polls[b.polls.length - 1].conductedAt -
        a.polls[a.polls.length - 1].conductedAt;
    });
  }

  function pollRowColour(row) {
    return pollRowIsIndependent(row)
      ? independentColourForRecord(row,
          pollIndependentCandidateId(row), row.colour)
      : row.colour;
  }

  function pollPartyLogo(row) {
    var party = row.partyId ? partyById(row.partyId) : null;
    var logoId = Number.isInteger(row.logoId) ? row.logoId
      : (party ? party.logoId : defaultPartyLogoId(row.partyKey || row.partyName));
    var colour = pollRowIsIndependent(row)
      ? independentColourForRecord(row,
          pollIndependentCandidateId(row), row.colour)
      : row.colour;
    return createPartyLogo(colour, logoId, 'small');
  }

  function pollChangeChip(currentShare, previousShare, options) {
    var chip = document.createElement('span');
    chip.className = 'polling-change-chip';
    if (previousShare === null || previousShare === undefined) {
      chip.classList.add('is-new');
      chip.textContent = options && options.newLabel ? options.newLabel : 'First poll';
      return chip;
    }
    var delta = currentShare - previousShare;
    var iconName = Math.abs(delta) < 0.05 ? 'steady' : (delta > 0 ? 'trend-up' : 'trend-down');
    chip.classList.add(delta > 0.05 ? 'is-up' : (delta < -0.05 ? 'is-down' : 'is-steady'));
    chip.appendChild(svgIcon(iconName, 'polling-change-icon'));
    var text = document.createElement('span');
    text.textContent = Math.abs(delta) < 0.05
      ? 'Steady'
      : (delta > 0 ? '+' : '-') + formatPollPoints(delta).replace(' points', '').replace(' point', '') + ' pts';
    chip.appendChild(text);
    var comparison = options && options.comparison
      ? options.comparison : 'the previous recorded poll';
    chip.setAttribute('aria-label', Math.abs(delta) < 0.05
      ? 'Unchanged since ' + comparison
      : (delta > 0 ? 'Up ' : 'Down ') + formatPollPoints(delta) +
        ' since ' + comparison);
    return chip;
  }

  function formatPollDateShort(ts) {
    return new Date(ts).toLocaleDateString('en-AU', {
      day: 'numeric', month: 'short'
    });
  }

  /* Series for one polled item: one line per party, or Yes and
     No for a referendum. Points carry the poll index so parties
     missing from a poll simply have no dot there. */
  function pollSeriesForGroup(group, field) {
    if (group.kind === 'referendum') {
      return [
        {
          key: 'yes', name: 'Yes', colour: '#0b6e00', logoRow: null,
          points: group.polls.map(function (poll, index) {
            return { index: index, share: poll.yesShare, poll: poll };
          })
        },
        {
          key: 'no', name: 'No', colour: '#b3261e', logoRow: null,
          points: group.polls.map(function (poll, index) {
            return { index: index, share: poll.noShare, poll: poll };
          })
        }
      ];
    }
    var shareField = field || 'partyShares';
    var keys = [];
    group.polls.forEach(function (poll) {
      (poll[shareField] || []).forEach(function (row) {
        if (keys.indexOf(row.partyKey) === -1) keys.push(row.partyKey);
      });
    });
    return keys.map(function (partyKey) {
      var latestRow = null;
      var latestPoll = null;
      var points = [];
      group.polls.forEach(function (poll, index) {
        var row = null;
        (poll[shareField] || []).forEach(function (candidate) {
          if (candidate.partyKey === partyKey) row = candidate;
        });
        if (!row) return;
        latestRow = row;
        latestPoll = poll;
        points.push({
          index: index, share: row.share, poll: poll, row: row,
          name: pollPartyDisplayName(row, poll),
          colour: pollRowColour(row),
          pairKeys: (poll[shareField] || []).map(function (entry) {
            return entry.partyKey;
          }).sort()
        });
      });
      return {
        key: partyKey,
        name: latestRow
          ? pollPartyDisplayName(latestRow, latestPoll) : partyKey,
        colour: latestRow
          ? (pollRowIsIndependent(latestRow)
              ? independentColourForRecord(latestRow,
                  pollIndependentCandidateId(latestRow), latestRow.colour)
              : latestRow.colour)
          : DEFAULT_PARTY_COLOURS[0],
        logoRow: latestRow,
        inLatestPoll: !!latestPoll && latestPoll === group.polls
          .filter(function (poll) {
            return (poll[shareField] || []).length > 0;
          }).pop(),
        points: points
      };
    }).sort(function (a, b) {
      var aLatest = a.points[a.points.length - 1];
      var bLatest = b.points[b.points.length - 1];
      return (bLatest ? bLatest.share : 0) - (aLatest ? aLatest.share : 0);
    });
  }

  function pollTrendChart(group, series, options) {
    var shareKind = options && options.shareKind ? options.shareKind : 'first-preference';
    var ns = 'http://www.w3.org/2000/svg';
    var width = 560, height = 220;
    var left = 34, top = 14, bottom = 32;
    /* Reserve enough room on the right for the longest end label
       at its actual position. Label text is 13px bold in the body
       font, which is wider on some systems than others, so the
       per-character widths below are deliberately generous: a
       five-character label such as 20.8% needs about 44 units,
       plus the 9-unit gap from its dot and 6 units of padding.
       Short labels keep the standard 48-unit reserve, so the plot
       only narrows when a long label would otherwise clip. A
       party absent from the latest poll labels its last recorded
       point, which can sit close to the right edge when there are
       many polls, so its position counts too. */
    function endLabelWidth(text) {
      var labelWidth = 0;
      text.split('').forEach(function (character) {
        labelWidth += character === '%' ? 13.2
          : (character === '.' ? 4.6
            : (character === ' ' ? 4.5 : 8.6));
      });
      return labelWidth;
    }
    var count = group.polls.length;
    var right = 48;
    for (var reservePass = 0; reservePass < 6; reservePass++) {
      var candidatePlotW = width - left - right;
      var worstOverflow = 0;
      var worstFactor = 1;
      series.forEach(function (line) {
        var latest = line.points[line.points.length - 1];
        if (!latest) return;
        var fraction = count === 1 ? 0.5 : latest.index / (count - 1);
        var labelText = line.inLatestPoll === false
          ? formatPollDateShort(latest.poll.conductedAt)
          : formatPollShare(latest.share);
        var labelRight = left + candidatePlotW * fraction + 9 +
          endLabelWidth(labelText) + 6;
        if (labelRight - width > worstOverflow) {
          worstOverflow = labelRight - width;
          worstFactor = Math.max(fraction, 0.25);
        }
      });
      if (worstOverflow <= 0) break;
      right += Math.ceil(worstOverflow / worstFactor);
    }
    var plotW = width - left - right;
    var plotH = height - top - bottom;
    var maxShare = 20;
    series.forEach(function (line) {
      line.points.forEach(function (point) {
        if (point.share > maxShare) maxShare = point.share;
      });
    });
    maxShare = Math.min(100, Math.ceil(maxShare / 10) * 10);
    function xFor(index) {
      return count === 1 ? left + plotW / 2 : left + plotW * index / (count - 1);
    }
    function yFor(share) {
      return top + plotH * (1 - share / maxShare);
    }
    function el(tag, attrs, parent, text) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      if (text !== undefined) node.textContent = text;
      if (parent) parent.appendChild(node);
      return node;
    }
    var svg = el('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      'class': 'polling-trend-chart',
      role: 'img',
      'aria-label': (shareKind === 'two-candidate-preferred' ? 'Two-candidate-preferred trend chart for ' : 'Trend chart for ') + group.itemName + '. ' + series.map(function (line) {
        var latest = line.points[line.points.length - 1];
        return line.name + (line.inLatestPoll === false
          ? ' last recorded ' : ' latest ') +
          (latest ? formatPollShare(latest.share) : 'no polls') +
          (line.inLatestPoll === false
            ? ' on ' + formatPollDateShort(latest.poll.conductedAt) +
              (shareKind === 'two-candidate-preferred'
                ? ', not in latest final two' : ', not in latest poll')
            : '');
      }).join(', ') + '. Full figures are in the chart data table.'
    });
    var tickStep = maxShare <= 60 ? 10 : 20;
    for (var value = 0; value <= maxShare; value += tickStep) {
      var y = yFor(value);
      el('line', {
        x1: left, x2: left + plotW, y1: y, y2: y,
        'class': value === 0 ? 'polling-chart-axis' : 'polling-chart-grid'
      }, svg);
      el('text', {
        x: left - 8, y: y + 4, 'text-anchor': 'end', 'class': 'polling-chart-label'
      }, svg, value + '%');
    }
    var labelIndexes = count === 1 ? [0]
      : (count === 2 ? [0, 1] : [0, Math.floor((count - 1) / 2), count - 1]);
    labelIndexes.forEach(function (index) {
      el('text', {
        x: xFor(index), y: height - 12,
        'text-anchor': index === 0 && count > 1 ? 'start'
          : (index === count - 1 && count > 1 ? 'end' : 'middle'),
        'class': 'polling-chart-label'
      }, svg, formatPollDateShort(group.polls[index].conductedAt));
    });
    var pointButtons = [];
    series.forEach(function (line) {
      /* Join only neighbouring polls. A party absent from a poll
         has no point there, and the line must not imply a share
         across the gap. Each segment and dot keeps the colour
         recorded in its own poll snapshot. */
      var segment = [];
      function drawSegment() {
        if (segment.length < 2) return;
        setChartColourVars(el('polyline', {
          points: segment.map(function (point) {
            return xFor(point.index) + ',' + yFor(point.share);
          }).join(' '),
          fill: 'none', 'stroke-width': 2.5,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round',
          'class': 'polling-chart-line', 'data-party': line.name
        }, svg), segment[0].colour || line.colour);
      }
      line.points.forEach(function (point) {
        if (segment.length &&
            point.index !== segment[segment.length - 1].index + 1) {
          drawSegment();
          segment = [];
        }
        segment.push(point);
      });
      drawSegment();
      line.points.forEach(function (point) {
        var dot = setChartColourVars(el('circle', {
          cx: xFor(point.index), cy: yFor(point.share), r: 4,
          'class': 'polling-chart-dot',
          'data-party': point.name || line.name
        }, svg), point.colour || line.colour);
        el('title', {}, dot, (point.name || line.name) + ': ' +
          formatPollShareExact(point.share) + ' on ' +
          formatPollDateShort(point.poll.conductedAt));
        pointButtons.push({
          line: line, point: point,
          x: xFor(point.index), y: yFor(point.share)
        });
      });
    });
    /* End labels stack apart when parties tie or sit close, so
       every latest share stays readable beside its dot. */
    var endLabels = series.map(function (line) {
      var latest = line.points[line.points.length - 1];
      return latest ? {
        name: line.name, colour: latest.colour || line.colour, share: latest.share,
        historical: line.inLatestPoll === false,
        text: line.inLatestPoll === false
          ? formatPollDateShort(latest.poll.conductedAt)
          : formatPollShare(latest.share),
        x: xFor(latest.index) + 9, y: yFor(latest.share) + 4
      } : null;
    }).filter(function (label) { return !!label; })
      .sort(function (a, b) { return a.y - b.y; });
    var minGap = 16;
    endLabels.forEach(function (label, index) {
      label.y = Math.max(top + 10, label.y);
      if (index > 0 && label.y - endLabels[index - 1].y < minGap) {
        label.y = endLabels[index - 1].y + minGap;
      }
    });
    for (var labelIndex = endLabels.length - 1; labelIndex >= 0; labelIndex--) {
      var maxY = top + plotH + 4;
      if (endLabels[labelIndex].y > maxY) endLabels[labelIndex].y = maxY;
      if (labelIndex > 0 &&
          endLabels[labelIndex].y - endLabels[labelIndex - 1].y < minGap) {
        endLabels[labelIndex - 1].y = endLabels[labelIndex].y - minGap;
      }
    }
    endLabels.forEach(function (label) {
      setChartColourVars(el('text', {
        x: label.x, y: label.y,
        'class': 'polling-chart-endlabel' +
          (label.historical ? ' is-historical' : ''),
        'data-party': label.name
      }, svg, label.text), label.colour);
    });

    /* Hover, tap and keyboard focus on a point show its exact
       recorded share. Transparent 44px buttons sit over the SVG
       dots, so every point, including a removed party's early
       points, is reachable without cluttering the chart. */
    var wrap = document.createElement('div');
    wrap.className = 'polling-trend-chart-wrap';
    wrap.appendChild(svg);
    var tooltip = document.createElement('div');
    tooltip.className = 'polling-point-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    wrap.appendChild(tooltip);
    var pinnedButton = null;
    var activeButton = null;
    var focusedButton = null;
    function pointLabel(entry) {
      var point = entry.point;
      var label = point.name || entry.line.name;
      if (point.row && point.row.candidateName &&
          !pollRowIsIndependent(point.row)) {
        label += ' (' + point.row.candidateName + ')';
      }
      return label;
    }
    function pointDetail(entry) {
      var poll = entry.point.poll;
      return pointLabel(entry) + ': ' +
        formatPollShareExact(entry.point.share) +
        (shareKind === 'two-candidate-preferred'
          ? ' two-candidate-preferred' : '') + ', ' +
        formatPollDateTime(poll.conductedAt) + ', sample ' +
        poll.sampleSize + ' of ' + poll.electorateSize +
        ' islanders (' + poll.percent + '% polled), ' +
        poll.itemName + '.';
    }
    function hideTooltip() {
      tooltip.hidden = true;
      pinnedButton = null;
      activeButton = null;
      wrap.querySelectorAll('.polling-chart-point-btn.is-active')
        .forEach(function (button) { button.classList.remove('is-active'); });
    }
    function showTooltip(button, entry) {
      wrap.querySelectorAll('.polling-chart-point-btn.is-active')
        .forEach(function (other) { other.classList.remove('is-active'); });
      button.classList.add('is-active');
      activeButton = button;
      tooltip.textContent = '';
      var heading = document.createElement('strong');
      heading.className = 'polling-point-tooltip-heading';
      heading.textContent = pointLabel(entry) + ' · ' +
        formatPollShareExact(entry.point.share) +
        (shareKind === 'two-candidate-preferred' ? ' 2PP' : '');
      tooltip.appendChild(heading);
      var meta = document.createElement('span');
      meta.className = 'polling-point-tooltip-meta';
      meta.textContent = formatPollDateTime(entry.point.poll.conductedAt) +
        ' · Sample ' + entry.point.poll.sampleSize + ' of ' +
        entry.point.poll.electorateSize + ' islanders (' +
        entry.point.poll.percent + '% polled)';
      tooltip.appendChild(meta);
      var item = document.createElement('span');
      item.className = 'polling-point-tooltip-meta';
      item.textContent = entry.point.poll.itemName;
      tooltip.appendChild(item);
      tooltip.hidden = false;
      /* Keep the tooltip inside the chart card, and therefore
         inside the viewport, at phone and desktop widths. */
      var wrapWidth = wrap.clientWidth || width;
      var wrapHeight = wrap.clientHeight || height;
      var tipWidth = tooltip.offsetWidth || 220;
      var tipHeight = tooltip.offsetHeight || 84;
      var pointX = entry.x / width * wrapWidth;
      var pointY = entry.y / height * wrapHeight;
      var left = Math.max(8, Math.min(pointX - tipWidth / 2,
        wrapWidth - tipWidth - 8));
      var top = pointY - tipHeight - 14;
      if (top < 8) top = Math.min(pointY + 14,
        Math.max(8, wrapHeight - tipHeight - 8));
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
    }
    pointButtons.forEach(function (entry) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'polling-chart-point-btn';
      button.dataset.party = entry.point.name || entry.line.name;
      button.style.left = (entry.x / width * 100) + '%';
      button.style.top = (entry.y / height * 100) + '%';
      setChartColourVars(button, entry.point.colour || entry.line.colour);
      button.setAttribute('aria-label', pointDetail(entry));
      button.addEventListener('mouseenter', function () {
        /* Keyboard focus wins over a parked mouse when focusing
           scrolls the chart under the pointer. */
        if (focusedButton && focusedButton !== button) return;
        showTooltip(button, entry);
      });
      button.addEventListener('mouseleave', function () {
        if (activeButton === button && pinnedButton !== button &&
            document.activeElement !== button) hideTooltip();
      });
      button.addEventListener('focus', function () {
        focusedButton = button;
        showTooltip(button, entry);
      });
      button.addEventListener('blur', function () {
        if (focusedButton === button) focusedButton = null;
        if (activeButton === button && pinnedButton !== button) hideTooltip();
      });
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        if (pinnedButton === button && !tooltip.hidden) {
          hideTooltip();
        } else {
          pinnedButton = button;
          showTooltip(button, entry);
        }
      });
      button.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
          hideTooltip();
          button.blur();
        }
      });
      wrap.appendChild(button);
    });
    wrap.addEventListener('click', function () { hideTooltip(); });
    document.addEventListener('click', function (event) {
      if (!wrap.isConnected) return;
      if (!wrap.contains(event.target)) hideTooltip();
    });
    return wrap;
  }

  function pollFirstPreferenceLeader(poll) {
    var best = null;
    (poll.partyShares || []).forEach(function (row) {
      if (!best || row.share > best.share) best = row;
    });
    return best;
  }

  function pollProjectedWinnerLabel(poll) {
    if (poll.projectedWinnerPartyName &&
        poll.projectedWinnerPartyName !== 'Independent') {
      return poll.projectedWinnerPartyName;
    }
    if (poll.projectedWinnerName) {
      return 'Independent (' + poll.projectedWinnerName + ')';
    }
    return poll.projectedWinnerPartyName || '';
  }

  function pollLeadingText(poll) {
    if (poll.kind === 'referendum') {
      if (poll.yesShare === poll.noShare) return 'Tied ' + formatPollShare(poll.yesShare);
      return 'Projected outcome: ' +
        (poll.yesShare > poll.noShare ? 'Yes ' : 'No ') +
        formatPollShare(Math.max(poll.yesShare, poll.noShare));
    }
    if (poll.kind === 'cabinet' && !poll.projectedWinnerId) {
      /* A converted seat poll snapshot has no projected
         President, so name only its first-preference leader. */
      var best = pollFirstPreferenceLeader(poll);
      return best
        ? 'First-preference leader: ' + pollPartyDisplayName(best, poll)
        : 'No projection';
    }
    var projected = pollProjectedWinnerLabel(poll);
    return projected ? 'Projected winner: ' + projected : 'Too close to call';
  }


  function pollSavedTime(ts) {
    return new Date(ts).toLocaleTimeString('en-AU', {
      hour: 'numeric', minute: '2-digit'
    });
  }
  function pollSavedDay(ts) {
    return new Date(ts).toLocaleDateString('en-AU', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
  }
  /* Saved polls sit inside one selected vote, so each row only
     carries what the chart points cannot: the sample share and
     the projected winner or outcome. The first-preference leader
     is a small second line only when it differs. */
  function pollSavedOutcome(poll) {
    if (poll.kind === 'referendum') {
      return { label: pollLeadingText(poll), logoRow: null,
        colour: poll.yesShare > poll.noShare ? '#0b6e00'
          : (poll.noShare > poll.yesShare ? '#c0392b' : '#8a8f98'),
        detail: '' };
    }
    var leader = pollFirstPreferenceLeader(poll);
    var projected = pollProjectedWinnerLabel(poll);
    var winnerRow = null;
    (poll.candidates || []).forEach(function (row) {
      if (poll.projectedWinnerId && row.candidateId === poll.projectedWinnerId) winnerRow = row;
    });
    if (!winnerRow && projected) {
      (poll.partyShares || []).forEach(function (row) {
        if (pollPartyDisplayName(row, poll) === projected) winnerRow = row;
      });
    }
    var detail = '';
    if (projected && leader &&
        pollPartyDisplayName(leader, poll) !== projected) {
      detail = 'First preferences: ' + pollPartyDisplayName(leader, poll) +
        ' ' + formatPollShare(leader.share);
    }
    return { label: pollLeadingText(poll),
      logoRow: winnerRow || leader, colour: null, detail: detail };
  }

  /* The graph and lean cards show first preferences. The
     projected winner comes from the preferential count, so it
     can differ from the party leading first preferences. */
  function pollProjectionNote(poll, groupKind) {
    if (groupKind === 'referendum' || poll.kind === 'referendum') {
      return 'Lines show Yes and No shares. The projected outcome is the side with more sampled votes.';
    }
    var leader = pollFirstPreferenceLeader(poll);
    var projected = pollProjectedWinnerLabel(poll);
    var note = 'Lines show first preferences. The projected winner is decided after preferences are distributed.';
    if (leader && projected &&
        pollPartyDisplayName(leader, poll) !== projected) {
      note += ' ' + pollPartyDisplayName(leader, poll) +
        ' leads first preferences, but the latest projected winner is ' +
        projected + '.';
    } else if (projected) {
      note += ' Latest projected winner: ' + projected + '.';
    }
    return note;
  }

  /* Final result for a counted vote with saved polls. This reads
     the locked election slots or formation snapshots, never the
     current Manage parties record, so later party edits do not
     rewrite the outcome being compared with the polls. A deleted
     vote has no current result record, so nothing is invented
     from its poll snapshots. */
  function pollFinalCandidateName(group, election, candidateId) {
    if (candidateId && candidateId === election.winnerId &&
        election.winnerName) return election.winnerName;
    var person = islanderById(candidateId);
    if (person) return displayName(person);
    var recorded = recordedCandidateName(election, candidateId);
    if (recorded) return recorded;
    var found = '';
    (group.polls || []).forEach(function (poll) {
      (poll.candidates || []).concat(poll.partyShares || [],
        poll.tcpShares || []).forEach(function (row) {
        if (row.candidateId === candidateId && row.candidateName) {
          found = row.candidateName;
        }
      });
    });
    return found || 'Former candidate';
  }

  function pollFinalCandidateLabel(group, election, candidateId) {
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === candidateId) slot = entry;
    });
    var name = pollFinalCandidateName(group, election, candidateId);
    var partyName = slotPartyDisplayName(slot, name);
    return {
      name: name,
      partyName: partyName,
      label: partyName.indexOf('Independent (') === 0
        ? partyName : name + ' (' + partyName + ')',
      slot: slot
    };
  }

  function pollFinalColour(record, candidateId) {
    var colour = record ? partyColour(record)
      : DEFAULT_PARTY_COLOURS[0];
    var independent = record && (record.isIndependent ||
      isIndependentSlot(record) ||
      (!record.partyId && !record.deletedPartyId &&
        (!record.name || record.name === 'Independent')));
    return independent
      ? independentColourForRecord(record, candidateId, colour) : colour;
  }

  function pollFinalLogoRow(candidate, fallbackColour) {
    var slot = candidate && candidate.slot;
    var logoRow = {
      partyKey: slot ? governmentPartyKey(slot) : '',
      partyId: slot ? (slot.partyId || slot.deletedPartyId || '') : '',
      partyName: isIndependentSlot(slot) ? 'Independent'
        : (slot && slot.name ? slot.name : 'Independent'),
      candidateId: slot ? slot.leaderId : '',
      candidateName: candidate ? candidate.name : '',
      isIndependent: !slot || isIndependentSlot(slot),
      colour: slot ? pollFinalColour(slot, slot.leaderId)
        : (fallbackColour || DEFAULT_PARTY_COLOURS[0]),
      logoId: slot && Number.isInteger(slot.logoId) ? slot.logoId : null
    };
    if (slot && typeof slot.independentIdentityAuto === 'boolean') {
      logoRow.independentIdentityAuto = slot.independentIdentityAuto;
    }
    return logoRow;
  }

  function pollFinalResultForGroup(group) {
    if (!group || group.itemDeleted) return null;
    if (group.kind === 'referendum') {
      var ref = state.referendums.filter(function (entry) {
        return entry.id === group.itemId;
      })[0];
      if (!ref || !ref.countedAt || !ref.result) return null;
      var yes = Number(ref.result.yes) || 0;
      var no = Number(ref.result.no) || 0;
      var total = yes + no;
      return {
        outcomeLabel: 'Outcome',
        outcome: yes > no ? 'Passed' : 'Did not pass',
        detail: 'Yes ' + yes + (yes === 1 ? ' vote' : ' votes') +
          ' (' + formatPollShare(pollShareValue(yes, total)) + ') · No ' +
          no + (no === 1 ? ' vote' : ' votes') + ' (' +
          formatPollShare(pollShareValue(no, total)) + ')' +
          (yes === no ? '. Yes needed more than 50% to pass.' : '.'),
        countedAt: ref.countedAt,
        colour: yes > no ? '#0b6e00' : '#b3261e',
        logoRow: null
      };
    }

    var election = electionById(group.itemId);
    if (!election || !election.countedAt) return null;

    if (isConvertedCountedElection(election) && !election.countResult) {
      var formation = election.formation;
      var presidentName = formation && formation.presidentName
        ? formation.presidentName : (election.winnerName || '');
      var presidentParty = null;
      if (formation) {
        (formation.governingParties || []).forEach(function (party) {
          if (party.key === formation.presidentPartyKey) {
            presidentParty = party;
          }
        });
      }
      var presidentSlot = presidentSlotOf(election);
      var partyName = presidentParty
        ? partyDisplayName(presidentParty, presidentName)
        : slotPartyDisplayName(presidentSlot, presidentName);
      var governingNames = formation
        ? (formation.governingParties || []).map(function (party) {
            return partyDisplayName(party,
              party.key === formation.presidentPartyKey
                ? presidentName : (party.candidateName || ''));
          }) : [];
      var convertedDetail = 'Converted from a seat election, so there was no single presidential vote.';
      if (governingNames.length) {
        convertedDetail = joinNames(governingNames) +
          (governingNames.length === 1 ? ' formed' : ' formed') +
          ' government. ' + convertedDetail;
      }
      return {
        outcomeLabel: leaderTitleOf(election),
        outcome: presidentName
          ? (partyName.indexOf('Independent (') === 0
              ? partyName : presidentName + ' (' + partyName + ')')
          : leaderTitleOf(election) + ' to be appointed',
        detail: convertedDetail,
        countedAt: election.countedAt,
        colour: presidentParty
          ? pollFinalColour(presidentParty, election.winnerId)
          : (presidentSlot
              ? pollFinalColour(presidentSlot, election.winnerId)
              : DEFAULT_PARTY_COLOURS[0]),
        logoRow: presidentParty ? {
          partyKey: presidentParty.key,
          partyId: presidentParty.partyId || '',
          partyName: presidentParty.name || 'Independent',
          candidateId: election.winnerId || '',
          candidateName: presidentName,
          isIndependent: !!presidentParty.isIndependent,
          colour: pollFinalColour(presidentParty, election.winnerId),
          logoId: Number.isInteger(presidentParty.logoId)
            ? presidentParty.logoId : null,
          independentIdentityAuto:
            typeof presidentParty.independentIdentityAuto === 'boolean'
              ? presidentParty.independentIdentityAuto : undefined
        } : pollFinalLogoRow({
          name: presidentName, slot: presidentSlot
        })
      };
    }

    if (!election.countResult || !election.winnerName) return null;
    var candidateIds = getCandidateIds(election);
    var ballots = electionBallots(election);
    var result = resultWithTcp(election.countResult, ballots, candidateIds);
    var winner = pollFinalCandidateLabel(group, election, result.winner);
    var detail = '';
    if (result.tcp && Array.isArray(result.tcp.candidates) &&
        result.tcp.candidates.length === 2) {
      var runnerId = result.tcp.candidates[0] === result.winner
        ? result.tcp.candidates[1] : result.tcp.candidates[0];
      var runner = pollFinalCandidateLabel(group, election, runnerId);
      var winnerVotes = Number(result.tcp.counts[result.winner]) || 0;
      var runnerVotes = Number(result.tcp.counts[runnerId]) || 0;
      var tcpTotal = winnerVotes + runnerVotes;
      detail = 'Two-candidate preferred: ' + winner.label + ' ' +
        formatPollShare(pollShareValue(winnerVotes, tcpTotal)) + ' (' +
        winnerVotes + (winnerVotes === 1 ? ' vote' : ' votes') + ') to ' +
        runner.label + ' ' +
        formatPollShare(pollShareValue(runnerVotes, tcpTotal)) + ' (' +
        runnerVotes + (runnerVotes === 1 ? ' vote' : ' votes') + ').';
    } else {
      var firstCounts = result.rounds && result.rounds[0]
        ? (result.rounds[0].counts || {}) : {};
      var firstVotes = Number(firstCounts[result.winner]) || 0;
      detail = 'First preferences: ' + firstVotes +
        (firstVotes === 1 ? ' vote' : ' votes') + ' (' +
        formatPollShare(pollShareValue(firstVotes, Number(result.formal) || 0)) +
        ' of formal votes).';
    }
    if (election.resultStale) {
      detail += ' Votes have changed since this result was counted.';
    }
    return {
      outcomeLabel: election.kind === 'cabinet'
        ? leaderTitleOf(election) : 'Winner',
      outcome: winner.label,
      detail: detail,
      countedAt: election.countedAt,
      colour: winner.slot
        ? pollFinalColour(winner.slot, result.winner)
        : DEFAULT_PARTY_COLOURS[0],
      logoRow: pollFinalLogoRow(winner)
    };
  }

  function pollFinalResultSection(group) {
    var finalResult = pollFinalResultForGroup(group);
    if (!finalResult) return null;
    var section = document.createElement('section');
    section.id = 'pollingFinalResultSection';
    section.className = 'polling-final-result-card';
    section.setAttribute('aria-labelledby',
      'pollingFinalResultTitle');
    setChartColourVars(section, finalResult.colour);
    var titleRow = document.createElement('div');
    titleRow.className = 'polling-final-result-title-row';
    var title = document.createElement('h3');
    title.id = 'pollingFinalResultTitle';
    title.className = 'polling-summary-title polling-final-result-title';
    title.textContent = 'Final result';
    titleRow.appendChild(title);
    /* The whole card opens the counted result. The visible
       button carries the keyboard and screen-reader action, and
       its stretched hit area covers the card for pointer and
       touch users. Recheck the record on activation so a result
       cleared or deleted after rendering cannot be opened. */
    var openResults = document.createElement('button');
    openResults.type = 'button';
    openResults.className = 'polling-final-result-open';
    openResults.setAttribute('aria-label',
      (group.kind === 'referendum'
        ? 'View referendum result for '
        : 'View election results for ') + group.itemName);
    var openLabel = document.createElement('span');
    openLabel.textContent = group.kind === 'referendum'
      ? 'View result' : 'View results';
    openResults.appendChild(openLabel);
    openResults.appendChild(svgIcon('back',
      'icon-flip polling-final-result-chevron'));
    function openFinalResult() {
      if (!pollFinalResultForGroup(group)) {
        renderPollingHistory();
        return;
      }
      if (group.kind === 'referendum') {
        showReferendumPage(group.itemId, 'polling');
      } else {
        showResultsPage(group.itemId, 'polling');
      }
    }
    openResults.addEventListener('click', openFinalResult);
    section.addEventListener('click', function (event) {
      if (!openResults.contains(event.target)) openFinalResult();
    });
    titleRow.appendChild(openResults);
    section.appendChild(titleRow);
    var body = document.createElement('div');
    body.className = 'polling-final-result-body';
    if (finalResult.logoRow) {
      /* Direct locked-snapshot logo: pollPartyLogo can fall back
         to the current party record when a snapshot has no logo. */
      body.appendChild(createPartyLogo(finalResult.logoRow.colour,
        finalResult.logoRow.logoId, 'small'));
    } else {
      var dot = document.createElement('span');
      dot.className = 'polling-final-result-dot';
      setChartColourVars(dot, finalResult.colour);
      dot.setAttribute('aria-hidden', 'true');
      body.appendChild(dot);
    }
    var copy = document.createElement('div');
    copy.className = 'polling-final-result-copy';
    var outcome = document.createElement('p');
    outcome.className = 'polling-final-result-outcome';
    var outcomeLabel = document.createElement('span');
    outcomeLabel.className = 'polling-final-result-label';
    outcomeLabel.textContent = finalResult.outcomeLabel + ': ';
    outcome.appendChild(outcomeLabel);
    outcome.appendChild(document.createTextNode(finalResult.outcome));
    copy.appendChild(outcome);
    var detail = document.createElement('p');
    detail.className = 'polling-final-result-detail';
    detail.textContent = finalResult.detail;
    copy.appendChild(detail);
    var counted = document.createElement('p');
    counted.className = 'polling-final-result-date';
    counted.textContent = 'Counted ' +
      formatPollDateTime(finalResult.countedAt);
    copy.appendChild(counted);
    body.appendChild(copy);
    section.appendChild(body);
    return section;
  }

  /* The main legend is current only. A party absent from the
     latest recorded poll (or latest final two, for 2PP) keeps its
     historical line, but its old share must not sit beside current
     shares as if they were one set adding to 100. Historical
     parties move to a muted last-recorded list with the date, and
     no change chip. For 2PP, a change chip compares only with the
     previous poll where the same two parties made the final two;
     a new pairing is labelled as such instead of implying the
     share moved against a different opponent. */
  function pollChartLegend(series, missingLabel, options) {
    var isTcp = !!(options && options.tcp);
    var wrap = document.createElement('div');
    wrap.className = 'polling-chart-legend-wrap';
    var legend = document.createElement('ul');
    legend.className = 'polling-chart-legend';
    legend.setAttribute('aria-label', isTcp
      ? 'Latest final two' : 'Latest poll');
    var historical = [];
    series.forEach(function (line) {
      if (line.inLatestPoll === false) {
        historical.push(line);
        return;
      }
      var item = document.createElement('li');
      item.className = 'polling-legend-item';
      if (line.logoRow) {
        item.appendChild(pollPartyLogo(line.logoRow));
      } else {
        var swatch = document.createElement('span');
        swatch.className = 'party-swatch polling-legend-swatch';
        setChartColourVars(swatch, line.colour);
        swatch.setAttribute('aria-hidden', 'true');
        item.appendChild(swatch);
      }
      var legendName = document.createElement('span');
      legendName.className = 'polling-legend-name';
      legendName.textContent = line.name;
      legendName.title = line.name;
      item.appendChild(legendName);
      var latestPoint = line.points[line.points.length - 1];
      var previousPoint = null;
      if (latestPoint) {
        for (var i = line.points.length - 2; i >= 0; i--) {
          var candidate = line.points[i];
          if (!isTcp ||
              (candidate.pairKeys && latestPoint.pairKeys &&
                candidate.pairKeys.join('|') ===
                  latestPoint.pairKeys.join('|'))) {
            previousPoint = candidate;
            break;
          }
        }
      }
      var legendShare = document.createElement('span');
      legendShare.className = 'polling-legend-share';
      legendShare.textContent = latestPoint
        ? formatPollShare(latestPoint.share) : '';
      item.appendChild(legendShare);
      item.appendChild(pollChangeChip(
        latestPoint ? latestPoint.share : 0,
        previousPoint ? previousPoint.share : null,
        isTcp ? {
          newLabel: line.points.length > 1
            ? 'New final two' : 'First final two',
          comparison: 'the previous poll with the same final two'
        } : null));
      legend.appendChild(item);
    });
    wrap.appendChild(legend);
    if (historical.length) {
      var history = document.createElement('div');
      history.className = 'polling-legend-history';
      var heading = document.createElement('p');
      heading.className = 'polling-legend-history-heading';
      heading.textContent = isTcp
        ? 'Earlier final-two parties' : 'Earlier in this trend';
      history.appendChild(heading);
      var list = document.createElement('ul');
      list.className = 'polling-legend-history-list';
      historical.forEach(function (line) {
        var latestPoint = line.points[line.points.length - 1];
        var item = document.createElement('li');
        item.className = 'polling-legend-history-item';
        if (line.logoRow) item.appendChild(pollPartyLogo(line.logoRow));
        var text = document.createElement('span');
        text.textContent = line.name + ' last recorded ' +
          (latestPoint ? formatPollShare(latestPoint.share) : '') +
          (latestPoint
            ? ' on ' + formatPollDateShort(latestPoint.poll.conductedAt)
            : '') + ' · ' + (missingLabel ||
              (isTcp ? 'Not in latest final two' : 'Not in latest poll'));
        item.appendChild(text);
        list.appendChild(item);
      });
      history.appendChild(list);
      wrap.appendChild(history);
    }
    return wrap;
  }

  /* Detailed pairings under the 2PP graph. The actual final two
     from the latest recorded 2PP poll comes first, then the
     hypothetical pairings recorded from that same poll's sampled
     ballots. Polls saved before hypothetical pairings were
     recorded show the actual final two and say plainly that the
     other pairings start from the next poll; nothing is derived
     from shares alone. */
  function pollHypotheticalTcpSection(group) {
    var section = document.createElement('section');
    section.className = 'polling-hypothetical-tcp';
    section.setAttribute('aria-label',
      'Hypothetical two-candidate-preferred results');
    var heading = document.createElement('h4');
    heading.className = 'polling-hypothetical-heading';
    heading.textContent = 'Other possible final twos';
    section.appendChild(heading);
    var latestTcpPoll = null;
    var latestHypoPoll = null;
    group.polls.forEach(function (poll) {
      if ((poll.tcpShares || []).length === 2) latestTcpPoll = poll;
      if ((poll.hypotheticalTcp || []).length) latestHypoPoll = poll;
    });
    var detailPoll = latestHypoPoll || latestTcpPoll;
    if (!detailPoll) {
      var none = document.createElement('p');
      none.className = 'field-hint polling-hypothetical-note';
      none.textContent = 'Hypothetical pairings are recorded from the next poll, using the same sampled ballots as the final two.';
      section.appendChild(none);
      return section;
    }
    var meta = document.createElement('p');
    meta.className = 'field-hint polling-hypothetical-note';
    meta.textContent = 'From the poll on ' +
      formatPollDateTime(detailPoll.conductedAt) + ' · Sample ' +
      detailPoll.sampleSize + ' of ' + detailPoll.electorateSize +
      ' islanders. Each pairing adds to 100% before rounding.';
    section.appendChild(meta);
    var cards = document.createElement('div');
    cards.className = 'polling-hypothetical-cards';
    function pairCard(rows, label, pair) {
      var card = document.createElement('article');
      card.className = 'polling-hypothetical-card';
      var cardHead = document.createElement('p');
      cardHead.className = 'polling-hypothetical-card-label';
      cardHead.textContent = label;
      card.appendChild(cardHead);
      var sorted = rows.slice().sort(function (a, b) {
        return b.share - a.share;
      });
      sorted.forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'polling-hypothetical-row';
        line.appendChild(pollPartyLogo(row));
        var name = document.createElement('span');
        name.className = 'polling-hypothetical-name';
        name.textContent = pollPartyDisplayName(row, detailPoll);
        name.title = name.textContent;
        line.appendChild(name);
        var share = document.createElement('span');
        share.className = 'polling-hypothetical-share';
        share.textContent = formatPollShare(row.share);
        line.appendChild(share);
        var bar = document.createElement('span');
        bar.className = 'polling-hypothetical-bar';
        bar.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('span');
        fill.className = 'polling-hypothetical-fill';
        fill.style.width = Math.max(0, Math.min(100, row.share)) + '%';
        setChartColourVars(fill, pollRowColour(row));
        bar.appendChild(fill);
        line.appendChild(bar);
        card.appendChild(line);
      });
      var margin = document.createElement('p');
      margin.className = 'polling-hypothetical-margin';
      var leader = sorted[0];
      var runner = sorted[1];
      if (Math.abs(leader.share - runner.share) < 0.05) {
        margin.textContent = 'Tied ' + formatPollShare(leader.share) +
          ' each.';
      } else {
        margin.textContent = pollPartyDisplayName(leader, detailPoll) +
          ' ahead by ' +
          formatPollPoints(leader.share - runner.share) + '.';
      }
      if (pair && (pair.exhausted || pair.informal)) {
        margin.textContent += ' ' + pair.exhausted +
          ' exhausted, ' + pair.informal + ' informal excluded.';
      }
      card.appendChild(margin);
      return card;
    }
    if ((detailPoll.tcpShares || []).length === 2) {
      cards.appendChild(pairCard(detailPoll.tcpShares,
        'Actual final two', null));
    }
    var hypothetical = detailPoll.hypotheticalTcp || [];
    hypothetical.slice(0, 6).forEach(function (pair) {
      cards.appendChild(pairCard(pair.rows, 'Hypothetical', pair));
    });
    section.appendChild(cards);
    if (!hypothetical.length) {
      var note = document.createElement('p');
      note.className = 'field-hint polling-hypothetical-note';
      note.textContent = 'Other pairings were not recorded for this poll. They are recorded from the next poll, using the same sampled ballots, so no pairing is guessed from these shares.';
      section.appendChild(note);
    } else if (hypothetical.length > 6) {
      var more = document.createElement('p');
      more.className = 'field-hint polling-hypothetical-note';
      more.textContent = 'Showing the six pairings with the strongest combined first preferences. ' +
        hypothetical.length + ' pairings were recorded for this poll.';
      section.appendChild(more);
    }
    return section;
  }


  /* The one party role a lean card names, depending on the
     election: Deputy Leader for a mayoral poll, Leader for a
     Presidential or other single-office poll. New polls snapshot
     that role person, so later role changes do not rewrite the
     card. Older polls recorded only the standing candidate, so
     the role is derived from the election and party as they
     stand, preferring the recorded candidate when they hold
     that role. When the election is gone and its title was
     never recorded, the recorded candidate is labelled plainly
     as Candidate rather than guessing a role. An explicit
     candidate who is not the role person is named separately,
     so the share is never silently attributed to the Leader
     or Deputy Leader. Independents have no party role and get
     no row: their card already names them. */
  function pollLeanRoleInfo(row, poll) {
    if (!row || pollRowIsIndependent(row)) return null;
    var election = poll && poll.kind !== 'referendum'
      ? electionById(poll.itemId) : null;
    var title = (poll && poll.winnerTitle) ||
      (election && election.winnerTitle) ||
      (poll && poll.kind === 'cabinet' ? 'President' : '');
    var mayoral = !!title &&
      normalisedOfficeTitle(title) === 'mayor' &&
      (!poll || poll.kind !== 'cabinet');
    var contextKnown = !!title;
    var candidateId = row.candidateId || '';
    var candidateName = row.candidateName || '';
    function info(id, name, roleLabel, note) {
      return {
        id: id || '', name: name || '', roleLabel: roleLabel,
        note: note || '',
        explicitName: candidateName && candidateId !== (id || '')
          ? candidateName : ''
      };
    }
    if (row.roleKind === 'leader' || row.roleKind === 'deputy') {
      var snapshotPerson = row.roleCandidateId
        ? islanderById(row.roleCandidateId) : null;
      return info(row.roleCandidateId,
        row.roleCandidateName ||
          (snapshotPerson ? displayName(snapshotPerson) : '') ||
          (row.roleCandidateId === candidateId ? candidateName : ''),
        row.roleKind === 'deputy' ? 'Deputy Leader' : 'Leader',
        row.roleFallback ? 'No Deputy Leader yet' : '');
    }
    if (poll && poll.winnerTitle) {
      /* A new-format poll with no role snapshot: the party had
         no Leader, or no Deputy Leader and no Leader to fall
         back to, when it was conducted. */
      return info('', '', mayoral
        ? 'No Deputy Leader yet' : 'No Leader yet', '');
    }
    var slot = null;
    (election && election.parties || []).forEach(function (entry) {
      if ((row.partyId && entry.partyId === row.partyId) ||
          (candidateId && entry.leaderId === candidateId)) slot = entry;
    });
    var party = row.partyId ? partyById(row.partyId) : null;
    var leaderId = slot ? slotPartyLeaderId(slot)
      : (party ? partyLeaderId(party) : '');
    var deputyId = slot ? slotPartyDeputyLeaderId(slot)
      : (party ? partyDeputyLeaderId(party) : '');
    function roleName(id) {
      if (id && id === candidateId && candidateName) return candidateName;
      var person = id ? islanderById(id) : null;
      return person ? displayName(person) : '';
    }
    if (mayoral && deputyId && candidateId === deputyId) {
      return info(deputyId, roleName(deputyId), 'Deputy Leader', '');
    }
    if (leaderId && candidateId === leaderId) {
      return info(leaderId, roleName(leaderId), 'Leader',
        mayoral && !deputyId ? 'No Deputy Leader yet' : '');
    }
    if (mayoral && deputyId) {
      return info(deputyId, roleName(deputyId), 'Deputy Leader', '');
    }
    if (contextKnown && !mayoral && leaderId) {
      return info(leaderId, roleName(leaderId), 'Leader', '');
    }
    if (contextKnown && (leaderId || deputyId || slot || party)) {
      return info('', '', mayoral
        ? 'No Deputy Leader yet' : 'No Leader yet', '');
    }
    if (candidateName) {
      return info(candidateId, candidateName,
        mayoral ? 'Deputy Leader'
          : (contextKnown ? 'Leader' : 'Candidate'),
        mayoral && !deputyId && leaderId
          ? 'No Deputy Leader yet' : '');
    }
    return info('', '', mayoral
      ? 'No Deputy Leader yet'
      : (contextKnown ? 'No Leader yet' : 'Candidate not recorded'), '');
  }

  function pollLeanRoleRow(row, poll) {
    var role = pollLeanRoleInfo(row, poll);
    if (!role) return null;
    var line = document.createElement('div');
    line.className = 'polling-lean-role';
    if (role.name) {
      var person = role.id ? islanderById(role.id) : null;
      var avatar = createTemplateAvatar(
        person || { id: role.id || role.name, name: role.name },
        'small', pollRowColour(row));
      avatar.title = role.name + ', ' + role.roleLabel;
      line.appendChild(avatar);
    }
    var who = document.createElement('span');
    who.className = 'polling-lean-role-who';
    if (role.name) {
      var personName = document.createElement('span');
      personName.className = 'polling-lean-role-name';
      personName.textContent = role.name;
      who.appendChild(personName);
    }
    var roleLabel = document.createElement('span');
    roleLabel.className = 'polling-lean-role-label';
    roleLabel.textContent = role.roleLabel +
      (role.note ? ' · ' + role.note : '');
    who.appendChild(roleLabel);
    if (role.explicitName) {
      var candidateNote = document.createElement('span');
      candidateNote.className = 'polling-lean-candidate-note';
      candidateNote.textContent = 'Candidate: ' + role.explicitName;
      who.appendChild(candidateNote);
    }
    line.appendChild(who);
    line.setAttribute('aria-label', role.name
      ? role.name + ', ' + role.roleLabel +
        (role.note ? '. ' + role.note : '') +
        (role.explicitName
          ? '. Candidate in this poll: ' + role.explicitName : '')
      : role.roleLabel +
        (role.explicitName
          ? '. Candidate in this poll: ' + role.explicitName : ''));
    return line;
  }

  function renderPollingHistory() {
    var container = $('pollingHistory');
    if (!container) return;
    container.innerHTML = '';
    var polls = sortedPollsNewestFirst();

    /* The polling history is an MNN page: studio masthead and
       red Polling Desk banner, like the MNN results pages. */
    container.appendChild(pollResultHeader('MNN Polling Desk',
      polls.length ? 'Latest ' + formatPollDateShort(polls[0].conductedAt) : 'Polling history'));
    var header = document.createElement('div');
    header.className = 'polling-history-header';
    var summary = document.createElement('p');
    summary.className = 'polling-history-summary';
    summary.textContent = polls.length === 0
      ? 'No saved polls yet'
      : polls.length + (polls.length === 1 ? ' saved poll' : ' saved polls') +
        ' · Latest ' + formatPollDateTime(polls[0].conductedAt);
    header.appendChild(summary);
    container.appendChild(header);
    if (polls.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'polling-history-empty-state';
      empty.appendChild(svgIcon('chart', 'polling-empty-icon'));
      var emptyText = document.createElement('p');
      emptyText.className = 'field-hint polling-history-empty';
      emptyText.textContent = 'No saved polls yet. Conduct an MNN poll and it will be saved here, so sentiment can be followed over time.';
      empty.appendChild(emptyText);
      container.appendChild(empty);
      return;
    }

    var chronological = polls.slice().reverse();
    var groups = pollHistoryGroups(chronological);
    var selectedGroup = null;
    groups.forEach(function (group) {
      if (group.key === selectedPollHistoryKey) selectedGroup = group;
    });
    if (!selectedGroup) {
      selectedGroup = groups[0];
      selectedPollHistoryKey = selectedGroup.key;
    }
    /* Picker order sections elections above referendums. Groups
       arrive latest poll first, so each section keeps that order;
       the default selection above still follows the most recent
       poll overall, whichever section it sits in. */
    var pickerGroups = groups.filter(function (group) {
      return group.kind !== 'referendum';
    }).concat(groups.filter(function (group) {
      return group.kind === 'referendum';
    }));

    /* One vote at a time: a scrollable tab rail at the top,
       below the MNN header, switches the panel below. Each tab
       carries only the vote name and a poll-count badge; kind,
       latest date and deleted state sit in the selected summary
       line, so tabs stay compact however many votes there are.
       Latest lean, trend, chart data and saved polls in the
       panel all belong to the selected vote only. */
    var pickerSection = document.createElement('section');
    pickerSection.id = 'pollingHistoryPicker';
    pickerSection.className = 'polling-history-section polling-history-picker';
    var pickerTitle = document.createElement('h3');
    pickerTitle.className = 'polling-history-subtitle';
    pickerTitle.textContent = 'Election or referendum';
    pickerSection.appendChild(pickerTitle);
    var pickerButton = document.createElement('button');
    pickerButton.type = 'button';
    pickerButton.className = 'polling-picker-button';
    pickerButton.setAttribute('aria-haspopup', 'dialog');
    pickerButton.setAttribute('aria-controls', 'pollingPickerDialog');
    var pickerButtonText = document.createElement('span');
    pickerButtonText.className = 'polling-picker-button-text';
    pickerButtonText.textContent = selectedGroup.itemName;
    pickerButton.appendChild(pickerButtonText);
    var pickerButtonMeta = document.createElement('span');
    pickerButtonMeta.className = 'polling-picker-button-meta';
    pickerButtonMeta.textContent = selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' poll' : ' polls') +
      ' · Latest ' + formatPollDateShort(
        selectedGroup.polls[selectedGroup.polls.length - 1].conductedAt);
    pickerButton.appendChild(pickerButtonMeta);
    pickerButton.appendChild(svgIcon('back', 'icon-down polling-picker-chevron'));
    pickerSection.appendChild(pickerButton);
    var pickerDialog = document.createElement('dialog');
    pickerDialog.id = 'pollingPickerDialog';
    pickerDialog.className = 'polling-picker-dialog';
    pickerDialog.setAttribute('aria-labelledby', 'pollingPickerDialogTitle');
    var pickerDialogContent = document.createElement('div');
    pickerDialogContent.className = 'polling-picker-dialog-content';
    var pickerDialogHead = document.createElement('div');
    pickerDialogHead.className = 'polling-picker-dialog-head';
    var pickerDialogTitle = document.createElement('h3');
    pickerDialogTitle.id = 'pollingPickerDialogTitle';
    pickerDialogTitle.textContent = 'Choose a vote';
    pickerDialogHead.appendChild(pickerDialogTitle);
    var pickerDialogClose = document.createElement('button');
    pickerDialogClose.type = 'button';
    pickerDialogClose.className = 'polling-picker-dialog-close';
    pickerDialogClose.setAttribute('aria-label', 'Close vote picker');
    pickerDialogClose.textContent = '\u00d7';
    pickerDialogHead.appendChild(pickerDialogClose);
    pickerDialogContent.appendChild(pickerDialogHead);
    var pickerOptions = document.createElement('div');
    pickerOptions.className = 'polling-picker-options';
    pickerDialogContent.appendChild(pickerOptions);
    pickerDialog.appendChild(pickerDialogContent);
    pickerSection.appendChild(pickerDialog);
    function closePollingPicker(returnFocus) {
      if (pickerDialog.open && pickerDialog.close) pickerDialog.close();
      else pickerDialog.removeAttribute('open');
      if (returnFocus) focusWithoutScroll(pickerButton);
    }
    pickerDialogClose.addEventListener('click', function () {
      closePollingPicker(true);
    });
    pickerDialog.addEventListener('click', function (event) {
      if (event.target === pickerDialog) closePollingPicker(true);
    });
    pickerDialog.addEventListener('close', function () {
      if (pickerButton.isConnected) focusWithoutScroll(pickerButton);
    });
    pickerButton.addEventListener('click', function () {
      if (pickerDialog.showModal) pickerDialog.showModal();
      else pickerDialog.setAttribute('open', '');
      var currentOption = pickerOptions.querySelector('[aria-current="true"]') ||
        pickerOptions.querySelector('.polling-picker-option');
      if (currentOption) focusWithoutScroll(currentOption);
    });
    var tabRail = document.createElement('div');
    tabRail.className = 'polling-item-tabs';
    tabRail.setAttribute('role', 'tablist');
    tabRail.setAttribute('aria-label',
      'Choose an election or referendum to show polling history for');
    function selectPollHistoryGroup(group, focusTab) {
      selectedPollHistoryKey = group.key;
      showPollChartData = false;
      showSavedPolls = false;
      if (group.kind === 'referendum') {
        pollingHistoryGraphMode = 'first-preferences';
      }
      renderPollingHistory();
      if (focusTab === 'picker') {
        var nextPicker = document.querySelector('.polling-picker-button');
        if (nextPicker) focusWithoutScroll(nextPicker);
        return;
      }
      var selectedTab = document.querySelector(
        '.polling-item-tab[data-poll-history-key="' + group.key + '"]');
      if (selectedTab && focusTab) focusWithoutScroll(selectedTab);
    }
    var pickerSectionLists = {};
    function pickerListFor(group) {
      var sectionKey = group.kind === 'referendum'
        ? 'referendums' : 'elections';
      if (!pickerSectionLists[sectionKey]) {
        var section = document.createElement('section');
        section.className = 'polling-picker-section';
        section.dataset.pickerSection = sectionKey;
        var heading = document.createElement('h4');
        heading.id = 'pollingPickerSection' +
          (sectionKey === 'referendums' ? 'Referendums' : 'Elections');
        heading.className = 'polling-picker-section-title';
        heading.textContent = sectionKey === 'referendums'
          ? 'Referendums' : 'Elections';
        section.appendChild(heading);
        var list = document.createElement('ul');
        list.className = 'polling-picker-section-list';
        list.setAttribute('aria-labelledby', heading.id);
        section.appendChild(list);
        pickerOptions.appendChild(section);
        pickerSectionLists[sectionKey] = list;
      }
      return pickerSectionLists[sectionKey];
    }
    var tabSectionSeen = {};
    pickerGroups.forEach(function (group, groupIndex) {
      var isSelected = group.key === selectedGroup.key;
      var tabSectionKey = group.kind === 'referendum'
        ? 'referendums' : 'elections';
      if (!tabSectionSeen[tabSectionKey]) {
        tabSectionSeen[tabSectionKey] = true;
        var tabGroupLabel = document.createElement('span');
        tabGroupLabel.className = 'polling-item-tab-group-label';
        tabGroupLabel.dataset.pickerSection = tabSectionKey;
        tabGroupLabel.setAttribute('role', 'presentation');
        tabGroupLabel.setAttribute('aria-hidden', 'true');
        tabGroupLabel.textContent = tabSectionKey === 'referendums'
          ? 'Referendums' : 'Elections';
        tabRail.appendChild(tabGroupLabel);
      }
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.id = 'pollingHistoryTab' + groupIndex;
      tab.className = 'polling-item-tab';
      tab.dataset.pollHistoryKey = group.key;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(isSelected));
      tab.setAttribute('aria-controls', 'pollingHistoryPanel');
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected) tab.classList.add('is-selected');
      tab.setAttribute('aria-label', group.itemName + ', ' +
        pollKindLabel(group.kind, group.convertedFromSeats) + ', ' +
        group.polls.length + (group.polls.length === 1 ? ' poll' : ' polls') +
        ', latest ' + formatPollDateShort(
          group.polls[group.polls.length - 1].conductedAt) +
        (group.itemDeleted ? ', deleted' : ''));
      var tabName = document.createElement('span');
      tabName.className = 'polling-item-tab-name';
      tabName.textContent = group.itemName;
      tabName.title = group.itemName;
      tab.appendChild(tabName);
      var tabBadge = document.createElement('span');
      tabBadge.className = 'polling-item-tab-badge';
      tabBadge.setAttribute('aria-hidden', 'true');
      tabBadge.textContent = String(group.polls.length);
      tab.appendChild(tabBadge);
      tab.addEventListener('click', function (event) {
        /* Keyboard activation (detail 0) keeps focus on the tab;
           a tap or mouse click does not leave a focus ring. */
        selectPollHistoryGroup(group, event.detail === 0);
      });
      tabRail.appendChild(tab);
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'polling-picker-option' +
        (isSelected ? ' is-selected' : '');
      option.dataset.pollHistoryKey = group.key;
      if (isSelected) option.setAttribute('aria-current', 'true');
      var optionMain = document.createElement('span');
      optionMain.className = 'polling-picker-option-main';
      var optionName = document.createElement('span');
      optionName.className = 'polling-picker-option-name';
      optionName.textContent = group.itemName;
      optionMain.appendChild(optionName);
      var optionMeta = document.createElement('span');
      optionMeta.className = 'polling-picker-option-meta';
      optionMeta.textContent =
        pollKindLabel(group.kind, group.convertedFromSeats) + ' · ' +
        group.polls.length + (group.polls.length === 1 ? ' poll' : ' polls') +
        ' · Latest ' + formatPollDateShort(
          group.polls[group.polls.length - 1].conductedAt) +
        (group.itemDeleted ? ' · Deleted' : '');
      optionMain.appendChild(optionMeta);
      option.appendChild(optionMain);
      if (isSelected) {
        var optionMark = document.createElement('span');
        optionMark.className = 'polling-picker-option-mark';
        optionMark.textContent = 'Selected';
        option.appendChild(optionMark);
      }
      option.addEventListener('click', function () {
        closePollingPicker(false);
        selectPollHistoryGroup(group, 'picker');
      });
      var optionItem = document.createElement('li');
      optionItem.className = 'polling-picker-option-item';
      optionItem.appendChild(option);
      pickerListFor(group).appendChild(optionItem);
    });
    /* Roving tabindex with automatic activation: arrows move and
       select, Home and End jump to the ends, Tab leaves the rail. */
    tabRail.addEventListener('keydown', function (event) {
      var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (keys.indexOf(event.key) === -1) return;
      var tabs = Array.prototype.slice.call(
        tabRail.querySelectorAll('.polling-item-tab'));
      var current = tabs.indexOf(document.activeElement);
      if (current === -1) return;
      event.preventDefault();
      var next = event.key === 'Home' ? 0
        : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) %
          tabs.length;
      selectPollHistoryGroup(pickerGroups[next], true);
    });
    pickerSection.appendChild(tabRail);
    var selectedSummary = document.createElement('p');
    selectedSummary.className = 'polling-item-selected-summary';
    selectedSummary.textContent =
      pollKindLabel(selectedGroup.kind, selectedGroup.convertedFromSeats) +
      ' \u00b7 ' + selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' poll' : ' polls') +
      ' \u00b7 Latest ' + formatPollDateShort(
        selectedGroup.polls[selectedGroup.polls.length - 1].conductedAt) +
      (selectedGroup.itemDeleted ? ' \u00b7 Deleted' : '');
    pickerSection.appendChild(selectedSummary);
    container.appendChild(pickerSection);
    /* Keep the selected tab visible in the rail without moving
       the page: scroll the rail itself, centred on the tab. */
    var selectedTabEl = tabRail.querySelector('.polling-item-tab.is-selected');
    if (selectedTabEl) {
      tabRail.scrollLeft = Math.max(0, selectedTabEl.offsetLeft -
        (tabRail.clientWidth - selectedTabEl.offsetWidth) / 2);
    }
    var historyPanel = document.createElement('div');
    historyPanel.id = 'pollingHistoryPanel';
    historyPanel.className = 'polling-history-panel';
    historyPanel.setAttribute('role', 'tabpanel');
    historyPanel.setAttribute('aria-labelledby',
      'pollingHistoryTab' + pickerGroups.indexOf(selectedGroup));
    container.appendChild(historyPanel);

    /* Once counted, the final result sits above the latest poll
       summary so the projection can be compared with the actual
       outcome. Uncounted and deleted votes have no such section. */
    var finalResultSection = pollFinalResultSection(selectedGroup);
    if (finalResultSection) historyPanel.appendChild(finalResultSection);

    /* Summary first: the answer from the latest poll, before
       lean cards and graphs. Referendums summarise Yes and No;
       elections separate projected winner from first-preference
       leader because preferences can change the order. */
    var latestSelectedPoll =
      selectedGroup.polls[selectedGroup.polls.length - 1];
    var summaryCard = document.createElement('section');
    summaryCard.className = 'polling-summary-card';
    summaryCard.setAttribute('aria-label', 'Latest poll summary');
    var summaryTitle = document.createElement('h3');
    summaryTitle.className = 'polling-summary-title';
    summaryTitle.textContent = 'Latest poll';
    summaryCard.appendChild(summaryTitle);
    var summaryGrid = document.createElement('dl');
    summaryGrid.className = 'polling-summary-grid';
    function addPollingSummary(label, value) {
      var item = document.createElement('div');
      item.className = 'polling-summary-item';
      var term = document.createElement('dt');
      term.textContent = label;
      var detail = document.createElement('dd');
      detail.textContent = value;
      item.appendChild(term);
      item.appendChild(detail);
      summaryGrid.appendChild(item);
    }
    if (selectedGroup.kind === 'referendum') {
      addPollingSummary('Projected outcome',
        latestSelectedPoll.yesShare === latestSelectedPoll.noShare
          ? 'Tied'
          : (latestSelectedPoll.yesShare > latestSelectedPoll.noShare
              ? 'Yes' : 'No'));
      addPollingSummary('Latest lean',
        'Yes ' + formatPollShare(latestSelectedPoll.yesShare) +
        ' · No ' + formatPollShare(latestSelectedPoll.noShare));
    } else {
      addPollingSummary('Projected winner',
        pollProjectedWinnerLabel(latestSelectedPoll) || 'Too close to call');
      var summaryLeader = pollFirstPreferenceLeader(latestSelectedPoll);
      addPollingSummary('First-preference leader', summaryLeader
        ? pollPartyDisplayName(summaryLeader, latestSelectedPoll) + ' ' +
          formatPollShare(summaryLeader.share)
        : 'Not recorded');
    }
    addPollingSummary('Latest poll date',
      formatPollDateTime(latestSelectedPoll.conductedAt));
    addPollingSummary('Sample', latestSelectedPoll.sampleSize + ' of ' +
      latestSelectedPoll.electorateSize + ' islanders (' +
      latestSelectedPoll.percent + '% polled)');
    summaryCard.appendChild(summaryGrid);
    historyPanel.appendChild(summaryCard);

    /* Latest party lean as headline cards. Each figure is the
       party's latest recorded share, labelled with its source
       vote; shares are never averaged across electorates. */
    var partyEntries = {};
    selectedGroup.polls.forEach(function (poll) {
      (poll.partyShares || []).forEach(function (row) {
        if (!partyEntries[row.partyKey]) partyEntries[row.partyKey] = [];
        partyEntries[row.partyKey].push({ poll: poll, row: row });
      });
    });
    var latestSection = document.createElement('section');
    latestSection.id = 'pollingLatestSection';
    latestSection.className = 'polling-history-section';
    var latestTitle = document.createElement('h3');
    latestTitle.className = 'polling-history-subtitle';
    latestTitle.textContent = selectedGroup.kind === 'referendum'
      ? 'Latest Yes and No lean' : 'Latest party lean';
    latestSection.appendChild(latestTitle);
    if (selectedGroup.kind !== 'referendum') {
      var latestPoll = selectedGroup.polls[selectedGroup.polls.length - 1];
      var leanNote = document.createElement('p');
      leanNote.className = 'field-hint polling-lean-note';
      leanNote.textContent = pollProjectionNote(latestPoll, selectedGroup.kind)
        .replace('Lines show', 'Shares show');
      latestSection.appendChild(leanNote);
    }
    var partyKeys = Object.keys(partyEntries);
    if (selectedGroup.kind === 'referendum') {
      var referendumLean = document.createElement('div');
      referendumLean.className = 'polling-referendum-lean';
      var previousReferendumPoll =
        selectedGroup.polls[selectedGroup.polls.length - 2] || null;
      [
        { name: 'Yes', share: latestSelectedPoll.yesShare,
          previous: previousReferendumPoll
            ? previousReferendumPoll.yesShare : null, colour: '#0b6e00' },
        { name: 'No', share: latestSelectedPoll.noShare,
          previous: previousReferendumPoll
            ? previousReferendumPoll.noShare : null, colour: '#b3261e' }
      ].forEach(function (side) {
        var row = document.createElement('div');
        row.className = 'polling-referendum-lean-row';
        var sideName = document.createElement('span');
        sideName.className = 'polling-referendum-lean-name';
        sideName.textContent = side.name;
        row.appendChild(sideName);
        var track = document.createElement('span');
        track.className = 'polling-referendum-lean-track';
        track.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('span');
        fill.className = 'polling-referendum-lean-fill';
        fill.style.width = Math.max(0, Math.min(100, side.share)) + '%';
        setChartColourVars(fill, side.colour);
        track.appendChild(fill);
        row.appendChild(track);
        var sideShare = document.createElement('span');
        sideShare.className = 'polling-referendum-lean-share';
        sideShare.textContent = formatPollShare(side.share);
        row.appendChild(sideShare);
        row.appendChild(pollChangeChip(side.share, side.previous));
        referendumLean.appendChild(row);
      });
      latestSection.appendChild(referendumLean);
    } else if (partyKeys.length === 0) {
      var noParties = document.createElement('p');
      noParties.className = 'field-hint';
      noParties.textContent = 'No party shares recorded for this vote yet.';
      latestSection.appendChild(noParties);
    } else {
      var cards = document.createElement('div');
      cards.className = 'polling-lean-cards';
      var historicalLean = [];
      partyKeys.map(function (key) {
        var entries = partyEntries[key];
        return {
          key: key,
          latest: entries[entries.length - 1],
          previous: entries[entries.length - 2] || null
        };
      }).sort(function (a, b) {
        return b.latest.row.share - a.latest.row.share ||
          pollPartyDisplayName(a.latest.row, a.latest.poll)
            .localeCompare(pollPartyDisplayName(b.latest.row, b.latest.poll));
      }).forEach(function (entry) {
        var row = entry.latest.row;
        var displayName = pollPartyDisplayName(row, entry.latest.poll);
        var inLatestPoll = entry.latest.poll ===
          selectedGroup.polls[selectedGroup.polls.length - 1];
        if (!inLatestPoll) {
          historicalLean.push(entry);
          return;
        }
        var card = document.createElement('article');
        card.className = 'polling-lean-card' +
          (inLatestPoll ? '' : ' is-not-in-latest');
        card.dataset.partyKey = row.partyKey || '';
        setChartColourVars(card, pollRowColour(row));
        var head = document.createElement('div');
        head.className = 'polling-lean-head';
        head.appendChild(pollPartyLogo(row));
        var name = document.createElement('span');
        name.className = 'polling-lean-name';
        name.textContent = displayName;
        name.title = displayName;
        head.appendChild(name);
        card.appendChild(head);
        var figure = document.createElement('div');
        figure.className = 'polling-lean-figure';
        var share = document.createElement('span');
        share.className = 'polling-lean-share';
        share.textContent = formatPollShare(row.share);
        figure.appendChild(share);
        figure.appendChild(pollChangeChip(
          row.share, entry.previous ? entry.previous.row.share : null));
        card.appendChild(figure);
        var roleRow = pollLeanRoleRow(row, entry.latest.poll);
        if (roleRow) card.appendChild(roleRow);
        var source = document.createElement('p');
        source.className = 'polling-lean-source';
        source.textContent = (inLatestPoll ? 'in ' : 'Last recorded in ') +
          entry.latest.poll.itemName + ' · ' +
          formatPollDateShort(entry.latest.poll.conductedAt) +
          (inLatestPoll ? '' : ' · Not in latest poll');
        source.title = 'Latest recorded share, from ' + entry.latest.poll.itemName +
          ' on ' + formatPollDateTime(entry.latest.poll.conductedAt) +
          (inLatestPoll ? '' : '. This party was not in the latest poll.') +
          ' Different votes have different electorates, so shares are not averaged across them.';
        card.appendChild(source);
        cards.appendChild(card);
      });
      latestSection.appendChild(cards);
      if (historicalLean.length) {
        var leanHistory = document.createElement('div');
        leanHistory.className = 'polling-legend-history';
        var leanHistoryHeading = document.createElement('p');
        leanHistoryHeading.className = 'polling-legend-history-heading';
        leanHistoryHeading.textContent = 'Earlier in this trend';
        leanHistory.appendChild(leanHistoryHeading);
        var leanHistoryList = document.createElement('ul');
        leanHistoryList.className = 'polling-legend-history-list';
        historicalLean.forEach(function (entry) {
          var item = document.createElement('li');
          item.className = 'polling-legend-history-item';
          item.appendChild(pollPartyLogo(entry.latest.row));
          var text = document.createElement('span');
          var historicalRole = pollLeanRoleInfo(
            entry.latest.row, entry.latest.poll);
          text.textContent = pollPartyDisplayName(
            entry.latest.row, entry.latest.poll) +
            (historicalRole && historicalRole.name
              ? ' (' + historicalRole.name + ', ' +
                historicalRole.roleLabel + ')'
              : '') + ' last recorded ' +
            formatPollShare(entry.latest.row.share) + ' on ' +
            formatPollDateShort(entry.latest.poll.conductedAt) +
            ' · Not in latest poll';
          item.appendChild(text);
          leanHistoryList.appendChild(item);
        });
        leanHistory.appendChild(leanHistoryList);
        latestSection.appendChild(leanHistory);
      }
    }
    historyPanel.appendChild(latestSection);

    /* Trend for one selected vote, switched with chips. */
    var trendSection = document.createElement('section');
    trendSection.id = 'pollingTrendSection';
    trendSection.className = 'polling-history-section';
    var trendTitle = document.createElement('h3');
    trendTitle.className = 'polling-history-subtitle';
    trendTitle.textContent = 'Sentiment over time';
    trendSection.appendChild(trendTitle);
    var graphControls = document.createElement('div');
    graphControls.className = 'polling-graph-controls';
    if (selectedGroup.kind !== 'referendum') {
      var graphSegmented = document.createElement('div');
      graphSegmented.className = 'polling-graph-segmented';
      graphSegmented.setAttribute('role', 'group');
      graphSegmented.setAttribute('aria-label', 'Graph type');
      [
        ['first-preferences', 'First preferences'],
        ['two-candidate-preferred', 'Two-candidate preferred']
      ].forEach(function (choice) {
        var graphButton = document.createElement('button');
        graphButton.type = 'button';
        graphButton.className = 'polling-graph-segment' +
          (pollingHistoryGraphMode === choice[0] ? ' is-selected' : '');
        graphButton.dataset.graphMode = choice[0];
        graphButton.setAttribute('aria-pressed',
          String(pollingHistoryGraphMode === choice[0]));
        graphButton.textContent = choice[1];
        graphButton.addEventListener('click', function () {
          /* Switch in place: a full re-render plus refocus made
             the page jump, because the two graph sections have
             different legend and note heights. The sections sit
             stacked in one grid cell (see .polling-graph-stack),
             so the panel keeps the taller height either way and
             nothing below moves. Focus stays on this button. */
          if (pollingHistoryGraphMode === choice[0]) return;
          pollingHistoryGraphMode = choice[0];
          Array.prototype.slice.call(
            graphSegmented.querySelectorAll('.polling-graph-segment')
          ).forEach(function (segment) {
            var active = segment.dataset.graphMode === choice[0];
            segment.classList.toggle('is-selected', active);
            segment.setAttribute('aria-pressed', String(active));
          });
          var trendEl = document.getElementById('pollingTrendSection');
          if (trendEl) {
            trendEl.hidden = choice[0] === 'two-candidate-preferred';
          }
          var tcpEl = document.getElementById('pollingTcpSection');
          if (tcpEl) {
            tcpEl.hidden = choice[0] !== 'two-candidate-preferred';
          }
        });
        graphSegmented.appendChild(graphButton);
      });
      graphControls.appendChild(graphSegmented);
      historyPanel.appendChild(graphControls);
    }
    /* Both graph sections share one grid cell so switching
       reserves the taller section height and the page below
       does not jump. */
    var graphStack = document.createElement('div');
    graphStack.className = 'polling-graph-stack';
    historyPanel.appendChild(graphStack);
    trendSection.hidden = selectedGroup.kind !== 'referendum' &&
      pollingHistoryGraphMode === 'two-candidate-preferred';
    var trendCard = document.createElement('div');
    trendCard.className = 'polling-trend-card';
    var trendHead = document.createElement('div');
    trendHead.className = 'polling-trend-head';
    var trendName = document.createElement('span');
    trendName.className = 'polling-trend-item-name';
    trendName.textContent = selectedGroup.itemName;
    trendName.title = selectedGroup.itemName;
    trendHead.appendChild(trendName);
    var trendMeta = document.createElement('span');
    trendMeta.className = 'polling-trend-meta';
    trendMeta.textContent = pollKindLabel(
      selectedGroup.kind, selectedGroup.convertedFromSeats) + ' · ' +
      selectedGroup.polls.length +
      (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls');
    trendHead.appendChild(trendMeta);
    trendCard.appendChild(trendHead);

    var series = pollSeriesForGroup(selectedGroup);
    trendCard.appendChild(pollTrendChart(selectedGroup, series));
    var trendNote = document.createElement('p');
    trendNote.className = 'field-hint polling-trend-note';
    trendNote.textContent = pollProjectionNote(
      selectedGroup.polls[selectedGroup.polls.length - 1], selectedGroup.kind);
    trendCard.appendChild(trendNote);
    if (selectedGroup.polls.length === 1) {
      var oneNote = document.createElement('p');
      oneNote.className = 'field-hint polling-trend-note';
      oneNote.textContent = 'One poll so far. Poll again later and the trend line will grow.';
      trendCard.appendChild(oneNote);
    }
    trendCard.appendChild(pollChartLegend(series));

    if (selectedGroup.kind === 'referendum') {
      var latestGroupPoll = selectedGroup.polls[selectedGroup.polls.length - 1];
      var refBar = document.createElement('div');
      refBar.className = 'polling-stacked-bar polling-ref-bar';
      refBar.setAttribute('role', 'img');
      refBar.setAttribute('aria-label', 'Latest poll: Yes ' +
        formatPollShare(latestGroupPoll.yesShare) + ', No ' +
        formatPollShare(latestGroupPoll.noShare));
      [['#0b6e00', latestGroupPoll.yesShare], ['#b3261e', latestGroupPoll.noShare]]
        .forEach(function (part) {
          var segment = document.createElement('span');
          segment.className = 'polling-stacked-segment';
          segment.style.width = part[1] + '%';
          setChartColourVars(segment, part[0]);
          refBar.appendChild(segment);
        });
      trendCard.appendChild(refBar);
    }

    /* Accessible figures behind a toggle inside each graph
       card, directly above its table. The old single toggle sat
       above the Sentiment over time heading while its table
       expanded below the graph and legend, out of sight, so a
       tap looked like it did nothing. Each card now carries its
       own toggle; both share one open state, so switching graph
       keeps the figures open on the newly shown graph. */
    function syncChartDataToggles() {
      Array.prototype.slice.call(
        historyPanel.querySelectorAll('.polling-chart-data-btn')
      ).forEach(function (toggle) {
        toggle.setAttribute('aria-expanded', String(showPollChartData));
        toggle.textContent = showPollChartData
          ? 'Hide chart data' : 'Show chart data';
      });
      Array.prototype.slice.call(
        historyPanel.querySelectorAll('.polling-chart-table-wrap')
      ).forEach(function (wrap) {
        wrap.hidden = !showPollChartData;
      });
    }
    function makeChartDataToggle(tableId) {
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn-secondary polling-chart-data-btn';
      toggle.setAttribute('aria-expanded', String(showPollChartData));
      toggle.setAttribute('aria-controls', tableId);
      toggle.textContent = showPollChartData
        ? 'Hide chart data' : 'Show chart data';
      toggle.addEventListener('click', function () {
        /* In place: no re-render, no refocus, focus stays on the
           clicked toggle and the table expands directly below
           it, so the result of the tap is in view. */
        showPollChartData = !showPollChartData;
        syncChartDataToggles();
      });
      return toggle;
    }
    var firstChartDataId = selectedGroup.kind === 'referendum'
      ? 'pollingReferendumChartData'
      : 'pollingFirstPreferenceChartData';
    trendCard.appendChild(makeChartDataToggle(firstChartDataId));
    {
      var tableWrap = document.createElement('div');
      tableWrap.id = firstChartDataId;
      tableWrap.className = 'polling-chart-table-wrap';
      tableWrap.hidden = !showPollChartData;
      var table = document.createElement('table');
      table.className = 'polling-chart-table';
      var caption = document.createElement('caption');
      caption.textContent = 'Poll shares for ' + selectedGroup.itemName;
      table.appendChild(caption);
      var thead = document.createElement('thead');
      var headRow = document.createElement('tr');
      ['Poll date', 'Sample'].concat(series.map(function (line) { return line.name; }))
        .forEach(function (label) {
          var th = document.createElement('th');
          th.scope = 'col';
          th.textContent = label;
          headRow.appendChild(th);
        });
      thead.appendChild(headRow);
      table.appendChild(thead);
      var tbody = document.createElement('tbody');
      selectedGroup.polls.forEach(function (poll, index) {
        var tr = document.createElement('tr');
        var dateCell = document.createElement('th');
        dateCell.scope = 'row';
        dateCell.textContent = formatPollDateTime(poll.conductedAt);
        tr.appendChild(dateCell);
        var sampleCell = document.createElement('td');
        sampleCell.textContent = poll.percent + '% · ' + poll.sampleSize +
          ' of ' + poll.electorateSize;
        tr.appendChild(sampleCell);
        series.forEach(function (line) {
          var td = document.createElement('td');
          var point = null;
          line.points.forEach(function (candidate) {
            if (candidate.index === index) point = candidate;
          });
          td.textContent = point ? formatPollShare(point.share) : 'Not in poll';
          if (point) {
            td.title = (point.name || line.name) +
              (point.row && point.row.candidateName &&
                !pollRowIsIndependent(point.row)
                ? ' (' + point.row.candidateName + ')' : '') +
              ': ' + formatPollShare(point.share) + ' on ' +
              formatPollDateTime(poll.conductedAt);
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      trendCard.appendChild(tableWrap);
    }
    trendSection.appendChild(trendCard);
    graphStack.appendChild(trendSection);

    /* Two-candidate-preferred trend below the first-preference
       graph. Each point is a party that reached the final two in
       that poll's sampled count, so the final two can change
       between polls and lines break where a party was not in the
       final two. Polls saved before 2PP was recorded have no
       points and are named as such, never reconstructed. */
    if (selectedGroup.kind !== 'referendum') {
      var tcpSection = document.createElement('section');
      tcpSection.id = 'pollingTcpSection';
      tcpSection.className = 'polling-history-section';
      var tcpTitle = document.createElement('h3');
      tcpTitle.className = 'polling-history-subtitle';
      tcpTitle.textContent = 'Two-candidate-preferred';
      tcpSection.appendChild(tcpTitle);
      tcpSection.hidden =
        pollingHistoryGraphMode !== 'two-candidate-preferred';
      var tcpCard = document.createElement('div');
      tcpCard.className = 'polling-trend-card polling-tcp-card';
      var tcpSeries = pollSeriesForGroup(selectedGroup, 'tcpShares');
      var tcpPollCount = selectedGroup.polls.filter(function (poll) {
        return (poll.tcpShares || []).length === 2;
      }).length;
      var tcpNote = document.createElement('p');
      tcpNote.className = 'field-hint polling-trend-note';
      if (tcpPollCount === 0) {
        tcpNote.textContent = 'No two-candidate-preferred result was recorded for these polls. Polls conducted from now on record the final two after preferences are distributed.';
        tcpCard.appendChild(tcpNote);
        tcpCard.appendChild(pollHypotheticalTcpSection(selectedGroup));
      } else {
        var tcpHead = document.createElement('div');
        tcpHead.className = 'polling-trend-head';
        var tcpName = document.createElement('span');
        tcpName.className = 'polling-trend-item-name';
        tcpName.textContent = selectedGroup.itemName;
        tcpHead.appendChild(tcpName);
        var tcpMeta = document.createElement('span');
        tcpMeta.className = 'polling-trend-meta';
        tcpMeta.textContent = 'Final two after preferences · ' +
          tcpPollCount + ' of ' + selectedGroup.polls.length +
          (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls');
        tcpHead.appendChild(tcpMeta);
        tcpCard.appendChild(tcpHead);
        tcpCard.appendChild(pollTrendChart(selectedGroup, tcpSeries,
          { shareKind: 'two-candidate-preferred' }));
        var latestTcpPoll = selectedGroup.polls.filter(function (poll) {
          return (poll.tcpShares || []).length === 2;
        }).pop();
        var latestTcpText = latestTcpPoll
          ? ' Latest final two: ' + latestTcpPoll.tcpShares.map(function (row) {
              return pollPartyDisplayName(row, latestTcpPoll) + ' ' +
                formatPollShare(row.share);
            }).join(' and ') +
            '. Those two add to 100% before rounding; displayed shares may add to 99.9% or 100.1%.'
          : '';
        tcpNote.textContent = 'Each line is a party that reached the final two in that poll, after preferences were distributed. The final two can change between polls, so a line breaks where a party was not in the final two.' +
          latestTcpText +
          (tcpPollCount < selectedGroup.polls.length
            ? ' ' + (selectedGroup.polls.length - tcpPollCount) +
              (selectedGroup.polls.length - tcpPollCount === 1
                ? ' earlier poll has' : ' earlier polls have') +
              ' no two-candidate-preferred result recorded.'
            : '');
        tcpCard.appendChild(tcpNote);
        tcpCard.appendChild(pollChartLegend(tcpSeries,
          'Not in latest final two', { tcp: true }));
        tcpCard.appendChild(pollHypotheticalTcpSection(selectedGroup));
        tcpCard.appendChild(makeChartDataToggle(
          'pollingTwoCandidateChartData'));
        {
          var tcpTableWrap = document.createElement('div');
          tcpTableWrap.id = 'pollingTwoCandidateChartData';
          tcpTableWrap.className = 'polling-chart-table-wrap';
          tcpTableWrap.hidden = !showPollChartData;
          var tcpTable = document.createElement('table');
          tcpTable.className = 'polling-chart-table';
          var tcpCaption = document.createElement('caption');
          tcpCaption.textContent =
            'Two-candidate-preferred poll shares for ' +
            selectedGroup.itemName;
          tcpTable.appendChild(tcpCaption);
          var tcpThead = document.createElement('thead');
          var tcpHeadRow = document.createElement('tr');
          ['Poll date', 'Sample'].concat(tcpSeries.map(function (line) {
            return line.name;
          })).forEach(function (label) {
            var th = document.createElement('th');
            th.scope = 'col';
            th.textContent = label;
            tcpHeadRow.appendChild(th);
          });
          tcpThead.appendChild(tcpHeadRow);
          tcpTable.appendChild(tcpThead);
          var tcpTbody = document.createElement('tbody');
          selectedGroup.polls.forEach(function (poll, index) {
            var tr = document.createElement('tr');
            var dateCell = document.createElement('th');
            dateCell.scope = 'row';
            dateCell.textContent = formatPollDateTime(poll.conductedAt);
            tr.appendChild(dateCell);
            var sampleCell = document.createElement('td');
            sampleCell.textContent = poll.percent + '% · ' +
              poll.sampleSize + ' of ' + poll.electorateSize;
            tr.appendChild(sampleCell);
            tcpSeries.forEach(function (line) {
              var td = document.createElement('td');
              var point = null;
              line.points.forEach(function (candidate) {
                if (candidate.index === index) point = candidate;
              });
              td.textContent = point ? formatPollShare(point.share)
                : ((poll.tcpShares || []).length === 2
                    ? 'Not in final two' : 'Not recorded');
              tr.appendChild(td);
            });
            tcpTbody.appendChild(tr);
          });
          tcpTable.appendChild(tcpTbody);
          tcpTableWrap.appendChild(tcpTable);
          tcpCard.appendChild(tcpTableWrap);
        }
      }
      tcpSection.appendChild(tcpCard);
      graphStack.appendChild(tcpSection);
    }

    /* Saved polls, compact timeline grouped by day, newest first.
       Snapshots stay even if the polled item is later deleted. */
    var savedSection = document.createElement('section');
    savedSection.id = 'pollingSavedSection';
    savedSection.className = 'polling-history-section';
    var savedTitle = document.createElement('h3');
    savedTitle.className = 'polling-history-subtitle';
    savedTitle.textContent = 'Saved polls';
    savedSection.appendChild(savedTitle);
    var savedOpen = showSavedPolls || !!pendingDeletePollId;
    var savedToggle = document.createElement('button');
    savedToggle.type = 'button';
    savedToggle.className = 'btn btn-secondary polling-saved-toggle';
    savedToggle.setAttribute('aria-expanded', String(savedOpen));
    savedToggle.setAttribute('aria-controls', 'pollingSavedList');
    savedToggle.textContent = (savedOpen ? 'Hide saved polls' : 'Show saved polls') +
      ' (' + selectedGroup.polls.length + ')';
    savedToggle.addEventListener('click', function () {
      showSavedPolls = !savedOpen;
      if (!showSavedPolls && pendingDeletePollId) {
        /* Closing over a pending delete confirmation re-renders
           so the confirmation is cleared, not just hidden. */
        pendingDeletePollId = null;
        renderPollingHistory();
        var nextToggle = document.querySelector('.polling-saved-toggle');
        if (nextToggle) focusWithoutScroll(nextToggle);
        return;
      }
      savedOpen = showSavedPolls;
      savedToggle.setAttribute('aria-expanded', String(savedOpen));
      savedToggle.textContent = (savedOpen
        ? 'Hide saved polls' : 'Show saved polls') +
        ' (' + selectedGroup.polls.length + ')';
      var list = document.getElementById('pollingSavedList');
      if (list) list.hidden = !savedOpen;
    });
    savedSection.appendChild(savedToggle);
    var savedList = document.createElement('div');
    savedList.id = 'pollingSavedList';
    savedList.className = 'polling-saved-list';
    savedList.hidden = !savedOpen;
    var savedDay = '';
    selectedGroup.polls.slice().reverse().forEach(function (poll) {
      var day = pollSavedDay(poll.conductedAt);
      if (day !== savedDay) {
        savedDay = day;
        var dayHeading = document.createElement('h4');
        dayHeading.className = 'polling-saved-day';
        dayHeading.textContent = day;
        savedList.appendChild(dayHeading);
      }
      var row = document.createElement('div');
      row.className = 'polling-saved-row';
      var time = document.createElement('time');
      time.className = 'polling-saved-time';
      time.dateTime = new Date(poll.conductedAt).toISOString();
      time.textContent = pollSavedTime(poll.conductedAt);
      time.title = formatPollDateTime(poll.conductedAt);
      row.appendChild(time);
      var outcome = pollSavedOutcome(poll);
      var outcomeBox = document.createElement('div');
      outcomeBox.className = 'polling-saved-outcome';
      if (outcome.logoRow) {
        outcomeBox.appendChild(pollPartyLogo(outcome.logoRow));
      } else if (outcome.colour) {
        var dot = document.createElement('span');
        dot.className = 'polling-saved-dot';
        setChartColourVars(dot, outcome.colour);
        dot.setAttribute('aria-hidden', 'true');
        outcomeBox.appendChild(dot);
      }
      var outcomeCopy = document.createElement('div');
      outcomeCopy.className = 'polling-saved-outcome-copy';
      var outcomeLabel = document.createElement('span');
      outcomeLabel.className = 'polling-saved-outcome-label';
      outcomeLabel.textContent = outcome.label;
      outcomeLabel.title = poll.outcomeText || outcome.label;
      outcomeCopy.appendChild(outcomeLabel);
      if (outcome.detail || poll.convertedFromSeats) {
        var outcomeDetail = document.createElement('span');
        outcomeDetail.className = 'polling-saved-outcome-detail';
        outcomeDetail.textContent = outcome.detail +
          (outcome.detail && poll.convertedFromSeats ? ' · ' : '') +
          (poll.convertedFromSeats ? 'Converted from seat election' : '');
        outcomeCopy.appendChild(outcomeDetail);
      }
      outcomeBox.appendChild(outcomeCopy);
      row.appendChild(outcomeBox);
      var sample = document.createElement('span');
      sample.className = 'polling-saved-sample';
      sample.appendChild(svgIcon('users', 'polling-inline-icon'));
      var sampleText = document.createElement('span');
      sampleText.textContent = poll.percent + '% · ' + poll.sampleSize;
      sample.appendChild(sampleText);
      sample.title = poll.percent + '% polled, ' + poll.sampleSize +
        ' of ' + poll.electorateSize + ' islanders';
      row.appendChild(sample);
      if (pendingDeletePollId === poll.id) {
        row.appendChild(confirmBlock(
          'Delete this saved poll of ' + poll.itemName + '? This cannot be undone.',
          'Delete poll',
          function () {
            state.polls = (state.polls || []).filter(function (saved) {
              return saved.id !== poll.id;
            });
            pendingDeletePollId = null;
            if (lastPoll && lastPoll.recordId === poll.id) lastPoll.savedToHistory = false;
            save();
            renderPolling();
          },
          function () {
            pendingDeletePollId = null;
            renderPollingHistory();
          }));
      } else {
        var deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'polling-delete-btn';
        deleteBtn.setAttribute('aria-label',
          'Delete saved poll of ' + poll.itemName + ' from ' +
          formatPollDateTime(poll.conductedAt));
        deleteBtn.title = 'Delete saved poll';
        deleteBtn.appendChild(svgIcon('trash', 'polling-delete-icon'));
        deleteBtn.addEventListener('click', function () {
          pendingDeletePollId = poll.id;
          pendingClearPolls = false;
          pendingDeletePollGroupKey = null;
          renderPollingHistory();
        });
        row.appendChild(deleteBtn);
      }
      savedList.appendChild(row);
    });
    savedSection.appendChild(savedList);
    historyPanel.appendChild(savedSection);

    /* Delete every saved poll for the selected vote only, at
       the bottom of its panel. Other votes keep their polling. */
    var deleteGroupSection = document.createElement('section');
    deleteGroupSection.className =
      'polling-history-section polling-delete-group polling-danger-zone';
    var dangerTitle = document.createElement('h3');
    dangerTitle.className = 'polling-history-subtitle';
    dangerTitle.textContent = 'Danger zone';
    deleteGroupSection.appendChild(dangerTitle);
    var dangerNote = document.createElement('p');
    dangerNote.className = 'field-hint polling-danger-note';
    dangerNote.textContent = 'Deleting polling removes saved snapshots only. It does not change elections, referendums or results.';
    deleteGroupSection.appendChild(dangerNote);
    if (pendingDeletePollGroupKey === selectedGroup.key) {
      deleteGroupSection.appendChild(confirmBlock(
        'Delete all ' + selectedGroup.polls.length +
          (selectedGroup.polls.length === 1 ? ' saved poll' : ' saved polls') +
          ' for ' + selectedGroup.itemName +
          '? Polling for other elections and referendums will not be changed. This cannot be undone.',
        'Delete polling',
        function () {
          var deletedIds = {};
          selectedGroup.polls.forEach(function (poll) { deletedIds[poll.id] = true; });
          state.polls = (state.polls || []).filter(function (saved) {
            return !deletedIds[saved.id];
          });
          pendingDeletePollGroupKey = null;
          pendingDeletePollId = null;
          pendingClearPolls = false;
          selectedPollHistoryKey = null;
          if (lastPoll && deletedIds[lastPoll.recordId]) {
            lastPoll.savedToHistory = false;
          }
          save();
          renderPolling();
          var nextTab = document.querySelector('.polling-item-tab.is-selected');
          if (nextTab) focusWithoutScroll(nextTab);
        },
        function () {
          pendingDeletePollGroupKey = null;
          renderPollingHistory();
          var deleteBtn = document.querySelector('.polling-delete-group-btn');
          if (deleteBtn) focusWithoutScroll(deleteBtn);
        }));
    } else {
      var deleteGroupBtn = document.createElement('button');
      deleteGroupBtn.type = 'button';
      deleteGroupBtn.className = 'btn btn-danger polling-delete-group-btn';
      deleteGroupBtn.textContent = 'Delete polling for ' + selectedGroup.itemName;
      deleteGroupBtn.addEventListener('click', function () {
        pendingDeletePollGroupKey = selectedGroup.key;
        pendingDeletePollId = null;
        pendingClearPolls = false;
        renderPollingHistory();
        var confirmBtn = document.querySelector(
          '.polling-delete-group .delete-confirm .btn-secondary');
        if (confirmBtn) focusWithoutScroll(confirmBtn);
      });
      deleteGroupSection.appendChild(deleteGroupBtn);
    }
    if (pendingClearPolls) {
      deleteGroupSection.appendChild(confirmBlock(
        'Clear all saved MNN polls? Sentiment history will be lost. This cannot be undone.',
        'Clear polling history',
        function () {
          state.polls = [];
          pendingClearPolls = false;
          pendingDeletePollId = null;
          pendingDeletePollGroupKey = null;
          selectedPollHistoryKey = null;
          showSavedPolls = false;
          if (lastPoll) lastPoll.savedToHistory = false;
          save();
          renderPolling();
        },
        function () {
          pendingClearPolls = false;
          renderPollingHistory();
          var clearButton = document.querySelector('.polling-history-clear-btn');
          if (clearButton) focusWithoutScroll(clearButton);
        }));
    } else {
      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn-secondary polling-history-clear-btn';
      clearBtn.textContent = 'Clear polling history';
      clearBtn.addEventListener('click', function () {
        pendingClearPolls = true;
        pendingDeletePollId = null;
        pendingDeletePollGroupKey = null;
        renderPollingHistory();
        var cancelButton = document.querySelector(
          '.polling-danger-zone .delete-confirm .btn-secondary');
        if (cancelButton) focusWithoutScroll(cancelButton);
      });
      deleteGroupSection.appendChild(clearBtn);
    }
    historyPanel.appendChild(deleteGroupSection);
  }

  function pollResultHeader(title, clockText) {
    var header = document.createElement('div');
    header.className = 'mnn-broadcast-header polling-result-header';
    var masthead = document.createElement('div');
    masthead.className = 'mnn-masthead';
    var bug = document.createElement('div');
    bug.className = 'mnn-bug';
    bug.appendChild(svgIcon('news', 'mnn-bug-icon'));
    var bugName = document.createElement('span');
    bugName.className = 'mnn-bug-name';
    bugName.textContent = 'Mii News';
    var bugNet = document.createElement('span');
    bugNet.className = 'mnn-bug-net';
    bugNet.textContent = 'MNN';
    bug.appendChild(bugName);
    bug.appendChild(bugNet);
    var clock = document.createElement('div');
    clock.className = 'mnn-clock';
    clock.textContent = clockText || 'MNN Polling';
    masthead.appendChild(bug);
    masthead.appendChild(clock);
    var banner = document.createElement('p');
    banner.className = 'mnn-breaking';
    banner.textContent = title;
    header.appendChild(masthead);
    header.appendChild(banner);
    return header;
  }

  function pollShareRow(label, detail, share, colour) {
    var row = document.createElement('div');
    row.className = 'polling-share-row';
    var head = document.createElement('div');
    head.className = 'polling-share-head';
    var name = document.createElement('span');
    name.className = 'polling-share-name';
    name.textContent = label;
    var value = document.createElement('span');
    value.className = 'polling-share-value';
    value.textContent = detail;
    head.appendChild(name);
    head.appendChild(value);
    var track = document.createElement('div');
    track.className = 'polling-bar';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('div');
    fill.className = 'polling-bar-fill';
    fill.style.width = Math.max(0, Math.min(100, share)) + '%';
    if (colour) setChartColourVars(fill, colour);
    track.appendChild(fill);
    row.appendChild(head);
    row.appendChild(track);
    return row;
  }

  function renderPollResult() {
    var container = $('pollingResult');
    if (!container) return;
    container.innerHTML = '';
    if (!lastPoll || !pollSelection ||
        lastPoll.kind !== pollSelection.kind || lastPoll.id !== pollSelection.id) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    container.appendChild(pollResultHeader('Poll projection: ' + lastPoll.name));
    var body = document.createElement('div');
    body.className = 'polling-result-body';
    var summary = document.createElement('p');
    summary.className = 'polling-summary';
    summary.textContent = 'MNN polled ' + lastPoll.sampleSize + ' of ' +
      lastPoll.electorateSize + ' islanders (' + lastPoll.percent + '%).';
    body.appendChild(summary);
    if (lastPoll.manual) {
      var manualNote = document.createElement('p');
      manualNote.className = 'field-hint polling-manual-note';
      manualNote.textContent = 'This vote uses hand-made votes. MNN polling is a simulation using the usual voting model.';
      body.appendChild(manualNote);
    }

    var savedNote = document.createElement('p');
    savedNote.className = 'field-hint polling-saved-note';
    savedNote.textContent = lastPoll.savedToHistory
      ? 'Saved to polling history.'
      : 'This poll could not be saved to polling history in this browser.';
    body.appendChild(savedNote);
    if (lastPoll.savedToHistory) {
      var viewHistory = document.createElement('button');
      viewHistory.type = 'button';
      viewHistory.className = 'btn btn-secondary polling-view-history-btn';
      viewHistory.textContent = 'View polling history';
      viewHistory.addEventListener('click', function () { showPollingHistoryPage(); });
      body.appendChild(viewHistory);
    }

    if (lastPoll.kind === 'office' || lastPoll.kind === 'cabinet') {
      var election = findById(state.elections, lastPoll.id);
      var rows = lastPoll.candidateIds.map(function (id) {
        var person = islanderById(id);
        var slot = null;
        (election ? election.parties : []).forEach(function (party) {
          if (party.leaderId === id) slot = party;
        });
        return {
          id: id,
          name: person ? displayName(person) : id,
          partyName: slotPartyDisplayName(slot, person ? displayName(person) : id),
          colour: partyColour(slot),
          votes: lastPoll.firstPrefs[id] || 0
        };
      }).sort(function (a, b) { return b.votes - a.votes || a.name.localeCompare(b.name); });
      var shares = document.createElement('div');
      shares.className = 'polling-shares';
      rows.forEach(function (row) {
        shares.appendChild(pollShareRow(
          row.partyName.indexOf('Independent (') === 0
            ? row.partyName : row.name + ' (' + row.partyName + ')',
          pollPercentText(row.votes, lastPoll.sampleSize) + ' first preferences, ' +
            row.votes + ' of ' + lastPoll.sampleSize,
          lastPoll.sampleSize ? row.votes / lastPoll.sampleSize * 100 : 0,
          row.colour));
      });
      body.appendChild(shares);
      var projection = document.createElement('p');
      projection.className = 'polling-projection';
      if (lastPoll.count.winner) {
        var winnerPerson = islanderById(lastPoll.count.winner);
        projection.textContent = 'MNN projection: ' +
          (winnerPerson ? displayName(winnerPerson) : lastPoll.count.winner) +
          (lastPoll.kind === 'cabinet'
            ? ' would be elected ' + leaderTitleOf(election) + ' on these sampled votes.'
            : ' would win on these sampled votes.');
      } else {
        projection.textContent = 'MNN projection: too close to call. The sampled preferential count is tied.';
      }
      if (lastPoll.count.winner && rows.length &&
          rows[0].id !== lastPoll.count.winner) {
        projection.textContent += ' ' + rows[0].partyName +
          ' leads first preferences, but the projected winner is decided after preferences are distributed.';
      }
      if (countUsedLot(lastPoll.count)) {
        projection.textContent +=
          ' Tied candidates were eliminated by lot in this sample.';
      }
      body.appendChild(projection);
    } else {
      var total = lastPoll.yes + lastPoll.no;
      var refShares = document.createElement('div');
      refShares.className = 'polling-shares';
      refShares.appendChild(pollShareRow('Yes',
        pollPercentText(lastPoll.yes, total) + ', ' + lastPoll.yes + ' of ' + total,
        total ? lastPoll.yes / total * 100 : 0, '#0b6e00'));
      refShares.appendChild(pollShareRow('No',
        pollPercentText(lastPoll.no, total) + ', ' + lastPoll.no + ' of ' + total,
        total ? lastPoll.no / total * 100 : 0, '#5b6470'));
      body.appendChild(refShares);
      var refProjection = document.createElement('p');
      refProjection.className = 'polling-projection';
      if (lastPoll.yes > lastPoll.no) {
        refProjection.textContent = 'MNN projection: Yes would win on these sampled votes.';
      } else if (lastPoll.no > lastPoll.yes) {
        refProjection.textContent = 'MNN projection: No would win on these sampled votes.';
      } else {
        refProjection.textContent = 'MNN projection: the sampled votes are tied, so there is no projected winner.';
      }
      body.appendChild(refProjection);
    }

    var reliability = document.createElement('p');
    reliability.className = 'field-hint polling-reliability';
    reliability.textContent = pollReliabilityNote(lastPoll.sampleSize);
    body.appendChild(reliability);
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn btn-secondary polling-again-btn';
    again.textContent = 'Poll again with a new sample';
    again.addEventListener('click', function () { conductPoll(); });
    body.appendChild(again);
    container.appendChild(body);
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
    renderReferendumIdeologyStances();
    renderReferendumVoteMode();
    renderReferendumCountArea();
  }

