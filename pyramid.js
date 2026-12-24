/**
 * Weihnachtspyramide (Traditional Wooden Christmas Pyramid) Simulation
 * Isolated from index.html so it can be edited independently.
 */
window.createPyramidSim = function createPyramidSim(shared) {
  "use strict";

  const {
    ctx,
    camera,
    state,
    PALETTE,
    shadeColor,
    hexToAngle,
    softNoise,
    project,
    toCamXZ,
    updateAudio,
  } = shared;

      /* =====================================================================
       * Simulation State
       * ===================================================================== */
      const NUM_CANDLES = 6;
      const BASE_RADIUS = 1.68;
      const CANDLE_RING_R = 1.56;
      const PILLAR_RING_R = 1.24;
      const FAN_Y = 3.68;
      const FAN_RADIUS = 1.58;
      const NUM_BLADES = 12;

      const TIERS = [
        { y: 0.44, radius: 1.06, thickness: 0.085, kind: "village" },
        { y: 1.48, radius: 0.84, thickness: 0.075, kind: "reindeer" },
        { y: 2.48, radius: 0.62, thickness: 0.068, kind: "stars" },
      ];

      /* =====================================================================
       * Pre-built Tier Decorations (Procedural Wooden Figures)
       * ===================================================================== */
      const tierProps = {
        village: [
          { type: "house", angle: 0.2, r: 0.58, scale: 1.02, roof: "crimson" },
          { type: "pine", angle: 0.92, r: 0.72, scale: 1.06 },
          { type: "pine", angle: 1.38, r: 0.44, scale: 0.76 },
          { type: "house", angle: 2.25, r: 0.56, scale: 0.92, roof: "walnut" },
          { type: "pine", angle: 3.05, r: 0.72, scale: 0.98 },
          { type: "snowman", angle: 3.68, r: 0.58, scale: 0.95 },
          { type: "house", angle: 4.35, r: 0.58, scale: 0.96, roof: "crimson" },
          { type: "pine", angle: 5.05, r: 0.68, scale: 1.05 },
          { type: "pine", angle: 5.58, r: 0.48, scale: 0.82 },
        ],
        reindeer: [
          { type: "reindeer", angle: 0.0, r: 0.52, scale: 1.02 },
          { type: "pine", angle: 0.88, r: 0.48, scale: 0.88 },
          { type: "reindeer", angle: 2.09, r: 0.52, scale: 0.98 },
          { type: "pine", angle: 2.98, r: 0.48, scale: 0.82 },
          { type: "reindeer", angle: 4.19, r: 0.52, scale: 1.0 },
          { type: "pine", angle: 5.08, r: 0.46, scale: 0.85 },
        ],
        stars: [
          { type: "star", angle: 0.0, r: 0.41, scale: 1.05 },
          { type: "pine", angle: 1.05, r: 0.42, scale: 0.7 },
          { type: "star", angle: 2.09, r: 0.41, scale: 1.05 },
          { type: "pine", angle: 3.14, r: 0.42, scale: 0.7 },
          { type: "star", angle: 4.19, r: 0.41, scale: 1.05 },
          { type: "pine", angle: 5.24, r: 0.42, scale: 0.7 },
        ],
      };

      /* =====================================================================
       * Convection Particles & Smoke
       * ===================================================================== */
      function spawnHeatParticle(candle) {
        state.particles.push({
          x: candle.x + candle.swayX * 0.06 + (Math.random() - 0.5) * 0.08,
          y: candle.baseY + candle.height + 0.18,
          z: candle.z + candle.swayZ * 0.06 + (Math.random() - 0.5) * 0.08,
          vx: state.wind.x * (0.28 + Math.random() * 0.22) + (Math.random() - 0.5) * 0.08,
          vy: 0.78 + Math.random() * 0.55,
          vz: state.wind.z * (0.28 + Math.random() * 0.22) + (Math.random() - 0.5) * 0.08,
          life: 0,
          maxLife: 2.6 + Math.random() * 1.8,
          size: 0.02 + Math.random() * 0.028,
          ember: Math.random() < 0.22,
          phase: Math.random() * Math.PI * 2,
        });
      }

      function spawnSmokePuff(candle, count = 1) {
        for (let i = 0; i < count; i++) {
          state.smoke.push({
            x: candle.x + (Math.random() - 0.5) * 0.05,
            y: candle.baseY + candle.height + 0.09,
            z: candle.z + (Math.random() - 0.5) * 0.05,
            vx: state.wind.x * 0.42 + (Math.random() - 0.5) * 0.09,
            vy: 0.38 + Math.random() * 0.24,
            vz: state.wind.z * 0.42 + (Math.random() - 0.5) * 0.06,
            life: 0,
            maxLife: 1.5 + Math.random() * 1.2,
            size: 0.05 + Math.random() * 0.05,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      /* Smooth non-repeating 1D pseudo-noise for organic flicker & breeze gusts */
      /* =====================================================================
       * Physics & Simulation Step
       * ===================================================================== */
      function stepSimulation(dt) {
        state.time += dt;
        const t = state.time;

        // Fluctuating wind field that slowly shifts direction, breathes in calm lulls,
        // and sends occasional gentle gusting eddies sweeping across the pyramid.
        const windAngle =
          t * 0.16 +
          Math.sin(t * 0.27 + 0.8) * 1.35 +
          Math.sin(t * 0.11 + 2.6) * 0.9;
        const gustWave = Math.max(
          0,
          Math.pow(0.5 + 0.5 * Math.sin(t * 0.38 + Math.sin(t * 0.19) * 1.4), 2.1)
        );
        // Occasional sharper puff/gust burst for expressive, dramatic flame flickers
        const gustBurst = Math.pow(
          Math.max(0, Math.sin(t * 0.62 + Math.sin(t * 0.23) * 1.8)),
          4.5
        );
        const eddy = 0.72 + 0.28 * softNoise(t * 0.95 + 3.2);
        const baseWind = state.draft * 1.05;
        const windSpeed =
          baseWind * (0.28 + 0.95 * gustWave + 1.15 * gustBurst) * eddy +
          (state.draft > 0.01 ? 0.045 * (0.5 + 0.5 * softNoise(t * 1.25)) : 0);

        state.wind.angle = windAngle;
        state.wind.gust = Math.min(1.6, gustWave + gustBurst * 0.9);
        state.wind.speed = windSpeed;
        state.wind.x = Math.cos(windAngle) * windSpeed;
        state.wind.z = Math.sin(windAngle) * windSpeed;

        let totalHeat = 0;
        for (let i = 0; i < state.candles.length; i++) {
          const c = state.candles[i];
          const target = c.lit ? 1 : 0;
          const rampRate = c.lit ? 4.2 : 6.0;
          c.intensity += (target - c.intensity) * Math.min(1, dt * rampRate);

          if (c.emberGlow > 0) {
            c.emberGlow = Math.max(0, c.emberGlow - dt * 0.45);
          }

          // Spatially delayed breeze so a gust sweeps across the candles one side to the other
          const windProj = c.x * Math.cos(windAngle) + c.z * Math.sin(windAngle);
          const sweepPhase = t * 1.45 - windProj * 0.9;
          const localGust =
            0.52 +
            0.52 * Math.sin(sweepPhase) +
            0.28 * softNoise(t * 2.6 + c.phase * 1.1);
          const localMag = Math.max(0, windSpeed * localGust);
          const localDirAngle = windAngle + softNoise(t * 1.25 + c.phase * 1.7) * 0.48;

          c.localWindX = Math.cos(localDirAngle) * localMag;
          c.localWindZ = Math.sin(localDirAngle) * localMag;
          c.gustPulse = Math.min(2.0, localMag * 2.4 + gustBurst * 0.55);

          // Organic multi-frequency flicker with exaggerated surges & dips when gusts blow
          const baseFlicker =
            0.94 +
            0.075 * softNoise(t * 5.2 + c.phase) +
            0.045 * softNoise(t * 13.7 + c.phase * 2.1);
          const flutter =
            (0.065 + localMag * 0.62) * softNoise(t * 19.5 + c.phase * 3.1);
          const flareDip =
            gustBurst * state.draft * 0.48 * Math.sin(t * 14.2 + c.phase * 1.9);
          c.flicker = Math.max(0.42, Math.min(1.48, baseFlicker + flutter + flareDip));

          // Flame stretches dramatically upward in recovery & ducks slightly when blown sideways
          const calmStretch = 1.0 + 0.1 * softNoise(t * 4.1 + c.phase * 1.5);
          const windLean = Math.hypot(c.swayX, c.swayZ);
          const targetStretch = Math.max(
            0.66,
            Math.min(1.42, calmStretch - windLean * 0.18 + Math.abs(flutter) * 0.34 + gustBurst * state.draft * 0.18)
          );
          c.stretch += (targetStretch - c.stretch) * Math.min(1, dt * 12);

          // Spring-damped flame tip sway so gusts produce a lively whip & rebound smoothly
          const targetSwayX =
            c.localWindX * 2.05 +
            (0.08 + localMag * 0.28) * softNoise(t * 7.4 + c.phase);
          const targetSwayZ =
            c.localWindZ * 2.05 +
            (0.055 + localMag * 0.22) * softNoise(t * 6.3 + c.phase * 1.8 + 1.2);

          const stiffness = 68;
          const damping = 7.8;
          c.swayVelX += ((targetSwayX - c.swayX) * stiffness - c.swayVelX * damping) * dt;
          c.swayVelZ += ((targetSwayZ - c.swayZ) * stiffness - c.swayVelZ * damping) * dt;
          c.swayX = Math.max(-1.28, Math.min(1.28, c.swayX + c.swayVelX * dt));
          c.swayZ = Math.max(-1.28, Math.min(1.28, c.swayZ + c.swayVelZ * dt));

          // Lower-flame belly leans less than the tip for a natural curved teardrop shape
          c.midSwayX += (c.swayX * 0.4 - c.midSwayX) * Math.min(1, dt * 15);
          c.midSwayZ += (c.swayZ * 0.4 - c.midSwayZ) * Math.min(1, dt * 15);

          totalHeat += c.intensity * c.flicker;

          // Emit rising thermal particles (slightly denser during breezy gusts)
          const emitRate = (state.showAirflow ? 10.5 : 3.4) + localMag * 6.5;
          if (c.intensity > 0.25 && Math.random() < dt * emitRate * c.intensity) {
            spawnHeatParticle(c);
          }

          // Emit gentle smoke from recently extinguished wick
          if (!c.lit && c.emberGlow > 0.08 && Math.random() < dt * 11 * c.emberGlow) {
            spawnSmokePuff(c, 1);
          }
        }

        // Smooth ambient warmth for room lighting
        const targetWarmth = Math.min(1, totalHeat / 5.2);
        state.ambientWarmth += (targetWarmth - state.ambientWarmth) * Math.min(1, dt * 3.2);

        // Rotational dynamics:
        // Torque peaks near 35-42 deg, is 0 at 0 deg and 90 deg, reverses for negative angles.
        const pitchRad = (state.bladePitchDeg * Math.PI) / 180;
        const pitchFactor = Math.sin(2 * pitchRad) * (0.88 + 0.12 * Math.cos(pitchRad));

        // Periodic shifting room air currents gently wax and wane how cleanly the updraft catches the blades
        const updraftWave = 0.68 + 0.32 * softNoise(t * 0.24 + 0.7);
        const plumeAlignment = Math.max(0.28, (1 - windSpeed * 0.58) * updraftWave);
        const turbulence =
          softNoise(t * 1.45) * 0.16 * (0.14 + windSpeed * 2.1);

        const inertia = 2.85;
        // Matches mirrored blade pitch in drawTurbineFan(): for +pitch, the trailing (-tan)
        // edge is higher so rising heat (+Y) hits the underside and pushes the wheel toward +tan.
        const torqueDrive = totalHeat * 0.46 * pitchFactor * plumeAlignment;

        // Viscous + quadratic air drag + tiny wooden pivot Coulomb friction
        const viscousDrag = 0.78 * state.omega;
        const quadDrag = 0.28 * Math.abs(state.omega) * state.omega;
        const coulombFriction =
          Math.abs(state.omega) > 0.008 ? 0.085 * Math.sign(state.omega) : 0;

        const netTorque = torqueDrive - viscousDrag - quadDrag - coulombFriction + turbulence * 0.35;
        state.omega += (netTorque / inertia) * dt;

        // Settle cleanly to 0 when candles are off and wheel is nearly stopped
        if (Math.abs(torqueDrive) < 0.04 && Math.abs(state.omega) < 0.012) {
          state.omega *= Math.max(0, 1 - dt * 5);
        }

        state.angle += state.omega * dt;

        // Update thermal particles riding the fluctuating wind field
        for (let i = state.particles.length - 1; i >= 0; i--) {
          const p = state.particles[i];
          p.life += dt;
          if (p.life >= p.maxLife || p.y > 5.05) {
            state.particles.splice(i, 1);
            continue;
          }
          const heightFactor = Math.min(1.4, (p.y - 0.6) * 0.36);
          const nearFan = Math.exp(-Math.pow((p.y - FAN_Y) / 0.5, 2));
          const swirlFactor = state.omega * nearFan * 0.42;
          const r = Math.hypot(p.x, p.z) || 0.001;
          const tangX = -p.z / r;
          const tangZ = p.x / r;

          p.x += (p.vx + tangX * swirlFactor + state.wind.x * (0.45 + heightFactor) + Math.sin(t * 2.6 + p.phase) * 0.08) * dt;
          p.y += p.vy * dt;
          p.z += (p.vz + tangZ * swirlFactor + state.wind.z * (0.45 + heightFactor) + Math.cos(t * 2.3 + p.phase) * 0.07) * dt;
        }

        // Update smoke particles riding the fluctuating wind field
        for (let i = state.smoke.length - 1; i >= 0; i--) {
          const s = state.smoke[i];
          s.life += dt;
          if (s.life >= s.maxLife) {
            state.smoke.splice(i, 1);
            continue;
          }
          s.x += (s.vx + state.wind.x * 0.85 + Math.sin(t * 3.1 + s.phase) * 0.14) * dt;
          s.y += s.vy * dt;
          s.z += (s.vz + state.wind.z * 0.85 + Math.cos(t * 2.6 + s.phase) * 0.1) * dt;
          s.size += dt * 0.065;
        }

        updateAudio(dt, totalHeat);
      }

      /* =====================================================================
       * Lighting Helper: Compute Candle Warmth at Any 3D Point
       * ===================================================================== */
      function sampleCandleWarmth(x, y, z) {
        let warmth = 0;
        for (let i = 0; i < state.candles.length; i++) {
          const c = state.candles[i];
          if (c.intensity < 0.01) continue;
          const fy = c.baseY + c.height + 0.12;
          const dx = x - c.x;
          const dy = y - fy;
          const dz = z - c.z;
          const d2 = dx * dx + dy * dy * 0.72 + dz * dz + 0.55;
          warmth += (c.intensity * c.flicker * 0.75) / d2;
        }
        return Math.min(1.35, warmth);
      }

      /* =====================================================================
       * Drawing Primitives
       * ===================================================================== */
      function drawBackground() {
        const w = state.ambientWarmth;
        const cx = shared.viewW * 0.5;
        const cy = shared.viewH * 0.49;

        // Cozy dark night room base gradient
        const bg = ctx.createRadialGradient(cx, cy, shared.viewH * 0.05, cx, cy, Math.max(shared.viewW, shared.viewH) * 0.78);
        if (w > 0.01) {
          bg.addColorStop(0, shadeColor([56, 31, 17], 0.35 + w * 0.65, w * 0.25));
          bg.addColorStop(0.32, shadeColor([34, 19, 13], 0.42 + w * 0.48, w * 0.12));
          bg.addColorStop(0.68, "#120c0a");
          bg.addColorStop(1, "#070505");
        } else {
          bg.addColorStop(0, "#1c181d");
          bg.addColorStop(0.5, "#0d0b0e");
          bg.addColorStop(1, "#050406");
        }
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, shared.viewW, shared.viewH);

        // Soft distant room bokeh
        if (w > 0.05) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          for (const b of state.bokeh) {
            const pulse = 0.75 + 0.25 * Math.sin(state.time * b.speed + b.phase);
            const gx = b.x * shared.viewW;
            const gy = b.y * shared.viewH;
            const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, b.r);
            g.addColorStop(0, `rgba(255, 178, 92, ${b.alpha * pulse * w})`);
            g.addColorStop(1, "rgba(255, 140, 50, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(gx, gy, b.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Tabletop plane & warm pool of candlelight
        const tableEdge = project(0, 0, -2.5);
        const tableCenter = project(0, 0, 0);
        const tableY = Math.max(tableEdge.y, shared.viewH * 0.66);

        const tableGrad = ctx.createLinearGradient(0, tableY, 0, shared.viewH);
        tableGrad.addColorStop(0, shadeColor([36, 22, 14], 0.35 + w * 0.52, w * 0.14));
        tableGrad.addColorStop(0.45, shadeColor([24, 15, 10], 0.32 + w * 0.35, w * 0.06));
        tableGrad.addColorStop(1, "#0b0705");
        ctx.fillStyle = tableGrad;
        ctx.fillRect(0, tableY, shared.viewW, shared.viewH - tableY);

        // Soft tabletop glow beneath the pyramid
        if (w > 0.02) {
          const poolR = tableCenter.scale * 2.95;
          const pool = ctx.createRadialGradient(
            tableCenter.x,
            tableCenter.y + 8,
            poolR * 0.08,
            tableCenter.x,
            tableCenter.y + 10,
            poolR
          );
          pool.addColorStop(0, `rgba(255, 172, 74, ${0.26 * w})`);
          pool.addColorStop(0.45, `rgba(218, 120, 42, ${0.11 * w})`);
          pool.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.save();
          ctx.translate(tableCenter.x, tableCenter.y + 10);
          ctx.scale(1, 0.24);
          ctx.translate(-tableCenter.x, -(tableCenter.y + 10));
          ctx.fillStyle = pool;
          ctx.beginPath();
          ctx.arc(tableCenter.x, tableCenter.y + 10, poolR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Ground contact shadow right under base
        const baseShadowR = tableCenter.scale * 1.9;
        ctx.save();
        ctx.translate(tableCenter.x, tableCenter.y + 6);
        ctx.scale(1, 0.22);
        const sg = ctx.createRadialGradient(0, 0, baseShadowR * 0.2, 0, 0, baseShadowR);
        sg.addColorStop(0, "rgba(0, 0, 0, 0.65)");
        sg.addColorStop(0.65, "rgba(0, 0, 0, 0.28)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, baseShadowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      /**
       * Draws a 3D regular polygon prism (used for the hexagonal base plinth).
       */
      function drawPolygonPrism(yBottom, yTop, radius, sides, angleOffset, topColor, sideBaseColor, trimColor) {
        const topPts = [];
        const botPts = [];
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2 + angleOffset;
          const x = Math.cos(a) * radius;
          const z = Math.sin(a) * radius;
          topPts.push({ p: project(x, yTop, z), x, z, a });
          botPts.push({ p: project(x, yBottom, z), x, z, a });
        }

        // Draw visible front side faces (in camera space so 360° orbit sorts cleanly)
        const faces = [];
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          const mx = (topPts[i].x + topPts[j].x) * 0.5;
          const mz = (topPts[i].z + topPts[j].z) * 0.5;
          const cam = toCamXZ(mx, mz);
          if (cam.z > -0.25) {
            faces.push({ i, j, mx, mz, camX: cam.x, camZ: cam.z, depth: cam.z });
          }
        }
        faces.sort((a, b) => a.depth - b.depth);

        for (const f of faces) {
          const warmth = sampleCandleWarmth(f.mx, (yBottom + yTop) * 0.5, f.mz);
          const normDot = Math.max(0.22, (f.camZ / radius) * 0.65 + (f.camX / radius) * 0.25 + 0.42);
          ctx.beginPath();
          ctx.moveTo(topPts[f.i].p.x, topPts[f.i].p.y);
          ctx.lineTo(topPts[f.j].p.x, topPts[f.j].p.y);
          ctx.lineTo(botPts[f.j].p.x, botPts[f.j].p.y);
          ctx.lineTo(botPts[f.i].p.x, botPts[f.i].p.y);
          ctx.closePath();
          ctx.fillStyle = shadeColor(sideBaseColor, 0.28 + normDot * 0.48, warmth * 0.45);
          ctx.fill();
          ctx.strokeStyle = "rgba(20, 10, 5, 0.42)";
          ctx.lineWidth = 0.8;
          ctx.stroke();

          if (trimColor) {
            // Subtle painted gold/crimson inlay stripe along the beveled rim
            const midTopI = project(topPts[f.i].x, yBottom + (yTop - yBottom) * 0.62, topPts[f.i].z);
            const midTopJ = project(topPts[f.j].x, yBottom + (yTop - yBottom) * 0.62, topPts[f.j].z);
            ctx.beginPath();
            ctx.moveTo(midTopI.x, midTopI.y);
            ctx.lineTo(midTopJ.x, midTopJ.y);
            ctx.strokeStyle = shadeColor(trimColor, 0.45 + normDot * 0.4, warmth * 0.55, 0.9);
            ctx.lineWidth = 2.0;
            ctx.stroke();
          }
        }

        // Top face
        const centerWarmth = sampleCandleWarmth(0, yTop, 0);
        ctx.beginPath();
        topPts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.p.x, pt.p.y);
          else ctx.lineTo(pt.p.x, pt.p.y);
        });
        ctx.closePath();
        ctx.fillStyle = shadeColor(topColor, 0.42 + state.ambientWarmth * 0.44, centerWarmth * 0.42);
        ctx.fill();
        ctx.strokeStyle = shadeColor(PALETTE.gold, 0.5 + state.ambientWarmth * 0.35, centerWarmth * 0.4, 0.45);
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      /**
       * Draws a turned wooden disc (tier platform or upper crown ring).
       * Automatically switches between top-face and bottom-face rendering
       * depending on whether the camera is above or below the disc.
       */
      function drawDisc(yTop, radius, thickness, topColor, rimColor, goldStripe = true) {
        const segs = 40;
        const yBot = yTop - thickness;
        // Only show the underside once the camera is genuinely below the bottom face plane
        const viewingFromBelow = camera.posY < yBot;

        const topPts = [];
        const botPts = [];
        // Offset sampling by -camera.yaw so indices 0..segs/2 always trace the camera-facing rim
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2 - camera.yaw;
          const x = Math.cos(a) * radius;
          const z = Math.sin(a) * radius;
          topPts.push(project(x, yTop, z));
          botPts.push(project(x, yBot, z));
        }

        const cp = project(0, viewingFromBelow ? yBot : yTop, 0);
        const rx = Math.max(6, radius * cp.scale);
        const centerW = sampleCandleWarmth(0, viewingFromBelow ? yBot : yTop, radius * 0.4);
        const ry = Math.max(4, rx * Math.abs(camera.pitchSin) * 1.15);

        const drawSkirt = () => {
          const sideGrad = ctx.createLinearGradient(cp.x - rx, 0, cp.x + rx, 0);
          sideGrad.addColorStop(0, shadeColor(rimColor, 0.36 + state.ambientWarmth * 0.3, centerW * 0.35));
          sideGrad.addColorStop(0.5, shadeColor(rimColor, 0.62 + state.ambientWarmth * 0.38, centerW * 0.52));
          sideGrad.addColorStop(1, shadeColor(rimColor, 0.32 + state.ambientWarmth * 0.28, centerW * 0.35));

          ctx.beginPath();
          for (let i = 0; i <= segs / 2; i++) {
            const p = topPts[i];
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          for (let i = segs / 2; i >= 0; i--) {
            ctx.lineTo(botPts[i].x, botPts[i].y);
          }
          ctx.closePath();
          ctx.fillStyle = sideGrad;
          ctx.fill();

          if (goldStripe) {
            ctx.beginPath();
            for (let i = 0; i <= segs / 2; i++) {
              const a = (i / segs) * Math.PI * 2 - camera.yaw;
              const p = project(Math.cos(a) * radius, yTop - thickness * 0.5, Math.sin(a) * radius);
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = shadeColor(PALETTE.gold, 0.48 + state.ambientWarmth * 0.4, centerW * 0.5, 0.72);
            ctx.lineWidth = Math.max(1.2, cp.scale * 0.015);
            ctx.stroke();
          }
        };

        if (viewingFromBelow) {
          // From below: warm candle-lit underside sits behind the front cylindrical rim
          const botGrad = ctx.createRadialGradient(cp.x, cp.y + ry * 0.1, rx * 0.08, cp.x, cp.y, rx);
          botGrad.addColorStop(0, shadeColor(rimColor, 0.34 + state.ambientWarmth * 0.46, centerW * 0.62));
          botGrad.addColorStop(0.75, shadeColor(rimColor, 0.28 + state.ambientWarmth * 0.38, centerW * 0.48));
          botGrad.addColorStop(1, shadeColor(PALETTE.walnutDark, 0.26 + state.ambientWarmth * 0.28, centerW * 0.32));

          ctx.beginPath();
          for (let i = 0; i < segs; i++) {
            const p = botPts[i];
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.fillStyle = botGrad;
          ctx.fill();

          // Front rim skirt sits cleanly in front of both the underside and objects above
          drawSkirt();
        } else {
          // From above: front rim skirt first, then top surface
          drawSkirt();

          const topGrad = ctx.createRadialGradient(cp.x, cp.y - ry * 0.15, rx * 0.08, cp.x, cp.y, rx);
          topGrad.addColorStop(0, shadeColor(topColor, 0.52 + state.ambientWarmth * 0.44, centerW * 0.45));
          topGrad.addColorStop(0.76, shadeColor(topColor, 0.38 + state.ambientWarmth * 0.38, centerW * 0.35));
          topGrad.addColorStop(1, shadeColor(PALETTE.walnutLight, 0.34 + state.ambientWarmth * 0.28, centerW * 0.25));

          ctx.beginPath();
          for (let i = 0; i < segs; i++) {
            const p = topPts[i];
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.fillStyle = topGrad;
          ctx.fill();
        }
      }

      /**
       * Draws a turned outer wooden support pillar with decorative bead collars.
       */
      function drawPillar(theta) {
        const bx = Math.cos(theta) * PILLAR_RING_R;
        const bz = Math.sin(theta) * PILLAR_RING_R;
        const tx = Math.cos(theta) * (PILLAR_RING_R * 0.88);
        const tz = Math.sin(theta) * (PILLAR_RING_R * 0.88);

        const pBot = project(bx, 0.2, bz);
        const pTop = project(tx, 3.24, tz);
        const warmth = sampleCandleWarmth(bx, 1.4, bz);
        const facing = Math.max(0.28, (bz / PILLAR_RING_R) * 0.45 + 0.55);
        const width = Math.max(3, pBot.scale * 0.056);

        // Main turned shaft
        const grad = ctx.createLinearGradient(pBot.x - width, 0, pBot.x + width, 0);
        grad.addColorStop(0, shadeColor(PALETTE.walnutDark, 0.34 + state.ambientWarmth * 0.25, warmth * 0.3));
        grad.addColorStop(0.45, shadeColor(PALETTE.birchLight, 0.45 + facing * 0.38, warmth * 0.55));
        grad.addColorStop(1, shadeColor(PALETTE.walnutDark, 0.3 + state.ambientWarmth * 0.2, warmth * 0.25));

        ctx.beginPath();
        ctx.moveTo(pBot.x - width * 0.58, pBot.y);
        ctx.lineTo(pTop.x - width * 0.42, pTop.y);
        ctx.lineTo(pTop.x + width * 0.42, pTop.y);
        ctx.lineTo(pBot.x + width * 0.58, pBot.y);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // Decorative carved rings/collars along pillar
        const collarTs = [0.1, 0.34, 0.62, 0.88];
        for (const u of collarTs) {
          const cx = bx + (tx - bx) * u;
          const cy = 0.2 + (3.24 - 0.2) * u;
          const cz = bz + (tz - bz) * u;
          const cp = project(cx, cy, cz);
          const cw = width * 0.92;
          const ch = Math.max(2.2, cp.scale * 0.032);
          ctx.fillStyle = shadeColor(u === 0.88 ? PALETTE.gold : PALETTE.walnutLight, 0.46 + facing * 0.35, warmth * 0.55);
          ctx.beginPath();
          ctx.ellipse(cp.x, cp.y, cw, ch, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /**
       * Draws the central vertical walnut drive spindle between two heights.
       */
      function drawSpindleSegment(y0, y1) {
        const p0 = project(0, y0, 0);
        const p1 = project(0, y1, 0);
        const w = Math.max(3.5, p0.scale * 0.068);
        const warmth = sampleCandleWarmth(0, (y0 + y1) * 0.5, 0);

        const grad = ctx.createLinearGradient(p0.x - w, 0, p0.x + w, 0);
        grad.addColorStop(0, shadeColor(PALETTE.walnutDark, 0.32, warmth * 0.25));
        grad.addColorStop(0.45, shadeColor(PALETTE.walnutLight, 0.52 + state.ambientWarmth * 0.3, warmth * 0.52));
        grad.addColorStop(1, shadeColor(PALETTE.walnutDark, 0.26, warmth * 0.2));

        ctx.fillStyle = grad;
        ctx.fillRect(p0.x - w * 0.5, p1.y, w, p0.y - p1.y);

        // Subtle spiral lathe highlight hinting at rotation
        const stripeY = y0 + (y1 - y0) * 0.5;
        const ps = project(0, stripeY, 0);
        ctx.fillStyle = shadeColor(PALETTE.gold, 0.46 + state.ambientWarmth * 0.32, warmth * 0.45, 0.65);
        ctx.fillRect(ps.x - w * 0.58, ps.y - 2, w * 1.16, 4);
      }

      /**
       * Draws a carved 3D wooden reindeer oriented tangentially along the rotating tier.
       * All body parts, legs, ears, and branched antlers are projected in 3D and depth-sorted
       * so it turns smoothly through profile, 3/4, front, and rear views with zero snapping.
       */
      function drawReindeer3D(tierY, worldAngle, radius, propScale, light, warmth) {
        const cx = Math.cos(worldAngle) * radius;
        const cz = Math.sin(worldAngle) * radius;

        // Orthonormal local frame tangent to the tier circle:
        // fwd = direction of positive angle rotation (walking around the pyramid)
        // out = radial outward direction (reindeer's left/right side)
        const fwdX = -Math.sin(worldAngle);
        const fwdZ = Math.cos(worldAngle);
        const outX = Math.cos(worldAngle);
        const outZ = Math.sin(worldAngle);

        const toWorld = (fwd, up, side) => {
          const f = fwd * propScale;
          const u = up * propScale;
          const r = side * propScale;
          return project(
            cx + fwdX * f + outX * r,
            tierY + u,
            cz + fwdZ * f + outZ * r
          );
        };

        const woodBody = shadeColor(PALETTE.walnutLight, light * 1.06, warmth * 0.55);
        const woodShade = shadeColor(PALETTE.walnutDark, light * 0.96, warmth * 0.36);
        const woodHighlight = shadeColor(PALETTE.birchMid, light * 1.04, warmth * 0.58);
        const antlerCol = shadeColor(PALETTE.gold, light * 1.12, warmth * 0.52);
        const collarCol = shadeColor(PALETTE.crimson, light * 1.04, warmth * 0.48);
        const noseCol = shadeColor(PALETTE.walnutDark, light * 0.72, warmth * 0.18);

        const drawSeg = (a, b, rWorld, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.2, rWorld * propScale * ((a.scale + b.scale) * 0.5));
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        };

        const drawBall = (p, rWorld, color) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1.1, rWorld * propScale * p.scale), 0, Math.PI * 2);
          ctx.fill();
        };

        // Collect all 3D primitives with their average camera depth for clean sorting
        const parts = [];
        const addSeg = (p1, p2, r, col, bias = 0) => {
          parts.push({
            depth: (p1.depth + p2.depth) * 0.5 + bias,
            draw: () => drawSeg(p1, p2, r, col),
          });
        };
        const addBall = (p, r, col, bias = 0) => {
          parts.push({
            depth: p.depth + bias,
            draw: () => drawBall(p, r, col),
          });
        };

        // Four carved legs in a gentle prancing/trotting stance (two left, two right)
        const legDefs = [
          // [hipFwd, hipUp, hipSide, kneeFwd, kneeUp, hoofFwd, hoofUp, sideSign]
          [-0.105, 0.16, -0.036, -0.125, 0.082, -0.135, 0.008, -1], // back right
          [-0.092, 0.16,  0.036, -0.082, 0.082, -0.072, 0.008,  1], // back left
          [ 0.088, 0.165, -0.035, 0.115, 0.092,  0.125, 0.014, -1], // front right
          [ 0.095, 0.165,  0.035, 0.078, 0.082,  0.068, 0.008,  1], // front left
        ];
        for (const [hf, hu, hs, kf, ku, ff, fu] of legDefs) {
          const hip = toWorld(hf, hu, hs);
          const knee = toWorld(kf, ku, hs * 0.96);
          const hoof = toWorld(ff, fu, hs * 0.92);
          const legCol = hs > 0 ? woodBody : woodShade;
          addSeg(hip, knee, 0.024, legCol);
          addSeg(knee, hoof, 0.019, legCol);
          addBall(hoof, 0.013, noseCol, -0.005);
        }

        // Sculpted wooden torso (overlapping spheres along the spine so it foreshortens smoothly)
        const rump = toWorld(-0.108, 0.184, 0);
        const midBack = toWorld(-0.005, 0.180, 0);
        const chest = toWorld(0.092, 0.192, 0);
        addBall(rump, 0.056, woodShade, 0.004);
        addBall(midBack, 0.054, woodBody, 0.002);
        addBall(chest, 0.058, woodHighlight, 0.0);

        // Short fluffy pale tail at the rear
        const tailBase = toWorld(-0.155, 0.205, 0);
        const tailTip = toWorld(-0.185, 0.228, 0);
        addSeg(tailBase, tailTip, 0.026, shadeColor(PALETTE.birchLight, light * 1.05, warmth * 0.42));

        // Neck & painted crimson collar ribbon
        const neckBase = toWorld(0.102, 0.205, 0);
        const neckTop = toWorld(0.142, 0.305, 0);
        addSeg(neckBase, neckTop, 0.052, woodBody);

        const collarA = toWorld(0.114, 0.236, -0.036);
        const collarB = toWorld(0.128, 0.242, 0.0);
        const collarC = toWorld(0.114, 0.236, 0.036);
        addSeg(collarA, collarB, 0.018, collarCol, -0.012);
        addSeg(collarB, collarC, 0.018, collarCol, -0.012);

        // Sculpted head & forward-pointing snout
        const head = toWorld(0.152, 0.318, 0);
        const snout = toWorld(0.214, 0.304, 0);
        const nose = toWorld(0.228, 0.305, 0);
        addBall(head, 0.044, woodHighlight, -0.004);
        addSeg(head, snout, 0.032, woodBody, -0.005);
        addBall(nose, 0.015, noseCol, -0.012);

        // Pair of ears & branched 3D golden antlers fanning outward left & right
        for (const side of [-1, 1]) {
          // Ear
          const earBase = toWorld(0.132, 0.336, side * 0.022);
          const earTip = toWorld(0.110, 0.372, side * 0.046);
          addSeg(earBase, earTip, 0.015, woodShade, -0.006);

          // Main antler beam (sweeps up, back, and outward)
          const antBase = toWorld(0.145, 0.348, side * 0.018);
          const antMid = toWorld(0.135, 0.402, side * 0.056);
          const antTip = toWorld(0.112, 0.448, side * 0.082);
          const browTip = toWorld(0.172, 0.414, side * 0.068);
          const rearTine = toWorld(0.098, 0.422, side * 0.062);

          addSeg(antBase, antMid, 0.013, antlerCol, -0.008);
          addSeg(antMid, antTip, 0.010, antlerCol, -0.008);
          addSeg(antMid, browTip, 0.009, antlerCol, -0.008);
          addSeg(antMid, rearTine, 0.008, antlerCol, -0.008);
        }

        // Render farthest parts first so perspective self-occlusion is natural
        parts.sort((a, b) => b.depth - a.depth);
        for (const part of parts) {
          part.draw();
        }
      }

      /**
       * Draws a carved 3D faceted brass/gold star ornament resting on a turned wooden pedestal.
       * Oriented radially around the tier so it turns smoothly in perspective up close.
       */
      function drawStarOrnament3D(tierY, worldAngle, radius, propScale, light, warmth) {
        const cx = Math.cos(worldAngle) * radius;
        const cz = Math.sin(worldAngle) * radius;
        // Tangent direction (star face turns gracefully as the tier spins)
        const tx = -Math.sin(worldAngle);
        const tz = Math.cos(worldAngle);
        // Outward normal direction
        const nx = Math.cos(worldAngle);
        const nz = Math.sin(worldAngle);

        const pBase = project(cx, tierY, cz);
        const s = pBase.scale * propScale;

        // Turned wooden pedestal disc firmly seated on the tier
        const pedW = Math.max(3, s * 0.075);
        const pedH = Math.max(1.5, s * 0.028);
        ctx.fillStyle = shadeColor(PALETTE.walnutDark, light * 0.95, warmth * 0.35);
        ctx.beginPath();
        ctx.ellipse(pBase.x, pBase.y, pedW, pedH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = shadeColor(PALETTE.walnutLight, light * 1.05, warmth * 0.48);
        ctx.beginPath();
        ctx.ellipse(pBase.x, pBase.y - s * 0.022, pedW * 0.72, pedH * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        // Brass mounting rod & tiny collar bead
        const stemBase = project(cx, tierY + 0.026 * propScale, cz);
        const starCenterY = tierY + 0.255 * propScale;
        const stemTop = project(cx, starCenterY - 0.045 * propScale, cz);
        ctx.strokeStyle = shadeColor(PALETTE.gold, light * 1.05, warmth * 0.45);
        ctx.lineWidth = Math.max(1.6, s * 0.018);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(stemBase.x, stemBase.y);
        ctx.lineTo(stemTop.x, stemTop.y);
        ctx.stroke();

        // 3D faceted 5-point Bethlehem star (front & back center apexes give real carved thickness)
        const outerR = 0.118 * propScale;
        const innerR = 0.049 * propScale;
        const halfThick = 0.03 * propScale;

        const rimPts = [];
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / 5 + Math.PI / 2;
          const u = Math.cos(a) * rad;
          const v = Math.sin(a) * rad;
          rimPts.push(project(cx + tx * u, starCenterY + v, cz + tz * u));
        }
        const apexFront = project(cx + nx * halfThick, starCenterY, cz + nz * halfThick);
        const apexBack = project(cx - nx * halfThick, starCenterY, cz - nz * halfThick);

        // Determine which apex faces the camera so we shade & order facets naturally
        const frontDot = toCamXZ(nx, nz).z;
        const nearApex = frontDot >= 0 ? apexFront : apexBack;
        const farApex = frontDot >= 0 ? apexBack : apexFront;

        const drawFacets = (apex, isNear) => {
          for (let i = 0; i < 10; i++) {
            const p1 = rimPts[i];
            const p2 = rimPts[(i + 1) % 10];
            // Alternating facet brightness creates crisp carved gold bevels
            const bevel = i % 2 === 0 ? 1.12 : 0.78;
            const facetLight = (isNear ? 0.62 : 0.42) + state.ambientWarmth * 0.45 * bevel;
            ctx.beginPath();
            ctx.moveTo(apex.x, apex.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.closePath();
            ctx.fillStyle = shadeColor(PALETTE.gold, facetLight, warmth * (isNear ? 0.68 : 0.42));
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 240, 192, ${isNear ? 0.34 : 0.14})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        };

        drawFacets(farApex, false);
        drawFacets(nearApex, true);
      }

      /**
       * Draws a single carved wooden figure (pine, house, reindeer, snowman, or golden star)
       * along with its soft moving contact shadow cast away from the nearest lit candle.
       */
      function drawTierProp(prop, tierY) {
        const worldAngle = prop.angle + state.angle;
        const x = Math.cos(worldAngle) * prop.r;
        const z = Math.sin(worldAngle) * prop.r;
        const p = project(x, tierY, z);
        const s = p.scale * prop.scale;
        const warmth = sampleCandleWarmth(x, tierY + 0.25, z);

        // Cast soft shadow on the turntable disc away from center of lit candle glow
        if (state.ambientWarmth > 0.08) {
          let sx = 0;
          let sz = 0;
          for (const c of state.candles) {
            if (c.intensity < 0.05) continue;
            const dx = x - c.x;
            const dz = z - c.z;
            const d = Math.hypot(dx, dz) + 0.6;
            sx += (dx / d) * c.intensity;
            sz += (dz / d) * c.intensity;
          }
          const shLen = 0.09 * prop.scale;
          const sp = project(x + sx * shLen * 0.35, tierY + 0.002, z + sz * shLen * 0.35);
          ctx.save();
          ctx.fillStyle = `rgba(18, 9, 4, ${0.34 * state.ambientWarmth})`;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + 1, s * 0.14, s * 0.045, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const light = 0.4 + state.ambientWarmth * 0.4;

        if (prop.type === "pine") {
          // Trunk
          ctx.fillStyle = shadeColor(PALETTE.walnutDark, light, warmth * 0.35);
          ctx.fillRect(p.x - s * 0.025, p.y - s * 0.11, s * 0.05, s * 0.12);

          // 3 layered carved spruce cones
          const layers = [
            { y: 0.09, w: 0.17, h: 0.18, c: PALETTE.pineDark },
            { y: 0.21, w: 0.135, h: 0.17, c: PALETTE.pineMid },
            { y: 0.33, w: 0.095, h: 0.15, c: PALETTE.pineMid },
          ];
          for (const L of layers) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - s * (L.y + L.h));
            ctx.lineTo(p.x - s * L.w, p.y - s * L.y);
            ctx.lineTo(p.x + s * L.w, p.y - s * L.y);
            ctx.closePath();
            ctx.fillStyle = shadeColor(L.c, light * 1.05, warmth * 0.48);
            ctx.fill();
            // Warm rim highlight on flame-facing edge
            ctx.strokeStyle = shadeColor(PALETTE.gold, 0.25, warmth * 0.55, 0.22);
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        } else if (prop.type === "house") {
          const hw = s * 0.14;
          const hh = s * 0.2;
          // Walls
          ctx.fillStyle = shadeColor(PALETTE.birchLight, light * 1.02, warmth * 0.48);
          ctx.fillRect(p.x - hw, p.y - hh, hw * 2, hh);

          // Pitched wooden roof
          const roofCol = prop.roof === "crimson" ? PALETTE.crimson : PALETTE.walnutLight;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - hh - s * 0.15);
          ctx.lineTo(p.x - hw * 1.24, p.y - hh + 2);
          ctx.lineTo(p.x + hw * 1.24, p.y - hh + 2);
          ctx.closePath();
          ctx.fillStyle = shadeColor(roofCol, light * 1.05, warmth * 0.48);
          ctx.fill();

          // Warm tiny glowing cottage windows
          const winCol = `rgba(255, 208, 118, ${0.45 + state.ambientWarmth * 0.5})`;
          ctx.fillStyle = winCol;
          ctx.fillRect(p.x - hw * 0.55, p.y - hh * 0.65, hw * 0.36, hh * 0.32);
          ctx.fillRect(p.x + hw * 0.18, p.y - hh * 0.65, hw * 0.36, hh * 0.32);

          // Little arched wooden door
          ctx.fillStyle = shadeColor(PALETTE.walnutDark, light, warmth * 0.25);
          ctx.fillRect(p.x - hw * 0.14, p.y - hh * 0.42, hw * 0.28, hh * 0.42);
        } else if (prop.type === "snowman") {
          const col = shadeColor([236, 226, 208], light * 1.05, warmth * 0.42);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(p.x, p.y - s * 0.08, s * 0.085, 0, Math.PI * 2);
          ctx.arc(p.x, p.y - s * 0.2, s * 0.062, 0, Math.PI * 2);
          ctx.arc(p.x, p.y - s * 0.29, s * 0.045, 0, Math.PI * 2);
          ctx.fill();
          // Tiny crimson scarf
          ctx.fillStyle = shadeColor(PALETTE.crimson, light, warmth * 0.45);
          ctx.fillRect(p.x - s * 0.055, p.y - s * 0.25, s * 0.11, s * 0.028);
          // Little hat
          ctx.fillStyle = shadeColor(PALETTE.walnutDark, light * 0.85, warmth * 0.2);
          ctx.fillRect(p.x - s * 0.052, p.y - s * 0.34, s * 0.104, s * 0.018);
          ctx.fillRect(p.x - s * 0.032, p.y - s * 0.39, s * 0.064, s * 0.052);
        } else if (prop.type === "reindeer") {
          drawReindeer3D(tierY, worldAngle, prop.r, prop.scale, light, warmth);
        } else if (prop.type === "star") {
          drawStarOrnament3D(tierY, worldAngle, prop.r, prop.scale, light, warmth);
        }
      }

      /**
       * Draws the upper decorative scalloped crown gallery ring supported by the 6 pillars.
       */
      function drawCrownFinialBeads(side = "all") {
        const y = 3.24;
        const beads = [];
        for (let i = 0; i < NUM_CANDLES; i++) {
          const theta = hexToAngle(i, NUM_CANDLES);
          const fx = Math.cos(theta) * (PILLAR_RING_R * 0.88);
          const fz = Math.sin(theta) * (PILLAR_RING_R * 0.88);
          const cz = toCamXZ(fx, fz).z;
          if (side === "back" && cz >= 0) continue;
          if (side === "front" && cz < 0) continue;
          beads.push({ fx, fz, cz });
        }
        beads.sort((a, b) => a.cz - b.cz);

        for (const b of beads) {
          const fp = project(b.fx, y + 0.11, b.fz);
          const warmth = sampleCandleWarmth(b.fx, y, b.fz);
          ctx.fillStyle = shadeColor(PALETTE.gold, 0.52 + state.ambientWarmth * 0.45, warmth * 0.5);
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, Math.max(2.5, fp.scale * 0.042), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function drawCrownDisc() {
        const y = 3.24;
        const yTop = y + 0.06;
        const r = PILLAR_RING_R * 0.9;
        drawDisc(yTop, r, 0.075, PALETTE.walnutLight, PALETTE.walnutDark, true);
      }

      /**
       * Draws the spoked wooden turbine fan wheel with 12 genuinely 3D-pitched angled flat blades.
       */
      function drawTurbineFan() {
        const pitchRad = (state.bladePitchDeg * Math.PI) / 180;
        const sinP = Math.sin(pitchRad);
        const cosP = Math.cos(pitchRad);

        // Prepare each blade sorted back-to-front by center depth
        const blades = [];
        for (let i = 0; i < NUM_BLADES; i++) {
          const a = (i / NUM_BLADES) * Math.PI * 2 + state.angle;
          const dirX = Math.cos(a);
          const dirZ = Math.sin(a);
          // Tangential unit vector around Y axis
          const tanX = -dirZ;
          const tanZ = dirX;

          const rInner = 0.46;
          const rOuter = FAN_RADIUS;
          const halfWidth = 0.165;

          // Pitch rotates the blade's width vector around the radial spoke axis.
          // Negated Y ensures positive pitch raises the trailing (-tan) edge so rising heat
          // physically pushes the blades forward (+tan), matching the reindeer heading.
          const wx = tanX * cosP * halfWidth;
          const wy = -sinP * halfWidth;
          const wz = tanZ * cosP * halfWidth;

          const c0 = { x: dirX * rInner - wx, y: FAN_Y - wy, z: dirZ * rInner - wz };
          const c1 = { x: dirX * rInner + wx, y: FAN_Y + wy, z: dirZ * rInner + wz };
          const c2 = { x: dirX * rOuter + wx, y: FAN_Y + wy, z: dirZ * rOuter + wz };
          const c3 = { x: dirX * rOuter - wx, y: FAN_Y - wy, z: dirZ * rOuter - wz };

          const midR = (rInner + rOuter) * 0.5;
          const midX = dirX * midR;
          const midZ = dirZ * midR;
          const midCam = toCamXZ(midX, midZ);

          // Surface normal of blade in camera space (warm underside lighting vs cooler top)
          const ny = cosP;
          const nt = sinP;
          const normZ = nt * toCamXZ(tanX, tanZ).z;

          blades.push({
            a,
            spokeStart: project(dirX * 0.14, FAN_Y, dirZ * 0.14),
            spokeEnd: project(dirX * rInner, FAN_Y, dirZ * rInner),
            corners: [project(c0.x, c0.y, c0.z), project(c1.x, c1.y, c1.z), project(c2.x, c2.y, c2.z), project(c3.x, c3.y, c3.z)],
            depth: midCam.z,
            midX,
            midZ,
            ny,
            normZ,
          });
        }

        blades.sort((a, b) => a.depth - b.depth);

        // Draw hub & upper finial spire behind front blades / over back blades
        const drawBlade = (b) => {
          const warmth = sampleCandleWarmth(b.midX, FAN_Y, b.midZ);
          // When pitched up or facing camera, modulate brightness smoothly
          const facing = Math.abs(b.ny) * 0.45 + Math.max(0, b.normZ) * 0.55;
          const light = 0.36 + facing * 0.34 + state.ambientWarmth * 0.38;

          // Radial wooden spoke
          ctx.beginPath();
          ctx.moveTo(b.spokeStart.x, b.spokeStart.y);
          ctx.lineTo(b.spokeEnd.x, b.spokeEnd.y);
          ctx.strokeStyle = shadeColor(PALETTE.walnutLight, 0.44 + state.ambientWarmth * 0.34, warmth * 0.45);
          ctx.lineWidth = Math.max(2, b.spokeStart.scale * 0.032);
          ctx.stroke();

          // Flat angled wooden paddle blade
          const [p0, p1, p2, p3] = b.corners;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();

          const g = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
          g.addColorStop(0, shadeColor(PALETTE.birchMid, light * 0.96, warmth * 0.72));
          g.addColorStop(1, shadeColor(PALETTE.birchLight, light * 1.08, warmth * 0.55));
          ctx.fillStyle = g;
          ctx.fill();

          ctx.strokeStyle = shadeColor(PALETTE.walnutDark, 0.4 + state.ambientWarmth * 0.25, warmth * 0.35, 0.72);
          ctx.lineWidth = 1.0;
          ctx.stroke();

          // Thin painted crimson tip stripe on each outer blade edge (classic Erzgebirge touch)
          const tipA = { x: p2.x + (p1.x - p2.x) * 0.14, y: p2.y + (p1.y - p2.y) * 0.14 };
          const tipB = { x: p3.x + (p0.x - p3.x) * 0.14, y: p3.y + (p0.y - p3.y) * 0.14 };
          ctx.beginPath();
          ctx.moveTo(tipA.x, tipA.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.lineTo(tipB.x, tipB.y);
          ctx.closePath();
          ctx.fillStyle = shadeColor(PALETTE.crimson, 0.48 + state.ambientWarmth * 0.38, warmth * 0.5, 0.78);
          ctx.fill();
        };

        // Back half of blades
        for (const b of blades) {
          if (b.depth < 0) drawBlade(b);
        }

        // Hub & carved brass-capped top finial spire
        // Project actual front/back points in camera space so the ellipses smoothly
        // pass through zero height at eye level with zero sudden snap or pop.
        const hubRadius = 0.18;
        const hubBotY = FAN_Y - 0.12;
        const hubTopY = FAN_Y + 0.14;
        const crownTopY = 3.30;

        const hubBase = project(0, hubBotY, 0);
        const hubTop = project(0, hubTopY, 0);
        const finialMid = project(0, FAN_Y + 0.36, 0);
        const finialTip = project(0, FAN_Y + 0.72, 0);
        const hubW = Math.max(8, hubBase.scale * hubRadius);

        // Camera-space front & back points along world yaw-aligned Z axis
        // (inverse of project()'s yaw rotation so oz = +hubRadius at all 360° angles)
        const fX = camera.yawSin * hubRadius;
        const fZ = camera.yawCos * hubRadius;
        const botFront = project(fX, hubBotY, fZ);
        const botBack = project(-fX, hubBotY, -fZ);
        const topFront = project(fX, hubTopY, fZ);
        const topBack = project(-fX, hubTopY, -fZ);

        const hubBotRy = Math.abs(botFront.y - botBack.y) * 0.5;
        const hubTopRy = Math.abs(topFront.y - topBack.y) * 0.5;
        const hubWarmth = sampleCandleWarmth(0, FAN_Y, 0);

        // Positive when looking down at the cap, negative when looking up at the underside
        const showBotCap = botFront.y < botBack.y; // camera is below hub bottom
        const showTopCap = topFront.y > topBack.y; // camera is above hub top

        const drawFinial = () => {
          const sides = 6;
          const baseR = hubRadius * 0.46;
          const midR = hubRadius * 0.28;
          const baseY = hubTopY;
          const midY = FAN_Y + 0.36;

          // Build visible front-facing carved facets rotated by state.angle so the
          // finial spire unmistakably spins in sync with the axle and turbine blades.
          const facets = [];
          for (let i = 0; i < sides; i++) {
            const a0 = (i / sides) * Math.PI * 2 + state.angle;
            const a1 = ((i + 1) / sides) * Math.PI * 2 + state.angle;
            const am = (a0 + a1) * 0.5;
            const cam = toCamXZ(Math.cos(am), Math.sin(am));
            if (cam.z > -0.18) {
              facets.push({ i, a0, a1, am, camX: cam.x, camZ: cam.z });
            }
          }
          facets.sort((a, b) => a.camZ - b.camZ);

          // Lower tapered hexagonal shaft (hub top -> gold bead)
          for (const f of facets) {
            const p0 = project(Math.cos(f.a0) * baseR, baseY, Math.sin(f.a0) * baseR);
            const p1 = project(Math.cos(f.a1) * baseR, baseY, Math.sin(f.a1) * baseR);
            const m1 = project(Math.cos(f.a1) * midR, midY, Math.sin(f.a1) * midR);
            const m0 = project(Math.cos(f.a0) * midR, midY, Math.sin(f.a0) * midR);
            const shade = 0.34 + Math.max(0, f.camZ) * 0.44 + f.camX * 0.14;
            const alt = f.i % 2 === 0 ? 1.06 : 0.88;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(m1.x, m1.y);
            ctx.lineTo(m0.x, m0.y);
            ctx.closePath();
            ctx.fillStyle = shadeColor(PALETTE.walnutLight, shade * alt + state.ambientWarmth * 0.25, hubWarmth * 0.48);
            ctx.fill();
            ctx.strokeStyle = "rgba(44, 22, 10, 0.24)";
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }

          // Upper carved hexagonal spire cone (gold bead -> finial tip)
          for (const f of facets) {
            const m0 = project(Math.cos(f.a0) * midR, midY, Math.sin(f.a0) * midR);
            const m1 = project(Math.cos(f.a1) * midR, midY, Math.sin(f.a1) * midR);
            const shade = 0.38 + Math.max(0, f.camZ) * 0.46 + f.camX * 0.16;
            const alt = f.i % 2 === 0 ? 1.08 : 0.86;
            ctx.beginPath();
            ctx.moveTo(finialTip.x, finialTip.y);
            ctx.lineTo(m0.x, m0.y);
            ctx.lineTo(m1.x, m1.y);
            ctx.closePath();
            ctx.fillStyle = shadeColor(PALETTE.walnutLight, shade * alt + state.ambientWarmth * 0.26, hubWarmth * 0.5);
            ctx.fill();
            ctx.strokeStyle = "rgba(44, 22, 10, 0.22)";
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }

          // Gold finial bead with rotating painted crimson/brass meridian flutes
          const beadR = hubW * 0.34;
          ctx.fillStyle = shadeColor(PALETTE.gold, 0.58 + state.ambientWarmth * 0.44, hubWarmth * 0.58);
          ctx.beginPath();
          ctx.arc(finialMid.x, finialMid.y, beadR, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.beginPath();
          ctx.arc(finialMid.x, finialMid.y, beadR, 0, Math.PI * 2);
          ctx.clip();
          const beadWorldR = hubRadius * 0.34;
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + state.angle;
            const cam = toCamXZ(Math.cos(a), Math.sin(a));
            if (cam.z <= -0.1) continue;
            ctx.beginPath();
            const steps = 8;
            for (let s = 0; s <= steps; s++) {
              const phi = -Math.PI * 0.46 + (s / steps) * Math.PI * 0.92;
              const rr = Math.cos(phi) * beadWorldR;
              const yy = midY + Math.sin(phi) * beadWorldR;
              const pt = project(Math.cos(a) * rr, yy, Math.sin(a) * rr);
              if (s === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle =
              i % 2 === 0
                ? shadeColor(PALETTE.crimson, 0.5 + cam.z * 0.42, hubWarmth * 0.45, 0.72)
                : `rgba(255, 244, 200, ${0.22 + cam.z * 0.45})`;
            ctx.lineWidth = Math.max(1.1, beadR * 0.14);
            ctx.lineCap = "round";
            ctx.stroke();
          }
          ctx.restore();
        };

        const hubGrad = ctx.createLinearGradient(hubBase.x - hubW, 0, hubBase.x + hubW, 0);
        hubGrad.addColorStop(0, shadeColor(PALETTE.walnutDark, 0.38, hubWarmth * 0.3));
        hubGrad.addColorStop(0.45, shadeColor(PALETTE.walnutLight, 0.62 + state.ambientWarmth * 0.35, hubWarmth * 0.55));
        hubGrad.addColorStop(1, shadeColor(PALETTE.walnutDark, 0.32, hubWarmth * 0.25));

        // 1. If looking from below the hub bottom, draw finial behind the hub first
        if (!showTopCap) {
          drawFinial();
        }

        // 2. If looking from above the hub bottom, draw the axle behind the hub's curved lower lip
        if (!showBotCap) {
          drawSpindleSegment(crownTopY, hubBotY + 0.02);
        }

        // 3. Hub cylinder wall (rounded seamlessly at both ends with exact projected ellipses)
        ctx.fillStyle = hubGrad;
        if (hubBotRy > 0.3) {
          ctx.beginPath();
          ctx.ellipse(hubBase.x, hubBase.y, hubW, hubBotRy, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (hubTopRy > 0.3) {
          ctx.beginPath();
          ctx.ellipse(hubTop.x, hubTop.y, hubW, hubTopRy, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillRect(hubBase.x - hubW, hubTop.y, hubW * 2, hubBase.y - hubTop.y);

        // 4. Visible bottom cap + upper axle connection
        // Never gate drawSpindleSegment on hubBotRy > 0.2 so the axle never vanishes at eye level.
        if (showBotCap) {
          if (hubBotRy > 0.2) {
            ctx.beginPath();
            ctx.ellipse(hubBase.x, hubBase.y, hubW, hubBotRy, 0, 0, Math.PI * 2);
            ctx.fillStyle = shadeColor(PALETTE.walnutLight, 0.44 + state.ambientWarmth * 0.36, hubWarmth * 0.52);
            ctx.fill();

            // Brass axle socket collar right where the main spindle enters the hub
            ctx.fillStyle = shadeColor(PALETTE.gold, 0.56 + state.ambientWarmth * 0.4, hubWarmth * 0.55);
            ctx.beginPath();
            ctx.ellipse(hubBase.x, hubBase.y, hubW * 0.36, Math.max(0.8, hubBotRy * 0.38), 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Draw the upper axle visibly seated into the bottom brass collar
          drawSpindleSegment(crownTopY, hubBotY);
        }

        // 5. Visible top cap + finial spire cone
        // Never gate drawFinial on hubTopRy > 0.2 so the cone never vanishes at eye level.
        if (showTopCap) {
          if (hubTopRy > 0.2) {
            ctx.beginPath();
            ctx.ellipse(hubTop.x, hubTop.y, hubW, hubTopRy, 0, 0, Math.PI * 2);
            ctx.fillStyle = shadeColor(PALETTE.birchMid, 0.52 + state.ambientWarmth * 0.34, hubWarmth * 0.46);
            ctx.fill();
          }
          drawFinial();
        }

        // Front half of blades
        for (const b of blades) {
          if (b.depth >= 0) drawBlade(b);
        }
      }

      /**
       * Draws a single candle holder arm, beeswax candle, wick, and organically flickering flame.
       */
      function drawCandle(c) {
        const baseX = Math.cos(c.theta) * (BASE_RADIUS * 0.88);
        const baseZ = Math.sin(c.theta) * (BASE_RADIUS * 0.88);
        const pArmStart = project(baseX * 0.86, 0.21, baseZ * 0.86);
        const pSaucer = project(c.x, c.baseY, c.z);
        const pTop = project(c.x, c.baseY + c.height, c.z);
        const scale = pSaucer.scale;

        c.screenBase.x = pSaucer.x;
        c.screenBase.y = pSaucer.y;

        // Curved walnut arm connecting base to drip saucer
        ctx.strokeStyle = shadeColor(PALETTE.walnutLight, 0.46 + state.ambientWarmth * 0.32, c.intensity * 0.35);
        ctx.lineWidth = Math.max(3, scale * 0.055);
        ctx.beginPath();
        ctx.moveTo(pArmStart.x, pArmStart.y);
        ctx.lineTo(pSaucer.x, pSaucer.y + scale * 0.02);
        ctx.stroke();

        // Drip saucer (walnut + brass rim)
        const srx = scale * 0.145;
        const sry = scale * 0.048;
        ctx.fillStyle = shadeColor(PALETTE.walnutDark, 0.42 + state.ambientWarmth * 0.3, c.intensity * 0.3);
        ctx.beginPath();
        ctx.ellipse(pSaucer.x, pSaucer.y + 3, srx, sry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = shadeColor(PALETTE.gold, 0.56 + state.ambientWarmth * 0.36, c.intensity * 0.45);
        ctx.beginPath();
        ctx.ellipse(pSaucer.x, pSaucer.y, srx, sry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Beeswax candle body
        const cw = Math.max(6, scale * 0.105);
        const candleGrad = ctx.createLinearGradient(pSaucer.x - cw * 0.5, 0, pSaucer.x + cw * 0.5, 0);
        const wLit = 0.45 + state.ambientWarmth * 0.32 + c.intensity * 0.3;
        candleGrad.addColorStop(0, shadeColor([206, 186, 152], wLit * 0.85, c.intensity * 0.25));
        candleGrad.addColorStop(0.42, shadeColor(PALETTE.wax, wLit * 1.08, c.intensity * 0.4));
        candleGrad.addColorStop(1, shadeColor([190, 168, 134], wLit * 0.8, c.intensity * 0.2));

        ctx.fillStyle = candleGrad;
        ctx.beginPath();
        ctx.moveTo(pSaucer.x - cw * 0.5, pSaucer.y);
        ctx.lineTo(pTop.x - cw * 0.46, pTop.y);
        ctx.lineTo(pTop.x + cw * 0.46, pTop.y);
        ctx.lineTo(pSaucer.x + cw * 0.5, pSaucer.y);
        ctx.closePath();
        ctx.fill();

        // Glowing warm top wax pool when lit
        ctx.beginPath();
        ctx.ellipse(pTop.x, pTop.y, cw * 0.46, cw * 0.15, 0, 0, Math.PI * 2);
        ctx.fillStyle =
          c.intensity > 0.1
            ? shadeColor([255, 224, 154], 0.72 + c.intensity * 0.35, c.intensity * 0.55)
            : shadeColor([218, 204, 178], 0.55, 0);
        ctx.fill();

        // Subtle wax drip detail on alternating candles
        if (c.index % 2 === 0) {
          ctx.fillStyle = shadeColor(PALETTE.wax, wLit * 0.92, c.intensity * 0.28, 0.88);
          ctx.beginPath();
          ctx.roundRect(pTop.x + cw * 0.16, pTop.y, cw * 0.14, (pSaucer.y - pTop.y) * 0.34, 4);
          ctx.fill();
        }

        // Wick
        const wickTipX = pTop.x;
        const wickTipY = pTop.y - scale * 0.068;
        ctx.strokeStyle = "#261a14";
        ctx.lineWidth = Math.max(1.4, scale * 0.014);
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(wickTipX, wickTipY);
        ctx.stroke();

        // Brief cooling orange ember tip right after blowing out
        if (!c.lit && c.emberGlow > 0.04) {
          ctx.fillStyle = `rgba(255, 118, 32, ${c.emberGlow * 0.95})`;
          ctx.beginPath();
          ctx.arc(wickTipX, wickTipY, Math.max(1.8, scale * 0.022), 0, Math.PI * 2);
          ctx.fill();
        }

        // Save clickable hit area around candle flame/top
        c.screenTip.x = wickTipX;
        c.screenTip.y = wickTipY - scale * 0.08;
        c.screenTip.r = Math.max(22, scale * 0.28);

        // Hover ring when cursor is over this candle
        if (state.hoveredCandle === c.index) {
          ctx.save();
          ctx.strokeStyle = "rgba(255, 224, 160, 0.52)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(c.screenTip.x, c.screenTip.y + scale * 0.03, Math.max(16, scale * 0.22), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Layered flickering organic flame with spring-lagged tip & wind bend
        if (c.intensity > 0.02) {
          const inten = c.intensity;
          const fl = c.flicker;
          const stretch = c.stretch || 1;
          const lean = Math.min(1.3, Math.hypot(c.swayX, c.swayZ));

          const flameH = scale * (0.29 + 0.065 * fl) * stretch * (0.35 + 0.65 * inten);
          const flameW = scale * (0.072 - Math.min(0.014, lean * 0.011)) * (0.5 + 0.5 * inten);
          const midOffset = c.midSwayX * scale * 0.16;
          const tipOffset = c.swayX * scale * 0.25;
          const tipDrop = lean * lean * scale * 0.056; // Strong gusts arc flame tips dramatically sideways

          ctx.save();
          ctx.globalCompositeOperation = "screen";

          // 1. Wide soft ambient radial glow (dances & pulses more vividly with gusts)
          const glowR = scale * (1.22 + 0.38 * fl) * inten;
          const glow = ctx.createRadialGradient(
            wickTipX + tipOffset * 0.44,
            wickTipY - flameH * 0.46 + tipDrop * 0.4,
            0,
            wickTipX + midOffset * 0.32,
            wickTipY - flameH * 0.42,
            glowR
          );
          glow.addColorStop(0, `rgba(255, 200, 106, ${Math.min(0.52, (0.24 + 0.13 * fl) * inten)})`);
          glow.addColorStop(0.28, `rgba(255, 144, 48, ${Math.min(0.26, (0.12 + 0.06 * fl) * inten)})`);
          glow.addColorStop(0.65, `rgba(218, 86, 22, ${0.048 * inten})`);
          glow.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(wickTipX + midOffset * 0.32, wickTipY - flameH * 0.42, glowR, 0, Math.PI * 2);
          ctx.fill();

          // 2. Delicate outer heat-lick tongue that whips & stretches during gusts
          const lickH =
            flameH *
            (1.18 + 0.16 * Math.min(1, lean) + 0.11 * (c.gustPulse || 0) * (0.5 + 0.5 * Math.sin(state.time * 18 + c.phase * 2.4)));
          const lickTipX = wickTipX + tipOffset * 1.24;
          const lickTipY = wickTipY - lickH + tipDrop * 1.3;
          ctx.beginPath();
          ctx.moveTo(wickTipX, wickTipY + 1);
          ctx.bezierCurveTo(
            wickTipX - flameW * 1.28 + midOffset * 0.3,
            wickTipY - flameH * 0.32,
            wickTipX - flameW * 0.52 + midOffset * 0.9,
            wickTipY - flameH * 0.84,
            lickTipX,
            lickTipY
          );
          ctx.bezierCurveTo(
            wickTipX + flameW * 0.52 + midOffset * 0.9,
            wickTipY - flameH * 0.84,
            wickTipX + flameW * 1.28 + midOffset * 0.3,
            wickTipY - flameH * 0.32,
            wickTipX,
            wickTipY + 1
          );
          const lickGrad = ctx.createLinearGradient(wickTipX, wickTipY, lickTipX, lickTipY);
          lickGrad.addColorStop(0, `rgba(255, 92, 16, ${0.32 * inten})`);
          lickGrad.addColorStop(0.6, `rgba(255, 138, 28, ${0.28 * inten})`);
          lickGrad.addColorStop(1, "rgba(255, 100, 18, 0)");
          ctx.fillStyle = lickGrad;
          ctx.fill();

          // 3. Main curved teardrop amber flame body
          const tipX = wickTipX + tipOffset;
          const tipY = wickTipY - flameH + tipDrop;
          ctx.beginPath();
          ctx.moveTo(wickTipX, wickTipY + 2);
          ctx.bezierCurveTo(
            wickTipX - flameW * 1.16 + midOffset * 0.25,
            wickTipY - flameH * 0.26,
            wickTipX - flameW * 0.44 + midOffset * 0.85,
            wickTipY - flameH * 0.76,
            tipX,
            tipY
          );
          ctx.bezierCurveTo(
            wickTipX + flameW * 0.44 + midOffset * 0.85,
            wickTipY - flameH * 0.76,
            wickTipX + flameW * 1.16 + midOffset * 0.25,
            wickTipY - flameH * 0.26,
            wickTipX,
            wickTipY + 2
          );
          const bodyGrad = ctx.createLinearGradient(wickTipX, wickTipY, tipX, tipY);
          const tipWarmth = Math.min(1, lean * 0.8);
          bodyGrad.addColorStop(0, `rgba(255, 114, 20, ${0.92 * inten})`);
          bodyGrad.addColorStop(0.52, `rgba(255, ${Math.round(198 - tipWarmth * 26)}, ${Math.round(78 - tipWarmth * 22)}, ${0.96 * inten})`);
          bodyGrad.addColorStop(1, `rgba(255, ${Math.round(128 - tipWarmth * 28)}, 24, ${0.28 * inten})`);
          ctx.fillStyle = bodyGrad;
          ctx.fill();

          // 4. Bright incandescent inner core (follows lower-flame bend)
          const innerH = flameH * (0.52 + 0.04 * fl);
          const innerW = flameW * 0.5;
          const coreTipX = wickTipX + midOffset * 0.92;
          const coreTipY = wickTipY - innerH + tipDrop * 0.35;
          ctx.beginPath();
          ctx.moveTo(wickTipX, wickTipY);
          ctx.quadraticCurveTo(wickTipX - innerW + midOffset * 0.25, wickTipY - innerH * 0.45, coreTipX, coreTipY);
          ctx.quadraticCurveTo(wickTipX + innerW + midOffset * 0.25, wickTipY - innerH * 0.45, wickTipX, wickTipY);
          ctx.fillStyle = `rgba(255, 250, 220, ${0.97 * inten})`;
          ctx.fill();

          // 5. Tiny cool blue combustion cup right above the wick
          ctx.fillStyle = `rgba(104, 168, 255, ${(0.36 + 0.1 * lean) * inten})`;
          ctx.beginPath();
          ctx.ellipse(wickTipX + midOffset * 0.08, wickTipY - 1, innerW * 0.74, innerW * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }

      /**
       * Draws subtle rising translucent convection ribbons & wisps from each lit candle
       * upward toward the angled turbine blades.
       */
      function drawAirflowRibbons() {
        if (!state.showAirflow) return;
        const t = state.time;

        ctx.save();
        ctx.globalCompositeOperation = "screen";

        for (const c of state.candles) {
          if (c.intensity < 0.08) continue;

          const startY = c.baseY + c.height + 0.24;
          const endY = FAN_Y + 0.55;
          const steps = 18;

          // Soft, diffused convection plume + delicate translucent core ribbon
          const startProj = project(c.x, startY, c.z);
          const endProj = project(c.x, endY, c.z);
          for (let stream = 0; stream < 2; stream++) {
            const offsetPhase = c.phase + stream * 2.1;
            ctx.beginPath();
            for (let s = 0; s <= steps; s++) {
              const u = s / steps;
              const y = startY + (endY - startY) * u;
              // Traveling wave lags upward along the plume height as wind gusts pass
              const gustWaveX = Math.sin(u * 4.8 - t * 2.9 + offsetPhase) * (0.04 + u * (0.14 + state.wind.speed * 0.25));
              const gustWaveZ = Math.cos(u * 4.2 - t * 2.4 + offsetPhase) * (0.03 + u * (0.09 + state.wind.speed * 0.16));
              const windBend = u * (0.35 + u * 1.15);
              const shiftX = c.swayX * 0.12 * (1 - u) + state.wind.x * windBend;
              const shiftZ = c.swayZ * 0.12 * (1 - u) + state.wind.z * windBend;
              // Slight inward pull toward the turbine blades at the top
              const pull = 1 - u * 0.16;
              const x = c.x * pull + gustWaveX + shiftX;
              const z = c.z * pull + gustWaveZ + shiftZ;
              const p = project(x, y, z);
              if (s === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            }
            const grad = ctx.createLinearGradient(startProj.x, startProj.y, endProj.x, endProj.y);
            if (stream === 0) {
              // Wide, smudged ambient heat haze column
              const a = 0.048 * c.intensity;
              grad.addColorStop(0, "rgba(255, 198, 120, 0)");
              grad.addColorStop(0.18, `rgba(255, 192, 114, ${a})`);
              grad.addColorStop(0.62, `rgba(255, 162, 84, ${a * 0.72})`);
              grad.addColorStop(1, "rgba(255, 130, 56, 0)");
              ctx.strokeStyle = grad;
              ctx.lineWidth = 11;
            } else {
              // Very subtle inner curling wisp
              const a = 0.068 * c.intensity;
              grad.addColorStop(0, "rgba(255, 210, 140, 0)");
              grad.addColorStop(0.22, `rgba(255, 200, 124, ${a})`);
              grad.addColorStop(0.68, `rgba(255, 166, 86, ${a * 0.58})`);
              grad.addColorStop(1, "rgba(255, 140, 60, 0)");
              ctx.strokeStyle = grad;
              ctx.lineWidth = 2.6;
            }
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      function drawParticlesAndSmoke() {
        // Soft smudged rising heat wisps & subtle glowing embers (independently toggleable)
        if (state.showParticles) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          for (const p of state.particles) {
            const lifeRatio = p.life / p.maxLife;
            const fade = Math.sin(lifeRatio * Math.PI);
            const proj = project(p.x, p.y, p.z);
            const baseRad = Math.max(1.8, p.size * proj.scale * (0.85 + lifeRatio * 1.15));

            if (p.ember) {
              // Very soft, diffused warm spark with no harsh pinpoint center
              const er = baseRad * 2.2;
              const eg = ctx.createRadialGradient(proj.x, proj.y, 0, proj.x, proj.y, er);
              eg.addColorStop(0, `rgba(255, 214, 138, ${fade * 0.18})`);
              eg.addColorStop(0.28, `rgba(255, 174, 82, ${fade * 0.10})`);
              eg.addColorStop(0.65, `rgba(255, 136, 48, ${fade * 0.03})`);
              eg.addColorStop(1, "rgba(255, 120, 36, 0)");
              ctx.fillStyle = eg;
              ctx.beginPath();
              ctx.arc(proj.x, proj.y, er, 0, Math.PI * 2);
              ctx.fill();
            } else if (state.showAirflow) {
              // Broad, feather-soft gaussian-like haze smudge with virtually invisible center
              const wr = baseRad * 3.8;
              const tilt = Math.atan2(p.vx + state.wind.x * 0.85, p.vy) * 0.65;
              ctx.save();
              ctx.translate(proj.x, proj.y);
              ctx.rotate(tilt);
              ctx.scale(0.68, 1.65);
              const wg = ctx.createRadialGradient(0, 0, 0, 0, 0, wr);
              wg.addColorStop(0, `rgba(255, 198, 128, ${fade * 0.022})`);
              wg.addColorStop(0.35, `rgba(255, 182, 108, ${fade * 0.016})`);
              wg.addColorStop(0.7, `rgba(255, 160, 84, ${fade * 0.007})`);
              wg.addColorStop(1, "rgba(255, 140, 60, 0)");
              ctx.fillStyle = wg;
              ctx.beginPath();
              ctx.arc(0, 0, wr, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // Extinguished candle smoke wisps
        ctx.save();
        for (const s of state.smoke) {
          const lifeRatio = s.life / s.maxLife;
          const alpha = (1 - lifeRatio) * 0.26;
          const proj = project(s.x, s.y, s.z);
          const r = Math.max(3, s.size * proj.scale);
          const sg = ctx.createRadialGradient(proj.x, proj.y, 0, proj.x, proj.y, r);
          sg.addColorStop(0, `rgba(218, 206, 194, ${alpha})`);
          sg.addColorStop(1, "rgba(180, 168, 158, 0)");
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      /* =====================================================================
       * Main Painter's-Algorithm Render Pipeline
       * ===================================================================== */
      function render() {
        drawBackground();

        // Sort pillars & candles by camera-space Z depth so 360° orbit overlaps accurately
        const pillars = [];
        for (let i = 0; i < NUM_CANDLES; i++) {
          const theta = hexToAngle(i, NUM_CANDLES);
          const cam = toCamXZ(Math.cos(theta) * PILLAR_RING_R, Math.sin(theta) * PILLAR_RING_R);
          pillars.push({ theta, z: cam.z });
        }
        const backPillars = pillars.filter((p) => p.z < 0).sort((a, b) => a.z - b.z);
        const frontPillars = pillars.filter((p) => p.z >= 0).sort((a, b) => a.z - b.z);

        const candleOrder = state.candles.map((c) => ({ c, z: toCamXZ(c.x, c.z).z }));
        const backCandles = candleOrder.filter((o) => o.z < 0).sort((a, b) => a.z - b.z).map((o) => o.c);
        const frontCandles = candleOrder.filter((o) => o.z >= 0).sort((a, b) => a.z - b.z).map((o) => o.c);

        // 1. Hexagonal carved walnut & birch base plinth (aligned with flat front face)
        drawPolygonPrism(0.0, 0.16, BASE_RADIUS, 6, 0, PALETTE.walnutLight, PALETTE.walnutDark, PALETTE.crimson);
        drawPolygonPrism(0.16, 0.25, BASE_RADIUS * 0.86, 6, 0, PALETTE.birchMid, PALETTE.walnutLight, PALETTE.gold);

        // 2. Back outer pillars & back candles
        for (const p of backPillars) drawPillar(p.theta);
        for (const c of backCandles) drawCandle(c);

        // 3. Lower spindle + 3 rotating tiers + crown ring + turbine fan wheel
        // Sort every vertical level farthest-from-camera-eye-level first so axles ALWAYS
        // meet the underside center of any platform above the camera, and emerge cleanly
        // from the top center of any platform below the camera.
        const CROWN_Y_BOT = 3.225;
        const CROWN_Y_TOP = 3.30;

        const drawTierLevel = (tIdx) => {
          const tier = TIERS[tIdx];
          const tierBotY = tier.y - tier.thickness;
          const viewingTierFromBelow = camera.posY < tierBotY;
          const nextY =
            tIdx < TIERS.length - 1
              ? TIERS[tIdx + 1].y - TIERS[tIdx + 1].thickness
              : CROWN_Y_BOT;

          const props = tierProps[tier.kind].map((prop) => {
            const a = prop.angle + state.angle;
            return { prop, z: toCamXZ(Math.cos(a) * prop.r, Math.sin(a) * prop.r).z };
          });
          const backProps = props.filter((p) => p.z < 0).sort((a, b) => a.z - b.z);
          const frontProps = props.filter((p) => p.z >= 0).sort((a, b) => a.z - b.z);

          if (viewingTierFromBelow) {
            // Camera is below this platform: draw objects & upper spindle first,
            // then the solid platform rim/underside in front so it cleanly occludes them.
            for (const item of backProps) drawTierProp(item.prop, tier.y);
            drawSpindleSegment(tier.y, nextY);
            for (const item of frontProps) drawTierProp(item.prop, tier.y);
            drawDisc(tier.y, tier.radius, tier.thickness, PALETTE.birchLight, PALETTE.walnutDark, true);
          } else {
            // Camera is above this platform: draw platform first, then objects sitting on top.
            drawDisc(tier.y, tier.radius, tier.thickness, PALETTE.birchLight, PALETTE.walnutDark, true);
            for (const item of backProps) drawTierProp(item.prop, tier.y);
            drawSpindleSegment(tier.y, nextY);
            for (const item of frontProps) drawTierProp(item.prop, tier.y);
          }
        };

        const levels = [
          {
            y: 0.24,
            draw: () => drawSpindleSegment(0.24, TIERS[0].y - TIERS[0].thickness),
          },
          { y: TIERS[0].y - TIERS[0].thickness, draw: () => drawTierLevel(0) },
          { y: TIERS[1].y - TIERS[1].thickness, draw: () => drawTierLevel(1) },
          { y: TIERS[2].y - TIERS[2].thickness, draw: () => drawTierLevel(2) },
          {
            y: CROWN_Y_BOT,
            draw: () => {
              if (camera.posY < CROWN_Y_BOT) {
                drawCrownFinialBeads("back");
                drawTurbineFan();
                drawCrownFinialBeads("front");
                drawCrownDisc();
              } else if (camera.posY >= FAN_Y) {
                // Camera is above the turbine blades: all crown beads sit below the blades
                drawCrownDisc();
                drawCrownFinialBeads("all");
                drawTurbineFan();
              } else {
                drawCrownDisc();
                drawCrownFinialBeads("back");
                drawTurbineFan();
                drawCrownFinialBeads("front");
              }
            },
          },
        ];

        // Draw all above-camera platforms first (top -> bottom), then all below-camera
        // platforms (bottom -> top) so every axle always meets the underside center of
        // the platform above it—even when the camera is just barely below that platform.
        const aboveLevels = levels.filter((l) => l.y > camera.posY).sort((a, b) => b.y - a.y);
        const belowLevels = levels.filter((l) => l.y <= camera.posY).sort((a, b) => a.y - b.y);
        for (const lvl of aboveLevels) lvl.draw();
        for (const lvl of belowLevels) lvl.draw();

        // 5. Front outer pillars & front candles
        for (const p of frontPillars) drawPillar(p.theta);
        for (const c of frontCandles) drawCandle(c);

        // 6. Rising convection airflow ribbons & ember/smoke particles
        drawAirflowRibbons();
        drawParticlesAndSmoke();
      }


      // Initialize 6 symmetric candles around the hexagonal base
      for (let i = 0; i < NUM_CANDLES; i++) {
        const theta = hexToAngle(i, NUM_CANDLES);
        state.candles.push({
          index: i,
          theta,
          x: Math.cos(theta) * CANDLE_RING_R,
          z: Math.sin(theta) * CANDLE_RING_R,
          baseY: 0.24,
          height: 0.56 + (i % 2 === 0 ? 0.04 : 0),
          lit: true,
          intensity: 1,
          flicker: 1,
          stretch: 1,
          phase: i * 1.73 + Math.random() * 2,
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
          screenBase: { x: 0, y: 0 },
          emberGlow: 0,
        });
      }

      // Subtle distant warm room bokeh dots
      for (let i = 0; i < 16; i++) {
        state.bokeh.push({
          x: Math.random(),
          y: Math.random() * 0.88,
          r: 18 + Math.random() * 44,
          phase: Math.random() * Math.PI * 2,
          speed: 0.15 + Math.random() * 0.25,
          alpha: 0.015 + Math.random() * 0.028,
        });
      }


  return {
    NUM_CANDLES,
    step: stepSimulation,
    render,
    spawnSmokePuff,
  };
};
