/**
 * Brass Cherub Angel Chimes (Engelspiel / Änglaspel) Simulation
 * Isolated from index.html so it can be edited independently.
 */
window.createChimesSim = function createChimesSim(shared) {
  "use strict";

  const {
    ctx,
    camera,
    state,
    shadeColor,
    softNoise,
    project,
    toCamXZ,
    updateAudio,
    playChimeBell,
    playCandlePuff,
  } = shared;

      /* =====================================================================
       * Angel Chimes (Engelspiel / Änglaspel) Dedicated State
       * ===================================================================== */
      const CHIME_NUM_CANDLES = 4;
      const CHIME_CANDLE_R = 0.62;
      const CHIME_BASE_Y = 0.14;
      const CHIME_FAN_Y = 3.82;
      const CHIME_FAN_R = 0.62;
      const CHIME_RING_Y = 2.74;
      const CHIME_RING_R = 0.72; // Aligns directly at the inner rim edge of each dome bell (0.98 - 0.25)
      const CHIME_BELL_R = 0.98;
      const CHIME_BELL_Y = 2.02;
      const CHIME_STAR_Y = 1.78;
      const CHIME_NUM_ANGELS = 3; // 3 flying cherubs blowing long trumpets
      const CHIME_NUM_BELLS = 2;

      const chimes = {
        angle: 0.45,
        prevAngle: 0.45,
        omega: 2.6,
        maxSpeedMult: 2.0, // controllable ceiling (0.5x – 2.5x)
        effectiveMaxSpeed: 2.0, // live ceiling reduced as candles burn down
        burnRate: 1.0, // 0 = off, 1.0 = natural (~3.7 min), up to 10.0 fast
        ambientWarmth: 1,
        hoveredCandle: -1,
        candles: [],
        bells: [],
        angels: [],
        smoke: [],
      };

      // 4 symmetric tall slim chime tapers placed at 45°, 135°, 225°, 315°
      for (let i = 0; i < CHIME_NUM_CANDLES; i++) {
        const theta = (i / CHIME_NUM_CANDLES) * Math.PI * 2 + Math.PI / 4;
        const initH = 1.02 + (i % 2 === 0 ? 0.04 : 0);
        chimes.candles.push({
          index: i,
          theta,
          x: Math.cos(theta) * CHIME_CANDLE_R,
          z: Math.sin(theta) * CHIME_CANDLE_R,
          baseY: CHIME_BASE_Y + 0.08,
          initialHeight: initH,
          height: initH,
          minHeight: 0.14 + Math.random() * 0.09, // slightly varied burn-out stub height
          burnBias: 0.86 + Math.random() * 0.28, // slight natural wax variation per candle
          burnedOut: false,
          lit: true,
          intensity: 1,
          flicker: 1,
          stretch: 1,
          phase: i * 2.1 + 0.6,
          swayX: 0,
          swayZ: 0,
          midSwayX: 0,
          midSwayZ: 0,
          swayVelX: 0,
          swayVelZ: 0,
          localWindX: 0,
          localWindZ: 0,
          gustPulse: 0,
          screenTip: { x: 0, y: 0, r: 22 },
          emberGlow: 0,
        });
      }

      // 2 fixed hanging brass bells on curved arms at left/right (0° and 180°)
      for (let i = 0; i < CHIME_NUM_BELLS; i++) {
        chimes.bells.push({
          index: i,
          angle: i * Math.PI, // symmetric left & right
          swing: 0,
          swingVel: 0,
          ringPulse: 0,
          pitchHz: 2793.8, // Matching F7 bright delicate crystalline bell pitch on both bells
        });
      }

      // 3 hanging stamped-brass cut-out angel figures with trailing striker arms
      for (let i = 0; i < CHIME_NUM_ANGELS; i++) {
        chimes.angels.push({
          index: i,
          baseAngle: (i / CHIME_NUM_ANGELS) * Math.PI * 2,
          sway: 0,
          swayVel: 0,
          strikeKick: 0,
          wireSwing: 0,
          wireSwingVel: 0,
        });
      }

      /* =====================================================================
       * Angel Chimes Simulation Step & Renderer
       * ===================================================================== */
      function spawnChimeSmoke(candle, count = 1) {
        for (let i = 0; i < count; i++) {
          chimes.smoke.push({
            x: candle.x + (Math.random() - 0.5) * 0.04,
            y: candle.baseY + candle.height + 0.08,
            z: candle.z + (Math.random() - 0.5) * 0.04,
            vx: state.wind.x * 0.4 + (Math.random() - 0.5) * 0.08,
            vy: 0.36 + Math.random() * 0.22,
            vz: state.wind.z * 0.4 + (Math.random() - 0.5) * 0.06,
            life: 0,
            maxLife: 1.4 + Math.random() * 1.1,
            size: 0.045 + Math.random() * 0.04,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      function stepChimes(dt) {
        state.time += dt;
        const t = state.time;

        // Shared fluctuating room wind field
        const windAngle =
          t * 0.16 +
          Math.sin(t * 0.27 + 0.8) * 1.35 +
          Math.sin(t * 0.11 + 2.6) * 0.9;
        const gustWave = Math.max(
          0,
          Math.pow(0.5 + 0.5 * Math.sin(t * 0.38 + Math.sin(t * 0.19) * 1.4), 2.1)
        );
        const gustBurst = Math.pow(
          Math.max(0, Math.sin(t * 0.62 + Math.sin(t * 0.23) * 1.8)),
          4.5
        );
        const eddy = 0.72 + 0.28 * softNoise(t * 0.95 + 3.2);
        const baseWind = state.draft * 1.02;
        const windSpeed =
          baseWind * (0.28 + 0.95 * gustWave + 1.1 * gustBurst) * eddy +
          (state.draft > 0.01 ? 0.04 * (0.5 + 0.5 * softNoise(t * 1.25)) : 0);

        state.wind.angle = windAngle;
        state.wind.gust = Math.min(1.6, gustWave + gustBurst * 0.9);
        state.wind.speed = windSpeed;
        state.wind.x = Math.cos(windAngle) * windSpeed;
        state.wind.z = Math.sin(windAngle) * windSpeed;

        let totalHeat = 0;
        let sumLitRem = 0;
        let litCount = 0;
        const baseBurnRate = 0.0038; // height units/sec at burnRate = 1.0 (~3.7 min full candle)
        for (const c of chimes.candles) {
          const target = c.lit ? 1 : 0;
          c.intensity += (target - c.intensity) * Math.min(1, dt * (c.lit ? 4.4 : 6.0));
          if (c.emberGlow > 0) c.emberGlow = Math.max(0, c.emberGlow - dt * 0.45);

          const windProj = c.x * Math.cos(windAngle) + c.z * Math.sin(windAngle);
          const sweepPhase = t * 1.45 - windProj * 0.9;
          const localGust = 0.52 + 0.52 * Math.sin(sweepPhase) + 0.26 * softNoise(t * 2.6 + c.phase);
          const localMag = Math.max(0, windSpeed * localGust);
          const localDir = windAngle + softNoise(t * 1.25 + c.phase * 1.7) * 0.45;
          c.localWindX = Math.cos(localDir) * localMag;
          c.localWindZ = Math.sin(localDir) * localMag;
          c.gustPulse = Math.min(2.0, localMag * 2.3 + gustBurst * 0.5);

          // Uneven candle burn-down influenced by per-candle bias and passing air currents
          if (c.lit && chimes.burnRate > 0) {
            const windBoost = 1 + Math.min(1.4, localMag * 1.15) * (0.65 + 0.35 * Math.sin(t * 0.7 + c.phase));
            const burnJitter = 0.82 + 0.36 * Math.abs(softNoise(t * 0.18 + c.phase * 1.9));
            const dh = baseBurnRate * chimes.burnRate * c.burnBias * windBoost * burnJitter * dt;
            c.height = Math.max(c.minHeight, c.height - dh);
            if (c.height <= c.minHeight + 0.0005) {
              c.height = c.minHeight;
              c.lit = false;
              c.burnedOut = true;
              c.emberGlow = 1.0;
              spawnChimeSmoke(c, 7);
              if (playCandlePuff) playCandlePuff(false);
            }
          }

          const span = Math.max(0.01, c.initialHeight - c.minHeight);
          const rem = Math.max(0, Math.min(1, (c.height - c.minHeight) / span));
          if (c.lit) {
            sumLitRem += rem;
            litCount++;
          }

          const baseFlicker =
            0.94 + 0.07 * softNoise(t * 5.2 + c.phase) + 0.045 * softNoise(t * 13.7 + c.phase * 2.1);
          const flutter = (0.06 + localMag * 0.58) * softNoise(t * 19.5 + c.phase * 3.1);
          const flareDip = gustBurst * state.draft * 0.44 * Math.sin(t * 14.2 + c.phase * 1.9);
          c.flicker = Math.max(0.45, Math.min(1.45, baseFlicker + flutter + flareDip));

          const lean = Math.hypot(c.swayX, c.swayZ);
          const targetStretch = Math.max(0.68, Math.min(1.38, 1.0 + 0.09 * softNoise(t * 4.1 + c.phase) - lean * 0.16 + Math.abs(flutter) * 0.3));
          c.stretch += (targetStretch - c.stretch) * Math.min(1, dt * 12);

          const targetSwayX = c.localWindX * 2.0 + (0.075 + localMag * 0.26) * softNoise(t * 7.4 + c.phase);
          const targetSwayZ = c.localWindZ * 2.0 + (0.05 + localMag * 0.2) * softNoise(t * 6.3 + c.phase * 1.8);
          c.swayVelX += ((targetSwayX - c.swayX) * 68 - c.swayVelX * 7.8) * dt;
          c.swayVelZ += ((targetSwayZ - c.swayZ) * 68 - c.swayVelZ * 7.8) * dt;
          c.swayX = Math.max(-1.25, Math.min(1.25, c.swayX + c.swayVelX * dt));
          c.swayZ = Math.max(-1.25, Math.min(1.25, c.swayZ + c.swayVelZ * dt));
          c.midSwayX += (c.swayX * 0.4 - c.midSwayX) * Math.min(1, dt * 15);
          c.midSwayZ += (c.swayZ * 0.4 - c.midSwayZ) * Math.min(1, dt * 15);

          // Shorter flames sit farther from the turbine and deliver gently less updraft heat
          const heightHeatFactor = 0.55 + 0.45 * rem;
          totalHeat += c.intensity * c.flicker * heightHeatFactor;
          if (!c.lit && c.emberGlow > 0.08 && Math.random() < dt * 11 * c.emberGlow) {
            spawnChimeSmoke(c, 1);
          }
        }

        const targetWarmth = Math.min(1, totalHeat / 3.5);
        chimes.ambientWarmth += (targetWarmth - chimes.ambientWarmth) * Math.min(1, dt * 3.2);
        state.ambientWarmth = chimes.ambientWarmth;

        // Lightweight stamped-brass carousel rotational physics
        // Scales drag ceiling cleanly by maxSpeedMult, reduced smoothly as candles burn down
        const baseMaxSpeed = Math.max(0.4, Math.min(3.0, chimes.maxSpeedMult || 2.0));
        const avgRemaining = litCount > 0 ? sumLitRem / litCount : 0;
        const heightSpeedFactor = 0.38 + 0.62 * Math.pow(avgRemaining, 0.85);
        const speedMult = baseMaxSpeed * heightSpeedFactor;
        chimes.effectiveMaxSpeed = speedMult;
        const pitchRad = (state.bladePitchDeg * Math.PI) / 180;
        const pitchFactor = Math.sin(2 * pitchRad) * (0.88 + 0.12 * Math.cos(pitchRad));
        const updraftWave = 0.72 + 0.28 * softNoise(t * 0.25 + 0.4);
        const plumeAlignment = Math.max(0.32, (1 - windSpeed * 0.52) * updraftWave);
        const turbulence = softNoise(t * 1.6) * 0.14 * (0.12 + windSpeed * 1.9);

        const inertia = 1.65 / Math.sqrt(speedMult);
        const torqueDrive = totalHeat * 0.58 * pitchFactor * plumeAlignment;
        const viscousDrag = (0.64 / speedMult) * chimes.omega;
        const quadDrag = (0.22 / (speedMult * speedMult)) * Math.abs(chimes.omega) * chimes.omega;
        const coulomb = Math.abs(chimes.omega) > 0.008 ? 0.06 * Math.sign(chimes.omega) : 0;

        chimes.omega += ((torqueDrive - viscousDrag - quadDrag - coulomb + turbulence * 0.28) / inertia) * dt;
        if (Math.abs(torqueDrive) < 0.03 && Math.abs(chimes.omega) < 0.01) {
          chimes.omega *= Math.max(0, 1 - dt * 5);
        }

        chimes.prevAngle = chimes.angle;
        chimes.angle += chimes.omega * dt;

        // Check if any rotating angel's striker crosses a hanging bell
        const twoPi = Math.PI * 2;
        const normMod = (a) => ((a % twoPi) + twoPi) % twoPi;
        const absOmega = Math.abs(chimes.omega);
        const speedRatio = Math.min(1, absOmega / 4.0);
        // 0 at classic gentle pace -> 1 at fast ding-ding-ding-ding pace
        const fastFactor = Math.max(0, Math.min(1, (absOmega - 1.55) / 2.2));

        for (const angel of chimes.angels) {
          // Gentle centrifugal/draft sway on suspended angels
          const targetSway = Math.min(0.26, absOmega * 0.055) * Math.sign(chimes.omega || 1);
          angel.swayVel += ((targetSway - angel.sway) * 26 - angel.swayVel * 4.5) * dt;
          angel.sway += angel.swayVel * dt;
          if (angel.strikeKick > 0) angel.strikeKick = Math.max(0, angel.strikeKick - dt * (4.2 + fastFactor * 2.0));

          // Damped pendulum physics for the hanging vertical striker wire
          // Slightly stiffer spring at high speed so the wire crisply tracks rapid bell taps
          const wireRest = -Math.min(0.22, absOmega * 0.052) * Math.sign(chimes.omega || 1);
          const wireK = 42 + fastFactor * 28;
          const wireDamp = 2.8 + fastFactor * 0.6;
          angel.wireSwingVel += ((wireRest - angel.wireSwing) * wireK - angel.wireSwingVel * wireDamp) * dt;
          angel.wireSwing = Math.max(-1.05, Math.min(1.05, angel.wireSwing + angel.wireSwingVel * dt));

          const prevA = normMod(chimes.prevAngle + angel.baseAngle - 0.18);
          const currA = normMod(chimes.angle + angel.baseAngle - 0.18);

          for (const bell of chimes.bells) {
            const bA = normMod(bell.angle);
            let crossed = false;
            if (chimes.omega > 0.08) {
              crossed = prevA < currA ? (bA > prevA && bA <= currA) : (bA > prevA || bA <= currA);
            } else if (chimes.omega < -0.08) {
              crossed = currA < prevA ? (bA >= currA && bA < prevA) : (bA >= currA || bA < prevA);
            }
            if (crossed) {
              const dir = chimes.omega >= 0 ? 1 : -1;
              // Impact energy drops smoothly as rotation slows so bells & chimes react gently
              const impact = Math.pow(speedRatio, 1.35);
              // At fast pace, bells buzz with a tighter, brisker tap; at slow pace, barely a nudge
              bell.swingVel += dir * ((0.12 + impact * 3.4) * (1 - fastFactor * 0.14));
              bell.ringPulse = Math.max(bell.ringPulse, 0.14 + impact * 0.86);
              angel.strikeKick = Math.max(angel.strikeKick, 0.12 + impact * 0.88);
              // Rebound impulse scales with speed so slow passes barely deflect the striker wire
              angel.wireSwingVel = -dir * (0.18 + impact * 3.6);
              playChimeBell(bell.index, speedRatio, fastFactor);
            }
          }
        }

        // Bell pendulum decay & visual chime pulse (higher frequency micro-shimmer at fast speed)
        const bellK = 34 + fastFactor * 46;
        const bellDamp = 2.6 + fastFactor * 1.2;
        const pulseDecay = 1.15 + fastFactor * 0.7;
        for (const bell of chimes.bells) {
          bell.swingVel += (-bellK * bell.swing - bellDamp * bell.swingVel) * dt;
          bell.swing += bell.swingVel * dt;
          if (bell.ringPulse > 0) bell.ringPulse = Math.max(0, bell.ringPulse - dt * pulseDecay);
        }

        // Extinguished smoke wisps
        for (let i = chimes.smoke.length - 1; i >= 0; i--) {
          const s = chimes.smoke[i];
          s.life += dt;
          if (s.life >= s.maxLife) {
            chimes.smoke.splice(i, 1);
            continue;
          }
          s.x += (s.vx + state.wind.x * 0.8 + Math.sin(t * 3.1 + s.phase) * 0.12) * dt;
          s.y += s.vy * dt;
          s.z += (s.vz + state.wind.z * 0.8 + Math.cos(t * 2.5 + s.phase) * 0.09) * dt;
          s.size += dt * 0.055;
        }

        updateAudio(dt, totalHeat);
      }

      // Authentic muted polished brass palette (champagne specular, olive-gold mid, bronze-umber shadow)
      const BRASS_BRIGHT = [214, 194, 146];
      const BRASS_MID = [156, 134, 88];
      const BRASS_DARK = [74, 60, 36];

      // Local brass shader: adds pale champagne-amber glint instead of saturated yellow
      function shadeBrass(rgb, light, warmth = 0, alpha = 1) {
        const spec = warmth * 0.16;
        const r = Math.min(255, Math.max(0, Math.round(rgb[0] * (light + spec) + warmth * 10)));
        const g = Math.min(255, Math.max(0, Math.round(rgb[1] * (light + spec * 0.88) + warmth * 7)));
        const b = Math.min(255, Math.max(0, Math.round(rgb[2] * (light + spec * 0.62) + warmth * 4)));
        return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
      }

      function sampleChimeWarmth(x, y, z) {
        let w = 0;
        for (const c of chimes.candles) {
          if (c.intensity < 0.01) continue;
          const fy = c.baseY + c.height + 0.1;
          const d2 = (x - c.x) ** 2 + (y - fy) ** 2 * 0.72 + (z - c.z) ** 2 + 0.5;
          w += (c.intensity * c.flicker * 0.78) / d2;
        }
        return Math.min(1.4, w);
      }

      /**
       * Cozy dark nocturnal room backdrop with warm amber candlelight radial glow
       * so polished thin brass ridges, scalloped tray, and turbine underside gleam cleanly.
       */
      function drawChimeBackground() {
        const w = chimes.ambientWarmth;
        const cx = shared.viewW * 0.5;
        const cy = shared.viewH * 0.50;

        // Moody dark room backdrop illuminated only by warm amber candlelight
        const bg = ctx.createRadialGradient(cx, cy, shared.viewH * 0.04, cx, cy, Math.max(shared.viewW, shared.viewH) * 0.78);
        if (w > 0.01) {
          bg.addColorStop(0, shadeColor([66, 38, 20], 0.36 + w * 0.62, w * 0.28));
          bg.addColorStop(0.32, shadeColor([34, 20, 12], 0.4 + w * 0.44, w * 0.12));
          bg.addColorStop(0.68, "#100a08");
          bg.addColorStop(1, "#050404");
        } else {
          bg.addColorStop(0, "#19161b");
          bg.addColorStop(0.5, "#0b090d");
          bg.addColorStop(1, "#040305");
        }
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, shared.viewW, shared.viewH);

        // Dark polished wood tabletop with soft amber reflection beneath the brass dish
        const tableCenter = project(0, 0, 0);
        const tableBack = project(0, 0, -2.2);
        const tableY = Math.max(tableBack.y, shared.viewH * 0.67);

        const tableGrad = ctx.createLinearGradient(0, tableY, 0, shared.viewH);
        tableGrad.addColorStop(0, shadeColor([36, 22, 14], 0.38 + w * 0.48, w * 0.16));
        tableGrad.addColorStop(0.5, shadeColor([22, 14, 9], 0.32 + w * 0.34, w * 0.06));
        tableGrad.addColorStop(1, "#080504");
        ctx.fillStyle = tableGrad;
        ctx.fillRect(0, tableY, shared.viewW, shared.viewH - tableY);

        if (w > 0.03) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          for (const c of chimes.candles) {
            if (c.intensity < 0.05) continue;
            const bp = project(c.x, 0, c.z);
            const rx = Math.max(20, bp.scale * 0.42);
            const ry = Math.max(46, (shared.viewH - tableY) * 0.78);
            const refG = ctx.createRadialGradient(bp.x, tableY + ry * 0.44, 2, bp.x, tableY + ry * 0.44, ry * 0.62);
            refG.addColorStop(0, `rgba(255, 186, 86, ${0.15 * c.intensity * c.flicker})`);
            refG.addColorStop(0.55, `rgba(218, 122, 38, ${0.055 * c.intensity})`);
            refG.addColorStop(1, "rgba(0,0,0,0)");
            ctx.save();
            ctx.translate(bp.x, tableY + ry * 0.44);
            ctx.scale(rx / (ry * 0.62), 1);
            ctx.fillStyle = refG;
            ctx.beginPath();
            ctx.arc(0, 0, ry * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }

        // Ground contact shadow right beneath the circular brass dish
        const baseShadowR = tableCenter.scale * 1.26;
        ctx.save();
        ctx.translate(tableCenter.x, tableCenter.y + 5);
        ctx.scale(1, 0.22);
        const sg = ctx.createRadialGradient(0, 0, baseShadowR * 0.18, 0, 0, baseShadowR);
        sg.addColorStop(0, "rgba(0, 0, 0, 0.74)");
        sg.addColorStop(0.7, "rgba(0, 0, 0, 0.28)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, baseShadowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      /**
       * Draws the shallow circular stamped-brass base tray with a scalloped rim
       * and embossed star and holly motifs on the dish floor.
       */
      function drawChimeBaseTray() {
        const yTop = CHIME_BASE_Y + 0.06;
        const yBot = CHIME_BASE_Y - 0.03;
        const baseR = 1.04;
        const lobes = 18;
        const samples = 72;
        const w = sampleChimeWarmth(0, yTop, 0);

        const scallopedPts = (y, rOffset = 0) => {
          const pts = [];
          for (let i = 0; i <= samples; i++) {
            const a = (i / samples) * Math.PI * 2 - camera.yaw;
            const scallop = Math.abs(Math.sin(a * lobes * 0.5)) * 0.048;
            const r = baseR + scallop + rOffset;
            pts.push(project(Math.cos(a) * r, y, Math.sin(a) * r));
          }
          return pts;
        };

        const topPts = scallopedPts(yTop);
        const botPts = scallopedPts(yBot, -0.04);

        // Front scalloped rim skirt
        const cp = project(0, yTop, 0);
        const rx = Math.max(8, baseR * cp.scale);
        const rimGrad = ctx.createLinearGradient(cp.x - rx, 0, cp.x + rx, 0);
        rimGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.48 + chimes.ambientWarmth * 0.34, w * 0.35));
        rimGrad.addColorStop(0.5, shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.42, w * 0.65));
        rimGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.44 + chimes.ambientWarmth * 0.3, w * 0.3));
        ctx.beginPath();
        for (let i = 0; i <= samples / 2; i++) {
          if (i === 0) ctx.moveTo(topPts[i].x, topPts[i].y);
          else ctx.lineTo(topPts[i].x, topPts[i].y);
        }
        for (let i = samples / 2; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
        ctx.closePath();
        ctx.fillStyle = rimGrad;
        ctx.fill();

        // Dish top face (only when camera is above tray floor)
        if (camera.posY >= yTop - 0.02) {
          // Subtle vintage green-gold sheen inside the recessed well (matching heirloom stamped brass tray)
          const topGrad = ctx.createRadialGradient(cp.x, cp.y, rx * 0.08, cp.x, cp.y, rx * 1.04);
          topGrad.addColorStop(0, shadeBrass(BRASS_BRIGHT, 0.58 + chimes.ambientWarmth * 0.4, w * 0.58));
          topGrad.addColorStop(0.56, shadeBrass([162, 148, 102], 0.52 + chimes.ambientWarmth * 0.36, w * 0.42));
          topGrad.addColorStop(0.84, shadeBrass([138, 132, 90], 0.48 + chimes.ambientWarmth * 0.32, w * 0.32));
          topGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.5 + chimes.ambientWarmth * 0.3, w * 0.36));
          ctx.beginPath();
          for (let i = 0; i < samples; i++) {
            if (i === 0) ctx.moveTo(topPts[i].x, topPts[i].y);
            else ctx.lineTo(topPts[i].x, topPts[i].y);
          }
          ctx.closePath();
          ctx.fillStyle = topGrad;
          ctx.fill();
          ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.38, w * 0.6, 0.65);
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Crimped/fluted alternating gold & bronze ridges around the scalloped tray rim
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2;
            const r1 = baseR - 0.02;
            const r2 = baseR + 0.048;
            const p1 = project(Math.cos(a) * r1, yTop + 0.002, Math.sin(a) * r1);
            const p2 = project(Math.cos(a) * r2, yTop - 0.004, Math.sin(a) * r2);
            ctx.strokeStyle = i % 2 === 0
              ? shadeBrass(BRASS_BRIGHT, 0.76 + chimes.ambientWarmth * 0.38, w * 0.68, 0.78)
              : shadeBrass(BRASS_DARK, 0.44 + chimes.ambientWarmth * 0.2, w * 0.2, 0.62);
            ctx.lineWidth = Math.max(1.3, p1.scale * 0.018);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }

          // Embossed concentric inner ridge around the central flared column
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            const p = project(Math.cos(a) * 0.44, yTop + 0.002, Math.sin(a) * 0.44);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.52, w * 0.32, 0.5);
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Embossed outer dish ring groove
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            const p = project(Math.cos(a) * 0.86, yTop + 0.002, Math.sin(a) * 0.86);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.55, w * 0.35, 0.48);
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Embossed jagged holly sprigs, curling vine arcs, and berry stars between candles
          for (let i = 0; i < 4; i++) {
            const a = i * (Math.PI / 2); // 0°, 90°, 180°, 270°
            const mr = 0.72;
            const mx = Math.cos(a) * mr;
            const mz = Math.sin(a) * mr;
            const tx = -Math.sin(a);
            const tz = Math.cos(a);
            const rxDir = Math.cos(a);
            const rzDir = Math.sin(a);

            const dishPt = (u, v) =>
              project(mx + tx * u + rxDir * v, yTop + 0.003, mz + tz * u + rzDir * v);

            // Pair of serrated holly leaves
            for (const dir of [-1, 1]) {
              const pts = [
                [0, 0],
                [dir * 0.055, 0.055],
                [dir * 0.095, 0.032],
                [dir * 0.14, 0.068],
                [dir * 0.19, 0.012],
                [dir * 0.145, -0.042],
                [dir * 0.09, -0.025],
                [dir * 0.05, -0.05],
              ];
              ctx.beginPath();
              pts.forEach(([u, v], idx) => {
                const p = dishPt(u, v);
                if (idx === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
              });
              ctx.closePath();
              ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.56 + chimes.ambientWarmth * 0.34, w * 0.52, 0.44);
              ctx.fill();
              ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.48, w * 0.3, 0.48);
              ctx.lineWidth = 0.7;
              ctx.stroke();
            }

            // Embossed cluster of 3 holly berries at center
            for (const [bu, bv] of [[0, 0.022], [-0.024, -0.012], [0.024, -0.012]]) {
              const bp = dishPt(bu, bv);
              ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.78 + chimes.ambientWarmth * 0.36, w * 0.72, 0.72);
              ctx.beginPath();
              ctx.arc(bp.x, bp.y, Math.max(1.2, bp.scale * 0.017), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      /**
       * Draws the stationary horizontal bell support arm (always rendered behind
       * the center 8-pointed star so it never cuts across the star's front face).
       */
      function drawChimeBellArm(bell) {
        const bx = Math.cos(bell.angle) * CHIME_BELL_R;
        const bz = Math.sin(bell.angle) * CHIME_BELL_R;
        const armBase = project(0, CHIME_STAR_Y - 0.08, 0);
        const armFlat = project(bx * 0.66, CHIME_STAR_Y - 0.08, bz * 0.66);
        const bellCenter = project(bx, CHIME_BELL_Y, bz);
        const w = sampleChimeWarmth(bx, CHIME_BELL_Y, bz);
        const s = bellCenter.scale;

        ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.58 + chimes.ambientWarmth * 0.42, w * 0.62);
        ctx.lineWidth = Math.max(2.6, s * 0.042);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(armBase.x, armBase.y);
        ctx.lineTo(armFlat.x, armFlat.y);
        ctx.quadraticCurveTo(bx * 0.96 < 0 ? bellCenter.x - s * 0.02 : bellCenter.x + s * 0.02, armFlat.y, bellCenter.x, bellCenter.y + s * 0.03);
        ctx.stroke();

        // Dark contour underneath for metallic depth
        ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.5, w * 0.3, 0.7);
        ctx.lineWidth = Math.max(1, s * 0.014);
        ctx.beginPath();
        ctx.moveTo(armBase.x, armBase.y + 1.4);
        ctx.lineTo(armFlat.x, armFlat.y + 1.4);
        ctx.quadraticCurveTo(bx * 0.96 < 0 ? bellCenter.x - s * 0.02 : bellCenter.x + s * 0.02, armFlat.y + 1.4, bellCenter.x, bellCenter.y + s * 0.03 + 1.4);
        ctx.stroke();
      }

      /**
       * Draws a realistic spun-brass shallow dome chime bell with layered metallic
       * reflection bands, flame-facing candlelight highlight, rolled rim lip,
       * subtle underside shadow, machined center nut, and slender pin.
       */
      function drawChimeBell(bell) {
        const bx = Math.cos(bell.angle) * CHIME_BELL_R;
        const bz = Math.sin(bell.angle) * CHIME_BELL_R;
        const bellCenter = project(bx, CHIME_BELL_Y, bz);
        const w = sampleChimeWarmth(bx, CHIME_BELL_Y, bz);
        const s = bellCenter.scale;
        const belowBell = camera.posY < CHIME_BELL_Y;

        ctx.save();
        ctx.translate(bellCenter.x, bellCenter.y);
        ctx.rotate(bell.swing * 0.14);

        const rw = s * 0.25;
        const rh = Math.max(4, rw * Math.max(0.24, Math.abs(camera.pitchSin) * 1.15));
        const domeH = s * 0.082;
        const rimY = domeH * 0.3;

        // 1. Underside lip / recessed dark cavity (richer when viewed from beneath)
        const cavityGrad = ctx.createRadialGradient(0, rimY, rw * 0.1, 0, rimY, rw);
        cavityGrad.addColorStop(0, shadeBrass(BRASS_DARK, belowBell ? 0.24 : 0.34, w * 0.25));
        cavityGrad.addColorStop(0.76, shadeBrass(BRASS_DARK, belowBell ? 0.42 : 0.46, w * 0.42));
        cavityGrad.addColorStop(1, shadeBrass(BRASS_MID, 0.52 + chimes.ambientWarmth * 0.28, w * 0.48));
        ctx.fillStyle = cavityGrad;
        ctx.beginPath();
        ctx.ellipse(0, rimY + 0.8, rw * 0.99, rh * 0.94, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2. Spun-brass dome body shape (clipped for clean layered metallic reflections)
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, rw, rh, 0, Math.PI, Math.PI * 2);
        ctx.lineTo(rw, rimY);
        ctx.ellipse(0, rimY, rw, rh * 0.8, 0, 0, Math.PI);
        ctx.closePath();
        ctx.clip();

        // Base metallic radial shading angled slightly toward the center candle cluster
        const lightSide = bx < 0 ? 0.32 : -0.32;
        const domeGrad = ctx.createRadialGradient(
          rw * lightSide,
          -rh * 0.28,
          rw * 0.06,
          0,
          rimY * 0.15,
          rw * 1.12
        );
        domeGrad.addColorStop(0, shadeBrass(BRASS_BRIGHT, 0.92 + chimes.ambientWarmth * 0.36, w * 0.78));
        domeGrad.addColorStop(0.32, shadeBrass(BRASS_BRIGHT, 0.68 + chimes.ambientWarmth * 0.34, w * 0.58));
        domeGrad.addColorStop(0.62, shadeBrass(BRASS_MID, 0.54 + chimes.ambientWarmth * 0.3, w * 0.42));
        domeGrad.addColorStop(0.86, shadeBrass(BRASS_DARK, 0.46 + chimes.ambientWarmth * 0.22, w * 0.28));
        domeGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.36, w * 0.2));
        ctx.fillStyle = domeGrad;
        ctx.fillRect(-rw * 1.1, -rh * 1.2, rw * 2.2, rh * 2.4 + domeH);

        // Dark horizon reflection band wrapping around the curved brass equator
        const bandGrad = ctx.createLinearGradient(0, -rh * 0.15, 0, rimY);
        bandGrad.addColorStop(0, "rgba(28, 20, 10, 0)");
        bandGrad.addColorStop(0.45, "rgba(32, 22, 10, 0.28)");
        bandGrad.addColorStop(0.75, "rgba(28, 20, 10, 0.08)");
        bandGrad.addColorStop(1, `rgba(248, 228, 178, ${0.22 + chimes.ambientWarmth * 0.2})`);
        ctx.fillStyle = bandGrad;
        ctx.fillRect(-rw * 1.1, -rh * 0.15, rw * 2.2, rimY + rh * 0.25);

        // Crisp spun-brass specular crescent highlight on the flame-facing shoulder
        ctx.strokeStyle = `rgba(255, 246, 214, ${0.34 + chimes.ambientWarmth * 0.34})`;
        ctx.lineWidth = Math.max(1.2, rw * 0.085);
        ctx.lineCap = "round";
        ctx.beginPath();
        const startA = bx < 0 ? -Math.PI * 0.34 : -Math.PI * 0.86;
        const endA = bx < 0 ? -Math.PI * 0.12 : -Math.PI * 0.62;
        ctx.ellipse(0, -rh * 0.06, rw * 0.78, rh * 0.62, 0, startA, endA);
        ctx.stroke();

        // Faint concentric lathe-turned sheen ring across the upper dome
        ctx.strokeStyle = `rgba(255, 240, 200, ${0.12 + chimes.ambientWarmth * 0.1})`;
        ctx.lineWidth = Math.max(0.7, rw * 0.025);
        ctx.beginPath();
        ctx.ellipse(0, -rh * 0.08, rw * 0.56, rh * 0.42, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();

        // Secondary warm lower-rim reflection bounce from the glowing brass base tray
        ctx.strokeStyle = `rgba(246, 210, 138, ${0.24 + chimes.ambientWarmth * 0.26})`;
        ctx.lineWidth = Math.max(1, rw * 0.045);
        ctx.beginPath();
        ctx.ellipse(0, rimY * 0.86, rw * 0.96, rh * 0.72, 0, 0.15, Math.PI - 0.15);
        ctx.stroke();

        ctx.restore();

        // 3. Sharp rolled outer rim edge highlight
        ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.32, w * 0.58, 0.62);
        ctx.lineWidth = Math.max(0.9, s * 0.012);
        ctx.beginPath();
        ctx.ellipse(0, rimY, rw * 0.99, rh * 0.78, 0, 0.05, Math.PI - 0.05);
        ctx.stroke();

        // 4. Tiny contact shadow & machined brass collar nut around the center pin
        const pinBaseY = -rh * 0.16;
        ctx.fillStyle = "rgba(28, 20, 10, 0.42)";
        ctx.beginPath();
        ctx.ellipse(0, pinBaseY + 1.2, Math.max(2.6, s * 0.036), Math.max(1.2, s * 0.014), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = shadeBrass(BRASS_MID, 0.7 + chimes.ambientWarmth * 0.32, w * 0.55);
        ctx.beginPath();
        ctx.ellipse(0, pinBaseY, Math.max(2.2, s * 0.03), Math.max(1.0, s * 0.012), 0, 0, Math.PI * 2);
        ctx.fill();

        // Slender vertical mounting pin & tiny glint bead
        ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.86 + chimes.ambientWarmth * 0.32, w * 0.75);
        ctx.lineWidth = Math.max(1.4, s * 0.018);
        ctx.beginPath();
        ctx.moveTo(0, pinBaseY);
        ctx.lineTo(0, pinBaseY - domeH * 0.68);
        ctx.stroke();
        ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.96 + chimes.ambientWarmth * 0.25, w * 0.82);
        ctx.beginPath();
        ctx.arc(0, pinBaseY - domeH * 0.71, Math.max(1.6, s * 0.02), 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Soft glowing golden chime ripple when struck
        if (bell.ringPulse > 0.02) {
          const prog = 1 - bell.ringPulse;
          const r = s * (0.2 + prog * 0.5);
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.strokeStyle = `rgba(255, 224, 138, ${bell.ringPulse * 0.55})`;
          ctx.lineWidth = Math.max(1, 2.2 * bell.ringPulse);
          ctx.beginPath();
          ctx.ellipse(bellCenter.x, bellCenter.y, r, r * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      /**
       * Draws the large embossed ASYMMETRIC elongated 8-pointed Bethlehem brass star
       * mounted front-and-center halfway up the stationary central spire:
       * tall vertical top/bottom rays, medium horizontal rays, sharp shorter diagonals.
       */
      function drawChimeCenterStar() {
        const cy = CHIME_STAR_Y;
        const w = sampleChimeWarmth(0, cy, 0);
        // Alternating outer ray lengths matching the classic heirloom star silhouette
        const outerRadii = [
          0.62, // top (long vertical ray)
          0.29, // upper-right diagonal (short)
          0.42, // right horizontal (medium)
          0.28, // lower-right diagonal (short)
          0.56, // bottom (long vertical ray)
          0.28, // lower-left diagonal (short)
          0.42, // left horizontal (medium)
          0.29, // upper-left diagonal (short)
        ];
        const innerR = 0.14;
        const halfThick = 0.088;

        // Soft warm amber candlelight flare illuminating the star ridges
        if (chimes.ambientWarmth > 0.08) {
          const cp = project(0, cy, 0);
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const gR = cp.scale * 0.96;
          const gg = ctx.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, gR);
          gg.addColorStop(0, `rgba(255, 228, 156, ${0.44 * chimes.ambientWarmth})`);
          gg.addColorStop(0.38, `rgba(255, 176, 72, ${0.18 * chimes.ambientWarmth})`);
          gg.addColorStop(1, "rgba(255, 140, 40, 0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, gR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const rimPts = [];
        for (let i = 0; i < 16; i++) {
          const rad = i % 2 === 0 ? outerRadii[i / 2] : innerR;
          const a = Math.PI / 2 - (i * Math.PI) / 8; // clockwise starting at top
          rimPts.push(project(Math.cos(a) * rad, cy + Math.sin(a) * rad, 0));
        }
        const apexFront = project(0, cy, halfThick);
        const apexBack = project(0, cy, -halfThick);
        const frontDot = toCamXZ(0, 1).z;
        const nearApex = frontDot >= 0 ? apexFront : apexBack;
        const farApex = frontDot >= 0 ? apexBack : apexFront;

        const drawFacets = (apex, isNear) => {
          for (let i = 0; i < 16; i++) {
            const p1 = rimPts[i];
            const p2 = rimPts[(i + 1) % 16];
            // Alternating crisp embossed bevel ridges catching bright gold & warm bronze
            const bevel = i % 2 === 0 ? 1.24 : 0.66;
            const light = (isNear ? 0.54 : 0.36) * bevel + chimes.ambientWarmth * (isNear ? 0.5 : 0.28);
            ctx.beginPath();
            ctx.moveTo(apex.x, apex.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.closePath();
            ctx.fillStyle = shadeBrass(BRASS_BRIGHT, light, w * (isNear ? 0.72 : 0.4));
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 246, 204, ${(isNear ? 0.36 : 0.14) * chimes.ambientWarmth})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        };

        drawFacets(farApex, false);
        drawFacets(nearApex, true);
      }

      /**
       * Helper: renders a flat stamped-brass cherub silhouette (flying or running)
       * with rounded curled hair, curved wing, expressive legs, and long flared trumpet.
       */
      function drawCherubSilhouette(pt, brassCol, edgeCol, isTopFinial = false) {
        const fillPoly = (coords) => {
          ctx.beginPath();
          coords.forEach(([u, v], i) => {
            const p = pt(u, v);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fillStyle = brassCol;
          ctx.fill();
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 0.65;
          ctx.stroke();
        };

        if (isTopFinial) {
          // Stamped-brass cherub silhouette closely traced from the uploaded photo:
          // one-piece cutout with puffy curled hair, compact scalloped wing,
          // playful kicked-back leg, stepping front foot, raised arm with open gap,
          // and long flared trumpet angled steeply upward.

          // 1. Main body, head with curled hair, wing, and running legs
          fillPoly([
            // Standing/stepping front foot resting on the top pivot pin
            [-0.01, 0.00],
            [-0.08, 0.01],
            [-0.07, 0.05],
            [-0.09, 0.12],  // front shin
            [-0.07, 0.19],  // front knee
            [-0.02, 0.25],  // front thigh -> belly
            [-0.04, 0.32],  // chubby belly
            [-0.02, 0.40],  // chest
            // Neck & profile face looking slightly up-left toward trumpet
            [-0.02, 0.47],
            [-0.05, 0.50],  // chin
            [-0.04, 0.53],  // lips
            [-0.06, 0.56],  // little nose
            [-0.04, 0.61],  // forehead
            [0.01, 0.65],   // puffy hair crown
            [0.08, 0.64],
            [0.13, 0.58],   // hair curls at back
            [0.13, 0.50],
            [0.10, 0.44],   // back of neck
            // Compact swept cherub wing with 3 soft rounded feather scallops
            [0.16, 0.44],
            [0.25, 0.45],
            [0.27, 0.42],
            [0.22, 0.38],
            [0.23, 0.35],
            [0.18, 0.33],
            [0.15, 0.30],
            [0.07, 0.31],   // lower wing root
            // Arched back & playfully kicked-back rear leg
            [0.08, 0.24],
            [0.15, 0.19],
            [0.21, 0.16],
            [0.26, 0.22],   // foot kicked playfully upward
            [0.29, 0.22],
            [0.25, 0.13],
            [0.18, 0.11],
            [0.11, 0.15],
            [0.04, 0.19],   // inner hip between legs
            [0.00, 0.14],
            [-0.01, 0.06],
          ]);

          // 2. Raised arm curving out & up to grip the trumpet (leaves open negative-space gap)
          fillPoly([
            [-0.02, 0.40],
            [-0.10, 0.45],  // outer elbow
            [-0.13, 0.52],  // forearm rising
            [-0.13, 0.62],  // hand gripping trumpet
            [-0.10, 0.63],
            [-0.09, 0.52],  // inner forearm
            [-0.07, 0.47],  // inner elbow
            [-0.01, 0.44],
          ]);

          // 3. Long straight flared trumpet angled sharply up and forward from her lips
          fillPoly([
            [-0.04, 0.54],  // mouthpiece
            [-0.27, 0.88],  // shaft top-right
            [-0.22, 0.96],  // flared bell upper corner
            [-0.36, 0.85],  // flared bell lower-left corner
            [-0.29, 0.86],  // shaft bottom-left
            [-0.06, 0.53],
          ]);
        } else {
          // Flat stamped-brass leaping reindeer silhouette (head & antlers face forward along -u)
          // Body, neck, head, snout, tail, and leaping front/back legs
          fillPoly([
            [0.24, -0.02],   // rump top
            [0.29, 0.03],    // short upturned tail tip
            [0.25, 0.05],    // tail base
            [0.18, 0.02],    // lower back
            [0.02, 0.03],    // mid back
            [-0.10, 0.05],   // shoulder
            [-0.17, 0.19],   // neck front-back
            [-0.15, 0.25],   // ear back
            [-0.19, 0.22],   // ear base
            [-0.27, 0.17],   // forehead
            [-0.31, 0.12],   // snout tip
            [-0.26, 0.10],   // jaw
            [-0.20, 0.12],   // throat
            [-0.14, 0.00],   // chest
            [-0.24, -0.09],  // front upper leg reaching forward
            [-0.30, -0.15],  // front hoof reaching forward
            [-0.27, -0.17],  // hoof underside
            [-0.18, -0.11],  // front knee inner
            [-0.10, -0.05],  // sternum
            [-0.14, -0.16],  // second front leg
            [-0.11, -0.18],  // second front hoof
            [-0.04, -0.06],  // belly front
            [0.10, -0.06],   // belly rear
            [0.15, -0.17],   // inner hind leg
            [0.19, -0.18],   // inner hind hoof
            [0.16, -0.06],   // thigh inner
            [0.27, -0.16],   // hind leg kicked back
            [0.32, -0.14],   // hind hoof kicked back
            [0.23, -0.05],   // hock
          ]);

          // Delicate branched stamped-brass antlers sweeping up and back
          const ant = (u0, v0, u1, v1, lw = 0.015) => {
            const p0 = pt(u0, v0);
            const p1 = pt(u1, v1);
            ctx.strokeStyle = brassCol;
            ctx.lineWidth = Math.max(1.2, p0.scale * lw);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          };
          ant(-0.18, 0.21, -0.12, 0.34, 0.016);
          ant(-0.12, 0.34, -0.04, 0.40, 0.013);
          ant(-0.15, 0.28, -0.23, 0.33, 0.012);
          ant(-0.12, 0.34, -0.15, 0.41, 0.011);
          ant(-0.19, 0.22, -0.14, 0.31, 0.012);
        }
      }

      /**
       * Computes a realistic sheet-brass specular glint (0..1) when a flat cutout
       * rotates past the reflection angle between the camera and candlelight.
       */
      function computeBrassGlint(nx, nz, phase = 0) {
        const camN = toCamXZ(nx, nz);
        const primary = Math.pow(Math.max(0, Math.abs(camN.z * 0.92 + camN.x * 0.36)), 10);
        const secondary = Math.pow(Math.max(0, Math.abs(camN.z * 0.70 - camN.x * 0.70)), 14) * 0.7;
        const flickerMod = 0.84 + 0.16 * Math.sin(state.time * 7.8 + phase);
        return Math.min(1, (primary + secondary) * flickerMod * chimes.ambientWarmth);
      }

      function buildBrassSheenFill(pA, pB, baseLight, warmth, glint) {
        const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
        const hi = Math.min(1.55, baseLight + 0.2 + glint * 0.55);
        const lo = Math.max(0.32, baseLight - 0.12);
        const mid = Math.min(1.4, baseLight + 0.08 + glint * 0.28);
        // Sweep the specular band across the cutout face as it passes the glint angle
        const pos = Math.max(0.18, Math.min(0.82, 0.5 + (glint - 0.35) * 0.45));
        grad.addColorStop(0, shadeBrass(BRASS_MID, lo, warmth * 0.42));
        grad.addColorStop(Math.max(0.08, pos - 0.18), shadeBrass(BRASS_BRIGHT, mid, warmth * 0.58));
        grad.addColorStop(pos, shadeBrass([250, 238, 202], hi, warmth * 0.78));
        grad.addColorStop(Math.min(0.92, pos + 0.18), shadeBrass(BRASS_BRIGHT, mid, warmth * 0.56));
        grad.addColorStop(1, shadeBrass(BRASS_DARK, Math.max(0.38, lo), warmth * 0.34));
        return grad;
      }

      /**
       * Draws the top finial: flat stamped-brass silhouette of a running cherub
       * raising a long trumpet, mounted on the top pivot and rotating with the turbine.
       */
      function drawChimeTopCherubFinial() {
        const baseY = CHIME_FAN_Y + 0.30;
        const w = sampleChimeWarmth(0, baseY + 0.25, 0);
        const tx = Math.cos(chimes.angle);
        const tz = Math.sin(chimes.angle);
        const nx = -tz;
        const nz = tx;
        const frontDot = toCamXZ(nx, nz).z;
        const glint = computeBrassGlint(nx, nz, 0.7);
        const sheen = 0.5 + Math.abs(frontDot) * 0.28 + chimes.ambientWarmth * 0.26 + glint * 0.42;
        const pt = (u, v) => project(tx * (-u * 0.92), baseY + v * 1.05, tz * (-u * 0.92));

        const brassCol = buildBrassSheenFill(pt(-0.35, 0.9), pt(0.30, 0.05), sheen, w * 0.66, glint);
        const edgeCol = shadeBrass(BRASS_DARK, 0.48 + glint * 0.22, w * 0.32, 0.68);

        // Brief soft specular flare when the rotating angel catches the candlelight
        if (glint > 0.46) {
          const gp = pt(0.02, 0.44);
          const gr = Math.max(12, gp.scale * (0.28 + glint * 0.24));
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const gg = ctx.createRadialGradient(gp.x, gp.y, 0, gp.x, gp.y, gr);
          gg.addColorStop(0, `rgba(255, 244, 206, ${(glint - 0.46) * 0.48})`);
          gg.addColorStop(1, "rgba(255, 210, 128, 0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Slender pivot pin supporting the angel higher above the turbine
        const p0 = project(0, CHIME_FAN_Y + 0.02, 0);
        const p1 = project(0, baseY + 0.04, 0);
        ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, sheen, w * 0.64);
        ctx.lineWidth = Math.max(2, p0.scale * 0.022);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        // Balanced tall cherub proportion matching the uploaded stamped-brass finial
        drawCherubSilhouette(pt, brassCol, edgeCol, true);
      }

      /**
       * Draws a flying cherub blowing a long trumpet mounted on the slender brass
       * carousel ring, plus a thin vertical wire striker rod extending out to the
       * exact bell radius and dropping down to bell-rim height.
       */
      function drawChimeAngel(angel) {
        const a = chimes.angle + angel.baseAngle;
        const ax = Math.cos(a) * CHIME_RING_R;
        const az = Math.sin(a) * CHIME_RING_R;
        const tx = -Math.sin(a);
        const tz = Math.cos(a);
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        const w = sampleChimeWarmth(ax, CHIME_RING_Y, az);
        const frontDot = toCamXZ(nx, nz).z;

        // Striker wire hangs directly straight down under the angel to tap the inner rim
        // edge of each dome bell (CHIME_RING_R ≈ CHIME_BELL_R - bellRadius), never through it.
        const pinTop = project(ax, CHIME_RING_Y + 0.16, az);
        const dropTop = project(ax, CHIME_RING_Y - 0.05, az);
        // Subtle pendulum arc: gentle inward deflection off the bell rim with soft follow-through
        const swingTang = (angel.wireSwing || 0) * 0.04;
        const swingRad = -Math.abs(angel.wireSwing || 0) * 0.11;
        const swingLift = Math.pow(angel.wireSwing || 0, 2) * 0.04;
        const dropBot = project(
          ax + tx * swingTang + nx * swingRad,
          CHIME_BELL_Y + 0.02 + swingLift,
          az + tz * swingTang + nz * swingRad
        );

        ctx.strokeStyle = shadeBrass(BRASS_MID, 0.6 + chimes.ambientWarmth * 0.38, w * 0.56);
        ctx.lineWidth = Math.max(1.1, dropTop.scale * 0.012);
        ctx.beginPath();
        ctx.moveTo(pinTop.x, pinTop.y);
        ctx.lineTo(dropTop.x, dropTop.y);
        ctx.stroke();

        // Tiny hook loop linking the angel mount pin to the dangling vertical striker wire
        ctx.beginPath();
        ctx.arc(dropTop.x, dropTop.y, Math.max(2, dropTop.scale * 0.022), Math.PI * 0.2, Math.PI * 1.6);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(dropTop.x, dropTop.y + Math.max(2, dropTop.scale * 0.02));
        ctx.lineTo(dropBot.x, dropBot.y);
        ctx.stroke();

        // Tiny brass striker bead right at bell-rim height
        ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.8 + chimes.ambientWarmth * 0.38, w * 0.78);
        ctx.beginPath();
        ctx.arc(dropBot.x, dropBot.y, Math.max(1.9, dropBot.scale * 0.022), 0, Math.PI * 2);
        ctx.fill();

        // Leaping reindeer stamped-brass cutout with grazing specular shimmer
        const glint = computeBrassGlint(nx, nz, angel.index * 2.1);
        const sheen = 0.48 + Math.abs(frontDot) * 0.3 + chimes.ambientWarmth * 0.28 + glint * 0.42;
        const pt = (u, v) => {
          const swingU = -u + angel.sway * 0.05;
          return project(ax + tx * swingU, CHIME_RING_Y + 0.14 + v, az + tz * swingU);
        };
        const brassCol = buildBrassSheenFill(pt(-0.3, 0.35), pt(0.3, -0.15), sheen, w * 0.68, glint);
        const edgeCol = shadeBrass(BRASS_DARK, 0.48 + glint * 0.2, w * 0.32, 0.65);

        if (glint > 0.5) {
          const gp = pt(0.0, 0.08);
          const gr = Math.max(10, gp.scale * (0.22 + glint * 0.18));
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const gg = ctx.createRadialGradient(gp.x, gp.y, 0, gp.x, gp.y, gr);
          gg.addColorStop(0, `rgba(255, 242, 200, ${(glint - 0.5) * 0.42})`);
          gg.addColorStop(1, "rgba(255, 208, 120, 0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawCherubSilhouette(pt, brassCol, edgeCol, false);
      }

      function drawChimeCandle(c) {
        const baseArmStart = project(Math.cos(c.theta) * 0.30, CHIME_BASE_Y + 0.05, Math.sin(c.theta) * 0.30);
        const pSaucer = project(c.x, c.baseY, c.z);
        const pTop = project(c.x, c.baseY + c.height, c.z);
        const scale = pSaucer.scale;

        // Flared tulip-shaped brass cup holder seated on the scalloped tray
        const cupBot = project(c.x, c.baseY - 0.06, c.z);
        const cupTop = pSaucer;
        const cupWBot = Math.max(5, scale * 0.108);
        const cupWTop = Math.max(10, scale * 0.212);
        const tulipGrad = ctx.createLinearGradient(cupTop.x - cupWTop, 0, cupTop.x + cupWTop, 0);
        tulipGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.48 + chimes.ambientWarmth * 0.34, c.intensity * 0.32));
        tulipGrad.addColorStop(0.4, shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.42, c.intensity * 0.62));
        tulipGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.44 + chimes.ambientWarmth * 0.3, c.intensity * 0.28));
        ctx.fillStyle = tulipGrad;
        ctx.beginPath();
        ctx.moveTo(cupBot.x - cupWBot, cupBot.y);
        ctx.quadraticCurveTo(cupTop.x - cupWTop * 0.9, (cupBot.y + cupTop.y) * 0.52, cupTop.x - cupWTop, cupTop.y);
        ctx.lineTo(cupTop.x + cupWTop, cupTop.y);
        ctx.quadraticCurveTo(cupTop.x + cupWTop * 0.9, (cupBot.y + cupTop.y) * 0.52, cupBot.x + cupWBot, cupBot.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.64 + chimes.ambientWarmth * 0.4, c.intensity * 0.55);
        ctx.beginPath();
        ctx.ellipse(cupTop.x, cupTop.y, cupWTop, Math.max(2.2, scale * 0.036), 0, 0, Math.PI * 2);
        ctx.fill();

        // Tall cream-white chime taper candle
        const cw = Math.max(9, scale * 0.155);
        const grad = ctx.createLinearGradient(pSaucer.x - cw * 0.5, 0, pSaucer.x + cw * 0.5, 0);
        const wl = 0.46 + chimes.ambientWarmth * 0.32 + c.intensity * 0.32;
        grad.addColorStop(0, shadeColor([210, 194, 166], wl * 0.85, c.intensity * 0.25));
        grad.addColorStop(0.42, shadeColor([248, 240, 222], wl * 1.1, c.intensity * 0.42));
        grad.addColorStop(1, shadeColor([196, 178, 148], wl * 0.8, c.intensity * 0.2));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pSaucer.x - cw * 0.5, pSaucer.y);
        ctx.lineTo(pTop.x - cw * 0.42, pTop.y);
        ctx.lineTo(pTop.x + cw * 0.42, pTop.y);
        ctx.lineTo(pSaucer.x + cw * 0.5, pSaucer.y);
        ctx.closePath();
        ctx.fill();

        // Wick
        const wickTipX = pTop.x;
        const wickTipY = pTop.y - scale * 0.06;
        ctx.strokeStyle = "#261a14";
        ctx.lineWidth = Math.max(1.2, scale * 0.012);
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(wickTipX, wickTipY);
        ctx.stroke();

        if (!c.lit && c.emberGlow > 0.04) {
          ctx.fillStyle = `rgba(255, 118, 32, ${c.emberGlow * 0.95})`;
          ctx.beginPath();
          ctx.arc(wickTipX, wickTipY, Math.max(1.8, scale * 0.02), 0, Math.PI * 2);
          ctx.fill();
        }

        // Save clickable hit area
        c.screenTip.x = wickTipX;
        c.screenTip.y = wickTipY - scale * 0.08;
        c.screenTip.r = Math.max(22, scale * 0.28);

        if (chimes.hoveredCandle === c.index) {
          ctx.save();
          ctx.strokeStyle = "rgba(255, 224, 160, 0.55)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(c.screenTip.x, c.screenTip.y + scale * 0.03, Math.max(16, scale * 0.22), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Flickering organic flame
        if (c.intensity > 0.02) {
          const inten = c.intensity;
          const fl = c.flicker;
          const stretch = c.stretch || 1;
          const lean = Math.min(1.3, Math.hypot(c.swayX, c.swayZ));
          const flameH = scale * (0.28 + 0.06 * fl) * stretch * (0.35 + 0.65 * inten);
          const flameW = scale * (0.062 - Math.min(0.012, lean * 0.009)) * (0.5 + 0.5 * inten);
          const midOff = c.midSwayX * scale * 0.15;
          const tipOff = c.swayX * scale * 0.24;
          const tipDrop = lean * lean * scale * 0.05;

          ctx.save();
          ctx.globalCompositeOperation = "screen";

          const glowR = scale * (1.18 + 0.34 * fl) * inten;
          const glow = ctx.createRadialGradient(wickTipX + tipOff * 0.4, wickTipY - flameH * 0.46, 0, wickTipX + midOff * 0.3, wickTipY - flameH * 0.42, glowR);
          glow.addColorStop(0, `rgba(255, 206, 118, ${Math.min(0.5, (0.24 + 0.12 * fl) * inten)})`);
          glow.addColorStop(0.3, `rgba(255, 148, 52, ${Math.min(0.24, (0.11 + 0.05 * fl) * inten)})`);
          glow.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(wickTipX + midOff * 0.3, wickTipY - flameH * 0.42, glowR, 0, Math.PI * 2);
          ctx.fill();

          const tipX = wickTipX + tipOff;
          const tipY = wickTipY - flameH + tipDrop;
          ctx.beginPath();
          ctx.moveTo(wickTipX, wickTipY + 2);
          ctx.bezierCurveTo(wickTipX - flameW * 1.15 + midOff * 0.25, wickTipY - flameH * 0.26, wickTipX - flameW * 0.42 + midOff * 0.85, wickTipY - flameH * 0.76, tipX, tipY);
          ctx.bezierCurveTo(wickTipX + flameW * 0.42 + midOff * 0.85, wickTipY - flameH * 0.76, wickTipX + flameW * 1.15 + midOff * 0.25, wickTipY - flameH * 0.26, wickTipX, wickTipY + 2);
          const bg = ctx.createLinearGradient(wickTipX, wickTipY, tipX, tipY);
          bg.addColorStop(0, `rgba(255, 118, 22, ${0.92 * inten})`);
          bg.addColorStop(0.55, `rgba(255, 200, 82, ${0.96 * inten})`);
          bg.addColorStop(1, `rgba(255, 130, 24, ${0.26 * inten})`);
          ctx.fillStyle = bg;
          ctx.fill();

          const innerH = flameH * (0.52 + 0.04 * fl);
          const innerW = flameW * 0.5;
          ctx.beginPath();
          ctx.moveTo(wickTipX, wickTipY);
          ctx.quadraticCurveTo(wickTipX - innerW + midOff * 0.25, wickTipY - innerH * 0.45, wickTipX + midOff * 0.9, wickTipY - innerH + tipDrop * 0.35);
          ctx.quadraticCurveTo(wickTipX + innerW + midOff * 0.25, wickTipY - innerH * 0.45, wickTipX, wickTipY);
          ctx.fillStyle = `rgba(255, 250, 222, ${0.97 * inten})`;
          ctx.fill();

          ctx.restore();
        }
      }

      function drawChimeTurbine() {
        const pitchRad = (state.bladePitchDeg * Math.PI) / 180;
        const sinP = Math.sin(pitchRad);
        const cosP = Math.cos(pitchRad);
        const numBlades = 8;

        const blades = [];
        for (let i = 0; i < numBlades; i++) {
          const a = (i / numBlades) * Math.PI * 2 + chimes.angle;
          const dirX = Math.cos(a);
          const dirZ = Math.sin(a);
          const tanX = -dirZ;
          const tanZ = dirX;
          const rIn = 0.035; // Connects blades directly into the top of the tapered brass spire
          const rOut = CHIME_FAN_R;
          const hw = 0.105;

          // Mirrored pitch so positive pitch raises the trailing (-tan) edge and
          // rising candle heat physically pushes the stamped-brass blades forward (+tan).
          const wx = tanX * cosP * hw;
          const wy = -sinP * hw;
          const wz = tanZ * cosP * hw;

          const c0 = { x: dirX * rIn - wx * 0.42, y: CHIME_FAN_Y - wy * 0.42, z: dirZ * rIn - wz * 0.42 };
          const c1 = { x: dirX * rIn + wx * 0.42, y: CHIME_FAN_Y + wy * 0.42, z: dirZ * rIn + wz * 0.42 };
          const c2 = { x: dirX * rOut + wx * 1.35, y: CHIME_FAN_Y + wy * 1.35, z: dirZ * rOut + wz * 1.35 };
          const c3 = { x: dirX * rOut - wx * 1.35, y: CHIME_FAN_Y - wy * 1.35, z: dirZ * rOut - wz * 1.35 };
          // Scalloped outer edge midpoint lobes
          const cMid1 = {
            x: dirX * (rOut + 0.065) + wx * 0.65,
            y: CHIME_FAN_Y + wy * 0.65,
            z: dirZ * (rOut + 0.065) + wz * 0.65,
          };
          const cMid2 = {
            x: dirX * (rOut + 0.065) - wx * 0.65,
            y: CHIME_FAN_Y - wy * 0.65,
            z: dirZ * (rOut + 0.065) - wz * 0.65,
          };

          const midR = (rIn + rOut) * 0.5;
          blades.push({
            corners: [
              project(c0.x, c0.y, c0.z),
              project(c1.x, c1.y, c1.z),
              project(c2.x, c2.y, c2.z),
              project(cMid1.x, cMid1.y, cMid1.z),
              project(cMid2.x, cMid2.y, cMid2.z),
              project(c3.x, c3.y, c3.z),
            ],
            depth: toCamXZ(dirX * midR, dirZ * midR).z,
            midX: dirX * midR,
            midZ: dirZ * midR,
            ny: cosP,
            normZ: sinP * toCamXZ(tanX, tanZ).z,
          });
        }
        blades.sort((a, b) => a.depth - b.depth);

        // Broad fan blades with 3 distinct rounded scalloped lobes along the outer edge
        const drawBlade = (b) => {
          const w = sampleChimeWarmth(b.midX, CHIME_FAN_Y, b.midZ);
          const facing = Math.abs(b.ny) * 0.45 + Math.max(0, b.normZ) * 0.55;
          const l = 0.44 + facing * 0.36 + chimes.ambientWarmth * 0.46;
          const [p0, p1, p2, pm1, pm2, p3] = b.corners;
          const lerpP = (a, c, t) => ({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t });
          const qA = lerpP(p2, pm1, 0.5);
          const qB = lerpP(pm1, pm2, 0.5);
          const qC = lerpP(pm2, p3, 0.5);
          const bump = (a, c, factor = 1.09) => ({
            x: (a.x + c.x) * 0.5 + (pm1.x + pm2.x - p0.x - p1.x) * 0.04 * factor,
            y: (a.y + c.y) * 0.5 + (pm1.y + pm2.y - p0.y - p1.y) * 0.04 * factor,
          });
          const b1 = bump(p2, qA, 1.15);
          const b2 = bump(qA, qC, 1.35);
          const b3 = bump(qC, p3, 1.15);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.quadraticCurveTo(b1.x, b1.y, qA.x, qA.y);
          ctx.quadraticCurveTo(b2.x, b2.y, qC.x, qC.y);
          ctx.quadraticCurveTo(b3.x, b3.y, p3.x, p3.y);
          ctx.closePath();
          const g = ctx.createLinearGradient(p0.x, p0.y, qB.x, qB.y);
          g.addColorStop(0, shadeBrass(BRASS_MID, l, w * 0.72));
          g.addColorStop(1, shadeBrass(BRASS_BRIGHT, l * 1.12, w * 0.68));
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.5, w * 0.35, 0.72);
          ctx.lineWidth = 0.9;
          ctx.stroke();
        };

        for (const b of blades) if (b.depth < 0) drawBlade(b);

        // Running cherub top finial mounted directly on the top pivot (no center ball)
        drawChimeTopCherubFinial();

        for (const b of blades) if (b.depth >= 0) drawBlade(b);
      }

      /**
       * Renders delicate, layered, curling pale smoke-like thermal trails rising
       * from each lit taper, drifting with the wind and swirling gently past the blades.
       */
      function drawChimeAirflow() {
        if (!state.showAirflow) return;
        const t = state.time;
        ctx.save();
        ctx.globalCompositeOperation = "screen";

        const layers = [
          // [lineWidth, alphaScale, freq, ampScale, phaseOffset, rgb]
          [13.0, 0.026, 3.8, 1.15, 0.0, [218, 208, 196]], // diffused pale smoke veil
          [4.2, 0.044, 5.4, 0.95, 1.7, [232, 222, 208]],  // soft curling smoke ribbon
          [1.5, 0.062, 6.8, 0.78, 3.4, [242, 234, 218]],  // delicate fine inner tendril
        ];

        for (const c of chimes.candles) {
          if (c.intensity < 0.08) continue;
          const startY = c.baseY + c.height + 0.22;
          const endY = CHIME_FAN_Y + 0.56;
          const steps = 24;
          const sp = project(c.x, startY, c.z);
          const ep = project(c.x, endY, c.z);

          for (const [lw, aBase, freq, ampScale, phaseOff, rgb] of layers) {
            ctx.beginPath();
            for (let s = 0; s <= steps; s++) {
              const u = s / steps;
              const y = startY + (endY - startY) * u;
              const env = Math.pow(u, 0.85);
              const waveX =
                (Math.sin(u * freq - t * 2.1 + c.phase + phaseOff) * 0.085 +
                  Math.sin(u * (freq * 1.9) - t * 3.1 + c.phase * 1.4 + phaseOff) * 0.028) *
                env * ampScale * (1 + state.wind.speed * 0.75);
              const waveZ =
                Math.cos(u * (freq * 0.9) - t * 1.8 + c.phase + phaseOff) *
                0.06 * env * ampScale * (1 + state.wind.speed * 0.55);

              // Subtle swirl twist as rising trails pass through the spinning turbine blades
              const nearFan = Math.exp(-Math.pow((y - CHIME_FAN_Y) / 0.42, 2));
              const swirl = nearFan * chimes.omega * 0.08;
              const pull = 1 - u * 0.16;
              const baseX = c.x * pull;
              const baseZ = c.z * pull;
              const rx = baseX * Math.cos(swirl) - baseZ * Math.sin(swirl);
              const rz = baseX * Math.sin(swirl) + baseZ * Math.cos(swirl);

              const p = project(
                rx + waveX + state.wind.x * u * (0.28 + u * 0.95) + c.swayX * 0.09 * (1 - u),
                y,
                rz + waveZ + state.wind.z * u * (0.28 + u * 0.95) + c.swayZ * 0.09 * (1 - u)
              );
              if (s === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            }
            const grad = ctx.createLinearGradient(sp.x, sp.y, ep.x, ep.y);
            const a = aBase * c.intensity;
            grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
            grad.addColorStop(0.16, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.9})`);
            grad.addColorStop(0.58, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.65})`);
            grad.addColorStop(0.84, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.28})`);
            grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = lw;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      function renderChimes() {
        drawChimeBackground();

        // 1. Scalloped shallow circular brass base tray with embossed holly & star motifs
        drawChimeBaseTray();

        // Helper for the slender rotating brass carousel ring above the star
        const drawCarouselRing = (half) => {
          const segs = 36;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2 - camera.yaw;
            const z = Math.sin(a + camera.yaw);
            if (half === "back" && z > 0.05) {
              started = false;
              continue;
            }
            if (half === "front" && z < -0.05) {
              started = false;
              continue;
            }
            const p = project(Math.cos(a) * CHIME_RING_R, CHIME_RING_Y, Math.sin(a) * CHIME_RING_R);
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          }
          ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.6 + chimes.ambientWarmth * 0.4, 0.45);
          ctx.lineWidth = Math.max(2, project(0, CHIME_RING_Y, 0).scale * 0.022);
          ctx.stroke();
        };

        // Helper draws the 3 radial carousel arms split cleanly behind/in front of the sleeve hub
        const drawCarouselSpokes = (side) => {
          const hp = project(0, CHIME_RING_Y, 0);
          ctx.strokeStyle = shadeBrass(BRASS_MID, 0.58 + chimes.ambientWarmth * 0.36, 0.44);
          ctx.lineWidth = Math.max(1.5, hp.scale * 0.018);
          ctx.lineCap = "round";
          for (const ang of chimes.angels) {
            const a = chimes.angle + ang.baseAngle;
            const cz = toCamXZ(Math.cos(a) * CHIME_RING_R, Math.sin(a) * CHIME_RING_R).z;
            if (side === "back" && cz >= 0) continue;
            if (side === "front" && cz < 0) continue;
            const startR = 0.095; // Starts neatly at the outer rim of the stepped brass collar ring
            const sp = project(Math.cos(a) * startR, CHIME_RING_Y, Math.sin(a) * startR);
            const rp = project(Math.cos(a) * CHIME_RING_R, CHIME_RING_Y, Math.sin(a) * CHIME_RING_R);
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(rp.x, rp.y);
            ctx.stroke();
          }
        };

        // Unified camera-space depth sorting for candles, dome bells, and reindeer
        // so closer bells cleanly occlude candles behind them from every angle and zoom.
        const drawQueue = [];
        for (const c of chimes.candles) {
          drawQueue.push({ z: toCamXZ(c.x, c.z).z, draw: () => drawChimeCandle(c) });
        }
        for (const b of chimes.bells) {
          const z = toCamXZ(Math.cos(b.angle) * CHIME_BELL_R, Math.sin(b.angle) * CHIME_BELL_R).z;
          drawQueue.push({ z, draw: () => drawChimeBell(b) });
        }
        for (const a of chimes.angels) {
          const ang = chimes.angle + a.baseAngle;
          const z = toCamXZ(Math.cos(ang) * CHIME_RING_R, Math.sin(ang) * CHIME_RING_R).z;
          drawQueue.push({ z, draw: () => drawChimeAngel(a) });
        }

        const backItems = drawQueue.filter((item) => item.z < 0).sort((a, b) => a.z - b.z);
        const frontItems = drawQueue.filter((item) => item.z >= 0).sort((a, b) => a.z - b.z);

        // 2. Stationary bell arms ALWAYS sit behind both bell domes and the center star
        for (const b of chimes.bells) drawChimeBellArm(b);

        // Back elements behind central brass flared spire (strictly sorted by camera Z)
        drawCarouselRing("back");
        drawCarouselSpokes("back");
        for (const item of backItems) item.draw();

        // 3. Two-piece central brass column matching the real hanging chime mechanism:
        //    A) Stationary flared lower brass shaft (base dish -> star -> top shoulder at y = 2.40)
        //    B) Thin stationary inner pivot rod peeking out above the shoulder (mostly hidden inside)
        //    C) Slightly wider rotating hollow upper brass sleeve (y = 2.60 -> turbine hub)
        const cBot = project(0, CHIME_BASE_Y + 0.06, 0);
        const cStar = project(0, CHIME_STAR_Y, 0);
        const cShoulder = project(0, 2.40, 0);
        const wBot = Math.max(8, cBot.scale * 0.23);
        const wStar = Math.max(4.5, cStar.scale * 0.074);
        const wShoulder = Math.max(3.6, cShoulder.scale * 0.056);
        const colW = sampleChimeWarmth(0, 1.4, 0);

        const colGrad = ctx.createLinearGradient(cBot.x - wBot, 0, cBot.x + wBot, 0);
        colGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.45, colW * 0.3));
        colGrad.addColorStop(0.28, shadeBrass(BRASS_BRIGHT, 0.8 + chimes.ambientWarmth * 0.42, colW * 0.72));
        colGrad.addColorStop(0.55, shadeBrass(BRASS_MID, 0.58 + chimes.ambientWarmth * 0.32, colW * 0.45));
        colGrad.addColorStop(0.8, shadeBrass(BRASS_BRIGHT, 0.7 + chimes.ambientWarmth * 0.36, colW * 0.58));
        colGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.42, colW * 0.28));
        ctx.fillStyle = colGrad;
        ctx.beginPath();
        ctx.moveTo(cBot.x - wBot, cBot.y);
        ctx.lineTo(cStar.x - wStar, cStar.y);
        ctx.lineTo(cShoulder.x - wShoulder, cShoulder.y);
        ctx.lineTo(cShoulder.x + wShoulder, cShoulder.y);
        ctx.lineTo(cStar.x + wStar, cStar.y);
        ctx.lineTo(cBot.x + wBot, cBot.y);
        ctx.closePath();
        ctx.fill();

        // B) Slender stationary inner pivot rod rising from inside the rounded dome into the upper sleeve
        const domeTop = project(0, 2.48, 0);
        const rodTop = project(0, 2.66, 0);
        const rodBaseY = domeTop.y + (cShoulder.y - domeTop.y) * 0.35;
        const rodW = Math.max(1.8, cShoulder.scale * 0.022);
        const rodGrad = ctx.createLinearGradient(cShoulder.x - rodW * 0.5, 0, cShoulder.x + rodW * 0.5, 0);
        rodGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.42, colW * 0.24));
        rodGrad.addColorStop(0.38, shadeBrass(BRASS_BRIGHT, 0.76 + chimes.ambientWarmth * 0.34, colW * 0.56));
        rodGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.4, colW * 0.22));
        ctx.fillStyle = rodGrad;
        ctx.fillRect(cShoulder.x - rodW * 0.5, rodTop.y, rodW, rodBaseY - rodTop.y);

        // Rounded spun-brass shoulder dome capping the lower column where the pivot pin attaches
        const domeW = wShoulder * 1.04;
        const domeBaseRy = Math.max(1.8, wShoulder * Math.max(0.24, Math.abs(camera.pitchSin) * 0.72));
        const domeGrad = ctx.createLinearGradient(cShoulder.x - domeW, 0, cShoulder.x + domeW, 0);
        domeGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.44, colW * 0.28));
        domeGrad.addColorStop(0.28, shadeBrass(BRASS_BRIGHT, 0.84 + chimes.ambientWarmth * 0.4, colW * 0.74));
        domeGrad.addColorStop(0.56, shadeBrass(BRASS_MID, 0.6 + chimes.ambientWarmth * 0.32, colW * 0.46));
        domeGrad.addColorStop(0.8, shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.36, colW * 0.58));
        domeGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.4, colW * 0.26));

        ctx.fillStyle = domeGrad;
        ctx.beginPath();
        ctx.moveTo(cShoulder.x - domeW, cShoulder.y);
        ctx.bezierCurveTo(
          cShoulder.x - domeW, domeTop.y + (cShoulder.y - domeTop.y) * 0.15,
          cShoulder.x - domeW * 0.52, domeTop.y,
          cShoulder.x, domeTop.y
        );
        ctx.bezierCurveTo(
          cShoulder.x + domeW * 0.52, domeTop.y,
          cShoulder.x + domeW, domeTop.y + (cShoulder.y - domeTop.y) * 0.15,
          cShoulder.x + domeW, cShoulder.y
        );
        ctx.ellipse(cShoulder.x, cShoulder.y, domeW, domeBaseRy, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();

        // Soft upper-left highlight arc along the rounded shoulder curve
        ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.8 + chimes.ambientWarmth * 0.36, colW * 0.62, 0.55);
        ctx.lineWidth = Math.max(0.8, cShoulder.scale * 0.01);
        ctx.beginPath();
        ctx.moveTo(cShoulder.x - domeW * 0.78, cShoulder.y - (cShoulder.y - domeTop.y) * 0.28);
        ctx.quadraticCurveTo(
          cShoulder.x - domeW * 0.46, domeTop.y + (cShoulder.y - domeTop.y) * 0.08,
          cShoulder.x - domeW * 0.12, domeTop.y + (cShoulder.y - domeTop.y) * 0.04
        );
        ctx.stroke();

        // C) Slightly wider rotating hollow upper brass sleeve hanging down over the inner rod
        const sleeveBotY = 2.62;
        const sleeveTopY = CHIME_FAN_Y + 0.06;
        const sBot = project(0, sleeveBotY, 0);
        const sTop = project(0, sleeveTopY, 0);
        const swBot = Math.max(5.0, sBot.scale * 0.072);
        const swTop = Math.max(3.2, sTop.scale * 0.048);
        const slvW = sampleChimeWarmth(0, 3.15, 0);
        // Subtle rotating metallic highlight streak so it clearly reads as spinning independently
        const rotHighlight = 0.5 + 0.28 * Math.sin(chimes.angle * 2);

        const slvGrad = ctx.createLinearGradient(sBot.x - swBot, 0, sBot.x + swBot, 0);
        slvGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.44, slvW * 0.26));
        slvGrad.addColorStop(Math.max(0.14, rotHighlight - 0.16), shadeBrass(BRASS_BRIGHT, 0.78 + chimes.ambientWarmth * 0.36, slvW * 0.66));
        slvGrad.addColorStop(Math.min(0.86, rotHighlight + 0.12), shadeBrass(BRASS_MID, 0.56 + chimes.ambientWarmth * 0.28, slvW * 0.42));
        slvGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.4, slvW * 0.24));

        // Machined 3D cylindrical brass collar ferrule metrics
        const rhTopY = CHIME_RING_Y + 0.036;
        const rhTop = project(0, rhTopY, 0);
        const rhMid = project(0, CHIME_RING_Y, 0);
        const rhBot = project(0, CHIME_RING_Y - 0.036, 0);
        const rhW = Math.max(5.8, rhMid.scale * 0.104);
        const rhRy = Math.max(1.6, rhW * Math.abs(camera.pitchSin) * 1.12);
        const collarT = (rhTopY - sleeveBotY) / (sleeveTopY - sleeveBotY);
        const swAtCollar = swBot + (swTop - swBot) * collarT;
        const holeRy = Math.max(0.9, rhRy * (swAtCollar / rhW));

        const ferruleGrad = ctx.createLinearGradient(rhMid.x - rhW, 0, rhMid.x + rhW, 0);
        ferruleGrad.addColorStop(0, shadeBrass(BRASS_DARK, 0.42, slvW * 0.25));
        ferruleGrad.addColorStop(Math.max(0.14, rotHighlight - 0.18), shadeBrass(BRASS_BRIGHT, 0.82 + chimes.ambientWarmth * 0.36, slvW * 0.68));
        ferruleGrad.addColorStop(Math.min(0.86, rotHighlight + 0.14), shadeBrass(BRASS_MID, 0.54 + chimes.ambientWarmth * 0.28, slvW * 0.4));
        ferruleGrad.addColorStop(1, shadeBrass(BRASS_DARK, 0.38, slvW * 0.22));

        // Helper for the dark recessed hollow bottom lip of the hanging sleeve
        const drawSleeveBottomLip = () => {
          const lipRy = Math.max(2, swBot * Math.max(0.22, Math.abs(camera.pitchSin) * 1.1));
          ctx.fillStyle = shadeBrass(BRASS_DARK, 0.28, slvW * 0.18);
          ctx.beginPath();
          ctx.ellipse(sBot.x, sBot.y + 0.8, swBot * 0.98, lipRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.74 + chimes.ambientWarmth * 0.34, slvW * 0.6);
          ctx.lineWidth = Math.max(1.2, sBot.scale * 0.016);
          ctx.beginPath();
          ctx.ellipse(sBot.x, sBot.y, swBot * 1.06, lipRy * 0.92, 0, 0.05, Math.PI - 0.05);
          ctx.stroke();
        };

        if (camera.posY >= CHIME_RING_Y) {
          // Looking down from above:
          // 1) Lower sleeve section below the collar ferrule + bottom hollow lip
          ctx.fillStyle = slvGrad;
          ctx.beginPath();
          ctx.moveTo(sBot.x - swBot, sBot.y);
          ctx.lineTo(rhTop.x - swAtCollar, rhTop.y);
          ctx.lineTo(rhTop.x + swAtCollar, rhTop.y);
          ctx.lineTo(sBot.x + swBot, sBot.y);
          ctx.closePath();
          ctx.fill();
          drawSleeveBottomLip();

          // 2) Collar ferrule body wall + top flat rim (back half goes behind upper sleeve)
          ctx.fillStyle = ferruleGrad;
          ctx.beginPath();
          ctx.ellipse(rhBot.x, rhBot.y, rhW, rhRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(rhMid.x - rhW, rhTop.y, rhW * 2, rhBot.y - rhTop.y);

          ctx.fillStyle = shadeBrass(BRASS_BRIGHT, 0.72 + chimes.ambientWarmth * 0.34, slvW * 0.58);
          ctx.beginPath();
          ctx.ellipse(rhTop.x, rhTop.y, rhW, rhRy, 0, 0, Math.PI * 2);
          ctx.fill();

          // Crisp metallic bottom bevel highlight
          ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.74 + chimes.ambientWarmth * 0.32, slvW * 0.56, 0.68);
          ctx.lineWidth = Math.max(0.9, rhMid.scale * 0.012);
          ctx.beginPath();
          ctx.ellipse(rhBot.x, rhBot.y, rhW, rhRy, 0, 0.06, Math.PI - 0.06);
          ctx.stroke();

          // 3) Upper sleeve rising cleanly OUT of the center of the collar ferrule's top face
          ctx.fillStyle = slvGrad;
          ctx.beginPath();
          ctx.moveTo(rhTop.x - swAtCollar, rhTop.y);
          ctx.lineTo(sTop.x - swTop, sTop.y);
          ctx.lineTo(sTop.x + swTop, sTop.y);
          ctx.lineTo(rhTop.x + swAtCollar, rhTop.y);
          ctx.ellipse(rhTop.x, rhTop.y, swAtCollar, holeRy, 0, 0, Math.PI);
          ctx.closePath();
          ctx.fill();

          // Subtle front crease where the sleeve seats into the collar top face
          ctx.strokeStyle = shadeBrass(BRASS_DARK, 0.46, slvW * 0.24, 0.58);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.ellipse(rhTop.x, rhTop.y, swAtCollar, holeRy, 0, 0.06, Math.PI - 0.06);
          ctx.stroke();
        } else {
          // Looking from eye-level or below: full sleeve first, ferrule wraps in front
          ctx.fillStyle = slvGrad;
          ctx.beginPath();
          ctx.moveTo(sBot.x - swBot, sBot.y);
          ctx.lineTo(sTop.x - swTop, sTop.y);
          ctx.lineTo(sTop.x + swTop, sTop.y);
          ctx.lineTo(sBot.x + swBot, sBot.y);
          ctx.closePath();
          ctx.fill();
          drawSleeveBottomLip();

          // Ferrule body wall
          ctx.fillStyle = ferruleGrad;
          ctx.beginPath();
          ctx.ellipse(rhBot.x, rhBot.y, rhW, rhRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(rhMid.x - rhW, rhTop.y, rhW * 2, rhBot.y - rhTop.y);

          // Crisp metallic bottom bevel highlight
          ctx.strokeStyle = shadeBrass(BRASS_BRIGHT, 0.74 + chimes.ambientWarmth * 0.32, slvW * 0.56, 0.68);
          ctx.lineWidth = Math.max(0.9, rhMid.scale * 0.012);
          ctx.beginPath();
          ctx.ellipse(rhBot.x, rhBot.y, rhW, rhRy, 0, 0.06, Math.PI - 0.06);
          ctx.stroke();
        }

        // Stationary large embossed 8-pointed brass star mounted front-and-center
        drawChimeCenterStar();

        // 4. Front elements in front of central brass spire (strictly sorted by camera Z)
        drawCarouselSpokes("front");
        drawCarouselRing("front");
        for (const item of frontItems) item.draw();

        // 5. Turbine wheel with scalloped blades & running cherub top finial
        drawChimeTurbine();

        // Rising warm convection plumes & smoke wisps
        drawChimeAirflow();
        if (chimes.smoke.length > 0) {
          ctx.save();
          for (const s of chimes.smoke) {
            const lr = s.life / s.maxLife;
            const proj = project(s.x, s.y, s.z);
            const rad = Math.max(3, s.size * proj.scale);
            const sg = ctx.createRadialGradient(proj.x, proj.y, 0, proj.x, proj.y, rad);
            sg.addColorStop(0, `rgba(218, 206, 194, ${(1 - lr) * 0.26})`);
            sg.addColorStop(1, "rgba(180, 168, 158, 0)");
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(proj.x, proj.y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }


  return {
    CHIME_NUM_CANDLES,
    state: chimes,
    step: stepChimes,
    render: renderChimes,
    spawnSmoke: spawnChimeSmoke,
  };
};
