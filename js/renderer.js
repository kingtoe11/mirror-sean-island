/**
 * Mirror Sean: 370-Day Island — 7x Expanded 2.5D Isometric Canvas Renderer
 * Vast Animal Crossing-inspired island frontier (~7x land area) where Mirror Sean
 * starts with modest camps in wide open meadows and progressively builds out 6 sprawling
 * districts + Town Square monument across 370 days until the whole island thrives.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});

  // Isometric tile projection (2:1)
  const TILE_W = 54;
  const TILE_H = 27;
  const GRID_CENTER = 29.0;

  // Expansive ~9x land area with generous green parkland between all 6 grand districts
  const ISLAND_RX = 1580;
  const ISLAND_RY = 810;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    const c = parseInt(hex.slice(1), 16);
    return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  }

  function lerpRgb(rgb1, rgb2, t) {
    return [
      Math.round(lerp(rgb1[0], rgb2[0], t)),
      Math.round(lerp(rgb1[1], rgb2[1], t)),
      Math.round(lerp(rgb1[2], rgb2[2], t))
    ];
  }

  function rgbToCss(rgb) {
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function IslandRenderer(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks || {};

    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.cam = {
      x: 0,
      y: 25,
      zoom: 0.45,
      targetX: 0,
      targetY: 25,
      targetZoom: 0.45
    };

    this.simState = null;
    this.userPctByPillar = {};
    this.selectedStationId = null;
    this.paused = false;
    this.time = 0;
    this.lastTs = 0;

    // Autonomous Mirror Sean walker state
    this.walker = {
      x: GRID_CENTER,
      y: GRID_CENTER,
      z: 0,
      facing: 1,
      walking: false,
      stationId: 'health',
      waypointQueue: [],
      patrolTimer: 0
    };

    this.decor = this._generateIslandDecor();
    this.particles = this._initParticles();
    this.stationHitboxes = [];
    this.tutorHitboxes = [];
    this.homeBedHitbox = null;
    this.seanHitbox = null;
    this.lastSeanWorldPos = { x: 0, y: 0 };

    // Touch & pointer gesture state
    this.pointers = new Map();
    this.dragStart = null;
    this.isDragging = false;
    this.pinchStartDist = 0;
    this.pinchStartZoom = 1;
    this.pinchMidWorld = null;

    this._bindEvents();
    this.resize();
    this._fitInitialCamera();
  }

  // Elevation: sprawling NE Mountain Plateau (hosting Mind & Vietnamese Grand Sanctuary)
  IslandRenderer.prototype.getElevation = function (gx, gy) {
    const w = this.isoToWorldRaw(gx, gy);
    const dx = (w.x - 825) / 395;
    const dy = (w.y + 185) / 205;
    if (dx * dx + dy * dy < 0.96) return 1.0;
    return 0;
  };

  IslandRenderer.prototype.isoToWorldRaw = function (gx, gy) {
    const dx = gx - GRID_CENTER;
    const dy = gy - GRID_CENTER;
    return {
      x: (dx - dy) * (TILE_W * 0.5),
      y: (dx + dy) * (TILE_H * 0.5)
    };
  };

  IslandRenderer.prototype.isoToWorld = function (gx, gy, gz) {
    const z = gz || 0;
    const raw = this.isoToWorldRaw(gx, gy);
    return {
      x: raw.x,
      y: raw.y - z * 30
    };
  };

  IslandRenderer.prototype.worldToScreen = function (wx, wy) {
    return {
      x: (wx - this.cam.x) * this.cam.zoom + this.width * 0.5,
      y: (wy - this.cam.y) * this.cam.zoom + this.height * 0.5
    };
  };

  IslandRenderer.prototype.screenToWorld = function (sx, sy) {
    return {
      x: (sx - this.width * 0.5) / this.cam.zoom + this.cam.x,
      y: (sy - this.height * 0.5) / this.cam.zoom + this.cam.y
    };
  };

  IslandRenderer.prototype.isVisibleWorld = function (wx, wy, pad) {
    const p = pad || 180;
    const halfW = this.width * 0.5 / this.cam.zoom + p;
    const halfH = this.height * 0.5 / this.cam.zoom + p;
    return (
      wx >= this.cam.x - halfW &&
      wx <= this.cam.x + halfW &&
      wy >= this.cam.y - halfH &&
      wy <= this.cam.y + halfH
    );
  };

  IslandRenderer.prototype.resize = function () {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, rect.width);
    this.height = Math.max(300, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  };

  IslandRenderer.prototype._fitInitialCamera = function () {
    const isPortrait = this.height > this.width;
    // Frame the full spacious island + sparkling turquoise ocean cleanly
    const fitZoom = isPortrait
      ? clamp(this.width / 2980, 0.14, 0.38)
      : clamp(Math.min(this.width / 3300, this.height / 1880), 0.34, 0.65);

    this.cam.zoom = this.cam.targetZoom = fitZoom;
    this.cam.x = this.cam.targetX = 0;
    this.cam.y = this.cam.targetY = isPortrait ? 20 : 28;
  };

  IslandRenderer.prototype.resetCamera = function () {
    this._fitInitialCamera();
  };

  IslandRenderer.prototype.focusOnGrid = function (gx, gy, targetZoom) {
    const gz = this.getElevation(gx, gy);
    const w = this.isoToWorld(gx, gy, gz);
    this.cam.targetX = w.x;
    this.cam.targetY = w.y - 12;
    if (targetZoom) {
      this.cam.targetZoom = clamp(targetZoom, 0.16, 2.5);
    }
  };

  IslandRenderer.prototype.focusOnStation = function (stationId) {
    const pillar = MirrorIsland.Simulation.PILLARS.find(function (p) {
      return p.id === stationId;
    });
    if (!pillar) return;
    this.selectedStationId = stationId;
    const zoom = this.width < 520 ? 0.68 : 0.92;
    this.focusOnGrid(pillar.gridPos.x, pillar.gridPos.y, zoom);
  };

  IslandRenderer.prototype.focusOnMirrorSean = function () {
    const zoom = this.width < 520 ? 1.05 : 1.38;
    if (this.lastSeanWorldPos) {
      this.cam.targetX = this.lastSeanWorldPos.x;
      this.cam.targetY = this.lastSeanWorldPos.y - 14;
      this.cam.targetZoom = clamp(zoom, 0.16, 2.5);
    } else {
      this.focusOnGrid(this.walker.x, this.walker.y, zoom);
    }
  };

  IslandRenderer.prototype.focusOnTutor = function (pillarId) {
    const pillar = MirrorIsland.Simulation.PILLARS.find(function (p) {
      return p.id === pillarId;
    });
    const tutor = MirrorIsland.Simulation.TUTORS[pillarId];
    if (!pillar || !tutor) return;
    const tx = pillar.gridPos.x + tutor.offset.x;
    const ty = pillar.gridPos.y + tutor.offset.y;
    const zoom = this.width < 520 ? 0.92 : 1.18;
    this.focusOnGrid(tx, ty, zoom);
  };

  IslandRenderer.prototype.setSimulationState = function (simState, userPctByPillar) {
    const prevStation = this.simState ? this.simState.currentStationId : null;
    const prevForced = this.simState ? this.simState.isActivityPreview : false;
    this.simState = simState;
    this.userPctByPillar = userPctByPillar || {};

    if (simState && (simState.currentStationId !== prevStation || (simState.isActivityPreview && !prevForced))) {
      const snapDirect = !prevStation || simState.isActivityPreview;
      if (simState.currentStationId === 'home_bed') {
        const bed = MirrorIsland.Simulation.HOME_BED_POS;
        if (snapDirect) {
          this.walker.x = bed.x;
          this.walker.y = bed.y;
          this.walker.z = 0;
          this.walker.stationId = 'home_bed';
          this.walker.waypointQueue = [];
          this.walker.walking = false;
        } else {
          this.walker.waypointQueue = [
            { x: GRID_CENTER, y: GRID_CENTER },
            { x: bed.x, y: bed.y, stationId: 'home_bed' }
          ];
        }
      } else {
        const targetPillar = MirrorIsland.Simulation.PILLARS.find(function (p) {
          return p.id === simState.currentStationId;
        });
        if (targetPillar) {
          if (snapDirect) {
            this.walker.x = targetPillar.gridPos.x + 1.1;
            this.walker.y = targetPillar.gridPos.y + 1.1;
            this.walker.z = this.getElevation(this.walker.x, this.walker.y);
            this.walker.stationId = targetPillar.id;
            this.walker.waypointQueue = [];
            this.walker.walking = false;
          } else {
            this._queueWalkToStation(targetPillar.id);
          }
        }
      }
    }
  };

  IslandRenderer.prototype._queueWalkToStation = function (stationId) {
    const pillar = MirrorIsland.Simulation.PILLARS.find(function (p) {
      return p.id === stationId;
    });
    if (!pillar) return;
    this.walker.waypointQueue = [
      { x: GRID_CENTER, y: GRID_CENTER },
      { x: pillar.gridPos.x + 1.1, y: pillar.gridPos.y + 1.1, stationId: stationId }
    ];
  };

  IslandRenderer.prototype.setPaused = function (paused) {
    this.paused = Boolean(paused);
  };

  // --- Procedural Lush Wilderness Decor for 7x Island ---
  // Includes dynamic land-clearing: trees/flowers inside expansion zones clear automatically
  // as Mirror Sean builds out each district's stages!
  IslandRenderer.prototype._generateIslandDecor = function () {
    const rng = MirrorIsland.Simulation.mulberry32(20270777);
    const items = [];
    const stations = MirrorIsland.Simulation.PILLARS;

    const self = this;
    function worldToGrid(wx, wy) {
      const a = wx / (TILE_W * 0.5);
      const b = wy / (TILE_H * 0.5);
      return {
        x: GRID_CENTER + (a + b) * 0.5,
        y: GRID_CENTER + (b - a) * 0.5
      };
    }

    function nearMainAvenue(wx, wy) {
      if (Math.hypot(wx, wy) < 130) return true; // Town Square
      // Keep Home Cabin & Bed clearing open (+256, +20)
      if (Math.hypot(wx - 256, wy - 20) < 100) return true;
      for (let i = 0; i < stations.length; i++) {
        const sp = self.isoToWorldRaw(stations[i].gridPos.x, stations[i].gridPos.y);
        const t = clamp((wx * sp.x + wy * sp.y) / (sp.x * sp.x + sp.y * sp.y + 1), 0, 1);
        const px = sp.x * t;
        const py = sp.y * t;
        if (Math.hypot(wx - px, wy - py) < 44) return true;
      }
      return false;
    }

    function getDistrictClearRule(wx, wy) {
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        const sp = self.isoToWorldRaw(st.gridPos.x, st.gridPos.y);
        const dist = Math.hypot((wx - sp.x) * 0.65, (wy - sp.y) * 1.05);
        if (dist < 105) return { blocked: true }; // Starter core always clear
        if (dist < 185) return { blocked: false, districtId: st.id, clearStage: 1 };
        if (dist < 265) return { blocked: false, districtId: st.id, clearStage: 3 };
        if (dist < 365) return { blocked: false, districtId: st.id, clearStage: 5 };
      }
      return { blocked: false, districtId: null, clearStage: 99 };
    }

    // 1. Coastal Palm Tree Ring around the vast warm golden sandy beaches (38 palms)
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      // Leave Southern Marina cove open for the Boat Pier
      if (a > 1.32 && a < 1.82) continue;
      const rScale = 0.89 + rng() * 0.065;
      const wx = Math.cos(a) * ISLAND_RX * rScale;
      const wy = Math.sin(a) * ISLAND_RY * rScale;
      const g = worldToGrid(wx, wy);
      items.push({
        kind: 'palm',
        x: g.x,
        y: g.y,
        wx: wx,
        wy: wy,
        scale: 0.95 + rng() * 0.35,
        phase: rng() * Math.PI * 2,
        clearDistrictId: null,
        clearStage: 99
      });
    }

    // 2. Interior Oak & Cherry Blossom Groves across the 7x emerald meadows (135 trees!)
    // Trees standing on future build plots clear dynamically as Mirror Sean expands!
    for (let i = 0; i < 165; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.81;
      const wx = Math.cos(a) * ISLAND_RX * r;
      const wy = Math.sin(a) * ISLAND_RY * r;

      // Avoid terrace cliff lip / stairs directly
      const tdx = (wx - 825) / 395;
      const tdy = (wy + 185) / 205;
      const td = tdx * tdx + tdy * tdy;
      if (td > 0.72 && td < 1.18) continue;

      // Avoid inland stream & Town Square roads
      if (nearMainAvenue(wx, wy)) continue;
      if (Math.hypot(wx + 275, wy - 45) < 98) continue; // Scenic West-Central Lake

      const rule = getDistrictClearRule(wx, wy);
      if (rule.blocked) continue;

      const g = worldToGrid(wx, wy);
      const nearMind = td < 0.72 || Math.hypot(wx - 480, wy + 180) < 380;
      const isCherry = nearMind ? rng() < 0.52 : rng() < 0.24;

      items.push({
        kind: isCherry ? 'cherry' : 'oak',
        x: g.x,
        y: g.y,
        wx: wx,
        wy: wy,
        scale: 0.88 + rng() * 0.36,
        phase: rng() * Math.PI * 2,
        clearDistrictId: rule.districtId,
        clearStage: rule.clearStage
      });
    }

    // 3. Wildflower Meadows (Marigolds, Cosmos, Lavender) carpeting the open plains (130 patches)
    const flowerPalettes = [
      ['#FF9F1C', '#FFBF69', '#F77F00'],
      ['#FF5D8F', '#FF87AB', '#FFF0F3'],
      ['#9B5DE5', '#C77DFF', '#E0AAFF'],
      ['#FFD166', '#FFF3B0', '#EF476F']
    ];
    for (let i = 0; i < 130; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.8;
      const wx = Math.cos(a) * ISLAND_RX * r;
      const wy = Math.sin(a) * ISLAND_RY * r;
      if (nearMainAvenue(wx, wy)) continue;
      if (Math.hypot(wx + 220, wy - 45) < 88) continue;

      const rule = getDistrictClearRule(wx, wy);
      if (rule.blocked) continue;

      const g = worldToGrid(wx, wy);
      items.push({
        kind: 'flowers',
        x: g.x,
        y: g.y,
        wx: wx,
        wy: wy,
        colors: flowerPalettes[Math.floor(rng() * flowerPalettes.length)],
        count: 4 + Math.floor(rng() * 5),
        phase: rng() * Math.PI * 2,
        clearDistrictId: rule.districtId,
        clearStage: rule.clearStage
      });
    }

    // 4. Coastal Shells & Starfish along the wide sandy beach (48)
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + rng() * 0.1;
      const rScale = 0.89 + rng() * 0.085;
      const wx = Math.cos(a) * ISLAND_RX * rScale;
      const wy = Math.sin(a) * ISLAND_RY * rScale;
      const g = worldToGrid(wx, wy);
      items.push({
        kind: rng() > 0.62 ? 'starfish' : 'shell',
        x: g.x,
        y: g.y,
        wx: wx,
        wy: wy,
        color: rng() > 0.5 ? '#FF758F' : '#FFB703',
        phase: rng() * Math.PI * 2,
        clearDistrictId: null,
        clearStage: 99
      });
    }

    return items;
  };

  IslandRenderer.prototype._initParticles = function () {
    const rng = MirrorIsland.Simulation.mulberry32(991177);
    const fireflies = [];
    for (let i = 0; i < 75; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.82;
      fireflies.push({
        wx: Math.cos(a) * ISLAND_RX * r,
        wy: Math.sin(a) * ISLAND_RY * r,
        phase: rng() * Math.PI * 2,
        speed: 0.45 + rng() * 0.65
      });
    }

    const petals = [];
    for (let i = 0; i < 36; i++) {
      petals.push({
        x: (rng() - 0.5) * 2400,
        y: (rng() - 0.5) * 1250,
        vx: 18 + rng() * 20,
        vy: 10 + rng() * 12,
        phase: rng() * Math.PI * 2,
        size: 2.5 + rng() * 2.5
      });
    }

    const oceanGlints = [];
    for (let i = 0; i < 110; i++) {
      oceanGlints.push({
        x: (rng() - 0.5) * 3800,
        y: (rng() - 0.5) * 2300,
        phase: rng() * Math.PI * 2,
        speed: 1.4 + rng() * 2.1
      });
    }

    const clouds = [
      { x: -1200, y: -560, scale: 1.7, speed: 9.0 },
      { x: 180, y: -640, scale: 1.4, speed: 7.2 },
      { x: 1120, y: 240, scale: 1.6, speed: 10.5 },
      { x: -750, y: 420, scale: 1.35, speed: 8.4 }
    ];

    return { fireflies, petals, oceanGlints, clouds };
  };

  // --- Input & Touch Gestures (Smooth pan + two-finger pinch zoom across the 7x frontier) ---
  IslandRenderer.prototype._bindEvents = function () {
    const self = this;
    const el = this.canvas;
    const PAN_X = 1720;
    const PAN_Y = 1020;
    const MIN_ZOOM = 0.14;
    const MAX_ZOOM = 2.5;

    el.addEventListener('pointerdown', function (e) {
      el.setPointerCapture(e.pointerId);
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (self.pointers.size === 1) {
        self.dragStart = {
          x: e.clientX,
          y: e.clientY,
          camX: self.cam.targetX,
          camY: self.cam.targetY,
          moved: false,
          time: performance.now()
        };
        self.isDragging = true;
      } else if (self.pointers.size === 2) {
        self.isDragging = false;
        const pts = Array.from(self.pointers.values());
        self.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        self.pinchStartZoom = self.cam.targetZoom;
        const rect = el.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) * 0.5 - rect.left;
        const midY = (pts[0].y + pts[1].y) * 0.5 - rect.top;
        self.pinchMidWorld = self.screenToWorld(midX, midY);
      }
    });

    el.addEventListener('pointermove', function (e) {
      if (!self.pointers.has(e.pointerId)) return;
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (self.pointers.size === 1 && self.isDragging && self.dragStart) {
        const dx = e.clientX - self.dragStart.x;
        const dy = e.clientY - self.dragStart.y;
        if (Math.hypot(dx, dy) > 6) self.dragStart.moved = true;
        self.cam.targetX = clamp(self.dragStart.camX - dx / self.cam.zoom, -PAN_X, PAN_X);
        self.cam.targetY = clamp(self.dragStart.camY - dy / self.cam.zoom, -PAN_Y, PAN_Y);
      } else if (self.pointers.size === 2 && self.pinchStartDist > 10) {
        const pts = Array.from(self.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const nextZoom = clamp(self.pinchStartZoom * (dist / self.pinchStartDist), MIN_ZOOM, MAX_ZOOM);
        self.cam.targetZoom = nextZoom;

        if (self.pinchMidWorld) {
          const rect = el.getBoundingClientRect();
          const midX = (pts[0].x + pts[1].x) * 0.5 - rect.left;
          const midY = (pts[0].y + pts[1].y) * 0.5 - rect.top;
          self.cam.targetX = clamp(self.pinchMidWorld.x - (midX - self.width * 0.5) / nextZoom, -PAN_X, PAN_X);
          self.cam.targetY = clamp(self.pinchMidWorld.y - (midY - self.height * 0.5) / nextZoom, -PAN_Y, PAN_Y);
        }
      }
    });

    function onPointerEnd(e) {
      const wasTap =
        self.pointers.size === 1 &&
        self.dragStart &&
        !self.dragStart.moved &&
        performance.now() - self.dragStart.time < 340;

      self.pointers.delete(e.pointerId);
      if (self.pointers.size === 0) {
        self.isDragging = false;
        self.pinchStartDist = 0;
        self.pinchMidWorld = null;
      } else if (self.pointers.size === 1) {
        const rem = Array.from(self.pointers.values())[0];
        self.dragStart = {
          x: rem.x,
          y: rem.y,
          camX: self.cam.targetX,
          camY: self.cam.targetY,
          moved: true,
          time: performance.now()
        };
        self.isDragging = true;
      }

      if (wasTap) {
        const rect = el.getBoundingClientRect();
        self._handleTap(e.clientX - rect.left, e.clientY - rect.top);
      }
    }

    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);

    el.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const worldBefore = self.screenToWorld(sx, sy);

        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        const nextZoom = clamp(self.cam.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
        self.cam.targetZoom = nextZoom;
        self.cam.targetX = clamp(worldBefore.x - (sx - self.width * 0.5) / nextZoom, -PAN_X, PAN_X);
        self.cam.targetY = clamp(worldBefore.y - (sy - self.height * 0.5) / nextZoom, -PAN_Y, PAN_Y);
      },
      { passive: false }
    );
  };

  IslandRenderer.prototype._handleTap = function (sx, sy) {
    if (this.seanHitbox) {
      const distSean = Math.hypot(sx - this.seanHitbox.x, sy - this.seanHitbox.y);
      if (distSean < this.seanHitbox.r) {
        if (this.callbacks.onSelectMirrorSean) this.callbacks.onSelectMirrorSean();
        return;
      }
    }

    // Check Home Cabin & Bed
    if (this.homeBedHitbox && Math.hypot(sx - this.homeBedHitbox.x, sy - this.homeBedHitbox.y) < this.homeBedHitbox.r) {
      if (this.callbacks.onSelectHomeCabin) this.callbacks.onSelectHomeCabin();
      return;
    }

    // Check Older-Sean Tutors
    for (let i = 0; i < this.tutorHitboxes.length; i++) {
      const thb = this.tutorHitboxes[i];
      if (Math.hypot(sx - thb.x, sy - thb.y) < thb.r) {
        if (this.cam.targetZoom < 0.72) {
          this.focusOnTutor(thb.id);
        }
        if (this.callbacks.onSelectTutor) this.callbacks.onSelectTutor(thb.id);
        return;
      }
    }

    let closest = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.stationHitboxes.length; i++) {
      const hb = this.stationHitboxes[i];
      const d = Math.hypot(sx - hb.x, sy - hb.y);
      if (d < hb.r && d < bestDist) {
        bestDist = d;
        closest = hb;
      }
    }

    if (closest) {
      this.selectedStationId = closest.id;
      // Gently zoom in slightly if tapped while zoomed way out over the 7x island
      if (this.cam.targetZoom < 0.65) {
        this.focusOnStation(closest.id);
      }
      if (this.callbacks.onSelectStation) this.callbacks.onSelectStation(closest.id);
    } else {
      this.selectedStationId = null;
      if (this.callbacks.onClearSelection) this.callbacks.onClearSelection();
    }
  };

  // --- Loop & Update ---
  IslandRenderer.prototype.start = function () {
    const self = this;
    function frame(ts) {
      if (!self.lastTs) self.lastTs = ts;
      const dt = Math.min(0.05, (ts - self.lastTs) / 1000);
      self.lastTs = ts;
      self._update(dt);
      self._draw();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  IslandRenderer.prototype._update = function (dt) {
    const smooth = 1 - Math.exp(-11 * dt);
    this.cam.x = lerp(this.cam.x, this.cam.targetX, smooth);
    this.cam.y = lerp(this.cam.y, this.cam.targetY, smooth);
    this.cam.zoom = lerp(this.cam.zoom, this.cam.targetZoom, smooth);

    if (this.paused) return;
    this.time += dt;
    this._updateWalker(dt);

    const petals = this.particles.petals;
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(this.time * 2 + p.phase) * 7) * dt;
      if (p.x > 1300) p.x = -1300;
      if (p.y > 700) p.y = -700;
    }

    const clouds = this.particles.clouds;
    for (let i = 0; i < clouds.length; i++) {
      clouds[i].x += clouds[i].speed * dt;
      if (clouds[i].x > 1900) clouds[i].x = -1900;
    }
  };

  IslandRenderer.prototype._updateWalker = function (dt) {
    const w = this.walker;
    if (w.waypointQueue.length > 0) {
      const target = w.waypointQueue[0];
      const dx = target.x - w.x;
      const dy = target.y - w.y;
      const dist = Math.hypot(dx, dy);
      const speed = 4.2; // Brisk purposeful stride across the big 7x island

      if (dist < 0.15) {
        w.x = target.x;
        w.y = target.y;
        if (target.stationId) w.stationId = target.stationId;
        w.waypointQueue.shift();
        w.walking = w.waypointQueue.length > 0;
      } else {
        w.walking = true;
        w.x += (dx / dist) * speed * dt;
        w.y += (dy / dist) * speed * dt;
        w.facing = dx - dy >= 0 ? 1 : -1;
      }
      w.z = lerp(w.z, this.getElevation(w.x, w.y), 1 - Math.exp(-10 * dt));
    } else {
      w.walking = false;
      w.z = lerp(w.z, this.getElevation(w.x, w.y), 1 - Math.exp(-10 * dt));
      // At night (sleeping in bed), in Dev Watch Activity preview, or during an active struggle, Mirror Sean stays put!
      if (this.simState && (this.simState.isSleeping || this.simState.activeStruggle || this.simState.isActivityPreview)) {
        w.patrolTimer = 0;
        return;
      }
      w.patrolTimer += dt;
      if (w.patrolTimer > 26 && this.simState) {
        w.patrolTimer = 0;
        const atPrimary = w.stationId === this.simState.currentStationId;
        const nextId = atPrimary
          ? this.simState.patrolPartnerId
          : this.simState.currentStationId;
        this._queueWalkToStation(nextId);
      }
    }
  };

  // --- Main Draw Pipeline ---
  IslandRenderer.prototype._draw = function () {
    const ctx = this.ctx;
    const sim = this.simState;
    const tod = sim
      ? sim.timeOfDay
      : { phase: 'morning', nightFactor: 0, sunsetFactor: 0, lightsOn: false };

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    this._drawOcean(ctx, tod);

    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    this._drawOceanDetails(ctx, tod);
    this._drawIslandBase(ctx, sim, tod);
    this._drawPathsAndTownSquare(ctx, sim, tod);

    const advStage = sim ? sim.pillars.adventure.stage : 0;
    this._drawBoatMarina(ctx, advStage, tod);

    this._drawDepthSortedEntities(ctx, sim, tod);
    this._drawStruggleWeatherOverlay(ctx, sim);
    this._drawAtmosphereParticles(ctx, tod);
    this._drawLightingGlows(ctx, sim, tod);

    ctx.restore();

    this._drawTimeOfDayGrading(ctx, tod);
    this._drawScreenOverlays(ctx, sim, tod);

    ctx.restore();
  };

  IslandRenderer.prototype._drawOcean = function (ctx, tod) {
    const topDay = hexToRgb('#1CC9D4');
    const botDay = hexToRgb('#0FA3B8');
    const topSunset = hexToRgb('#2F8AA8');
    const botSunset = hexToRgb('#225B85');
    const topNight = hexToRgb('#102A4C');
    const botNight = hexToRgb('#0A1931');

    let topRgb = lerpRgb(topDay, topSunset, tod.sunsetFactor);
    let botRgb = lerpRgb(botDay, botSunset, tod.sunsetFactor);
    topRgb = lerpRgb(topRgb, topNight, tod.nightFactor);
    botRgb = lerpRgb(botRgb, botNight, tod.nightFactor);

    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, rgbToCss(topRgb));
    grad.addColorStop(1, rgbToCss(botRgb));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
  };

  IslandRenderer.prototype._drawOceanDetails = function (ctx, tod) {
    const t = this.time;
    const sparkleAlpha = lerp(0.55, 0.22, tod.nightFactor);

    ctx.strokeStyle =
      tod.nightFactor > 0.5 ? 'rgba(130, 195, 255, 0.14)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';

    const glints = this.particles.oceanGlints;
    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      if (!this.isVisibleWorld(g.x, g.y, 80)) continue;
      const waveX = g.x + Math.sin(t * 0.65 + g.phase) * 18;
      const waveY = g.y + Math.cos(t * 0.5 + g.phase) * 6;
      const pulse = 0.5 + 0.5 * Math.sin(t * g.speed + g.phase);

      ctx.beginPath();
      ctx.moveTo(waveX - 14, waveY);
      ctx.quadraticCurveTo(waveX, waveY - 4.5, waveX + 14, waveY);
      ctx.stroke();

      if (pulse > 0.72) {
        const s = (pulse - 0.72) * 20;
        ctx.fillStyle =
          tod.sunsetFactor > 0.35
            ? `rgba(255, 232, 185, ${sparkleAlpha})`
            : `rgba(255, 255, 255, ${sparkleAlpha})`;
        ctx.beginPath();
        ctx.moveTo(waveX, waveY - s);
        ctx.lineTo(waveX + s * 0.55, waveY);
        ctx.lineTo(waveX, waveY + s);
        ctx.lineTo(waveX - s * 0.55, waveY);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  IslandRenderer.prototype._traceIslandPolygon = function (ctx, scaleX, scaleY, offsetY, wobble) {
    const pts = 72;
    const rx = ISLAND_RX * scaleX;
    const ry = ISLAND_RY * scaleY;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const harmonic =
        1 +
        0.048 * Math.sin(a * 2 + 0.35) +
        0.036 * Math.cos(a * 3 - 0.75) +
        0.022 * Math.sin(a * 5 + 1.1) -
        0.028 * Math.exp(-Math.pow((a - Math.PI * 0.5) / 0.28, 2)) + // gentle southern marina cove!
        (wobble ? Math.sin(this.time * 1.9 + a * 8) * wobble : 0);
      const px = Math.cos(a) * rx * harmonic;
      const py = Math.sin(a) * ry * harmonic + offsetY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  IslandRenderer.prototype._drawIslandBase = function (ctx, sim, tod) {
    const t = this.time;

    // 1. Bright Aqua Shallows Lagoon
    this._traceIslandPolygon(ctx, 1.09, 1.1, 22, 0.003);
    ctx.fillStyle =
      tod.nightFactor > 0.55 ? 'rgba(42, 138, 172, 0.34)' : 'rgba(86, 236, 224, 0.46)';
    ctx.fill();

    // 2. Animated White Foam Surf Rings
    const foamPulse = 0.009 * Math.sin(t * 2.1);
    this._traceIslandPolygon(ctx, 1.032 + foamPulse, 1.04 + foamPulse, 18, 0.004);
    ctx.strokeStyle =
      tod.nightFactor > 0.5 ? 'rgba(210, 235, 255, 0.45)' : 'rgba(255, 255, 255, 0.84)';
    ctx.lineWidth = 6.5;
    ctx.stroke();

    this._traceIslandPolygon(ctx, 1.062 - foamPulse, 1.07 - foamPulse, 20, 0.003);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 3. Underwater Sand Rim
    this._traceIslandPolygon(ctx, 1.0, 1.0, 26, 0);
    ctx.fillStyle = '#C99A5B';
    ctx.fill();

    // 4. Wide Warm Golden Sandy Beach
    this._traceIslandPolygon(ctx, 1.0, 1.0, 10, 0);
    const sandGrad = ctx.createLinearGradient(0, -680, 0, 720);
    sandGrad.addColorStop(0, '#FBE09B');
    sandGrad.addColorStop(1, '#F1C26C');
    ctx.fillStyle = sandGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 248, 225, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 5. Lush Grass Cliff Rim
    this._traceIslandPolygon(ctx, 0.865, 0.855, 9, 0);
    ctx.fillStyle = '#319641';
    ctx.fill();

    // 6. Vast Sunlit Emerald Grass Frontier
    this._traceIslandPolygon(ctx, 0.865, 0.855, -5, 0);
    const grassGrad = ctx.createRadialGradient(-200, -140, 120, 0, 0, 1240);
    grassGrad.addColorStop(0, '#7CE358');
    grassGrad.addColorStop(0.55, '#54CA51');
    grassGrad.addColorStop(1, '#39B048');
    ctx.fillStyle = grassGrad;
    ctx.fill();

    // Subtle Animal Crossing grass dapple + scenic emerald meadow pond
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(180, 250, 122, 0.24)';
    for (let wx = -1100; wx <= 1100; wx += 110) {
      for (let wy = -560; wy <= 560; wy += 95) {
        if (!this.isVisibleWorld(wx, wy, 100)) continue;
        const jx = wx + ((Math.abs(wy * 13) % 40) - 20);
        ctx.beginPath();
        ctx.moveTo(jx, wy - 6);
        ctx.lineTo(jx + 7, wy + 4);
        ctx.lineTo(jx - 7, wy + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Scenic Sparkling Inland Pond in the open West-Central Meadow (clear of Town Square & Social/Health)
    const px = -275;
    const py = 45;
    ctx.fillStyle = '#B8E994';
    ctx.beginPath();
    ctx.ellipse(px, py, 82, 44, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tod.nightFactor > 0.5 ? '#1B5E85' : '#2EC4D6';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 72, 37, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.ellipse(px - 18, py - 8, 22, 7, -0.15, 0, Math.PI * 2);
    ctx.fill();
    // Little lily pads
    ctx.fillStyle = '#3DA34B';
    ctx.beginPath();
    ctx.arc(px + 24, py + 8, 7, 0.3, Math.PI * 2);
    ctx.arc(px + 12, py + 15, 5, 0.5, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 7. Expansive Upper Sunlit Lime Plateau (Northeast Mind & Vietnamese Grand Sanctuary)
    const platX = 825;
    const platY = -185;
    const platRx = 395;
    const platRy = 205;

    ctx.beginPath();
    ctx.ellipse(platX, platY + 14, platRx, platRy, -0.05, 0, Math.PI * 2);
    ctx.fillStyle = '#B57449';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(platX, platY + 5, platRx, platRy, -0.05, 0, Math.PI);
    ctx.fillStyle = '#9A5C35';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(platX, platY - 22, platRx + 4, platRy + 2, -0.05, 0, Math.PI * 2);
    ctx.fillStyle = '#3EA846';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(platX, platY - 30, platRx, platRy, -0.05, 0, Math.PI * 2);
    const upperGrad = ctx.createLinearGradient(platX - 320, platY - 180, platX + 320, platY + 160);
    upperGrad.addColorStop(0, '#96EE65');
    upperGrad.addColorStop(1, '#68D451');
    ctx.fillStyle = upperGrad;
    ctx.fill();

    // Grand Cedar Terrace Stairs ascending from central meadow to the NE Mind Sanctuary
    const stairX = 435;
    const stairY = -102;
    for (let s = 0; s < 6; s++) {
      const sy = stairY - s * 5.2;
      const sx = stairX + s * 8.0;
      ctx.fillStyle = s % 2 === 0 ? '#D49A62' : '#C3864E';
      ctx.strokeStyle = '#7D4E28';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy - 7);
      ctx.lineTo(sx + 8, sy - 20);
      ctx.lineTo(sx + 20, sy - 14);
      ctx.lineTo(sx - 6, sy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };

  // --- Expanding Cobblestone Boulevards & Central Town Square ---
  IslandRenderer.prototype._drawPathsAndTownSquare = function (ctx, sim, tod) {
    const overallPct = sim ? sim.overallPct : 0;
    const stations = MirrorIsland.Simulation.PILLARS;

    // Radiating paths from Town Square (0, 0) to all 6 Districts
    // At low %, humble spaced stepping stones; as district % rises, full wide cobblestone avenues!
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const stStage = sim ? sim.pillars[st.id].stage : 0;
      const steps = stStage >= 2 ? 26 : 16;
      const stoneScale = stStage >= 4 ? 1.25 : 1.0;

      for (let s = 2; s < steps; s++) {
        const t = s / steps;
        const gx = lerp(GRID_CENTER, st.gridPos.x, t);
        const gy = lerp(GRID_CENTER, st.gridPos.y, t);
        if (st.id === 'mind' && t > 0.44 && t < 0.6) continue; // Stairs section
        const gz = this.getElevation(gx, gy);
        const p = this.isoToWorld(gx, gy, gz);
        if (!this.isVisibleWorld(p.x, p.y, 40)) continue;

        this._drawCobbleStone(ctx, p.x - 5, p.y - 1, 10 * stoneScale, 5.2 * stoneScale, '#E8DCC2', '#C9B898');
        if (stStage >= 2) {
          this._drawCobbleStone(ctx, p.x + 8, p.y + 4, 8.5 * stoneScale, 4.4 * stoneScale, '#DDD0B4', '#BEAD8D');
        }
      }
    }

    // Ring Boulevard connecting neighboring districts once overall island hits 45%+!
    if (overallPct >= 45) {
      const ringOrder = ['health', 'golf', 'mind', 'expression', 'adventure', 'social'];
      for (let i = 0; i < ringOrder.length; i++) {
        const a = stations.find(function (p) { return p.id === ringOrder[i]; });
        const b = stations.find(function (p) { return p.id === ringOrder[(i + 1) % ringOrder.length]; });
        if (!a || !b) continue;
        for (let s = 3; s < 15; s++) {
          const t = s / 16;
          const gx = lerp(a.gridPos.x, b.gridPos.x, t);
          const gy = lerp(a.gridPos.y, b.gridPos.y, t);
          const gz = this.getElevation(gx, gy);
          const p = this.isoToWorld(gx, gy, gz);
          if (!this.isVisibleWorld(p.x, p.y, 40)) continue;
          this._drawCobbleStone(ctx, p.x, p.y, 8, 4.2, '#E5D8BE', '#C7B697');
        }
      }
    }

    // Short stepping-stone path from Town Square to Mirror Sean's Cozy Home Cabin & Bed
    const bedGrid = MirrorIsland.Simulation.HOME_BED_POS;
    for (let s = 2; s < 7; s++) {
      const t = s / 7;
      const bp = this.isoToWorld(lerp(GRID_CENTER, bedGrid.x, t), lerp(GRID_CENTER, bedGrid.y, t), 0);
      this._drawCobbleStone(ctx, bp.x, bp.y, 9, 4.6, '#E8DCC2', '#C9B898');
    }

    // Central Town Square Plaza (expands with Overall Mirror Sean %!)
    const plazaR = overallPct >= 50 ? 96 : overallPct >= 20 ? 78 : 62;
    ctx.beginPath();
    ctx.ellipse(0, 3, plazaR + 4, (plazaR + 4) * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#C9B99B';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, 0, plazaR, plazaR * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#EFE6D2';
    ctx.fill();

    // Olive & cream compass emblem
    ctx.beginPath();
    ctx.ellipse(0, 0, plazaR * 0.58, plazaR * 0.29, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#6A7846';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4F5B31';
    ctx.fill();

    // Overall 25%+: Blooming marigold flower ring around Town Square
    if (overallPct >= 25) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const fx = Math.cos(ang) * (plazaR - 10);
        const fy = Math.sin(ang) * (plazaR - 10) * 0.5;
        ctx.fillStyle = k % 2 === 0 ? '#FF9F1C' : '#FF5D8F';
        ctx.beginPath();
        ctx.arc(fx, fy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Overall 50%+: Olive-and-Cream 370-Day Milestone Monument / Bell Tower in Town Square!
    if (overallPct >= 50) {
      const h = overallPct >= 85 ? 74 : 52;
      ctx.fillStyle = '#DCD2BE';
      ctx.fillRect(-13, -h, 26, h);
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(-10, -h + 4, 14, h - 6);
      // Olive pyramid roof
      ctx.fillStyle = '#4F5B31';
      ctx.beginPath();
      ctx.moveTo(0, -h - 22);
      ctx.lineTo(18, -h);
      ctx.lineTo(-18, -h);
      ctx.closePath();
      ctx.fill();
      // Golden clock dial
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -h + 18, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF7F0';
      ctx.beginPath();
      ctx.arc(0, -h + 18, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  IslandRenderer.prototype._drawCobbleStone = function (ctx, x, y, rx, ry, fill, stroke) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  // --- Southern Boat Pier & Expanding Harbor Marina ---
  IslandRenderer.prototype._drawBoatMarina = function (ctx, advStage, tod) {
    const startX = -20;
    const startY = 682;
    const planks = advStage >= 5 ? 11 : advStage >= 2 ? 6 : 3;

    for (let i = 0; i < planks; i++) {
      const px = startX - i * 4;
      const py = startY + i * 20;
      if (!this.isVisibleWorld(px, py, 90)) continue;

      ctx.fillStyle = 'rgba(10, 62, 78, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px, py + 15, 28, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#6D4424';
      ctx.fillRect(px - 22, py - 2, 5, 18);
      ctx.fillRect(px + 17, py - 2, 5, 18);

      ctx.fillStyle = i % 2 === 0 ? '#C98E55' : '#BA7E46';
      ctx.strokeStyle = '#7A4B24';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px - 25, py - 3);
      ctx.lineTo(px + 18, py - 14);
      ctx.lineTo(px + 29, py - 5);
      ctx.lineTo(px - 14, py + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pier lanterns at Stage 5+ (70% Adventure)
      if (advStage >= 5 && i % 3 === 2) {
        ctx.strokeStyle = '#4A2C16';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(px - 22, py - 3);
        ctx.lineTo(px - 22, py - 24);
        ctx.stroke();
        ctx.fillStyle = tod.lightsOn ? '#FFE066' : '#F59E0B';
        ctx.beginPath();
        ctx.arc(px - 22, py - 25, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stage 6+ (85%): Colorful explorer kayaks on the beach beside the pier
    if (advStage >= 6) {
      const kx = startX - 88;
      const ky = startY + 25;
      ctx.fillStyle = '#EF476F';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 24, 7, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.ellipse(kx + 8, ky + 16, 24, 7, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stage 7 (100%): Monumental Twin-Pier Marina, Coastal Lighthouse Beacon & Two Moored Vessels!
    if (advStage >= 7) {
      // Secondary eastern marina pier + cross-walkway
      for (let i = 0; i < 8; i++) {
        const px2 = startX + 110 + i * 2;
        const py2 = startY + 4 + i * 20;
        ctx.fillStyle = '#6D4424';
        ctx.fillRect(px2 - 16, py2 - 2, 4, 16);
        ctx.fillRect(px2 + 12, py2 - 2, 4, 16);
        ctx.fillStyle = i % 2 === 0 ? '#C98E55' : '#BA7E46';
        ctx.fillRect(px2 - 18, py2 - 6, 36, 10);
      }
      // Connecting boardwalk deck
      ctx.fillStyle = '#BA7E46';
      ctx.fillRect(startX - 18, startY + 128, 145, 14);

      // Red-and-White Coastal Lighthouse Beacon on the eastern pier tip!
      const lhx = startX + 124;
      const lhy = startY + 158;
      ctx.fillStyle = '#FAF7F0';
      ctx.beginPath();
      ctx.moveTo(lhx - 14, lhy);
      ctx.lineTo(lhx - 9, lhy - 62);
      ctx.lineTo(lhx + 9, lhy - 62);
      ctx.lineTo(lhx + 14, lhy);
      ctx.closePath();
      ctx.fill();
      // Coral lighthouse stripes
      ctx.fillStyle = '#E63946';
      ctx.fillRect(lhx - 12, lhy - 22, 24, 11);
      ctx.fillRect(lhx - 10, lhy - 46, 20, 10);
      // Lantern house & glowing golden beam
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(lhx - 8, lhy - 72, 16, 10);
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.moveTo(lhx, lhy - 84);
      ctx.lineTo(lhx + 11, lhy - 72);
      ctx.lineTo(lhx - 11, lhy - 72);
      ctx.closePath();
      ctx.fill();

      // Vessel 1: Grand Painted Sailboat moored at main pier
      const bx = startX + 46;
      const by = startY + 205 + Math.sin(this.time * 2.2) * 3.5;

      ctx.strokeStyle = 'rgba(255,255,255,0.58)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(bx, by + 8, 44, 15, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FAF7F0';
      ctx.strokeStyle = '#3B4523';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 38, by - 3);
      ctx.quadraticCurveTo(bx, by + 22, bx + 40, by - 4);
      ctx.lineTo(bx + 28, by - 14);
      ctx.lineTo(bx - 28, by - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#E76F51';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx - 32, by + 2);
      ctx.quadraticCurveTo(bx, by + 12, bx + 34, by);
      ctx.stroke();

      ctx.strokeStyle = '#7A4B24';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(bx, by - 10);
      ctx.lineTo(bx, by - 78);
      ctx.stroke();

      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.moveTo(bx + 2, by - 75);
      ctx.quadraticCurveTo(bx + 36, by - 48, bx + 30, by - 18);
      ctx.lineTo(bx + 2, by - 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(bx, by - 78);
      ctx.lineTo(bx - 18, by - 74 + Math.sin(this.time * 5) * 2);
      ctx.lineTo(bx, by - 70);
      ctx.closePath();
      ctx.fill();

      // Vessel 2: Victoria Trip Explorer Cruiser moored beside western pier
      const cx = startX - 96;
      const cy = startY + 188 + Math.cos(this.time * 2.0) * 3;
      ctx.fillStyle = '#1D3557';
      ctx.beginPath();
      ctx.moveTo(cx - 32, cy);
      ctx.quadraticCurveTo(cx, cy + 16, cx + 34, cy - 2);
      ctx.lineTo(cx + 26, cy - 10);
      ctx.lineTo(cx - 26, cy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(cx - 16, cy - 22, 30, 12);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(cx - 12, cy - 19, 20, 6);
    }
  };

  // --- Depth-Sorted Rendering (with Frustum Culling & Dynamic Land Clearing!) ---
  IslandRenderer.prototype._drawDepthSortedEntities = function (ctx, sim, tod) {
    const drawList = [];

    // 1. Decor items (frustum culled + dynamically cleared as districts expand!)
    for (let i = 0; i < this.decor.length; i++) {
      const d = this.decor[i];
      if (!this.isVisibleWorld(d.wx, d.wy, 120)) continue;
      if (d.clearDistrictId && sim) {
        const st = sim.pillars[d.clearDistrictId];
        if (st && st.stage >= d.clearStage) continue; // Cleared to make room for Mirror Sean's build!
      }
      drawList.push({ depth: d.x + d.y, type: 'decor', data: d });
    }

    // 2. The 6 Expanding Districts + their 6 Multiverse Older-Sean Tutors
    const pillars = MirrorIsland.Simulation.PILLARS;
    const tutors = MirrorIsland.Simulation.TUTORS;
    this.stationHitboxes = [];
    this.tutorHitboxes = [];
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      const stState = sim ? sim.pillars[p.id] : { pct: 0, tier: 0, stage: 0 };
      drawList.push({
        depth: p.gridPos.x + p.gridPos.y,
        type: 'station',
        pillar: p,
        state: stState
      });

      const tutor = tutors[p.id];
      if (tutor) {
        const isMentoring = Boolean(
          sim && sim.activeStruggle && sim.activeStruggle.pillarId === p.id
        );
        const isWorkingTogether = Boolean(
          sim && !sim.isSleeping && !this.walker.walking && this.walker.stationId === p.id
        );
        // When mentoring through a struggle, Older Sean steps right beside Mirror Sean!
        const tx = isMentoring ? p.gridPos.x + 0.1 : p.gridPos.x + tutor.offset.x;
        const ty = isMentoring ? p.gridPos.y + 1.8 : p.gridPos.y + tutor.offset.y;
        drawList.push({
          depth: tx + ty + 0.12,
          type: 'tutor',
          tutor: tutor,
          gx: tx,
          gy: ty,
          isMentoring: isMentoring,
          isWorkingTogether: isWorkingTogether
        });
      }
    }

    // 2.5 Mirror Sean's Cozy Home Cabin & Bed (east of Town Square)
    const bedPos = MirrorIsland.Simulation.HOME_BED_POS;
    drawList.push({
      depth: bedPos.x + bedPos.y,
      type: 'home_bed',
      gx: bedPos.x,
      gy: bedPos.y
    });

    // 3. Autonomous Mirror Sean NPC (drawn tucked inside bed when sleeping at home_bed!)
    const isTuckedInBed = Boolean(
      sim && sim.isSleeping && !this.walker.walking && this.walker.stationId === 'home_bed'
    );
    if (!isTuckedInBed) {
      drawList.push({
        depth: this.walker.x + this.walker.y + 0.15,
        type: 'mirror_sean'
      });
    }

    drawList.sort(function (a, b) {
      return a.depth - b.depth;
    });

    for (let i = 0; i < drawList.length; i++) {
      const item = drawList[i];
      if (item.type === 'decor') {
        this._drawDecorItem(ctx, item.data);
      } else if (item.type === 'station') {
        this._drawDistrict(ctx, item.pillar, item.state, tod, sim);
      } else if (item.type === 'home_bed') {
        this._drawHomeBedCabin(ctx, item.gx, item.gy, sim, tod, isTuckedInBed);
      } else if (item.type === 'tutor') {
        this._drawOlderSeanTutor(ctx, item.tutor, item.gx, item.gy, item.isMentoring, item.isWorkingTogether);
      } else if (item.type === 'mirror_sean') {
        this._drawMirrorSean(ctx, sim, tod);
      }
    }
  };

  IslandRenderer.prototype._drawDecorItem = function (ctx, d) {
    const gz = this.getElevation(d.x, d.y);
    const p = this.isoToWorld(d.x, d.y, gz);
    const sway = Math.sin(this.time * 1.8 + d.phase) * 2.6;

    if (d.kind === 'flowers') {
      for (let i = 0; i < d.count; i++) {
        const fx = p.x + Math.cos(i * 2.1 + d.phase) * 12 + sway * 0.3;
        const fy = p.y + Math.sin(i * 2.1 + d.phase) * 6;
        ctx.fillStyle = '#2F8F3D';
        ctx.fillRect(fx - 0.8, fy, 1.6, 4.5);
        ctx.fillStyle = d.colors[i % d.colors.length];
        ctx.beginPath();
        ctx.arc(fx, fy - 1, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF8D6';
        ctx.beginPath();
        ctx.arc(fx, fy - 1, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (d.kind === 'shell' || d.kind === 'starfish') {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.kind === 'starfish' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const s = d.scale || 1;
    ctx.fillStyle = 'rgba(24, 62, 32, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 3, 17 * s, 8.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (d.kind === 'palm') {
      ctx.strokeStyle = '#A87143';
      ctx.lineWidth = 6.5 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x - 9 * s, p.y - 24 * s, p.x + 5 * s + sway * 0.5, p.y - 48 * s);
      ctx.stroke();

      const topX = p.x + 5 * s + sway * 0.6;
      const topY = p.y - 48 * s;
      ctx.fillStyle = '#6B4226';
      ctx.beginPath();
      ctx.arc(topX - 3, topY + 3, 3 * s, 0, Math.PI * 2);
      ctx.arc(topX + 3, topY + 3, 3 * s, 0, Math.PI * 2);
      ctx.fill();

      const frondAngles = [-2.6, -2.0, -1.2, -0.4, 0.3, 0.9];
      for (let i = 0; i < frondAngles.length; i++) {
        const a = frondAngles[i] + sway * 0.025;
        const len = 27 * s;
        ctx.strokeStyle = i % 2 === 0 ? '#2EB85C' : '#45D968';
        ctx.lineWidth = 5.5 * s;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * len * 0.6,
          topY + Math.sin(a) * len * 0.5 - 6 * s,
          topX + Math.cos(a) * len,
          topY + Math.sin(a) * len + 8 * s
        );
        ctx.stroke();
      }
    } else if (d.kind === 'oak' || d.kind === 'cherry') {
      ctx.fillStyle = '#8F5B35';
      ctx.beginPath();
      ctx.moveTo(p.x - 5.5 * s, p.y + 1);
      ctx.lineTo(p.x - 3.5 * s, p.y - 21 * s);
      ctx.lineTo(p.x + 3.5 * s, p.y - 21 * s);
      ctx.lineTo(p.x + 5.5 * s, p.y + 1);
      ctx.closePath();
      ctx.fill();

      const isCherry = d.kind === 'cherry';
      const cDark = isCherry ? '#E57A9B' : '#2D9C48';
      const cMid = isCherry ? '#FF9EB8' : '#43BF54';
      const cLight = isCherry ? '#FFC8D8' : '#74E364';

      const cx = p.x + sway * 0.35;
      const cy = p.y - 31 * s;

      ctx.fillStyle = cDark;
      ctx.beginPath();
      ctx.arc(cx - 11 * s, cy + 4 * s, 13 * s, 0, Math.PI * 2);
      ctx.arc(cx + 11 * s, cy + 4 * s, 13 * s, 0, Math.PI * 2);
      ctx.arc(cx, cy - 6 * s, 15 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cMid;
      ctx.beginPath();
      ctx.arc(cx - 9 * s, cy + 1 * s, 12 * s, 0, Math.PI * 2);
      ctx.arc(cx + 9 * s, cy + 1 * s, 12 * s, 0, Math.PI * 2);
      ctx.arc(cx, cy - 8 * s, 14 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cLight;
      ctx.beginPath();
      ctx.arc(cx - 3.5 * s, cy - 12 * s, 8.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  IslandRenderer.prototype._drawIsoPad = function (ctx, cx, cy, rx, ry, topColor, sideColor, thickness) {
    const h = thickness || 6;
    ctx.fillStyle = sideColor;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx + rx, cy + h);
    ctx.lineTo(cx, cy + ry + h);
    ctx.lineTo(cx - rx, cy + h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy);
    ctx.closePath();
    ctx.fill();
  };

  // --- Draw Each of the 6 Sprawling Districts (Expanding Across Empty Land from Stage 0 to Stage 7!) ---
  IslandRenderer.prototype._drawDistrict = function (ctx, pillar, state, tod, sim) {
    const gz = this.getElevation(pillar.gridPos.x, pillar.gridPos.y);
    const pos = this.isoToWorld(pillar.gridPos.x, pillar.gridPos.y, gz);
    const stage = state ? state.stage : 0; // 0..7
    const isSelected = this.selectedStationId === pillar.id;
    const isStruggling = Boolean(
      sim && sim.activeStruggle && sim.activeStruggle.pillarId === pillar.id
    );

    // Register tap hitbox
    const screenPt = this.worldToScreen(pos.x, pos.y - 12);
    this.stationHitboxes.push({
      id: pillar.id,
      x: screenPt.x,
      y: screenPt.y,
      r: clamp(95 * this.cam.zoom, 36, 90)
    });

    if (!this.isVisibleWorld(pos.x, pos.y, 340)) return;

    // Subtle expansion frontier border or amber struggle warning ring
    if (isStruggling) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.2);
      ctx.strokeStyle = `rgba(245, 158, 11, ${0.42 + pulse * 0.4})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 6, 138 + stage * 12, 72 + stage * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isSelected) {
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 4, 155 + stage * 15, 82 + stage * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    switch (pillar.id) {
      case 'social':
        this._drawSocialDistrict(ctx, pos.x, pos.y, stage, tod);
        break;
      case 'health': {
        const squattingHere = Boolean(
          sim &&
            !sim.isSleeping &&
            !this.walker.walking &&
            this.walker.stationId === 'health' &&
            sim.currentActivityId === 'squat_rack'
        );
        this._drawHealthDistrict(ctx, pos.x, pos.y, stage, tod, squattingHere);
        break;
      }
      case 'golf':
        this._drawGolfDistrict(ctx, pos.x, pos.y, stage, tod);
        break;
      case 'mind':
        this._drawMindDistrict(ctx, pos.x, pos.y, stage, tod);
        break;
      case 'expression': {
        const codingHere = Boolean(
          sim &&
            !sim.isSleeping &&
            !this.walker.walking &&
            this.walker.stationId === 'expression' &&
            sim.currentActivityId === 'pc_coding'
        );
        this._drawExpressionDistrict(ctx, pos.x, pos.y, stage, tod, codingHere, isStruggling);
        break;
      }
      case 'adventure':
        this._drawAdventureDistrict(ctx, pos.x, pos.y, stage, tod);
        break;
    }

    // Draw visible struggle friction/wear props right on the district when Mirror Sean is slumping!
    if (isStruggling) {
      this._drawDistrictStruggleWear(ctx, pillar.id, pos.x, pos.y);
    }
  };

  // Visual wear, caution cones, stray balls, smoke, or glitch sparks reflecting Mirror Sean's active struggle
  IslandRenderer.prototype._drawDistrictStruggleWear = function (ctx, pillarId, x, y) {
    // Rain puddle sheen
    ctx.fillStyle = 'rgba(71, 122, 168, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x + 28, y + 22, 24, 11, 0.1, 0, Math.PI * 2);
    ctx.ellipse(x - 36, y + 18, 18, 8, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Two crisp orange-and-white caution/repair cones marking the rough patch
    const cones = [
      { dx: -44, dy: 24 },
      { dx: 48, dy: 14 }
    ];
    cones.forEach(function (c) {
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(x + c.dx, y + c.dy - 14);
      ctx.lineTo(x + c.dx + 6, y + c.dy);
      ctx.lineTo(x + c.dx - 6, y + c.dy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFDF5';
      ctx.fillRect(x + c.dx - 3.5, y + c.dy - 8, 7, 2.5);
    });

    if (pillarId === 'golf') {
      // Scattered stray golf balls from driver yips
      ctx.fillStyle = '#FFFFFF';
      const balls = [[-52, 8], [-38, 28], [46, -12], [62, 6], [18, 34]];
      balls.forEach(function (b) {
        ctx.beginPath();
        ctx.arc(x + b[0], y + b[1], 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (pillarId === 'expression') {
      // Flickering amber/red glitch sparks around AI Studio
      const blink = Math.sin(this.time * 16) > 0;
      if (blink) {
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 36);
        ctx.lineTo(x + 6, y - 24);
        ctx.moveTo(x + 6, y - 36);
        ctx.lineTo(x - 6, y - 24);
        ctx.stroke();
      }
    } else if (pillarId === 'adventure') {
      // Damp smoky puffs rising over the fire pit during rain delay
      for (let s = 0; s < 3; s++) {
        const prog = (this.time * 0.6 + s * 0.33) % 1;
        ctx.fillStyle = `rgba(148, 163, 184, ${(1 - prog) * 0.65})`;
        ctx.beginPath();
        ctx.arc(x + Math.sin(prog * 5 + s) * 8, y - 16 - prog * 36, 7 + prog * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pillarId === 'mind') {
      // Scattered loose study pages around the desk
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(x - 24, y + 12, 7, 5);
      ctx.fillRect(x + 22, y + 8, 7, 5);
      ctx.fillRect(x + 6, y + 20, 7, 5);
    }
  };

  // --- 6 Multiverse Older-Sean Tutors (Distinct Chibi Mentors + Active Coaching Co-Animations!) ---
  IslandRenderer.prototype._drawOlderSeanTutor = function (ctx, tutor, gx, gy, isMentoring, isWorkingTogether) {
    const gz = this.getElevation(gx, gy);
    const pos = this.isoToWorld(gx, gy, gz);
    if (!this.isVisibleWorld(pos.x, pos.y, 120)) return;

    const screenPt = this.worldToScreen(pos.x, pos.y - 22);
    this.tutorHitboxes.push({
      id: tutor.id,
      x: screenPt.x,
      y: screenPt.y,
      r: Math.max(24, 28 * this.cam.zoom)
    });

    const px = pos.x;
    const py = pos.y;
    const charScale = this.cam.zoom < 0.5 ? 1.4 : 1.18;
    const active = Boolean(isMentoring || isWorkingTogether);
    const bob = active ? Math.abs(Math.sin(this.time * 4.2 + gx)) * 2.2 : Math.sin(this.time * 2.4 + gx) * 1.1;

    // Golden multiverse mentor halo ring underfoot
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.0);
    ctx.strokeStyle = isMentoring
      ? `rgba(250, 204, 21, ${0.65 + pulse * 0.35})`
      : active
      ? `rgba(251, 191, 36, ${0.5 + pulse * 0.3})`
      : `rgba(251, 191, 36, ${0.35 + pulse * 0.25})`;
    ctx.lineWidth = isMentoring ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, (16 + pulse * 3) * charScale, (8 + pulse * 1.5) * charScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    // If actively mentoring Mirror Sean through a struggle, draw warm golden guidance arc between them!
    if (isMentoring) {
      const mPos = this.lastSeanWorldPos || this.isoToWorld(this.walker.x, this.walker.y, this.walker.z);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py - 24 * charScale);
      ctx.quadraticCurveTo((px + mPos.x) * 0.5, Math.min(py, mPos.y) - 56 * charScale, mPos.x, mPos.y - 24 * charScale);
      ctx.stroke();
      ctx.restore();
    }

    // Shadow
    ctx.fillStyle = 'rgba(20, 35, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 10.5 * charScale, 5.2 * charScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py - bob);
    ctx.scale(charScale, charScale);

    // Legs
    ctx.fillStyle = '#1F2937';
    ctx.beginPath();
    ctx.roundRect(-5, -8, 4, 8, 2);
    ctx.roundRect(1, -8, 4, 8, 2);
    ctx.fill();

    // Distinct Universe Coat / Outfit
    ctx.fillStyle = tutor.outfit.coat;
    ctx.beginPath();
    ctx.roundRect(-8, -22, 16, 15, 4);
    ctx.fill();
    ctx.fillStyle = tutor.outfit.accent;
    ctx.fillRect(-2.5, -21, 5, 13);

    // Dynamic Tutor Coaching Arm Co-Animations!
    let leftArmX = -11, leftArmY = -12;
    let rightArmX = 11, rightArmY = -13;
    if (active) {
      if (tutor.id === 'health') {
        // Coach Sean pumping stopwatch & clapping cadence
        const clap = Math.sin(this.time * 7) * 4;
        leftArmX = -9; leftArmY = -19 + clap;
        rightArmX = 11; rightArmY = -20 - clap;
      } else if (tutor.id === 'golf') {
        // Scratch Sean demonstrating silky slow-tempo practice swing
        const sw = Math.sin(this.time * 2.4);
        leftArmX = -6 + sw * 6; leftArmY = -14 - Math.abs(sw) * 4;
        rightArmX = 8 + sw * 5; rightArmY = -14 - Math.abs(sw) * 4;
      } else if (tutor.id === 'expression') {
        // Architect Sean sketching with glowing cyan holo-stylus
        rightArmX = 13 + Math.sin(this.time * 5) * 3;
        rightArmY = -20 + Math.cos(this.time * 5) * 3;
      } else if (tutor.id === 'social') {
        // Elder Sean gesturing warmly in conversation
        const wave = Math.sin(this.time * 4.5) * 4;
        leftArmX = -12; leftArmY = -16 + wave;
        rightArmX = 12; rightArmY = -16 - wave;
      } else if (tutor.id === 'adventure') {
        // Nomad Sean pointing boldly toward horizon with compass
        rightArmX = 14; rightArmY = -20 + Math.sin(this.time * 3) * 2;
      } else if (tutor.id === 'mind') {
        // Scholar Sean lifting steaming tea / gesturing gently over pages
        rightArmX = 10; rightArmY = -17 + Math.sin(this.time * 2.6) * 2.5;
      }
    }

    ctx.strokeStyle = tutor.outfit.coat;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.lineTo(leftArmX, leftArmY);
    ctx.moveTo(8, -19);
    ctx.lineTo(rightArmX, rightArmY);
    ctx.stroke();

    // Mature Older-Sean Head + subtle beard stubble
    ctx.fillStyle = '#EBB990';
    ctx.beginPath();
    ctx.arc(0, -29.5, 8.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.beginPath();
    ctx.arc(0, -28.5, 8.4, 0.25, Math.PI - 0.25);
    ctx.fill();

    ctx.fillStyle = tutor.outfit.hair;
    ctx.beginPath();
    ctx.arc(0, -31.5, 8.9, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();

    ctx.fillStyle = '#1E1E24';
    ctx.beginPath();
    ctx.arc(-2.7, -29, 1.15, 0, Math.PI * 2);
    ctx.arc(2.7, -29, 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Signature Universe Prop + Coaching Micro-Effects!
    if (tutor.outfit.prop === 'headband') {
      ctx.fillStyle = '#E63946';
      ctx.fillRect(-8.5, -34.5, 17, 2.6);
      if (active) {
        // Golden stopwatch in hand
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(rightArmX, rightArmY - 1, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tutor.outfit.prop === 'glasses') {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-2.8, -29, 2.5, 0, Math.PI * 2);
      ctx.arc(2.8, -29, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      if (active) {
        // Warm curling tea steam above Scholar Sean's hand
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rightArmX, rightArmY - 3);
        ctx.quadraticCurveTo(rightArmX + 3, rightArmY - 9, rightArmX - 1, rightArmY - 14);
        ctx.stroke();
      }
    } else if (tutor.outfit.prop === 'club') {
      const clubAng = active ? Math.sin(this.time * 2.4) * 1.15 : 0.25;
      const tipX = rightArmX + Math.sin(clubAng) * 15;
      const tipY = rightArmY + Math.cos(clubAng) * 15;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rightArmX, rightArmY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(tipX - 2, tipY - 1, 4.5, 2.5);
    } else if (tutor.outfit.prop === 'stylus') {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rightArmX, rightArmY);
      ctx.lineTo(rightArmX + 4, rightArmY - 8);
      ctx.stroke();
      if (active) {
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(rightArmX + 6, rightArmY - 11 + Math.sin(this.time * 8) * 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tutor.outfit.prop === 'cup') {
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(rightArmX - 2, rightArmY - 2, 4.5, 4.5);
    } else if (tutor.outfit.prop === 'compass') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(rightArmX, rightArmY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // --- Localized Storm Cloud & Raindrops Hovering Over Struggling District ---
  IslandRenderer.prototype._drawStruggleWeatherOverlay = function (ctx, sim) {
    if (!sim || !sim.activeStruggle) return;
    const p = MirrorIsland.Simulation.PILLARS.find(function (pl) {
      return pl.id === sim.activeStruggle.pillarId;
    });
    if (!p) return;

    const gz = this.getElevation(p.gridPos.x, p.gridPos.y);
    const pos = this.isoToWorld(p.gridPos.x, p.gridPos.y, gz);
    if (!this.isVisibleWorld(pos.x, pos.y, 260)) return;

    const cx = pos.x + Math.sin(this.time * 0.9) * 14;
    const cy = pos.y - 108;

    // Animated diagonal raindrops falling onto the struggling district
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let r = 0; r < 18; r++) {
      const prog = (this.time * 1.9 + r * 0.17) % 1;
      const rx = cx - 72 + (r % 9) * 18 - prog * 14;
      const ry = cy + 16 + prog * 112;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 11);
      ctx.stroke();
    }

    // Expressive Animal Crossing-style Slate Storm Cloud Puff
    ctx.fillStyle = 'rgba(71, 85, 105, 0.88)';
    ctx.beginPath();
    ctx.arc(cx - 38, cy + 4, 24, 0, Math.PI * 2);
    ctx.arc(cx - 10, cy - 8, 30, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy - 4, 27, 0, Math.PI * 2);
    ctx.arc(cx + 46, cy + 6, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(100, 116, 139, 0.82)';
    ctx.beginPath();
    ctx.arc(cx - 12, cy - 12, 22, 0, Math.PI * 2);
    ctx.arc(cx + 18, cy - 8, 19, 0, Math.PI * 2);
    ctx.fill();

    // Occasional subtle amber lightning spark inside cloud
    if (Math.sin(this.time * 6.5) > 0.92) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + 4, cy + 8);
      ctx.lineTo(cx - 5, cy + 24);
      ctx.lineTo(cx + 3, cy + 24);
      ctx.lineTo(cx - 4, cy + 40);
      ctx.stroke();
    }
  };

  // --- Mirror Sean's Cozy Home Cabin & Bed (Open-Front Dollhouse Pavilion where he sleeps at night!) ---
  IslandRenderer.prototype._drawHomeBedCabin = function (ctx, gx, gy, sim, tod, isTuckedInBed) {
    const pos = this.isoToWorld(gx, gy, 0);
    if (!this.isVisibleWorld(pos.x, pos.y, 160)) return;
    const x = pos.x;
    const y = pos.y;
    const overallPct = sim ? sim.overallPct : 0;

    // Register tap hitbox for Home Cabin so Sean can step inside the bedroom diorama!
    const cabSp = this.worldToScreen(x, y - 16);
    this.homeBedHitbox = { x: cabSp.x, y: cabSp.y, r: Math.max(32, 46 * this.cam.zoom) };

    // Warm Cedar Cabin Deck
    this._drawIsoPad(ctx, x, y, 56, 28, '#D49A62', '#8C582B', 7);

    // Cozy Woven Rug inside cabin
    ctx.fillStyle = '#E8DFCA';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 4, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4F5B31';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Back Timber Cabin Wall (open front so you clearly see the bed & Mirror Sean sleeping!)
    ctx.fillStyle = '#A86B3D';
    ctx.fillRect(x - 36, y - 34, 72, 24);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(x - 32, y - 31, 64, 19);
    // Cozy window with moonlight / sunlight glass
    ctx.fillStyle = tod.nightFactor > 0.4 ? '#1E3A5F' : '#BAE6FD';
    ctx.fillRect(x - 24, y - 27, 16, 11);
    ctx.strokeStyle = '#7A4420';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x - 24, y - 27, 16, 11);

    // Bed Frame (Warm Oak Headboard & Footboard)
    ctx.fillStyle = '#6D4424';
    ctx.fillRect(x - 26, y - 18, 6, 18); // Headboard
    ctx.fillRect(x + 14, y - 10, 5, 13); // Footboard

    // Mattress & Plump White Pillow
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(x - 20, y - 12, 35, 13);
    ctx.fillStyle = '#F3EFE6';
    ctx.beginPath();
    ctx.roundRect(x - 19, y - 15, 11, 8, 3);
    ctx.fill();

    // If Mirror Sean is tucked in bed sleeping, draw his head resting peacefully on the pillow!
    if (isTuckedInBed) {
      this.lastSeanWorldPos = { x: x - 8, y: y - 10 };
      const sp = this.worldToScreen(x - 8, y - 14);
      this.seanHitbox = { x: sp.x, y: sp.y, r: Math.max(28, 34 * this.cam.zoom) };

      ctx.fillStyle = '#F3C69F';
      ctx.beginPath();
      ctx.arc(x - 12, y - 13, 6.8, 0, Math.PI * 2);
      ctx.fill();
      // Dark hair
      ctx.fillStyle = '#231F20';
      ctx.beginPath();
      ctx.arc(x - 14, y - 14.5, 6.6, Math.PI * 0.65, Math.PI * 1.9);
      ctx.fill();
      // Peaceful closed eyes
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 12);
      ctx.quadraticCurveTo(x - 9, y - 10.5, x - 7, y - 12);
      ctx.stroke();
    }

    // Plush Olive & Cream Quilted Blanket pulled over the bed (rises gently with breathing when sleeping!)
    const breathe = isTuckedInBed ? Math.sin(this.time * 2.2) * 1.2 : 0;
    ctx.fillStyle = '#4F5B31';
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 13 - breathe, 24, 15 + breathe, 4);
    ctx.fill();
    // Cream quilt fold trim
    ctx.fillStyle = '#F3EFE6';
    ctx.fillRect(x - 8, y - 13 - breathe, 5, 15 + breathe);

    // Nightstand & Glowing Bedside Lamp
    ctx.fillStyle = '#7A4620';
    ctx.fillRect(x + 22, y - 10, 12, 11);
    ctx.fillStyle = tod.lightsOn || isTuckedInBed ? '#FDE047' : '#F3EFE6';
    ctx.beginPath();
    ctx.moveTo(x + 28, y - 22);
    ctx.lineTo(x + 33, y - 13);
    ctx.lineTo(x + 23, y - 13);
    ctx.closePath();
    ctx.fill();

    // Pitched Cozy Cabin Roof Overhang (olive-shingle roof!)
    ctx.fillStyle = '#4F5B31';
    ctx.strokeStyle = '#333C1F';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y - 60);
    ctx.lineTo(x + 48, y - 34);
    ctx.lineTo(x - 48, y - 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small flower box when overall progress >= 30%
    if (overallPct >= 30) {
      ctx.fillStyle = '#7A4620';
      ctx.fillRect(x - 26, y - 15, 20, 4);
      ctx.fillStyle = '#FF5D8F';
      ctx.beginPath();
      ctx.arc(x - 21, y - 16, 2.5, 0, Math.PI * 2);
      ctx.arc(x - 16, y - 16, 2.5, 0, Math.PI * 2);
      ctx.arc(x - 11, y - 16, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating animated "Z z z" bubbles drifting up while Mirror Sean sleeps!
    if (isTuckedInBed) {
      ctx.font = '800 12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let z = 0; z < 3; z++) {
        const prog = (this.time * 0.45 + z * 0.33) % 1;
        const zx = x - 8 + Math.sin(prog * 5 + z) * 8 + prog * 10;
        const zy = y - 24 - prog * 44;
        ctx.fillStyle = `rgba(254, 249, 195, ${Math.sin(prog * Math.PI)})`;
        ctx.fillText(z % 2 === 0 ? 'Z' : 'z', zx, zy);
      }
    }
  };

  // 1. SOCIAL & EMOTION DISTRICT (Southwest Meadow — 3 cleanly separated sunlit village zones + botanical garden!)
  IslandRenderer.prototype._drawSocialDistrict = function (ctx, x, y, stage, tod) {
    // Clean cobblestone walkways connecting the central courtyard to Amphitheater, Café, and Botanical Garden
    if (stage >= 3) {
      for (let s = 1; s <= 4; s++) {
        this._drawCobbleStone(ctx, lerp(x + 70, x + 150, s / 5), lerp(y + 18, y + 48, s / 5), 11, 5.5, '#E8DCC2', '#C9B898');
      }
    }
    if (stage >= 4) {
      for (let s = 1; s <= 4; s++) {
        this._drawCobbleStone(ctx, lerp(x - 75, x - 155, s / 5), lerp(y - 16, y - 48, s / 5), 11, 5.5, '#E8DCC2', '#C9B898');
      }
    }

    // Stage 6+ (85%): Botanical Marigold & Lavender Garden Walk neatly to the NE (zero overlap!)
    if (stage >= 6) {
      const gx = x + 128;
      const gy = y - 82;
      this._drawIsoPad(ctx, gx, gy, 62, 31, '#58CC52', '#3EA846', 4);
      const colors = ['#9B5DE5', '#FF9F1C', '#FF5D8F', '#FFD166'];
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const fx = gx + Math.cos(ang) * 42;
        const fy = gy + Math.sin(ang) * 20;
        ctx.fillStyle = colors[k % colors.length];
        ctx.beginPath();
        ctx.arc(fx, fy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stage 4+ (55%): Multi-Row Open-Talk Stone Amphitheater cleanly to the NW (x - 210, y - 58 — zero overlap!)
    if (stage >= 4) {
      const ax = x - 210;
      const ay = y - 58;
      const ampScale = stage >= 7 ? 1.12 : 0.92;
      ctx.fillStyle = '#D6C7AF';
      ctx.beginPath();
      ctx.ellipse(ax, ay + 5, 86 * ampScale, 44 * ampScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F2E9D8';
      ctx.beginPath();
      ctx.ellipse(ax, ay, 76 * ampScale, 39 * ampScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#A9714B';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.ellipse(ax, ay, 58 * ampScale, 29 * ampScale, 0, Math.PI * 0.88, Math.PI * 2.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(ax, ay, 41 * ampScale, 20.5 * ampScale, 0, Math.PI * 0.92, Math.PI * 2.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(ax, ay, 25 * ampScale, 12.5 * ampScale, 0, Math.PI * 0.96, Math.PI * 2.04);
      ctx.stroke();
      ctx.fillStyle = '#E76F51';
      ctx.fillRect(ax - 7, ay - 8, 14, 15);
      if (stage >= 7) {
        ctx.fillStyle = '#FAF7F0';
        ctx.beginPath();
        ctx.ellipse(ax, ay - 28, 34, 15, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E76F51';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Stage 3+ (40%): Grand Outdoor Café & Espresso House cleanly to the SE (x + 195, y + 62 — zero overlap!)
    if (stage >= 3) {
      const cx = x + 195;
      const cy = y + 62;
      const cafeRx = stage >= 7 ? 94 : 72;
      const cafeRy = stage >= 7 ? 47 : 36;
      this._drawIsoPad(ctx, cx, cy, cafeRx, cafeRy, '#E8B898', '#BC7B56', 7);
      const umbrellas =
        stage >= 7
          ? [
              { dx: -44, dy: -6, c1: '#E76F51', c2: '#FAF7F0' },
              { dx: -10, dy: 16, c1: '#2A9D8F', c2: '#FAF7F0' },
              { dx: 30, dy: -4, c1: '#F59E0B', c2: '#FAF7F0' },
              { dx: 46, dy: 16, c1: '#7C3AED', c2: '#FAF7F0' }
            ]
          : [
              { dx: -26, dy: -6, c1: '#E76F51', c2: '#FAF7F0' },
              { dx: 22, dy: 6, c1: '#2A9D8F', c2: '#FAF7F0' }
            ];
      umbrellas.forEach(function (u) {
        ctx.strokeStyle = '#5C3A21';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx + u.dx, cy + u.dy + 4);
        ctx.lineTo(cx + u.dx, cy + u.dy - 26);
        ctx.stroke();
        ctx.fillStyle = u.c1;
        ctx.beginPath();
        ctx.ellipse(cx + u.dx, cy + u.dy - 26, 18, 9.5, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = u.c2;
        ctx.beginPath();
        ctx.ellipse(cx + u.dx, cy + u.dy - 26, 7.5, 9.5, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#7A4620';
      ctx.fillRect(cx - 22, cy - 34, 42, 20);
      ctx.fillStyle = '#E76F51';
      ctx.beginPath();
      ctx.moveTo(cx - 1, cy - 54);
      ctx.lineTo(cx + 28, cy - 33);
      ctx.lineTo(cx - 30, cy - 33);
      ctx.closePath();
      ctx.fill();
    }

    // Main Terracotta Courtyard Pad (clean central square, rx = 96 max so it never clips neighbors!)
    const padRx = stage >= 6 ? 96 : stage >= 2 ? 78 : 56;
    const padRy = stage >= 6 ? 48 : stage >= 2 ? 39 : 28;
    this._drawIsoPad(ctx, x, y, padRx, padRy, '#E29578', '#B86B4E', 8);
    this._drawIsoPad(ctx, x, y - 1, padRx - 9, padRy - 4.5, '#F2B89A', '#D68B6B', 2);

    // Starter cedar bench (always visible Day 0)
    ctx.fillStyle = '#9C5E35';
    ctx.fillRect(x - 18, y - 14, 28, 7);
    ctx.fillStyle = '#C47E4E';
    ctx.fillRect(x - 18, y - 19, 28, 5);

    // Stage 1+ (10%): Vibrant Marigold & Cosmos Flower Beds
    if (stage >= 1) {
      const beds = [
        { dx: -48, dy: -4, cols: ['#FF9F1C', '#FF5D8F', '#FFD166'] },
        { dx: 46, dy: 4, cols: ['#9B5DE5', '#FF87AB', '#FFBF69'] }
      ];
      beds.forEach(function (b) {
        ctx.fillStyle = '#7C4B2C';
        ctx.beginPath();
        ctx.ellipse(x + b.dx, y + b.dy + 4, 20, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3DA34B';
        ctx.beginPath();
        ctx.ellipse(x + b.dx, y + b.dy, 17, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = b.cols[k % b.cols.length];
          ctx.beginPath();
          ctx.arc(x + b.dx - 10 + k * 4, y + b.dy - 1 + (k % 2) * 2.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // Stage 2+ (25%): Grand Cedar Pergola Arch & Conversation Benches
    if (stage >= 2) {
      ctx.fillStyle = '#B56F40';
      ctx.fillRect(x + 14, y + 8, 28, 7);
      ctx.strokeStyle = '#8C4E27';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 38, y - 14);
      ctx.lineTo(x - 38, y - 52);
      ctx.quadraticCurveTo(x, y - 68, x + 38, y - 52);
      ctx.lineTo(x + 38, y - 14);
      ctx.stroke();
    }

    // Stage 5+ (70%): Warm Lantern Promenade Posts
    if (stage >= 5) {
      const posts = [
        { dx: -82, dy: 18 },
        { dx: 82, dy: -18 },
        { dx: 0, dy: -56 },
        { dx: 64, dy: 42 }
      ];
      posts.forEach(function (pt) {
        ctx.strokeStyle = '#5C3A21';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x + pt.dx, y + pt.dy);
        ctx.lineTo(x + pt.dx, y + pt.dy - 32);
        ctx.stroke();
        ctx.fillStyle = tod.lightsOn ? '#FFE066' : '#F4A261';
        ctx.beginPath();
        ctx.arc(x + pt.dx, y + pt.dy - 33, 5.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Stage 6+ (85%): Grand Two-Tier Bubbling Stone Fountain
    if (stage >= 6) {
      ctx.fillStyle = '#D9CFC1';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#48CAE4';
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 21, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF7F0';
      ctx.beginPath();
      ctx.ellipse(x, y - 12, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const jet = 16 + Math.sin(this.time * 7) * 3.5;
      ctx.strokeStyle = '#CAF0F8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x, y - 14 - jet);
      ctx.stroke();
    }

    // Stage 7 (100%): Crisscrossing Festival Bunting Across the Whole Piazza!
    if (stage >= 7) {
      const colors = ['#FF9F1C', '#E76F51', '#FFD166', '#2A9D8F', '#FF5D8F'];
      for (let f = 0; f < 13; f++) {
        const u = f / 12;
        const bx = lerp(x - 120, x + 120, u);
        const by = lerp(y - 24, y - 62, u) + Math.sin(u * Math.PI) * 20;
        ctx.fillStyle = colors[f % colors.length];
        ctx.beginPath();
        ctx.moveTo(bx - 6, by);
        ctx.lineTo(bx + 6, by);
        ctx.lineTo(bx, by + 11);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  // 2. HEALTH & HYROX DISTRICT (Northwest Quadrant — Cleanly Separated Olympic Track, Bleachers, Infield, Sauna & Erg Hall!)
  IslandRenderer.prototype._drawHealthDistrict = function (ctx, x, y, stage, tod, squattingHere) {
    // Stage 5+ (70%): Clean 400m Terracotta Olympic Running Track circling the infield (zero clipping!)
    if (stage >= 5) {
      const trRx = stage >= 7 ? 285 : 235;
      const trRy = stage >= 7 ? 145 : 120;
      ctx.strokeStyle = '#D95D39';
      ctx.lineWidth = stage >= 7 ? 32 : 26;
      ctx.beginPath();
      ctx.ellipse(x, y, trRx, trRy, -0.05, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.ellipse(x, y, trRx - 7, trRy - 3.5, -0.05, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, trRx + 7, trRy + 3.5, -0.05, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stage 7 (100%): Tiered Stadium Grandstand Bleachers cleanly OUTSIDE north curve (y - 186)!
      if (stage >= 7) {
        const bx = x - 10;
        const by = y - 186;
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx - 88, by - 30, 176, 30);
        for (let row = 0; row < 4; row++) {
          ctx.fillStyle = row % 2 === 0 ? '#E2E8F0' : '#CBD5E1';
          ctx.fillRect(bx - 84, by - 26 + row * 7, 168, 4);
        }
        ctx.fillStyle = '#C83E4D';
        ctx.fillRect(bx - 92, by - 38, 184, 9);
      }
    }

    // Stage 6+ (85%): Cedar Sauna Cabin & Cold-Plunge Spa cleanly OUTSIDE SW track curve (x - 245, y + 135)!
    if (stage >= 6) {
      const rx = x - 245;
      const ry = y + 135;
      this._drawIsoPad(ctx, rx, ry, 72, 36, '#C88D55', '#8C582B', 7);
      ctx.fillStyle = '#9C5E35';
      ctx.fillRect(rx - 42, ry - 36, 40, 28);
      ctx.fillStyle = '#6D4424';
      ctx.beginPath();
      ctx.moveTo(rx - 22, ry - 52);
      ctx.lineTo(rx + 4, ry - 35);
      ctx.lineTo(rx - 48, ry - 35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(rx - 28, ry - 26, 12, 12);
      ctx.fillStyle = '#7A4620';
      ctx.beginPath();
      ctx.ellipse(rx + 18, ry - 2, 17, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(rx + 18, ry - 4, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main Athletic Turf Infield (fits neatly INSIDE track with clean green grass ring all around!)
    const turfRx = stage >= 7 ? 156 : stage >= 3 ? 120 : stage >= 1 ? 82 : 56;
    const turfRy = stage >= 7 ? 78 : stage >= 3 ? 60 : stage >= 1 ? 41 : 28;
    this._drawIsoPad(ctx, x, y, turfRx, turfRy, '#2DC653', '#1E8E3E', 8);

    // Crisp White Hyrox Sled Lanes
    if (stage >= 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - turfRx * 0.65, y - 4);
      ctx.lineTo(x + turfRx * 0.25, y - turfRy * 0.72);
      ctx.moveTo(x - turfRx * 0.28, y + turfRy * 0.35);
      ctx.lineTo(x + turfRx * 0.62, y - turfRy * 0.35);
      ctx.stroke();
    }

    // ALWAYS VISIBLE FROM DAY 0: Sean's Real-Life 4-Post Power / Squat Rack on the LEFT side of the turf!
    const sqx = stage >= 3 ? x - 72 : x - 22;
    const sqy = y + 2;
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(sqx, sqy - 16);
    ctx.lineTo(sqx + 32, sqy);
    ctx.lineTo(sqx, sqy + 16);
    ctx.lineTo(sqx - 32, sqy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(sqx - 16, sqy - 4);
    ctx.lineTo(sqx - 16, sqy - 38);
    ctx.moveTo(sqx + 2, sqy - 12);
    ctx.lineTo(sqx + 2, sqy - 46);
    ctx.moveTo(sqx - 2, sqy + 6);
    ctx.lineTo(sqx - 2, sqy - 28);
    ctx.moveTo(sqx + 16, sqy - 2);
    ctx.lineTo(sqx + 16, sqy - 36);
    ctx.moveTo(sqx - 16, sqy - 38);
    ctx.lineTo(sqx + 2, sqy - 46);
    ctx.lineTo(sqx + 16, sqy - 36);
    ctx.lineTo(sqx - 2, sqy - 28);
    ctx.closePath();
    ctx.stroke();
    // Hide static racked barbell while Mirror Sean is physically squatting it off the J-cups!
    if (!squattingHere) {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sqx - 22, sqy - 14);
      ctx.lineTo(sqx + 20, sqy - 32);
      ctx.stroke();
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.arc(sqx - 20, sqy - 15, 5.2, 0, Math.PI * 2);
      ctx.arc(sqx + 18, sqy - 31, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(sqx - 24, sqy - 13, 4.2, 0, Math.PI * 2);
      ctx.arc(sqx + 22, sqy - 33, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stage 2+ (25%): Dedicated Pull-Up Rig cleanly on the RIGHT side of turf (x + 76)!
    if (stage >= 2) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x + 68, y - 6);
      ctx.lineTo(x + 68, y - 48);
      ctx.moveTo(x + 94, y + 6);
      ctx.lineTo(x + 94, y - 36);
      ctx.moveTo(x + 68, y - 45);
      ctx.lineTo(x + 94, y - 33);
      ctx.stroke();
    }

    // Stage 3+ (40%): Dual Red Hyrox Push Sleds spaced cleanly along the center-front sled lanes
    if (stage >= 3) {
      const sleds = [
        { dx: 12, dy: -6 },
        { dx: -8, dy: 28 }
      ];
      sleds.forEach(function (sl) {
        ctx.fillStyle = '#E63946';
        ctx.fillRect(x + sl.dx, y + sl.dy, 20, 10);
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(x + sl.dx + 2, y + sl.dy);
        ctx.lineTo(x + sl.dx + 2, y + sl.dy - 17);
        ctx.moveTo(x + sl.dx + 17, y + sl.dy);
        ctx.lineTo(x + sl.dx + 17, y + sl.dy - 17);
        ctx.stroke();
      });
    }

    // Stage 4+ (55%): Covered Ergometer & Conditioning Hall cleanly OUTSIDE SE track curve (x + 245, y + 128)!
    if (stage >= 4) {
      const ex = x + 245;
      const ey = y + 128;
      const hallRx = stage >= 7 ? 78 : 62;
      const hallRy = stage >= 7 ? 39 : 31;
      this._drawIsoPad(ctx, ex, ey, hallRx, hallRy, '#CBD5E1', '#64748B', 7);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      for (let r = -1; r <= 1; r++) {
        ctx.beginPath();
        ctx.moveTo(ex - 24 + r * 17, ey + 2 + r * 7);
        ctx.lineTo(ex - 2 + r * 17, ey - 9 + r * 7);
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(ex - 2 + r * 17, ey - 11 + r * 7, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(ex, ey - 64);
      ctx.lineTo(ex + hallRx * 0.85, ey - 34);
      ctx.lineTo(ex, ey - 14);
      ctx.lineTo(ex - hallRx * 0.85, ey - 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#E63946';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Stage 7 (100%): Towering HYROX Championship Finisher Arch & 4 Stadium Floodlights OUTSIDE track!
    if (stage >= 7) {
      const towers = [
        { dx: -265, dy: -85 },
        { dx: 265, dy: -85 },
        { dx: -285, dy: 55 },
        { dx: 285, dy: 55 }
      ];
      towers.forEach(function (tw) {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + tw.dx, y + tw.dy);
        ctx.lineTo(x + tw.dx, y + tw.dy - 72);
        ctx.stroke();
        ctx.fillStyle = tod.lightsOn ? '#FEF08A' : '#E2E8F0';
        ctx.fillRect(x + tw.dx - 11, y + tw.dy - 78, 22, 8);
      });

      // HYROX Finisher Arch framing the north-center infield cleanly above the turf
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(x - 34, y - 34);
      ctx.lineTo(x - 34, y - 94);
      ctx.lineTo(x + 48, y - 108);
      ctx.lineTo(x + 48, y - 48);
      ctx.stroke();

      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.moveTo(x - 34, y - 94);
      ctx.lineTo(x + 48, y - 108);
      ctx.lineTo(x + 48, y - 90);
      ctx.lineTo(x - 34, y - 76);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FAF7F0';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HYROX FINISHER', x + 7, y - 87);
    }
  };

  // 3. GOLF DISTRICT (North Sector — Cleanly Separated Par-3 Course, Striped Range, Water Lake & Clubhouse!)
  IslandRenderer.prototype._drawGolfDistrict = function (ctx, x, y, stage, tod) {
    // Stage 5+ (70%): Signature Par-3 Fairway cleanly to the WEST (x - 215, y - 12 — zero overlap with Health!)
    if (stage >= 5) {
      const px = x - 215;
      const py = y - 12;
      ctx.fillStyle = '#219653';
      ctx.beginPath();
      ctx.ellipse(px, py, 108, 48, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4AD67D';
      ctx.beginPath();
      ctx.ellipse(px - 52, py - 14, 42, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7D994';
      ctx.beginPath();
      ctx.ellipse(px + 6, py + 12, 22, 11, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px - 52, py - 14);
      ctx.lineTo(px - 52, py - 50);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(px - 52, py - 50);
      ctx.lineTo(px - 34, py - 44);
      ctx.lineTo(px - 52, py - 38);
      ctx.closePath();
      ctx.fill();
    }

    // Stage 4+ (55%): Sparkling Water Hazard Lake & Arched Bridge cleanly to the EAST (x + 195, y + 18 — zero overlap!)
    if (stage >= 4) {
      const wx = x + 195;
      const wy = y + 18;
      ctx.fillStyle = '#2EC4D6';
      ctx.beginPath();
      ctx.ellipse(wx, wy, 72, 36, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8BE9FD';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#C88D55';
      ctx.fillRect(wx - 22, wy - 7, 44, 12);
      ctx.strokeStyle = '#7A4620';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx - 22, wy - 7);
      ctx.quadraticCurveTo(wx, wy - 18, wx + 22, wy - 7);
      ctx.stroke();
    }

    // Main Striped Driving Range Fairway (rx = 116 max — clean green grass margins to Par-3 & Lake!)
    const fwRx = stage >= 3 ? 116 : stage >= 1 ? 84 : 54;
    const fwRy = stage >= 3 ? 58 : stage >= 1 ? 42 : 27;
    this._drawIsoPad(ctx, x, y, fwRx, fwRy, '#2A9D8F', '#1F7A6E', 8);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y - fwRy + 1);
    ctx.lineTo(x + fwRx - 1, y);
    ctx.lineTo(x, y + fwRy - 1);
    ctx.lineTo(x - fwRx + 1, y);
    ctx.closePath();
    ctx.clip();
    for (let s = -8; s <= 8; s++) {
      if (s % 2 === 0) {
        ctx.fillStyle = 'rgba(138, 245, 162, 0.36)';
        ctx.fillRect(x + s * 16 - 8, y - fwRy - 10, 16, fwRy * 2 + 20);
      }
    }
    ctx.restore();

    // Starter Tee Mat, Yellow Ball Basket & Red Flagstick
    ctx.fillStyle = '#1B4332';
    ctx.fillRect(x - 32, y + 4, 16, 8);
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(x - 38, y + 6, 5.5, 0, Math.PI * 2);
    ctx.fill();

    const flutter = Math.sin(this.time * 4.5) * 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 34, y - 10);
    ctx.lineTo(x + 34, y - 48);
    ctx.stroke();
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.moveTo(x + 34, y - 48);
    ctx.lineTo(x + 52, y - 43 + flutter);
    ctx.lineTo(x + 34, y - 36);
    ctx.closePath();
    ctx.fill();

    // Stage 2+ (25%): Covered Driving Range Tee Shelter along SW edge
    if (stage >= 2) {
      const bayW = stage >= 7 ? 64 : 46;
      ctx.fillStyle = '#3B4523';
      ctx.fillRect(x - 86, y + 6, bayW, 16);
      ctx.fillStyle = '#FAF7F0';
      ctx.beginPath();
      ctx.moveTo(x - 92, y - 20);
      ctx.lineTo(x - 86 + bayW + 8, y - 30);
      ctx.lineTo(x - 86 + bayW + 12, y - 14);
      ctx.lineTo(x - 88, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2A9D8F';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Stage 3+ (40%): Sand Bunker & Yellow Sub-90 Flagstick
    if (stage >= 3) {
      ctx.fillStyle = '#F7D994';
      ctx.strokeStyle = '#D9B166';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x + 42, y + 20, 24, 12, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 18);
      ctx.lineTo(x - 4, y - 54);
      ctx.stroke();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 54);
      ctx.lineTo(x + 14, y - 49 - flutter);
      ctx.lineTo(x - 4, y - 42);
      ctx.closePath();
      ctx.fill();
    }

    // Stage 6+ (85%): Two-Story Emerald-Roofed Golf Clubhouse cleanly to the NE (x + 125, y - 92 — zero overlap!)
    if (stage >= 6) {
      const chx = x + 125;
      const chy = y - 92;
      this._drawIsoPad(ctx, chx, chy + 10, 68, 32, '#E8DFCA', '#B5A68C', 6);
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(chx - 44, chy - 42, 88, 44);
      ctx.fillStyle = '#2B8A6E';
      ctx.beginPath();
      ctx.moveTo(chx, chy - 76);
      ctx.lineTo(chx + 58, chy - 40);
      ctx.lineTo(chx - 58, chy - 40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F3EFE6';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#90E0EF';
      ctx.fillRect(chx - 32, chy - 32, 14, 12);
      ctx.fillRect(chx - 7, chy - 32, 14, 12);
      ctx.fillRect(chx + 18, chy - 32, 14, 12);
      ctx.fillStyle = '#7A4620';
      ctx.fillRect(chx - 9, chy - 16, 18, 18);
    }

    // Stage 7 (100%): SUB-85 Championship Leaderboard cleanly to the NW (x - 54, y - 82)!
    if (stage >= 7) {
      ctx.fillStyle = '#3B4523';
      ctx.fillRect(x - 82, y - 96, 56, 26);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(x - 82, y - 96, 56, 26);
      ctx.fillStyle = '#FFD166';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SUB 85', x - 54, y - 79);
    }
  };

  // 4. MIND & VIETNAMESE SANCTUARY (NE Plateau — Spaciously Spread Koi Lake, Pagoda, Two Hội An Houses & Bamboo Grove!)
  IslandRenderer.prototype._drawMindDistrict = function (ctx, x, y, stage, tod) {
    // Stage 3+ (40%): Expansive Koi & Lotus Reflecting Lake cleanly on the WEST lawn (x - 195, y + 34)
    if (stage >= 3) {
      const kx = x - 195;
      const ky = y + 34;
      ctx.fillStyle = '#A8A29E';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 88, 44, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tod.nightFactor > 0.5 ? '#164E63' : '#22B8CF';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 80, 39, -0.06, 0, Math.PI * 2);
      ctx.fill();
      const koiX = kx + Math.cos(this.time * 1.1) * 32;
      const koiY = ky + Math.sin(this.time * 1.1) * 14;
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.ellipse(koiX, koiY, 6.5, 3, this.time * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF758F';
      ctx.beginPath();
      ctx.arc(kx - 28, ky - 8, 6.5, 0, Math.PI * 2);
      ctx.arc(kx + 32, ky + 10, 6, 0, Math.PI * 2);
      ctx.arc(kx + 8, ky - 16, 5.5, 0, Math.PI * 2);
      ctx.fill();
      if (stage >= 6) {
        ctx.strokeStyle = '#C44536';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(kx - 44, ky + 4);
        ctx.quadraticCurveTo(kx, ky - 24, kx + 44, ky + 4);
        ctx.stroke();
        ctx.strokeStyle = '#FFD166';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(kx - 44, ky - 2);
        ctx.quadraticCurveTo(kx, ky - 30, kx + 44, ky - 2);
        ctx.stroke();
      }
    }

    // Stage 4+ (55%): Hội An-Inspired Warm Ochre Tea Houses cleanly spaced on the EAST lawn!
    if (stage >= 4) {
      const houses =
        stage >= 7
          ? [
              { hx: x + 195, hy: y + 36, sc: 1.05 },
              { hx: x + 155, hy: y - 74, sc: 0.92 }
            ]
          : [{ hx: x + 185, hy: y + 32, sc: 1.0 }];

      houses.forEach(function (h) {
        const hx = h.hx;
        const hy = h.hy;
        const s = h.sc;
        this._drawIsoPad(ctx, hx, hy, 56 * s, 28 * s, '#D9A76A', '#9A6B38', 7);
        ctx.fillStyle = '#F4C44E';
        ctx.fillRect(hx - 28 * s, hy - 36 * s, 56 * s, 34 * s);
        ctx.fillStyle = '#5C3A21';
        ctx.fillRect(hx - 9 * s, hy - 22 * s, 18 * s, 20 * s);
        ctx.fillStyle = '#B83B2E';
        ctx.beginPath();
        ctx.moveTo(hx, hy - 62 * s);
        ctx.lineTo(hx + 40 * s, hy - 34 * s);
        ctx.lineTo(hx - 40 * s, hy - 34 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = tod.lightsOn ? '#FF4D4D' : '#D62828';
        ctx.beginPath();
        ctx.ellipse(hx - 18 * s, hy - 22 * s, 4.5, 6, 0, 0, Math.PI * 2);
        ctx.ellipse(hx + 18 * s, hy - 22 * s, 4.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }, this);
    }

    // Stage 6+ (85%): Swaying Bamboo Forest framing the Northern Rim cleanly behind the Pagoda!
    if (stage >= 6) {
      for (let b = 0; b < 13; b++) {
        const bx = x - 165 + b * 22;
        const by = y - 102 + (b % 3) * 8;
        const sw = Math.sin(this.time * 2.2 + b) * 3.5;
        ctx.strokeStyle = b % 2 === 0 ? '#38B000' : '#2D9C48';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + sw, by - 50);
        ctx.stroke();
      }
    }

    // Main Reading & Vietnamese Cedar Gazebo Deck (clean center, rx = 78 max!)
    const deckRx = stage >= 6 ? 78 : 64;
    const deckRy = stage >= 6 ? 39 : 32;
    this._drawIsoPad(ctx, x, y, deckRx, deckRy, '#C88D55', '#8C582B', 9);

    // Study Desk & Open Book (Day 0)
    ctx.fillStyle = '#7A4620';
    ctx.fillRect(x - 14, y - 12, 28, 12);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(x - 7, y - 14, 14, 7);

    // Cedar Gazebo Pillars
    const pSpan = stage >= 6 ? 46 : 34;
    const posts = [
      { dx: -pSpan, dy: -2 },
      { dx: pSpan, dy: -2 },
      { dx: 0, dy: -22 },
      { dx: 0, dy: 18 }
    ];
    ctx.strokeStyle = '#7A4420';
    ctx.lineWidth = 4.5;
    for (let i = 0; i < posts.length; i++) {
      ctx.beginPath();
      ctx.moveTo(x + posts[i].dx, y + posts[i].dy);
      ctx.lineTo(x + posts[i].dx, y + posts[i].dy - 42);
      ctx.stroke();
    }

    // Stage 2+ (25%): Packed Colorful Bookshelves & Ceramic Tea Set
    if (stage >= 2) {
      ctx.fillStyle = '#6B3B1A';
      ctx.fillRect(x - 34, y - 32, 18, 26);
      const spines = ['#E63946', '#F4A261', '#2A9D8F', '#FFD166', '#457B9D'];
      for (let b = 0; b < 5; b++) {
        ctx.fillStyle = spines[b];
        ctx.fillRect(x - 31 + b * 3, y - 28, 2.2, 7);
        ctx.fillRect(x - 31 + b * 3, y - 18, 2.2, 7);
      }
      ctx.fillStyle = '#E0FBFC';
      ctx.beginPath();
      ctx.arc(x + 20, y - 4, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lower Crimson Pagoda Roof
    const rW = stage >= 6 ? 70 : 54;
    ctx.fillStyle = stage >= 1 ? '#C44536' : '#B88352';
    ctx.strokeStyle = '#7C261D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 76);
    ctx.lineTo(x + rW, y - 40);
    ctx.lineTo(x, y - 20);
    ctx.lineTo(x - rW, y - 40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x - rW, y - 40);
    ctx.lineTo(x, y - 76);
    ctx.lineTo(x + rW, y - 40);
    ctx.stroke();

    // Stage 7 (100%): Grand Second-Tier Pagoda Crown & Golden Spire Finial!
    if (stage >= 7) {
      ctx.fillStyle = '#F4C44E';
      ctx.fillRect(x - 18, y - 92, 36, 20);
      ctx.fillStyle = '#C44536';
      ctx.beginPath();
      ctx.moveTo(x, y - 120);
      ctx.lineTo(x + 42, y - 90);
      ctx.lineTo(x, y - 76);
      ctx.lineTo(x - 42, y - 90);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Golden spire
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.moveTo(x, y - 144);
      ctx.lineTo(x + 6, y - 118);
      ctx.lineTo(x - 6, y - 118);
      ctx.closePath();
      ctx.fill();
    }

    // Stage 5+ (70%): Glowing Red & Gold Vietnamese Silk Lantern Alley across the plateau!
    if (stage >= 5) {
      const lanterns = [
        { dx: -48, dy: -36 },
        { dx: 48, dy: -36 },
        { dx: 0, dy: -22 },
        { dx: -82, dy: 12 },
        { dx: 82, dy: 8 },
        { dx: -115, dy: -16 },
        { dx: 112, dy: -24 }
      ];
      const swing = Math.sin(this.time * 2.4) * 2;
      lanterns.forEach(function (lp) {
        const lx = x + lp.dx + swing;
        const ly = y + lp.dy + 8;
        ctx.fillStyle = tod.lightsOn ? '#FF4D4D' : '#D62828';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5.5, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFD166';
        ctx.fillRect(lx - 3.2, ly - 8, 6.4, 2.2);
        ctx.fillRect(lx - 3.2, ly + 6, 6.4, 2.2);
      });
    }
  };

  // 5. SELF-EXPRESSION / AI & ART CAMPUS (East Meadow — 4 Cleanly Separated Creative Wings Linked by Walkways!)
  IslandRenderer.prototype._drawExpressionDistrict = function (ctx, x, y, stage, tod, codingHere, isStruggling) {
    // Clean cobblestone campus walkways linking the 4 separate wings
    if (stage >= 3) {
      for (let s = 1; s <= 4; s++) {
        this._drawCobbleStone(ctx, lerp(x - 68, x - 148, s / 5), lerp(y + 18, y + 54, s / 5), 10, 5, '#E8DCC2', '#C9B898');
      }
    }
    if (stage >= 4) {
      for (let s = 1; s <= 4; s++) {
        this._drawCobbleStone(ctx, lerp(x + 74, x + 150, s / 5), lerp(y - 4, y - 16, s / 5), 10, 5, '#E8DCC2', '#C9B898');
      }
    }

    // Stage 3+ (40%): Outdoor Sculpture Garden & Colorful Mural Pavilion cleanly to the SW (x - 190, y + 72)
    if (stage >= 3) {
      const mx = x - 190;
      const my = y + 72;
      this._drawIsoPad(ctx, mx, my, 76, 38, '#F1EAD8', '#C2B49A', 7);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(mx - 44, my - 44, 66, 34);
      ctx.fillStyle = '#FF5D8F';
      ctx.fillRect(mx - 41, my - 41, 22, 16);
      ctx.fillStyle = '#06B6D4';
      ctx.fillRect(mx - 19, my - 34, 26, 20);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(mx - 24, my - 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7C3AED';
      ctx.beginPath();
      ctx.moveTo(mx + 34, my - 34);
      ctx.lineTo(mx + 48, my - 2);
      ctx.lineTo(mx + 20, my - 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(mx + 34, my - 38, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stage 4+ (55%): Glass AI Innovation Dome & Holographic Lab cleanly to the EAST (x + 210, y - 18)
    if (stage >= 4) {
      const lx = x + 210;
      const ly = y - 18;
      const labScale = stage >= 7 ? 1.15 : 0.96;
      this._drawIsoPad(ctx, lx, ly, 80 * labScale, 40 * labScale, '#334155', '#1E293B', 9);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.fillRect(lx - 44 * labScale, ly - 52 * labScale, 88 * labScale, 44 * labScale);
      ctx.strokeRect(lx - 44 * labScale, ly - 52 * labScale, 88 * labScale, 44 * labScale);
      if (stage >= 7) {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.26)';
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(lx, ly - 52 * labScale, 44 * labScale, 26 * labScale, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const floatY = Math.sin(this.time * 3) * 3.5;
      ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.fillRect(lx - 28 * labScale, ly - 84 * labScale + floatY, 56 * labScale, 25 * labScale);
      ctx.strokeRect(lx - 28 * labScale, ly - 84 * labScale + floatY, 56 * labScale, 25 * labScale);
      ctx.beginPath();
      ctx.moveTo(lx - 20 * labScale, ly - 70 * labScale + floatY);
      ctx.lineTo(lx - 8 * labScale, ly - 78 * labScale + floatY);
      ctx.lineTo(lx + 6 * labScale, ly - 64 * labScale + floatY);
      ctx.lineTo(lx + 20 * labScale, ly - 74 * labScale + floatY);
      ctx.stroke();

      if (stage >= 5) {
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(lx + 32 * labScale, ly - 52 * labScale);
        ctx.lineTo(lx + 32 * labScale, ly - 112 * labScale);
        ctx.stroke();
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.arc(lx + 32 * labScale, ly - 115 * labScale, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stage 6+ (85%): Open-Air Gallery Promenade cleanly to the NW (x - 125, y - 96 — zero overlap!)
    if (stage >= 6) {
      const gx = x - 125;
      const gy = y - 96;
      this._drawIsoPad(ctx, gx, gy, 76, 32, '#FAF7F0', '#CBD5E1', 5);
      const colors = ['#7C3AED', '#F43F5E', '#06B6D4', '#F59E0B', '#2A9D8F'];
      for (let f = 0; f < 5; f++) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(gx - 56 + f * 24, gy - 26, 18, 20);
        ctx.fillStyle = colors[f];
        ctx.fillRect(gx - 54 + f * 24, gy - 24, 14, 16);
      }
    }

    // Main Creative Studio Wood Deck (rx = 80 max — clean separation from all 3 satellite wings!)
    const stRx = stage >= 6 ? 80 : 70;
    const stRy = stage >= 6 ? 40 : 35;
    this._drawIsoPad(ctx, x, y, stRx, stRy, '#E8DFCA', '#B5A68C', 8);

    // ALWAYS VISIBLE FROM DAY 0: Wooden Art Easel with Colorful Canvas!
    ctx.strokeStyle = '#8B5A2B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x - 36, y + 6);
    ctx.lineTo(x - 28, y - 26);
    ctx.lineTo(x - 20, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(x - 38, y - 28, 20, 17);
    ctx.fillStyle = '#FF6B6B';
    ctx.fillRect(x - 36, y - 26, 8, 8);
    ctx.fillStyle = '#4ECDC4';
    ctx.fillRect(x - 28, y - 23, 8, 10);
    ctx.fillStyle = '#FFE66D';
    ctx.beginPath();
    ctx.arc(x - 32, y - 16, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // ALWAYS VISIBLE FROM DAY 0: Warm-Oak Computer Desk, Glowing Monitor, Keyboard & Desk Chair!
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 12, y + 4, 10, 9);
    ctx.fillStyle = '#4F5B31';
    ctx.fillRect(x + 11, y - 2, 12, 7);
    ctx.fillStyle = '#8B5A2B';
    ctx.fillRect(x + 2, y - 8, 34, 6);
    ctx.fillRect(x + 4, y - 2, 4, 10);
    ctx.fillRect(x + 30, y - 2, 4, 10);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x + 6, y - 24, stage >= 2 ? 26 : 19, 14);
    const glitchScreen = codingHere && isStruggling && Math.sin(this.time * 12) > 0.2;
    ctx.fillStyle = glitchScreen ? '#EF4444' : '#22D3EE';
    ctx.fillRect(x + 8, y - 22, stage >= 2 ? 22 : 15, 10);
    ctx.fillStyle = '#FAF7F0';
    const scrollShift = codingHere ? Math.floor(this.time * 6) % 3 : 0;
    ctx.fillRect(x + 10, y - 20 + scrollShift, 8, 1.8);
    ctx.fillRect(x + 10, y - 17, codingHere ? 6 + (Math.floor(this.time * 9) % 8) : 12, 1.8);
    ctx.fillRect(x + 10, y - 14 - (scrollShift > 1 ? 1 : 0), 6, 1.8);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x + 10, y - 7, 14, 2.5);

    // Stage 1+ (10%): Vibrant Striped Studio Awning
    if (stage >= 1) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x - 42, y - 4);
      ctx.lineTo(x - 42, y - 44);
      ctx.moveTo(x + 40, y - 4);
      ctx.lineTo(x + 40, y - 44);
      ctx.stroke();
      const stripes = ['#7C3AED', '#FAF7F0', '#F43F5E', '#FAF7F0', '#06B6D4', '#FAF7F0', '#F59E0B'];
      for (let i = 0; i < stripes.length; i++) {
        ctx.fillStyle = stripes[i];
        ctx.beginPath();
        ctx.moveTo(x - 44 + i * 12.5, y - 44);
        ctx.lineTo(x - 31.5 + i * 12.5, y - 44);
        ctx.lineTo(x - 27.5 + i * 12.5, y - 31);
        ctx.lineTo(x - 40 + i * 12.5, y - 31);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  // 6. ADVENTURE, BACKYARD FIRE PIT & MARINA DISTRICT (South Beachfront — 3 Cleanly Separated Waterfront Zones!)
  IslandRenderer.prototype._drawAdventureDistrict = function (ctx, x, y, stage, tod) {
    // Stage 4+ (55%): Backyard Cedar Entertainment Deck & Hammock cleanly to the EAST (x + 225, y - 10 — zero overlap!)
    if (stage >= 4) {
      const dx = x + 225;
      const dy = y - 10;
      const dRx = stage >= 7 ? 94 : 76;
      const dRy = stage >= 7 ? 47 : 38;
      this._drawIsoPad(ctx, dx, dy, dRx, dRy, '#C88D55', '#8C582B', 8);
      ctx.strokeStyle = '#5C3A21';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(dx - 38, dy - 8);
      ctx.lineTo(dx - 38, dy - 38);
      ctx.moveTo(dx + 20, dy + 6);
      ctx.lineTo(dx + 20, dy - 26);
      ctx.stroke();
      ctx.strokeStyle = '#E76F51';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(dx - 38, dy - 32);
      ctx.quadraticCurveTo(dx - 8, dy - 10, dx + 20, dy - 20);
      ctx.stroke();
      if (stage >= 7) {
        ctx.strokeStyle = '#7A4620';
        ctx.lineWidth = 4;
        ctx.strokeRect(dx + 22, dy - 40, 42, 24);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.fillRect(dx + 22, dy - 40, 42, 10);
      }
    }

    // Stage 6+ (85%): Beachfront Tiki Lounge & Surf Cabana cleanly to the WEST (x - 215, y + 6 — zero overlap!)
    if (stage >= 6) {
      const tx = x - 215;
      const ty = y + 6;
      this._drawIsoPad(ctx, tx, ty, 78, 39, '#E6C280', '#B88E4A', 7);
      ctx.fillStyle = '#8C582B';
      ctx.fillRect(tx - 34, ty - 18, 68, 18);
      ctx.fillStyle = '#EAB308';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 72);
      ctx.lineTo(tx + 58, ty - 34);
      ctx.lineTo(tx - 58, ty - 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#06B6D4';
      ctx.beginPath();
      ctx.ellipse(tx - 46, ty - 10, 5, 18, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF5D8F';
      ctx.beginPath();
      ctx.ellipse(tx - 36, ty - 8, 5, 18, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main Flagstone Fire Pit Patio (rx = 104 max — generous green lawn separating it from Tiki & Deck!)
    const patRx = stage >= 7 ? 104 : stage >= 1 ? 84 : 56;
    const patRy = stage >= 7 ? 52 : stage >= 1 ? 42 : 28;
    ctx.fillStyle = '#C9B89C';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, patRx, patRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E5DAC5';
    ctx.beginPath();
    ctx.ellipse(x, y, patRx - 6, patRy - 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hand-laid River Stone Fire Pit Ring (Day 0)
    const pitR = stage >= 7 ? 24 : 18;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#78716C' : '#A8A29E';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * pitR, y + Math.sin(a) * pitR * 0.52, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#3B2F2F';
    ctx.beginPath();
    ctx.ellipse(x, y, pitR * 0.72, pitR * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated Crackling Flames
    const flameScale = 0.9 + stage * 0.13;
    const flick = Math.sin(this.time * 11) * 3;
    const flick2 = Math.cos(this.time * 14) * 2.4;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(x - 10 * flameScale, y);
    ctx.quadraticCurveTo(x - 6, y - 22 * flameScale + flick, x + flick2 * 0.5, y - 32 * flameScale + flick);
    ctx.quadraticCurveTo(x + 10, y - 20 * flameScale - flick, x + 10 * flameScale, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(x - 5.5 * flameScale, y);
    ctx.quadraticCurveTo(x, y - 18 * flameScale - flick2, x + 5.5 * flameScale, y);
    ctx.closePath();
    ctx.fill();

    // Rising Ember Sparks
    for (let e = 0; e < 5; e++) {
      const prog = (this.time * 0.9 + e * 0.2) % 1;
      const ex = x + Math.sin(prog * 8 + e * 2) * 9;
      const ey = y - 14 - prog * 44;
      ctx.fillStyle = `rgba(255, 195, 65, ${1 - prog})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stage 2+ (25%): Cozy Adirondack Chairs circling the fire (expands to 6 chairs at Stage 7!)
    if (stage >= 2) {
      const chairs =
        stage >= 7
          ? [
              [38, 4, '#4F5B31'],
              [-52, 8, '#E76F51'],
              [-32, -32, '#2A9D8F'],
              [34, -30, '#F59E0B'],
              [-14, 28, '#4F5B31'],
              [22, 26, '#E76F51']
            ]
          : [
              [32, 4, '#4F5B31'],
              [-44, 7, '#E76F51'],
              [-26, -24, '#2A9D8F']
            ];
      chairs.forEach(function (ch) {
        ctx.fillStyle = ch[2];
        ctx.fillRect(x + ch[0], y + ch[1], 15, 10);
      });
    }

    // Stage 3+ (40%): Grand Explorer's Travel Signpost Plaza cleanly NW of the fire pit (zero overlap!)
    if (stage >= 3) {
      const sx = x - 112;
      const sy = y - 74;
      ctx.strokeStyle = '#6D4424';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 8);
      ctx.lineTo(sx, sy - 44);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(sx - 2, sy - 42, 30, 8);
      ctx.fillStyle = '#2A9D8F';
      ctx.fillRect(sx - 24, sy - 30, 28, 8);
      ctx.fillStyle = '#E76F51';
      ctx.fillRect(sx - 2, sy - 20, 26, 7);
      // Stacked Vintage Trunks
      ctx.fillStyle = '#B45309';
      ctx.fillRect(sx + 10, sy - 2, 18, 12);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(sx + 12, sy - 11, 14, 9);
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(sx + 16, sy + 1, 6, 4);
    }

    // Expansive Overhead Backyard String Lights Canopy (brightens & widens to full backyard glow!)
    if (stage >= 1) {
      const span = stage >= 7 ? 96 : 64;
      const poles = [
        { x: x - span, y: y - 14 },
        { x: x + span, y: y - 12 },
        { x: x + 10, y: y - (stage >= 7 ? 56 : 40) },
        { x: x - 16, y: y + (stage >= 7 ? 42 : 26) }
      ];
      ctx.strokeStyle = '#5C3A21';
      ctx.lineWidth = 3.4;
      poles.forEach(function (pl) {
        ctx.beginPath();
        ctx.moveTo(pl.x, pl.y + 16);
        ctx.lineTo(pl.x, pl.y - 38);
        ctx.stroke();
      });

      const strands =
        stage >= 4
          ? [
              [poles[0], poles[2]],
              [poles[2], poles[1]],
              [poles[0], poles[1]],
              [poles[3], poles[1]],
              [poles[0], poles[3]]
            ]
          : [
              [poles[0], poles[2]],
              [poles[2], poles[1]]
            ];

      const bulbColors =
        stage >= 4
          ? ['#FFD166', '#FF6B6B', '#4ECDC4', '#FBBF24', '#A78BFA', '#FB923C']
          : ['#FDE68A', '#FBBF24', '#F59E0B'];

      strands.forEach(function (pair, sIdx) {
        const a = pair[0];
        const b = pair[1];
        ctx.strokeStyle = 'rgba(40, 35, 30, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 34);
        ctx.quadraticCurveTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 16, b.x, b.y - 34);
        ctx.stroke();

        const count = stage >= 7 ? 9 : 7;
        for (let k = 1; k <= count; k++) {
          const u = k / (count + 1);
          const bx = lerp(a.x, b.x, u);
          const by = lerp(a.y - 34, b.y - 34, u) + Math.sin(u * Math.PI) * 12;
          ctx.fillStyle = bulbColors[(k + sIdx) % bulbColors.length];
          ctx.beginPath();
          ctx.arc(bx, by, tod.lightsOn ? 4.2 : 3.0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  };

  // --- Autonomous Mirror Sean Character + 12 Prop-Interactive Self-Improvement Animations ---
  IslandRenderer.prototype._drawMirrorSean = function (ctx, sim) {
    const w = this.walker;
    const t = this.time;
    const activityId = !w.walking && sim ? sim.currentActivityId : null;
    const isStruggling = Boolean(
      sim && sim.activeStruggle && sim.activeStruggle.pillarId === w.stationId && !w.walking
    );

    // Resolve Mirror Sean's live world position anchored directly to the prop he is using!
    let basePos = this.isoToWorld(w.x, w.y, w.z);
    let px = basePos.x;
    let py = basePos.y;
    let facing = w.facing;
    let districtPos = null;
    let districtStage = 0;

    if (activityId && sim && w.stationId && w.stationId !== 'home_bed') {
      const pDef = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === w.stationId; });
      if (pDef) {
        const dGz = this.getElevation(pDef.gridPos.x, pDef.gridPos.y);
        districtPos = this.isoToWorld(pDef.gridPos.x, pDef.gridPos.y, dGz);
        districtStage = sim.pillars[pDef.id] ? sim.pillars[pDef.id].stage : 0;

        if (activityId === 'squat_rack') {
          px = districtPos.x - (districtStage >= 3 ? 72 : 22);
          py = districtPos.y + 4;
          facing = 1;
        } else if (activityId === 'hyrox_sled') {
          const speed = isStruggling ? 0.65 : 1.15;
          const phase = 0.5 + 0.5 * Math.sin(t * speed);
          px = districtPos.x - 32 + phase * 54;
          py = districtPos.y + 20 - phase * 24;
          facing = Math.cos(t * speed) >= 0 ? 1 : -1;
        } else if (activityId === 'track_run') {
          const runSpeed = isStruggling ? 0.55 : 0.95;
          const ang = t * runSpeed;
          const rx = districtStage >= 5 ? 285 : 74;
          const ry = districtStage >= 5 ? 145 : 38;
          px = districtPos.x + Math.cos(ang) * rx;
          py = districtPos.y + Math.sin(ang) * ry;
          facing = -Math.sin(ang) >= 0 ? 1 : -1;
        } else if (activityId === 'golf_swing') {
          px = districtPos.x - 24;
          py = districtPos.y + 6;
          facing = 1;
        } else if (activityId === 'golf_putt') {
          px = districtPos.x + 6;
          py = districtPos.y - 2;
          facing = 1;
        } else if (activityId === 'pc_coding') {
          px = districtPos.x + 17;
          py = districtPos.y + 5;
          facing = -1;
        } else if (activityId === 'art_easel') {
          px = districtPos.x - 16;
          py = districtPos.y + 7;
          facing = -1;
        } else if (activityId === 'viet_study') {
          px = districtPos.x + 2;
          py = districtPos.y + 3;
          facing = -1;
        } else if (activityId === 'tea_reading') {
          px = districtPos.x + 20;
          py = districtPos.y + 6;
          facing = -1;
        } else if (activityId === 'social_talk') {
          px = districtPos.x - 6;
          py = districtPos.y + 12;
          facing = -1;
        } else if (activityId === 'social_garden') {
          px = districtPos.x - 32;
          py = districtPos.y + 9;
          facing = -1;
        } else if (activityId === 'firepit_build') {
          px = districtPos.x - 24;
          py = districtPos.y + 7;
          facing = 1;
        } else if (activityId === 'adventure_plan') {
          px = districtPos.x + 26;
          py = districtPos.y + 10;
          facing = 1;
        }
      }
    }

    this.lastSeanWorldPos = { x: px, y: py };
    const screenPt = this.worldToScreen(px, py - 20);
    this.seanHitbox = {
      x: screenPt.x,
      y: screenPt.y,
      r: Math.max(26, 32 * this.cam.zoom)
    };

    const charScale = this.cam.zoom < 0.5 ? 1.45 : 1.15;

    // Subtle beacon ring underfoot
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.5);
    ctx.strokeStyle = isStruggling
      ? `rgba(251, 191, 36, ${0.55 + pulse * 0.4})`
      : `rgba(255, 240, 175, ${0.5 + pulse * 0.45})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, (16 + pulse * 4) * charScale, (8 + pulse * 2) * charScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ground shadow
    ctx.fillStyle = 'rgba(20, 35, 18, 0.3)';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 10 * charScale, 5 * charScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pre-character world-space moving props (e.g. Hyrox Push Sled being pushed!)
    if (activityId === 'hyrox_sled') {
      const sledX = px + facing * 17 * charScale;
      const sledY = py - facing * 4 * charScale;
      ctx.fillStyle = '#E63946';
      ctx.fillRect(sledX - 9, sledY - 6, 18, 9);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sledX - 5, sledY - 6);
      ctx.lineTo(sledX - 5, sledY - 21);
      ctx.moveTo(sledX + 5, sledY - 6);
      ctx.lineTo(sledX + 5, sledY - 21);
      ctx.stroke();
      // Turf dust puffs kicking behind heels
      for (let d = 0; d < 3; d++) {
        const dp = (t * 2.2 + d * 0.33) % 1;
        ctx.fillStyle = `rgba(235, 230, 210, ${(1 - dp) * 0.6})`;
        ctx.beginPath();
        ctx.arc(px - facing * (8 + dp * 18), py + 2 - dp * 7, 2.5 + dp * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Track dust puffs behind shoes while jogging laps
    if (activityId === 'track_run') {
      for (let d = 0; d < 3; d++) {
        const dp = (t * 2.8 + d * 0.33) % 1;
        ctx.fillStyle = `rgba(245, 200, 175, ${(1 - dp) * 0.65})`;
        ctx.beginPath();
        ctx.arc(px - facing * (6 + dp * 16), py + 2 - dp * 6, 2.2 + dp * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Compute dynamic pose variables based on active activity
    let bob = 0;
    let squatDrop = 0;
    let lean = 0;
    let stride = 0;
    let lArm = { x: -10.5, y: -12 };
    let rArm = { x: 10.5, y: -12 };

    if (w.walking) {
      bob = Math.abs(Math.sin(t * 11)) * 5;
      stride = Math.sin(t * 11) * 3.5;
      lArm = { x: -10.5, y: -12 - stride * 0.6 };
      rArm = { x: 10.5, y: -12 + stride * 0.6 };
    } else if (activityId === 'squat_rack') {
      const repSpeed = isStruggling ? 1.5 : 2.5;
      const rep = Math.pow(0.5 + 0.5 * Math.sin(t * repSpeed), 1.3);
      squatDrop = rep * 7.5;
      // Hands gripping Olympic barbell across shoulders
      lArm = { x: -12, y: -23 + squatDrop };
      rArm = { x: 12, y: -23 + squatDrop };
    } else if (activityId === 'hyrox_sled') {
      const sp = isStruggling ? 6 : 11;
      stride = Math.sin(t * sp) * 4;
      bob = Math.abs(Math.sin(t * sp)) * 2.5;
      lean = facing * 0.24;
      lArm = { x: facing * 11, y: -17 };
      rArm = { x: facing * 13, y: -15 };
    } else if (activityId === 'track_run') {
      const sp = isStruggling ? 9 : 14;
      stride = Math.sin(t * sp) * 4.5;
      bob = Math.abs(Math.sin(t * sp)) * 5.5;
      lean = facing * 0.14;
      lArm = { x: -7 - stride * 1.1, y: -13 - Math.abs(stride) * 0.5 };
      rArm = { x: 7 + stride * 1.1, y: -13 - Math.abs(stride) * 0.5 };
    } else if (activityId === 'golf_swing') {
      const cyc = (t * 0.42) % 1;
      const swingAng =
        cyc < 0.32
          ? -cyc * 3.8 // backswing
          : cyc < 0.44
          ? -1.2 + ((cyc - 0.32) / 0.12) * 2.6 // fast downswing
          : cyc < 0.72
          ? 1.4 // balanced follow-through
          : 1.4 * (1 - (cyc - 0.72) / 0.28);
      lArm = { x: -2 + swingAng * 7, y: -14 - Math.abs(swingAng) * 4.5 };
      rArm = { x: 4 + swingAng * 7, y: -14 - Math.abs(swingAng) * 4.5 };
    } else if (activityId === 'golf_putt') {
      const stroke = Math.sin(t * 2.8) * 3.5;
      lean = 0.12;
      lArm = { x: 2 + stroke, y: -11 };
      rArm = { x: 6 + stroke, y: -11 };
    } else if (activityId === 'pc_coding') {
      squatDrop = 3.5; // seated at computer desk
      if (isStruggling && Math.sin(t * 1.6) > 0.3) {
        // Scratching head in frustration at glitching AI build
        lArm = { x: -8, y: -26 + Math.sin(t * 8) * 1.5 };
        rArm = { x: 8, y: -14 };
      } else {
        // Rapid rhythmic typing on keyboard
        lArm = { x: -4, y: -14 + Math.sin(t * 18) * 2 };
        rArm = { x: 4, y: -14 + Math.cos(t * 18) * 2 };
      }
    } else if (activityId === 'art_easel') {
      // Sweeping paintbrush strokes across canvas
      lArm = { x: -10, y: -15 }; // holding palette
      rArm = { x: -10 + Math.sin(t * 5.2) * 4, y: -21 + Math.cos(t * 4.1) * 4 };
    } else if (activityId === 'viet_study') {
      squatDrop = 3.0; // seated reading & studying Vietnamese
      const pageTurn = Math.sin(t * 2.5) > 0.7 ? -3 : 0;
      lArm = { x: -5, y: -14 };
      rArm = { x: 5, y: -14 + pageTurn };
    } else if (activityId === 'tea_reading') {
      squatDrop = 2.5;
      const sip = Math.max(0, Math.sin(t * 1.6)) * 6;
      lArm = { x: -6, y: -14 };
      rArm = { x: 6, y: -15 - sip };
    } else if (activityId === 'social_talk') {
      const talk = Math.sin(t * 5.2) * 4;
      bob = Math.abs(Math.sin(t * 2.6)) * 1.4;
      lArm = { x: -11, y: -15 + talk };
      rArm = { x: 11, y: -15 - talk };
    } else if (activityId === 'social_garden') {
      lean = -0.14;
      const pour = Math.sin(t * 3) * 2;
      lArm = { x: -12, y: -13 + pour };
      rArm = { x: 8, y: -13 };
    } else if (activityId === 'firepit_build') {
      const strike = Math.pow(Math.abs(Math.sin(t * 4.4)), 2.5);
      lean = 0.14;
      lArm = { x: 8, y: -13 };
      rArm = { x: 11, y: -23 + strike * 12 };
    } else if (activityId === 'adventure_plan') {
      lArm = { x: -6, y: -15 };
      rArm = { x: 7, y: -16 + Math.sin(t * 2.5) * 1.5 };
    } else {
      bob = Math.sin(t * 3.2) * 1.4;
      const armWave = Math.sin(t * 4.5) * 2.5;
      lArm = { x: -10.5, y: -12 + armWave };
      rArm = { x: 10.5, y: -12 - armWave };
    }

    // Draw Mirror Sean Chibi Body
    ctx.save();
    ctx.translate(px, py - bob);
    ctx.scale(charScale, charScale);
    if (lean) ctx.rotate(lean);

    // Legs (bend smoothly during squat / sit)
    ctx.fillStyle = '#2B303A';
    const legH = Math.max(4, 8 - squatDrop * 0.45);
    ctx.beginPath();
    ctx.roundRect(-5, -legH + stride * 0.4, 4, legH, 2);
    ctx.roundRect(1, -legH - stride * 0.4, 4, legH, 2);
    ctx.fill();

    // Torso: Olive Jacket (#4F5B31) over Cream Tee (#F3EFE6)
    const torsoY = -21 + squatDrop;
    ctx.fillStyle = '#4F5B31';
    ctx.beginPath();
    ctx.roundRect(-7.5, torsoY, 15, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#F3EFE6';
    ctx.fillRect(-2.5, torsoY + 1, 5, 12);

    // Arms
    ctx.strokeStyle = '#4F5B31';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5, torsoY + 3);
    ctx.lineTo(lArm.x, lArm.y);
    ctx.moveTo(7.5, torsoY + 3);
    ctx.lineTo(rArm.x, rArm.y);
    ctx.stroke();

    // Head
    const headY = -28 + squatDrop;
    ctx.fillStyle = '#F3C69F';
    ctx.beginPath();
    ctx.arc(0, headY, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = '#231F20';
    ctx.beginPath();
    ctx.arc(0, headY - 2, 8.8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-4.5 * facing, headY - 4, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#1E1E24';
    const eyeOff = facing * 1.4;
    ctx.beginPath();
    ctx.arc(-2.6 + eyeOff, headY + 0.5, 1.15, 0, Math.PI * 2);
    ctx.arc(2.6 + eyeOff, headY + 0.5, 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Held Activity Props drawn directly in Mirror Sean's hands!
    if (activityId === 'squat_rack') {
      // Moving Olympic Barbell across his shoulders with Red & Blue Bumper Plates!
      const barY = torsoY - 2;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-22, barY);
      ctx.lineTo(22, barY);
      ctx.stroke();
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.arc(-19, barY, 5.2, 0, Math.PI * 2);
      ctx.arc(19, barY, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(-23, barY, 4.0, 0, Math.PI * 2);
      ctx.arc(23, barY, 4.0, 0, Math.PI * 2);
      ctx.fill();
    } else if (activityId === 'golf_swing' || activityId === 'golf_putt') {
      const cyc = (t * 0.42) % 1;
      const clubAng =
        activityId === 'golf_putt'
          ? Math.sin(t * 2.8) * 0.35
          : cyc < 0.32
          ? -cyc * 5.2
          : cyc < 0.44
          ? -1.66 + ((cyc - 0.32) / 0.12) * 3.5
          : cyc < 0.72
          ? 1.85
          : 1.85 * (1 - (cyc - 0.72) / 0.28);
      const tipX = rArm.x + Math.sin(clubAng) * 18;
      const tipY = rArm.y + Math.cos(clubAng) * 18;
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(tipX - 2, tipY - 1.5, 5, 3);
    } else if (activityId === 'art_easel') {
      // Wooden palette + colorful brush
      ctx.fillStyle = '#D9A76A';
      ctx.beginPath();
      ctx.ellipse(lArm.x - 1, lArm.y, 4.5, 3, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7A4620';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(rArm.x - 7, rArm.y - 5);
      ctx.stroke();
    } else if (activityId === 'viet_study') {
      // Open leather-bound study book
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(-6, -15 + squatDrop, 12, 6);
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -15 + squatDrop, 12, 6);
    } else if (activityId === 'tea_reading') {
      // Warm ceramic tea cup
      ctx.fillStyle = '#E0FBFC';
      ctx.fillRect(rArm.x - 2, rArm.y - 2, 4.5, 4.5);
    } else if (activityId === 'social_garden') {
      // Cute green watering can
      ctx.fillStyle = '#2A9D8F';
      ctx.fillRect(lArm.x - 5, lArm.y - 2, 7, 5);
      ctx.strokeStyle = '#2A9D8F';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lArm.x - 5, lArm.y);
      ctx.lineTo(lArm.x - 11, lArm.y - 2);
      ctx.stroke();
    } else if (activityId === 'firepit_build') {
      // Wooden builder mallet
      ctx.strokeStyle = '#8B5A2B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(rArm.x + 8, rArm.y - 6);
      ctx.stroke();
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(rArm.x + 6, rArm.y - 10, 6, 5);
    } else if (activityId === 'adventure_plan') {
      // Open parchment travel map
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-5, -17, 11, 8);
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 1;
      ctx.strokeRect(-5, -17, 11, 8);
    }

    // Blue sweat drop during Struggle or heavy workout reps!
    if (isStruggling || (activityId === 'squat_rack' && squatDrop > 5.5)) {
      const sd = (t * 2.4) % 1;
      ctx.fillStyle = `rgba(96, 165, 250, ${1 - sd * 0.6})`;
      ctx.beginPath();
      ctx.arc(9, headY - 4 + sd * 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // --- Expressive World-Space Cozy Micro-Effects per Activity! ---
    if (!w.walking && activityId && districtPos) {
      this._drawActivityMicroEffects(ctx, activityId, px, py, districtPos, isStruggling);
    }
  };

  IslandRenderer.prototype._drawActivityMicroEffects = function (ctx, activityId, px, py, dPos, isStruggling) {
    const t = this.time;

    if (activityId === 'golf_swing') {
      // Parabolic launched golf ball with crisp flight trail (slices wildly during Golf Yips struggle!)
      const cyc = (t * 0.42) % 1;
      if (cyc > 0.41 && cyc < 0.96) {
        const u = (cyc - 0.41) / 0.55;
        const targetX = isStruggling ? dPos.x + 74 : dPos.x + 34;
        const targetY = isStruggling ? dPos.y + 34 : dPos.y - 10;
        const arcH = isStruggling ? 34 : 68;
        const bx = lerp(px + 10, targetX, u) + (isStruggling ? Math.sin(u * Math.PI) * 22 : 0);
        const by = lerp(py - 4, targetY, u) - Math.sin(u * Math.PI) * arcH;

        // Translucent flight trail
        ctx.strokeStyle = isStruggling ? 'rgba(251, 191, 36, 0.55)' : 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 10, py - 4);
        ctx.quadraticCurveTo((px + 10 + targetX) * 0.5, Math.min(py, targetY) - arcH * 1.15, bx, by);
        ctx.stroke();

        // White golf ball
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (isStruggling && u < 0.25) {
          ctx.fillStyle = '#FACC15';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.fillText('!', px + 18, py - 24);
        }
      }
    } else if (activityId === 'golf_putt') {
      const cyc = (t * 0.5) % 1;
      const bx = lerp(px + 8, dPos.x + 34, cyc);
      const by = lerp(py, dPos.y - 10, cyc);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (cyc > 0.88) {
        ctx.strokeStyle = '#FFD166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(dPos.x + 34, dPos.y - 10, 10 * (cyc - 0.85) * 8, 5 * (cyc - 0.85) * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (activityId === 'pc_coding') {
      // Glowing floating code glyphs rising from the computer desk
      const glyphs = isStruggling ? ['!', '?', '×'] : ['{}', '<>', '✦'];
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.55 + i * 0.33) % 1;
        const gx = px + Math.sin(p * 6 + i) * 14;
        const gy = py - 28 - p * 36;
        ctx.fillStyle = isStruggling
          ? `rgba(248, 113, 113, ${1 - p})`
          : `rgba(56, 189, 248, ${1 - p})`;
        ctx.fillText(glyphs[i], gx, gy);
      }
    } else if (activityId === 'art_easel') {
      // Colorful paint flecks sparkling off the canvas
      const cols = ['#FF5D8F', '#4ECDC4', '#FFD166', '#A855F7'];
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.9 + i * 0.25) % 1;
        ctx.fillStyle = cols[i];
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(px - 14 + Math.cos(i * 1.7 + p * 4) * 14, py - 22 - p * 24, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (activityId === 'viet_study') {
      // Floating golden Vietnamese tone words / study glyphs
      const words = isStruggling ? ['?', '...', 'Việt?'] : ['Xin chào', 'Tiếng Việt', 'Học ✦'];
      ctx.font = '700 10.5px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.38 + i * 0.5) % 1;
        ctx.fillStyle = `rgba(254, 240, 138, ${Math.sin(p * Math.PI)})`;
        ctx.fillText(words[(Math.floor(t * 0.4) + i) % words.length], px + Math.sin(p * 4 + i) * 12, py - 34 - p * 32);
      }
    } else if (activityId === 'tea_reading') {
      // Curling white steam wisps drifting from his warm cup
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 2; s++) {
        const p = (t * 0.7 + s * 0.5) % 1;
        const sx = px + 8 + Math.sin(p * 6 + s) * 5;
        const sy = py - 22 - p * 26;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2 + p * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (activityId === 'social_talk') {
      // Warm speech / curiosity bubbles
      const icons = isStruggling ? ['...', '…'] : ['💬', '✨', '♥'];
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.48 + i * 0.5) % 1;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.fillText(icons[i % icons.length], px - 12 + i * 24, py - 36 - p * 28);
      }
      ctx.globalAlpha = 1;
    } else if (activityId === 'social_garden') {
      // Sparkling blue water droplets arching onto flowers
      ctx.fillStyle = '#38BDF8';
      for (let d = 0; d < 5; d++) {
        const p = (t * 1.8 + d * 0.2) % 1;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(px - 16 - p * 18, py - 14 + p * p * 20, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (activityId === 'firepit_build') {
      // Golden hammer sparks bursting near the stone fire pit ring!
      const hit = Math.sin(t * 4.4) > 0.7;
      if (hit) {
        for (let sp = 0; sp < 5; sp++) {
          const ang = (sp / 5) * Math.PI * 2 + t * 5;
          ctx.fillStyle = sp % 2 === 0 ? '#FDE047' : '#FB923C';
          ctx.beginPath();
          ctx.arc(px + 18 + Math.cos(ang) * 11, py - 12 + Math.sin(ang) * 8, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (activityId === 'adventure_plan') {
      // Glowing golden compass star pulsing overhead
      const r = 6 + Math.sin(t * 4) * 2;
      ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.beginPath();
      ctx.moveTo(px, py - 48 - r);
      ctx.lineTo(px + r * 0.35, py - 48);
      ctx.lineTo(px, py - 48 + r);
      ctx.lineTo(px - r * 0.35, py - 48);
      ctx.closePath();
      ctx.fill();
    }
  };

  IslandRenderer.prototype._drawAtmosphereParticles = function (ctx, tod) {
    if (tod.nightFactor < 0.6) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.14 * (1 - tod.nightFactor)})`;
      for (let i = 0; i < this.particles.clouds.length; i++) {
        const c = this.particles.clouds[i];
        if (!this.isVisibleWorld(c.x, c.y, 180)) continue;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, 85 * c.scale, 34 * c.scale, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x + 48 * c.scale, c.y + 8, 60 * c.scale, 26 * c.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(255, 196, 214, ${0.8 * (1 - tod.nightFactor)})`;
      for (let i = 0; i < this.particles.petals.length; i++) {
        const p = this.particles.petals[i];
        if (!this.isVisibleWorld(p.x, p.y, 40)) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.55, this.time + p.phase, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (tod.nightFactor > 0.2 || tod.sunsetFactor > 0.45) {
      const ffAlpha = clamp(tod.nightFactor * 1.15 + tod.sunsetFactor * 0.5, 0, 1);
      for (let i = 0; i < this.particles.fireflies.length; i++) {
        const f = this.particles.fireflies[i];
        const fx = f.wx + Math.sin(this.time * f.speed + f.phase) * 24;
        const fy = f.wy + Math.cos(this.time * f.speed * 0.8 + f.phase) * 14;
        if (!this.isVisibleWorld(fx, fy, 40)) continue;
        const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.time * 2.8 + f.phase), 2);

        const grad = ctx.createRadialGradient(fx, fy, 1, fx, fy, 13);
        grad.addColorStop(0, `rgba(255, 250, 170, ${blink * ffAlpha})`);
        grad.addColorStop(1, 'rgba(200, 255, 90, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx, fy, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  IslandRenderer.prototype._drawLightingGlows = function (ctx, sim, tod) {
    if (!sim) return;
    const glowStrength = clamp(0.18 + tod.nightFactor * 0.82 + tod.sunsetFactor * 0.45, 0.18, 1.0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const drawGlow = function (wx, wy, radius, r, g, b, alpha) {
      const grad = ctx.createRadialGradient(wx, wy, 3, wx, wy, radius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wx, wy, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    // Adventure Fire Pit + String Lights Glow
    const advP = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === 'adventure'; }).gridPos;
    const advPos = this.isoToWorld(advP.x, advP.y, 0);
    const flicker = 0.92 + Math.sin(this.time * 10) * 0.08;
    const advStage = sim.pillars.adventure.stage;
    drawGlow(advPos.x, advPos.y - 12, (85 + advStage * 18) * flicker, 255, 145, 50, 0.5 * glowStrength);
    if (advStage >= 4 && tod.lightsOn) {
      drawGlow(advPos.x + 108, advPos.y - 26, 75, 255, 195, 110, 0.34 * glowStrength);
    }

    // Mind Pavilion & Hội An Silk Lanterns Glow
    const mindP = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === 'mind'; }).gridPos;
    const mindPos = this.isoToWorld(mindP.x, mindP.y, 1.0);
    if (sim.pillars.mind.stage >= 4 || tod.lightsOn) {
      drawGlow(mindPos.x, mindPos.y - 24, 95, 255, 115, 60, 0.4 * glowStrength);
      if (sim.pillars.mind.stage >= 4) {
        drawGlow(mindPos.x + 124, mindPos.y + 8, 75, 255, 130, 70, 0.34 * glowStrength);
      }
    }

    // AI & Art Lab Neon Holo-Board Glow
    const expP = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === 'expression'; }).gridPos;
    const expPos = this.isoToWorld(expP.x, expP.y, 0);
    if (sim.pillars.expression.stage >= 2) {
      drawGlow(expPos.x + 14, expPos.y - 20, 65, 56, 189, 248, 0.32 * glowStrength);
    }
    if (sim.pillars.expression.stage >= 4) {
      drawGlow(expPos.x + 118, expPos.y - 46, 95, 120, 165, 255, 0.42 * glowStrength);
    }

    // Social Courtyard Lantern Promenade Glow
    const socP = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === 'social'; }).gridPos;
    const socPos = this.isoToWorld(socP.x, socP.y, 0);
    if (sim.pillars.social.stage >= 5 && tod.lightsOn) {
      drawGlow(socPos.x, socPos.y - 16, 105, 255, 210, 115, 0.36 * glowStrength);
    }

    // Home Cabin Bedside Lamp Warm Glow at Sunset / Evening
    const bedP = MirrorIsland.Simulation.HOME_BED_POS;
    const bedPos = this.isoToWorld(bedP.x, bedP.y, 0);
    if (tod.lightsOn || sim.isSleeping) {
      drawGlow(bedPos.x + 28, bedPos.y - 16, 62, 255, 215, 110, 0.42 * glowStrength);
    }

    // Coastal Lighthouse Beacon Glow at Stage 7 Adventure
    if (advStage >= 7 && tod.lightsOn) {
      drawGlow(104, 772, 95, 255, 235, 130, 0.48 * glowStrength);
    }

    // Health Stadium Floodlights at Stage 7
    const hltP = MirrorIsland.Simulation.PILLARS.find(function (p) { return p.id === 'health'; }).gridPos;
    const hltPos = this.isoToWorld(hltP.x, hltP.y, 0);
    if (sim.pillars.health.stage >= 7 && tod.lightsOn) {
      drawGlow(hltPos.x, hltPos.y - 45, 115, 255, 240, 195, 0.32 * glowStrength);
    }

    ctx.restore();
  };

  IslandRenderer.prototype._drawTimeOfDayGrading = function (ctx, tod) {
    if (tod.sunsetFactor > 0.02) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, `rgba(255, 138, 101, ${0.26 * tod.sunsetFactor})`);
      grad.addColorStop(0.55, `rgba(255, 198, 132, ${0.14 * tod.sunsetFactor})`);
      grad.addColorStop(1, `rgba(118, 75, 162, ${0.22 * tod.sunsetFactor})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (tod.nightFactor > 0.02) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, `rgba(17, 24, 68, ${0.42 * tod.nightFactor})`);
      grad.addColorStop(1, `rgba(26, 32, 82, ${0.34 * tod.nightFactor})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  };

  IslandRenderer.prototype._drawScreenOverlays = function (ctx, sim, tod) {
    if (!sim) return;

    const pillars = MirrorIsland.Simulation.PILLARS;
    ctx.textBaseline = 'middle';

    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      const st = sim.pillars[p.id];
      const gz = this.getElevation(p.gridPos.x, p.gridPos.y);
      const wPos = this.isoToWorld(p.gridPos.x, p.gridPos.y, gz);
      const sp = this.worldToScreen(wPos.x, wPos.y + 44);

      if (sp.x < -80 || sp.x > this.width + 80 || sp.y < 52 || sp.y > this.height - 72) continue;

      const label = `${p.icon} ${p.shortName} ${st.pct.toFixed(0)}%`;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(label).width;
      const bw = tw + 16;
      const bh = 22;
      const bx = sp.x - bw * 0.5;
      const by = sp.y - bh * 0.5;

      const isSelected = this.selectedStationId === p.id;
      ctx.fillStyle = isSelected
        ? 'rgba(79, 91, 49, 0.96)'
        : tod.nightFactor > 0.5
        ? 'rgba(30, 36, 44, 0.85)'
        : 'rgba(243, 239, 230, 0.92)';
      ctx.strokeStyle = isSelected ? '#FFFDF5' : p.accent;
      ctx.lineWidth = isSelected ? 1.8 : 1.4;

      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSelected
        ? '#FAF7F0'
        : tod.nightFactor > 0.5
        ? '#F3EFE6'
        : '#24291A';
      ctx.textAlign = 'center';
      ctx.fillText(label, sp.x, sp.y + 0.5);
    }

    // Tutor Labels (always visible for active struggle mentor, and for all tutors when zoomed in!)
    const tutors = MirrorIsland.Simulation.TUTORS;
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      const tutor = tutors[p.id];
      if (!tutor) continue;
      const isMentoring = Boolean(sim.activeStruggle && sim.activeStruggle.pillarId === p.id);
      if (!isMentoring && this.cam.zoom < 0.56) continue;

      const tx = isMentoring ? p.gridPos.x + 0.1 : p.gridPos.x + tutor.offset.x;
      const ty = isMentoring ? p.gridPos.y + 1.8 : p.gridPos.y + tutor.offset.y;
      const gz = this.getElevation(tx, ty);
      const wPos = this.isoToWorld(tx, ty, gz);
      const sp = this.worldToScreen(wPos.x, wPos.y - (isMentoring ? 88 : 56));
      if (sp.x < -100 || sp.x > this.width + 100 || sp.y < 54 || sp.y > this.height - 74) continue;

      const tLabel = isMentoring
        ? `✨ ${tutor.name} (${tutor.universe}) · Mentoring`
        : `${tutor.name} · ${tutor.universe}`;
      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(tLabel).width;
      const bw = tw + 14;
      const bh = 20;
      const bx = sp.x - bw * 0.5;
      const by = sp.y - bh * 0.5;

      ctx.fillStyle = isMentoring ? 'rgba(180, 83, 9, 0.94)' : 'rgba(250, 247, 240, 0.9)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isMentoring ? '#FFFDF5' : '#5C3A21';
      ctx.textAlign = 'center';
      ctx.fillText(tLabel, sp.x, sp.y + 0.5);
    }

    // Mirror Sean floating live activity bubble (anchored cleanly to his live animated prop position!)
    const sw = this.lastSeanWorldPos || this.isoToWorld(this.walker.x, this.walker.y, this.walker.z);
    const spSean = this.worldToScreen(sw.x, sw.y - (sim.isSleeping ? 46 : 58));
    if (spSean.x > -120 && spSean.x < this.width + 120 && spSean.y > 60 && spSean.y < this.height - 76) {
      const hasStruggle = Boolean(sim.activeStruggle && !sim.isSleeping);
      const bubbleText = this.walker.walking
        ? 'Mirror Sean · Walking'
        : sim.isSleeping
        ? '💤 Mirror Sean · Resting in bed'
        : hasStruggle
        ? `🌧️ Mirror Sean · ${sim.currentActivity}`
        : `Mirror Sean · ${sim.currentActivity}`;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(bubbleText).width;
      const bw = tw + 18;
      const bh = 23;
      const bx = spSean.x - bw * 0.5;
      const by = spSean.y - bh;

      ctx.fillStyle = hasStruggle ? 'rgba(51, 65, 85, 0.96)' : 'rgba(79, 91, 49, 0.94)';
      ctx.strokeStyle = hasStruggle ? '#FBBF24' : '#F3EFE6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = hasStruggle ? 'rgba(51, 65, 85, 0.96)' : 'rgba(79, 91, 49, 0.94)';
      ctx.beginPath();
      ctx.moveTo(spSean.x - 4.5, by + bh - 0.5);
      ctx.lineTo(spSean.x + 4.5, by + bh - 0.5);
      ctx.lineTo(spSean.x, by + bh + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FAF7F0';
      ctx.textAlign = 'center';
      ctx.fillText(bubbleText, spSean.x, by + bh * 0.5 + 0.5);
    }
  };

  MirrorIsland.Renderer = IslandRenderer;
})(window);
