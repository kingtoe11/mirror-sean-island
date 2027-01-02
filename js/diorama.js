/**
 * Mirror Sean: 370-Day Island — 7 Close-Up Cutaway Diorama Scenes
 * Renders full-viewport, vibrant Animal Crossing-style close-up interiors & micro-worlds
 * for all 6 Goal Districts + Mirror Sean's Home Cabin, complete with 4 animated activities
 * per zone, active Older-Sean Tutors, tappable interactive artifacts, and dynamic time-of-day sky.
 */
(function (global) {
  'use strict';

  const MirrorIsland = (global.MirrorIsland = global.MirrorIsland || {});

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

  function lerpRgb(a, b, t) {
    return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
  }

  function DioramaRenderer(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks || {};

    this.active = false;
    this.zoneId = null; // 'health' | 'golf' | 'mind' | 'expression' | 'social' | 'adventure' | 'home_bed'
    this.demoActivityId = null; // optional activity preview override while inside diorama
    this.simState = null;

    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.time = 0;
    this.lastTs = 0;
    this.paused = false;

    // Interactive micro-states inside dioramas
    this.lampOnOverride = null; // Home Cabin bedside lamp toggle
    this.bursts = []; // Interactive spark / water / heart bursts on tap
    this.hotspots = []; // Screen-space tappable prop & character hitboxes

    this._bindEvents();
    this.resize();
  }

  DioramaRenderer.prototype.resize = function () {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, rect.width);
    this.height = Math.max(300, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  };

  DioramaRenderer.prototype.open = function (zoneId, simState) {
    this.zoneId = zoneId;
    this.demoActivityId = null;
    this.simState = simState;
    this.active = true;
    this.bursts = [];
    this.resize();
  };

  DioramaRenderer.prototype.close = function () {
    this.active = false;
    this.zoneId = null;
    this.demoActivityId = null;
    this.hotspots = [];
  };

  DioramaRenderer.prototype.setSimulationState = function (simState) {
    this.simState = simState;
  };

  DioramaRenderer.prototype.setDemoActivity = function (activityId) {
    this.demoActivityId = activityId || null;
  };

  DioramaRenderer.prototype.setPaused = function (paused) {
    this.paused = Boolean(paused);
  };

  DioramaRenderer.prototype.spawnBurst = function (vx, vy, color, count) {
    for (let i = 0; i < (count || 14); i++) {
      const a = (i / (count || 14)) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 45 + Math.random() * 75;
      this.bursts.push({
        x: vx,
        y: vy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.4,
        color: color || '#FDE047'
      });
    }
  };

  DioramaRenderer.prototype._bindEvents = function () {
    const self = this;
    this.canvas.addEventListener('pointerup', function (e) {
      if (!self.active) return;
      const rect = self.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      let hit = null;
      let best = Infinity;
      for (let i = 0; i < self.hotspots.length; i++) {
        const h = self.hotspots[i];
        const d = Math.hypot(sx - h.sx, sy - h.sy);
        if (d <= h.sr && d < best) {
          best = d;
          hit = h;
        }
      }

      if (hit) {
        if (hit.kind === 'lamp') {
          const tod = self.simState ? self.simState.timeOfDay : { lightsOn: false };
          const cur = self.lampOnOverride !== null ? self.lampOnOverride : Boolean(tod.lightsOn || (self.simState && self.simState.isSleeping));
          self.lampOnOverride = !cur;
          self.spawnBurst(hit.vx, hit.vy - 12, '#FDE047', 12);
        } else if (hit.kind === 'firepit') {
          self.spawnBurst(hit.vx, hit.vy - 18, '#FB923C', 18);
        } else if (hit.kind === 'flowers') {
          self.spawnBurst(hit.vx, hit.vy - 10, '#38BDF8', 16);
        } else {
          self.spawnBurst(hit.vx, hit.vy - 10, '#FDE68A', 10);
        }

        if (self.callbacks.onSelectHotspot) {
          self.callbacks.onSelectHotspot(hit);
        }
      } else if (self.callbacks.onClearHotspot) {
        self.callbacks.onClearHotspot();
      }
    });
  };

  DioramaRenderer.prototype.start = function () {
    const self = this;
    function loop(ts) {
      if (!self.lastTs) self.lastTs = ts;
      const dt = Math.min(0.05, (ts - self.lastTs) / 1000);
      self.lastTs = ts;

      if (self.active) {
        if (!self.paused) {
          self.time += dt;
          for (let i = self.bursts.length - 1; i >= 0; i--) {
            const b = self.bursts[i];
            b.life += dt;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vy += 120 * dt;
            if (b.life >= b.maxLife) self.bursts.splice(i, 1);
          }
        }
        self._draw();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };

  // Virtual stage coordinate conversion (700 x 520 design frame centered cleanly on mobile & desktop)
  DioramaRenderer.prototype._getStageTransform = function () {
    const padTop = 108;
    const padBot = 92;
    const availW = this.width - 20;
    const availH = Math.max(260, this.height - padTop - padBot);
    const scale = clamp(Math.min(availW / 640, availH / 460), 0.54, 1.55);
    const ox = this.width * 0.5;
    const oy = padTop + availH * 0.54;
    return { ox: ox, oy: oy, scale: scale };
  };

  DioramaRenderer.prototype._registerHotspot = function (tf, id, kind, label, vx, vy, vr) {
    this.hotspots.push({
      id: id,
      kind: kind,
      label: label,
      vx: vx,
      vy: vy,
      sx: tf.ox + vx * tf.scale,
      sy: tf.oy + vy * tf.scale,
      sr: Math.max(28, (vr || 38) * tf.scale)
    });
  };

  DioramaRenderer.prototype._draw = function () {
    const ctx = this.ctx;
    const sim = this.simState;
    if (!sim || !this.zoneId) return;

    const tod = sim.timeOfDay;
    const tf = this._getStageTransform();
    const stage = this.zoneId === 'home_bed'
      ? Math.min(7, Math.floor(sim.overallPct / 15))
      : sim.pillars[this.zoneId]
      ? sim.pillars[this.zoneId].stage
      : 0;
    const isStruggling = Boolean(
      sim.activeStruggle && sim.activeStruggle.pillarId === this.zoneId && !sim.isSleeping
    );

    // Determine whether Mirror Sean is physically present in this cutaway diorama
    const isSeanHere = Boolean(
      this.demoActivityId || sim.currentStationId === this.zoneId
    );
    const activeActivityId = this.demoActivityId
      ? this.demoActivityId
      : sim.currentStationId === this.zoneId
      ? sim.currentActivityId
      : null;

    this.hotspots = [];

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Dynamic Vibrant Sky + Horizon Backdrop
    this._drawBackdrop(ctx, tod, isStruggling);

    // 2. Centered Cutaway Diorama World Space
    ctx.save();
    ctx.translate(tf.ox, tf.oy);
    ctx.scale(tf.scale, tf.scale);

    // Draw the selected cutaway room / terrace scene
    switch (this.zoneId) {
      case 'health':
        this._drawHealthDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'golf':
        this._drawGolfDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'mind':
        this._drawMindDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'expression':
        this._drawCreateDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'social':
        this._drawSocialDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'adventure':
        this._drawAdventureDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, isStruggling);
        break;
      case 'home_bed':
        this._drawHomeCabinDiorama(ctx, tf, stage, tod, isSeanHere, activeActivityId, sim);
        break;
    }

    // Draw Interactive Sparkle Bursts
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      const a = 1 - b.life / b.maxLife;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.2 * a + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw localized Struggle Rain inside diorama if struggling here
    if (isStruggling) {
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 24; r++) {
        const p = (this.time * 1.9 + r * 0.13) % 1;
        const rx = -280 + (r % 12) * 52 - p * 26;
        const ry = -220 + p * 420;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 16);
        ctx.stroke();
      }
    }

    // Draw subtle breathing discovery sparkle dots on interactive artifact hotspots
    for (let i = 0; i < this.hotspots.length; i++) {
      const h = this.hotspots[i];
      if (h.kind === 'tutor' || h.kind === 'mirror_sean') continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.4 + i * 1.3);
      ctx.fillStyle = `rgba(255, 250, 210, ${0.45 + pulse * 0.5})`;
      ctx.strokeStyle = 'rgba(79, 91, 49, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(h.vx, h.vy - 24, 6 + pulse * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4F5B31';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', h.vx, h.vy - 23.5);
    }

    ctx.restore();

    // 3. Evening Fireflies Overlay (Cozy ambiance)
    if (tod.nightFactor > 0.25) {
      for (let f = 0; f < 16; f++) {
        const fx = ((f * 97 + Math.sin(this.time * 0.6 + f) * 45) % this.width + this.width) % this.width;
        const fy = 120 + ((f * 61 + Math.cos(this.time * 0.8 + f) * 35) % (this.height - 220));
        const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.time * 2.6 + f), 2);
        const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 10);
        g.addColorStop(0, `rgba(254, 240, 138, ${blink * tod.nightFactor})`);
        g.addColorStop(1, 'rgba(200, 255, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Crisp Hotspot Label Hints on Screen
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (let i = 0; i < this.hotspots.length; i++) {
      const h = this.hotspots[i];
      if (!h.label) continue;
      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(h.label).width;
      const bw = tw + 14;
      const bh = 20;
      const by = h.sy + h.sr * 0.62;
      if (by > this.height - 76 || by < 78) continue;

      ctx.fillStyle =
        h.kind === 'tutor'
          ? 'rgba(180, 83, 9, 0.92)'
          : h.kind === 'mirror_sean'
          ? 'rgba(79, 91, 49, 0.95)'
          : 'rgba(250, 247, 240, 0.9)';
      ctx.strokeStyle = h.kind === 'tutor' ? '#FDE68A' : 'rgba(79, 91, 49, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(h.sx - bw * 0.5, by - bh * 0.5, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = h.kind === 'tutor' || h.kind === 'mirror_sean' ? '#FFFDF5' : '#24291A';
      ctx.fillText(h.label, h.sx, by + 0.5);
    }

    ctx.restore();
  };

  DioramaRenderer.prototype._drawBackdrop = function (ctx, tod, isStruggling) {
    const topDay = hexToRgb(isStruggling ? '#4E6B84' : '#38BDF8');
    const botDay = hexToRgb(isStruggling ? '#64748B' : '#14B8C4');
    const topSunset = hexToRgb('#F97316');
    const botSunset = hexToRgb('#7C3AED');
    const topNight = hexToRgb('#0F172A');
    const botNight = hexToRgb('#1E293B');

    let top = tod.sunsetFactor > 0.05 ? lerpRgb(topDay, topSunset, tod.sunsetFactor) : lerpRgb(topDay, topNight, tod.nightFactor);
    let bot = tod.sunsetFactor > 0.05 ? lerpRgb(botDay, botSunset, tod.sunsetFactor) : lerpRgb(botDay, botNight, tod.nightFactor);
    if (tod.nightFactor > 0.4) {
      top = lerpRgb(topDay, topNight, tod.nightFactor);
      bot = lerpRgb(botDay, botNight, tod.nightFactor);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle twinkling stars at night OR drifting sunlit clouds during day
    if (tod.nightFactor > 0.45) {
      ctx.fillStyle = `rgba(255, 253, 240, ${0.75 * tod.nightFactor})`;
      for (let s = 0; s < 32; s++) {
        const sx = (s * 83) % this.width;
        const sy = 55 + ((s * 47) % (this.height * 0.45));
        const r = 1 + (s % 2) + Math.sin(this.time * 2.5 + s) * 0.5;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.6, r), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let c = 0; c < 4; c++) {
        const cx = ((c * 240 + this.time * 12) % (this.width + 220)) - 110;
        const cy = 95 + (c % 2) * 55;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 72, 24, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 38, cy + 6, 48, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Helper: Draw a cozy elevated 2.5D cutaway platform slab
  DioramaRenderer.prototype._drawCutawayFloor = function (ctx, topColor, rimColor, soilColor, rx, ry) {
    const w = rx || 285;
    const h = ry || 145;
    // Drop shadow
    ctx.fillStyle = 'rgba(12, 32, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 56, w * 0.96, h * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick earthy diorama cutaway side wall
    ctx.fillStyle = soilColor || '#9A5F37';
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 34);
    ctx.lineTo(0, h + 34);
    ctx.lineTo(-w, 34);
    ctx.closePath();
    ctx.fill();

    // Beveled grass / wood edge lip
    ctx.fillStyle = rimColor || '#339943';
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 10);
    ctx.lineTo(0, h + 10);
    ctx.lineTo(-w, 10);
    ctx.closePath();
    ctx.fill();

    // Top diamond stage
    ctx.fillStyle = topColor || '#58CE54';
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
  };

  // Large Close-Up Chibi Character Helper (for Mirror Sean & Older-Sean Tutors inside dioramas!)
  DioramaRenderer.prototype._drawCloseUpCharacter = function (ctx, opts) {
    const x = opts.x;
    const y = opts.y;
    const sc = opts.scale || 2.15;
    const bob = opts.bob || 0;
    const squat = opts.squat || 0;
    const lean = opts.lean || 0;
    const stride = opts.stride || 0;
    const lArm = opts.lArm || { x: -11, y: -12 };
    const rArm = opts.rArm || { x: 11, y: -12 };
    const coat = opts.coat || '#4F5B31';
    const shirt = opts.shirt || '#F3EFE6';
    const hair = opts.hair || '#231F20';
    const skin = opts.skin || '#F3C69F';
    const isOlder = Boolean(opts.isOlder);
    const prop = opts.prop || null;
    const facing = opts.facing || 1;

    // Ground shadow
    ctx.fillStyle = 'rgba(18, 32, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 13 * sc, 6 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    if (opts.haloColor) {
      ctx.strokeStyle = opts.haloColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 17 * sc, 8 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y - bob);
    ctx.scale(sc, sc);
    if (lean) ctx.rotate(lean);

    const legH = Math.max(4, 8 - squat * 0.45);
    ctx.fillStyle = '#1F2937';
    ctx.beginPath();
    ctx.roundRect(-5, -legH + stride * 0.4, 4, legH, 2);
    ctx.roundRect(1, -legH - stride * 0.4, 4, legH, 2);
    ctx.fill();

    const torsoY = -21 + squat;
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(-8, torsoY, 16, 14.5, 4);
    ctx.fill();
    ctx.fillStyle = shirt;
    ctx.fillRect(-2.5, torsoY + 1, 5, 12.5);

    ctx.strokeStyle = coat;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5, torsoY + 3);
    ctx.lineTo(lArm.x, lArm.y);
    ctx.moveTo(7.5, torsoY + 3);
    ctx.lineTo(rArm.x, rArm.y);
    ctx.stroke();

    const headY = -28.5 + squat;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, headY, 8.6, 0, Math.PI * 2);
    ctx.fill();

    if (isOlder) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.beginPath();
      ctx.arc(0, headY + 1, 8.4, 0.25, Math.PI - 0.25);
      ctx.fill();
    }

    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headY - 2, 8.9, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    if (!isOlder) {
      ctx.beginPath();
      ctx.arc(-4.5 * facing, headY - 4, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes
    ctx.fillStyle = '#1E1E24';
    const eyeOff = facing * 1.4;
    ctx.beginPath();
    ctx.arc(-2.6 + eyeOff, headY + 0.5, 1.15, 0, Math.PI * 2);
    ctx.arc(2.6 + eyeOff, headY + 0.5, 1.15, 0, Math.PI * 2);
    ctx.fill();

    if (prop === 'headband') {
      ctx.fillStyle = '#E63946';
      ctx.fillRect(-8.5, headY - 5.5, 17, 2.5);
    } else if (prop === 'glasses') {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-2.6 + eyeOff, headY + 0.5, 2.6, 0, Math.PI * 2);
      ctx.arc(2.6 + eyeOff, headY + 0.5, 2.6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (prop === 'barbell') {
      const by = torsoY - 2;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-24, by);
      ctx.lineTo(24, by);
      ctx.stroke();
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.arc(-20, by, 5.5, 0, Math.PI * 2);
      ctx.arc(20, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(-24, by, 4.2, 0, Math.PI * 2);
      ctx.arc(24, by, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop === 'club') {
      const ang = opts.clubAngle || 0.25;
      const tx = rArm.x + Math.sin(ang) * 19;
      const ty = rArm.y + Math.cos(ang) * 19;
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(tx - 2, ty - 1.5, 5, 3);
    } else if (prop === 'book') {
      ctx.fillStyle = '#FAF7F0';
      ctx.fillRect(-6, -15 + squat, 12, 6.5);
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -15 + squat, 12, 6.5);
    } else if (prop === 'cup') {
      ctx.fillStyle = '#E0FBFC';
      ctx.fillRect(rArm.x - 2.5, rArm.y - 2, 5, 5);
    } else if (prop === 'brush') {
      ctx.fillStyle = '#D9A76A';
      ctx.beginPath();
      ctx.ellipse(lArm.x - 1, lArm.y, 4.5, 3, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7A4620';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(rArm.x - 8, rArm.y - 6);
      ctx.stroke();
    } else if (prop === 'watering_can') {
      ctx.fillStyle = '#2A9D8F';
      ctx.fillRect(lArm.x - 6, lArm.y - 2, 8, 5.5);
    } else if (prop === 'mallet') {
      ctx.strokeStyle = '#8B5A2B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(rArm.x + 8, rArm.y - 6);
      ctx.stroke();
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(rArm.x + 6, rArm.y - 10, 6.5, 5);
    } else if (prop === 'map') {
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-6, -17, 12, 8);
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 1;
      ctx.strokeRect(-6, -17, 12, 8);
    } else if (prop === 'stylus') {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(rArm.x, rArm.y);
      ctx.lineTo(rArm.x + 5, rArm.y - 9);
      ctx.stroke();
    }

    if (opts.sweat) {
      const sd = (this.time * 2.4) % 1;
      ctx.fillStyle = `rgba(96, 165, 250, ${1 - sd * 0.6})`;
      ctx.beginPath();
      ctx.arc(9.5, headY - 4 + sd * 9, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // =========================================================================
  // 1. HEALTH DIORAMA — Outdoor Gym, Power Squat Rack & Hyrox Sled Arena
  // =========================================================================
  DioramaRenderer.prototype._drawHealthDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#30C858', '#1F9640', '#8F5935', 290, 148);

    // Crisp White Hyrox Sled Turf Lane across the center
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-165, 36);
    ctx.lineTo(95, -90);
    ctx.moveTo(-95, 72);
    ctx.lineTo(165, -54);
    ctx.stroke();

    // Training Whiteboard (North-Center — Tappable Artifact!)
    const wbx = -18, wby = -96;
    ctx.fillStyle = '#5C3A21';
    ctx.fillRect(wbx - 42, wby - 44, 84, 50);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(wbx - 37, wby - 39, 74, 40);
    ctx.fillStyle = '#E63946';
    ctx.fillRect(wbx - 32, wby - 33, 32, 4);
    ctx.fillStyle = '#334155';
    ctx.fillRect(wbx - 32, wby - 24, 56, 3);
    ctx.fillRect(wbx - 32, wby - 16, 48, 3);
    ctx.fillRect(wbx - 32, wby - 8, 40, 3);
    this._registerHotspot(tf, 'whiteboard', 'artifact', '📋 Whiteboard', wbx, wby - 16, 42);

    // 4-Post Black Steel Power / Squat Rack (Left — Tappable Artifact!)
    const sqx = -138, sqy = -10;
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(sqx, sqy - 36);
    ctx.lineTo(sqx + 68, sqy);
    ctx.lineTo(sqx, sqy + 36);
    ctx.lineTo(sqx - 68, sqy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(sqx - 34, sqy - 8); ctx.lineTo(sqx - 34, sqy - 98);
    ctx.moveTo(sqx + 4, sqy - 26); ctx.lineTo(sqx + 4, sqy - 116);
    ctx.moveTo(sqx - 4, sqy + 12); ctx.lineTo(sqx - 4, sqy - 78);
    ctx.moveTo(sqx + 34, sqy - 6); ctx.lineTo(sqx + 34, sqy - 96);
    ctx.moveTo(sqx - 34, sqy - 98); ctx.lineTo(sqx + 4, sqy - 116);
    ctx.lineTo(sqx + 34, sqy - 96); ctx.lineTo(sqx - 4, sqy - 78);
    ctx.closePath();
    ctx.stroke();

    const squattingNow = isSeanHere && actId === 'squat_rack';
    if (!squattingNow) {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sqx - 46, sqy - 38);
      ctx.lineTo(sqx + 42, sqy - 74);
      ctx.stroke();
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.arc(sqx - 42, sqy - 40, 11, 0, Math.PI * 2);
      ctx.arc(sqx + 38, sqy - 72, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    this._registerHotspot(tf, 'squat_rack', 'artifact', '🏋️ Squat Rack', sqx, sqy - 34, 48);

    // Tall Steel Pull-Up Rig (Right-Back)
    const pux = 128, puy = -32;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pux - 28, puy + 6); ctx.lineTo(pux - 28, puy - 84);
    ctx.moveTo(pux + 28, puy + 22); ctx.lineTo(pux + 28, puy - 68);
    ctx.moveTo(pux - 28, puy - 80); ctx.lineTo(pux + 28, puy - 64);
    ctx.stroke();

    // Concept2 Rower Ergometer (Front-Right)
    const rwx = 92, rwy = 52;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(rwx - 42, rwy + 8);
    ctx.lineTo(rwx + 24, rwy - 18);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(rwx + 24, rwy - 22, 14, 0, Math.PI * 2);
    ctx.fill();

    // Cedar Cold-Plunge Tub (Stage 5+)
    if (stage >= 5) {
      ctx.fillStyle = '#7A4620';
      ctx.beginPath();
      ctx.ellipse(-182, 56, 30, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(-182, 52, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // HYROX Finisher Banner (Stage 6+)
    if (stage >= 6) {
      ctx.fillStyle = '#E63946';
      ctx.fillRect(-62, -162, 124, 24);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.strokeRect(-62, -162, 124, 24);
      ctx.fillStyle = '#FAF7F0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HYROX FINISHER', 0, -145);
    }

    // Coach Sean (Earth-07) right in the arena!
    const coachClap = Math.sin(t * 7) * 4;
    this._drawCloseUpCharacter(ctx, {
      x: 185, y: 12, scale: 2.05, isOlder: true,
      coat: '#334155', shirt: '#E63946', hair: '#94A3B8', prop: 'headband', facing: -1,
      haloColor: 'rgba(250, 204, 21, 0.7)',
      lArm: { x: -10, y: -18 + coachClap }, rArm: { x: 11, y: -19 - coachClap }
    });
    this._registerHotspot(tf, 'health', 'tutor', '✨ Coach Sean (E-07)', 185, -18, 42);

    // Mirror Sean performing whichever Health activity is active!
    if (isSeanHere) {
      if (actId === 'squat_rack') {
        const rep = Math.pow(0.5 + 0.5 * Math.sin(t * (isStruggling ? 1.5 : 2.6)), 1.3);
        const sq = rep * 8;
        this._drawCloseUpCharacter(ctx, {
          x: sqx, y: sqy + 6, scale: 2.2, squat: sq, prop: 'barbell', sweat: isStruggling || rep > 0.65,
          lArm: { x: -13, y: -23 + sq }, rArm: { x: 13, y: -23 + sq }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Back Squats', sqx, sqy - 26, 44);
      } else if (actId === 'health_pullups') {
        const pull = Math.pow(0.5 + 0.5 * Math.sin(t * (isStruggling ? 1.6 : 2.8)), 1.2) * 28;
        this._drawCloseUpCharacter(ctx, {
          x: pux, y: puy - 6 + (28 - pull), scale: 2.0, bob: 0, sweat: true,
          lArm: { x: -10, y: -32 }, rArm: { x: 10, y: -32 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Strict Pull-Ups', pux, puy - 34, 42);
      } else if (actId === 'health_rower') {
        const stroke = Math.sin(t * 3.8);
        this._drawCloseUpCharacter(ctx, {
          x: rwx - 16 + stroke * 12, y: rwy + 8, scale: 2.05, squat: 4, lean: stroke * 0.22, sweat: true,
          lArm: { x: 10 - stroke * 5, y: -13 }, rArm: { x: 12 - stroke * 5, y: -12 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · 2k Rower', rwx - 12, rwy - 20, 42);
      } else {
        // Hyrox Sled Push (or track sprint shuttle!)
        const spd = isStruggling ? 0.7 : 1.25;
        const phase = 0.5 + 0.5 * Math.sin(t * spd);
        const sx = lerp(-68, 56, phase);
        const sy = lerp(52, -10, phase);
        const dir = Math.cos(t * spd) >= 0 ? 1 : -1;
        // Moving red sled
        ctx.fillStyle = '#E63946';
        ctx.fillRect(sx + dir * 24 - 16, sy - 10, 32, 16);
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx + dir * 24 - 10, sy - 10); ctx.lineTo(sx + dir * 24 - 10, sy - 38);
        ctx.moveTo(sx + dir * 24 + 10, sy - 10); ctx.lineTo(sx + dir * 24 + 10, sy - 38);
        ctx.stroke();

        this._drawCloseUpCharacter(ctx, {
          x: sx, y: sy + 6, scale: 2.15, facing: dir, lean: dir * 0.25, stride: Math.sin(t * 11) * 4, sweat: true,
          lArm: { x: dir * 12, y: -16 }, rArm: { x: dir * 14, y: -14 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Hyrox Sled', sx, sy - 26, 44);
      }
    }
  };

  // =========================================================================
  // 2. GOLF DIORAMA — Striped Driving Range, Bunker, Putting Green & Clubhouse
  // =========================================================================
  DioramaRenderer.prototype._drawGolfDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#2A9D8F', '#1F7A6E', '#8F5935', 290, 148);

    // Crisp Two-Tone Emerald Mower Stripes
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -146); ctx.lineTo(288, 0); ctx.lineTo(0, 146); ctx.lineTo(-288, 0);
    ctx.closePath();
    ctx.clip();
    for (let i = -9; i <= 9; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(138, 245, 162, 0.34)';
        ctx.fillRect(i * 34 - 17, -155, 34, 310);
      }
    }
    ctx.restore();

    // Sculpted Golden Sand Bunker (Front-Center)
    ctx.fillStyle = '#F7D994';
    ctx.strokeStyle = '#D9B166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(24, 68, 64, 30, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Putting Green & Fluttering Red/Yellow Flagsticks (Right)
    ctx.fillStyle = '#4AD67D';
    ctx.beginPath();
    ctx.ellipse(135, -18, 72, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    const flutter = Math.sin(t * 4.5) * 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(148, -22); ctx.lineTo(148, -94);
    ctx.stroke();
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.moveTo(148, -94); ctx.lineTo(176, -86 + flutter); ctx.lineTo(148, -76);
    ctx.closePath();
    ctx.fill();

    // Clubhouse Veranda & Pinned Scorecard Board (North-Back — Tappable Artifact!)
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(-52, -138, 114, 54);
    ctx.fillStyle = '#2B8A6E';
    ctx.beginPath();
    ctx.moveTo(5, -174); ctx.lineTo(74, -136); ctx.lineTo(-64, -136);
    ctx.closePath();
    ctx.fill();
    // Scorecard Board
    ctx.fillStyle = '#3B4523';
    ctx.fillRect(-26, -124, 58, 30);
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -124, 58, 30);
    ctx.fillStyle = '#FFD166';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stage >= 6 ? 'SUB 85' : 'SCORES', 3, -106);
    this._registerHotspot(tf, 'scorecard', 'artifact', '⛳ Scorecard', 3, -110, 44);

    // Hitting Mat & Yellow Ball Pyramid Basket (Left — Tappable Artifact!)
    ctx.fillStyle = '#1B4332';
    ctx.fillRect(-162, -6, 48, 22);
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(-178, 8, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-181, 3, 4, 0, Math.PI * 2);
    ctx.arc(-174, 4, 4, 0, Math.PI * 2);
    ctx.arc(-178, -2, 4, 0, Math.PI * 2);
    ctx.fill();
    this._registerHotspot(tf, 'range_mat', 'artifact', '🏌️ Range Mat', -162, 6, 44);

    // Scratch Sean (Earth-82) demonstrating calm tempo!
    const demoAng = Math.sin(t * 2.2) * 0.9;
    this._drawCloseUpCharacter(ctx, {
      x: -115, y: -58, scale: 2.0, isOlder: true,
      coat: '#1E7A5D', shirt: '#FAF7F0', hair: '#CBD5E1', prop: 'club', clubAngle: demoAng, facing: 1,
      haloColor: 'rgba(250, 204, 21, 0.7)'
    });
    this._registerHotspot(tf, 'golf', 'tutor', '✨ Scratch Sean (E-82)', -115, -88, 42);

    // Mirror Sean performing Golf Activity!
    if (isSeanHere) {
      if (actId === 'golf_bunker') {
        const cyc = (t * 0.5) % 1;
        const swing = cyc < 0.35 ? -1.4 : cyc < 0.5 ? 1.6 : 0.8;
        this._drawCloseUpCharacter(ctx, {
          x: 12, y: 74, scale: 2.15, prop: 'club', clubAngle: swing, facing: 1, sweat: isStruggling
        });
        // Golden sand splash & soaring wedge ball!
        if (cyc > 0.38 && cyc < 0.92) {
          const u = (cyc - 0.38) / 0.54;
          const bx = lerp(26, 148, u);
          const by = lerp(66, -22, u) - Math.sin(u * Math.PI) * 110;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill();
          if (u < 0.35) {
            ctx.fillStyle = '#F7D994';
            for (let s = 0; s < 5; s++) {
              ctx.beginPath();
              ctx.arc(28 + s * 7 + u * 25, 68 - u * 40 + s * 2, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Bunker Escape', 12, 42, 44);
      } else if (actId === 'golf_putt') {
        const cyc = (t * 0.45) % 1;
        this._drawCloseUpCharacter(ctx, {
          x: 78, y: -12, scale: 2.1, lean: 0.12, prop: 'club', clubAngle: Math.sin(t * 2.8) * 0.35, facing: 1
        });
        const bx = lerp(94, 148, cyc);
        const by = lerp(-10, -22, cyc);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Putting Drills', 78, -42, 42);
      } else if (actId === 'golf_scorecard') {
        this._drawCloseUpCharacter(ctx, {
          x: 42, y: -74, scale: 2.0, prop: 'book', facing: -1
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Scorecard Study', 42, -104, 42);
      } else {
        // Full Driving Range Swing launching huge parabolic ball!
        const cyc = (t * 0.44) % 1;
        const swing = cyc < 0.32 ? -cyc * 5 : cyc < 0.44 ? -1.6 + ((cyc - 0.32) / 0.12) * 3.4 : 1.8 * (1 - Math.max(0, cyc - 0.72) / 0.28);
        this._drawCloseUpCharacter(ctx, {
          x: -138, y: 8, scale: 2.2, prop: 'club', clubAngle: swing, facing: 1, sweat: isStruggling
        });
        if (cyc > 0.41 && cyc < 0.96) {
          const u = (cyc - 0.41) / 0.55;
          const tx = isStruggling ? 170 : 148;
          const ty = isStruggling ? 88 : -22;
          const bx = lerp(-118, tx, u);
          const by = lerp(6, ty, u) - Math.sin(u * Math.PI) * (isStruggling ? 55 : 125);
          ctx.strokeStyle = isStruggling ? 'rgba(251,191,36,0.65)' : 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-118, 6);
          ctx.quadraticCurveTo((-118 + tx) * 0.5, -135, bx, by);
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Range Swings', -138, -24, 44);
      }
    }
  };

  // =========================================================================
  // 3. MIND DIORAMA — Reading & Vietnamese Pagoda Sanctuary + Koi Pond
  // =========================================================================
  DioramaRenderer.prototype._drawMindDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#C88D55', '#9C6635', '#6B4226', 290, 148);

    // Tranquil Koi & Lotus Pond inset on the Left Veranda
    ctx.fillStyle = tod.nightFactor > 0.5 ? '#164E63' : '#22B8CF';
    ctx.beginPath();
    ctx.ellipse(-152, 24, 78, 40, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#A8A29E';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Swimming orange Koi fish
    const kx = -152 + Math.cos(t * 1.1) * 38;
    const ky = 24 + Math.sin(t * 1.1) * 16;
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.ellipse(kx, ky, 9, 4, t * 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF758F';
    ctx.beginPath();
    ctx.arc(-185, 18, 8, 0, Math.PI * 2);
    ctx.arc(-118, 34, 7, 0, Math.PI * 2);
    ctx.fill();

    // Tall Genre Bookshelf (North-Left — Tappable Artifact!)
    ctx.fillStyle = '#6B3B1A';
    ctx.fillRect(-108, -124, 78, 72);
    const spines = ['#E63946', '#F4A261', '#2A9D8F', '#FFD166', '#457B9D', '#A855F7', '#10B981'];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 7; b++) {
        ctx.fillStyle = spines[(b + row * 2) % spines.length];
        ctx.fillRect(-100 + b * 9, -116 + row * 21, 7, 16);
      }
    }
    this._registerHotspot(tf, 'bookshelf', 'artifact', '📚 Library Shelf', -69, -88, 46);

    // Cedar Study Desk + Open Vietnamese Notebook (Center-Right — Tappable Artifact!)
    ctx.fillStyle = '#7A4620';
    ctx.fillRect(10, -48, 84, 38);
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(28, -42, 34, 22);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(32, -37, 24, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(32, -30, 20, 2.5);
    ctx.fillRect(32, -24, 24, 2.5);
    // Porcelain Tea Set beside notebook
    ctx.fillStyle = '#E0FBFC';
    ctx.beginPath();
    ctx.arc(76, -30, 9, 0, Math.PI * 2);
    ctx.fill();
    this._registerHotspot(tf, 'notebook', 'artifact', '🇻🇳 Viet Notebook', 48, -32, 46);

    // Warm Cedar Pagoda Eave Beam & Crimson Tiled Roof Overhang holding the Red & Gold Silk Lanterns!
    ctx.strokeStyle = '#7A4420';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-148, -56); ctx.lineTo(-148, -162);
    ctx.moveTo(148, -56); ctx.lineTo(148, -162);
    ctx.stroke();

    ctx.fillStyle = '#B83B2E';
    ctx.strokeStyle = '#7C261D';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -214);
    ctx.lineTo(176, -158);
    ctx.lineTo(-176, -158);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-176, -158); ctx.lineTo(0, -214); ctx.lineTo(176, -158);
    ctx.stroke();

    // Hanging Red & Gold Vietnamese Silk Lanterns strung cleanly from the pagoda eaves!
    const lxs = [-120, 0, 120];
    const swing = Math.sin(t * 2.2) * 3;
    lxs.forEach(function (lx) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, -158); ctx.lineTo(lx + swing, -148);
      ctx.stroke();
      ctx.fillStyle = tod.lightsOn ? '#FF4D4D' : '#D62828';
      ctx.beginPath();
      ctx.ellipse(lx + swing, -134, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.fillRect(lx + swing - 7, -151, 14, 4);
      ctx.fillRect(lx + swing - 7, -119, 14, 4);
    });

    // Scholar Sean (Earth-44) spaced cleanly on right veranda
    this._drawCloseUpCharacter(ctx, {
      x: 186, y: 12, scale: 2.05, isOlder: true,
      coat: '#B45309', shirt: '#FDE68A', hair: '#E2E8F0', prop: 'glasses', facing: -1,
      haloColor: 'rgba(250, 204, 21, 0.7)'
    });
    this._registerHotspot(tf, 'mind', 'tutor', '✨ Scholar Sean (E-44)', 186, -18, 42);

    // Mirror Sean performing Mind Activity!
    if (isSeanHere) {
      if (actId === 'mind_koi') {
        this._drawCloseUpCharacter(ctx, {
          x: -76, y: 52, scale: 2.15, lean: -0.14, facing: -1,
          lArm: { x: -13, y: -15 + Math.sin(t * 4) * 4 }, rArm: { x: 8, y: -12 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Koi Pond', -76, 20, 44);
      } else if (actId === 'tea_reading') {
        const sip = Math.max(0, Math.sin(t * 1.6)) * 6;
        this._drawCloseUpCharacter(ctx, {
          x: 84, y: 48, scale: 2.15, squat: 3, prop: 'cup', facing: -1,
          lArm: { x: -6, y: -14 }, rArm: { x: 6, y: -15 - sip }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Tea & Reading', 84, 16, 44);
      } else {
        // Vietnamese Study / Calligraphy seated cleanly in front of the cedar desk!
        this._drawCloseUpCharacter(ctx, {
          x: 48, y: 42, scale: 2.15, squat: 3, prop: 'book', facing: -1, sweat: isStruggling
        });
        const words = isStruggling ? ['?', 'Tiếng Việt?', '...'] : ['Xin chào', 'Tiếng Việt', 'Một chút mỗi ngày'];
        ctx.font = '700 13px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        const p = (t * 0.35) % 1;
        ctx.fillStyle = `rgba(254, 240, 138, ${Math.sin(p * Math.PI)})`;
        ctx.fillText(words[Math.floor(t * 0.35) % words.length], 48, -28 - p * 42);
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Tiếng Việt', 48, 10, 44);
      }
    }
  };

  // =========================================================================
  // 4. CREATE DIORAMA — AI Computer Desk, Art Easel & Glowing Holo-Lab
  // =========================================================================
  DioramaRenderer.prototype._drawCreateDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#E8DFCA', '#B5A68C', '#7A6B55', 290, 148);

    // Vibrant Striped Studio Awning along top back
    const stripes = ['#7C3AED', '#FAF7F0', '#F43F5E', '#FAF7F0', '#06B6D4', '#FAF7F0', '#F59E0B'];
    for (let i = 0; i < stripes.length; i++) {
      ctx.fillStyle = stripes[i];
      ctx.fillRect(-195 + i * 56, -168, 56, 26);
    }

    // Art Easel with Vibrant Painted Canvas (Left — Tappable Artifact!)
    const ex = -126, ey = -8;
    ctx.strokeStyle = '#8B5A2B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(ex - 26, ey + 28); ctx.lineTo(ex, ey - 68); ctx.lineTo(ex + 26, ey + 28);
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(ex - 36, ey - 74, 72, 54);
    ctx.fillStyle = '#FF6B6B'; ctx.fillRect(ex - 30, ey - 68, 28, 24);
    ctx.fillStyle = '#4ECDC4'; ctx.fillRect(ex - 2, ey - 58, 30, 32);
    ctx.fillStyle = '#FFE66D'; ctx.beginPath(); ctx.arc(ex - 14, ey - 38, 12, 0, Math.PI * 2); ctx.fill();
    this._registerHotspot(tf, 'easel', 'artifact', '🎨 Art Easel', ex, ey - 42, 46);

    // Warm-Oak Computer Desk + Dual Glowing AI Monitors (Center-Right — Tappable Artifact!)
    const dx = 42, dy = -12;
    ctx.fillStyle = '#8B5A2B';
    ctx.fillRect(dx - 54, dy - 16, 108, 16);
    ctx.fillRect(dx - 48, dy, 10, 30);
    ctx.fillRect(dx + 38, dy, 10, 30);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(dx - 42, dy - 64, 84, 46);
    const glitch = isStruggling && Math.sin(t * 14) > 0.25;
    ctx.fillStyle = glitch ? '#EF4444' : '#0EA5E9';
    ctx.fillRect(dx - 37, dy - 59, 74, 36);
    // Live scrolling terminal code lines
    ctx.fillStyle = '#E0F2FE';
    const sh = Math.floor(t * 6) % 4;
    ctx.fillRect(dx - 30, dy - 52 + sh * 2, 34, 4);
    ctx.fillRect(dx - 30, dy - 42, 54, 4);
    ctx.fillRect(dx - 30, dy - 32, 42, 4);
    this._registerHotspot(tf, 'computer', 'artifact', '💻 AI Terminal', dx, dy - 36, 50);

    // Floating Glowing Cyan/Violet Holo-Board (Right-Front — Stage 2+ or always glowing subtly!)
    const floatY = Math.sin(t * 3) * 6;
    ctx.fillStyle = 'rgba(168, 85, 247, 0.34)';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.6;
    ctx.fillRect(138, -76 + floatY, 82, 48);
    ctx.strokeRect(138, -76 + floatY, 82, 48);
    ctx.strokeStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(148, -50 + floatY); ctx.lineTo(166, -64 + floatY);
    ctx.lineTo(186, -42 + floatY); ctx.lineTo(208, -58 + floatY);
    ctx.stroke();

    // Architect Sean (Earth-99)
    this._drawCloseUpCharacter(ctx, {
      x: 174, y: 42, scale: 2.05, isOlder: true,
      coat: '#5B21B6', shirt: '#38BDF8', hair: '#9CA3AF', prop: 'stylus', facing: -1,
      haloColor: 'rgba(250, 204, 21, 0.7)'
    });
    this._registerHotspot(tf, 'expression', 'tutor', '✨ Architect Sean (E-99)', 174, 10, 42);

    // Mirror Sean performing Create Activity!
    if (isSeanHere) {
      if (actId === 'art_easel') {
        this._drawCloseUpCharacter(ctx, {
          x: ex + 44, y: ey + 34, scale: 2.15, prop: 'brush', facing: -1,
          lArm: { x: -10, y: -15 }, rArm: { x: -12 + Math.sin(t * 5) * 4, y: -22 + Math.cos(t * 4) * 4 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Painting', ex + 44, ey + 2, 44);
      } else if (actId === 'exp_holo') {
        this._drawCloseUpCharacter(ctx, {
          x: 112, y: 24, scale: 2.15, prop: 'stylus', facing: 1,
          rArm: { x: 13, y: -22 + Math.sin(t * 5) * 4 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Holo-Board', 112, -8, 44);
      } else {
        // Coding AI at PC Desk!
        this._drawCloseUpCharacter(ctx, {
          x: dx, y: dy + 44, scale: 2.15, squat: 4, facing: -1, sweat: isStruggling,
          lArm: { x: -5, y: -14 + Math.sin(t * 18) * 2 }, rArm: { x: 5, y: -14 + Math.cos(t * 18) * 2 }
        });
        const glyphs = isStruggling ? ['!', '?', '×'] : ['{}', '<>', '✦'];
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        const p = (t * 0.6) % 1;
        ctx.fillStyle = isStruggling ? `rgba(248,113,113,${1 - p})` : `rgba(56,189,248,${1 - p})`;
        ctx.fillText(glyphs[Math.floor(t * 2) % 3], dx, dy - 74 - p * 34);
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · AI Coding', dx, dy + 12, 44);
      }
    }
  };

  // =========================================================================
  // 5. SOCIAL DIORAMA — Terracotta Courtyard, Flower Beds & Outdoor Café
  // =========================================================================
  DioramaRenderer.prototype._drawSocialDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#F0B697', '#D68B6B', '#9C5B3D', 290, 148);

    // Warm Cedar Pergola Arch behind center
    ctx.strokeStyle = '#7A4420';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-98, -28); ctx.lineTo(-98, -118);
    ctx.quadraticCurveTo(0, -152, 98, -118);
    ctx.lineTo(98, -28);
    ctx.stroke();

    // Bubbling Central Courtyard Fountain
    ctx.fillStyle = '#D9CFC1';
    ctx.beginPath(); ctx.ellipse(0, -18, 46, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#48CAE4';
    ctx.beginPath(); ctx.ellipse(0, -22, 38, 18, 0, 0, Math.PI * 2); ctx.fill();
    const jet = 26 + Math.sin(t * 7) * 5;
    ctx.strokeStyle = '#CAF0F8';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -24 - jet); ctx.stroke();

    // Blooming Marigold & Cosmos Flower Beds (Left — Tappable!)
    const fx = -142, fy = 24;
    ctx.fillStyle = '#7C4B2C';
    ctx.beginPath(); ctx.ellipse(fx, fy + 6, 56, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3DA34B';
    ctx.beginPath(); ctx.ellipse(fx, fy, 48, 22, 0, 0, Math.PI * 2); ctx.fill();
    const fCols = ['#FF9F1C', '#FF5D8F', '#9B5DE5', '#FFD166'];
    for (let k = 0; k < 10; k++) {
      ctx.fillStyle = fCols[k % fCols.length];
      ctx.beginPath();
      ctx.arc(fx - 32 + (k % 5) * 16, fy - 5 + Math.floor(k / 5) * 11, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    this._registerHotspot(tf, 'flowers', 'flowers', '🌼 Flower Beds', fx, fy, 48);

    // Outdoor Café Table, Striped Umbrella & Guestbook Board (Right — Tappable!)
    const cx = 132, cy = 16;
    ctx.strokeStyle = '#5C3A21';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, cy + 16); ctx.lineTo(cx, cy - 62); ctx.stroke();
    ctx.fillStyle = '#E76F51';
    ctx.beginPath(); ctx.ellipse(cx, cy - 62, 54, 24, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FAF7F0';
    ctx.beginPath(); ctx.ellipse(cx, cy - 62, 22, 24, 0, Math.PI, Math.PI * 2); ctx.fill();
    // Guestbook Chalkboard
    ctx.fillStyle = '#4F5B31';
    ctx.fillRect(cx + 42, cy - 28, 42, 34);
    ctx.strokeStyle = '#FAF7F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 42, cy - 28, 42, 34);
    this._registerHotspot(tf, 'guestbook', 'artifact', '🌻 Guestbook', cx + 56, cy - 10, 44);

    // Elder Sean (Earth-12)
    this._drawCloseUpCharacter(ctx, {
      x: 56, y: 58, scale: 2.05, isOlder: true,
      coat: '#C85A3A', shirt: '#FAF7F0', hair: '#9CA3AF', prop: 'cup', facing: -1,
      haloColor: 'rgba(250, 204, 21, 0.7)'
    });
    this._registerHotspot(tf, 'social', 'tutor', '✨ Elder Sean (E-12)', 56, 26, 42);

    // Mirror Sean performing Social Activity!
    if (isSeanHere) {
      if (actId === 'social_garden') {
        this._drawCloseUpCharacter(ctx, {
          x: fx + 54, y: fy + 26, scale: 2.15, lean: -0.14, prop: 'watering_can', facing: -1
        });
        ctx.fillStyle = '#38BDF8';
        for (let d = 0; d < 5; d++) {
          const p = (t * 1.8 + d * 0.2) % 1;
          ctx.beginPath(); ctx.arc(fx + 28 - p * 32, fy + 4 + p * p * 26, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Watering', fx + 54, fy - 6, 44);
      } else if (actId === 'social_cafe') {
        this._drawCloseUpCharacter(ctx, {
          x: cx - 22, y: cy + 28, scale: 2.15, prop: 'cup', facing: 1
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Café Talk', cx - 22, cy - 4, 44);
      } else {
        // Warm Conversation w/ Elder Sean!
        const wave = Math.sin(t * 5) * 4;
        this._drawCloseUpCharacter(ctx, {
          x: -24, y: 62, scale: 2.15, facing: 1,
          lArm: { x: -11, y: -15 + wave }, rArm: { x: 11, y: -15 - wave }
        });
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        const p = (t * 0.45) % 1;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.fillText(isStruggling ? '...' : '💬 ✨', 16, 4 - p * 32);
        ctx.globalAlpha = 1;
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Speaking Out', -24, 30, 44);
      }
    }
  };

  // =========================================================================
  // 6. ADVENTURE DIORAMA — Backyard Fire Pit, String Lights & Turquoise Pier
  // =========================================================================
  DioramaRenderer.prototype._drawAdventureDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, isStruggling) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#E5DAC5', '#C9B89C', '#8F6A43', 290, 148);

    // Sparkling Turquoise Ocean Corner & Wooden Pier along Front-Right edge
    ctx.fillStyle = tod.nightFactor > 0.5 ? '#0F3D5E' : '#14B8C4';
    ctx.beginPath();
    ctx.moveTo(95, 98); ctx.lineTo(286, 2); ctx.lineTo(0, 146);
    ctx.closePath();
    ctx.fill();
    // Wooden dock planks
    ctx.fillStyle = '#BA7E46';
    ctx.fillRect(108, 42, 74, 24);

    // Overhead Crisscrossing Warm Amber & Multicolor String Lights Canopy!
    ctx.strokeStyle = '#5C3A21';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-190, 14); ctx.lineTo(-190, -118);
    ctx.moveTo(190, 14); ctx.lineTo(190, -118);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,35,30,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-190, -112); ctx.quadraticCurveTo(0, -68, 190, -112);
    ctx.stroke();
    const bulbs = ['#FFD166', '#FF6B6B', '#4ECDC4', '#FBBF24', '#A78BFA', '#FB923C'];
    for (let b = 1; b <= 11; b++) {
      const u = b / 12;
      const bx = lerp(-190, 190, u);
      const by = -112 + Math.sin(u * Math.PI) * 22;
      ctx.fillStyle = bulbs[b % bulbs.length];
      ctx.beginPath(); ctx.arc(bx, by, tod.lightsOn ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    }

    // Large Hand-Laid River Stone Fire Pit (Center — Tappable to Stoke Sparks!)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#78716C' : '#A8A29E';
      ctx.beginPath(); ctx.arc(Math.cos(a) * 44, 12 + Math.sin(a) * 22, 11, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#3B2F2F';
    ctx.beginPath(); ctx.ellipse(0, 12, 32, 15, 0, 0, Math.PI * 2); ctx.fill();
    const flick = Math.sin(t * 11) * 5;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(-22, 12); ctx.quadraticCurveTo(-8, -32 + flick, 0, -48 + flick);
    ctx.quadraticCurveTo(18, -28 - flick, 22, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-12, 12); ctx.quadraticCurveTo(0, -24 - flick, 12, 12);
    ctx.closePath(); ctx.fill();
    this._registerHotspot(tf, 'firepit', 'firepit', '🔥 Stoke Fire Pit', 0, 0, 48);

    // Travel Map & Passport Signpost ("SOLO" / "VICTORIA" — Back-Left Tappable Artifact!)
    const tx = -126, ty = -62;
    ctx.fillStyle = '#6D4424';
    ctx.fillRect(tx - 44, ty - 42, 88, 52);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(tx - 38, ty - 36, 76, 40);
    // Colorful map route line & red pins
    ctx.strokeStyle = '#E76F51';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(tx - 26, ty - 10); ctx.quadraticCurveTo(tx, ty - 32, tx + 26, ty - 14); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#E63946';
    ctx.beginPath(); ctx.arc(tx - 26, ty - 10, 4.5, 0, Math.PI * 2); ctx.arc(tx + 26, ty - 14, 4.5, 0, Math.PI * 2); ctx.fill();
    this._registerHotspot(tf, 'travel_map', 'artifact', '🗺️ Travel Map', tx, ty - 14, 46);

    // Nomad Sean (Earth-01)
    this._drawCloseUpCharacter(ctx, {
      x: 142, y: -22, scale: 2.05, isOlder: true,
      coat: '#9A5B25', shirt: '#F59E0B', hair: '#D1D5DB', prop: 'compass', facing: -1,
      haloColor: 'rgba(250, 204, 21, 0.7)'
    });
    this._registerHotspot(tf, 'adventure', 'tutor', '✨ Nomad Sean (E-01)', 142, -54, 42);

    // Mirror Sean performing Adventure Activity!
    if (isSeanHere) {
      if (actId === 'adventure_plan') {
        this._drawCloseUpCharacter(ctx, {
          x: tx + 64, y: ty + 48, scale: 2.15, prop: 'map', facing: -1
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Trip Planning', tx + 64, ty + 16, 44);
      } else if (actId === 'adv_kayak') {
        this._drawCloseUpCharacter(ctx, {
          x: 122, y: 48, scale: 2.1, facing: 1
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Harbor Pier', 122, 16, 42);
      } else {
        // Building & Stoking Stone Fire Pit!
        const strike = Math.pow(Math.abs(Math.sin(t * 4.4)), 2.5);
        this._drawCloseUpCharacter(ctx, {
          x: -72, y: 30, scale: 2.15, lean: 0.12, prop: 'mallet', facing: 1, sweat: isStruggling,
          lArm: { x: 8, y: -13 }, rArm: { x: 11, y: -24 + strike * 13 }
        });
        this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Fire Pit Build', -72, -2, 44);
      }
    }
  };

  // =========================================================================
  // 7. HOME CABIN DIORAMA — Cutaway Bedroom, Quilted Bed, Lamp, Diary & Vision Board
  // =========================================================================
  DioramaRenderer.prototype._drawHomeCabinDiorama = function (ctx, tf, stage, tod, isSeanHere, actId, sim) {
    const t = this.time;
    this._drawCutawayFloor(ctx, '#D49A62', '#9C6635', '#6B4226', 280, 142);

    // Cutaway Back Timber Walls (Left & Right isometric room walls!)
    ctx.fillStyle = '#F3EFE6';
    ctx.beginPath();
    ctx.moveTo(-280, 0); ctx.lineTo(0, -142); ctx.lineTo(0, -250); ctx.lineTo(-280, -108);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8C582B'; ctx.lineWidth = 4; ctx.stroke();

    ctx.fillStyle = '#E8DFCA';
    ctx.beginPath();
    ctx.moveTo(0, -142); ctx.lineTo(280, 0); ctx.lineTo(280, -108); ctx.lineTo(0, -250);
    ctx.closePath(); ctx.fill();
    ctx.stroke();

    // Window on Left Wall showing live time-of-day sky!
    ctx.fillStyle = tod.nightFactor > 0.45 ? '#1E3A5F' : tod.sunsetFactor > 0.35 ? '#FB923C' : '#BAE6FD';
    ctx.beginPath();
    ctx.moveTo(-215, -52); ctx.lineTo(-125, -98); ctx.lineTo(-125, -158); ctx.lineTo(-215, -112);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7A4420'; ctx.lineWidth = 4; ctx.stroke();

    // Framed "2027 Vision Board" on Right Wall (Tappable Artifact!)
    ctx.fillStyle = '#4F5B31';
    ctx.beginPath();
    ctx.moveTo(75, -115); ctx.lineTo(192, -56); ctx.lineTo(192, -124); ctx.lineTo(75, -183);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8C582B'; ctx.lineWidth = 4; ctx.stroke();
    // Tiny vision pins on board
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(98, -146, 22, 16);
    ctx.fillRect(132, -130, 24, 16);
    ctx.fillRect(160, -106, 20, 14);
    this._registerHotspot(tf, 'vision_board', 'artifact', '🎯 2027 Vision Board', 135, -116, 46);

    // Cozy Woven Olive & Cream Rug
    ctx.fillStyle = '#FAF7F0';
    ctx.beginPath(); ctx.ellipse(8, 34, 128, 58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4F5B31'; ctx.lineWidth = 4; ctx.stroke();

    // Big Cozy Cedar Bed with Plump Pillow & Olive-Cream Quilt!
    const bx = -44, by = -18;
    // Headboard
    ctx.fillStyle = '#6D4424';
    ctx.fillRect(bx - 64, by - 58, 18, 66);
    // Mattress
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(bx - 46, by - 26, 118, 44);
    // Plump White Pillow
    ctx.fillStyle = '#F3EFE6';
    ctx.beginPath(); ctx.roundRect(bx - 42, by - 38, 34, 24, 8); ctx.fill();

    const sleepingHere = isSeanHere && (actId === 'sleeping' || sim.isSleeping);
    if (sleepingHere) {
      // Mirror Sean peacefully tucked into bed!
      ctx.fillStyle = '#F3C69F';
      ctx.beginPath(); ctx.arc(bx - 22, by - 28, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#231F20';
      ctx.beginPath(); ctx.arc(bx - 26, by - 32, 15, Math.PI * 0.65, Math.PI * 1.9); ctx.fill();
      ctx.strokeStyle = '#1E1E24'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx - 18, by - 26); ctx.quadraticCurveTo(bx - 13, by - 22, bx - 8, by - 26); ctx.stroke();
    }

    // Olive & Cream Quilted Blanket (gentle breathing motion when sleeping!)
    const breathe = sleepingHere ? Math.sin(t * 2.2) * 3 : 0;
    ctx.fillStyle = '#4F5B31';
    ctx.beginPath(); ctx.roundRect(bx - 10, by - 30 - breathe, 86, 48 + breathe, 10); ctx.fill();
    ctx.fillStyle = '#F3EFE6';
    ctx.fillRect(bx - 10, by - 30 - breathe, 16, 48 + breathe);

    if (sleepingHere) {
      ctx.font = '800 18px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let z = 0; z < 3; z++) {
        const p = (t * 0.45 + z * 0.33) % 1;
        ctx.fillStyle = `rgba(254, 249, 195, ${Math.sin(p * Math.PI)})`;
        ctx.fillText(z % 2 === 0 ? 'Z' : 'z', bx - 16 + Math.sin(p * 5 + z) * 14 + p * 18, by - 48 - p * 68);
      }
      this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', '💤 Mirror Sean · Sleeping', bx + 10, by - 12, 52);
    }

    // Nightstand with Interactive Bedside Lamp + Nightstand Journal (Right of Bed!)
    const nx = 112, ny = -6;
    ctx.fillStyle = '#7A4620';
    ctx.fillRect(nx - 26, ny - 26, 52, 42);
    // Bedside Lamp (Tappable to click ON/OFF!)
    const lampOn = this.lampOnOverride !== null ? this.lampOnOverride : Boolean(tod.lightsOn || sleepingHere);
    if (lampOn) {
      const lg = ctx.createRadialGradient(nx + 4, ny - 46, 4, nx + 4, ny - 46, 95);
      lg.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      lg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(nx + 4, ny - 46, 95, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = lampOn ? '#FDE047' : '#E2DDD0';
    ctx.beginPath();
    ctx.moveTo(nx + 4, ny - 64); ctx.lineTo(nx + 20, ny - 38); ctx.lineTo(nx - 12, ny - 38);
    ctx.closePath(); ctx.fill();
    this._registerHotspot(tf, 'lamp', 'lamp', lampOn ? '💡 Lamp (On)' : '💡 Lamp (Off)', nx + 4, ny - 48, 34);

    // Open Nightstand Journal (Front-Left of Nightstand — Tappable Artifact!)
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(nx - 24, ny - 18, 22, 14);
    ctx.strokeStyle = '#4F5B31'; ctx.lineWidth = 1.6;
    ctx.strokeRect(nx - 24, ny - 18, 22, 14);
    this._registerHotspot(tf, 'journal', 'artifact', '📓 Daily Journal', nx - 12, ny + 8, 36);

    // If Mirror Sean is awake doing morning cabin journaling!
    if (isSeanHere && !sleepingHere) {
      this._drawCloseUpCharacter(ctx, {
        x: 56, y: 58, scale: 2.15, prop: 'book', facing: 1
      });
      this._registerHotspot(tf, 'mirror_sean', 'mirror_sean', 'Mirror Sean · Journaling', 56, 26, 44);
    }
  };

  MirrorIsland.Diorama = DioramaRenderer;
})(window);
