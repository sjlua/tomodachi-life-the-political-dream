/* The Political Dream: MNN results, share images, cabinet announcement, vote statistics.
   Classic script, shared global scope, loaded in index.html
   order after app-foundation.js. */
'use strict';
if (window.__tlplCoreMismatch || !window.__tlplParts) {
  throw new Error('The Political Dream stopped: stale or missing app foundation. Reload the page.');
}
window.__tlplParts['results'] = 188;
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

  /* Share text always wraps in full. Key information such as
     slogans, policies, names and portfolios is never cut off
     with an ellipsis; layouts grow to fit the wrapped lines,
     and a single very long word is broken across lines. */
  function wrapShareText(value, maxChars) {
    var limit = Math.max(4, maxChars || 40);
    var words = String(value || '').trim().split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      while (word.length > limit) {
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      var next = line ? line + ' ' + word : word;
      if (next.length > limit && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    if (!lines.length) lines.push('');
    return lines;
  }

  function shareLineHeight(fontSize) {
    return Math.round(fontSize * 1.18);
  }

  function shareSvgTextLines(lines, x, y, fontSize, fill, weight, anchor) {
    var tspans = lines.map(function (line, index) {
      return '<tspan x="' + x + '" dy="' + (index ? shareLineHeight(fontSize) : 0) + '">' + escapeShareText(line) + '</tspan>';
    }).join('');
    return '<text x="' + x + '" y="' + y + '" fill="' + fill + '" font-family="Arial, Helvetica, sans-serif" font-size="' + fontSize + '" font-weight="' + weight + '" text-anchor="' + (anchor || 'start') + '">' + tspans + '</text>';
  }

  function shareSvgText(value, x, y, fontSize, fill, weight, maxChars, maxLines, anchor) {
    return shareSvgTextLines(wrapShareText(value, maxChars), x, y, fontSize, fill, weight, anchor);
  }

  function shareSvgAsset(svg, x, y, width, height) {
    svg.setAttribute('x', String(x));
    svg.setAttribute('y', String(y));
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    return new XMLSerializer().serializeToString(svg);
  }

  /* Share images sit on a white card, so bars, stripes and party
     text use the chart-safe colour for white. Party logos keep
     the exact colour, as their emblem carries contrasting ink. */
  function shareSafeColour(colour) {
    return chartSafeColour(
      /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_PARTY_COLOURS[0],
      CHART_CARD_LIGHT, 4.5);
  }

  /* The MNN reporter for a counted result. The reporter is chosen
     once, when the result is first shown or shared, then stored on
     the result record (reporterId, reporterName and the countedAt
     it belongs to), so reopening, rerendering, save and load, and
     sharing always show the same Mii. Editing parties or residents
     afterwards cannot change the byline, and a recount (a new
     countedAt) picks afresh. Older counted results with no stored
     reporter settle on one the first time they are shown. The
     choice itself is deterministic: eligible islanders (not a
     candidate, and not in a party where possible) sorted by id,
     picked by a hash of the item id, so islander order in the save
     does not matter either. */
  function reporterForResult(item, candidateIds) {
    if (!item || !item.countedAt) return null;
    if (item.reporterName && item.reporterCountedAt === item.countedAt) {
      return {
        id: item.reporterId || '',
        name: item.reporterName,
        person: item.reporterId ? islanderById(item.reporterId) : null
      };
    }
    var candidates = candidateIds || [];
    var partyAffiliates = Object.create(null);
    (item.parties || []).concat(state.parties || []).forEach(function (party) {
      if (party.leaderId) partyAffiliates[party.leaderId] = true;
      (party.memberIds || []).forEach(function (id) {
        partyAffiliates[id] = true;
      });
    });
    var byIdOrder = function (a, b) {
      return String(a.id).localeCompare(String(b.id));
    };
    var pool = state.islanders.filter(function (islander) {
      return candidates.indexOf(islander.id) === -1 &&
        !partyAffiliates[islander.id];
    }).sort(byIdOrder);
    if (!pool.length) {
      pool = state.islanders.filter(function (islander) {
        return candidates.indexOf(islander.id) === -1;
      }).sort(byIdOrder);
    }
    if (!pool.length) pool = state.islanders.slice().sort(byIdOrder);
    if (!pool.length) return null;
    var seed = String(item.id || item.name || item.question || 'result');
    var hash = 0;
    for (var i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    var chosen = pool[hash % pool.length];
    item.reporterId = chosen.id;
    item.reporterName = displayName(chosen);
    item.reporterCountedAt = item.countedAt;
    save();
    return { id: chosen.id, name: item.reporterName, person: chosen };
  }

  function reporterForElection(election) {
    return reporterForResult(election, getCandidateIds(election));
  }

  /* A "Reported by" byline element, or null when there is no
     reporter (no islanders). The name is the stored snapshot, so
     it survives the reporter being renamed or removed. */
  function reporterByline(item, candidateIds) {
    var reporter = candidateIds
      ? reporterForResult(item, candidateIds)
      : reporterForElection(item);
    if (!reporter) return null;
    var byline = document.createElement('div');
    byline.className = 'mnn-reporter';
    if (reporter.person) {
      byline.appendChild(createTemplateAvatar(reporter.person, 'small'));
    }
    var text = document.createElement('span');
    text.textContent = 'Reported by ' + reporter.name;
    byline.appendChild(text);
    return byline;
  }

  /* Cabinet share image: the ministry is the point, so every
     portfolio and minister is listed in two columns and the
     image grows with the cabinet instead of dropping anyone.
     Before formation it says President-elect and cabinet to be
     announced; a converted government lists its ministry with
     no invented vote figures. */
  function cabinetShareInfoLines(election) {
    var snapshots = election && election.formation
      ? (election.formation.governingParties || [])
      : [presidentSlotOf(election) || {}];
    var lines = [];
    snapshots.forEach(function (snapshot) {
      var party = partyInfoWithFallback(snapshot, election);
      if (party.isIndependent || (!party.slogan && !party.policy)) return;
      var partyName = party.name ||
        slotPartyDisplayName(presidentSlotOf(election), election.winnerName);
      if (party.slogan) lines.push(partyName + ': "' + party.slogan + '"');
      if (party.policy) lines.push((party.policyLabel || 'Presidential policy') + ': ' + party.policy);
    });
    var tracker = policyTrackerState(election);
    if (tracker && tracker.recorded) {
      lines.push('Policy status: ' + policyStatusLabel(tracker.status));
    }
    return lines;
  }

  function cabinetShareEntries(election) {
    var formation = election.formation || null;
    if (!formation) return [];
    var record = governmentRecordFor(election);
    return (formation.cabinet || []).map(function (entry) {
      var current = null;
      if (record) {
        record.cabinet.forEach(function (cabinetEntry) {
          if (cabinetEntry.portfolioId === entry.id) current = cabinetEntry;
        });
      }
      var holder = current ? current.holder : null;
      var displayHolder = holder || (record && record.endReason && current ? current.lastHolder : null);
      var ministerName = displayHolder ? displayHolder.holderName : 'Vacant';
      var partyName = displayHolder
        ? partyDisplayName(displayHolder.party, displayHolder.holderName)
        : '';
      return {
        title: entry.title,
        ministerLine: ministerName + (partyName ? ' · ' + partyName : ''),
        colour: shareSafeColour(displayHolder ? partyColour(displayHolder.party) : entry.colour),
        titleLines: wrapShareText(entry.title, 50),
        ministerLines: wrapShareText(
          ministerName + (partyName ? ' · ' + partyName : ''), 44)
      };
    });
  }

  /* Cabinet share layout is measured from the wrapped text, so
     the image is exactly as tall as its content: full slogan
     and policy lines, every portfolio, then the footer, with
     no blank bottom half. */
  function cabinetShareModel(election) {
    var formation = election.formation || null;
    var record = formation ? governmentRecordFor(election) : null;
    var presidentName = formation
      ? (formation.presidentName || election.winnerName || leaderTitleOf(election) + ' to be appointed')
      : (election.winnerName || leaderElectLabel(election));
    var presidentParty = null;
    if (formation) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) presidentParty = party;
      });
    } else {
      var slot = presidentSlotOf(election);
      presidentParty = slot ? {
        name: slotPartyDisplayName(slot, presidentName),
        colour: partyColour(slot), logoId: slot.logoId,
        isIndependent: isIndependentSlot(slot)
      } : null;
    }
    var presidentPartyName = presidentParty
      ? partyDisplayName(presidentParty, presidentName)
      : independentDisplayName(presidentName);
    var governingNames = record ? governingPartyNames(record) : [];
    var headline = formation
      ? joinNames(governingNames) + (governingNames.length > 1 ? ' form government' : ' forms government')
      : presidentName + ' elected ' + (election.winnerTitle || 'President');
    var headlineLines = wrapShareText(headline, 42);
    var presidentLines = wrapShareText(
      (election.winnerTitle || 'President') + ': ' + presidentName +
      ' (' + presidentPartyName + ')', 80);
    var infoBlocks = cabinetShareInfoLines(election).map(function (line) {
      return wrapShareText(line, 96);
    });
    var result = election.countResult;
    var cabinetSwingLine = swingSummaryLine(electoralSwingFor(election));
    var resultText = result && result.formal
      ? result.formal + ' formal votes in ' + election.name +
        ' · ' + (result.formal + (Number(result.informal) || 0)) + ' of ' +
        electorateSizeFor(election,
          result.formal + (Number(result.informal) || 0)) + ' ballots cast' +
        (cabinetSwingLine ? '. ' + cabinetSwingLine : '')
      : election.convertedFromSeats
        ? 'Converted from the seat results of ' + election.name +
          '. The seat winners became the cabinet, with portfolios named ' +
          'from their seats, so the government carried on without a new vote.'
        : '';
    var resultLines = resultText ? wrapShareText(resultText, 96) : [];
    var y = 282;
    var headlineY = y;
    y += headlineLines.length * shareLineHeight(36) + 18;
    var presidentY = y;
    y += presidentLines.length * shareLineHeight(20) + 12;
    var infoYs = infoBlocks.map(function (lines) {
      var blockY = y;
      y += lines.length * shareLineHeight(17) + 8;
      return blockY;
    });
    var resultY = resultLines.length ? y : 0;
    if (resultLines.length) y += resultLines.length * shareLineHeight(17) + 8;
    var ministryTitleY = y + 28;
    var entries = cabinetShareEntries(election);
    var rowHeights = [];
    for (var i = 0; i < entries.length; i += 2) {
      var pair = entries.slice(i, i + 2);
      rowHeights.push(Math.max.apply(null, pair.map(function (entry) {
        return 30 + entry.titleLines.length * shareLineHeight(17) +
          entry.ministerLines.length * shareLineHeight(20);
      })));
    }
    var ministryTop = ministryTitleY + 24;
    var ministryBottom = formation
      ? ministryTop + rowHeights.reduce(function (sum, h) { return sum + h; }, 0)
      : ministryTitleY + 64;
    var footerY = ministryBottom + 52;
    return {
      formation: formation, record: record,
      presidentName: presidentName, presidentParty: presidentParty,
      headlineLines: headlineLines, headlineY: headlineY,
      presidentLines: presidentLines, presidentY: presidentY,
      infoBlocks: infoBlocks, infoYs: infoYs,
      resultLines: resultLines, resultY: resultY,
      ministryTitleY: ministryTitleY, ministryTop: ministryTop,
      entries: entries, rowHeights: rowHeights,
      footerY: footerY, height: footerY + 72
    };
  }

  function cabinetShareHeight(election) {
    return cabinetShareModel(election).height;
  }

  function createCabinetShareSvg(election) {
    var model = cabinetShareModel(election);
    var height = model.height;
    var formation = model.formation;
    var presidentParty = model.presidentParty;
    var presidentColour = shareSafeColour(presidentParty ? partyColour(presidentParty) : '');
    var counted = election.countedAt ? new Date(election.countedAt) : new Date();
    var dateLabel = counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var islandLabel = state.islandName || 'Your island';
    var islandLines = wrapShareText(islandLabel, 22);
    var reporter = reporterForElection(election);
    var reporterLines = reporter
      ? wrapShareText('Reported by ' + reporter.name + ', MNN', 52) : [];
    var footerIslandLines = wrapShareText('Mii News Network · ' + islandLabel, 52);
    var presidentLogo = presidentParty && !presidentParty.isIndependent
      ? shareSvgAsset(createPartyLogo(partyColour(presidentParty), presidentParty.logoId), 88, 215, 72, 72) : '';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1070, 20, 86, 58);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="share-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8eef8"/><stop offset="1" stop-color="#f8fafc"/></linearGradient></defs>',
      '<rect width="1200" height="' + height + '" fill="url(#share-bg)"/>',
      '<rect width="1200" height="102" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 64, 40, '#ffffff', 800, 18),
      '<rect x="260" y="34" width="74" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 297, 57, 18, '#ffffff', 800, 6, 1, 'middle'),
      shareSvgTextLines(islandLines, 1045,
        islandLines.length > 1 ? 42 : 58, 19, '#ffffff', 700, 'end'),
      islandFlag,
      '<rect y="102" width="1200" height="44" fill="#c62828"/>',
      shareSvgText('OFFICIAL ELECTION RESULT', 58, 131, 16, '#ffffff', 800, 28),
      shareSvgText(dateLabel, 1140, 131, 16, '#ffffff', 700, 24, 1, 'end'),
      '<rect x="52" y="174" width="1096" height="' + (height - 220) + '" rx="24" fill="#ffffff"/>',
      '<rect x="52" y="174" width="10" height="' + (height - 220) + '" rx="5" fill="' + presidentColour + '"/>',
      presidentLogo,
      shareSvgText(formation ? 'NEW GOVERNMENT' : 'PRESIDENT-ELECT', 180, 236, 15, presidentColour, 800, 24),
      shareSvgTextLines(model.headlineLines, 180, model.headlineY, 36, '#142033', 800),
      shareSvgTextLines(model.presidentLines, 180, model.presidentY, 20, '#536174', 600)
    ];
    model.infoBlocks.forEach(function (lines, index) {
      parts.push(shareSvgTextLines(lines, 180, model.infoYs[index], 17, '#536174', 600));
    });
    if (model.resultLines.length) {
      parts.push(shareSvgTextLines(model.resultLines, 180, model.resultY, 17, '#536174', 600));
    }
    parts.push(shareSvgText('THE NEW MINISTRY', 88, model.ministryTitleY, 16, presidentColour, 800, 24));
    if (!formation) {
      parts.push(shareSvgText('Cabinet to be announced', 88, model.ministryTitleY + 52, 24, '#142033', 700, 40));
    } else {
      var rowY = model.ministryTop;
      model.entries.forEach(function (entry, index) {
        var column = index % 2;
        var row = Math.floor(index / 2);
        var x = 88 + column * 540;
        var y = model.ministryTop + model.rowHeights.slice(0, row)
          .reduce(function (sum, h) { return sum + h; }, 0);
        parts.push('<rect x="' + x + '" y="' + y + '" width="8" height="' +
          (model.rowHeights[row] - 18) + '" rx="4" fill="' + entry.colour + '"/>');
        parts.push(shareSvgTextLines(entry.titleLines, x + 24, y + 24, 17, entry.colour, 800));
        parts.push(shareSvgTextLines(entry.ministerLines, x + 24,
          y + 24 + entry.titleLines.length * shareLineHeight(17) + 10,
          20, '#142033', 700));
      });
    }
    if (reporter) {
      parts.push(shareSvgTextLines(reporterLines, 88, model.footerY, 16, '#536174', 600));
    }
    parts.push(shareSvgTextLines(footerIslandLines, 1140, model.footerY, 16, '#536174', 600, 'end'));
    parts.push('</svg>');
    return parts.join('');
  }

  function mnnShareModel(election) {
    var result = election && election.countResult;
    if (!result || !result.winner) throw new Error('Election results are not available.');
    result = resultWithTcp(result, electionBallots(election),
      getCandidateIds(election));
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || 'Winner');
    var winnerParty = election.parties.filter(function (party) { return party.leaderId === result.winner; })[0] || null;
    var resultRounds = Array.isArray(result.rounds) ? result.rounds : [];
    var firstCounts = resultRounds[0] && resultRounds[0].counts ? resultRounds[0].counts : {};
    var totalVotes = Number(result.formal) || 0;
    var ranked = getCandidateIds(election).map(function (id) {
      var person = islanderById(id);
      var name = person ? person.name
        : (recordedCandidateName(election, id) || 'Candidate');
      return { id: id, name: name, nameLines: wrapShareText(name, 62),
        votes: Number(firstCounts[id]) || 0,
        party: election.parties.filter(function (slot) { return slot.leaderId === id; })[0] || null };
    }).sort(function (a, b) { return b.votes - a.votes; }).slice(0, 3);
    var islandLabel = state.islandName || 'Your island';
    var winnerTitle = election.winnerTitle || 'Mayor';
    var reporter = reporterForElection(election);
    var winnerLines = wrapShareText(winnerName, 28);
    var electedLines = wrapShareText(
      'Elected ' + (winnerTitle ? 'as ' + winnerTitle : '') + ' of ' + islandLabel, 56);
    var shareTracker = policyTrackerState(election);
    var partyLines = wrapShareText(slotPartyDisplayName(winnerParty, winnerName) +
      (shareTracker && shareTracker.recorded
        ? ' · Policy: ' + policyStatusLabel(shareTracker.status) : ''), 56);
    var reporterLines = reporter
      ? wrapShareText('MNN REPORTER · ' + reporter.name, 58) : [];
    var y = 282;
    var winnerY = y;
    y += winnerLines.length * shareLineHeight(38) + 14;
    var electedY = y;
    y += electedLines.length * shareLineHeight(19) + 8;
    var partyY = y;
    y += partyLines.length * shareLineHeight(18) + 14;
    var reporterY = reporter ? y + 6 : 0;
    if (reporter) y += reporterLines.length * shareLineHeight(14) + 16;
    var leadersTitleY = Math.max(436, y + 18);
    var rowY = leadersTitleY + 30;
    ranked.forEach(function (candidate) {
      candidate.y = rowY;
      rowY += candidate.nameLines.length * shareLineHeight(17) + 42;
    });
    var leftBottom = rowY;
    var finalists = result.tcp && Array.isArray(result.tcp.candidates) ? result.tcp.candidates : [];
    var tcp = null;
    if (finalists.length === 2) {
      var tcpA = finalists[0] === result.winner ? finalists[0] : finalists[1];
      var tcpB = tcpA === finalists[0] ? finalists[1] : finalists[0];
      var personA = islanderById(tcpA);
      var personB = islanderById(tcpB);
      tcp = {
        a: tcpA, b: tcpB,
        votesA: Number(result.tcp.counts[tcpA]) || 0,
        votesB: Number(result.tcp.counts[tcpB]) || 0,
        nameALines: wrapShareText(personA ? personA.name
          : (recordedCandidateName(election, tcpA) || 'Winner'), 34),
        nameBLines: wrapShareText(personB ? personB.name
          : (recordedCandidateName(election, tcpB) || 'Runner-up'), 34),
        partyA: election.parties.filter(function (party) { return party.leaderId === tcpA; })[0],
        partyB: election.parties.filter(function (party) { return party.leaderId === tcpB; })[0]
      };
      tcp.total = tcp.votesA + tcp.votesB;
      tcp.shareA = tcp.total ? tcp.votesA / tcp.total * 100 : 50;
      tcp.namesHeight = Math.max(tcp.nameALines.length, tcp.nameBLines.length) *
        shareLineHeight(12);
    }
    var snapshotBottom = tcp ? 548 + tcp.namesHeight + 62 : 520;
    var swingLine = swingSummaryLine(electoralSwingFor(election));
    var swingLines = swingLine ? wrapShareText(swingLine, 88) : [];
    var swingY = Math.max(leftBottom, snapshotBottom) + 28;
    var footerY = swingY + swingLines.length * shareLineHeight(15) + 36;
    return {
      result: result, winnerName: winnerName, winnerParty: winnerParty,
      winnerColour: shareSafeColour(partyColour(winnerParty)),
      resultRounds: resultRounds, totalVotes: totalVotes, ranked: ranked,
      islandLabel: islandLabel, islandLines: wrapShareText(islandLabel, 22),
      reporter: reporter, winnerLines: winnerLines, winnerY: winnerY,
      electedLines: electedLines, electedY: electedY,
      partyLines: partyLines, partyY: partyY,
      reporterLines: reporterLines, reporterY: reporterY,
      leadersTitleY: leadersTitleY, tcp: tcp,
      snapshotBottom: snapshotBottom, swingLines: swingLines, swingY: swingY, footerY: footerY,
      height: footerY + 68
    };
  }

  function mnnShareHeight(election) {
    return isCabinetElection(election)
      ? cabinetShareHeight(election)
      : mnnShareModel(election).height;
  }

  function mnnShareModel(election) {
    var result = election && election.countResult;
    if (!result || !result.winner) throw new Error('Election results are not available.');
    result = resultWithTcp(result, electionBallots(election),
      getCandidateIds(election));
    var winner = islanderById(result.winner);
    var winnerName = winner ? winner.name : (election.winnerName || 'Winner');
    var winnerParty = election.parties.filter(function (party) { return party.leaderId === result.winner; })[0] || null;
    var resultRounds = Array.isArray(result.rounds) ? result.rounds : [];
    var firstCounts = resultRounds[0] && resultRounds[0].counts ? resultRounds[0].counts : {};
    var totalVotes = Number(result.formal) || 0;
    var ranked = getCandidateIds(election).map(function (id) {
      var person = islanderById(id);
      var name = person ? person.name
        : (recordedCandidateName(election, id) || 'Candidate');
      return { id: id, name: name, nameLines: wrapShareText(name, 62),
        votes: Number(firstCounts[id]) || 0,
        party: election.parties.filter(function (slot) { return slot.leaderId === id; })[0] || null };
    }).sort(function (a, b) { return b.votes - a.votes; }).slice(0, 3);
    var islandLabel = state.islandName || 'Your island';
    var winnerTitle = election.winnerTitle || 'Mayor';
    var reporter = reporterForElection(election);
    var winnerLines = wrapShareText(winnerName, 28);
    var electedLines = wrapShareText(
      'Elected ' + (winnerTitle ? 'as ' + winnerTitle : '') + ' of ' + islandLabel, 56);
    var shareTracker = policyTrackerState(election);
    var partyLines = wrapShareText(slotPartyDisplayName(winnerParty, winnerName) +
      (shareTracker && shareTracker.recorded
        ? ' · Policy: ' + policyStatusLabel(shareTracker.status) : ''), 56);
    var reporterLines = reporter
      ? wrapShareText('MNN REPORTER · ' + reporter.name, 58) : [];
    var y = 282;
    var winnerY = y;
    y += winnerLines.length * shareLineHeight(38) + 14;
    var electedY = y;
    y += electedLines.length * shareLineHeight(19) + 8;
    var partyY = y;
    y += partyLines.length * shareLineHeight(18) + 14;
    var reporterY = reporter ? y + 6 : 0;
    if (reporter) y += reporterLines.length * shareLineHeight(14) + 16;
    var leadersTitleY = Math.max(436, y + 18);
    var rowY = leadersTitleY + 30;
    ranked.forEach(function (candidate) {
      candidate.y = rowY;
      rowY += candidate.nameLines.length * shareLineHeight(17) + 42;
    });
    var leftBottom = rowY;
    var finalists = result.tcp && Array.isArray(result.tcp.candidates) ? result.tcp.candidates : [];
    var tcp = null;
    if (finalists.length === 2) {
      var tcpA = finalists[0] === result.winner ? finalists[0] : finalists[1];
      var tcpB = tcpA === finalists[0] ? finalists[1] : finalists[0];
      var personA = islanderById(tcpA);
      var personB = islanderById(tcpB);
      tcp = {
        a: tcpA, b: tcpB,
        votesA: Number(result.tcp.counts[tcpA]) || 0,
        votesB: Number(result.tcp.counts[tcpB]) || 0,
        nameALines: wrapShareText(personA ? personA.name
          : (recordedCandidateName(election, tcpA) || 'Winner'), 34),
        nameBLines: wrapShareText(personB ? personB.name
          : (recordedCandidateName(election, tcpB) || 'Runner-up'), 34),
        partyA: election.parties.filter(function (party) { return party.leaderId === tcpA; })[0],
        partyB: election.parties.filter(function (party) { return party.leaderId === tcpB; })[0]
      };
      tcp.total = tcp.votesA + tcp.votesB;
      tcp.shareA = tcp.total ? tcp.votesA / tcp.total * 100 : 50;
      tcp.namesHeight = Math.max(tcp.nameALines.length, tcp.nameBLines.length) *
        shareLineHeight(12);
    }
    var snapshotBottom = tcp ? 548 + tcp.namesHeight + 62 : 520;
    var swingLine = swingSummaryLine(electoralSwingFor(election));
    var swingLines = swingLine ? wrapShareText(swingLine, 88) : [];
    var swingY = Math.max(leftBottom, snapshotBottom) + 28;
    var footerY = swingY + swingLines.length * shareLineHeight(15) + 36;
    return {
      result: result, winnerName: winnerName, winnerParty: winnerParty,
      winnerColour: shareSafeColour(partyColour(winnerParty)),
      resultRounds: resultRounds, totalVotes: totalVotes, ranked: ranked,
      islandLabel: islandLabel, islandLines: wrapShareText(islandLabel, 22),
      reporter: reporter, winnerLines: winnerLines, winnerY: winnerY,
      electedLines: electedLines, electedY: electedY,
      partyLines: partyLines, partyY: partyY,
      reporterLines: reporterLines, reporterY: reporterY,
      leadersTitleY: leadersTitleY, tcp: tcp,
      snapshotBottom: snapshotBottom, swingLines: swingLines, swingY: swingY, footerY: footerY,
      height: footerY + 40
    };
  }

  function mnnShareHeight(election) {
    return isCabinetElection(election)
      ? cabinetShareHeight(election)
      : mnnShareModel(election).height;
  }

  function createMnnShareSvg(election) {
    if (election && isCabinetElection(election)) {
      return createCabinetShareSvg(election);
    }
    var model = mnnShareModel(election);
    var height = model.height;
    var counted = election.countedAt ? new Date(election.countedAt) : new Date();
    var dateLabel = counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var winnerLogo = model.winnerParty ? shareSvgAsset(createPartyLogo(partyColour(model.winnerParty), model.winnerParty.logoId), 88, 215, 72, 72) : '';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1070, 20, 86, 58);
    var tcpBarY = model.tcp ? 548 + model.tcp.namesHeight + 10 : 0;
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="share-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8eef8"/><stop offset="1" stop-color="#f8fafc"/></linearGradient>' +
        (model.tcp ? '<clipPath id="tcp-share-clip"><rect x="835" y="' + tcpBarY + '" width="250" height="14" rx="7"/></clipPath>' : '') + '</defs>',
      '<rect width="1200" height="' + height + '" fill="url(#share-bg)"/>',
      '<rect width="1200" height="102" fill="#1565c0"/>',
      shareSvgText('Mii News', 58, 64, 40, '#ffffff', 800, 18),
      '<rect x="260" y="34" width="74" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 297, 57, 18, '#ffffff', 800, 6, 1, 'middle'),
      shareSvgTextLines(model.islandLines, 1045,
        model.islandLines.length > 1 ? 42 : 58, 19, '#ffffff', 700, 'end'),
      islandFlag,
      '<rect y="102" width="1200" height="44" fill="#c62828"/>',
      shareSvgText('OFFICIAL ELECTION RESULT', 58, 131, 16, '#ffffff', 800, 28),
      shareSvgText(dateLabel, 1140, 131, 16, '#ffffff', 700, 24, 1, 'end'),
      '<rect x="52" y="174" width="1096" height="' + (height - 220) + '" rx="24" fill="#ffffff"/>',
      '<rect x="52" y="174" width="10" height="' + (height - 220) + '" rx="5" fill="' + model.winnerColour + '"/>',
      winnerLogo,
      shareSvgText('ELECTION WINNER', 180, 236, 15, model.winnerColour, 800, 24),
      shareSvgTextLines(model.winnerLines, 180, model.winnerY, 38, '#142033', 800),
      shareSvgTextLines(model.electedLines, 180, model.electedY, 19, '#536174', 600),
      shareSvgTextLines(model.partyLines, 180, model.partyY, 18, model.winnerColour, 700),
      model.reporter ? '<circle cx="98" cy="' + (model.reporterY - 6) + '" r="15" fill="' + model.winnerColour + '"/>' : '',
      model.reporter ? shareSvgText(model.reporter.name.trim().charAt(0).toUpperCase(), 98, model.reporterY, 16, inkOn(model.winnerColour), 800, 1, 1, 'middle') : '',
      model.reporter ? shareSvgTextLines(model.reporterLines, 122, model.reporterY, 14, '#536174', 700) : '',
      shareSvgText('FIRST-PREFERENCE LEADERS', 88, model.leadersTitleY, 14, '#536174', 800, 28),
      '<rect x="805" y="210" width="310" height="' + (model.snapshotBottom - 186) + '" rx="20" fill="#f3f6fb"/>',
      shareSvgText('COUNT SNAPSHOT', 835, 246, 14, '#536174', 800, 24)
    ];
    model.ranked.forEach(function (candidate) {
      var percentage = model.totalVotes ? candidate.votes / model.totalVotes * 100 : 0;
      var colour = shareSafeColour(partyColour(candidate.party));
      var barWidth = Math.max(0, Math.min(640, 640 * percentage / 100));
      var barY = candidate.y + candidate.nameLines.length * shareLineHeight(17) + 6;
      parts.push(shareSvgTextLines(candidate.nameLines, 88, candidate.y, 17, '#142033', 700));
      parts.push(shareSvgText(candidate.votes + ' · ' + percentage.toFixed(1) + '%', 760, candidate.y, 16, '#536174', 700, 18, 1, 'end'));
      parts.push('<rect x="88" y="' + barY + '" width="640" height="12" rx="6" fill="#e7edf5"/>');
      parts.push('<rect x="88" y="' + barY + '" width="' + barWidth.toFixed(1) + '" height="12" rx="6" fill="' + colour + '"/>');
    });
    [
      { y: 282, value: String(model.totalVotes), label: 'FORMAL VOTES' },
      { y: 366, value: String(getCandidateIds(election).length), label: 'CANDIDATES' },
      { y: 450, value: String(model.resultRounds.length), label: 'COUNT ROUNDS' }
    ].forEach(function (stat) {
      parts.push('<rect x="835" y="' + (stat.y - 20) + '" width="250" height="66" rx="14" fill="#ffffff"/>');
      parts.push(shareSvgText(stat.label, 855, stat.y, 12, '#68778d', 800, 20));
      parts.push(shareSvgText(stat.value, 855, stat.y + 28, 24, '#142033', 800, 12));
    });
    if (model.tcp) {
      var tcp = model.tcp;
      parts.push(shareSvgText('TWO-CANDIDATE PREFERRED', 835, 524, 12, '#68778d', 800, 30));
      parts.push(shareSvgTextLines(tcp.nameALines, 835, 548, 12, '#142033', 700));
      parts.push(shareSvgTextLines(tcp.nameBLines, 1085, 548, 12, '#142033', 700, 'end'));
      parts.push('<rect x="835" y="' + tcpBarY + '" width="250" height="14" rx="7" fill="#e7edf5"/>');
      parts.push('<g clip-path="url(#tcp-share-clip)">');
      parts.push('<rect x="835" y="' + tcpBarY + '" width="' + (250 * tcp.shareA / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcp.partyA)) + '"/>');
      parts.push('<rect x="' + (835 + 250 * tcp.shareA / 100).toFixed(1) + '" y="' + tcpBarY + '" width="' + (250 * (100 - tcp.shareA) / 100).toFixed(1) + '" height="14" fill="' + shareSafeColour(partyColour(tcp.partyB)) + '"/>');
      parts.push('</g>');
      parts.push(shareSvgText(tcp.votesA + ' votes · ' + tcp.shareA.toFixed(1) + '%', 835, tcpBarY + 38, 11, '#536174', 700, 22));
      parts.push(shareSvgText(tcp.votesB + ' votes · ' + (100 - tcp.shareA).toFixed(1) + '%', 1085, tcpBarY + 38, 11, '#536174', 700, 22, 1, 'end'));
    }
    if (model.swingLines && model.swingLines.length) {
      parts.push(shareSvgTextLines(model.swingLines, 88, model.swingY, 15, '#536174', 600));
    }
    parts.push(shareSvgText('Mii News Network · The Political Dream', 600, model.footerY, 13, '#68778d', 600, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
  }

  function lineupShareModel(election) {
    var candidates = election.parties.slice(0, election.candidateCount).map(function (party, index) {
      var leader = islanderById(party.leaderId);
      /* Counted lineups read the name snapshot from count time,
         so a later rename or deletion never rewrites them.
         Uncounted lineups stay live. Party name, colour and
         logo already come from the election slot snapshot. */
      var name = electionIsCounted(election) && party.candidateName
        ? party.candidateName
        : (leader ? leader.name
          : (party.candidateName || 'Candidate'));
      var partyName = slotPartyDisplayName(party, leader ? leader.name : name);
      return {
        number: index + 1, name: name, partyName: partyName,
        nameLines: wrapShareText(name, 26),
        partyLines: wrapShareText(partyName, 34),
        colour: partyColour(party),
        safeColour: shareSafeColour(partyColour(party)),
        logoId: party.logoId
      };
    });
    var nameLines = wrapShareText(election.name, 52);
    var metaLines = wrapShareText(
      (election.winnerTitle || 'Mayor') + ' · ' + candidates.length + ' candidates', 44);
    var islandLines = wrapShareText(state.islandName || 'Your island', 30);
    var headerHeight = Math.max(
      nameLines.length * shareLineHeight(22),
      metaLines.length * shareLineHeight(15)) + 24;
    var cardTop = 176 + headerHeight + 28;
    var rowHeights = [];
    for (var i = 0; i < candidates.length; i += 2) {
      rowHeights.push(Math.max.apply(null, candidates.slice(i, i + 2).map(function (candidate) {
        return 82 + candidate.nameLines.length * shareLineHeight(27) +
          candidate.partyLines.length * shareLineHeight(17);
      })));
    }
    var cardsBottom = cardTop + rowHeights.reduce(function (sum, h) { return sum + h; }, 0) +
      Math.max(0, rowHeights.length - 1) * 18;
    return {
      candidates: candidates, nameLines: nameLines, metaLines: metaLines,
      islandLines: islandLines, headerHeight: headerHeight, cardTop: cardTop,
      rowHeights: rowHeights, height: cardsBottom + 82
    };
  }

  function lineupShareHeight(election) {
    return lineupShareModel(election).height;
  }

  function createLineupShareSvg(election) {
    if (!election || isConvertedCountedElection(election) ||
        !hasCompleteCandidateLineup(election)) {
      throw new Error('The candidate lineup is incomplete.');
    }
    var model = lineupShareModel(election);
    var height = model.height;
    var electionDate = election.countedAt || election.createdAt;
    var dateLabel = electionDate
      ? new Date(electionDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Date not recorded';
    var islandFlag = shareSvgAsset(createIslandFlag(getIslandFlagIndex()), 1076, 14, 72, 48);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' + height + '" viewBox="0 0 1200 ' + height + '">',
      '<defs><linearGradient id="lineup-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#101e42"/><stop offset="1" stop-color="#172b55"/></linearGradient></defs>',
      '<rect width="1200" height="' + height + '" fill="#eef2f8"/>',
      '<rect width="1200" height="76" fill="#1565c0"/>',
      shareSvgText('Mii News', 52, 50, 33, '#ffffff', 800, 18),
      '<rect x="239" y="21" width="66" height="34" rx="6" fill="none" stroke="#ffffff" stroke-width="2"/>',
      shareSvgText('MNN', 272, 44, 17, '#ffffff', 800, 6, 1, 'middle'),
      islandFlag,
      shareSvgTextLines(model.islandLines, 1060,
        model.islandLines.length > 1 ? 34 : 52, 16, '#ffffff', 700, 'end'),
      '<rect y="76" width="1200" height="40" fill="#c62828"/>',
      shareSvgText('ELECTION PREVIEW · CANDIDATE LINEUP', 52, 102, 15, '#ffffff', 800, 50),
      shareSvgText('ELECTION DATE · ' + dateLabel, 1148, 102, 15, '#ffffff', 700, 30, 1, 'end'),
      '<rect y="116" width="1200" height="' + (60 + model.headerHeight) + '" fill="url(#lineup-bg)"/>',
      shareSvgText('THE RACE IS ON', 52, 164, 40, '#ffffff', 800, 28),
      shareSvgTextLines(model.nameLines, 52, 201, 22, '#dbe7ff', 700),
      shareSvgTextLines(model.metaLines, 1148, 199, 15, '#9fc5ff', 700, 'end')
    ];
    model.candidates.forEach(function (candidate, index) {
      var column = index % 2;
      var row = Math.floor(index / 2);
      var x = 52 + column * 560;
      var y = model.cardTop + model.rowHeights.slice(0, row)
        .reduce(function (sum, h) { return sum + h + 18; }, 0);
      var rowHeight = model.rowHeights[row];
      var candidateNumber = String(candidate.number).padStart(2, '0');
      var logo = shareSvgAsset(createPartyLogo(candidate.colour, candidate.logoId),
        x + 50, y + Math.round((rowHeight - 76) / 2), 76, 76);
      parts.push('<rect x="' + x + '" y="' + y + '" width="536" height="' + rowHeight + '" rx="18" fill="#ffffff" stroke="#dbe3ef"/>');
      parts.push('<path d="M' + (x + 18) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + 18) + 'V' + (y + rowHeight - 18) + 'Q' + x + ' ' + (y + rowHeight) + ' ' + (x + 18) + ' ' + (y + rowHeight) + 'Z" fill="' + candidate.safeColour + '"/>');
      parts.push('<text x="' + (x + 506) + '" y="' + (y + rowHeight - 24) + '" fill="' + candidate.safeColour + '" fill-opacity="0.09" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="800" text-anchor="end">' + candidateNumber + '</text>');
      parts.push(logo);
      parts.push(shareSvgText('CANDIDATE ' + candidateNumber, x + 150, y + 34, 12, candidate.safeColour, 800, 18));
      parts.push(shareSvgTextLines(candidate.nameLines, x + 150, y + 70, 27, '#172033', 800));
      parts.push(shareSvgTextLines(candidate.partyLines, x + 150,
        y + 70 + candidate.nameLines.length * shareLineHeight(27) + 17,
        17, '#58677d', 700));
    });
    parts.push('<line x1="52" y1="' + (height - 43) + '" x2="1148" y2="' + (height - 43) + '" stroke="#d7dfeb" stroke-width="2"/>');
    parts.push(shareSvgText('MII NEWS NETWORK · THE POLITICAL DREAM', 600, height - 18, 12, '#52627a', 700, 42, 1, 'middle'));
    parts.push('</svg>');
    return parts.join('');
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
          canvas.toBlob(function (blob) {
            if (blob) resolve(blob);
            else reject(new Error('Share image could not be rendered.'));
          }, 'image/png');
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
      setDataStatus('Could not create or share the image. Try again.', true);
    });
  }

  /* ---------- Formation and the new ministry ----------

     After a President and government count, the election is in a
     President-elect state: the sitting government stays in
     office until the new government is formed here. Formation
     is one screen: tick the governing parties (the President's
     party always governs, coalition partners are the user's
     choice with no majority rule), then build the cabinet by
     naming portfolios and picking a minister for each. The
     draft lives outside island state until Form government is
     pressed, so re-rendering the host page keeps the choices. */
  var formationDrafts = {};

  function presidentSlotOf(election) {
    var slot = null;
    (election.parties || []).forEach(function (entry) {
      if (entry.leaderId === election.winnerId) slot = entry;
    });
    return slot;
  }

  function presidentPartyKeyOf(election) {
    if (election.formation && election.formation.presidentPartyKey) {
      return election.formation.presidentPartyKey;
    }
    var slot = presidentSlotOf(election);
    return slot ? governmentPartyKey(slot) : '';
  }

  function formationDraftFor(election) {
    var draft = formationDrafts[election.id];
    if (!draft) {
      draft = {
        partyKeys: [presidentPartyKeyOf(election)],
        cabinet: []
      };
      for (var i = 0; i < CABINET_DEFAULT_PORTFOLIOS; i++) {
        draft.cabinet.push({ title: '', ministerId: '' });
      }
      formationDrafts[election.id] = draft;
    }
    return draft;
  }

  /* Coalition choices: every saved party (a leaderless party can
     still join a coalition and supply ministers) and each
     independent who stood. The President's party is always in. */
  function coalitionOptionsFor(election) {
    var options = [];
    var seen = {};
    function add(key, label, colour, logoId, isIndependent, slogan, policy) {
      if (!key || seen[key]) return;
      seen[key] = true;
      options.push({
        key: key, label: label, colour: colour || '',
        logoId: typeof logoId === 'number' ? logoId : null,
        isIndependent: !!isIndependent,
        slogan: slogan || '', presidentialPolicy: policy || '', policy: policy || ''
      });
    }
    var presidentKey = presidentPartyKeyOf(election);
    var presidentSlot = presidentSlotOf(election);
    if (presidentKey) {
      add(presidentKey,
        slotPartyDisplayName(presidentSlot, election.winnerName),
        presidentSlot ? partyColour(presidentSlot) : '',
        presidentSlot ? presidentSlot.logoId : null,
        isIndependentPartyKey(presidentKey),
        presidentSlot ? partyInfoWithFallback(presidentSlot, election).slogan : '',
        presidentSlot ? partyInfoWithFallback(presidentSlot, election).policy : '');
    }
    state.parties.forEach(function (party) {
      add(party.id, party.name, partyColour(party), party.logoId, false, party.slogan, party.presidentialPolicy);
    });
    (election.parties || []).forEach(function (slot) {
      if (slot.partyId || !slot.leaderId) return;
      var person = islanderById(slot.leaderId);
      add(governmentPartyKey(slot),
        slotPartyDisplayName(slot, person ? person.name : ''),
        partyColour(slot), slot.logoId, isIndependentSlot(slot),
        slot.slogan, slot.policy);
    });
    return options;
  }

  /* Minister picker order: governing party members first, in
     party ranking order (Leader rank 1, Deputy Leader rank 2), then everyone else in
     name order. Party ranking is kept for this ordering. */
  function cabinetPickerOrder(election, partyKeys) {
    var ordered = [];
    var seen = {};
    function add(id) {
      if (!id || seen[id] || id === election.winnerId) return;
      var person = islanderById(id);
      if (!person) return;
      seen[id] = true;
      ordered.push(person);
    }
    partyKeys.forEach(function (partyKey) {
      if (isIndependentPartyKey(partyKey)) {
        add(partyKey.slice('independent:'.length));
        return;
      }
      var party = partyById(partyKey);
      if (party) {
        rankedMemberIds(party.memberIds || [], partyLeaderId(party), partyDeputyLeaderId(party)).forEach(add);
      } else {
        (election.parties || []).forEach(function (slot) {
          if (governmentPartyKey(slot) === partyKey) {
            rankedMemberIds(slot.memberIds || [], slotPartyLeaderId(slot) || slot.leaderId, slotPartyDeputyLeaderId(slot)).forEach(add);
          }
        });
      }
    });
    state.islanders.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name, 'en-AU', { sensitivity: 'base' });
    }).forEach(function (person) { add(person.id); });
    return ordered;
  }

  function ministerOptionLabel(person) {
    return islanderPickerLabel(person);
  }

  function formGovernment(election, draft) {
    var presidentBefore = sittingPresidentId();
    var check = validateCabinetFormation({
      presidentId: election.winnerId,
      presidentPartyKey: presidentPartyKeyOf(election),
      partyKeys: draft.partyKeys,
      cabinet: draft.cabinet
    });
    if (!check.ok) return check;
    election.formation = {
      formedAt: Date.now(),
      partyKeys: check.partyKeys,
      governingParties: check.partyKeys.map(function (partyKey) {
        return governingSnapshotFor(partyKey, election);
      }),
      presidentId: election.winnerId,
      presidentName: election.winnerName || '',
      presidentPartyKey: presidentPartyKeyOf(election),
      cabinet: draft.cabinet.map(function (entry, index) {
        var minister = islanderById(entry.ministerId);
        var partyKey = ministerPartyKeyFor(entry.ministerId);
        var snapshot = governingSnapshotFor(partyKey, election);
        return {
          id: 'portfolio-' + (index + 1) + '-' + uid('pf'),
          title: entry.title.trim(),
          displayTitle: entry.title.trim(),
          ministerId: entry.ministerId,
          ministerName: minister ? minister.name : '',
          ministerPartyKey: partyKey,
          ministerPartyName: snapshot.isIndependent ? 'Independent' : snapshot.name,
          colour: snapshot.colour,
          logoId: snapshot.logoId
        };
      })
    };
    delete formationDrafts[election.id];
    /* Formation is when the President-elect and chosen ministers
       actually take their roles, so it is when a sitting Mayor
       among them vacates the mayoralty. The count alone did not. */
    applyDualOfficeRuleAfterFormation(election);
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    return check;
  }

  function buildFormationUI(election, rerender) {
    var draft = formationDraftFor(election);
    var presidentKey = presidentPartyKeyOf(election);
    var wrap = document.createElement('div');
    wrap.className = 'gov-formation cabinet-formation';
    var title = document.createElement('h4');
    title.className = 'gov-formation-title';
    title.textContent = 'Form the government';
    wrap.appendChild(title);
    var intro = document.createElement('p');
    intro.className = 'field-hint';
    intro.textContent = (election.winnerName || 'The ' + leaderElectLabel(election)) +
      ' is the ' + leaderElectLabel(election) +
      '-elect. Choose who governs with them and build the cabinet. ' +
      'The current government stays in office until this government is formed.';
    wrap.appendChild(intro);

    var partiesField = document.createElement('fieldset');
    partiesField.className = 'gov-formation-parties';
    var partiesLegend = document.createElement('legend');
    partiesLegend.textContent = 'Governing parties';
    partiesField.appendChild(partiesLegend);
    var partiesHint = document.createElement('p');
    partiesHint.className = 'field-hint';
    partiesHint.textContent = 'Tick any parties or independents joining a coalition. Governing alone is fine too.';
    partiesField.appendChild(partiesHint);
    coalitionOptionsFor(election).forEach(function (option) {
      var label = document.createElement('label');
      label.className = 'gov-formation-party';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'gov-formation-party-input';
      input.value = option.key;
      input.checked = draft.partyKeys.indexOf(option.key) !== -1;
      input.disabled = option.key === presidentKey;
      input.setAttribute('aria-label', option.label +
        (option.key === presidentKey ? ' (the ' + leaderPossessive(election) + ' party, always in government)' : ''));
      input.addEventListener('change', function () {
        if (input.checked) {
          if (draft.partyKeys.indexOf(option.key) === -1) {
            draft.partyKeys.push(option.key);
          }
        } else {
          draft.partyKeys = draft.partyKeys.filter(function (key) {
            return key !== option.key;
          });
        }
        draft.confirmMayorVacate = false;
        rerender();
      });
      label.appendChild(input);
      if (!option.isIndependent && option.colour) {
        label.appendChild(createPartyLogo(option.colour, option.logoId, 'small'));
      }
      var labelText = document.createElement('span');
      labelText.className = 'gov-formation-party-name';
      labelText.textContent = option.label +
        (option.key === presidentKey ? ' · ' + leaderPossessive(election) + ' party' : '');
      var labelCopy = document.createElement('span');
      labelCopy.className = 'gov-formation-party-copy';
      labelCopy.appendChild(labelText);
      appendPartySloganPolicy(labelCopy, option, 'presidential');
      label.appendChild(labelCopy);
      partiesField.appendChild(label);
    });
    wrap.appendChild(partiesField);

    var cabinetField = document.createElement('fieldset');
    cabinetField.className = 'cabinet-builder';
    var cabinetLegend = document.createElement('legend');
    cabinetLegend.textContent = 'Cabinet';
    cabinetField.appendChild(cabinetLegend);
    var cabinetHint = document.createElement('p');
    cabinetHint.className = 'field-hint';
    cabinetHint.textContent = 'Name each portfolio and pick a minister. Any islander can be a minister; someone from outside the coalition is flagged, not blocked. Between ' +
      CABINET_MIN_PORTFOLIOS + ' and ' + CABINET_MAX_PORTFOLIOS + ' portfolios.';
    cabinetField.appendChild(cabinetHint);

    var datalist = document.createElement('datalist');
    datalist.id = 'portfolioSuggestions-' + election.id;
    PORTFOLIO_SUGGESTIONS.forEach(function (suggestion) {
      var option = document.createElement('option');
      option.value = suggestion;
      datalist.appendChild(option);
    });
    cabinetField.appendChild(datalist);

    var pickerOrder = cabinetPickerOrder(election, draft.partyKeys);
    draft.cabinet.forEach(function (entry, index) {
      var row = document.createElement('div');
      row.className = 'cabinet-builder-row';
      row.setAttribute('data-portfolio-index', String(index));
      var titleField = document.createElement('div');
      titleField.className = 'field cabinet-portfolio-field';
      var titleLabel = document.createElement('label');
      var titleInputId = 'cabinetPortfolio-' + election.id + '-' + index;
      titleLabel.setAttribute('for', titleInputId);
      titleLabel.textContent = 'Portfolio ' + (index + 1);
      titleField.appendChild(titleLabel);
      var titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.id = titleInputId;
      titleInput.className = 'cabinet-portfolio-input';
      titleInput.maxLength = 60;
      titleInput.placeholder = 'e.g. Minister for Beaches';
      titleInput.value = entry.title;
      titleInput.setAttribute('list', datalist.id);
      titleInput.addEventListener('input', function () {
        entry.title = titleInput.value;
      });
      titleInput.addEventListener('change', function () {
        entry.title = titleInput.value.trim();
        titleInput.value = entry.title;
      });
      titleField.appendChild(titleInput);
      row.appendChild(titleField);

      var ministerField = document.createElement('div');
      ministerField.className = 'field cabinet-minister-field';
      var ministerLabel = document.createElement('label');
      var ministerSelectId = 'cabinetMinister-' + election.id + '-' + index;
      ministerLabel.setAttribute('for', ministerSelectId);
      ministerLabel.textContent = 'Minister';
      ministerField.appendChild(ministerLabel);
      var ministerSelect = document.createElement('select');
      ministerSelect.id = ministerSelectId;
      ministerSelect.className = 'cabinet-minister-select';
      var none = document.createElement('option');
      none.value = '';
      none.textContent = 'Choose a minister';
      ministerSelect.appendChild(none);
      var chosenElsewhere = {};
      draft.cabinet.forEach(function (other, otherIndex) {
        if (otherIndex !== index && other.ministerId) {
          chosenElsewhere[other.ministerId] = true;
        }
      });
      pickerOrder.forEach(function (person) {
        var option = document.createElement('option');
        option.value = person.id;
        option.textContent = ministerOptionLabel(person);
        option.selected = entry.ministerId === person.id;
        option.disabled = !!chosenElsewhere[person.id];
        ministerSelect.appendChild(option);
      });
      ministerSelect.addEventListener('change', function () {
        entry.ministerId = ministerSelect.value;
        draft.confirmMayorVacate = false;
        rerender();
      });
      ministerField.appendChild(ministerSelect);
      row.appendChild(ministerField);

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-secondary cabinet-portfolio-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.disabled = draft.cabinet.length <= CABINET_MIN_PORTFOLIOS;
      removeBtn.setAttribute('aria-label', 'Remove portfolio ' + (index + 1) +
        (entry.title ? ' (' + entry.title + ')' : ''));
      removeBtn.addEventListener('click', function () {
        draft.cabinet.splice(index, 1);
        draft.confirmMayorVacate = false;
        rerender();
      });
      row.appendChild(removeBtn);

      if (entry.ministerId) {
        var ministerPartyKey = ministerPartyKeyFor(entry.ministerId);
        if (draft.partyKeys.indexOf(ministerPartyKey) === -1) {
          var flag = document.createElement('p');
          flag.className = 'field-hint cabinet-outside-flag';
          var minister = islanderById(entry.ministerId);
          flag.textContent = (minister ? displayName(minister) : 'This minister') +
            ' is outside the coalition.';
          row.appendChild(flag);
        }
      }
      cabinetField.appendChild(row);
    });

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-secondary cabinet-portfolio-add';
    addBtn.textContent = 'Add a portfolio';
    addBtn.disabled = draft.cabinet.length >= CABINET_MAX_PORTFOLIOS;
    addBtn.addEventListener('click', function () {
      draft.cabinet.push({ title: '', ministerId: '' });
      rerender();
      var inputs = document.querySelectorAll('.cabinet-portfolio-input');
      var last = inputs[inputs.length - 1];
      if (last) focusWithoutScroll(last);
    });
    cabinetField.appendChild(addBtn);
    wrap.appendChild(cabinetField);

    var error = document.createElement('div');
    error.className = 'field-error gov-formation-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    wrap.appendChild(error);

    function attemptFormGovernment() {
      draft.cabinet.forEach(function (entry) {
        entry.title = String(entry.title || '').trim();
      });
      var check = formGovernment(election, draft);
      if (!check.ok) {
        error.innerHTML = '';
        check.errors.forEach(function (message) {
          var line = document.createElement('p');
          line.textContent = message;
          error.appendChild(line);
        });
        error.hidden = false;
        revealElement(error);
        return;
      }
      rerender();
      renderMainPage();
    }
    /* Forming with the sitting Mayor as President or a minister
       vacates the mayoralty, so it asks once more with that
       stated. Changing any choice resets the confirmation. */
    var mayorConflict = formationMayorConflict(election, draft);
    if (mayorConflict && draft.confirmMayorVacate) {
      wrap.appendChild(confirmBlock(mayorConflict.text,
        'Form government', attemptFormGovernment, function () {
          draft.confirmMayorVacate = false;
          rerender();
        }));
    }
    var actions = document.createElement('div');
    actions.className = 'form-actions';
    var formBtn = document.createElement('button');
    formBtn.type = 'button';
    formBtn.className = 'btn btn-primary gov-form-btn';
    formBtn.textContent = 'Form government';
    formBtn.hidden = !!(mayorConflict && draft.confirmMayorVacate);
    formBtn.addEventListener('click', function () {
      draft.cabinet.forEach(function (entry) {
        entry.title = String(entry.title || '').trim();
      });
      if (formationMayorConflict(election, draft) &&
          !draft.confirmMayorVacate) {
        draft.confirmMayorVacate = true;
        rerender();
        return;
      }
      attemptFormGovernment();
    });
    actions.appendChild(formBtn);
    wrap.appendChild(actions);
    return wrap;
  }

  /* What happened to a formed government after the announcement:
     a handover, a vacancy, a dissolution or a newer government.
     The ministry grid keeps the announced portfolios and adds
     this line, so the two never disagree. */
  function governmentStatusLine(election) {
    if (!election.formation) return '';
    var record = null;
    buildGovernmentHistory().forEach(function (entry) {
      if (entry.electionId === election.id) record = entry;
    });
    if (!record) return '';
    if (record.endReason === 'dissolved') {
      return 'This government was dissolved on ' + formatShortDate(record.endAt) + '.';
    }
    if (record.endReason === 'superseded') {
      if (governmentEndOutcome(record) === 'lost') {
        return 'This government lost the election and left office on ' +
          formatShortDate(record.endAt) + '.';
      }
      if (governmentEndOutcome(record) === 'returned') {
        return 'This government was re-elected and formed again on ' +
          formatShortDate(record.endAt) + '.';
      }
      return 'This government was replaced by a new government on ' +
        formatShortDate(record.endAt) + '.';
    }
    var president = record.president.holder;
    if (!president) {
      return record.president.terms.length === 0
        ? 'Leader to be appointed. Appoint a ' + record.leaderTitle +
          ' from Manage officials.'
        : 'The ' + record.leaderTitle + ' role is vacant. ' +
          'Appoint a replacement from Manage officials.';
    }
    if (president.holderId !== election.formation.presidentId) {
      return president.holderName + ' is now ' + record.leaderTitle + ', since ' +
        formatShortDate(president.startedAt) + '.';
    }
    return '';
  }

  function governmentRecordFor(election) {
    var record = null;
    buildGovernmentHistory().forEach(function (entry) {
      if (entry.electionId === election.id) record = entry;
    });
    return record;
  }

  /* The new ministry: the centrepiece of the results page. The
     President first and largest, then cabinet cards in a
     responsive grid, portrait, portfolio, minister and party on
     each, with party colour accents so coalition balance reads
     at a glance. Vacant portfolios are small. Before formation
     this is the cabinet to be announced state with the formation
     screen. Announced portfolio names are kept here even after
     a rename in Manage government. */
  function buildMinistrySection(election, rerender) {
    var section = document.createElement('section');
    section.className = 'mnn-ministry';
    section.setAttribute('aria-label', 'The new ministry');
    var heading = document.createElement('h3');
    heading.className = 'mnn-ministry-title';
    heading.textContent = 'The new ministry';
    section.appendChild(heading);

    if (!election.formation) {
      section.classList.add('is-pending');
      var pending = document.createElement('p');
      pending.className = 'mnn-ministry-pending';
      pending.textContent = 'Cabinet to be announced. ' +
        (election.winnerName || 'The ' + leaderElectLabel(election)) +
        ' has been elected ' + leaderTitleOf(election) +
        ', and the government is still to be formed.';
      section.appendChild(pending);
      section.appendChild(buildFormationUI(election, rerender));
      return section;
    }

    var record = governmentRecordFor(election);
    var formation = election.formation;
    var presidentHolder = record
      ? (record.president.holder || record.president.lastHolder) : null;
    var presidentName = presidentHolder
      ? presidentHolder.holderName : formation.presidentName;
    var presidentPerson = presidentHolder && presidentHolder.islander
      ? presidentHolder.islander
      : (formation.presidentId ? islanderById(formation.presidentId) : null);
    var presidentParty = presidentHolder ? presidentHolder.party : null;
    if (!presidentParty) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) presidentParty = party;
      });
    }
    var presidentColour = presidentParty ? partyColour(presidentParty) : DEFAULT_PARTY_COLOURS[0];

    var presidentCard = document.createElement('div');
    presidentCard.className = 'ministry-president';
    setChartColourVars(presidentCard, presidentColour);
    presidentCard.style.removeProperty('background');
    presidentCard.style.removeProperty('color');
    setChartColourVars(presidentCard, presidentColour);
    if (presidentPerson) {
      presidentCard.appendChild(createTemplateAvatar(presidentPerson, 'large', presidentColour));
    }
    var presidentCopy = document.createElement('div');
    presidentCopy.className = 'ministry-president-copy';
    var presidentTitle = document.createElement('p');
    presidentTitle.className = 'ministry-president-title';
    presidentTitle.textContent = election.winnerTitle || 'President';
    presidentCopy.appendChild(presidentTitle);
    var presidentNameEl = document.createElement('p');
    presidentNameEl.className = 'ministry-president-name';
    presidentNameEl.textContent = presidentName ||
      (election.winnerTitle || 'President') + ' to be appointed';
    presidentCopy.appendChild(presidentNameEl);
    var presidentPartyLine = document.createElement('p');
    presidentPartyLine.className = 'ministry-president-party';
    if (presidentParty && !presidentParty.isIndependent) {
      presidentPartyLine.appendChild(createPartyLogo(presidentColour, presidentParty.logoId, 'small'));
    }
    presidentPartyLine.appendChild(document.createTextNode(
      (presidentParty && !presidentParty.isIndependent ? ' ' : '') +
      (presidentParty
        ? partyDisplayName(presidentParty, presidentName)
        : independentDisplayName(presidentName))));
    presidentCopy.appendChild(presidentPartyLine);
    if (record && record.isCoalition) {
      var coalitionLine = document.createElement('p');
      coalitionLine.className = 'ministry-coalition-line';
      coalitionLine.textContent = 'In coalition: ' +
        joinNames(governingPartyNames(record)) + '.';
      presidentCopy.appendChild(coalitionLine);
    }
    presidentCard.appendChild(presidentCopy);
    section.appendChild(presidentCard);

    var grid = document.createElement('div');
    grid.className = 'ministry-grid';
    (formation.cabinet || []).forEach(function (announced) {
      var current = null;
      if (record) {
        record.cabinet.forEach(function (entry) {
          if (entry.portfolioId === announced.id) current = entry;
        });
      }
      var holder = current ? current.holder : null;
      var ended = record && record.endReason;
      var displayHolder = holder || (ended && current ? current.lastHolder : null);
      var card = document.createElement('div');
      card.className = 'ministry-card' + (displayHolder ? '' : ' is-vacant');
      card.setAttribute('data-portfolio-id', announced.id);
      var colour = displayHolder ? partyColour(displayHolder.party)
        : (announced.colour || DEFAULT_PARTY_COLOURS[0]);
      setChartColourVars(card, colour);
      var portfolioEl = document.createElement('p');
      portfolioEl.className = 'ministry-portfolio';
      portfolioEl.textContent = announced.title;
      card.appendChild(portfolioEl);
      if (displayHolder) {
        if (displayHolder.islander) {
          card.appendChild(createTemplateAvatar(displayHolder.islander, 'large', colour));
        }
        var ministerEl = document.createElement('p');
        ministerEl.className = 'ministry-minister';
        ministerEl.textContent = displayHolder.islander
          ? displayName(displayHolder.islander) : displayHolder.holderName;
        card.appendChild(ministerEl);
        var partyLine = document.createElement('p');
        partyLine.className = 'ministry-party';
        if (displayHolder.party && !displayHolder.party.isIndependent) {
          partyLine.appendChild(createPartyLogo(colour, displayHolder.party.logoId, 'small'));
        }
        partyLine.appendChild(document.createTextNode(
          (displayHolder.party && !displayHolder.party.isIndependent ? ' ' : '') +
          partyDisplayName(displayHolder.party, displayHolder.holderName)));
        card.appendChild(partyLine);
        if (displayHolder.holderId !== announced.ministerId) {
          var announcedLine = document.createElement('p');
          announcedLine.className = 'ministry-announced';
          announcedLine.textContent = 'Announced: ' + announced.ministerName + '.';
          card.appendChild(announcedLine);
        }
      } else {
        var vacantEl = document.createElement('p');
        vacantEl.className = 'ministry-vacant';
        vacantEl.textContent = 'Vacant';
        card.appendChild(vacantEl);
        if (announced.ministerName) {
          var wasLine = document.createElement('p');
          wasLine.className = 'ministry-announced';
          wasLine.textContent = 'Announced: ' + announced.ministerName + '.';
          card.appendChild(wasLine);
        }
      }
      grid.appendChild(card);
    });
    section.appendChild(grid);

    if (election.convertedFromSeats) {
      var convertedNote = document.createElement('p');
      convertedNote.className = 'ministry-converted-note';
      convertedNote.textContent = 'Converted from the seat results of ' +
        election.name + '. The seat winners became the cabinet, ' +
        'with portfolios named from their seats, so the government ' +
        'carried on without a new vote.';
      section.appendChild(convertedNote);
    }
    var statusLine = governmentStatusLine(election);
    if (statusLine) {
      var status = document.createElement('p');
      status.className = 'ministry-status-line';
      status.textContent = statusLine;
      section.appendChild(status);
    }
    return section;
  }

  /* Shared vote statistics for single-office, President and
     government, and converted original seat results: summary,
     first preferences, two-candidate preferred with preference
     flow, and the round-by-round count. Candidate metadata is
     supplied by the caller so converted seats can use their
     stored candidate snapshots. */
  function buildVoteSummary(result, electorateSize, candidateCount) {
    var formal = Number(result.formal) || 0;
    var informal = Number(result.informal) || 0;
    var cast = formal + informal;
    var electorate = Math.max(cast, Math.floor(Number(electorateSize) || 0));
    var turnout = electorate > 0 ? (cast / electorate * 100) : 0;
    var summary = document.createElement('div');
    summary.className = 'mnn-story-stats vote-count-summary';
    [
      { icon: 'ballot', value: formal, label: 'formal votes' },
      { icon: 'close', value: informal, label: 'informal votes' },
      { icon: 'users', value: cast + ' of ' + electorate, label: 'ballots cast' },
      { icon: 'chart', value: turnout.toFixed(1) + '%', label: 'turnout' },
      { icon: 'users', value: candidateCount, label: candidateCount === 1 ? 'candidate' : 'candidates' },
      { icon: 'list', value: (result.rounds || []).length, label: (result.rounds || []).length === 1 ? 'count round' : 'count rounds' }
    ].forEach(function (stat) {
      var statItem = document.createElement('div');
      statItem.className = 'mnn-story-stat';
      statItem.appendChild(svgIcon(stat.icon, 'icon-small'));
      var statText = document.createElement('span');
      statText.textContent = stat.value + ' ' + stat.label;
      statItem.appendChild(statText);
      summary.appendChild(statItem);
    });
    return summary;
  }

  function formatSwing(swing) {
    if (swing === null || swing === undefined) return '';
    var arrow = swing > 0.05 ? '\u25b2 ' : (swing < -0.05 ? '\u25bc ' : '');
    return arrow + (swing >= 0 ? '+' : '') + swing.toFixed(1) + ' pp';
  }
  function electoralSwingFor(election) {
    return TLPLCore.electoralSwing(state, election);
  }
  function swingSummaryLine(swingData) {
    if (!swingData) return '';
    if (!swingData.comparable) return swingData.note || '';
    var parts = swingData.rows.filter(function (row) { return row.status === 'stood'; })
      .map(function (row) { return row.label + ' ' + formatSwing(row.swing); });
    return 'Electoral swing since ' + swingData.previous.name + ': ' +
      (parts.length ? parts.join(', ') : 'no party or independent stood both times') + '.';
  }

  function buildVoteStatistics(options) {
    var candidates = options.candidates || [];
    var candidateIds = candidates.map(function (candidate) { return candidate.id; });
    var result = resultWithTcp(options.result, options.ballots || [], candidateIds);
    var firstCounts = (result.rounds[0] && result.rounds[0].counts) || {};
    var ballots = options.ballots || [];
    var swingData = options.swingData || null;
    var swingByCandidate = {};
    if (swingData && swingData.comparable) {
      swingData.rows.forEach(function (row) {
        if (row.currentShare !== null) swingByCandidate[row.candidateId] = row;
      });
    }
    var swingFor = swingData && swingData.comparable ? function (id) {
      var row = swingByCandidate[id];
      return row ? row.swing : null;
    } : null;
    var metaById = {};
    candidates.forEach(function (candidate) { metaById[candidate.id] = candidate; });
    function candidateMeta(id) {
      return metaById[id] || {
        id: id,
        name: candidateNameForElection(options.election, id) || id,
        partyName: 'Independent',
        colour: DEFAULT_PARTY_COLOURS[0], person: islanderById(id)
      };
    }
    var articleResults = document.createElement('div');
    articleResults.className = 'mnn-article-results';
    var articleResultsTitle = document.createElement('h3');
    articleResultsTitle.className = 'mnn-article-results-title';
    articleResultsTitle.textContent = options.title || 'How the vote landed';
    articleResults.appendChild(articleResultsTitle);

    /* First preferences, as bar cards in the style of a broadcast
       results graphic: each row is the candidate's party colour,
       filled to their vote share, with the Mii name and party on the
       bar and the vote and swing on the right. */
    var ordered = candidateIds.slice().sort(function (a, b) { return (firstCounts[b] || 0) - (firstCounts[a] || 0); });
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
    if (swingFor) {
      var fpHeadSwing = document.createElement('span');
      fpHeadSwing.className = 'fp-head-swing';
      fpHeadSwing.textContent = 'Electoral swing';
      fpHead.appendChild(fpHeadSwing);
    }
    tableCard.appendChild(fpHead);
    var fpList = document.createElement('div');
    fpList.className = 'fp-list';
    ordered.forEach(function (id) {
      var meta = candidateMeta(id);
      var cand = meta.person;
      var votes = firstCounts[id] || 0;
      var share = result.formal > 0 ? (votes / result.formal * 100) : 0;
      var colour = meta.colour || DEFAULT_PARTY_COLOURS[0];
      var partyName = meta.partyName;
      var swing = swingFor ? swingFor(id) : null;
      var row = document.createElement('div');
      row.className = 'fp-row';
      /* The bar fills to the vote share in a theme-matched party tint,
         with a solid stripe of the full colour at the left. */
      var bar = document.createElement('div');
      bar.className = 'fp-bar';
      bar.dataset.partyColour = colour;
      bar.style.width = Math.max(share, 0) + '%';
      setChartColourVars(bar, colour);
      row.appendChild(bar);
      var body = document.createElement('div');
      body.className = 'fp-body';
      if (cand) body.appendChild(createTemplateAvatar(cand, 'small', colour));
      var names = document.createElement('div');
      names.className = 'fp-names';
      var candName = document.createElement('div');
      candName.className = 'fp-candidate';
      candName.textContent = meta.name;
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
      count.textContent = ' · ' + votes + (votes === 1 ? ' vote' : ' votes');
      voteCol.appendChild(count);
      nums.appendChild(voteCol);
      if (swingFor) {
        var swingCol = document.createElement('div');
        swingCol.className = 'fp-swing';
        swingCol.textContent = swing === null ? 'New' : formatSwing(swing);
        nums.appendChild(swingCol);
      }
      body.appendChild(nums);
      row.appendChild(body);
      fpList.appendChild(row);
    });
    tableCard.appendChild(fpList);
    articleResults.appendChild(tableCard);
    if (swingData) {
      var swingCard = document.createElement('div');
      swingCard.className = 'results-card electoral-swing';
      var swingTitle = document.createElement('h3');
      swingTitle.className = 'results-card-title';
      swingTitle.appendChild(svgIcon('chart', 'icon-small'));
      swingTitle.appendChild(document.createTextNode(' Electoral swing'));
      swingCard.appendChild(swingTitle);
      var swingNote = document.createElement('p');
      swingNote.className = 'count-detail';
      swingNote.textContent = swingData.comparable
        ? 'First-preference share change since ' + swingData.previous.name +
          ' (' + formatShortDate(swingData.previous.countedAt) + '), in percentage points. This is electoral swing, not party relationship swing.'
        : swingData.note;
      swingCard.appendChild(swingNote);
      if (swingData.comparable) {
        var swingList = document.createElement('div');
        swingList.className = 'electoral-swing-list';
        swingData.rows.forEach(function (row) {
          var line = document.createElement('div');
          line.className = 'electoral-swing-row';
          var swatch = document.createElement('span');
          swatch.className = 'party-swatch';
          setChartColourVars(swatch, row.colour);
          swatch.setAttribute('aria-hidden', 'true');
          line.appendChild(swatch);
          var label = document.createElement('span');
          label.className = 'electoral-swing-label';
          label.textContent = row.label;
          line.appendChild(label);
          var value = document.createElement('span');
          value.className = 'electoral-swing-value';
          value.textContent = row.status === 'new' ? 'New'
            : row.status === 'did-not-stand' ? 'Did not stand'
            : formatSwing(row.swing) + ' (' + row.previousShare.toFixed(1) +
              '% to ' + row.currentShare.toFixed(1) + '%)';
          line.appendChild(value);
          swingList.appendChild(line);
        });
        swingCard.appendChild(swingList);
        if (swingData.tcpSwing) {
          var tcpLine = document.createElement('p');
          tcpLine.className = 'count-detail electoral-swing-tcp';
          tcpLine.textContent = 'Two-candidate-preferred swing: ' +
            swingData.tcpSwing.map(function (row) {
              return row.label + ' ' + formatSwing(row.swing);
            }).join(', ') + '.';
          swingCard.appendChild(tcpLine);
        }
      }
      articleResults.appendChild(swingCard);
    }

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
      var metaA = candidateMeta(a);
      var metaB = candidateMeta(b);
      var bar = document.createElement('div');
      bar.className = 'tcp-bar';
      var segA = document.createElement('div');
      segA.className = 'tcp-seg';
      segA.style.width = pa + '%';
      setChartColourVars(segA, metaA.colour);
      bar.appendChild(segA);
      var segB = document.createElement('div');
      segB.className = 'tcp-seg';
      segB.style.width = (100 - pa) + '%';
      setChartColourVars(segB, metaB.colour);
      bar.appendChild(segB);
      tcpCard.appendChild(bar);
      var candA = metaA.person;
      var candB = metaB.person;
      var tcpCandidates = document.createElement('div');
      tcpCandidates.className = 'tcp-candidates';
      [
        { person: candA, id: a, votes: ca, share: pa, meta: metaA },
        { person: candB, id: b, votes: cb, share: 100 - pa, meta: metaB }
      ].forEach(function (candidate) {
        var candidateLabel = document.createElement('div');
        candidateLabel.className = 'tcp-candidate';
        if (candidate.person) candidateLabel.appendChild(createTemplateAvatar(candidate.person, 'small', candidate.meta.colour));
        var candidateCopy = document.createElement('div');
        candidateCopy.className = 'tcp-candidate-copy';
        var candidateName = document.createElement('strong');
        candidateName.textContent = candidate.meta.name;
        var candidateVotes = document.createElement('span');
        candidateVotes.textContent = candidate.votes + ' votes · ' + candidate.share.toFixed(1) + '%';
        candidateCopy.appendChild(candidateName);
        var candidateParty = document.createElement('span');
        candidateParty.textContent = candidate.meta.partyName;
        candidateCopy.appendChild(candidateParty);
        candidateCopy.appendChild(candidateVotes);
        candidateLabel.appendChild(candidateCopy);
        tcpCandidates.appendChild(candidateLabel);
      });
      tcpCard.appendChild(tcpCandidates);
      if (result.tcpComputed) {
        var tcpNote = document.createElement('p');
        tcpNote.className = 'count-detail';
        tcpNote.textContent = 'Calculated from the stored ballots. Preference distribution continued after the majority was reached.';
        tcpCard.appendChild(tcpNote);
      }
      var firstPreferenceFlow = Object.create(null);
      candidateIds.forEach(function (id) {
        firstPreferenceFlow[id] = { a: 0, b: 0, total: 0 };
      });
      ballots.forEach(function (ballot) {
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
        [metaA, metaB].forEach(function (candidate) {
          var legendItem = document.createElement('span');
          var swatch = document.createElement('i');
          setChartColourVars(swatch, candidate.colour);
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
          var firstChoiceMeta = candidateMeta(firstChoice);
          var aShare = flow.a / flow.total * 100;
          var flowRow = document.createElement('div');
          flowRow.className = 'tcp-flow-row';
          var flowHeading = document.createElement('div');
          flowHeading.className = 'tcp-flow-heading';
          var flowName = document.createElement('strong');
          flowName.textContent = firstChoiceMeta.name;
          flowHeading.appendChild(flowName);
          var partyLabel = document.createElement('span');
          partyLabel.className = 'tcp-flow-party';
          var partySwatch = document.createElement('i');
          setChartColourVars(partySwatch, firstChoiceMeta.colour);
          partySwatch.setAttribute('aria-hidden', 'true');
          partyLabel.appendChild(partySwatch);
          partyLabel.appendChild(document.createTextNode(firstChoiceMeta.partyName));
          flowHeading.appendChild(partyLabel);
          var flowTotal = document.createElement('span');
          flowTotal.textContent = flow.total + ' first preference' + (flow.total === 1 ? '' : 's');
          flowHeading.appendChild(flowTotal);
          flowRow.appendChild(flowHeading);
          var flowBar = document.createElement('div');
          flowBar.className = 'tcp-flow-bar';
          var flowA = document.createElement('span');
          flowA.style.width = aShare + '%';
          setChartColourVars(flowA, metaA.colour);
          flowBar.appendChild(flowA);
          var flowB = document.createElement('span');
          flowB.style.width = (100 - aShare) + '%';
          setChartColourVars(flowB, metaB.colour);
          flowBar.appendChild(flowB);
          flowRow.appendChild(flowBar);
          var flowCounts = document.createElement('div');
          flowCounts.className = 'tcp-flow-counts';
          var flowCountA = document.createElement('span');
          flowCountA.textContent = flow.a + ' to ' + metaA.name;
          var flowCountB = document.createElement('span');
          flowCountB.textContent = flow.b + ' to ' + metaB.name;
          flowCounts.appendChild(flowCountA);
          flowCounts.appendChild(flowCountB);
          flowRow.appendChild(flowCounts);
          flowList.appendChild(flowRow);
        });
        tcpCard.appendChild(flowList);
      }
      articleResults.insertBefore(tcpCard, tableCard);
    } else if (candidateIds.length >= 2 && Number(result.formal) > 0) {
      var tcpUnavailableCard = document.createElement('div');
      tcpUnavailableCard.className = 'results-card results-tcp';
      var tcpUnavailableTitle = document.createElement('h3');
      tcpUnavailableTitle.className = 'results-card-title';
      tcpUnavailableTitle.appendChild(svgIcon('vote', 'icon-small'));
      tcpUnavailableTitle.appendChild(document.createTextNode(' Two-candidate preferred'));
      tcpUnavailableCard.appendChild(tcpUnavailableTitle);
      var tcpUnavailableNote = document.createElement('p');
      tcpUnavailableNote.className = 'count-detail';
      tcpUnavailableNote.textContent = 'Two-candidate-preferred figures are unavailable because the stored ballots do not reproduce this recorded count.';
      tcpUnavailableCard.appendChild(tcpUnavailableNote);
      articleResults.insertBefore(tcpUnavailableCard, tableCard);
    }
    options.articleParent.appendChild(articleResults);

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
    var roundsHead = document.createElement('thead');
    var rhead = document.createElement('tr');
    var rh0 = document.createElement('th');
    rh0.setAttribute('scope', 'col');
    rh0.textContent = 'Round';
    rhead.appendChild(rh0);
    ordered.forEach(function (id) {
      var th = document.createElement('th');
      th.setAttribute('scope', 'col');
      th.className = 'num';
      th.textContent = candidateMeta(id).name;
      rhead.appendChild(th);
    });
    var rhE = document.createElement('th');
    rhE.setAttribute('scope', 'col');
    rhE.textContent = 'Eliminated';
    rhead.appendChild(rhE);
    roundsHead.appendChild(rhead);
    roundsTable.appendChild(roundsHead);
    var roundsBody = document.createElement('tbody');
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
      ed.textContent = round.eliminated ? candidateMeta(round.eliminated).name : (round.winner ? 'Winner' : '');
      tr.appendChild(ed);
      roundsBody.appendChild(tr);
    });
    roundsTable.appendChild(roundsBody);
    var roundsHint = document.createElement('p');
    roundsHint.className = 'results-table-hint';
    roundsHint.textContent = 'Scroll sideways to see every candidate.';
    roundsCard.appendChild(roundsHint);
    var roundsWrap = document.createElement('div');
    roundsWrap.className = 'results-table-wrap';
    roundsWrap.setAttribute('tabindex', '0');
    roundsWrap.setAttribute('role', 'region');
    roundsWrap.setAttribute('aria-label', options.roundsLabel || 'Round by round results');
    roundsWrap.appendChild(roundsTable);
    roundsCard.appendChild(roundsWrap);
    var majorityRound = null;
    result.rounds.forEach(function (round) {
      if (round.majority && !majorityRound) majorityRound = round;
    });
    if (majorityRound) {
      var majorityNote = document.createElement('p');
      majorityNote.className = 'count-detail';
      majorityNote.textContent = candidateMeta(majorityRound.majority).name + ' reached a majority in round ' + majorityRound.round + '.';
      roundsCard.appendChild(majorityNote);
    }
    (result.notes || []).forEach(function (note) {
      var n = document.createElement('p');
      n.className = 'count-detail';
      n.textContent = note;
      roundsCard.appendChild(n);
    });
    options.roundsParent.appendChild(roundsCard);

    return ordered;
  }

  /* A converted legacy government has no presidential count to
     report: the seat winners became the cabinet. The MNN page
     still announces the ministry as the centrepiece, explains
     the conversion, and lists the original seat results. No
     vote figures are invented. */
  /* Policy tracker for one counted election. The policy for this election is
     the winning party's policy for this election as counted in that election, and
     the status belongs to that election only: a later election,
     a party edit, or deleting the party does not move it. The
     tracker stores its own snapshot of the policy, party and
     winner, so it survives party edits and deletion. A recount
     that changes the winner or policy starts a fresh tracker. */
  var POLICY_STATUSES = [
    ['not-started', 'Not started'],
    ['in-progress', 'In progress'],
    ['delivered', 'Delivered'],
    ['broken', 'Broken']
  ];
  function policyStatusLabel(status) {
    var found = 'Not started';
    POLICY_STATUSES.forEach(function (entry) {
      if (entry[0] === status) found = entry[1];
    });
    return found;
  }
  function winningPolicySnapshot(election) {
    var slot = null;
    if (isCabinetElection(election) && election.formation) {
      var governing = election.formation.governingParties || [];
      governing.forEach(function (party) {
        if (party.key === election.formation.presidentPartyKey) slot = party;
      });
      if (!slot) slot = presidentSlotOf(election);
    } else {
      (election.parties || []).forEach(function (party) {
        if (party.leaderId && party.leaderId === election.winnerId) {
          slot = party;
        }
      });
      if (!slot && isCabinetElection(election)) {
        slot = presidentSlotOf(election);
      }
    }
    if (!slot) return null;
    var info = partyInfoWithFallback(slot, election);
    if (info.isIndependent || !info.policy) return null;
    return {
      policy: info.policy,
      policyKind: info.policyKind || electionPolicyKind(election),
      partyName: info.name ||
        slotPartyDisplayName(slot, election.winnerName),
      winnerId: election.winnerId || '',
      winnerName: election.winnerName || '',
      colour: partyColour(slot)
    };
  }
  function policyTrackerState(election) {
    var snapshot = winningPolicySnapshot(election);
    if (!snapshot) return null;
    var tracker = election.policyTracker &&
      typeof election.policyTracker === 'object'
      ? election.policyTracker : null;
    var matches = tracker && tracker.policy === snapshot.policy &&
      tracker.winnerId === snapshot.winnerId;
    return {
      snapshot: snapshot,
      status: matches ? tracker.status : 'not-started',
      updatedAt: matches ? tracker.updatedAt : null,
      recorded: !!matches
    };
  }
  /* Options: history true renders the flat History version,
     with a status badge and correction controls that rerender
     History; context names how the term ended, or that it is
     current, and sits in the info tooltip instead of a
     paragraph. Current terms show the same tracker in History
     as on the results page, so a current card is never left
     empty beside an ended one. */
  function buildPolicyTracker(election, options) {
    options = options || {};
    var trackerState = policyTrackerState(election);
    if (!trackerState) return null;
    var snapshot = trackerState.snapshot;
    var card = document.createElement('section');
    card.className = (options.history
      ? 'history-policy-tracker' : 'results-card') + ' policy-tracker';
    card.dataset.electionId = election.id;
    setChartColourVars(card, snapshot.colour);
    var title = document.createElement(options.history ? 'h5' : 'h3');
    title.className = options.history
      ? 'gov-history-subtitle history-policy-title' : 'results-card-title';
    title.appendChild(svgIcon('book', 'icon-small'));
    title.appendChild(document.createTextNode(
      options.history ? ' Tracked policy' : ' Policy tracker'));
    title.appendChild(createInfoTooltip(
      'About this tracked policy',
      (options.context ? options.context + ' ' : '') +
        'The policy is the one counted in ' + election.name +
        ', kept as recorded even if the party changes it later. ' +
        (options.history
          ? 'Correct the status here if it needs changing.'
          : 'Update the status here as it progresses.')));
    card.appendChild(title);
    if (options.history) {
      var badge = document.createElement('span');
      badge.className = 'policy-status-badge policy-status-' +
        trackerState.status;
      badge.dataset.status = trackerState.status;
      badge.textContent = policyStatusLabel(trackerState.status);
      card.appendChild(badge);
    }
    var policyLine = document.createElement('p');
    policyLine.className = 'policy-tracker-policy';
    var policyLabel = document.createElement('span');
    policyLabel.className = 'party-key-policy-label';
    policyLabel.textContent = snapshot.partyName + ' ' +
        policyKindLabel(snapshot.policyKind || 'key').toLowerCase() + ': ';
    policyLine.appendChild(policyLabel);
    policyLine.appendChild(document.createTextNode(snapshot.policy));
    card.appendChild(policyLine);
    var note = document.createElement('p');
    note.className = 'field-hint policy-tracker-note';
    note.textContent = (options.history
      ? 'From ' + election.name + '. Correct the status if needed.'
      : 'For ' + election.name + ' only, as counted.') +
      (trackerState.updatedAt
        ? ' Updated ' + formatShortDate(trackerState.updatedAt) + '.'
        : '');
    card.appendChild(note);
    var controls = document.createElement('div');
    controls.className = 'policy-tracker-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label',
      'Policy status for ' + election.name);
    POLICY_STATUSES.forEach(function (entry) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'policy-status-btn' +
        (trackerState.status === entry[0] ? ' is-selected' : '');
      button.dataset.status = entry[0];
      button.setAttribute('aria-pressed',
        String(trackerState.status === entry[0]));
      button.textContent = entry[1];
      button.addEventListener('click', function () {
        election.policyTracker = {
          status: entry[0],
          policy: snapshot.policy,
          partyName: snapshot.partyName,
          winnerId: snapshot.winnerId,
          winnerName: snapshot.winnerName,
          updatedAt: Date.now()
        };
        save();
        if (options.history) renderHistoryPage();
        else renderResultsPage();
        var selected = document.querySelector(
          '.policy-tracker[data-election-id="' + election.id +
          '"] .policy-status-btn.is-selected');
        if (selected) focusWithoutScroll(selected);
      });
      controls.appendChild(button);
    });
    card.appendChild(controls);
    return card;
  }

  /* Download buttons under a counted result: the MNN report
     and, beside it, the candidate lineup, which cannot be
     opened from the election page once the vote is counted.
     The lineup image is built from the counted slot snapshots,
     so it stays historical after residents or parties are
     renamed or deleted. Converted seat governments have no
     single lineup, so they keep the report button alone.
     Referendums have no share image and their counted stances
     stay readable on the referendum page, so there is no
     equivalent button to add there. */
  function buildResultsShareButtons(election, createReport, reportHeight,
      reportCaption, includeLineup) {
    var actions = document.createElement('div');
    actions.className = 'share-image-actions';
    var reportButton = document.createElement('button');
    reportButton.type = 'button';
    reportButton.className = 'btn btn-secondary share-image-button';
    reportButton.appendChild(svgIcon('share', 'icon-small'));
    reportButton.appendChild(document.createTextNode(
      isMobileDevice() ? ' Share MNN report' : ' Download MNN report'));
    reportButton.addEventListener('click', function () {
      try {
        shareSvgImage(createReport(), 1200, reportHeight,
          safeShareFileName(election.name) + '-mnn-results.png',
          'MNN results: ' + election.name, reportCaption);
      } catch (error) {
        console.error(error);
        setDataStatus('Could not prepare the MNN report image.', true);
      }
    });
    actions.appendChild(reportButton);
    if (includeLineup) {
      var lineupButton = document.createElement('button');
      lineupButton.type = 'button';
      lineupButton.className =
        'btn btn-secondary share-image-button share-lineup-button';
      lineupButton.appendChild(svgIcon('share', 'icon-small'));
      lineupButton.appendChild(document.createTextNode(isMobileDevice()
        ? ' Share candidate lineup' : ' Download candidate lineup'));
      lineupButton.addEventListener('click', function () {
        try {
          shareSvgImage(createLineupShareSvg(election), 1200,
            lineupShareHeight(election),
            safeShareFileName(election.name) + '-candidate-lineup.png',
            'Candidate lineup: ' + election.name,
            'The candidates who stood in ' + election.name + ' on ' +
              (state.islandName || 'the island') + '.');
        } catch (error) {
          console.error(error);
          setDataStatus('Could not prepare the candidate lineup image.', true);
        }
      });
      actions.appendChild(lineupButton);
    }
    return actions;
  }

  function renderConvertedCabinetResults(election, content) {
    var reporter = reporterForElection(election);
    var record = governmentRecordFor(election);
    var formation = election.formation;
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
    clock.textContent = counted
      ? counted.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) +
        ' · ' + counted.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })
      : '';
    masthead.appendChild(clock);
    broadcastHeader.appendChild(masthead);
    var breaking = document.createElement('div');
    breaking.className = 'mnn-breaking';
    breaking.appendChild(svgIcon('zap', 'icon-small'));
    breaking.appendChild(document.createTextNode(' Official election result'));
    broadcastHeader.appendChild(breaking);
    content.appendChild(broadcastHeader);

    var article = document.createElement('article');
    article.className = 'mnn-article';
    var story = document.createElement('div');
    story.className = 'mnn-story';
    var presidentColour = DEFAULT_PARTY_COLOURS[0];
    if (formation) {
      (formation.governingParties || []).forEach(function (party) {
        if (party.key === formation.presidentPartyKey) {
          presidentColour = partyColour(party);
        }
      });
    }
    setChartColourVars(story, presidentColour);
    var storyHeading = document.createElement('div');
    storyHeading.className = 'mnn-story-heading';
    var winnerMark = document.createElement('span');
    winnerMark.className = 'mnn-winner-mark';
    setChartColourVars(winnerMark, presidentColour);
    winnerMark.appendChild(svgIcon('trophy'));
    storyHeading.appendChild(winnerMark);
    var presidentPerson = formation && formation.presidentId
      ? islanderById(formation.presidentId) : null;
    if (presidentPerson) {
      storyHeading.appendChild(createTemplateAvatar(presidentPerson, 'large', presidentColour));
    }
    var storyHeadingCopy = document.createElement('div');
    storyHeadingCopy.className = 'mnn-story-heading-copy';
    var headline = document.createElement('h3');
    headline.className = 'mnn-headline';
    var governingNames = record ? governingPartyNames(record) : [];
    var headlineWinner = document.createElement('span');
    headlineWinner.className = 'mnn-headline-winner';
    if (formation && governingNames.length) {
      headlineWinner.textContent = joinNames(governingNames);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        governingNames.length > 1 ? ' form government' : ' forms government'));
    } else {
      headlineWinner.textContent = election.winnerName || leaderElectLabel(election);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        ' elected ' + (election.winnerTitle || 'President')));
    }
    storyHeadingCopy.appendChild(headline);
    storyHeading.appendChild(storyHeadingCopy);
    story.appendChild(storyHeading);
    var standfirst = document.createElement('p');
    standfirst.className = 'mnn-standfirst';
    var lede = formation
      ? joinNames(governingNames) + ' formed the government from ' + election.name +
        ', led by ' + (formation.presidentName || 'a ' + leaderTitleOf(election) + ' to be appointed') +
        ' as ' + (election.winnerTitle || 'President') + '.'
      : (election.winnerName || 'The ' + leaderElectLabel(election)) + ' was elected ' +
        (election.winnerTitle || 'President') + ' in ' + election.name +
        '. Cabinet to be announced.';
    var campaignParties = formation
      ? (formation.governingParties || [])
      : [presidentSlotOf(election) || {}];
    var details = [];
    campaignParties.forEach(function (snapshot) {
      var party = partyInfoWithFallback(snapshot, election);
      if (party.isIndependent || (!party.slogan && !party.policy)) return;
      var partyName = party.name ||
        slotPartyDisplayName(presidentSlotOf(election), election.winnerName);
      if (party.slogan) details.push(partyName + ' under the slogan "' + party.slogan + '"');
      if (party.policy) details.push(partyName + ' with the ' +
          (party.policyLabel || 'Presidential policy').toLowerCase() +
          ' commitment "' + party.policy + '"');
    });
    if (details.length) {
      lede += (formation ? ' The government campaigned with ' : ' The winning campaign ran ') +
        details.join(', and ') + '.';
    }
    standfirst.textContent = lede;
    story.appendChild(standfirst);
    if (reporter) {
      var byline = reporterByline(election);
      if (byline) story.appendChild(byline);
    }
    article.appendChild(story);
    article.appendChild(buildMinistrySection(election, renderResultsPage));
    content.appendChild(article);
    var convertedTracker = buildPolicyTracker(election);
    if (convertedTracker) content.appendChild(convertedTracker);

    if ((election.convertedSeatResults || []).length) {
      var seatsCard = document.createElement('div');
      seatsCard.className = 'results-card converted-seat-results';
      var seatsTitle = document.createElement('h3');
      seatsTitle.className = 'results-card-title';
      seatsTitle.appendChild(svgIcon('list', 'icon-small'));
      seatsTitle.appendChild(document.createTextNode(' Original seat vote statistics'));
      seatsCard.appendChild(seatsTitle);
      var seatsNote = document.createElement('p');
      seatsNote.className = 'count-detail';
      seatsNote.textContent = 'This government was first counted seat by seat, so there was no single presidential vote. The original seat counts are shown in full below, and those winners are the cabinet above.';
      seatsCard.appendChild(seatsNote);
      election.convertedSeatResults.forEach(function (seat) {
        var seatSection = document.createElement('section');
        seatSection.className = 'converted-seat-section';
        var seatHeading = document.createElement('h4');
        seatHeading.className = 'converted-seat-heading';
        var winnerLabel = seat.partyName === 'Independent' && seat.winnerName
          ? independentDisplayName(seat.winnerName)
          : (seat.winnerName || 'Vacant') +
            (seat.partyName ? ' (' + seat.partyName + ')' : '');
        seatHeading.textContent = seat.seatName + ': ' + winnerLabel;
        seatSection.appendChild(seatHeading);
        if (seat.families && seat.families.length) {
          var electorateLine = document.createElement('p');
          electorateLine.className = 'count-detail converted-seat-electorate';
          electorateLine.textContent = seat.families.length === 4
            ? 'Every islander could vote for this seat.'
            : joinNames(seat.families) + ' islanders could vote for this seat.';
          seatSection.appendChild(electorateLine);
        }
        if (seat.countResult && seat.candidates && seat.candidates.length) {
          seatSection.appendChild(buildVoteSummary(
            seat.countResult, seat.electorateSize, seat.candidates.length));
          var statsParent = document.createElement('div');
          statsParent.className = 'converted-seat-statistics';
          seatSection.appendChild(statsParent);
          buildVoteStatistics({
            title: seat.seatName + ': how the vote landed',
            roundsLabel: seat.seatName + ' round by round results',
            result: seat.countResult,
            candidates: seat.candidates.map(function (candidate) {
              var person = islanderById(candidate.candidateId);
              return {
                id: candidate.candidateId,
                name: person ? displayName(person) : candidate.candidateName,
                partyName: candidate.isIndependent
                  ? independentDisplayName(candidate.candidateName)
                  : candidate.partyName,
                colour: candidate.colour || DEFAULT_PARTY_COLOURS[0],
                person: person
              };
            }),
            ballots: Object.keys(seat.votes || {}).map(function (voterId) {
              return seat.votes[voterId] || [];
            }),
            swingData: null,
            articleParent: statsParent,
            roundsParent: statsParent
          });
        } else {
          var unavailable = document.createElement('p');
          unavailable.className = 'count-detail';
          unavailable.textContent = 'Detailed vote statistics for this seat were not preserved when this save was converted. Loading the original seat-election save will restore them.';
          seatSection.appendChild(unavailable);
        }
        seatsCard.appendChild(seatSection);
      });
      content.appendChild(seatsCard);
    }

    var signoff = document.createElement('p');
    signoff.className = 'mnn-signoff';
    signoff.appendChild(svgIcon('news', 'icon-small'));
    signoff.appendChild(document.createTextNode(' Thanks for watching! This has been Mii News Network.'));
    content.appendChild(signoff);
    content.appendChild(buildResultsShareButtons(election,
      function () { return createMnnShareSvg(election); },
      cabinetShareHeight(election),
      (election.winnerName || 'The President') + ' leads the government from ' +
        election.name + ' on ' + (state.islandName || 'the island') + '.',
      false));

    var danger = document.createElement('div');
    danger.className = 'danger-zone';
    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.appendChild(svgIcon('trash', 'icon-small'));
    delBtn.appendChild(document.createTextNode(' Delete election'));
    var delConfirm = confirmBlock(
      'Delete this election? Its government, results and history entries will disappear too. This cannot be undone.',
      'Delete', function () {
        deleteElection(election.id);
        showMainPage();
      }, function () { delConfirm.hidden = true; delBtn.hidden = false; });
    delConfirm.hidden = true;
    var delConfirmBtn = delConfirm.querySelector('.btn-danger');
    delConfirmBtn.insertBefore(svgIcon('trash', 'icon-small'), delConfirmBtn.firstChild);
    danger.appendChild(delBtn);
    danger.appendChild(delConfirm);
    content.appendChild(danger);
    delBtn.addEventListener('click', function () {
      delConfirm.hidden = false;
      delBtn.hidden = true;
    });
  }

  function renderResultsPage() {
    var election = electionById(resultsElectionId);
    var content = $('resultsContent');
    /* Keep the vote breakdown as the user left it across in-place
       rerenders (policy status, formation choices). Opening the
       page afresh, or for a different election, starts collapsed. */
    if (resultsVotesResetPending ||
        resultsVotesState.electionId !== resultsElectionId) {
      resultsVotesState = { electionId: resultsElectionId,
        open: false, openVoters: {} };
      resultsVotesResetPending = false;
    } else {
      var previousToggle = content.querySelector('.results-votes-toggle');
      if (previousToggle) {
        resultsVotesState.open =
          previousToggle.getAttribute('aria-expanded') === 'true';
        resultsVotesState.openVoters = {};
        Array.prototype.forEach.call(
          content.querySelectorAll('.results-votes-list .manual-voter-card[open]'),
          function (card) {
            resultsVotesState.openVoters[card.dataset.voterId] = true;
          });
      }
    }
    content.innerHTML = '';
    if (!election) { showMainPage(); return; }
    $('resultsPageTitle').textContent = election.name + ' results';
    updateResultsTooltip(election);
    if (isCabinetElection(election) && !election.countResult &&
        (election.formation || election.winnerName)) {
      renderConvertedCabinetResults(election, content);
      return;
    }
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
    staleBanner.textContent = 'Votes changed since this result was counted. Regenerate the votes from the election page to run it again.';
    staleBanner.hidden = !election.resultStale;
    content.appendChild(staleBanner);
    var candidateIds = getCandidateIds(election);
    result = resultWithTcp(result, electionBallots(election), candidateIds);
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
    setChartColourVars(story, winColour);
    var storyHeading = document.createElement('div');
    storyHeading.className = 'mnn-story-heading';
    var winnerMark = document.createElement('span');
    winnerMark.className = 'mnn-winner-mark';
    setChartColourVars(winnerMark, winColour);
    winnerMark.appendChild(svgIcon('trophy'));
    storyHeading.appendChild(winnerMark);
    if (winner) storyHeading.appendChild(createTemplateAvatar(winner, 'large', winColour));
    var storyHeadingCopy = document.createElement('div');
    storyHeadingCopy.className = 'mnn-story-heading-copy';
    var headline = document.createElement('h3');
    headline.className = 'mnn-headline';
    var headlineWinner = document.createElement('span');
    headlineWinner.className = 'mnn-headline-winner';
    var cabinetRecord = isCabinetElection(election) && election.formation
      ? governmentRecordFor(election) : null;
    var governingNames = cabinetRecord ? governingPartyNames(cabinetRecord) : [];
    if (isCabinetElection(election) && election.formation && governingNames.length) {
      headlineWinner.textContent = joinNames(governingNames);
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        governingNames.length > 1 ? ' form government' : ' forms government'));
    } else if (isCabinetElection(election)) {
      headlineWinner.textContent = winner ? winner.name : election.winnerName;
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(
        ' elected ' + (election.winnerTitle || 'President')));
    } else {
      headlineWinner.textContent = winner ? winner.name : election.winnerName;
      headline.appendChild(headlineWinner);
      headline.appendChild(document.createTextNode(' wins ' + election.name));
    }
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
    setChartColourVars(sw2, winColour);
    sw2.setAttribute('aria-hidden', 'true');
    storyMeta.appendChild(sw2);
    var winPartyName2 = slotPartyDisplayName(winSlot, winner ? winner.name : election.winnerName);
    storyMeta.appendChild(document.createTextNode(' ' + winPartyName2));
    storyHeading.appendChild(storyMeta);
    var runnerId = null;
    if (result.tcp && result.tcp.candidates && result.tcp.candidates.length === 2) {
      runnerId = result.tcp.candidates[0] === result.winner ? result.tcp.candidates[1] : result.tcp.candidates[0];
    }
    var runner = runnerId
      ? candidatePersonForElection(election, runnerId) : null;
    var lede;
    if (isCabinetElection(election) && election.formation) {
      lede = (winner ? winner.name : election.winnerName) + ' has won ' + election.name +
        ' and leads the new government as ' + (election.winnerTitle || 'President') +
        ' of ' + (state.islandName || 'the island') + '. ' +
        joinNames(governingNames) +
        (governingNames.length > 1 ? ' form the government' : ' forms the government') +
        ' with a cabinet of ' + election.formation.cabinet.length +
        (election.formation.cabinet.length === 1 ? ' portfolio.' : ' portfolios.');
    } else if (isCabinetElection(election)) {
      lede = (winner ? winner.name : election.winnerName) + ' has been elected ' +
        (election.winnerTitle || 'President') + ' in ' + election.name +
        '. Cabinet to be announced: the government is still to be formed, ' +
        'and the current government stays in office until then.';
    } else {
      lede = (winner ? winner.name : election.winnerName) + ' has won ' + election.name + ' and will be the ' + election.winnerTitle + ' of ' + (state.islandName || 'the island') + '.';
    }
    if (runner) lede += ' ' + (winner ? winner.name : election.winnerName) + ' finished ahead of ' + runner.name + ' in the final count.';
    if (winSlot) {
      var winPartyName = slotPartyDisplayName(winSlot, winner ? winner.name : election.winnerName);
      var partyDetails = [];
      if (winSlot.slogan) partyDetails.push('under the slogan "' + winSlot.slogan + '"');
      var winPolicy = slotPolicyInfo(winSlot, election);
      if (winPolicy.text) partyDetails.push('with the ' +
        winPolicy.label.toLowerCase() + ' commitment "' + winPolicy.text + '"');
      if (partyDetails.length) lede += ' The ' + winPartyName + ' campaigned ' + partyDetails.join(', ') + '.';
    }
    standfirst.textContent = lede;
    story.appendChild(standfirst);
    if (reporter) {
      var byline = reporterByline(election);
      if (byline) story.appendChild(byline);
    }
    story.appendChild(buildVoteSummary(result,
      electorateSizeFor(election,
        (Number(result.formal) || 0) + (Number(result.informal) || 0)),
      candidateIds.length));
    article.appendChild(story);
    if (isCabinetElection(election)) {
      article.appendChild(buildMinistrySection(election, renderResultsPage));
    }
    content.appendChild(article);
    var policyTracker = buildPolicyTracker(election);
    if (policyTracker) content.appendChild(policyTracker);
    /* Electoral swing versus the previous counted election of the
       same type or office, matched by party or independent. */
    var swingData = electoralSwingFor(election);
    var ordered = buildVoteStatistics({
      title: 'How the vote landed',
      election: election,
      result: result,
      candidates: candidateIds.map(function (id) {
        var person = islanderById(id);
        var slot = null;
        election.parties.forEach(function (party) {
          if (party.leaderId === id) slot = party;
        });
        return {
          id: id,
          name: person ? displayName(person)
            : (recordedCandidateName(election, id) || id),
          partyName: slotPartyDisplayName(slot,
            person ? displayName(person)
              : recordedCandidateName(election, id)),
          colour: slot ? partyColour(slot) : DEFAULT_PARTY_COLOURS[0],
          person: person
        };
      }),
      ballots: electionBallots(election),
      swingData: swingData,
      articleParent: article,
      roundsParent: content
    });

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
      /* A deleted candidate is kept as a former islander, so
         their reaction still shows with the recorded name. */
      var cand = candidatePersonForElection(election, id);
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
    var eligibleVoters = eligibleVoterIdSet(election);
    state.islanders.forEach(function (voter) {
      if (!eligibleVoters[voter.id]) return;
      if (candidateIds.indexOf(voter.id) !== -1) return;
      var ranking = election.votes[voter.id] || [];
      var pick = ranking[0]
        ? candidatePersonForElection(election, ranking[0]) : null;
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
      var winnerPerson = winner ||
        candidatePersonForElection(election, result.winner);
      if (transferredToWinner && winnerPerson && runner) {
        line2 = REACTION_LINES.transferred(voter, pick, winnerPerson, runner);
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
    content.appendChild(buildResultsShareButtons(election,
      function () { return createMnnShareSvg(election); },
      mnnShareHeight(election),
      isCabinetElection(election)
        ? (election.formation
          ? joinNames(governingNames) + ' form government on ' + (state.islandName || 'the island') + '.'
          : (winner ? winner.name : election.winnerName) + ' elected ' +
            (election.winnerTitle || 'President') + ' on ' + (state.islandName || 'the island') + '.')
        : (winner ? winner.name : election.winnerName) + ' wins ' + election.name + ' on ' + (state.islandName || 'the island') + '.',
      true));

    /* Vote breakdown: minimised by default. Expand it to see and
       change each voter's ranking, then rerun the count. */
    var votesCard = document.createElement('div');
    votesCard.className = 'results-card results-votes';
    var votesToggle = document.createElement('button');
    votesToggle.type = 'button';
    votesToggle.className = 'results-votes-toggle';
    votesToggle.setAttribute('aria-expanded',
      resultsVotesState.open ? 'true' : 'false');
    votesToggle.setAttribute('aria-controls', 'resultsVotesBody');
    var votesToggleText = document.createElement('span');
    votesToggleText.appendChild(svgIcon('ballot', 'icon-small'));
    var votesToggleLabel = document.createElement('span');
    votesToggleLabel.textContent = 'Vote breakdown';
    votesToggleText.appendChild(votesToggleLabel);
    var votesTotal = document.createElement('span');
    votesTotal.className = 'results-votes-total';
    var eligibleCount = electorateSizeFor(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0));
    votesTotal.textContent = eligibleCount +
      (eligibleCount === 1 ? ' eligible voter' : ' eligible voters');
    votesToggleText.appendChild(votesTotal);
    var votesToggleIcon = svgIcon('back',
      resultsVotesState.open ? 'icon-up' : 'icon-down');
    votesToggle.appendChild(votesToggleText);
    votesToggle.appendChild(votesToggleIcon);
    votesCard.appendChild(votesToggle);
    var votesBody = document.createElement('div');
    votesBody.className = 'results-votes-body';
    votesBody.id = 'resultsVotesBody';
    votesBody.hidden = !resultsVotesState.open;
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
        renderManualVotes(election, manual, true, true);
      }
    });
    var votesHint = document.createElement('p');
    votesHint.className = 'results-votes-hint';
    votesHint.appendChild(svgIcon('info', 'icon-small'));
    votesHint.appendChild(document.createTextNode(
      ' The count is locked once the result is generated. Regenerate the votes from the election page to run it again.'));
    votesBody.appendChild(votesHint);
    var manual = document.createElement('div');
    manual.className = 'results-votes-list';
    votesBody.appendChild(manual);
    if (resultsVotesState.open) {
      /* Rebuilt while expanded: build the list now and reopen the
         voter cards that were open, instead of collapsing. */
      votesRendered = true;
      renderManualVotes(election, manual, true, true);
      Array.prototype.forEach.call(
        manual.querySelectorAll('.manual-voter-card'),
        function (card) {
          card.open = !!resultsVotesState.openVoters[card.dataset.voterId];
        });
    }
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
    /* Counted results are locked in both election types, so no rerun button. */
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
      rerunTieText.textContent =
        'The rerun tied at ' + tieVotes + ' votes each in the final round. Choose the winner. Ties are broken by first preferences, then elimination ties are decided by lot. You only choose when the final two are tied.'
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
        btn.textContent =
          (cand ? displayName(cand)
            : (recordedCandidateName(election, id) || id)) + ' wins';
        btn.addEventListener('click', function () {
          if (!election.tieBreaks) election.tieBreaks = {};
          election.tieBreaks[String(resultsTie.round)] = { winner: id };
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
    var regenerateBtn = document.createElement('button');
    regenerateBtn.type = 'button';
    regenerateBtn.className = 'btn btn-secondary';
    regenerateBtn.textContent = 'Regenerate votes';
    regenerateBtn.addEventListener('click', function () { showElectionPage(election.id); });
    content.appendChild(regenerateBtn);

    /* A counted election can be deleted too, from its results page.
       The confirm is inline, as on the election page. */
    var danger = document.createElement('div');
    danger.className = 'danger-zone';
    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.appendChild(svgIcon('trash', 'icon-small'));
    delBtn.appendChild(document.createTextNode(' Delete election'));
    var delConfirm = confirmBlock((isCabinetElection(election)
      ? 'Delete this election? Its government, results and history entries will disappear too. This cannot be undone.'
      : 'Delete this election? Its results and history entries will disappear too. This cannot be undone.') +
      vacatedRestorationNote(election.id), 'Delete', function () {
      deleteElection(election.id);
      showMainPage();
    }, function () { delConfirm.hidden = true; delBtn.hidden = false; });
    delConfirm.hidden = true;
    var delConfirmBtn = delConfirm.querySelector('.btn-danger');
    delConfirmBtn.insertBefore(svgIcon('trash', 'icon-small'), delConfirmBtn.firstChild);
    danger.appendChild(delBtn);
    danger.appendChild(delConfirm);
    content.appendChild(danger);
    delBtn.addEventListener('click', function () { delConfirm.hidden = false; delBtn.hidden = true; });
  }

  /* Rerun the count from the results page, without the timer: the
     result is already on screen, so the new count lands at once. */
  function rerunResultsCount() {
    var election = electionById(resultsElectionId);
    if (!election || electionIsCounted(election)) return;
    var candidateIds = getCandidateIds(election);
    if (candidateIds.length !== election.candidateCount) return;
    var ballots = electionBallots(election);
    var result = countPreferential(ballots, candidateIds, election.tieBreaks || {},
      lotCountOptions(ballots, candidateIds));
    if (result.status === 'tie') {
      resultsTie = result.tie;
      renderResultsPage();
      return;
    }
    if (!result.winner) {
      /* No formal votes: the old result no longer describes this
         election, so it is cleared rather than left on display. */
      resultsTie = null;
      if (isCabinetElection(election)) clearGovernmentResult(election);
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
    var presidentBefore = sittingPresidentId();
    var winner = islanderById(result.winner);
    var cabinetWinnerChanged = isCabinetElection(election) &&
      previousWinnerId && previousWinnerId !== result.winner &&
      !!election.formation;
    if (cabinetWinnerChanged) clearGovernmentResult(election);
    election.countResult = result;
    snapshotCountedCandidateNames(election);
    election.countedAt = Date.now();
    lockElectorateSnapshotForCount(election,
      (Number(result.formal) || 0) + (Number(result.informal) || 0),
      election.countedAt);
    election.winnerId = result.winner;
    election.winnerName = winner ? winner.name : (election.winnerName || '');
    election.resultStale = false;
    syncStateStore().openElection(election.id);
    rebuildOfficeIfEnded(election);
    applyDualOfficeRuleAfterMayoralWin(election);
    refreshCabinetAutoVotesAfterGovernmentChange(presidentBefore);
    save();
    renderResultsPage();
    renderMainPage();
    /* A winner change leaves the earlier transfer behind; say so
       rather than quietly dropping it. */
    if (cabinetWinnerChanged) {
      setDataStatus('The winner changed, so the earlier government for this election no longer applies. Form the new government from the results page.', false);
    } else if (previousWinnerId && previousWinnerId !== result.winner) {
      var staleTransfers = (state.transfers || []).filter(function (transfer) { return transfer.electionId === election.id; });
      if (staleTransfers.length) setDataStatus('The winner changed, so the earlier transfer for this election no longer applies.', false);
    }
  }

  $('resultsBack').addEventListener('click', function () { leaveResultsPage(); });

  $('historyBack').addEventListener('click', function () { showMainPage(); });

  $('officialsBack').addEventListener('click', function () { showMainPage(); });

