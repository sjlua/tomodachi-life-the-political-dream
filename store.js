/* The Political Dream state store transitions.
   Pure classic script with no DOM or localStorage access. The app
   keeps its existing renderers for now and routes core mutations
   through these named transitions, notifying subscribers after
   each one. */
(function (root, factory) {
  var store = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = store;
  }
  if (root) root.TLPLStore = store;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function find(list, id) {
    return (list || []).filter(function (entry) {
      return entry && entry.id === id;
    })[0] || null;
  }

  function createStore(initialState) {
    var state = initialState;
    var subscribers = [];
    /* UI state is deliberately separate from persisted island state:
       fold and unfold transitions must preserve selection and scroll
       without writing either into the save file. */
    var uiState = {
      selectedElectionId: null,
      selectedReferendumId: null,
      activeTab: null,
      scrollX: 0,
      scrollY: 0
    };
    function notify(type, detail) {
      subscribers.slice().forEach(function (subscriber) {
        subscriber(state, { type: type, detail: detail || {} });
      });
    }
    function subscribe(subscriber) {
      subscribers.push(subscriber);
      return function unsubscribe() {
        subscribers = subscribers.filter(function (entry) {
          return entry !== subscriber;
        });
      };
    }
    function replaceState(nextState, type) {
      state = nextState;
      notify(type || 'replaceState');
      return state;
    }
    function openElection(electionId) {
      if (!find(state.elections, electionId)) return null;
      state.activeElectionId = electionId;
      notify('openElection', { electionId: electionId });
      return find(state.elections, electionId);
    }
    function castBallots(kind, id, votes, source, electorateSnapshot) {
      var item = kind === 'referendum'
        ? find(state.referendums, id) : find(state.elections, id);
      if (!item) return null;
      item.votes = votes;
      if (electorateSnapshot) item.electorateSnapshot = electorateSnapshot;
      notify('castBallots', { kind: kind, id: id, source: source });
      return item;
    }
    function tallyElection(electionId, result, countedAt, extra) {
      var election = find(state.elections, electionId);
      if (!election) return null;
      election.countResult = result;
      election.countedAt = countedAt;
      if (extra) {
        Object.keys(extra).forEach(function (key) {
          election[key] = extra[key];
        });
      }
      notify('tallyElection', { electionId: electionId });
      return election;
    }
    function archiveSnapshot(collection, record) {
      if (!Array.isArray(state[collection])) state[collection] = [];
      state[collection].push(record);
      notify('archiveSnapshot', { collection: collection, id: record.id });
      return record;
    }
    function setUiSelection(selection) {
      Object.keys(selection || {}).forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(uiState, key)) {
          uiState[key] = selection[key];
        }
      });
      notify('setUiSelection', Object.assign({}, uiState));
      return Object.assign({}, uiState);
    }
    function captureViewport(scrollX, scrollY) {
      uiState.scrollX = Number(scrollX) || 0;
      uiState.scrollY = Number(scrollY) || 0;
      return Object.assign({}, uiState);
    }
    return {
      getUiState: function () { return Object.assign({}, uiState); },
      setUiSelection: setUiSelection,
      captureViewport: captureViewport,
      getState: function () { return state; },
      subscribe: subscribe,
      replaceState: replaceState,
      openElection: openElection,
      castBallots: castBallots,
      tallyElection: tallyElection,
      archiveSnapshot: archiveSnapshot
    };
  }

  function createResizePreserver(win, store, delay) {
    var timer = null;
    function capture() {
      store.captureViewport(win.scrollX || 0, win.scrollY || 0);
    }
    function restore() {
      var ui = store.getUiState();
      if (typeof win.scrollTo === 'function') {
        /* Instant, never smooth: the page sets smooth scrolling
           for anchors, and a smooth restore after a resize or
           sidebar toggle reads as lag and a drifting page. */
        win.scrollTo({ left: ui.scrollX, top: ui.scrollY,
          behavior: 'instant' });
      }
    }
    function schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { timer = null; restore(); },
        typeof delay === 'number' ? delay : 120);
    }
    var observer = null;
    if (typeof win.ResizeObserver === 'function' && win.document &&
        win.document.documentElement) {
      observer = new win.ResizeObserver(schedule);
      observer.observe(win.document.documentElement);
    } else if (typeof win.addEventListener === 'function') {
      win.addEventListener('resize', schedule);
    }
    if (typeof win.addEventListener === 'function') {
      win.addEventListener('scroll', capture, { passive: true });
    }
    capture();
    return {
      capture: capture,
      restore: restore,
      disconnect: function () {
        if (timer) clearTimeout(timer);
        if (observer) observer.disconnect();
        if (typeof win.removeEventListener === 'function') {
          win.removeEventListener('resize', schedule);
          win.removeEventListener('scroll', capture);
        }
      }
    };
  }

  return { createStore: createStore, createResizePreserver: createResizePreserver };
});
