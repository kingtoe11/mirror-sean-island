/**
 * Mirror Sean: 370-Day Island — "Ask Mirror Sean" Grounded Chat Engine
 * Zero hallucinations: strictly grounded in deterministic state JSON.
 * Enforces the Two-Way Check-In Rule on every open and check-in.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});
  const LLM_CONFIG_KEY = 'mirror_sean_llm_cfg_v1';

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  /**
   * Builds the exact deterministic state object passed to the local engine or optional LLM.
   */
  function buildGroundedState(simState, ledgerEval) {
    const pillars = {};
    let worstLagPillar = null;
    let worstLagDelta = Infinity; // user - mirror (most negative = lagging furthest behind)

    MirrorIsland.Simulation.PILLARS.forEach(function (p) {
      const m = simState.pillars[p.id];
      const u = ledgerEval.pillars[p.id];
      const delta = round1(u.pct - m.pct);
      pillars[p.id] = {
        name: p.name,
        shortName: p.shortName,
        station: p.stationName,
        mirrorPct: m.pct,
        mirrorTier: m.tier,
        mirrorMetrics: m.metrics,
        userPct: u.pct,
        userSummary: u.summary,
        deltaPct: delta
      };
      if (delta < worstLagDelta) {
        worstLagDelta = delta;
        worstLagPillar = p.id;
      }
    });

    return {
      day: simState.day,
      totalDays: simState.totalDays,
      daysRemaining: simState.daysRemaining,
      dateStr: simState.dateStr,
      isPreviewClock: simState.isPreview,
      timeOfDay: simState.timeOfDay.label,
      isSleeping: Boolean(simState.isSleeping),
      currentStationId: simState.currentStationId,
      currentStation: simState.currentStationName,
      currentActivity: simState.currentActivity,
      mirrorOverallPct: simState.overallPct,
      userOverallPct: ledgerEval.overallPct,
      overallDeltaPct: round1(ledgerEval.overallPct - simState.overallPct),
      daysSinceLastUserLog: ledgerEval.daysSinceLastLog,
      hoursSinceLastUserLog: ledgerEval.hoursSinceLastLog,
      totalUserLogs: ledgerEval.totalLogs,
      laggingPillarId: worstLagPillar,
      laggingPillarName: pillars[worstLagPillar].name,
      laggingDeltaPct: worstLagDelta,
      recentMilestones: simState.recentMilestones.map(function (m) {
        return `${m.pillarName} ${m.pct}%: ${m.title}`;
      }),
      islandBuildsConstructed: `${simState.totalMilestonesUnlocked} / ${simState.totalMilestonesPossible}`,
      activeStruggle: simState.activeStruggle,
      strugglesOvercome: `${simState.strugglesOvercome} / ${simState.totalStruggles}`,
      pillars: pillars
    };
  }

  /**
   * Generates Mirror Sean's mandatory Two-Way Check-In follow-up question targeting Sean directly.
   */
  function buildTurnBackQuestion(state, focusPillarId) {
    const targetId = focusPillarId || state.laggingPillarId;
    const pillarDef = MirrorIsland.Simulation.PILLARS.find(function (p) {
      return p.id === targetId;
    });
    const pData = state.pillars[targetId];

    // If Sean hasn't logged anything at all yet
    if (state.totalUserLogs === 0) {
      const prompt = pillarDef
        ? pillarDef.checkInPrompts[state.day % pillarDef.checkInPrompts.length]
        : 'Did you get a lift in today?';
      return `Your ledger is still at 0.0% (${state.totalUserLogs} entries). ${prompt}`;
    }

    // If it's been 2+ days since his last log
    if (state.daysSinceLastLog !== null && state.daysSinceLastLog >= 2) {
      const prompt = pillarDef
        ? pillarDef.checkInPrompts[state.day % pillarDef.checkInPrompts.length]
        : 'What actually happened the last couple days?';
      return `It's been ${state.daysSinceLastLog} days since your last log, and ${pData.shortName} is sitting at ${pData.userPct}% vs. my ${pData.mirrorPct}%. ${prompt}`;
    }

    // Otherwise zero in on the lagging or asked pillar
    const prompt = pillarDef
      ? pillarDef.checkInPrompts[(state.day + state.totalUserLogs) % pillarDef.checkInPrompts.length]
      : 'What are you putting on the board today?';

    if (pData.deltaPct < 0) {
      return `Your turn — you're ${Math.abs(pData.deltaPct).toFixed(1)}% behind me in ${pData.shortName} (${pData.userPct}% vs. ${pData.mirrorPct}%). ${prompt}`;
    }
    return `You're holding ${pData.userPct}% vs. my ${pData.mirrorPct}% in ${pData.shortName}. Don't coast — ${prompt.charAt(0).toLowerCase() + prompt.slice(1)}`;
  }

  /**
   * Contextual quick-reply & inline quick-log chips tailored to Mirror Sean's latest turn.
   */
  function getContextualChips(state, focusPillarId) {
    const lagId = focusPillarId || state.laggingPillarId;
    const quickLogByPillar = {
      social: { label: '+ Talked to a friend', action: { pillar: 'social', type: 'social_convo' } },
      health: { label: '+ Log workout', action: { pillar: 'health', type: 'health_workout' } },
      golf: { label: '+ Range / Putting', action: { pillar: 'golf', type: 'golf_range' } },
      mind: { label: '+ 20m Vietnamese', action: { pillar: 'mind', type: 'mind_viet', minutes: 20 } },
      expression: { label: '+ Worked on AI', action: { pillar: 'expression', type: 'exp_ai' } },
      adventure: { label: '+ Fire pit step', action: { pillar: 'adventure', type: 'adv_firepit', delta: 10 } }
    };

    const primaryLog = quickLogByPillar[lagId] || quickLogByPillar.health;
    const secondaryId = lagId === 'health' ? 'mind' : 'health';
    const secondaryLog = quickLogByPillar[secondaryId];

    return [
      { kind: 'log', label: primaryLog.label, action: primaryLog.action },
      { kind: 'log', label: secondaryLog.label, action: secondaryLog.action },
      { kind: 'ask', label: 'Show the full gap', text: 'Where is the gap between us right now?' },
      { kind: 'ask', label: 'Recent milestones', text: 'What have you unlocked recently?' }
    ];
  }

  /**
   * Generates Mirror Sean's opening Two-Way Check-In whenever the drawer opens.
   */
  function generateOpeningCheckIn(state) {
    const gapText =
      state.overallDeltaPct >= 0
        ? `You're ahead by +${state.overallDeltaPct.toFixed(1)}% (${state.userOverallPct}% vs. my ${state.mirrorOverallPct}%).`
        : `You're at ${state.userOverallPct}% vs. my ${state.mirrorOverallPct}% (${state.overallDeltaPct.toFixed(1)}%).`;

    const statusLine = state.isSleeping
      ? `Day ${state.day} / ${state.totalDays} (${state.timeOfDay}). I'm in bed getting my 8 hours so tomorrow's work doesn't suffer. ${gapText}`
      : state.activeStruggle
      ? `Day ${state.day} / ${state.totalDays} (${state.timeOfDay}). Rough patch at ${state.currentStation}: ${state.activeStruggle.title} (day ${state.activeStruggle.dayInStruggle}/${state.activeStruggle.totalStruggleDays}). ${state.activeStruggle.tutorName} (${state.activeStruggle.tutorUniverse}) stepped in: "${state.activeStruggle.mentorLine}" ${gapText}`
      : `Day ${state.day} / ${state.totalDays} (${state.timeOfDay}). I'm at ${state.currentStation} — ${state.currentActivity.toLowerCase()}. ${gapText}`;
    const turnBack = buildTurnBackQuestion(state, state.activeStruggle ? state.activeStruggle.pillarId : null);

    return {
      text: `${statusLine}\n\n${turnBack}`,
      chips: getContextualChips(state, state.activeStruggle ? state.activeStruggle.pillarId : null)
    };
  }

  /**
   * Grounded offline deterministic response engine (zero external calls, zero hallucination).
   */
  function generateLocalReply(userText, state, justLoggedEntry) {
    const q = (userText || '').toLowerCase();

    // Special case: Sean tapped an inline quick-log chip right in chat!
    if (justLoggedEntry) {
      const p = state.pillars[justLoggedEntry.pillar];
      const deltaStr = p.deltaPct >= 0 ? `+${p.deltaPct.toFixed(1)}% ahead` : `${p.deltaPct.toFixed(1)}% behind`;
      const ack = `Logged: ${justLoggedEntry.label}. That puts your ${p.shortName} at ${p.userPct}% vs. my ${p.mirrorPct}% (${deltaStr}), and overall at ${state.userOverallPct}% vs. ${state.mirrorOverallPct}%.`;
      const nextPillar = state.laggingPillarId;
      const followUp =
        nextPillar !== justLoggedEntry.pillar
          ? buildTurnBackQuestion(state, nextPillar)
          : `Good. Keep stacking days — ${state.daysRemaining} left on the clock. Anything else getting done today?`;
      return {
        text: `${ack}\n\n${followUp}`,
        chips: getContextualChips(state, nextPillar)
      };
    }

    // Check if asking about a specific pillar
    const pillarMatchMap = [
      { id: 'health', keys: ['health', 'hyrox', 'gym', 'lift', 'sled', 'workout', 'train', 'run'] },
      { id: 'golf', keys: ['golf', '90', '85', 'putt', 'range', 'fairway', 'score', 'handicap'] },
      { id: 'mind', keys: ['mind', 'book', 'read', 'vietnamese', 'viet', 'pavilion', 'study', 'learn'] },
      { id: 'expression', keys: ['ai', 'art', 'studio', 'project', 'create', 'express', 'code', 'build'] },
      { id: 'social', keys: ['social', 'friend', 'emotion', 'curiosity', 'speak', 'courtyard', 'people'] },
      { id: 'adventure', keys: ['adventure', 'trip', 'solo', 'victoria', 'fire', 'pit', 'dock', 'boat', 'travel'] }
    ];

    for (let i = 0; i < pillarMatchMap.length; i++) {
      const pm = pillarMatchMap[i];
      const matched = pm.keys.some(function (k) {
        return q.indexOf(k) !== -1;
      });
      if (matched) {
        const p = state.pillars[pm.id];
        const status = `Day ${state.day} / ${state.totalDays} — ${p.name}: I'm at ${p.mirrorPct}% (Tier ${p.mirrorTier}/4 · ${p.mirrorMetrics.summary}). You're at ${p.userPct}% (${p.userSummary}). Delta: ${p.deltaPct >= 0 ? '+' : ''}${p.deltaPct}%.`;
        const turnBack = buildTurnBackQuestion(state, pm.id);
        return {
          text: `${status}\n\n${turnBack}`,
          chips: getContextualChips(state, pm.id)
        };
      }
    }

    // Asking about gap / score / comparison / race
    if (q.includes('gap') || q.includes('delta') || q.includes('compare') || q.includes('behind') || q.includes('ahead') || q.includes('score')) {
      const lines = MirrorIsland.Simulation.PILLARS.map(function (pl) {
        const d = state.pillars[pl.id];
        const sign = d.deltaPct >= 0 ? '+' : '';
        return `• ${d.shortName}: You ${d.userPct}% vs. Me ${d.mirrorPct}% (${sign}${d.deltaPct}%)`;
      }).join('\n');

      const header = `Day ${state.day} / ${state.totalDays}. Overall: You ${state.userOverallPct}% vs. Me ${state.mirrorOverallPct}% (${state.overallDeltaPct >= 0 ? '+' : ''}${state.overallDeltaPct}%).\n${lines}`;
      const turnBack = buildTurnBackQuestion(state, state.laggingPillarId);
      return {
        text: `${header}\n\n${turnBack}`,
        chips: getContextualChips(state, state.laggingPillarId)
      };
    }

    // Asking about milestones / unlocks / island
    if (q.includes('milestone') || q.includes('unlock') || q.includes('island') || q.includes('upgrade')) {
      const ms = state.recentMilestones.length
        ? state.recentMilestones.join(' · ')
        : 'None unlocked yet — first station upgrades hit at 25%.';
      const msg = `Day ${state.day} / ${state.totalDays}. Current unlocks on the island: ${ms}`;
      const turnBack = buildTurnBackQuestion(state);
      return {
        text: `${msg}\n\n${turnBack}`,
        chips: getContextualChips(state)
      };
    }

    // Asking about struggles / slumps / rough patch / weather
    if (q.includes('struggle') || q.includes('slump') || q.includes('storm') || q.includes('hard') || q.includes('fail') && q.includes('you')) {
      const msg = state.activeStruggle
        ? `Day ${state.day} / ${state.totalDays}. Active struggle: ${state.activeStruggle.title} (${state.activeStruggle.detail}). ${state.activeStruggle.tutorName} (${state.activeStruggle.tutorUniverse}) is right here: "${state.activeStruggle.mentorLine}" Total struggles overcome so far: ${state.strugglesOvercome}.`
        : `Day ${state.day} / ${state.totalDays}. Clear skies on the island today — no active slump. Struggles overcome so far: ${state.strugglesOvercome}. Overall I'm at ${state.mirrorOverallPct}% vs. your ${state.userOverallPct}%.`;
      const turnBack = buildTurnBackQuestion(state, state.activeStruggle ? state.activeStruggle.pillarId : null);
      return {
        text: `${msg}\n\n${turnBack}`,
        chips: getContextualChips(state)
      };
    }

    // Asking about Tutors / Older Seans / Multiverse mentors
    if (
      q.includes('tutor') ||
      q.includes('older') ||
      q.includes('mentor') ||
      q.includes('earth-') ||
      q.includes('coach sean') ||
      q.includes('scratch sean') ||
      q.includes('scholar sean') ||
      q.includes('elder sean') ||
      q.includes('architect sean') ||
      q.includes('nomad sean')
    ) {
      const tutors = MirrorIsland.Simulation.TUTORS;
      const foundId = Object.keys(tutors).find(function (k) {
        return q.includes(tutors[k].name.toLowerCase()) || q.includes(tutors[k].universe.toLowerCase());
      });
      if (foundId) {
        const t = tutors[foundId];
        const quote = t.quotes[state.day % t.quotes.length];
        const p = state.pillars[foundId];
        const msg = `${t.name} (${t.universe} · ${t.title}) watches over ${p.station}. ${t.mastery} What he keeps drilling into me: "${quote}" I'm at ${p.mirrorPct}% there vs. your ${p.userPct}%.`;
        const turnBack = buildTurnBackQuestion(state, foundId);
        return {
          text: `${msg}\n\n${turnBack}`,
          chips: getContextualChips(state, foundId)
        };
      }
      const list = Object.keys(tutors)
        .map(function (k) {
          return `${tutors[k].name} (${tutors[k].universe})`;
        })
        .join(', ');
      const msg = `Six older versions of us live across the island — ${list}. They already mastered their lanes; they don't do the reps for me, they just keep me honest when storms hit (${state.strugglesOvercome} struggles cleared).`;
      const turnBack = buildTurnBackQuestion(state);
      return {
        text: `${msg}\n\n${turnBack}`,
        chips: getContextualChips(state)
      };
    }

    // Asking about the Big Idea / philosophy / why / matter
    if (q.includes('matter') || q.includes('fail') || q.includes('why') || q.includes('big idea') || q.includes('motivat')) {
      const msg = `"${MirrorIsland.Simulation.BIG_IDEA}"\n\nI don't wait for motivation. Day ${state.day} / ${state.totalDays}, ${state.mirrorOverallPct}% logged at ${state.currentStation}.`;
      const turnBack = buildTurnBackQuestion(state);
      return {
        text: `${msg}\n\n${turnBack}`,
        chips: getContextualChips(state)
      };
    }

    // Default grounded check-in reply
    const base = `Day ${state.day} / ${state.totalDays} (${state.dateStr}). I'm at ${state.currentStation} (${state.currentActivity.toLowerCase()}). Overall I'm at ${state.mirrorOverallPct}% and you're at ${state.userOverallPct}%. ${state.daysRemaining} days left.`;
    const turnBack = buildTurnBackQuestion(state);
    return {
      text: `${base}\n\n${turnBack}`,
      chips: getContextualChips(state)
    };
  }

  // Optional LLM configuration stored only locally in browser localStorage
  function loadLlmConfig() {
    try {
      const raw = global.localStorage.getItem(LLM_CONFIG_KEY);
      return raw ? JSON.parse(raw) : { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
    } catch (e) {
      return { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
    }
  }

  function saveLlmConfig(cfg) {
    try {
      global.localStorage.setItem(LLM_CONFIG_KEY, JSON.stringify(cfg));
    } catch (e) {
      // ignore
    }
  }

  /**
   * Optional OpenAI-compatible chat completion strictly grounded in deterministic JSON state.
   * Falls back cleanly to generateLocalReply if no API key/endpoint is set or on error.
   */
  async function askMirrorSean(userText, state, justLoggedEntry) {
    const cfg = loadLlmConfig();
    if (!cfg.apiKey || !cfg.endpoint || justLoggedEntry) {
      return generateLocalReply(userText, state, justLoggedEntry);
    }

    const systemPrompt = [
      'You are Mirror Sean, an autonomous read-only rival on a 370-day island competition (2026-12-27 to 2027-12-31).',
      'Persona: Disciplined, calm, slightly dry, brutally honest, zero fluff, concise (2-4 sentences max).',
      'STRICT ZERO-HALLUCINATION RULE: Only quote numbers, percentages, milestones, stations, and counters that appear verbatim in the STATE_JSON below. Never invent stats or dates.',
      'MANDATORY TWO-WAY CHECK-IN RULE: Every single reply MUST briefly give your grounded status/answer and then turn it back on Sean with a direct question about his real-world progress (referencing his lagging pillar, days since last log, or a concrete goal).',
      'STATE_JSON:',
      JSON.stringify(state)
    ].join('\n');

    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + cfg.apiKey
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          temperature: 0.3,
          max_tokens: 220,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userText }
          ]
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const content =
        data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) throw new Error('Empty reply');
      return {
        text: content.trim(),
        chips: getContextualChips(state),
        viaLlm: true
      };
    } catch (err) {
      const fallback = generateLocalReply(userText, state, justLoggedEntry);
      fallback.note = 'Offline grounded mode (API fallback)';
      return fallback;
    }
  }

  // --- Interactive Multiverse Older-Sean Tutor Chat Engine ---
  const TUTOR_ADVICE_CHIPS = {
    social: [
      { kind: 'ask', label: 'Beat indifference', text: 'How do I overcome indifference when I feel tired?' },
      { kind: 'ask', label: 'Speaking out', text: 'Give me advice on not being afraid to speak out.' },
      { kind: 'log', label: '+ Talked to a friend', action: { pillar: 'social', type: 'social_convo' } }
    ],
    health: [
      { kind: 'ask', label: 'Squat rack routine', text: 'How should I program my squat rack and Hyrox prep?' },
      { kind: 'ask', label: 'Stay consistent', text: 'How do I train consistently when motivation dips?' },
      { kind: 'log', label: '+ Log workout', action: { pillar: 'health', type: 'health_workout' } }
    ],
    golf: [
      { kind: 'ask', label: 'Break 90 & 85', text: 'What is the fastest path to consistently breaking 90 and 85?' },
      { kind: 'ask', label: 'Stop blow-up holes', text: 'How do I recover mentally after a bad hole?' },
      { kind: 'log', label: '+ Range / Putting', action: { pillar: 'golf', type: 'golf_range' } }
    ],
    mind: [
      { kind: 'ask', label: 'Vietnamese tips', text: 'How do I actually make daily progress in Vietnamese?' },
      { kind: 'ask', label: 'Varied reading', text: 'How do I keep reading across varied genres without burning out?' },
      { kind: 'log', label: '+ 20m Vietnamese', action: { pillar: 'mind', type: 'mind_viet', minutes: 20 } }
    ],
    expression: [
      { kind: 'ask', label: 'Go all in on AI', text: 'How should I go all in on AI without getting overwhelmed?' },
      { kind: 'ask', label: 'Ship projects', text: 'How do I always keep a personal project moving out loud?' },
      { kind: 'log', label: '+ Worked on AI', action: { pillar: 'expression', type: 'exp_ai' } }
    ],
    adventure: [
      { kind: 'ask', label: 'Solo trip advice', text: 'What advice do you have for taking my solo trip?' },
      { kind: 'ask', label: 'Fire pit & Victoria trip', text: 'How do I actually make the fire pit and long trip with Victoria happen?' },
      { kind: 'log', label: '+ Fire pit step', action: { pillar: 'adventure', type: 'adv_firepit', delta: 10 } }
    ]
  };

  function generateTutorGreeting(tutorId, state) {
    const t = MirrorIsland.Simulation.TUTORS[tutorId];
    const p = state.pillars[tutorId];
    const isCoaching = Boolean(state.activeStruggle && state.activeStruggle.pillarId === tutorId);
    const quote = isCoaching ? state.activeStruggle.mentorLine : t.quotes[state.day % t.quotes.length];

    const intro = isCoaching
      ? `${t.name} here, checking in from ${t.universe}. I'm right beside Mirror Sean helping him through "${state.activeStruggle.title}" — told him: "${quote}"`
      : `${t.name} here (${t.universe} · ${t.title}). Day ${state.day} / ${state.totalDays}. I already walked this road on ${p.name} — "${quote}"`;

    const statLine = `Your ${p.shortName} ledger is at ${p.userPct}% (${p.userSummary}) vs. Mirror Sean's ${p.mirrorPct}%. Ask me anything about ${p.name.toLowerCase()} — what are you working through right now?`;

    return {
      text: `${intro}\n\n${statLine}`,
      chips: TUTOR_ADVICE_CHIPS[tutorId] || []
    };
  }

  function generateLocalTutorReply(tutorId, userText, state, justLoggedEntry) {
    const t = MirrorIsland.Simulation.TUTORS[tutorId];
    const p = state.pillars[tutorId];
    const q = (userText || '').toLowerCase();

    if (justLoggedEntry) {
      return {
        text: `Good rep, younger me. Logged "${justLoggedEntry.label}" — your ${p.shortName} is now ${p.userPct}% vs. Mirror Sean's ${p.mirrorPct}%. On ${t.universe}, that exact kind of ordinary brick is what built the whole thing. What's the next small move?`,
        chips: TUTOR_ADVICE_CHIPS[tutorId] || []
      };
    }

    let advice = '';
    if (tutorId === 'social') {
      if (q.includes('indifferen') || q.includes('tired') || q.includes('lazy')) {
        advice = `Indifference feels safe because you can't be disappointed if you pretend not to care. Pick one person today, send one real text, and ask one follow-up question you actually listen to.`;
      } else if (q.includes('speak') || q.includes('afraid') || q.includes('honest')) {
        advice = `Say the honest thing in one calm sentence before you over-edit it in your head. People respect clarity way more than polite silence — and none of this matters enough to stay quiet.`;
      } else {
        advice = `Show up, slow your cadence down by 20%, and get genuinely curious about the person across from you. "${t.quotes[state.day % t.quotes.length]}"`;
      }
    } else if (tutorId === 'health') {
      if (q.includes('squat') || q.includes('rack') || q.includes('program') || q.includes('hyrox')) {
        advice = `Anchor your week on your home squat rack: 2 heavy lower/push-pull compound days (squats, RDL, presses, pull-ups), 2 Hyrox engine days (compromised running + sled/carry/rower intervals), and 1 long zone-2 run. Keep weights crisp so you never miss next week.`;
      } else if (q.includes('consisten') || q.includes('motivat') || q.includes('tired')) {
        advice = `Set a minimum floor: even on terrible days, step into the squat rack and do 15 minutes of warm-up + 3 crisp sets. Nine times out of ten momentum takes over; the tenth time you still protected the habit.`;
      } else {
        advice = `Hyrox rewards the guy who doesn't skip boring Tuesdays. Stack easy aerobic miles, keep your squat rack strength moving, and guard your sleep — notice Mirror Sean goes to bed at night for a reason.`;
      }
    } else if (tutorId === 'golf') {
      if (q.includes('90') || q.includes('85') || q.includes('break') || q.includes('score')) {
        advice = `Breaking 90 is eliminating doubles: keep the ball in play off the tee (3-wood/hybrid if driver is wild) and aim for the center of every green. Breaking 85 is owning 100 yards and in — two-putt lag speed and zero wasted chips.`;
      } else if (q.includes('bad') || q.includes('mental') || q.includes('blow') || q.includes('yip')) {
        advice = `Give yourself 10 seconds to be annoyed, then walk past the bag and reset to one simple swing thought: smooth backswing tempo. Never follow a bad shot with a stupid hero shot.`;
      } else {
        advice = `Spend 60% of your practice on wedges and 4-to-30-foot putts, 40% grooving a repeatable stock tee shot. "${t.quotes[state.day % t.quotes.length]}"`;
      }
    } else if (tutorId === 'mind') {
      if (q.includes('viet') || q.includes('tone') || q.includes('speak') || q.includes('listen')) {
        advice = `Treat Vietnamese like brushing your teeth: 15–20 minutes daily, non-negotiable. Shadow short native audio clips aloud so your ear and mouth learn the six tones together, not just flashcards in silence.`;
      } else if (q.includes('read') || q.includes('book') || q.includes('genre') || q.includes('slump')) {
        advice = `Alternate genres deliberately — pair a biography or history book with sci-fi, philosophy, or craft. Leave the book on your pillow and keep your phone charging outside the bedroom. Ten pages a night is 15–20 books a year.`;
      } else {
        advice = `Stay curious across disciplines and keep Vietnamese alive in small daily reps. "${t.quotes[state.day % t.quotes.length]}"`;
      }
    } else if (tutorId === 'expression') {
      if (q.includes('ai') || q.includes('overwhelm') || q.includes('all in')) {
        advice = `Don't just read AI threads — build one tiny working tool or workflow every week at your desk. Hands on keyboard beats passive consumption 100 to 1. Let curiosity pick the next prototype.`;
      } else if (q.includes('project') || q.includes('ship') || q.includes('fear') || q.includes('express')) {
        advice = `Always keep one active personal project on your desk with a weekly "ugly demo" deadline. Share what you make before it feels ready — remember the Big Idea: none of this truly matters, so make cool things out loud.`;
      } else {
        advice = `Your computer desk and easel exist to turn ideas in your head into artifacts in the world. Spend 45 focused minutes building today before consuming anyone else's feed.`;
      }
    } else if (tutorId === 'adventure') {
      if (q.includes('solo') || q.includes('trip')) {
        advice = `Book the flight and the first two nights — leave the middle loose. Solo travel strips away autopilot; you come back sharper, calmer, and way more sure of yourself.`;
      } else if (q.includes('fire') || q.includes('pit') || q.includes('victoria') || q.includes('light')) {
        advice = `Break the backyard fire pit into Saturday-sized chunks: layout & gravel base first, stone ring next, cedar posts & warm string lights last. And put the long trip with Victoria on the calendar this week so work bends around it, not the other way around.`;
      } else {
        advice = `Adventure doesn't happen in "someday." Put real dates on the calendar and lay the first stone. "${t.quotes[state.day % t.quotes.length]}"`;
      }
    }

    const grounding = `(Grounded check: Day ${state.day} / ${state.totalDays} · Your ${p.shortName} is ${p.userPct}% vs. Mirror Sean's ${p.mirrorPct}%.)`;
    return {
      text: `${advice}\n\n${grounding}`,
      chips: TUTOR_ADVICE_CHIPS[tutorId] || []
    };
  }

  async function askTutor(tutorId, userText, state, justLoggedEntry) {
    const cfg = loadLlmConfig();
    if (!cfg.apiKey || !cfg.endpoint || justLoggedEntry) {
      return generateLocalTutorReply(tutorId, userText, state, justLoggedEntry);
    }

    const t = MirrorIsland.Simulation.TUTORS[tutorId];
    const p = state.pillars[tutorId];
    const systemPrompt = [
      `You are ${t.name} (${t.universe}, ${t.ageLabel} — "${t.title}"), an older version of Sean from an alternate universe who mastered ${p.name}.`,
      `Mastery background: ${t.mastery}`,
      'Tone: Warm, wise, grounded, zero fluff, practical actionable advice from older Sean to younger Sean (3-4 sentences max).',
      'STRICT ZERO-HALLUCINATION RULE: Only quote stats, percentages, days, and struggle details verbatim from STATE_JSON below.',
      'STATE_JSON:',
      JSON.stringify(state)
    ].join('\n');

    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + cfg.apiKey
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          temperature: 0.4,
          max_tokens: 240,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userText }
          ]
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const content =
        data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) throw new Error('Empty reply');
      return {
        text: content.trim(),
        chips: TUTOR_ADVICE_CHIPS[tutorId] || [],
        viaLlm: true
      };
    } catch (err) {
      return generateLocalTutorReply(tutorId, userText, state, justLoggedEntry);
    }
  }

  MirrorIsland.Chat = {
    buildGroundedState: buildGroundedState,
    generateOpeningCheckIn: generateOpeningCheckIn,
    generateTutorGreeting: generateTutorGreeting,
    ask: askMirrorSean,
    askTutor: askTutor,
    loadLlmConfig: loadLlmConfig,
    saveLlmConfig: saveLlmConfig
  };
})(window);
