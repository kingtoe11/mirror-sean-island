/**
 * Mirror Sean: 370-Day Island — Main Application Controller
 * Connects Deterministic Simulation, 2.5D Isometric Renderer, Ask Mirror Sean, User Ledger, and Goals.
 */
(function (global) {
  'use strict';

  const MirrorIsland = global.MirrorIsland;
  const Sim = MirrorIsland.Simulation;
  const Ledger = MirrorIsland.Ledger;
  const Chat = MirrorIsland.Chat;
  const AudioEngine = MirrorIsland.Audio;

  // App state
  const state = {
    activeTab: 'island', // 'island' | 'ask' | 'ledger' | 'goals'
    sheetExpanded: false,
    previewMode: false,
    previewDay: 1,
    lightingOverride: 'auto', // 'auto' | 'morning' | 'afternoon' | 'sunset' | 'evening'
    activityOverride: 'auto', // 'auto' | activityId
    paused: false,
    selectedInspect: null, // stationId, 'mirror_sean', 'home_bed', 'tutor:<id>', or 'artifact:<zone>:<id>'
    activeDioramaZone: null, // null (overworld) | 'health' | 'golf' | 'mind' | 'expression' | 'social' | 'adventure' | 'home_bed'
    dioramaDemoActivity: null,
    ledger: Ledger.load(),
    simState: null,
    ledgerEval: null,
    activeSpeaker: 'mirror', // 'mirror' | 'tutor:<pillarId>'
    chatThreads: Ledger.loadChatThreads() || { mirror: [] },
    chatChipsBySpeaker: {},
    lastCheckInBySpeaker: {}
  };

  let renderer = null;
  let diorama = null;
  let toastTimer = null;

  const DIORAMA_ZONES = [
    { id: 'health', title: '🏋️ Outdoor Gym', activities: [
      { id: 'squat_rack', label: '🏋️ Squat Rack' },
      { id: 'hyrox_sled', label: '🛷 Hyrox Sled' },
      { id: 'health_pullups', label: '💪 Pull-Ups' },
      { id: 'health_rower', label: '🚣 2k Rower' }
    ]},
    { id: 'golf', title: '⛳ Golf Estate', activities: [
      { id: 'golf_swing', label: '⛳ Range Swings' },
      { id: 'golf_putt', label: '🏌️ Putting' },
      { id: 'golf_bunker', label: '🏖️ Bunker Wedge' },
      { id: 'golf_scorecard', label: '📋 Scorecard' }
    ]},
    { id: 'mind', title: '📚 Mind Sanctuary', activities: [
      { id: 'viet_study', label: '🇻🇳 Tiếng Việt' },
      { id: 'tea_reading', label: '🍵 Tea & Read' },
      { id: 'mind_koi', label: '🐟 Koi Pond' },
      { id: 'mind_calligraphy', label: '✍️ Flashcards' }
    ]},
    { id: 'expression', title: '🎨 AI & Art Studio', activities: [
      { id: 'pc_coding', label: '💻 PC Coding' },
      { id: 'art_easel', label: '🎨 Art Easel' },
      { id: 'exp_holo', label: '✨ Holo-Board' },
      { id: 'exp_sculpt', label: '🗿 Prototype' }
    ]},
    { id: 'social', title: '🌻 Social Courtyard', activities: [
      { id: 'social_talk', label: '💬 Courtyard Talk' },
      { id: 'social_garden', label: '💧 Water Flowers' },
      { id: 'social_cafe', label: '☕ Café Hangout' },
      { id: 'social_speak', label: '🎤 Speak Out' }
    ]},
    { id: 'adventure', title: '🔥 Fire Pit & Pier', activities: [
      { id: 'firepit_build', label: '🔥 Fire Pit' },
      { id: 'adventure_plan', label: '🗺️ Trip Map' },
      { id: 'adv_hammock', label: '💡 String Lights' },
      { id: 'adv_kayak', label: '⛵ Harbor Pier' }
    ]},
    { id: 'home_bed', title: '🛏️ Home Cabin', activities: [
      { id: 'sleeping', label: '💤 Sleep in Bed' },
      { id: 'cabin_journal', label: '📓 Cabin Journal' }
    ]}
  ];

  // DOM helpers
  function $(id) {
    return document.getElementById(id);
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2400);
  }

  // Recompute deterministic simulation & ledger evaluation
  function refreshState() {
    state.simState = Sim.computeState({
      now: new Date(),
      previewMode: state.previewMode,
      previewDay: state.previewDay,
      lightingOverride: state.lightingOverride,
      activityOverride: state.activityOverride
    });
    state.ledgerEval = Ledger.evaluate(state.ledger);

    // Keep preview slider aligned with live day while preview is off
    if (!state.previewMode) {
      state.previewDay = state.simState.day;
      const slider = $('dev-day-slider');
      if (slider) slider.value = state.simState.day;
    }

    // Update renderer & active cutaway diorama
    if (renderer) {
      const userPctMap = {};
      Sim.PILLARS.forEach(function (p) {
        userPctMap[p.id] = state.ledgerEval.pillars[p.id].pct;
      });
      renderer.setSimulationState(state.simState, userPctMap);
    }
    if (diorama) {
      diorama.setSimulationState(state.simState);
      if (state.activeDioramaZone) updateDioramaChrome();
    }

    // Update ambient audio mood
    AudioEngine.setNightMood(state.simState.timeOfDay.nightFactor > 0.5);

    updateTopHud();
    updateDevLabels();
    if (state.selectedInspect) renderInspectCard(state.selectedInspect);
    if (state.activeTab === 'ledger') renderLedgerPanel();
    if (state.activeTab === 'goals') renderGoalsPanel();
    if (state.activeTab === 'ask') updateAskStatusBar();
  }

  function updateTopHud() {
    const sim = state.simState;
    const ev = state.ledgerEval;
    $('hud-day').textContent = `Day ${sim.day} / ${sim.totalDays}`;
    $('hud-tod').textContent = `${sim.dateStr} · ${sim.timeOfDay.label}`;
    $('hud-mirror-pct').textContent = `${sim.overallPct.toFixed(1)}%`;
    $('hud-user-pct').textContent = `${ev.overallPct.toFixed(1)}%`;

    const badge = $('hud-preview-badge');
    if (sim.isPreview) badge.classList.remove('hidden');
    else badge.classList.add('hidden');

    const struggleBadge = $('hud-struggle-badge');
    if (sim.activeStruggle) {
      const pDef = Sim.PILLARS.find(function (p) { return p.id === sim.activeStruggle.pillarId; });
      struggleBadge.textContent = `🌧️ ${pDef ? pDef.shortName : 'Slump'}`;
      struggleBadge.classList.remove('hidden');
    } else {
      struggleBadge.classList.add('hidden');
    }
  }

  function updateDevLabels() {
    const sim = state.simState;
    $('dev-day-val').textContent = `Day ${sim.day} / ${sim.totalDays}`;
    $('dev-date-val').textContent = sim.dateStr;
  }

  // --- Navigation & Bottom Sheet ---
  function openTab(tabName) {
    state.activeTab = tabName;

    // Update nav tab highlights
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    const sheet = $('bottom-sheet');
    const panels = {
      ask: $('panel-ask'),
      ledger: $('panel-ledger'),
      goals: $('panel-goals')
    };

    Object.keys(panels).forEach(function (k) {
      panels[k].classList.add('hidden');
    });

    if (tabName === 'island') {
      sheet.classList.add('closed');
      sheet.setAttribute('aria-hidden', 'true');
      return;
    }

    // Close floating inspect card when opening drawer
    hideInspectCard();

    sheet.classList.remove('closed');
    sheet.setAttribute('aria-hidden', 'false');

    if (tabName === 'ask') {
      panels.ask.classList.remove('hidden');
      renderSpeakerStrip();
      onOpenAskDrawer();
    } else if (tabName === 'ledger') {
      $('sheet-title').textContent = 'Your Ledger';
      $('sheet-subtitle').textContent = 'Log your real-world 2027 progress';
      panels.ledger.classList.remove('hidden');
      renderLedgerPanel();
    } else if (tabName === 'goals') {
      $('sheet-title').textContent = 'Vision 2027 Goals';
      $('sheet-subtitle').textContent = `${state.simState.totalMilestonesUnlocked} / ${state.simState.totalMilestonesPossible} island builds constructed across 6 districts`;
      panels.goals.classList.remove('hidden');
      renderGoalsPanel();
    }
  }

  function toggleSheetExpand() {
    state.sheetExpanded = !state.sheetExpanded;
    $('bottom-sheet').classList.toggle('expanded', state.sheetExpanded);
  }

  // --- Floating Station & Mirror Sean Inspect Card ---
  function renderInspectCard(targetId) {
    state.selectedInspect = targetId;
    const card = $('inspect-card');
    const sim = state.simState;
    const ev = state.ledgerEval;

    const enterBtn = $('btn-inspect-enter');
    enterBtn.classList.add('hidden');
    enterBtn.dataset.zone = '';

    if (targetId && targetId.indexOf('artifact:') === 0) {
      const parts = targetId.split(':');
      const zoneId = parts[1];
      const artKey = parts[2];
      const artifacts = Sim.getDioramaArtifacts(zoneId, sim, ev);
      const art = artifacts[artKey];
      if (!art) return;
      const p = sim.pillars[zoneId];
      const u = ev.pillars[zoneId];

      $('inspect-icon').textContent = art.icon;
      $('inspect-title').textContent = art.title;
      $('inspect-tagline').textContent = art.subtitle;
      $('inspect-mirror-pct').textContent = `${(p ? p.pct : sim.overallPct).toFixed(1)}%`;
      $('inspect-user-pct').textContent = `${(u ? u.pct : ev.overallPct).toFixed(1)}%`;
      $('inspect-bar-mirror').style.width = `${p ? p.pct : sim.overallPct}%`;
      $('inspect-bar-user').style.width = `${u ? u.pct : ev.overallPct}%`;
      $('inspect-metrics').textContent = art.body;
      $('btn-inspect-log').textContent = p ? `+ Log ${p.shortName}` : 'Open Ledger';
      $('btn-inspect-log').dataset.target = p ? zoneId : 'ledger';
      $('btn-inspect-ask').textContent = Sim.TUTORS[zoneId] ? `Ask ${Sim.TUTORS[zoneId].name}` : 'Ask Mirror';
      $('btn-inspect-ask').dataset.speaker = Sim.TUTORS[zoneId] ? 'tutor:' + zoneId : 'mirror';
      $('btn-inspect-ask').dataset.askTopic = '';
    } else if (targetId === 'home_bed') {
      $('inspect-icon').textContent = '🛏️';
      $('inspect-title').textContent = "Mirror Sean's Home Cabin";
      $('inspect-tagline').textContent = sim.isSleeping
        ? 'Currently tucked in bed getting 8 hours of rest'
        : 'Cozy bedroom cabin · Nightstand journal & 2027 Vision Board';
      $('inspect-mirror-pct').textContent = `${sim.overallPct.toFixed(1)}%`;
      $('inspect-user-pct').textContent = `${ev.overallPct.toFixed(1)}%`;
      $('inspect-bar-mirror').style.width = `${sim.overallPct}%`;
      $('inspect-bar-user').style.width = `${ev.overallPct}%`;
      $('inspect-metrics').textContent = 'Step inside to inspect Mirror Sean\'s daily diary, toggle his bedside lamp, or view his 2027 Vision Board.';
      enterBtn.textContent = 'Enter Cabin ↗';
      enterBtn.dataset.zone = 'home_bed';
      enterBtn.classList.remove('hidden');
      $('btn-inspect-log').textContent = 'Open Ledger';
      $('btn-inspect-log').dataset.target = 'ledger';
      $('btn-inspect-ask').textContent = 'Ask Mirror';
      $('btn-inspect-ask').dataset.speaker = 'mirror';
      $('btn-inspect-ask').dataset.askTopic = '';
    } else if (targetId && targetId.indexOf('tutor:') === 0) {
      const pillarId = targetId.slice(6);
      const tutor = Sim.TUTORS[pillarId];
      const pDef = Sim.PILLARS.find(function (p) { return p.id === pillarId; });
      if (!tutor || !pDef) return;
      const m = sim.pillars[pillarId];
      const u = ev.pillars[pillarId];
      const isMentoring = Boolean(sim.activeStruggle && sim.activeStruggle.pillarId === pillarId);
      const quote = isMentoring ? sim.activeStruggle.mentorLine : tutor.quotes[sim.day % tutor.quotes.length];

      $('inspect-icon').textContent = '✨';
      $('inspect-title').textContent = `${tutor.name} (${tutor.universe} · ${tutor.title})`;
      $('inspect-tagline').textContent = `${tutor.ageLabel} · Mentor of ${pDef.name}`;
      $('inspect-mirror-pct').textContent = `${m.pct.toFixed(1)}%`;
      $('inspect-user-pct').textContent = `${u.pct.toFixed(1)}%`;
      $('inspect-bar-mirror').style.width = `${m.pct}%`;
      $('inspect-bar-user').style.width = `${u.pct}%`;
      $('inspect-metrics').textContent = isMentoring
        ? `🌧️ Actively coaching Mirror Sean through "${sim.activeStruggle.title}": "${quote}"`
        : `"${quote}" — ${tutor.mastery}`;
      $('btn-inspect-log').textContent = `+ Log ${pDef.shortName}`;
      $('btn-inspect-log').dataset.target = pillarId;
      $('btn-inspect-ask').textContent = `Ask ${tutor.name}`;
      $('btn-inspect-ask').dataset.askTopic = '';
      $('btn-inspect-ask').dataset.speaker = 'tutor:' + pillarId;
    } else if (targetId === 'mirror_sean') {
      $('inspect-icon').textContent = sim.isSleeping ? '💤' : sim.activeStruggle ? '🌧️' : '🪞';
      $('inspect-title').textContent = sim.isSleeping
        ? 'Mirror Sean · Resting in Bed'
        : sim.activeStruggle
        ? 'Mirror Sean · In a Rough Patch'
        : 'Mirror Sean (Read-Only NPC)';
      $('inspect-tagline').textContent = `${sim.currentStationName} · ${sim.currentActivity}`;
      $('inspect-mirror-pct').textContent = `${sim.overallPct.toFixed(1)}%`;
      $('inspect-user-pct').textContent = `${ev.overallPct.toFixed(1)}%`;
      $('inspect-bar-mirror').style.width = `${sim.overallPct}%`;
      $('inspect-bar-user').style.width = `${ev.overallPct}%`;
      $('inspect-metrics').textContent = sim.isSleeping
        ? `Getting his 8 hours in the Home Cabin so tomorrow's grind stays sharp. (${sim.totalMilestonesUnlocked}/${sim.totalMilestonesPossible} builds constructed.)`
        : sim.activeStruggle
        ? `${sim.activeStruggle.title}: ${sim.activeStruggle.detail} (${sim.activeStruggle.tutorName} from ${sim.activeStruggle.tutorUniverse} is helping him push through.)`
        : `Day ${sim.day} / ${sim.totalDays} · ${sim.totalMilestonesUnlocked} / ${sim.totalMilestonesPossible} island builds · ${sim.strugglesOvercome}/${sim.totalStruggles} struggles overcome.`;
      $('btn-inspect-log').textContent = 'Open Ledger';
      $('btn-inspect-log').dataset.target = 'ledger';
      $('btn-inspect-ask').textContent = 'Ask Mirror';
      $('btn-inspect-ask').dataset.askTopic = sim.activeStruggle ? 'your current struggle' : '';
      $('btn-inspect-ask').dataset.speaker = 'mirror';
      if (!state.activeDioramaZone) {
        enterBtn.textContent = 'Watch Up Close ↗';
        enterBtn.dataset.zone = sim.currentStationId;
        enterBtn.classList.remove('hidden');
      }
    } else {
      const pDef = Sim.PILLARS.find(function (p) {
        return p.id === targetId;
      });
      if (!pDef) return;
      const m = sim.pillars[targetId];
      const u = ev.pillars[targetId];
      $('inspect-icon').textContent = pDef.icon;
      $('inspect-title').textContent = pDef.stationName;
      $('inspect-tagline').textContent = `${pDef.name} · "${pDef.tagline}" · Stage ${m.stage}/7`;
      $('inspect-mirror-pct').textContent = `${m.pct.toFixed(1)}%`;
      $('inspect-user-pct').textContent = `${u.pct.toFixed(1)}%`;
      $('inspect-bar-mirror').style.width = `${m.pct}%`;
      $('inspect-bar-user').style.width = `${u.pct}%`;
      $('inspect-metrics').textContent = `Mirror: ${m.metrics.summary}  |  You: ${u.summary}`;
      enterBtn.textContent = 'Enter Zone ↗';
      enterBtn.dataset.zone = targetId;
      enterBtn.classList.remove('hidden');
      $('btn-inspect-log').textContent = `+ Log ${pDef.shortName}`;
      $('btn-inspect-log').dataset.target = targetId;
      $('btn-inspect-ask').textContent = 'Ask Mirror';
      $('btn-inspect-ask').dataset.askTopic = pDef.name;
      $('btn-inspect-ask').dataset.speaker = 'mirror';
    }

    card.classList.remove('hidden');
  }

  function hideInspectCard() {
    state.selectedInspect = null;
    $('inspect-card').classList.add('hidden');
    if (renderer) renderer.selectedStationId = null;
  }

  // --- CUTAWAY DIORAMA NAVIGATION ---
  function enterDiorama(zoneId) {
    const zDef = DIORAMA_ZONES.find(function (z) { return z.id === zoneId; });
    if (!zDef || !diorama) return;
    state.activeDioramaZone = zoneId;
    state.dioramaDemoActivity = null;
    openTab('island');
    hideInspectCard();

    $('diorama-canvas').classList.remove('hidden');
    $('diorama-bar').classList.remove('hidden');
    $('diorama-activity-strip').classList.remove('hidden');
    document.querySelector('.canvas-fab-group').classList.add('hidden');

    diorama.open(zoneId, state.simState);
    updateDioramaChrome();
  }

  function exitDiorama() {
    state.activeDioramaZone = null;
    state.dioramaDemoActivity = null;
    hideInspectCard();
    if (diorama) diorama.close();

    $('diorama-canvas').classList.add('hidden');
    $('diorama-bar').classList.add('hidden');
    $('diorama-activity-strip').classList.add('hidden');
    document.querySelector('.canvas-fab-group').classList.remove('hidden');
  }

  function cycleDiorama(delta) {
    if (!state.activeDioramaZone) return;
    const idx = DIORAMA_ZONES.findIndex(function (z) { return z.id === state.activeDioramaZone; });
    const nextIdx = (idx + delta + DIORAMA_ZONES.length) % DIORAMA_ZONES.length;
    AudioEngine.playUiChime('tap');
    enterDiorama(DIORAMA_ZONES[nextIdx].id);
  }

  function updateDioramaChrome() {
    const zoneId = state.activeDioramaZone;
    const zIdx = DIORAMA_ZONES.findIndex(function (z) { return z.id === zoneId; });
    const zDef = DIORAMA_ZONES[zIdx];
    if (!zDef) return;

    $('diorama-zone-title').textContent = `${zDef.title} (${zIdx + 1}/${DIORAMA_ZONES.length})`;

    const jumpBtn = $('btn-diorama-find-mirror');
    const isMirrorHere = state.simState && state.simState.currentStationId === zoneId;
    if (!isMirrorHere && state.simState) {
      jumpBtn.classList.remove('hidden');
    } else {
      jumpBtn.classList.add('hidden');
    }

    // Render 4 Zone Activity Preview Pills right along the bottom of the diorama!
    const strip = $('diorama-activity-strip');
    strip.innerHTML = '';

    const liveBtn = document.createElement('button');
    liveBtn.type = 'button';
    liveBtn.className = 'diorama-act-pill' + (!state.dioramaDemoActivity ? ' active' : '');
    liveBtn.textContent = isMirrorHere ? '● Live Here' : '○ Real-Time';
    liveBtn.addEventListener('click', function () {
      state.dioramaDemoActivity = null;
      diorama.setDemoActivity(null);
      updateDioramaChrome();
    });
    strip.appendChild(liveBtn);

    zDef.activities.forEach(function (act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'diorama-act-pill' + (state.dioramaDemoActivity === act.id ? ' active' : '');
      b.textContent = act.label;
      b.addEventListener('click', function () {
        AudioEngine.playUiChime('tap');
        state.dioramaDemoActivity = act.id;
        diorama.setDemoActivity(act.id);
        updateDioramaChrome();
      });
      strip.appendChild(b);
    });
  }

  // --- ASK MIRROR SEAN & MULTIVERSE TUTORS DRAWER ---
  function renderSpeakerStrip() {
    const strip = $('speaker-strip');
    if (!strip) return;
    strip.innerHTML = '';

    const options = [{ key: 'mirror', label: '🪞 Mirror Sean', isTutor: false }];
    Sim.PILLARS.forEach(function (p) {
      const t = Sim.TUTORS[p.id];
      if (t) {
        options.push({
          key: 'tutor:' + p.id,
          label: `${p.icon} ${t.name.replace(' Sean', '')} · ${t.universe.replace('Earth-', 'E-')}`,
          isTutor: true
        });
      }
    });

    options.forEach(function (opt) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className =
        'speaker-pill' +
        (opt.isTutor ? ' tutor-pill' : '') +
        (state.activeSpeaker === opt.key ? ' active' : '');
      b.textContent = opt.label;
      b.addEventListener('click', function () {
        AudioEngine.playUiChime('tap');
        selectSpeaker(opt.key);
      });
      strip.appendChild(b);
    });
  }

  function selectSpeaker(speakerKey, optionalQuestion) {
    state.activeSpeaker = speakerKey || 'mirror';
    if (!state.chatThreads[state.activeSpeaker]) {
      state.chatThreads[state.activeSpeaker] = [];
    }
    renderSpeakerStrip();
    onOpenAskDrawer(optionalQuestion);
  }

  function getActiveSpeakerMeta() {
    if (state.activeSpeaker.indexOf('tutor:') === 0) {
      const tid = state.activeSpeaker.slice(6);
      const t = Sim.TUTORS[tid];
      const p = Sim.PILLARS.find(function (pl) { return pl.id === tid; });
      return {
        isTutor: true,
        tutorId: tid,
        displayName: `${t.name} (${t.universe})`,
        title: `${t.name} · ${t.title}`,
        subtitle: `${t.ageLabel} · Mentor of ${p ? p.name : tid}`,
        placeholder: `Ask ${t.name} for advice...`
      };
    }
    return {
      isTutor: false,
      tutorId: null,
      displayName: 'Mirror Sean',
      title: 'Ask Mirror Sean',
      subtitle: 'Autonomous rival · Strictly grounded · Zero fluff',
      placeholder: 'Ask Mirror Sean or check in...'
    };
  }

  function updateAskStatusBar() {
    const grounded = Chat.buildGroundedState(state.simState, state.ledgerEval);
    const cfg = Chat.loadLlmConfig();
    const modeLabel = cfg.apiKey && cfg.endpoint ? 'Live API + Grounded' : 'Offline Grounded';
    const meta = getActiveSpeakerMeta();

    $('sheet-title').textContent = meta.title;
    $('sheet-subtitle').textContent = meta.subtitle;
    $('chat-input').placeholder = meta.placeholder;

    $('ask-status-chip').textContent = meta.isTutor
      ? `Day ${grounded.day} · ${meta.displayName} · ${modeLabel}`
      : `Day ${grounded.day} · ${grounded.currentStation} · ${modeLabel}`;

    const jsonBox = $('state-json-box');
    if (!jsonBox.classList.contains('hidden')) {
      jsonBox.textContent = JSON.stringify(grounded, null, 2);
    }
  }

  function onOpenAskDrawer(optionalQuestion) {
    updateAskStatusBar();
    const key = state.activeSpeaker;
    const thread = (state.chatThreads[key] = state.chatThreads[key] || []);
    const lastAt = state.lastCheckInBySpeaker[key] || 0;
    const now = Date.now();
    const grounded = Chat.buildGroundedState(state.simState, state.ledgerEval);
    const meta = getActiveSpeakerMeta();

    if (thread.length === 0 || (!meta.isTutor && now - lastAt > 120000)) {
      const opening = meta.isTutor
        ? Chat.generateTutorGreeting(meta.tutorId, grounded)
        : Chat.generateOpeningCheckIn(grounded);
      appendChatMessage('mirror', opening.text, opening.chips, meta.displayName);
      state.lastCheckInBySpeaker[key] = now;
    } else {
      renderChatMessages();
      if (state.chatChipsBySpeaker[key]) {
        renderChatChips(state.chatChipsBySpeaker[key]);
      }
    }

    if (optionalQuestion) {
      handleUserChatSubmit(optionalQuestion);
    }
  }

  function appendChatMessage(role, text, chips, senderLabel) {
    const key = state.activeSpeaker;
    const thread = (state.chatThreads[key] = state.chatThreads[key] || []);
    const meta = getActiveSpeakerMeta();
    thread.push({
      role: role,
      sender: role === 'user' ? 'You' : senderLabel || meta.displayName,
      text: text,
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
    if (thread.length > 40) thread.shift();
    Ledger.saveChatThreads(state.chatThreads);
    renderChatMessages();
    if (chips) {
      state.chatChipsBySpeaker[key] = chips;
      renderChatChips(chips);
    }
  }

  function renderChatMessages() {
    const container = $('chat-messages');
    const thread = state.chatThreads[state.activeSpeaker] || [];
    container.innerHTML = '';
    thread.forEach(function (m) {
      const row = document.createElement('div');
      row.className = `msg-row ${m.role}`;

      const sender = document.createElement('div');
      sender.className = 'msg-sender';
      sender.textContent = `${m.sender || (m.role === 'mirror' ? 'Mirror Sean' : 'You')} · ${m.ts}`;

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      bubble.textContent = m.text;

      row.appendChild(sender);
      row.appendChild(bubble);
      container.appendChild(row);
    });
    container.scrollTop = container.scrollHeight;
  }

  function renderChatChips(chips) {
    const bar = $('chat-chips');
    bar.innerHTML = '';
    chips.forEach(function (chip) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = chip.kind === 'log' ? 'chat-chip log-chip' : 'chat-chip';
      btn.textContent = chip.label;
      btn.addEventListener('click', function () {
        if (chip.kind === 'log') {
          const entry = Ledger.recordAction(state.ledger, chip.action);
          if (entry) {
            AudioEngine.playUiChime('log');
            refreshState();
            appendChatMessage('user', chip.label);
            const grounded = Chat.buildGroundedState(state.simState, state.ledgerEval);
            const meta = getActiveSpeakerMeta();
            const req = meta.isTutor
              ? Chat.askTutor(meta.tutorId, '', grounded, entry)
              : Chat.ask('', grounded, entry);
            req.then(function (reply) {
              appendChatMessage('mirror', reply.text, reply.chips, meta.displayName);
              state.lastCheckInBySpeaker[state.activeSpeaker] = Date.now();
            });
            showToast(`Logged: ${entry.label}`);
          }
        } else {
          handleUserChatSubmit(chip.text);
        }
      });
      bar.appendChild(btn);
    });
  }

  async function handleUserChatSubmit(text) {
    const clean = (text || '').trim();
    if (!clean) return;
    appendChatMessage('user', clean);
    const grounded = Chat.buildGroundedState(state.simState, state.ledgerEval);
    const meta = getActiveSpeakerMeta();
    const reply = meta.isTutor
      ? await Chat.askTutor(meta.tutorId, clean, grounded)
      : await Chat.ask(clean, grounded);
    appendChatMessage('mirror', reply.text, reply.chips, meta.displayName);
    state.lastCheckInBySpeaker[state.activeSpeaker] = Date.now();
    updateAskStatusBar();
  }

  // --- LEDGER PANEL ---
  function renderLedgerPanel() {
    const sim = state.simState;
    const ev = state.ledgerEval;
    const delta = Math.round((ev.overallPct - sim.overallPct) * 10) / 10;

    $('ledger-delta-headline').textContent =
      delta >= 0
        ? `+${delta.toFixed(1)}% ahead of Mirror Sean`
        : `${Math.abs(delta).toFixed(1)}% behind Mirror Sean`;
    $('ledger-you-pct').textContent = `You ${ev.overallPct.toFixed(1)}%`;
    $('ledger-mirror-pct').textContent = `Mirror ${sim.overallPct.toFixed(1)}%`;

    // Side-by-side 6 pillar comparison bars
    const cmpGrid = $('ledger-compare-bars');
    cmpGrid.innerHTML = '';
    Sim.PILLARS.forEach(function (p) {
      const mPct = sim.pillars[p.id].pct;
      const uPct = ev.pillars[p.id].pct;
      const d = Math.round((uPct - mPct) * 10) / 10;
      const item = document.createElement('div');
      item.className = 'cmp-item';
      item.innerHTML = `
        <div class="cmp-top">
          <span>${p.icon} ${p.shortName}</span>
          <span class="cmp-delta ${d >= 0 ? 'ahead' : 'behind'}">${d >= 0 ? '+' : ''}${d.toFixed(1)}%</span>
        </div>
        <div class="dual-bar">
          <div class="dual-bar-mirror" style="width:${mPct}%"></div>
          <div class="dual-bar-user" style="width:${uPct}%"></div>
        </div>
      `;
      cmpGrid.appendChild(item);
    });

    // Fast logging cards for each of the 6 pillars
    const formsWrap = $('ledger-forms');
    formsWrap.innerHTML = '';
    const stats = state.ledger.stats;

    Sim.PILLARS.forEach(function (p) {
      const card = document.createElement('div');
      card.className = 'ledger-pillar-card';
      card.id = 'ledger-card-' + p.id;
      const u = ev.pillars[p.id];
      const m = sim.pillars[p.id];

      const head = document.createElement('div');
      head.className = 'lp-head';
      head.innerHTML = `
        <span class="lp-title">${p.icon} ${p.name}</span>
        <span class="lp-pct">You ${u.pct.toFixed(1)}% <span class="tiny-muted">/ ${m.pct.toFixed(1)}%</span></span>
      `;

      const summary = document.createElement('div');
      summary.className = 'lp-summary';
      summary.textContent = u.summary;

      const actions = document.createElement('div');
      actions.className = 'lp-actions';

      const addQuickBtn = function (label, actionObj, isDone) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quick-btn' + (isDone ? ' done' : '');
        b.textContent = label;
        b.addEventListener('click', function () {
          const entry = Ledger.recordAction(state.ledger, actionObj);
          if (entry) {
            AudioEngine.playUiChime('log');
            refreshState();
            showToast(entry.label);
          }
        });
        actions.appendChild(b);
      };

      if (p.id === 'social') {
        addQuickBtn('+1 Real Convo', { pillar: 'social', type: 'social_convo' });
        addQuickBtn('+1 Curiosity', { pillar: 'social', type: 'social_curiosity' });
        addQuickBtn('+1 Spoke Out', { pillar: 'social', type: 'social_spoke' });
      } else if (p.id === 'health') {
        addQuickBtn('+1 Workout', { pillar: 'health', type: 'health_workout' });
        addQuickBtn('+500m Sled', { pillar: 'health', type: 'health_sled', amount: 500 });
        addQuickBtn(
          stats.health.hyroxFinished ? '✓ Hyrox Finished' : 'Mark Hyrox Done',
          { pillar: 'health', type: 'health_hyrox_toggle' },
          stats.health.hyroxFinished
        );
      } else if (p.id === 'golf') {
        addQuickBtn('+1 Range / Putting', { pillar: 'golf', type: 'golf_range' });
        const form = document.createElement('form');
        form.className = 'inline-score-form';
        form.innerHTML = `<input type="number" min="60" max="150" placeholder="18-hole" aria-label="18-hole golf score" /><button type="submit" class="quick-btn">Log Score</button>`;
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const inp = form.querySelector('input');
          const score = Number(inp.value);
          if (!score || score < 60 || score > 150) {
            showToast('Enter a valid 18-hole score (60–150)');
            return;
          }
          const entry = Ledger.recordAction(state.ledger, { pillar: 'golf', type: 'golf_round', score: score });
          if (entry) {
            AudioEngine.playUiChime('log');
            inp.value = '';
            refreshState();
            showToast(entry.label);
          }
        });
        actions.appendChild(form);
      } else if (p.id === 'mind') {
        addQuickBtn('+15m Vietnamese', { pillar: 'mind', type: 'mind_viet', minutes: 15 });
        addQuickBtn('+30m Vietnamese', { pillar: 'mind', type: 'mind_viet', minutes: 30 });
        addQuickBtn('+1 Book Finished', { pillar: 'mind', type: 'mind_book' });
      } else if (p.id === 'expression') {
        addQuickBtn('+1 AI Build / Lab', { pillar: 'expression', type: 'exp_ai' });
        addQuickBtn('+1 Project Milestone', { pillar: 'expression', type: 'exp_project' });
        addQuickBtn('+1 Creative Piece', { pillar: 'expression', type: 'exp_creative' });
      } else if (p.id === 'adventure') {
        addQuickBtn(`+10% Fire Pit (${stats.adventure.firePitPct}%)`, {
          pillar: 'adventure',
          type: 'adv_firepit',
          delta: 10
        });
        addQuickBtn(
          stats.adventure.soloTripDone ? '✓ Solo Trip' : 'Solo Trip Done',
          { pillar: 'adventure', type: 'adv_solo_toggle' },
          stats.adventure.soloTripDone
        );
        addQuickBtn(
          stats.adventure.victoriaTripDone ? '✓ Trip w/ Victoria' : 'Trip w/ Victoria Done',
          { pillar: 'adventure', type: 'adv_victoria_toggle' },
          stats.adventure.victoriaTripDone
        );
      }

      card.appendChild(head);
      card.appendChild(summary);
      card.appendChild(actions);
      formsWrap.appendChild(card);
    });

    // Update Save Status Indicator so Sean always sees confirmed durable storage
    const saveEl = $('ledger-save-status');
    if (saveEl) {
      const st = Ledger.getStorageStatus();
      if (st.error) {
        saveEl.textContent = `⚠️ ${st.error}`;
        saveEl.style.color = '#B91C1C';
      } else if (st.lastSavedAt) {
        const tStr = new Date(st.lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        saveEl.textContent = `✓ Saved on this device (${state.ledger.logs.length} logs · last saved ${tStr})`;
        saveEl.style.color = '#3A4423';
      } else {
        saveEl.textContent = '✓ Auto-saving to localStorage + IndexedDB on this device.';
        saveEl.style.color = '#5F684F';
      }
    }

    // Recent Logs History
    const hist = $('ledger-history');
    hist.innerHTML = '';
    $('ledger-log-count').textContent = `${state.ledger.logs.length} logs`;
    if (state.ledger.logs.length === 0) {
      hist.innerHTML = '<p class="tiny-muted">No entries logged yet. Tap any button above to get on the board.</p>';
    } else {
      state.ledger.logs.slice(0, 12).forEach(function (entry) {
        const row = document.createElement('div');
        row.className = 'history-row';
        const dStr = new Date(entry.ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
        const tStr = new Date(entry.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        row.innerHTML = `
          <div>
            <div>${entry.label}</div>
            <div class="history-meta">${dStr} · ${tStr}</div>
          </div>
        `;
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'btn-ghost-xs';
        undoBtn.textContent = 'Undo';
        undoBtn.addEventListener('click', function () {
          Ledger.undoLogEntry(state.ledger, entry.id);
          refreshState();
          showToast('Entry undone');
        });
        row.appendChild(undoBtn);
        hist.appendChild(row);
      });
    }
  }

  // --- GOALS & VISION 2027 PANEL ---
  function renderGoalsPanel() {
    $('big-idea-text').textContent = `"${Sim.BIG_IDEA}"`;
    const sim = state.simState;
    const ev = state.ledgerEval;

    // Active Struggle Banner (if Mirror Sean is in a deterministic struggle window)
    const strBanner = $('goals-struggle-banner');
    if (sim.activeStruggle) {
      strBanner.classList.remove('hidden');
      strBanner.innerHTML = `
        <div><strong>🌧️ Active Struggle (Day ${sim.activeStruggle.dayInStruggle}/${sim.activeStruggle.totalStruggleDays}): ${sim.activeStruggle.title}</strong></div>
        <div>${sim.activeStruggle.detail}</div>
        <div style="margin-top:4px;">✨ <strong>${sim.activeStruggle.tutorName} (${sim.activeStruggle.tutorUniverse}):</strong> "${sim.activeStruggle.mentorLine}"</div>
      `;
    } else {
      strBanner.classList.add('hidden');
    }

    // 6 Multiverse Older-Sean Tutors Grid
    const tutorsList = $('tutors-list');
    tutorsList.innerHTML = '';
    Sim.PILLARS.forEach(function (p) {
      const t = Sim.TUTORS[p.id];
      if (!t) return;
      const isMentoring = Boolean(sim.activeStruggle && sim.activeStruggle.pillarId === p.id);
      const quote = isMentoring ? sim.activeStruggle.mentorLine : t.quotes[sim.day % t.quotes.length];
      const card = document.createElement('div');
      card.className = 'tutor-card' + (isMentoring ? ' active-mentor' : '');
      card.innerHTML = `
        <div class="tutor-head">
          <span class="tutor-name">${t.name}</span>
          <span class="tutor-earth">${t.universe}</span>
        </div>
        <div class="tutor-role">${p.icon} ${t.title} · ${p.shortName}</div>
        <div class="tutor-quote">"${quote}"</div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="btn-primary-xs ask-tutor-btn">Ask Advice</button>
          <button type="button" class="btn-ghost-xs visit-tutor-btn">${isMentoring ? 'Watch ↗' : 'Visit ↗'}</button>
        </div>
      `;
      card.querySelector('.ask-tutor-btn').addEventListener('click', function () {
        state.activeSpeaker = 'tutor:' + p.id;
        openTab('ask');
      });
      card.querySelector('.visit-tutor-btn').addEventListener('click', function () {
        exitDiorama();
        openTab('island');
        renderer.focusOnTutor(p.id);
        renderInspectCard('tutor:' + p.id);
      });
      tutorsList.appendChild(card);
    });

    const list = $('goals-list');
    list.innerHTML = '';

    Sim.PILLARS.forEach(function (p) {
      const m = sim.pillars[p.id];
      const u = ev.pillars[p.id];
      const card = document.createElement('div');
      card.className = 'goal-card';

      const goalsHtml = p.goals
        .map(function (g) {
          return `<li>${g}</li>`;
        })
        .join('');

      const msHtml = p.milestones
        .map(function (ms) {
          const unlocked = m.pct >= ms.pct;
          return `<div class="ms-chip ${unlocked ? 'unlocked' : ''}">${unlocked ? '✓' : '○'} ${ms.pct}% · ${ms.title}</div>`;
        })
        .join('');

      card.innerHTML = `
        <div class="goal-card-head">
          <div>
            <div class="goal-card-title">${p.icon} ${p.name} — ${p.stationName}</div>
            <div class="goal-card-sub">"${p.tagline}" · Mirror ${m.pct.toFixed(1)}% vs. You ${u.pct.toFixed(1)}%</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button type="button" class="btn-primary-xs enter-goal-btn" data-station="${p.id}">Enter ↗</button>
            <button type="button" class="btn-ghost-xs jump-btn" data-station="${p.id}">Map</button>
          </div>
        </div>
        <ul class="goal-bullets">${goalsHtml}</ul>
        <div class="milestone-chips">${msHtml}</div>
      `;

      card.querySelector('.enter-goal-btn').addEventListener('click', function () {
        AudioEngine.playUiChime('tap');
        enterDiorama(p.id);
      });
      card.querySelector('.jump-btn').addEventListener('click', function () {
        exitDiorama();
        openTab('island');
        renderer.focusOnStation(p.id);
        renderInspectCard(p.id);
      });

      list.appendChild(card);
    });
  }

  // --- Wire Events & Boot ---
  function bindUiEvents() {
    // Bottom Navigation Tabs
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        AudioEngine.playUiChime('tap');
        openTab(btn.dataset.tab);
      });
    });

    // Bottom Sheet Chrome Controls
    $('btn-sheet-close').addEventListener('click', function () {
      openTab('island');
    });
    $('btn-sheet-expand').addEventListener('click', toggleSheetExpand);
    $('btn-sheet-size').addEventListener('click', toggleSheetExpand);

    // Top HUD Controls
    $('btn-pause').addEventListener('click', function () {
      state.paused = !state.paused;
      renderer.setPaused(state.paused);
      if (diorama) diorama.setPaused(state.paused);
      $('icon-pause').textContent = state.paused ? '▶' : '⏸';
      $('btn-pause').classList.toggle('active', state.paused);
      showToast(state.paused ? 'Animation paused (clock still live)' : 'Animation resumed');
    });

    $('btn-audio').addEventListener('click', function () {
      const on = AudioEngine.toggle();
      $('icon-audio').textContent = on ? '🔊' : '🔇';
      $('btn-audio').classList.toggle('active', on);
      showToast(on ? 'Island ambient audio on' : 'Audio muted');
    });

    $('hud-struggle-badge').addEventListener('click', function () {
      if (!state.simState || !state.simState.activeStruggle) return;
      AudioEngine.playUiChime('tap');
      openTab('island');
      renderer.focusOnMirrorSean();
      renderInspectCard('mirror_sean');
    });

    // Camera FABs
    $('btn-find-mirror').addEventListener('click', function () {
      AudioEngine.playUiChime('tap');
      openTab('island');
      renderer.focusOnMirrorSean();
      renderInspectCard('mirror_sean');
    });

    $('btn-reset-cam').addEventListener('click', function () {
      AudioEngine.playUiChime('tap');
      renderer.resetCamera();
      hideInspectCard();
    });

    // Inspect Card & Diorama Nav Buttons
    $('btn-close-inspect').addEventListener('click', hideInspectCard);
    $('btn-inspect-enter').addEventListener('click', function () {
      const z = $('btn-inspect-enter').dataset.zone;
      if (z) {
        AudioEngine.playUiChime('tap');
        enterDiorama(z);
      }
    });
    $('btn-exit-diorama').addEventListener('click', function () {
      AudioEngine.playUiChime('tap');
      exitDiorama();
    });
    $('btn-diorama-prev').addEventListener('click', function () {
      cycleDiorama(-1);
    });
    $('btn-diorama-next').addEventListener('click', function () {
      cycleDiorama(1);
    });
    $('btn-diorama-find-mirror').addEventListener('click', function () {
      if (state.simState && state.simState.currentStationId) {
        AudioEngine.playUiChime('tap');
        enterDiorama(state.simState.currentStationId);
      }
    });
    $('btn-inspect-log').addEventListener('click', function () {
      const target = $('btn-inspect-log').dataset.target;
      openTab('ledger');
      if (target && target !== 'ledger') {
        setTimeout(function () {
          const el = $('ledger-card-' + target);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    });
    $('btn-inspect-ask').addEventListener('click', function () {
      const speaker = $('btn-inspect-ask').dataset.speaker || 'mirror';
      const topic = $('btn-inspect-ask').dataset.askTopic;
      state.activeSpeaker = speaker;
      openTab('ask');
      if (topic) {
        onOpenAskDrawer(`How are we looking on ${topic}?`);
      }
    });

    // Ask Mirror Form & Tools
    $('chat-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const inp = $('chat-input');
      const txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      handleUserChatSubmit(txt);
    });

    $('btn-toggle-state-json').addEventListener('click', function () {
      const box = $('state-json-box');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        const grounded = Chat.buildGroundedState(state.simState, state.ledgerEval);
        box.textContent = JSON.stringify(grounded, null, 2);
      }
    });

    $('btn-toggle-llm-cfg').addEventListener('click', function () {
      const box = $('llm-cfg-box');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        const cfg = Chat.loadLlmConfig();
        $('llm-endpoint').value = cfg.endpoint || '';
        $('llm-model').value = cfg.model || 'gpt-4o-mini';
        $('llm-key').value = cfg.apiKey || '';
      }
    });

    $('btn-save-llm').addEventListener('click', function () {
      Chat.saveLlmConfig({
        endpoint: $('llm-endpoint').value.trim(),
        model: $('llm-model').value.trim() || 'gpt-4o-mini',
        apiKey: $('llm-key').value.trim()
      });
      $('llm-cfg-box').classList.add('hidden');
      updateAskStatusBar();
      showToast('API settings saved locally');
    });

    $('btn-clear-llm').addEventListener('click', function () {
      Chat.saveLlmConfig({ endpoint: '', model: 'gpt-4o-mini', apiKey: '' });
      $('llm-endpoint').value = '';
      $('llm-key').value = '';
      $('llm-cfg-box').classList.add('hidden');
      updateAskStatusBar();
      showToast('Switched to offline grounded mode');
    });

    // Ledger Sync Link & JSON Export / Import
    $('btn-sync-link').addEventListener('click', function () {
      const link = Ledger.buildSyncUrl(state.ledger);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(
          function () {
            showToast('Sync link copied! Open it on another device/browser');
          },
          function () {
            showToast('Copy failed — use Export JSON instead');
          }
        );
      } else {
        showToast('Clipboard unavailable — use Export JSON');
      }
    });

    $('btn-export-json').addEventListener('click', function () {
      const json = Ledger.exportJson(state.ledger);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const d = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `mirror-sean-ledger-${d}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported JSON backup');
    });

    $('btn-copy-json').addEventListener('click', function () {
      const json = Ledger.exportJson(state.ledger);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).then(
          function () {
            showToast('Copied ledger JSON to clipboard');
          },
          function () {
            showToast('Copy failed — use Export JSON instead');
          }
        );
      } else {
        showToast('Clipboard unavailable — use Export JSON');
      }
    });

    $('input-import-file').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          state.ledger = Ledger.importJson(reader.result);
          refreshState();
          showToast('Ledger imported successfully');
        } catch (err) {
          showToast('Import failed: invalid JSON');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    $('btn-import-paste').addEventListener('click', function () {
      const txt = $('textarea-import-json').value.trim();
      if (!txt) return;
      try {
        state.ledger = Ledger.importJson(txt);
        $('textarea-import-json').value = '';
        refreshState();
        showToast('Ledger imported from JSON');
      } catch (err) {
        showToast('Import failed: invalid JSON');
      }
    });

    // Dev / Inspect Scrub & Lighting Controls
    $('dev-preview-toggle').addEventListener('change', function (e) {
      state.previewMode = e.target.checked;
      refreshState();
      showToast(state.previewMode ? 'Preview scrub enabled (read-only)' : 'Returned to live real-time clock');
    });

    $('dev-day-slider').addEventListener('input', function (e) {
      state.previewDay = Number(e.target.value);
      if (!state.previewMode) {
        state.previewMode = true;
        $('dev-preview-toggle').checked = true;
      }
      refreshState();
    });

    document.querySelectorAll('[data-scrub-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const d = Number(btn.dataset.scrubDay);
        state.previewMode = true;
        state.previewDay = d;
        $('dev-preview-toggle').checked = true;
        $('dev-day-slider').value = d;
        refreshState();
      });
    });

    document.querySelectorAll('#dev-lighting-pills [data-light]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.lightingOverride = btn.dataset.light;
        document.querySelectorAll('#dev-lighting-pills [data-light]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        refreshState();
      });
    });

    document.querySelectorAll('#dev-activity-pills [data-activity]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const actId = btn.dataset.activity;
        state.activityOverride = actId;
        document.querySelectorAll('#dev-activity-pills [data-activity]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        refreshState();
        if (actId !== 'auto') {
          openTab('island');
          // Wait one animation frame so renderer computes Mirror Sean's prop-anchored position, then zoom right in!
          requestAnimationFrame(function () {
            renderer.focusOnMirrorSean();
          });
          showToast('Watching: ' + btn.textContent.trim());
        } else {
          showToast('Returned to autonomous schedule');
        }
      });
    });
  }

  function boot() {
    const canvas = $('island-canvas');
    renderer = new MirrorIsland.Renderer(canvas, {
      onSelectStation: function (stationId) {
        AudioEngine.playUiChime('tap');
        if (state.activeTab !== 'island') openTab('island');
        renderInspectCard(stationId);
      },
      onSelectMirrorSean: function () {
        AudioEngine.playUiChime('tap');
        if (state.activeTab !== 'island') openTab('island');
        renderInspectCard('mirror_sean');
      },
      onSelectTutor: function (pillarId) {
        AudioEngine.playUiChime('tap');
        if (state.activeTab !== 'island') openTab('island');
        renderInspectCard('tutor:' + pillarId);
      },
      onSelectHomeCabin: function () {
        AudioEngine.playUiChime('tap');
        if (state.activeTab !== 'island') openTab('island');
        renderInspectCard('home_bed');
      },
      onClearSelection: function () {
        hideInspectCard();
      }
    });

    const dioramaCanvas = $('diorama-canvas');
    diorama = new MirrorIsland.Diorama(dioramaCanvas, {
      onSelectHotspot: function (hit) {
        AudioEngine.playUiChime('tap');
        if (hit.kind === 'tutor') {
          renderInspectCard('tutor:' + hit.id);
        } else if (hit.kind === 'mirror_sean') {
          renderInspectCard('mirror_sean');
        } else if (hit.kind === 'lamp') {
          showToast('Toggled cozy bedside lamp!');
        } else {
          renderInspectCard(`artifact:${state.activeDioramaZone}:${hit.id}`);
        }
      },
      onClearHotspot: function () {
        hideInspectCard();
      }
    });

    window.addEventListener('resize', function () {
      renderer.resize();
      if (diorama) diorama.resize();
    });

    bindUiEvents();

    // Check if opened with a 1-tap #sync=... transfer link
    if (window.location.hash && window.location.hash.indexOf('#sync=') === 0) {
      const imported = Ledger.parseSyncHash(window.location.hash);
      if (imported) {
        state.ledger = imported;
        if (history.replaceState) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        showToast(`Synced ${imported.logs.length} ledger entries!`);
      }
    }

    refreshState();
    renderer.start();
    diorama.start();

    // Async backup recovery (restores from IndexedDB or CacheStorage if iOS cleared localStorage)
    Ledger.hydrateFromBackups(state.ledger).then(function (restored) {
      if (restored) {
        state.ledger = restored;
        refreshState();
      }
    });

    // Real-time deterministic catch-up tick every 15 seconds (and on tab visibility resume!)
    setInterval(function () {
      if (!state.previewMode) {
        refreshState();
      }
    }, 15000);

    // Flush storage on iOS background/close so inputs never get dropped
    window.addEventListener('pagehide', function () {
      Ledger.save(state.ledger);
      Ledger.saveChatThreads(state.chatThreads);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        Ledger.save(state.ledger);
        Ledger.saveChatThreads(state.chatThreads);
      } else if (!state.previewMode) {
        refreshState();
      }
    });

    window.addEventListener('storage', function (e) {
      if (e.key === 'mirror_sean_370_user_ledger_v1') {
        state.ledger = Ledger.load();
        refreshState();
      }
    });

    // Register offline Service Worker for iPhone PWA / Airplane Mode support
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // Ignore registration errors gracefully
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
