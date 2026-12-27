/**
 * Mirror Sean: 370-Day Island — User Ledger & localStorage + JSON Export/Import
 * Tracks Sean's real-world progress against the exact same 6 Vision 2027 pillars.
 * Strictly separated from Mirror Sean's immutable deterministic simulation.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});
  const STORAGE_KEY = 'mirror_sean_370_user_ledger_v1';
  const CHAT_STORAGE_KEY = 'mirror_sean_370_chat_v1';
  const IDB_NAME = 'mirror_sean_370_db';
  const IDB_STORE = 'kv';
  const DATA_CACHE_NAME = 'mirror-sean-user-data-v1';
  const DATA_CACHE_URL = './__mirror_sean_ledger_backup.json';

  let storageStatus = {
    localStorageOk: true,
    indexedDbOk: false,
    cacheStorageOk: false,
    lastSavedAt: null,
    error: null
  };

  // Target denominators calibrated for a full 370-day year (mirroring Mirror Sean's 100% targets)
  const TARGETS = {
    social: {
      meaningfulConvos: 185,
      spokeUpMoments: 90,
      curiosityCheckins: 185
    },
    health: {
      workouts: 200,
      sledMeters: 15000
      // + hyroxFinished bonus (25% weight)
    },
    golf: {
      rangeSessions: 60,
      sub90Rounds: 10,
      sub85Rounds: 3
    },
    mind: {
      books: 20,
      vietnameseMins: 9000 // 150 hours
    },
    expression: {
      aiSessions: 120,
      projectMilestones: 24,
      creativePieces: 30
    },
    adventure: {
      // firePitPct (0..100 -> 35%), soloTripDone (30%), victoriaTripDone (35%) + outings bonus
      outings: 12
    }
  };

  function createEmptyLedger() {
    return {
      version: 1,
      updatedAt: null,
      stats: {
        social: { meaningfulConvos: 0, spokeUpMoments: 0, curiosityCheckins: 0 },
        health: { workouts: 0, sledMeters: 0, hyroxFinished: false },
        golf: { rangeSessions: 0, rounds: [], bestScore: null, sub90Count: 0, sub85Count: 0 },
        mind: { books: 0, vietnameseMins: 0 },
        expression: { aiSessions: 0, projectMilestones: 0, creativePieces: 0 },
        adventure: { firePitPct: 0, soloTripDone: false, victoriaTripDone: false, outings: 0 }
      },
      logs: []
    };
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function sanitizeLedger(raw) {
    const base = createEmptyLedger();
    if (!raw || typeof raw !== 'object') return base;

    const s = raw.stats || {};
    if (s.social) {
      base.stats.social.meaningfulConvos = Math.max(0, Number(s.social.meaningfulConvos) || 0);
      base.stats.social.spokeUpMoments = Math.max(0, Number(s.social.spokeUpMoments) || 0);
      base.stats.social.curiosityCheckins = Math.max(0, Number(s.social.curiosityCheckins) || 0);
    }
    if (s.health) {
      base.stats.health.workouts = Math.max(0, Number(s.health.workouts) || 0);
      base.stats.health.sledMeters = Math.max(0, Number(s.health.sledMeters) || 0);
      base.stats.health.hyroxFinished = Boolean(s.health.hyroxFinished);
    }
    if (s.golf) {
      base.stats.golf.rangeSessions = Math.max(0, Number(s.golf.rangeSessions) || 0);
      base.stats.golf.rounds = Array.isArray(s.golf.rounds)
        ? s.golf.rounds
            .map(function (n) {
              return Number(n);
            })
            .filter(function (n) {
              return Number.isFinite(n) && n >= 55 && n <= 160;
            })
        : [];
      recomputeGolfDerived(base.stats.golf);
    }
    if (s.mind) {
      base.stats.mind.books = Math.max(0, Number(s.mind.books) || 0);
      base.stats.mind.vietnameseMins = Math.max(0, Number(s.mind.vietnameseMins) || 0);
    }
    if (s.expression) {
      base.stats.expression.aiSessions = Math.max(0, Number(s.expression.aiSessions) || 0);
      base.stats.expression.projectMilestones = Math.max(0, Number(s.expression.projectMilestones) || 0);
      base.stats.expression.creativePieces = Math.max(0, Number(s.expression.creativePieces) || 0);
    }
    if (s.adventure) {
      base.stats.adventure.firePitPct = clamp(Number(s.adventure.firePitPct) || 0, 0, 100);
      base.stats.adventure.soloTripDone = Boolean(s.adventure.soloTripDone);
      base.stats.adventure.victoriaTripDone = Boolean(s.adventure.victoriaTripDone);
      base.stats.adventure.outings = Math.max(0, Number(s.adventure.outings) || 0);
    }

    base.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
    base.logs = Array.isArray(raw.logs) ? raw.logs.slice(0, 200) : [];
    return base;
  }

  function recomputeGolfDerived(g) {
    if (!g.rounds.length) {
      g.bestScore = null;
      g.sub90Count = 0;
      g.sub85Count = 0;
      return;
    }
    g.bestScore = Math.min.apply(null, g.rounds);
    g.sub90Count = g.rounds.filter(function (sc) {
      return sc < 90;
    }).length;
    g.sub85Count = g.rounds.filter(function (sc) {
      return sc < 85;
    }).length;
  }

  // --- Triple-Backed Durable Persistence (localStorage + IndexedDB + CacheStorage) ---
  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      try {
        const req = global.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = function () {
          resolve(req.result);
        };
        req.onerror = function () {
          reject(req.error || new Error('IDB open error'));
        };
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbSet(key, value) {
    return openIdb().then(function (db) {
      return new Promise(function (resolve, reject) {
        try {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(value, key);
          tx.oncomplete = function () {
            storageStatus.indexedDbOk = true;
            resolve(true);
          };
          tx.onerror = function () {
            reject(tx.error || new Error('IDB write error'));
          };
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  function idbGet(key) {
    return openIdb().then(function (db) {
      return new Promise(function (resolve, reject) {
        try {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = function () {
            storageStatus.indexedDbOk = true;
            resolve(req.result || null);
          };
          req.onerror = function () {
            reject(req.error || new Error('IDB read error'));
          };
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  function cacheBackupWrite(jsonStr) {
    if (!global.caches) return Promise.resolve(false);
    return global.caches
      .open(DATA_CACHE_NAME)
      .then(function (cache) {
        return cache.put(
          DATA_CACHE_URL,
          new Response(jsonStr, { headers: { 'Content-Type': 'application/json' } })
        );
      })
      .then(function () {
        storageStatus.cacheStorageOk = true;
        return true;
      })
      .catch(function () {
        return false;
      });
  }

  function cacheBackupRead() {
    if (!global.caches) return Promise.resolve(null);
    return global.caches
      .open(DATA_CACHE_NAME)
      .then(function (cache) {
        return cache.match(DATA_CACHE_URL);
      })
      .then(function (res) {
        return res ? res.json() : null;
      })
      .catch(function () {
        return null;
      });
  }

  function requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(function () {});
      }
    } catch (e) {}
  }

  function pickNewestLedger(a, b) {
    if (!a && !b) return null;
    if (!a) return b;
    if (!b) return a;
    const logsA = Array.isArray(a.logs) ? a.logs.length : 0;
    const logsB = Array.isArray(b.logs) ? b.logs.length : 0;
    const tsA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const tsB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    if (tsB > tsA) return b;
    if (tsA > tsB) return a;
    return logsB > logsA ? b : a;
  }

  function loadLedger() {
    try {
      const str = global.localStorage.getItem(STORAGE_KEY);
      storageStatus.localStorageOk = true;
      if (!str) return createEmptyLedger();
      const clean = sanitizeLedger(JSON.parse(str));
      storageStatus.lastSavedAt = clean.updatedAt;
      return clean;
    } catch (e) {
      storageStatus.localStorageOk = false;
      storageStatus.error = 'localStorage blocked (Private Browsing?)';
      return createEmptyLedger();
    }
  }

  function saveLedger(ledger) {
    const jsonStr = JSON.stringify(ledger);
    let lsOk = false;
    try {
      global.localStorage.setItem(STORAGE_KEY, jsonStr);
      // Read-back verification so we catch Safari Private Mode / silent failure immediately
      const verify = global.localStorage.getItem(STORAGE_KEY);
      lsOk = Boolean(verify && verify.length >= 20);
      storageStatus.localStorageOk = lsOk;
      if (lsOk) storageStatus.error = null;
    } catch (e) {
      storageStatus.localStorageOk = false;
      storageStatus.error = 'Storage blocked — turn off Private Browsing or export JSON backup';
    }

    storageStatus.lastSavedAt = ledger.updatedAt || new Date().toISOString();

    // Mirror asynchronously to IndexedDB & CacheStorage (survives iOS PWA restarts!)
    idbSet(STORAGE_KEY, ledger).catch(function () {});
    cacheBackupWrite(jsonStr);
    return lsOk;
  }

  /**
   * Async recovery on startup: checks IndexedDB & CacheStorage in case iOS cleared localStorage,
   * and returns the newest non-empty ledger if one is found.
   */
  function hydrateFromBackups(currentLedger) {
    requestPersistentStorage();
    return Promise.all([
      idbGet(STORAGE_KEY).catch(function () { return null; }),
      cacheBackupRead().catch(function () { return null; })
    ]).then(function (results) {
      const idbVal = results[0] ? sanitizeLedger(results[0]) : null;
      const cacheVal = results[1] ? sanitizeLedger(results[1]) : null;
      let best = currentLedger;
      best = pickNewestLedger(best, idbVal);
      best = pickNewestLedger(best, cacheVal);

      const changed =
        best &&
        best !== currentLedger &&
        ((best.updatedAt && best.updatedAt !== currentLedger.updatedAt) ||
          (best.logs.length > currentLedger.logs.length));

      if (changed) {
        saveLedger(best);
        return best;
      }
      // If currentLedger has data but backups were missing, seed backups now
      if (currentLedger && currentLedger.logs.length > 0 && (!idbVal || !cacheVal)) {
        saveLedger(currentLedger);
      }
      return null;
    });
  }

  // Persist chat threads so conversations with Mirror Sean & Tutors survive reopening
  function loadChatThreads() {
    try {
      const raw = global.localStorage.getItem(CHAT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveChatThreads(threads) {
    try {
      global.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(threads));
    } catch (e) {}
    idbSet(CHAT_STORAGE_KEY, threads).catch(function () {});
  }

  // Encode/decode compact URL hash sync (#sync=...) for instant 1-tap Safari -> Home Screen or PC -> iPhone transfer
  function buildSyncUrl(ledger) {
    const json = JSON.stringify(ledger);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${global.location.origin}${global.location.pathname}#sync=${b64}`;
  }

  function parseSyncHash(hash) {
    if (!hash || hash.indexOf('#sync=') !== 0) return null;
    try {
      let b64 = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(bytes);
      const clean = sanitizeLedger(JSON.parse(json));
      saveLedger(clean);
      return clean;
    } catch (e) {
      return null;
    }
  }

  function getStorageStatus() {
    return Object.assign({}, storageStatus);
  }

  /**
   * Compute Sean's exact percentage (0..100) for each pillar + overall + summaries.
   */
  function evaluateLedger(ledger) {
    const s = ledger.stats;

    // 1. Social & Emotion
    const socPct = clamp(
      ((s.social.meaningfulConvos / TARGETS.social.meaningfulConvos) * 0.45 +
        (s.social.curiosityCheckins / TARGETS.social.curiosityCheckins) * 0.3 +
        (s.social.spokeUpMoments / TARGETS.social.spokeUpMoments) * 0.25) *
        100,
      0,
      100
    );

    // 2. Health
    const healthPct = clamp(
      (clamp(s.health.workouts / TARGETS.health.workouts, 0, 1) * 0.55 +
        clamp(s.health.sledMeters / TARGETS.health.sledMeters, 0, 1) * 0.2 +
        (s.health.hyroxFinished ? 0.25 : 0)) *
        100,
      0,
      100
    );

    // 3. Golf
    const avgGolf =
      s.golf.rounds.length > 0
        ? round1(
            s.golf.rounds.reduce(function (a, b) {
              return a + b;
            }, 0) / s.golf.rounds.length
          )
        : null;
    const golfPct = clamp(
      (clamp(s.golf.rangeSessions / TARGETS.golf.rangeSessions, 0, 1) * 0.35 +
        clamp(s.golf.sub90Count / TARGETS.golf.sub90Rounds, 0, 1) * 0.35 +
        clamp(s.golf.sub85Count / TARGETS.golf.sub85Rounds, 0, 1) * 0.3 +
        clamp(s.golf.rounds.length / 40, 0, 0.15)) *
        100,
      0,
      100
    );

    // 4. Mind
    const mindPct = clamp(
      (clamp(s.mind.books / TARGETS.mind.books, 0, 1) * 0.5 +
        clamp(s.mind.vietnameseMins / TARGETS.mind.vietnameseMins, 0, 1) * 0.5) *
        100,
      0,
      100
    );

    // 5. Self-Expression
    const expPct = clamp(
      (clamp(s.expression.aiSessions / TARGETS.expression.aiSessions, 0, 1) * 0.4 +
        clamp(s.expression.projectMilestones / TARGETS.expression.projectMilestones, 0, 1) * 0.35 +
        clamp(s.expression.creativePieces / TARGETS.expression.creativePieces, 0, 1) * 0.25) *
        100,
      0,
      100
    );

    // 6. Adventure
    const advPct = clamp(
      ((s.adventure.firePitPct / 100) * 0.35 +
        (s.adventure.soloTripDone ? 0.28 : 0) +
        (s.adventure.victoriaTripDone ? 0.3 : 0) +
        clamp(s.adventure.outings / TARGETS.adventure.outings, 0, 1) * 0.07) *
        100,
      0,
      100
    );

    const pillars = {
      social: {
        pct: round1(socPct),
        summary: `${s.social.meaningfulConvos} convos · ${s.social.curiosityCheckins} curiosity · ${s.social.spokeUpMoments} spoke up`
      },
      health: {
        pct: round1(healthPct),
        summary:
          `${s.health.workouts} workouts · ${(s.health.sledMeters / 1000).toFixed(1)}km sled` +
          (s.health.hyroxFinished ? ' · Hyrox DONE' : '')
      },
      golf: {
        pct: round1(golfPct),
        avgScore: avgGolf,
        summary: s.golf.rounds.length
          ? `${s.golf.rounds.length} rds · best ${s.golf.bestScore} · ${s.golf.rangeSessions} range`
          : `${s.golf.rangeSessions} range sessions · no rounds yet`
      },
      mind: {
        pct: round1(mindPct),
        vietHours: round1(s.mind.vietnameseMins / 60),
        summary: `${s.mind.books} books · ${round1(s.mind.vietnameseMins / 60)}h Vietnamese`
      },
      expression: {
        pct: round1(expPct),
        summary: `${s.expression.aiSessions} AI builds · ${s.expression.projectMilestones} milestones · ${s.expression.creativePieces} pieces`
      },
      adventure: {
        pct: round1(advPct),
        summary: `Fire pit ${s.adventure.firePitPct}% · Solo: ${s.adventure.soloTripDone ? 'Done' : 'Open'} · Victoria: ${s.adventure.victoriaTripDone ? 'Done' : 'Open'}`
      }
    };

    const overallPct = round1(
      (pillars.social.pct +
        pillars.health.pct +
        pillars.golf.pct +
        pillars.mind.pct +
        pillars.expression.pct +
        pillars.adventure.pct) /
        6
    );

    // Days since last user ledger log
    let daysSinceLastLog = null;
    let hoursSinceLastLog = null;
    if (ledger.updatedAt) {
      const diffMs = Math.max(0, Date.now() - new Date(ledger.updatedAt).getTime());
      hoursSinceLastLog = round1(diffMs / 3600000);
      daysSinceLastLog = Math.floor(diffMs / 86400000);
    }

    return {
      overallPct: overallPct,
      pillars: pillars,
      daysSinceLastLog: daysSinceLastLog,
      hoursSinceLastLog: hoursSinceLastLog,
      totalLogs: ledger.logs.length
    };
  }

  /**
   * Apply a structured real-world progress action to Sean's ledger.
   */
  function recordAction(ledger, action) {
    const s = ledger.stats;
    const nowIso = new Date().toISOString();
    let label = '';
    let pillarId = action.pillar;

    switch (action.type) {
      case 'social_convo':
        s.social.meaningfulConvos += 1;
        label = 'Meaningful conversation (+1)';
        break;
      case 'social_curiosity':
        s.social.curiosityCheckins += 1;
        label = 'Practiced genuine curiosity (+1)';
        break;
      case 'social_spoke':
        s.social.spokeUpMoments += 1;
        label = 'Spoke out honestly (+1)';
        break;
      case 'health_workout':
        s.health.workouts += 1;
        label = 'Workout completed (+1)';
        break;
      case 'health_sled':
        s.health.sledMeters += action.amount || 500;
        label = `Hyrox sled / conditioning (+${action.amount || 500}m)`;
        break;
      case 'health_hyrox_toggle':
        s.health.hyroxFinished = !s.health.hyroxFinished;
        label = s.health.hyroxFinished ? 'Finished Hyrox race!' : 'Unmarked Hyrox finish';
        break;
      case 'golf_range':
        s.golf.rangeSessions += 1;
        label = 'Driving range / putting session (+1)';
        break;
      case 'golf_round': {
        const score = Math.round(Number(action.score));
        if (!Number.isFinite(score) || score < 55 || score > 160) return null;
        s.golf.rounds.push(score);
        recomputeGolfDerived(s.golf);
        label = `Logged 18-hole golf score: ${score}`;
        break;
      }
      case 'mind_viet': {
        const mins = Math.max(5, Math.round(Number(action.minutes) || 20));
        s.mind.vietnameseMins += mins;
        label = `Studied Vietnamese (+${mins}m)`;
        break;
      }
      case 'mind_book':
        s.mind.books += 1;
        label = action.note ? `Finished book: ${action.note}` : 'Finished a book (+1)';
        break;
      case 'exp_ai':
        s.expression.aiSessions += 1;
        label = 'AI build / deep session (+1)';
        break;
      case 'exp_project':
        s.expression.projectMilestones += 1;
        label = 'Personal project milestone (+1)';
        break;
      case 'exp_creative':
        s.expression.creativePieces += 1;
        label = 'Creative piece shared (+1)';
        break;
      case 'adv_firepit':
        s.adventure.firePitPct = clamp(s.adventure.firePitPct + (action.delta || 10), 0, 100);
        label = `Backyard fire pit build (${s.adventure.firePitPct}%)`;
        break;
      case 'adv_solo_toggle':
        s.adventure.soloTripDone = !s.adventure.soloTripDone;
        label = s.adventure.soloTripDone ? 'Completed Solo Trip!' : 'Reopened Solo Trip';
        break;
      case 'adv_victoria_toggle':
        s.adventure.victoriaTripDone = !s.adventure.victoriaTripDone;
        label = s.adventure.victoriaTripDone ? 'Completed Long Trip w/ Victoria!' : 'Reopened Victoria Trip';
        break;
      case 'adv_outing':
        s.adventure.outings += 1;
        label = 'Adventure moment logged (+1)';
        break;
      default:
        return null;
    }

    const entry = {
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      ts: nowIso,
      pillar: pillarId,
      type: action.type,
      amount: action.amount || action.minutes || action.score || action.delta || 1,
      label: action.note && action.type !== 'mind_book' ? `${label} — ${action.note}` : label
    };

    ledger.updatedAt = nowIso;
    ledger.logs.unshift(entry);
    if (ledger.logs.length > 200) ledger.logs.length = 200;
    saveLedger(ledger);
    return entry;
  }

  function undoLogEntry(ledger, entryId) {
    const idx = ledger.logs.findIndex(function (l) {
      return l.id === entryId;
    });
    if (idx === -1) return false;
    const entry = ledger.logs[idx];
    const s = ledger.stats;

    switch (entry.type) {
      case 'social_convo':
        s.social.meaningfulConvos = Math.max(0, s.social.meaningfulConvos - 1);
        break;
      case 'social_curiosity':
        s.social.curiosityCheckins = Math.max(0, s.social.curiosityCheckins - 1);
        break;
      case 'social_spoke':
        s.social.spokeUpMoments = Math.max(0, s.social.spokeUpMoments - 1);
        break;
      case 'health_workout':
        s.health.workouts = Math.max(0, s.health.workouts - 1);
        break;
      case 'health_sled':
        s.health.sledMeters = Math.max(0, s.health.sledMeters - (Number(entry.amount) || 500));
        break;
      case 'health_hyrox_toggle':
        s.health.hyroxFinished = !s.health.hyroxFinished;
        break;
      case 'golf_range':
        s.golf.rangeSessions = Math.max(0, s.golf.rangeSessions - 1);
        break;
      case 'golf_round': {
        const scIdx = s.golf.rounds.lastIndexOf(Number(entry.amount));
        if (scIdx !== -1) s.golf.rounds.splice(scIdx, 1);
        recomputeGolfDerived(s.golf);
        break;
      }
      case 'mind_viet':
        s.mind.vietnameseMins = Math.max(0, s.mind.vietnameseMins - (Number(entry.amount) || 20));
        break;
      case 'mind_book':
        s.mind.books = Math.max(0, s.mind.books - 1);
        break;
      case 'exp_ai':
        s.expression.aiSessions = Math.max(0, s.expression.aiSessions - 1);
        break;
      case 'exp_project':
        s.expression.projectMilestones = Math.max(0, s.expression.projectMilestones - 1);
        break;
      case 'exp_creative':
        s.expression.creativePieces = Math.max(0, s.expression.creativePieces - 1);
        break;
      case 'adv_firepit':
        s.adventure.firePitPct = clamp(s.adventure.firePitPct - (Number(entry.amount) || 10), 0, 100);
        break;
      case 'adv_solo_toggle':
        s.adventure.soloTripDone = !s.adventure.soloTripDone;
        break;
      case 'adv_victoria_toggle':
        s.adventure.victoriaTripDone = !s.adventure.victoriaTripDone;
        break;
      case 'adv_outing':
        s.adventure.outings = Math.max(0, s.adventure.outings - 1);
        break;
    }

    ledger.logs.splice(idx, 1);
    ledger.updatedAt = ledger.logs.length ? ledger.logs[0].ts : null;
    saveLedger(ledger);
    return true;
  }

  function exportJson(ledger) {
    return JSON.stringify(
      {
        app: 'Mirror Sean: 370-Day Island',
        exportedAt: new Date().toISOString(),
        note: 'User ledger backup only. Mirror Sean simulation is deterministic and read-only.',
        ledger: ledger
      },
      null,
      2
    );
  }

  function importJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed && parsed.ledger ? parsed.ledger : parsed;
    if (!candidate || typeof candidate !== 'object' || !candidate.stats) {
      throw new Error('Invalid ledger JSON structure.');
    }
    const clean = sanitizeLedger(candidate);
    saveLedger(clean);
    return clean;
  }

  MirrorIsland.Ledger = {
    load: loadLedger,
    save: saveLedger,
    hydrateFromBackups: hydrateFromBackups,
    loadChatThreads: loadChatThreads,
    saveChatThreads: saveChatThreads,
    buildSyncUrl: buildSyncUrl,
    parseSyncHash: parseSyncHash,
    getStorageStatus: getStorageStatus,
    evaluate: evaluateLedger,
    recordAction: recordAction,
    undoLogEntry: undoLogEntry,
    exportJson: exportJson,
    importJson: importJson,
    createEmpty: createEmptyLedger
  };
})(window);
