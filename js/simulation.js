/**
 * Mirror Sean: 370-Day Island — Deterministic Simulation Engine
 * 100% deterministic, read-only autonomous progress from 2026-12-27 to 2027-12-31.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});

  const TOTAL_DAYS = 370;
  // Local midnight start and end for the 370-day competition (Dec 27–31 2026 = 5 days + 365 days of 2027 = 370)
  const START_DATE = new Date(2026, 11, 27, 0, 0, 0, 0);
  const END_DATE = new Date(2027, 11, 31, 23, 59, 59, 999);
  const MS_PER_DAY = 86400000;

  const BIG_IDEA =
    "Be disciplined, don't be afraid to fail, at the end of the day none of this truly matters so who cares.";

  // Structured self-improvement activities Mirror Sean physically performs (4 per district + Home Cabin!)
  const ACTIVITIES = {
    // Health
    squat_rack: { id: 'squat_rack', pillarId: 'health', label: 'Squatting in power rack', minStage: 0 },
    hyrox_sled: { id: 'hyrox_sled', pillarId: 'health', label: 'Pushing Hyrox sled', minStage: 0 },
    health_pullups: { id: 'health_pullups', pillarId: 'health', label: 'Strict pull-up sets', minStage: 1 },
    health_rower: { id: 'health_rower', pillarId: 'health', label: 'Rowing 2k Hyrox intervals', minStage: 2 },
    track_run: { id: 'track_run', pillarId: 'health', label: 'Running 400m track laps', minStage: 5 },
    // Golf
    golf_swing: { id: 'golf_swing', pillarId: 'golf', label: 'Grooving iron swings', minStage: 0 },
    golf_putt: { id: 'golf_putt', pillarId: 'golf', label: 'Lag putting drills', minStage: 1 },
    golf_bunker: { id: 'golf_bunker', pillarId: 'golf', label: 'Sand bunker wedge escapes', minStage: 2 },
    golf_scorecard: { id: 'golf_scorecard', pillarId: 'golf', label: 'Reviewing round scorecard', minStage: 3 },
    // Mind
    viet_study: { id: 'viet_study', pillarId: 'mind', label: 'Studying Tiếng Việt', minStage: 0 },
    tea_reading: { id: 'tea_reading', pillarId: 'mind', label: 'Reading over warm tea', minStage: 0 },
    mind_koi: { id: 'mind_koi', pillarId: 'mind', label: 'Reflecting by the Koi pond', minStage: 2 },
    mind_calligraphy: { id: 'mind_calligraphy', pillarId: 'mind', label: 'Vietnamese tone flashcards', minStage: 1 },
    // Self-Expression / Create
    pc_coding: { id: 'pc_coding', pillarId: 'expression', label: 'Building AI at PC desk', minStage: 0 },
    art_easel: { id: 'art_easel', pillarId: 'expression', label: 'Painting at studio easel', minStage: 0 },
    exp_holo: { id: 'exp_holo', pillarId: 'expression', label: 'Debugging AI holo-board', minStage: 2 },
    exp_sculpt: { id: 'exp_sculpt', pillarId: 'expression', label: 'Crafting creative prototype', minStage: 1 },
    // Social & Emotion
    social_talk: { id: 'social_talk', pillarId: 'social', label: 'Speaking out & listening', minStage: 0 },
    social_garden: { id: 'social_garden', pillarId: 'social', label: 'Tending courtyard flowers', minStage: 0 },
    social_cafe: { id: 'social_cafe', pillarId: 'social', label: 'Unhurried café catch-up', minStage: 2 },
    social_speak: { id: 'social_speak', pillarId: 'social', label: 'Speaking at open amphitheater', minStage: 3 },
    // Adventure
    firepit_build: { id: 'firepit_build', pillarId: 'adventure', label: 'Building & stoking fire pit', minStage: 0 },
    adventure_plan: { id: 'adventure_plan', pillarId: 'adventure', label: 'Charting next adventure', minStage: 0 },
    adv_hammock: { id: 'adv_hammock', pillarId: 'adventure', label: 'String lights & deck rest', minStage: 2 },
    adv_kayak: { id: 'adv_kayak', pillarId: 'adventure', label: 'Prepping kayak at the pier', minStage: 3 },
    // Home Cabin
    sleeping: { id: 'sleeping', pillarId: 'home_bed', label: 'Sleeping · Recharging for tomorrow', minStage: 0 },
    cabin_journal: { id: 'cabin_journal', pillarId: 'home_bed', label: 'Writing daily cabin journal', minStage: 0 }
  };

  // Authentic Vietnamese phrases-of-the-day for Mind Pavilion Notebook inspection
  const VIETNAMESE_PHRASES = [
    { vi: 'Một chút mỗi ngày', pron: 'moht choot moy ngai', en: 'A little bit every day' },
    { vi: 'Cố lên nhé!', pron: 'koh len nyeh', en: 'Keep going / you got this!' },
    { vi: 'Đừng sợ thất bại', pron: 'doong suh tut bai', en: "Don't be afraid to fail" },
    { vi: 'Hôm nay bạn thế nào?', pron: 'hohm nay bahn teh now', en: 'How are you doing today?' },
    { vi: 'Tôi đang học tiếng Việt', pron: 'toy dahng hok tee-eng vee-et', en: 'I am learning Vietnamese' },
    { vi: 'Chậm mà chắc', pron: 'chum mah chahk', en: 'Slow and steady' },
    { vi: 'Cà phê sữa đá', pron: 'kah feh soo-ah dah', en: 'Vietnamese iced coffee with condensed milk' },
    { vi: 'Kiên trì là chìa khóa', pron: 'kee-en tree lah chee-ah kwah', en: 'Persistence is the key' },
    { vi: 'Sống trọn từng khoảnh khắc', pron: 'sohng trohn toong kwahn kahk', en: 'Live every moment fully' },
    { vi: 'Lắng nghe thật lòng', pron: 'lahng ngeh tut lohng', en: 'Listen with genuine heart' },
    { vi: 'Hành trình vạn dặm', pron: 'hahn trinh vahn zahm', en: 'A journey of ten thousand miles' },
    { vi: 'Làm hết sức mình', pron: 'lahm het sook ming', en: 'Give it your full effort' }
  ];

  // Varied-genre reading list Mirror Sean works through over the 370 days
  const READING_LIST = [
    'Meditations — Philosophy',
    'The Making of the Atomic Bomb — History',
    'Project Hail Mary — Sci-Fi',
    'The Inner Game of Golf — Sports Psych',
    'Outlive — Health Science',
    'The Creative Act — Craft & Art',
    'Endurance (Shackleton) — Adventure',
    'The Sympathizer — Vietnamese Fiction',
    'Thinking in Systems — Systems',
    'Four Thousand Weeks — Time & Perspective',
    'Range — Learning & Breadth',
    'Dune — Sci-Fi',
    'Vagabonding — Solo Travel',
    'Atomic Habits — Discipline',
    'A Short History of Nearly Everything — Science',
    'Sapiens — History',
    'The Art of Learning — Mastery',
    'Can\'t Hurt Me — Endurance',
    'The Design of Everyday Things — Design',
    'Man\'s Search for Meaning — Philosophy',
    'Greenlights — Memoir',
    'The Obstacle Is the Way — Stoicism',
    'Breath — Physiology',
    'The Alchemist — Fiction'
  ];

  const AI_PROJECTS = [
    'Personal Knowledge RAG Assistant',
    'Golf Swing Tempo Video Analyzer',
    'Vietnamese Tone Shadowing Coach',
    'Hyrox Pacing & Split Predictor',
    'Generative Isometric Pixel Sketcher',
    'Daily Reflection Voice-to-Journal Agent',
    'Local-First Autonomous Rival Sim',
    'Smart Trip Itinerary & Packing Builder'
  ];

  function getDioramaArtifacts(zoneId, simState, ledgerEval) {
    const day = simState.day;
    const p = simState.pillars[zoneId];
    const u = ledgerEval && ledgerEval.pillars ? ledgerEval.pillars[zoneId] : null;
    const struggle = simState.activeStruggle && simState.activeStruggle.pillarId === zoneId ? simState.activeStruggle : null;

    if (zoneId === 'health') {
      const squatLbs = Math.round(185 + (p.pct / 100) * 95); // realistic 185 -> 280 lbs progression
      return {
        whiteboard: {
          icon: '📋',
          title: 'Hyrox & Strength Whiteboard',
          subtitle: `Day ${day} / 370 · Health ${p.pct}%`,
          body: `Mirror Sean logged ${p.metrics.workouts} workouts & ${(p.metrics.sledMeters / 1000).toFixed(1)}km of sled pushes. ` +
            (p.metrics.hyroxDone ? 'Hyrox race: FINISHED! ' : 'Hyrox race prep: active block. ') +
            (struggle ? `\n\n🌧️ Active note: "${struggle.title} — ${struggle.detail}"` : '\n\nNext focus: crisp barbell reps + aerobic engine.') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        squat_rack: {
          icon: '🏋️',
          title: '4-Post Power Squat Rack',
          subtitle: `Working top set: ~${squatLbs} lb`,
          body: `Mirror Sean anchors his week right here in the steel rack — heavy compound lifts twice a week so his legs stay bullet-proof for Hyrox sled pushes and lunges.`
        }
      };
    }

    if (zoneId === 'golf') {
      return {
        scorecard: {
          icon: '⛳',
          title: 'Clubhouse Scorecard Board',
          subtitle: `Avg ${p.metrics.avgScore} · Best ${p.metrics.bestScore}`,
          body: `Mirror Sean has logged ${p.metrics.rounds} rounds & ${p.metrics.rangeSessions} range sessions. ` +
            `Sub-90 milestone: ${p.metrics.sub90 ? 'UNLOCKED ✓' : 'In progress'} · Sub-85 milestone: ${p.metrics.sub85 ? 'UNLOCKED ✓' : 'In progress'}.` +
            (struggle ? `\n\n🌧️ Slump note: "${struggle.title} — ${struggle.detail}"` : '') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        range_mat: {
          icon: '🏌️',
          title: 'Driving Range & Wedge Mat',
          subtitle: '60% Short Game · 40% Stock Tee Shot',
          body: `Yellow ball basket stocked fresh. Scratch Sean (Earth-82) wrote on the mat border: "Boring fairways and crisp 80-yard wedges break 85."`
        }
      };
    }

    if (zoneId === 'mind') {
      const phrase = VIETNAMESE_PHRASES[day % VIETNAMESE_PHRASES.length];
      const finishedCount = Math.min(READING_LIST.length, p.metrics.books);
      const recentBooks = finishedCount > 0
        ? READING_LIST.slice(Math.max(0, finishedCount - 4), finishedCount).join(' · ')
        : 'Currently reading: ' + READING_LIST[0];
      return {
        notebook: {
          icon: '🇻🇳',
          title: 'Vietnamese Study Notebook',
          subtitle: `${p.metrics.vietHours}h studied · Phrase of Day ${day}`,
          body: `"${phrase.vi}"\n(${phrase.pron})\nMeaning: "${phrase.en}"\n\n` +
            (struggle ? `🌧️ Plateau note: ${struggle.detail}` : 'Daily rep: 20 minutes shadowing audio aloud.') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        bookshelf: {
          icon: '📚',
          title: 'Varied-Genre Library Shelf',
          subtitle: `${p.metrics.books} books finished · ${p.metrics.genres} genres`,
          body: `${recentBooks}\n\nScholar Sean (Earth-44) keeps mixing history, sci-fi, philosophy, and craft so thinking never goes stale.`
        }
      };
    }

    if (zoneId === 'expression') {
      const proj = AI_PROJECTS[Math.floor(day / 45) % AI_PROJECTS.length];
      return {
        computer: {
          icon: '💻',
          title: 'AI Builder Computer Terminal',
          subtitle: `${p.metrics.aiBuilds} AI builds shipped · ${p.metrics.projectWeeks} active wks`,
          body: `Current active build on screen:\n> ${proj}\n\n` +
            (struggle ? `🌧️ Debug log: ${struggle.detail}` : 'Status: Shipping small working prototypes out loud every week.') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        easel: {
          icon: '🎨',
          title: 'Studio Art Easel',
          subtitle: `${p.metrics.creativePieces} creative pieces shared`,
          body: `Fresh acrylic & digital studies pinned beside the desk. Architect Sean (Earth-99): "Make weird things out loud — none of this matters enough to hide them."`
        }
      };
    }

    if (zoneId === 'social') {
      return {
        guestbook: {
          icon: '🌻',
          title: 'Courtyard Guestbook & Café Board',
          subtitle: `${p.metrics.meaningfulConvos} real convos · ${p.metrics.spokeUpMoments} spoke-up moments`,
          body: `Pinned reminder from Elder Sean (Earth-12): "Ask the second question. Don't coast on polite autopilot — speak the honest thing."\n\n` +
            (struggle ? `🌧️ Reflection: ${struggle.detail}` : 'Atmosphere: Unhurried coffee talks & genuine curiosity.') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        flowers: {
          icon: '🌼',
          title: 'Marigold & Cosmos Flower Beds',
          subtitle: 'Tended daily · Show up, slow down',
          body: `Bright marigolds, cosmos, and lavender line the terracotta courtyard — watered every week Mirror Sean chooses connection over indifference.`
        }
      };
    }

    if (zoneId === 'adventure') {
      return {
        travel_map: {
          icon: '🗺️',
          title: 'Travel Map & Passport Board',
          subtitle: `Solo Trip: ${p.metrics.soloStatus} · Victoria Trip: ${p.metrics.victoriaStatus}`,
          body: `Backyard Fire Pit build: ${p.metrics.firePitPct}% complete · ${p.metrics.outings} adventure moments logged.\n\n` +
            (struggle ? `🌧️ Snag log: ${struggle.detail}` : 'Pinned pins glowing across coast & mountains — Nomad Sean says book the dates before overthinking.') +
            (u ? `\n\nYour Ledger: ${u.summary} (${u.pct}%).` : '')
        },
        firepit: {
          icon: '🔥',
          title: 'Backyard River-Stone Fire Pit',
          subtitle: `Build progress: ${p.metrics.firePitPct}%`,
          body: `Crackling embers under warm crisscrossing string lights. Tap again anytime to throw another log on and send sparks up into the sky!`
        }
      };
    }

    // Home Cabin
    const diaryText = simState.isSleeping
      ? `Day ${day} wrapped. Overall island progress at ${simState.overallPct}% (${simState.totalMilestonesUnlocked}/${simState.totalMilestonesPossible} builds). Getting a full 8 hours so tomorrow's work stays sharp.`
      : simState.activeStruggle
      ? `Day ${day} journal: Hit a wall in ${simState.activeStruggle.pillarId.toUpperCase()} — "${simState.activeStruggle.title}". ${simState.activeStruggle.tutorName} (${simState.activeStruggle.tutorUniverse}) reminded me: "${simState.activeStruggle.mentorLine}" Staying in the fight.`
      : `Day ${day} journal: Steady bricks laid across the island (${simState.overallPct}% overall · ${simState.daysRemaining} days left). Don't wait for motivation — execute the plan and enjoy the ride.`;

    return {
      journal: {
        icon: '📓',
        title: `Mirror Sean's Nightstand Journal`,
        subtitle: `Day ${day} / 370 · ${simState.dateStr}`,
        body: diaryText
      },
      vision_board: {
        icon: '🎯',
        title: '2027 Cabin Vision Board',
        subtitle: `Mirror ${simState.overallPct}% vs. You ${ledgerEval ? ledgerEval.overallPct : 0}%`,
        body: `"${BIG_IDEA}"\n\nBuilds constructed: ${simState.totalMilestonesUnlocked} / ${simState.totalMilestonesPossible} · Struggles overcome: ${simState.strugglesOvercome} / ${simState.totalStruggles}.`
      },
      lamp: {
        icon: '💡',
        title: 'Cozy Bedside Lamp',
        subtitle: 'Interactive Cabin Light',
        body: 'Toggled Mirror Sean\'s warm amber bedside lamp!'
      }
    };
  }

  function getActivitiesForPillar(pillarId, stage) {
    return Object.keys(ACTIVITIES)
      .map(function (k) { return ACTIVITIES[k]; })
      .filter(function (a) {
        return a.pillarId === pillarId && stage >= a.minStage;
      });
  }

  // Mirror Sean's cozy Home Cabin & Bed location (east of Town Square)
  const HOME_BED_POS = { x: 35.0, y: 25.5 };

  // 6 Older-Sean Tutors from alternate universes who mastered each Vision 2027 pillar
  const TUTORS = {
    social: {
      id: 'social',
      name: 'Elder Sean',
      universe: 'Earth-12',
      title: 'The Listener',
      ageLabel: 'Age 52 · Earth-12',
      mastery: 'Overcame indifference, mastered deep curiosity & speaking truth without armor.',
      outfit: { coat: '#C85A3A', accent: '#FAF7F0', hair: '#9CA3AF', prop: 'cup' },
      offset: { x: -3.4, y: 3.4 },
      quotes: [
        'Indifference is just laziness dressed up as cool. Ask the second question.',
        'Nobody remembers the polished version of you. Speak the honest thing.',
        'Slow down. Look at the person in front of you like they actually matter.'
      ]
    },
    health: {
      id: 'health',
      name: 'Coach Sean',
      universe: 'Earth-07',
      title: 'Iron Lung',
      ageLabel: 'Age 48 · Earth-07',
      mastery: 'Sub-70 Hyrox finisher who trained through tired mornings for a decade.',
      outfit: { coat: '#334155', accent: '#E63946', hair: '#94A3B8', prop: 'headband' },
      offset: { x: 3.4, y: -3.2 },
      quotes: [
        'Bad sessions count double. Touch the sled anyway.',
        'You do not need to feel fresh to execute the plan. Breathe and move.',
        'Consistency beats heroism. Protect the streak, recover smart, come back tomorrow.'
      ]
    },
    golf: {
      id: 'golf',
      name: 'Scratch Sean',
      universe: 'Earth-82',
      title: 'The Craftsman',
      ageLabel: 'Age 55 · Earth-82',
      mastery: 'Consistent 70s shooter who traded ego swings for quiet tempo and short game.',
      outfit: { coat: '#1E7A5D', accent: '#FAF7F0', hair: '#CBD5E1', prop: 'club' },
      offset: { x: -3.5, y: -2.6 },
      quotes: [
        'Put the driver away for twenty minutes. Groove half-wedges until your heart rate drops.',
        'A blow-up hole only ruins a round if you carry it to the next tee.',
        'Lower numbers come from boring golf, not hero shots.'
      ]
    },
    mind: {
      id: 'mind',
      name: 'Scholar Sean',
      universe: 'Earth-44',
      title: 'Thầy Sean',
      ageLabel: 'Age 58 · Earth-44',
      mastery: 'Fluent Vietnamese speaker & lifelong polymath reader across every discipline.',
      outfit: { coat: '#B45309', accent: '#FDE68A', hair: '#E2E8F0', prop: 'glasses' },
      offset: { x: 3.6, y: 2.8 },
      quotes: [
        'Một chút mỗi ngày — a little every day beats a three-hour cram once a month.',
        'When the tones feel muddy, pour tea, read five pages aloud, and let your ear catch up.',
        'Confusion means your brain is actually expanding. Stay in the chair.'
      ]
    },
    expression: {
      id: 'expression',
      name: 'Architect Sean',
      universe: 'Earth-99',
      title: 'The Maker',
      ageLabel: 'Age 46 · Earth-99',
      mastery: 'Went all-in on AI & creative building — shipped dozens of bold projects out loud.',
      outfit: { coat: '#5B21B6', accent: '#38BDF8', hair: '#9CA3AF', prop: 'stylus' },
      offset: { x: -3.4, y: -3.2 },
      quotes: [
        'Ship the ugly version. Perfectionism is just fear wearing a lab coat.',
        'If the build breaks, good — now you know where the real edges are.',
        'Create out loud. None of this matters enough to hide your work.'
      ]
    },
    adventure: {
      id: 'adventure',
      name: 'Nomad Sean',
      universe: 'Earth-01',
      title: 'The Pathfinder',
      ageLabel: 'Age 54 · Earth-01',
      mastery: 'Traveled solo across continents, built the fire pit gathering home with Victoria.',
      outfit: { coat: '#9A5B25', accent: '#F59E0B', hair: '#D1D5DB', prop: 'compass' },
      offset: { x: 3.5, y: -3.2 },
      quotes: [
        'Book the ticket before you talk yourself into waiting for a better month.',
        'Uneven stones and rain delays are part of building something real with your own hands.',
        'Nobody on their deathbed wished they played it safer. Earn the moments.'
      ]
    }
  };

  // 12 Deterministic Struggle Arcs built into Mirror Sean's 370-day quest
  // During these windows, progress slows, storm/wear appears on that district, and the Older-Sean Tutor steps in.
  const STRUGGLE_ARCS = [
    {
      id: 'social_drift',
      pillarId: 'social',
      startDay: 12,
      endDay: 17,
      title: 'Drifting Back into Indifference',
      detail: 'Skipped two invites and stayed quiet when he had something real to say.',
      shortStatus: 'Fighting indifference',
      mentorLine: 'Ask the second question. Show up even when staying home feels easier.'
    },
    {
      id: 'health_heavy_legs',
      pillarId: 'health',
      startDay: 28,
      endDay: 33,
      title: 'Heavy Legs & Missed Splits',
      detail: 'Overtraining fatigue hit hard on the sled lanes — pace dropped 18%.',
      shortStatus: 'Overtraining fatigue',
      mentorLine: 'Dial back volume, nail mobility, keep showing up to the turf.'
    },
    {
      id: 'golf_driver_yips',
      pillarId: 'golf',
      startDay: 62,
      endDay: 68,
      title: 'Driver Yips (Shot 98)',
      detail: 'Lost his tempo off the tee and sprayed balls right across the range.',
      shortStatus: 'Battling driver yips',
      mentorLine: 'Drop the ego. 40 half-wedges and slow rhythm until the strike returns.'
    },
    {
      id: 'mind_viet_plateau',
      pillarId: 'mind',
      startDay: 98,
      endDay: 104,
      title: 'Vietnamese Tone Plateau',
      detail: 'Struggling to distinguish northern/southern tones and stalled mid-book.',
      shortStatus: 'Vietnamese tone wall',
      mentorLine: 'Pour tea. Fifteen calm minutes aloud every morning — let repetition win.'
    },
    {
      id: 'exp_project_deadend',
      pillarId: 'expression',
      startDay: 134,
      endDay: 140,
      title: 'AI Build Dead-End & Doubt',
      detail: 'Scrapped a messy prototype twice and started questioning the whole project.',
      shortStatus: 'Debugging AI dead-end',
      mentorLine: 'Cut scope in half and ship the ugly v1 tonight.'
    },
    {
      id: 'adv_firepit_rain',
      pillarId: 'adventure',
      startDay: 152,
      endDay: 157,
      title: 'Fire Pit Paver Snag & Rain Delay',
      detail: 'Base layer shifted after rain; damp embers and stalled patio build.',
      shortStatus: 'Fire pit rain delay',
      mentorLine: 'Re-level the gravel once and do it right — this pit will outlast the storm.'
    },
    {
      id: 'health_hyrox_wall',
      pillarId: 'health',
      startDay: 172,
      endDay: 178,
      title: 'Mid-Year Hyrox Burnout Wall',
      detail: 'Sled push felt bolted to the ground; motivation tanked mid-block.',
      shortStatus: 'Hyrox burnout wall',
      mentorLine: 'Discipline carries you when motivation ghosts. One interval at a time.'
    },
    {
      id: 'social_held_back',
      pillarId: 'social',
      startDay: 202,
      endDay: 207,
      title: 'Held Back Instead of Speaking Out',
      detail: 'Bit his tongue during an important talk and regretted playing it safe.',
      shortStatus: 'Working on speaking out',
      mentorLine: 'Courage is a muscle. Say the direct, kind thing next time.'
    },
    {
      id: 'golf_91_barrier',
      pillarId: 'golf',
      startDay: 228,
      endDay: 233,
      title: 'Stuck at 91 — Mental Blow-Up',
      detail: 'Three-putted 17 & 18 to miss breaking 90 by two strokes.',
      shortStatus: 'Stuck at 91 barrier',
      mentorLine: 'Stop counting score on 16. Commit to one target, one swing.'
    },
    {
      id: 'mind_reading_slump',
      pillarId: 'mind',
      startDay: 266,
      endDay: 271,
      title: 'Screen Fatigue & Reading Slump',
      detail: 'Doom-scrolling stole his evening reading hour for five straight nights.',
      shortStatus: 'Breaking reading slump',
      mentorLine: 'Phone in the other room. Ten pages before bed — rebuild the groove.'
    },
    {
      id: 'exp_creative_dry',
      pillarId: 'expression',
      startDay: 296,
      endDay: 301,
      title: 'Creative Dry Spell & Comparison',
      detail: 'Compared his side projects to polished launches online and froze up.',
      shortStatus: 'Pushing past comparison',
      mentorLine: 'Make weird things for yourself first. None of this truly matters — play.'
    },
    {
      id: 'adv_cold_feet',
      pillarId: 'adventure',
      startDay: 325,
      endDay: 330,
      title: 'Cold Feet Before Booking Big Trip',
      detail: 'Overthinking itineraries and costs instead of committing to the dates.',
      shortStatus: 'Overcoming trip hesitation',
      mentorLine: 'Lock the flights with Victoria. Imperfect adventures beat perfect plans.'
    }
  ];

  function getActiveStruggle(dayInt) {
    for (let i = 0; i < STRUGGLE_ARCS.length; i++) {
      const arc = STRUGGLE_ARCS[i];
      if (dayInt >= arc.startDay && dayInt <= arc.endDay) {
        const tutor = TUTORS[arc.pillarId];
        return {
          id: arc.id,
          pillarId: arc.pillarId,
          title: arc.title,
          detail: arc.detail,
          shortStatus: arc.shortStatus,
          mentorLine: arc.mentorLine,
          dayInStruggle: dayInt - arc.startDay + 1,
          totalStruggleDays: arc.endDay - arc.startDay + 1,
          tutorName: tutor.name,
          tutorUniverse: tutor.universe,
          tutorTitle: tutor.title
        };
      }
    }
    return null;
  }

  function getStrugglesOvercomeCount(dayInt) {
    let count = 0;
    for (let i = 0; i < STRUGGLE_ARCS.length; i++) {
      if (dayInt > STRUGGLE_ARCS[i].endDay) count++;
    }
    return count;
  }

  // Seeded PRNG (mulberry32) — strictly deterministic, zero Math.random in state
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const PILLARS = [
    {
      id: 'social',
      name: 'Social & Emotion',
      shortName: 'Social',
      tagline: 'Show up, slow down',
      stationName: 'Social Courtyard',
      icon: '🌻',
      accent: '#E76F51',
      roofColor: '#D96B43',
      gridPos: { x: 23.6, y: 51.8 },
      goals: [
        'Overcome indifference',
        'Practice genuine curiosity',
        "Don't be afraid to speak out"
      ],
      milestones: [
        { pct: 10, title: 'Wildflower Garden Beds', desc: 'Marigolds & cosmos planted beside the starter patio' },
        { pct: 25, title: 'Cedar Benches & Pergola', desc: 'Second stone terrace with warm cedar arch built' },
        { pct: 40, title: 'Outdoor Café & Coffee Cart', desc: 'Striped café umbrellas and tables for unhurried catch-ups' },
        { pct: 55, title: 'Open-Talk Amphitheater', desc: 'Curved stone seating ring for speaking out honestly' },
        { pct: 70, title: 'Warm Lantern Promenade', desc: 'Golden lantern path stretching toward Town Square' },
        { pct: 85, title: 'Fountain & Lavender Hedges', desc: 'Bubbling stone fountain framed by blooming hedges' },
        { pct: 100, title: 'Open-Heart Village Square', desc: 'Full courtyard district with glowing festival bunting' }
      ],
      checkInPrompts: [
        'Have you talked to a friend for real this week?',
        'Did you lean in with genuine curiosity today instead of brushing something off?',
        'Was there a moment you spoke up honestly this week?'
      ]
    },
    {
      id: 'health',
      name: 'Health',
      shortName: 'Health',
      tagline: 'Stronger every week',
      stationName: 'Outdoor Gym & Hyrox Track',
      icon: '🏋️',
      accent: '#E63946',
      roofColor: '#C83E4D',
      gridPos: { x: 5.7, y: 33.8 },
      goals: [
        'Compete in & finish Hyrox',
        'Train consistently'
      ],
      milestones: [
        { pct: 10, title: 'Athletic Sprint Turf', desc: 'Crisp emerald turf lane laid into the NW meadow' },
        { pct: 25, title: 'Squat Rack & Pull-Up Rig', desc: 'Full steel rig and color-coded bumper plates installed' },
        { pct: 40, title: '50m Hyrox Sled Track', desc: 'Dual weighted push/pull sled lanes built out' },
        { pct: 55, title: 'Erg Pavilion & Wall-Ball Tower', desc: 'Covered Concept2 rower bays and wall-ball rig' },
        { pct: 70, title: '400m Terracotta Run Loop', desc: 'Full endurance running track circling the NW field' },
        { pct: 85, title: 'Cedar Recovery Deck', desc: 'Cold-plunge tub and post-session mobility deck' },
        { pct: 100, title: 'Hyrox Finisher Stadium Arch', desc: 'Race completed — stadium arch & floodlights raised' }
      ],
      checkInPrompts: [
        'Did you get a lift or run in today?',
        'How is Hyrox consistency looking this week?',
        'Legs moving lately, or are you negotiating with the couch?'
      ]
    },
    {
      id: 'golf',
      name: 'Golf',
      shortName: 'Golf',
      tagline: 'Lower the number',
      stationName: 'Driving Range & Putting Green',
      icon: '⛳',
      accent: '#2A9D8F',
      roofColor: '#2B8A6E',
      gridPos: { x: 12.5, y: 13.6 },
      goals: [
        'Consistently break 90',
        'Break 85'
      ],
      milestones: [
        { pct: 10, title: 'Striped Driving Range', desc: 'Fresh-mown two-tone fairway carved into the north plain' },
        { pct: 25, title: 'Covered Tee Bays & Yardage', desc: 'Shaded driving shelter with 100/150/200 markers' },
        { pct: 40, title: 'Sculpted Putting Green', desc: 'Undulating emerald green with fluttering flagsticks' },
        { pct: 55, title: 'Sand Bunkers & Water Hazard', desc: 'Golden bunkers and sparkling pond with footbridge' },
        { pct: 70, title: 'Signature Par-3 Fairway', desc: 'Full manicured short course expanding east' },
        { pct: 85, title: 'Timber Golf Clubhouse', desc: 'Cozy striped-awning clubhouse overlooking the green' },
        { pct: 100, title: 'Sub-85 Championship Board', desc: '85 broken — illuminated clubhouse leaderboard unveiled' }
      ],
      checkInPrompts: [
        'Hit any balls or rolled putts lately?',
        'What was your last 18-hole number — trending under 90 yet?',
        'Any short-game work this week to shave strokes?'
      ]
    },
    {
      id: 'mind',
      name: 'Mind',
      shortName: 'Mind',
      tagline: 'Keep learning',
      stationName: 'Reading & Vietnamese Pavilion',
      icon: '📚',
      accent: '#D97706',
      roofColor: '#B94A3E',
      gridPos: { x: 37.4, y: 6.9 },
      goals: [
        'Continue reading across varied genres/subjects',
        'Continue studying Vietnamese'
      ],
      milestones: [
        { pct: 10, title: 'Crimson Pagoda Roof', desc: 'Cedar study pavilion crowned with terracotta tiles' },
        { pct: 25, title: 'Genre Library & Tea Deck', desc: 'Packed bookshelves and porcelain tea set installed' },
        { pct: 40, title: 'Koi & Lotus Garden Pond', desc: 'Tranquil terrace pond with stepping stones & blossoms' },
        { pct: 55, title: 'Hội An Vietnamese Tea House', desc: 'Warm ochre language study house built on the ridge' },
        { pct: 70, title: 'Red & Gold Silk Lantern Alley', desc: 'Glowing Vietnamese silk lanterns strung along the paths' },
        { pct: 85, title: 'Bamboo Grove & Scroll Gallery', desc: 'Open-air reading veranda surrounded by swaying bamboo' },
        { pct: 100, title: 'Hilltop Sanctuary Complete', desc: 'Golden pagoda spire and full terraced academy' }
      ],
      checkInPrompts: [
        "How's Vietnamese going — get any minutes in today?",
        'What are you reading right now, and when did you last turn a page?',
        'Did you stretch your mind outside your usual lane this week?'
      ]
    },
    {
      id: 'expression',
      name: 'Self-Expression',
      shortName: 'Create',
      tagline: 'Creativeness, out loud',
      stationName: 'AI & Art Studio',
      icon: '🎨',
      accent: '#7C3AED',
      roofColor: '#5B4FCF',
      gridPos: { x: 52.5, y: 24.4 },
      goals: [
        'Go all in on AI',
        'Always have a personal project',
        'Find an avenue to express myself'
      ],
      milestones: [
        { pct: 10, title: 'Striped Studio Awning', desc: 'Vibrant canopy raised over the outdoor art easel' },
        { pct: 25, title: 'AI Builder Cabin & Monitors', desc: 'Dedicated workbench shipping daily AI experiments' },
        { pct: 40, title: 'Outdoor Mural & Sculpture Wall', desc: 'Colorful creative gallery expanding into the meadow' },
        { pct: 55, title: 'Glass AI Lab & Holo-Boards', desc: 'Translucent holographic project displays lit up' },
        { pct: 70, title: 'Signal Tower & Server Deck', desc: 'Glowing creative beacon linking side projects' },
        { pct: 85, title: 'Open-Air Gallery Courtyard', desc: 'Framed canvases & interactive art plaza built out' },
        { pct: 100, title: 'Illuminated Creative Campus', desc: 'Full AI & Art studio compound buzzing with builds' }
      ],
      checkInPrompts: [
        'What are you actually building right now?',
        'Did you ship or tinker with AI today, or just consume?',
        'Have you put something creative out into the world lately?'
      ]
    },
    {
      id: 'adventure',
      name: 'Adventure',
      shortName: 'Adventure',
      tagline: 'Earn the moments',
      stationName: 'Fire Pit & Boat Dock',
      icon: '🔥',
      accent: '#F59E0B',
      roofColor: '#C96F28',
      gridPos: { x: 45.9, y: 46.6 },
      goals: [
        'Go on a solo trip',
        'Go on a long trip with Victoria',
        'Build a backyard fire pit area with lights'
      ],
      milestones: [
        { pct: 10, title: 'Gravel Patio & Firewood Shed', desc: 'Backyard fire pit clearing bordered with river stone' },
        { pct: 25, title: 'Adirondack Chairs & Amber Lights', desc: 'Warm overhead string lights draped around the fire' },
        { pct: 40, title: 'Solo Trip Signpost Plaza', desc: 'Passport signpost, map board & luggage planted' },
        { pct: 55, title: 'Backyard Deck & Multicolor Glow', desc: 'Expanded patio with full crisscrossing string lights' },
        { pct: 70, title: 'Grand Turquoise Pier & Marina', desc: 'Lantern-lit wooden pier stretching into the lagoon' },
        { pct: 85, title: 'Beach Lounge & Kayak Rack', desc: 'Coastal tiki shelter and explorer kayaks on the sand' },
        { pct: 100, title: 'Victoria Trip Sailboat & Harbor', desc: 'Painted sailboat & glowing waterfront resort complete' }
      ],
      checkInPrompts: [
        'Any real movement on the backyard fire pit or string lights?',
        'Where are you at on planning the solo trip or the long trip with Victoria?',
        'Done anything this month that actually felt like an adventure?'
      ]
    }
  ];

  // Precompute deterministic daily cumulative curves (day 0..370) for Mirror Sean
  // Each pillar progresses smoothly and authentically from 0.0% at Day 0 to 100.0% at Day 370.
  const DAILY_CURVES = {};
  (function precomputeCurves() {
    PILLARS.forEach(function (pillar, idx) {
      const rng = mulberry32(hashString('mirror-sean-2027-' + pillar.id));
      const rawWeights = new Array(TOTAL_DAYS + 1);
      rawWeights[0] = 0;
      let sum = 0;

      for (let d = 1; d <= TOTAL_DAYS; d++) {
        // Authentic weekly rhythm: Mirror Sean trains/builds consistently with lighter rest days (1 in 7)
        const isRestDay = (d + idx * 2) % 7 === 0;
        let base = isRestDay ? 0.35 : 1.0;

        // Built-in deterministic struggle friction: progress slows significantly during a struggle arc
        // and surges slightly right after his Older-Sean Tutor helps him break through!
        for (let sIdx = 0; sIdx < STRUGGLE_ARCS.length; sIdx++) {
          const arc = STRUGGLE_ARCS[sIdx];
          if (arc.pillarId === pillar.id) {
            if (d >= arc.startDay && d <= arc.endDay) {
              base *= 0.22; // Genuine grind / plateau during struggle
            } else if (d > arc.endDay && d <= arc.endDay + 5) {
              base *= 1.38; // Breakthrough momentum after Tutor coaching
            }
          }
        }
        // Subtle seasonal wave (e.g., golf ramps warmer spring/summer, adventure spikes on trip windows)
        let seasonal = 1.0;
        if (pillar.id === 'golf') {
          seasonal = 0.78 + 0.44 * Math.sin(((d - 40) / TOTAL_DAYS) * Math.PI);
        } else if (pillar.id === 'adventure') {
          // Spring fire pit build, summer solo trip, autumn Victoria trip
          const bump1 = Math.exp(-Math.pow((d - 95) / 28, 2)) * 0.55;
          const bump2 = Math.exp(-Math.pow((d - 195) / 22, 2)) * 0.7;
          const bump3 = Math.exp(-Math.pow((d - 295) / 26, 2)) * 0.85;
          seasonal = 0.72 + bump1 + bump2 + bump3;
        } else if (pillar.id === 'health') {
          // Hyrox prep peaks around day 260-315
          seasonal = 0.92 + 0.28 * Math.exp(-Math.pow((d - 285) / 55, 2));
        } else {
          seasonal = 0.9 + 0.2 * Math.cos(((d + idx * 45) / TOTAL_DAYS) * Math.PI * 2);
        }

        const jitter = 0.72 + rng() * 0.56;
        const w = Math.max(0.12, base * seasonal * jitter);
        rawWeights[d] = w;
        sum += w;
      }

      const cum = new Array(TOTAL_DAYS + 1);
      cum[0] = 0;
      let acc = 0;
      for (let d = 1; d <= TOTAL_DAYS; d++) {
        acc += rawWeights[d];
        cum[d] = d === TOTAL_DAYS ? 100 : Math.min(99.9, (acc / sum) * 100);
      }
      DAILY_CURVES[pillar.id] = cum;
    });
  })();

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function getRealTimeDayFloat(now) {
    const t = (now || new Date()).getTime();
    if (t < START_DATE.getTime()) return 0;
    const elapsed = (t - START_DATE.getTime()) / MS_PER_DAY;
    return clamp(elapsed, 0, TOTAL_DAYS);
  }

  /**
   * Returns exact interpolated Mirror Sean percentage (0..100) at dayFloat (0..370).
   */
  function getMirrorPillarPct(pillarId, dayFloat) {
    const curve = DAILY_CURVES[pillarId];
    if (!curve) return 0;
    const clamped = clamp(dayFloat, 0, TOTAL_DAYS);
    const d0 = Math.floor(clamped);
    const d1 = Math.min(TOTAL_DAYS, d0 + 1);
    const frac = clamped - d0;
    const val = curve[d0] + (curve[d1] - curve[d0]) * frac;
    return round1(val);
  }

  /**
   * Compute deterministic concrete metrics for Mirror Sean at a given pillar % and day.
   */
  function getMirrorPillarMetrics(pillarId, pct, dayInt) {
    const r = clamp(pct / 100, 0, 1);
    switch (pillarId) {
      case 'social':
        return {
          meaningfulConvos: Math.round(r * 185),
          curiosityCheckins: Math.round(r * 260),
          spokeUpMoments: Math.round(r * 90),
          summary: `${Math.round(r * 185)} real convos · ${Math.round(r * 90)} spoke-up moments`
        };
      case 'health': {
        const workouts = Math.round(r * 220);
        const sledMeters = Math.round((r * 18500) / 50) * 50;
        const hyroxDone = pct >= 85;
        return {
          workouts: workouts,
          sledMeters: sledMeters,
          hyroxDone: hyroxDone,
          summary: `${workouts} workouts · ${(sledMeters / 1000).toFixed(1)}km sled` + (hyroxDone ? ' · Hyrox finished' : '')
        };
      }
      case 'golf': {
        const rounds = Math.round(r * 42);
        const rangeSessions = Math.round(r * 80);
        const avgScore = round1(96.4 - r * 12.6); // 96.4 -> 83.8
        const bestScore = Math.max(81, Math.round(94 - r * 12.8)); // 94 -> 81
        const sub90 = pct >= 48;
        const sub85 = pct >= 92;
        return {
          rounds: rounds,
          rangeSessions: rangeSessions,
          avgScore: avgScore,
          bestScore: bestScore,
          sub90: sub90,
          sub85: sub85,
          summary: `${rounds} rounds · avg ${avgScore} · best ${bestScore}`
        };
      }
      case 'mind': {
        const books = Math.floor(r * 24);
        const vietHours = round1(r * 150);
        const genres = Math.min(8, Math.max(dayInt > 0 ? 1 : 0, Math.round(r * 8)));
        return {
          books: books,
          vietHours: vietHours,
          genres: genres,
          summary: `${books} books · ${vietHours}h Vietnamese · ${genres} genres`
        };
      }
      case 'expression': {
        const aiBuilds = Math.floor(r * 18);
        const projectWeeks = Math.min(52, Math.floor((dayInt / 370) * 52));
        const creativePieces = Math.floor(r * 36);
        return {
          aiBuilds: aiBuilds,
          projectWeeks: projectWeeks,
          creativePieces: creativePieces,
          summary: `${aiBuilds} AI builds · ${projectWeeks} active wks · ${creativePieces} pieces`
        };
      }
      case 'adventure': {
        const firePitPct = Math.min(100, Math.round(clamp(r / 0.72, 0, 1) * 100));
        const soloStatus = pct >= 52 ? 'Completed' : pct >= 34 ? 'Booked' : 'Planning';
        const victoriaStatus = pct >= 88 ? 'Completed' : pct >= 66 ? 'Booked' : 'Planning';
        const outings = Math.floor(r * 16);
        return {
          firePitPct: firePitPct,
          soloStatus: soloStatus,
          victoriaStatus: victoriaStatus,
          outings: outings,
          summary: `Fire pit ${firePitPct}% · Solo: ${soloStatus} · Victoria trip: ${victoriaStatus}`
        };
      }
      default:
        return { summary: '' };
    }
  }

  function getTierForPct(pct) {
    if (pct >= 100) return 4;
    if (pct >= 75) return 3;
    if (pct >= 50) return 2;
    if (pct >= 25) return 1;
    return 0;
  }

  // Granular 0..7 expansion stage matching the 7 progressive district builds (10/25/40/55/70/85/100%)
  function getStageForPct(pct) {
    if (pct >= 100) return 7;
    if (pct >= 85) return 6;
    if (pct >= 70) return 5;
    if (pct >= 55) return 4;
    if (pct >= 40) return 3;
    if (pct >= 25) return 2;
    if (pct >= 10) return 1;
    return 0;
  }

  /**
   * Determine real or overridden time-of-day info (hourFloat in 0..24).
   */
  function getTimeOfDayInfo(now, overrideMode) {
    let hourFloat;
    if (overrideMode && overrideMode !== 'auto') {
      const presets = {
        morning: 9.5,
        afternoon: 15.2,
        sunset: 18.25,
        evening: 21.5
      };
      hourFloat = presets[overrideMode] !== undefined ? presets[overrideMode] : 10;
    } else {
      const d = now || new Date();
      hourFloat = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    }

    let phase = 'morning';
    let label = 'Sunlit Morning';
    let nightFactor = 0; // 0 = full bright day, 1 = full cozy night
    let sunsetFactor = 0; // 0..1 warm coral sunset glow

    if (hourFloat >= 5.5 && hourFloat < 7.5) {
      phase = 'dawn';
      label = 'Crisp Dawn';
      const t = (hourFloat - 5.5) / 2;
      nightFactor = 1 - t;
      sunsetFactor = Math.sin(t * Math.PI) * 0.75;
    } else if (hourFloat >= 7.5 && hourFloat < 12.5) {
      phase = 'morning';
      label = 'Sunlit Morning';
      nightFactor = 0;
      sunsetFactor = 0;
    } else if (hourFloat >= 12.5 && hourFloat < 16.75) {
      phase = 'afternoon';
      label = 'Golden Afternoon';
      nightFactor = 0;
      sunsetFactor = clamp((hourFloat - 15.0) / 2.2, 0, 0.35);
    } else if (hourFloat >= 16.75 && hourFloat < 19.5) {
      phase = 'sunset';
      label = 'Pastel Sunset';
      const t = (hourFloat - 16.75) / 2.75;
      nightFactor = clamp((t - 0.35) / 0.65, 0, 0.85);
      sunsetFactor = Math.sin(t * Math.PI);
    } else {
      phase = 'evening';
      label = 'Cozy Evening';
      nightFactor = 1;
      sunsetFactor = 0;
    }

    return {
      hourFloat: hourFloat,
      phase: phase,
      label: label,
      nightFactor: clamp(nightFactor, 0, 1),
      sunsetFactor: clamp(sunsetFactor, 0, 1),
      lightsOn: nightFactor > 0.25 || sunsetFactor > 0.45
    };
  }

  /**
   * Deterministic autonomous daily schedule for Mirror Sean.
   * Returns current station id, next station id, travel interpolation, and activity string.
   */
  function getMirrorSchedule(dayInt, hourFloat) {
    // Schedule shifts slightly per day so he feels alive yet 100% deterministic
    const slot = Math.floor(hourFloat / 4); // 6 four-hour blocks across 24h
    const order = [
      'adventure',  // 00-04 quiet night by fire / resting near dock
      'health',     // 04-08 early morning gym & Hyrox track
      'golf',       // 08-12 morning driving range & putting green
      'expression', // 12-16 midday AI & Art studio build block
      'mind',       // 16-20 late afternoon reading & Vietnamese pavilion
      'social'      // 20-24 evening courtyard & fire pit rotation
    ];
    // Rotate slight offset on alternating days so morning/evening feels organic
    const shift = dayInt % 2 === 0 ? 0 : 1;
    // Keep night-time cozy near fire pit or courtyard
    let stationId;
    if (hourFloat >= 20.5 || hourFloat < 5.5) {
      stationId = (dayInt + Math.floor(hourFloat)) % 2 === 0 ? 'adventure' : 'social';
    } else if (hourFloat < 9.5) {
      stationId = dayInt % 3 === 0 ? 'golf' : 'health';
    } else if (hourFloat < 13.0) {
      stationId = dayInt % 2 === 0 ? 'expression' : 'golf';
    } else if (hourFloat < 16.5) {
      stationId = dayInt % 3 === 1 ? 'mind' : 'expression';
    } else if (hourFloat < 18.75) {
      stationId = dayInt % 2 === 0 ? 'mind' : 'social';
    } else {
      stationId = dayInt % 2 === 0 ? 'adventure' : 'social';
    }

    // Fine-grained patrol sub-cycle every 90 seconds so user watching live sees him walk smoothly between 2 stations
    const activities = {
      social: ['Tending courtyard flowers', 'Checking in with friends', 'Practicing active listening'],
      health: ['Pushing Hyrox sled', 'Barbell strength sets', 'Rowing 2k intervals'],
      golf: ['Grooving iron tempo', 'Lag putting drills', 'Dialing wedge distances'],
      mind: ['Studying Tiếng Việt', 'Reading & taking notes', 'Reviewing flashcards over tea'],
      expression: ['Shipping an AI experiment', 'Sketching on canvas', 'Refining personal project'],
      adventure: ['Stoking the backyard fire pit', 'Hanging warm string lights', 'Mapping the next route']
    };

    const actList = activities[stationId] || ['Patrolling island'];
    const activity = actList[(dayInt + slot + shift) % actList.length];

    // Secondary station he periodically walks to on patrol
    const nextIdx = (order.indexOf(stationId) + 1) % order.length;
    return {
      stationId: stationId,
      patrolPartnerId: order[nextIdx],
      activity: activity
    };
  }

  /**
   * Compute full deterministic simulation snapshot for real-time or scrubbed preview day.
   */
  function computeSimulationState(options) {
    const opts = options || {};
    const now = opts.now || new Date();
    const previewMode = Boolean(opts.previewMode);
    const previewDay = typeof opts.previewDay === 'number' ? clamp(opts.previewDay, 0, TOTAL_DAYS) : null;
    const lightingOverride = opts.lightingOverride || 'auto';
    const activityOverride = opts.activityOverride || 'auto';

    let dayFloat;
    let displayDay;
    let effectiveDate;

    if (previewMode && previewDay !== null) {
      dayFloat = previewDay;
      displayDay = Math.round(previewDay);
      effectiveDate = new Date(START_DATE.getTime() + Math.max(0, displayDay - 1) * MS_PER_DAY);
    } else {
      dayFloat = getRealTimeDayFloat(now);
      if (now.getTime() < START_DATE.getTime()) {
        displayDay = 0;
      } else {
        // Dec 27, 2026 = Day 1, Dec 31, 2027 = Day 370
        displayDay = clamp(Math.floor(dayFloat) + 1, 1, TOTAL_DAYS);
      }
      effectiveDate = now;
    }

    // For curves: Day 0 -> 0%, Day 1 -> dayFloat (or 1 in preview), Day 370 -> 100%
    const curveDay = previewMode ? dayFloat : clamp(dayFloat, 0, TOTAL_DAYS);

    const timeInfo = getTimeOfDayInfo(now, lightingOverride);
    const activeStruggle = getActiveStruggle(displayDay);
    const strugglesOvercome = getStrugglesOvercomeCount(displayDay);
    const schedule = getMirrorSchedule(displayDay, timeInfo.hourFloat);

    // Disciplined sleep routine: Mirror Sean rests in his bed at night (21:00–05:30 or Evening preview)
    let isSleeping = timeInfo.hourFloat >= 21.0 || timeInfo.hourFloat < 5.5;
    let forcedActivity = null;
    if (activityOverride && activityOverride !== 'auto' && ACTIVITIES[activityOverride]) {
      forcedActivity = ACTIVITIES[activityOverride];
      isSleeping = forcedActivity.id === 'sleeping';
    }

    // When awake and in a struggle arc, he locks in at that district with his Older-Sean Tutor
    const activeStationId = forcedActivity
      ? forcedActivity.pillarId
      : isSleeping
      ? 'home_bed'
      : activeStruggle
      ? activeStruggle.pillarId
      : schedule.stationId;

    const pillarsState = {};
    let totalPct = 0;
    const unlockedMilestones = [];

    PILLARS.forEach(function (p) {
      const pct = getMirrorPillarPct(p.id, curveDay);
      const tier = getTierForPct(pct);
      const stage = getStageForPct(pct);
      const metrics = getMirrorPillarMetrics(p.id, pct, displayDay);
      totalPct += pct;

      p.milestones.forEach(function (m) {
        if (pct >= m.pct) {
          unlockedMilestones.push({
            pillarId: p.id,
            pillarName: p.shortName,
            pct: m.pct,
            title: m.title
          });
        }
      });

      pillarsState[p.id] = {
        id: p.id,
        name: p.name,
        shortName: p.shortName,
        tagline: p.tagline,
        stationName: p.stationName,
        icon: p.icon,
        accent: p.accent,
        pct: pct,
        tier: tier,
        stage: stage,
        metrics: metrics
      };
    });

    // Sort recent milestones by highest threshold unlocked
    unlockedMilestones.sort(function (a, b) {
      return b.pct - a.pct;
    });

    const overallPct = round1(totalPct / PILLARS.length);
    const dateStr = effectiveDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

    const activeStationName = isSleeping
      ? 'Home Cabin & Bed'
      : pillarsState[activeStationId].stationName;

    // Choose deterministic concrete activity ID (rotates every ~20s of wall clock among unlocked district activities!)
    let activeActivityId = 'sleeping';
    let activeActivity = 'Sleeping · Recharging for tomorrow';
    if (forcedActivity) {
      activeActivityId = forcedActivity.id;
      activeActivity =
        activeStruggle && !isSleeping && activeStruggle.pillarId === forcedActivity.pillarId
          ? `${activeStruggle.shortStatus} · ${forcedActivity.label}`
          : forcedActivity.label;
    } else if (!isSleeping) {
      const stStage = pillarsState[activeStationId] ? pillarsState[activeStationId].stage : 0;
      const pool = getActivitiesForPillar(activeStationId, stStage);
      const cycleIdx = Math.floor(now.getTime() / 20000) + displayDay;
      const chosen = pool.length ? pool[cycleIdx % pool.length] : ACTIVITIES.squat_rack;
      activeActivityId = chosen.id;
      activeActivity = activeStruggle
        ? `${activeStruggle.shortStatus} · w/ ${activeStruggle.tutorName}`
        : chosen.label;
    }

    return {
      day: displayDay,
      dayFloat: round1(curveDay),
      totalDays: TOTAL_DAYS,
      daysRemaining: Math.max(0, TOTAL_DAYS - displayDay),
      dateStr: dateStr,
      isPreview: previewMode,
      timeOfDay: timeInfo,
      isSleeping: isSleeping,
      currentStationId: activeStationId,
      patrolPartnerId: schedule.patrolPartnerId,
      currentStationName: activeStationName,
      currentActivityId: activeActivityId,
      currentActivity: activeActivity,
      isActivityPreview: Boolean(forcedActivity),
      activeStruggle: activeStruggle,
      strugglesOvercome: strugglesOvercome,
      totalStruggles: STRUGGLE_ARCS.length,
      overallPct: overallPct,
      pillars: pillarsState,
      recentMilestones: unlockedMilestones.slice(0, 6),
      totalMilestonesUnlocked: unlockedMilestones.length,
      totalMilestonesPossible: PILLARS.reduce(function (acc, p) {
        return acc + p.milestones.length;
      }, 0)
    };
  }

  MirrorIsland.Simulation = {
    TOTAL_DAYS: TOTAL_DAYS,
    START_DATE: START_DATE,
    END_DATE: END_DATE,
    BIG_IDEA: BIG_IDEA,
    HOME_BED_POS: HOME_BED_POS,
    ACTIVITIES: ACTIVITIES,
    getActivitiesForPillar: getActivitiesForPillar,
    getDioramaArtifacts: getDioramaArtifacts,
    PILLARS: PILLARS,
    TUTORS: TUTORS,
    STRUGGLE_ARCS: STRUGGLE_ARCS,
    computeState: computeSimulationState,
    getTierForPct: getTierForPct,
    getStageForPct: getStageForPct,
    mulberry32: mulberry32,
    hashString: hashString
  };
})(window);
