// First Jump · 3D-Raumlogik, Bordcomputer, Direktsteuerung & Sprungantrieb
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  class FirstJumpEngine {
    constructor() {
      this.systems = global.FirstJumpSectors.getAllSystems();
      this.currentSystemId = 'sol';
      this.sector = global.FirstJumpSectors.getSector(this.currentSystemId);

      // 3D-Schiffsposition & Orientierung (x, y, z)
      this.ship = {
        x: 0,
        y: 12,
        z: 185,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI, // Blick Richtung Erde / Zentrum
        pitch: -0.05,
        roll: 0,
        throttle: 0, // 0..1
        maxSpeed: 88,
        speed: 0
      };

      // Steuerung
      this.mode = 'computer'; // 'computer' | 'direct'
      this.joyX = 0; // -1..1
      this.joyY = 0; // -1..1
      this.computerTask = 'standby'; // 'standby' | 'align' | 'approach' | 'jump'

      // Zielwahl: entweder ein Objekt im System oder ein Sternsystem im Universum
      this.selectedTarget = null; // { scope: 'system'|'universe', id, name, type, data }
      this.selectSystemObject('earth');

      // Schiffssysteme (0..100)
      this.subsystems = {
        energy: 96,
        shields: 100,
        weapons: 100,
        drive: 100,
        jump: 100
      };

      // Sprungantrieb-Zustand
      this.jump = {
        state: 'ready', // 'ready' | 'charging' | 'aligning' | 'jumping' | 'cooldown'
        charge: 100,
        targetSystem: null,
        progress: 0,
        duration: 4.2,
        warpFactor: 0
      };

      // Hintergrundsterne (3D-Einheitskugel)
      this.starfield = this._generateStarfield(420);
      this.statusMessage = 'System Sol · Erde in Sicht · Bereit';
      this.time = 0;
    }

    _generateStarfield(count) {
      const stars = [];
      let s = 1337;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < count; i++) {
        const u = rnd();
        const v = rnd();
        const theta = u * TAU;
        const phi = Math.acos(2 * v - 1);
        const x = Math.sin(phi) * Math.cos(theta);
        const y = Math.cos(phi);
        const z = Math.sin(phi) * Math.sin(theta);
        const tint = rnd();
        const color = tint > 0.85 ? '#b9e5ff' : tint > 0.7 ? '#ffe8c4' : '#ffffff';
        stars.push({
          x,
          y,
          z,
          size: 0.7 + rnd() * 1.5,
          alpha: 0.35 + rnd() * 0.65,
          color
        });
      }
      return stars;
    }

    setMode(mode) {
      this.mode = mode === 'direct' ? 'direct' : 'computer';
      if (this.mode === 'direct') {
        this.computerTask = 'standby';
        this.statusMessage = 'Direktsteuerung aktiv · Joystick & Schubregler';
      } else {
        this.statusMessage = 'Bordcomputer aktiv · Befehle bereit';
      }
    }

    setJoystick(x, y) {
      this.joyX = clamp(x, -1, 1);
      this.joyY = clamp(y, -1, 1);
      if (this.mode === 'computer' && (Math.abs(this.joyX) > 0.15 || Math.abs(this.joyY) > 0.15)) {
        this.setMode('direct');
      }
    }

    setThrottle(val) {
      this.ship.throttle = clamp(val, 0, 1);
      if (this.mode === 'computer' && this.computerTask === 'approach') {
        this.computerTask = 'standby';
      }
    }

    selectSystemObject(id) {
      const obj = this.sector.objects.find((o) => o.id === id);
      if (!obj) return;
      this.selectedTarget = {
        scope: 'system',
        id: obj.id,
        name: obj.name,
        type: obj.type,
        data: obj
      };
      this.statusMessage = `Ziel erfasst: ${obj.name} (${obj.type})`;
    }

    selectUniverseSystem(id) {
      const sys = this.systems.find((s) => s.id === id);
      if (!sys) return;
      this.selectedTarget = {
        scope: 'universe',
        id: sys.id,
        name: sys.name,
        type: 'Sternsystem',
        data: sys
      };
      const ly = sys.distLy === 0 ? 'Aktuelles System' : `${sys.distLy.toFixed(2)} Lj`;
      this.statusMessage = `Sprungziel gewählt: ${sys.name} (${ly})`;
    }

    // Bordcomputer-Befehle
    commandAlign() {
      if (!this.selectedTarget) return;
      this.mode = 'computer';
      this.computerTask = 'align';
      this.statusMessage = `Bordcomputer: Ausrichtung auf ${this.selectedTarget.name}`;
    }

    commandApproach() {
      if (!this.selectedTarget) return;
      if (this.selectedTarget.scope === 'universe') {
        this.commandJump();
        return;
      }
      this.mode = 'computer';
      this.computerTask = 'approach';
      this.statusMessage = `Bordcomputer: Anflug auf ${this.selectedTarget.name}`;
    }

    commandStop() {
      this.computerTask = 'standby';
      this.ship.throttle = 0;
      this.statusMessage = 'Vollstopp · Triebwerke auf 0 %';
    }

    commandJump() {
      if (this.jump.state === 'aligning' || this.jump.state === 'jumping') return;

      let targetSys = null;
      if (this.selectedTarget && this.selectedTarget.scope === 'universe') {
        targetSys = this.selectedTarget.data;
      } else {
        // Wenn kein Sternsystem gewählt ist, Standardziel Alpha Centauri (oder Sol)
        const fallbackId = this.currentSystemId === 'sol' ? 'alpha-centauri' : 'sol';
        targetSys = this.systems.find((s) => s.id === fallbackId) || this.systems[1];
        if (targetSys) this.selectUniverseSystem(targetSys.id);
      }

      if (!targetSys || targetSys.id === this.currentSystemId) {
        this.statusMessage = 'Bereits in diesem System · Anderes System auf der Karte wählen';
        return;
      }

      if (this.jump.charge < 100) {
        this.statusMessage = `Sprungantrieb lädt (${Math.round(this.jump.charge)} %)`;
        return;
      }

      this.mode = 'computer';
      this.computerTask = 'jump';
      this.jump.targetSystem = targetSys;
      this.jump.state = 'aligning';
      this.jump.progress = 0;
      this.statusMessage = `Sprungsequenz: Ausrichtung auf ${targetSys.name}…`;
    }

    // Richtung zu einem 3D-Punkt (yaw, pitch)
    _directionTo(tx, ty, tz) {
      const dx = tx - this.ship.x;
      const dy = ty - this.ship.y;
      const dz = tz - this.ship.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.asin(clamp(dy / dist, -1, 1));
      return { dx, dy, dz, dist, yaw, pitch };
    }

    // Zielpunkt für aktuelles Ziel (im System oder Richtung Sternsystem)
    getTargetVector() {
      if (!this.selectedTarget) return null;
      if (this.selectedTarget.scope === 'system') {
        const o = this.selectedTarget.data;
        return this._directionTo(o.x, o.y, o.z);
      }
      const sys = this.selectedTarget.data;
      const cur = this.sector.system;
      const dx = (sys.x - cur.x) * 1000;
      const dy = (sys.y - cur.y) * 1000;
      const dz = (sys.z - cur.z) * 1000;
      const len = Math.hypot(dx, dy, dz) || 1;
      const ux = (dx / len) * 5000;
      const uy = (dy / len) * 5000;
      const uz = (dz / len) * 5000;
      return this._directionTo(this.ship.x + ux, this.ship.y + uy, this.ship.z + uz);
    }

    // 3D-Punkt relativ zur Schiffskamera in Kamerakoordinaten (cx, cy, cz)
    worldToCamera(wx, wy, wz) {
      const dx = wx - this.ship.x;
      const dy = wy - this.ship.y;
      const dz = wz - this.ship.z;
      return this.dirToCamera(dx, dy, dz);
    }

    dirToCamera(dx, dy, dz) {
      // Yaw rückwärts drehen
      const cy = Math.cos(-this.ship.yaw);
      const sy = Math.sin(-this.ship.yaw);
      const x1 = dx * cy + dz * sy;
      const z1 = -dx * sy + dz * cy;
      const y1 = dy;

      // Pitch rückwärts drehen
      const cp = Math.cos(-this.ship.pitch);
      const sp = Math.sin(-this.ship.pitch);
      const y2 = y1 * cp - z1 * sp;
      const z2 = y1 * sp + z1 * cp;
      const x2 = x1;

      // Roll rückwärts drehen
      const cr = Math.cos(-this.ship.roll);
      const sr = Math.sin(-this.ship.roll);
      const x3 = x2 * cr - y2 * sr;
      const y3 = x2 * sr + y2 * cr;

      return { x: x3, y: y3, z: z2 };
    }

    update(dt) {
      const step = Math.min(dt, 0.05);
      this.time += step;

      // Sprungantrieb aufladen, wenn im Cooldown
      if (this.jump.state === 'cooldown') {
        this.jump.charge = clamp(this.jump.charge + step * 18, 0, 100);
        this.subsystems.jump = Math.round(this.jump.charge);
        if (this.jump.charge >= 100) {
          this.jump.state = 'ready';
          this.statusMessage = `System ${this.sector.system.name} · Sprungantrieb bereit`;
        }
      }

      // Sprungsequenz
      if (this.jump.state === 'aligning' && this.jump.targetSystem) {
        const cur = this.sector.system;
        const sys = this.jump.targetSystem;
        const dx = sys.x - cur.x;
        const dy = sys.y - cur.y;
        const dz = sys.z - cur.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const targetYaw = Math.atan2(dx, dz);
        const targetPitch = Math.asin(clamp(dy / len, -1, 1));

        const dyaw = wrapAngle(targetYaw - this.ship.yaw);
        const dpitch = targetPitch - this.ship.pitch;

        this.ship.yaw = wrapAngle(this.ship.yaw + clamp(dyaw, -1.9 * step, 1.9 * step));
        this.ship.pitch = clamp(this.ship.pitch + clamp(dpitch, -1.5 * step, 1.5 * step), -1.35, 1.35);
        this.ship.roll = lerp(this.ship.roll, clamp(-dyaw * 0.4, -0.35, 0.35), step * 5);
        this.ship.throttle = lerp(this.ship.throttle, 0.35, step * 3);

        if (Math.abs(dyaw) < 0.035 && Math.abs(dpitch) < 0.035) {
          this.jump.state = 'jumping';
          this.jump.progress = 0;
          this.statusMessage = `SPRUNG AKTIV → ${sys.name}`;
        }
      } else if (this.jump.state === 'jumping' && this.jump.targetSystem) {
        this.jump.progress += step / this.jump.duration;
        const p = clamp(this.jump.progress, 0, 1);
        this.jump.warpFactor = Math.sin(p * Math.PI);
        this.ship.throttle = 1;
        this.ship.roll = lerp(this.ship.roll, 0, step * 6);
        this.subsystems.jump = Math.round((1 - p) * 100);

        if (p >= 1) {
          // Ankunft im Zielsystem
          const dest = this.jump.targetSystem;
          this.currentSystemId = dest.id;
          this.sector = global.FirstJumpSectors.getSector(dest.id);
          this.ship.x = 0;
          this.ship.y = 14;
          this.ship.z = 210;
          this.ship.yaw = Math.PI;
          this.ship.pitch = -0.04;
          this.ship.roll = 0;
          this.ship.throttle = 0.1;
          this.jump.warpFactor = 0;
          this.jump.charge = 0;
          this.jump.state = 'cooldown';
          this.jump.targetSystem = null;
          this.computerTask = 'standby';

          const firstObj = this.sector.objects[1] || this.sector.objects[0];
          if (firstObj) this.selectSystemObject(firstObj.id);
          this.statusMessage = `Ankunft in ${dest.name} · Sprungkern lädt nach`;
        }
      } else if (this.mode === 'direct') {
        // Direkte Steuerung über Joystick & Schubregler
        const turnRateYaw = 1.35;
        const turnRatePitch = 1.1;
        this.ship.yaw = wrapAngle(this.ship.yaw + this.joyX * turnRateYaw * step);
        this.ship.pitch = clamp(this.ship.pitch - this.joyY * turnRatePitch * step, -1.35, 1.35);
        this.ship.roll = lerp(this.ship.roll, -this.joyX * 0.28, step * 5);
      } else if (this.mode === 'computer') {
        // Bordcomputer-Aufgaben
        if (this.computerTask === 'align' || this.computerTask === 'approach') {
          const vec = this.getTargetVector();
          if (vec) {
            const dyaw = wrapAngle(vec.yaw - this.ship.yaw);
            const dpitch = vec.pitch - this.ship.pitch;
            this.ship.yaw = wrapAngle(this.ship.yaw + clamp(dyaw, -1.5 * step, 1.5 * step));
            this.ship.pitch = clamp(this.ship.pitch + clamp(dpitch, -1.2 * step, 1.2 * step), -1.35, 1.35);
            this.ship.roll = lerp(this.ship.roll, clamp(-dyaw * 0.35, -0.3, 0.3), step * 4);

            if (this.computerTask === 'align') {
              if (Math.abs(dyaw) < 0.025 && Math.abs(dpitch) < 0.025) {
                this.computerTask = 'standby';
                this.statusMessage = `Ausgerichtet auf ${this.selectedTarget.name}`;
              }
            } else if (this.computerTask === 'approach' && this.selectedTarget.scope === 'system') {
              const safeDist = (this.selectedTarget.data.radius || 10) * 3.2 + 28;
              if (vec.dist > safeDist) {
                const desiredThrottle = clamp((vec.dist - safeDist) / 140, 0.22, 0.85);
                this.ship.throttle = lerp(this.ship.throttle, desiredThrottle, step * 3);
              } else {
                this.ship.throttle = 0;
                this.computerTask = 'standby';
                this.statusMessage = `Orbit erreicht: ${this.selectedTarget.name}`;
              }
            }
          }
        } else {
          this.ship.roll = lerp(this.ship.roll, 0, step * 3);
        }
      }

      // 3D-Vorwärtsbewegung aus Yaw, Pitch & Throttle
      const targetSpeed = this.ship.throttle * this.ship.maxSpeed;
      this.ship.speed = lerp(this.ship.speed, targetSpeed, step * 3.5);

      const cosP = Math.cos(this.ship.pitch);
      const fx = Math.sin(this.ship.yaw) * cosP;
      const fy = Math.sin(this.ship.pitch);
      const fz = Math.cos(this.ship.yaw) * cosP;

      this.ship.vx = fx * this.ship.speed;
      this.ship.vy = fy * this.ship.speed;
      this.ship.vz = fz * this.ship.speed;

      if (this.jump.state !== 'jumping') {
        this.ship.x += this.ship.vx * step;
        this.ship.y += this.ship.vy * step;
        this.ship.z += this.ship.vz * step;
      }

      // Energie leicht dynamisch je nach Schub
      this.subsystems.energy = Math.round(clamp(100 - this.ship.throttle * 14 - (this.jump.state === 'jumping' ? 24 : 0), 42, 100));
    }
  }

  global.FirstJumpEngine = FirstJumpEngine;
})(window);
