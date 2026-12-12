// First Jump · Cockpit-Darstellung, 3D-Sichtfenster, Joystick, Schubregler & Wisch-Karte
(function (global) {
  'use strict';

  const engine = new global.FirstJumpEngine();

  // DOM-Referenzen (passend zu index.html)
  const spaceCanvas = document.getElementById('space-canvas');
  const spaceCtx = spaceCanvas.getContext('2d');
  const mapCanvas = document.getElementById('map-canvas');
  const mapCtx = mapCanvas.getContext('2d');

  const hudSystemName = document.getElementById('hud-system-name');
  const hudCoords = document.getElementById('hud-coords');
  const hudHeading = document.getElementById('hud-heading');
  const hudJumpStatus = document.getElementById('hud-jump-status');
  const hudModeBadge = document.getElementById('hud-mode-badge');
  const hudStatusMsg = document.getElementById('hud-status-msg');

  // Linkes Display
  const barEnergy = document.getElementById('bar-energy');
  const valEnergy = document.getElementById('val-energy');
  const barShields = document.getElementById('bar-shields');
  const valShields = document.getElementById('val-shields');
  const barWeapons = document.getElementById('bar-weapons');
  const valWeapons = document.getElementById('val-weapons');
  const barEngines = document.getElementById('bar-engines');
  const valEngines = document.getElementById('val-engines');
  const barJump = document.getElementById('bar-jump');
  const valJump = document.getElementById('val-jump');
  const btnChargeJump = document.getElementById('btn-charge-jump');
  const btnShieldBoost = document.getElementById('btn-shield-boost');

  // Mittleres Display
  const btnModeToggle = document.getElementById('btn-mode-toggle');
  const targetName = document.getElementById('target-name');
  const targetType = document.getElementById('target-type');
  const targetDist = document.getElementById('target-dist');
  const targetDesc = document.getElementById('target-desc');

  const btnAlign = document.getElementById('btn-align');
  const btnApproach = document.getElementById('btn-approach');
  const btnStop = document.getElementById('btn-stop');
  const btnJump = document.getElementById('btn-jump');

  // Steuerung (Joystick & Schubregler)
  const joystickPad = document.getElementById('joystick-pad');
  const joystickShaft = document.getElementById('joystick-shaft');
  const joystickKnob = document.getElementById('joystick-knob');
  const throttleTrack = document.getElementById('throttle-track');
  const throttleFill = document.getElementById('throttle-fill');
  const throttleHandle = document.getElementById('throttle-handle');
  const throttleReadout = document.getElementById('throttle-readout');

  // Rechtes Display (Wisch-Karte)
  const mapTitle = document.getElementById('map-title');
  const dotSystem = document.getElementById('dot-system');
  const dotUniverse = document.getElementById('dot-universe');
  const mapSwipeArea = document.getElementById('map-swipe-area');
  const mapList = document.getElementById('map-list');

  let mapMode = 'system'; // 'system' | 'universe'
  let mapHitTargets = [];

  // Canvas-Größe sauber an Gerätepixel anpassen
  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const sRect = spaceCanvas.getBoundingClientRect();
    if (sRect.width > 0 && sRect.height > 0) {
      spaceCanvas.width = Math.max(1, Math.floor(sRect.width * dpr));
      spaceCanvas.height = Math.max(1, Math.floor(sRect.height * dpr));
      spaceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const mRect = mapCanvas.getBoundingClientRect();
    if (mRect.width > 0 && mRect.height > 0) {
      mapCanvas.width = Math.max(1, Math.floor(mRect.width * dpr));
      mapCanvas.height = Math.max(1, Math.floor(mRect.height * dpr));
      mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  window.addEventListener('resize', resizeCanvases);
  resizeCanvases();

  // --- Modus & Buttons ---
  function syncModeButtons() {
    const isDirect = engine.mode === 'direct';
    btnModeToggle.textContent = isDirect ? 'MODUS: DIREKT' : 'MODUS: BORDCOMPUTER';
    hudModeBadge.textContent = isDirect ? 'DIREKT' : 'BORDCOMPUTER';
    hudModeBadge.classList.toggle('mode-direct', isDirect);
    hudModeBadge.classList.toggle('mode-computer', !isDirect);
  }

  btnModeToggle.addEventListener('click', () => {
    engine.setMode(engine.mode === 'direct' ? 'computer' : 'direct');
    syncModeButtons();
  });

  btnAlign.addEventListener('click', () => {
    engine.commandAlign();
    syncModeButtons();
  });

  btnApproach.addEventListener('click', () => {
    engine.commandApproach();
    syncModeButtons();
  });

  btnStop.addEventListener('click', () => {
    engine.commandStop();
    syncModeButtons();
  });

  btnJump.addEventListener('click', () => {
    engine.commandJump();
    syncModeButtons();
  });

  btnChargeJump.addEventListener('click', () => {
    engine.jump.charge = 100;
    engine.jump.state = 'ready';
    engine.subsystems.jump = 100;
    engine.statusMessage = 'Sprungkern manuell auf 100 % geladen';
  });

  btnShieldBoost.addEventListener('click', () => {
    engine.subsystems.shields = 100;
    engine.statusMessage = 'Schild-Fokus aktiviert · 100 %';
  });

  // --- Joystick (Schaft mit Kugelkopf) ---
  let joyActive = false;
  let joyPointerId = null;

  function updateJoystickVisual(nx, ny) {
    const maxOffset = 22;
    const dx = nx * maxOffset;
    const dy = ny * maxOffset;

    joystickKnob.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;

    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) + Math.PI / 2;
    joystickShaft.style.height = `${Math.max(12, len + 10).toFixed(1)}px`;
    joystickShaft.style.transform = `translate(-50%, -100%) rotate(${angle.toFixed(3)}rad)`;
  }

  function handleJoystickMove(clientX, clientY) {
    const rect = joystickPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(20, rect.width * 0.42);
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    engine.setJoystick(dx, dy);
    updateJoystickVisual(dx, dy);
    syncModeButtons();
  }

  joystickPad.addEventListener('pointerdown', (e) => {
    joyActive = true;
    joyPointerId = e.pointerId;
    joystickPad.setPointerCapture(e.pointerId);
    handleJoystickMove(e.clientX, e.clientY);
  });

  joystickPad.addEventListener('pointermove', (e) => {
    if (!joyActive || e.pointerId !== joyPointerId) return;
    handleJoystickMove(e.clientX, e.clientY);
  });

  function releaseJoystick() {
    joyActive = false;
    joyPointerId = null;
    engine.setJoystick(0, 0);
    updateJoystickVisual(0, 0);
  }

  joystickPad.addEventListener('pointerup', releaseJoystick);
  joystickPad.addEventListener('pointercancel', releaseJoystick);

  // --- Schubregler ---
  let throttleActive = false;
  let throttlePointerId = null;

  function handleThrottleMove(clientY) {
    const rect = throttleTrack.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / rect.height;
    engine.setThrottle(ratio);
  }

  throttleTrack.addEventListener('pointerdown', (e) => {
    throttleActive = true;
    throttlePointerId = e.pointerId;
    throttleTrack.setPointerCapture(e.pointerId);
    handleThrottleMove(e.clientY);
  });

  throttleTrack.addEventListener('pointermove', (e) => {
    if (!throttleActive || e.pointerId !== throttlePointerId) return;
    handleThrottleMove(e.clientY);
  });

  function releaseThrottle() {
    throttleActive = false;
    throttlePointerId = null;
  }

  throttleTrack.addEventListener('pointerup', releaseThrottle);
  throttleTrack.addEventListener('pointercancel', releaseThrottle);

  // --- Rechtes Display: Wischen zwischen System & Universum + Antippen ---
  let swipeStartX = 0;
  let swipeStartY = 0;

  function setMapMode(nextMode) {
    mapMode = nextMode === 'universe' ? 'universe' : 'system';
    mapTitle.textContent = mapMode === 'system' ? 'ZIELE IM SYSTEM' : 'ZIELE IM UNIVERSUM';
    dotSystem.classList.toggle('active', mapMode === 'system');
    dotUniverse.classList.toggle('active', mapMode === 'universe');
    rebuildMapList();
  }

  dotSystem.addEventListener('click', () => setMapMode('system'));
  dotUniverse.addEventListener('click', () => setMapMode('universe'));
  mapTitle.addEventListener('click', () => {
    setMapMode(mapMode === 'system' ? 'universe' : 'system');
  });

  mapSwipeArea.addEventListener('pointerdown', (e) => {
    swipeStartX = e.clientX;
    swipeStartY = e.clientY;
  });

  mapSwipeArea.addEventListener('pointerup', (e) => {
    const dx = e.clientX - swipeStartX;
    const dy = e.clientY - swipeStartY;

    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setMapMode(mapMode === 'system' ? 'universe' : 'system');
      return;
    }

    if (Math.hypot(dx, dy) < 12) {
      const rect = mapCanvas.getBoundingClientRect();
      const tx = e.clientX - rect.left;
      const ty = e.clientY - rect.top;
      if (tx >= 0 && tx <= rect.width && ty >= 0 && ty <= rect.height) {
        let best = null;
        let bestDist = 28;
        for (const hit of mapHitTargets) {
          const d = Math.hypot(hit.x - tx, hit.y - ty);
          if (d < bestDist) {
            bestDist = d;
            best = hit;
          }
        }
        if (best) {
          if (mapMode === 'system') {
            engine.selectSystemObject(best.id);
          } else {
            engine.selectUniverseSystem(best.id);
          }
          rebuildMapList();
        }
      }
    }
  });

  function rebuildMapList() {
    mapList.innerHTML = '';
    const selectedId = engine.selectedTarget ? engine.selectedTarget.id : null;

    if (mapMode === 'system') {
      for (const obj of engine.sector.objects) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'map-item' + (selectedId === obj.id ? ' selected' : '');
        btn.textContent = obj.name;
        btn.addEventListener('click', () => {
          engine.selectSystemObject(obj.id);
          rebuildMapList();
        });
        mapList.appendChild(btn);
      }
    } else {
      const list = engine.systems.slice(0, 14);
      for (const sys of list) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'map-item' + (selectedId === sys.id ? ' selected' : '');
        btn.textContent = sys.id === engine.currentSystemId ? `★ ${sys.name}` : sys.name;
        btn.addEventListener('click', () => {
          engine.selectUniverseSystem(sys.id);
          rebuildMapList();
        });
        mapList.appendChild(btn);
      }
    }
  }

  // --- 3D-Cockpit-Sichtfenster rendern ---
  function renderSpace() {
    const w = spaceCanvas.clientWidth;
    const h = spaceCanvas.clientHeight;
    if (w <= 0 || h <= 0) return;
    const cx = w / 2;
    const cy = h / 2;
    const fov = Math.min(w, h) * 0.92;

    spaceCtx.fillStyle = '#020408';
    spaceCtx.fillRect(0, 0, w, h);

    // 1. Hintergrundsterne (mit Sprung-Geschwindigkeitseffekt)
    const warp = engine.jump.warpFactor;
    for (const star of engine.starfield) {
      const cam = engine.dirToCamera(star.x, star.y, star.z);
      if (cam.z <= 0.05) continue;
      const sx = cx + (cam.x / cam.z) * fov;
      const sy = cy - (cam.y / cam.z) * fov;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      if (warp > 0.02) {
        const streak = 1 + warp * 0.45;
        const px = cx + (sx - cx) * streak;
        const py = cy + (sy - cy) * streak;
        spaceCtx.strokeStyle = star.color;
        spaceCtx.globalAlpha = Math.min(1, star.alpha + warp * 0.4);
        spaceCtx.lineWidth = Math.max(1, star.size * (0.8 + warp * 1.1));
        spaceCtx.beginPath();
        spaceCtx.moveTo(sx, sy);
        spaceCtx.lineTo(px, py);
        spaceCtx.stroke();
      } else {
        spaceCtx.fillStyle = star.color;
        spaceCtx.globalAlpha = star.alpha;
        spaceCtx.fillRect(sx, sy, star.size, star.size);
      }
    }
    spaceCtx.globalAlpha = 1;

    // 2. Objekte im aktuellen System
    if (warp < 0.75) {
      const projected = [];
      for (const obj of engine.sector.objects) {
        const cam = engine.worldToCamera(obj.x, obj.y, obj.z);
        if (cam.z <= 1) continue;
        const sx = cx + (cam.x / cam.z) * fov;
        const sy = cy - (cam.y / cam.z) * fov;
        const r = Math.max(2.5, (obj.radius / cam.z) * fov);
        projected.push({ obj, sx, sy, r, dist: cam.z });
      }
      projected.sort((a, b) => b.dist - a.dist);

      for (const item of projected) {
        const { obj, sx, sy, r } = item;
        if (sx < -r - 40 || sx > w + r + 40 || sy < -r - 40 || sy > h + r + 40) continue;

        if (obj.glow) {
          const g = spaceCtx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 2.8);
          g.addColorStop(0, obj.color);
          g.addColorStop(0.4, obj.color + '88');
          g.addColorStop(1, 'transparent');
          spaceCtx.fillStyle = g;
          spaceCtx.beginPath();
          spaceCtx.arc(sx, sy, r * 2.8, 0, Math.PI * 2);
          spaceCtx.fill();
        }

        if (obj.type === 'Station') {
          spaceCtx.strokeStyle = obj.color;
          spaceCtx.lineWidth = 1.6;
          spaceCtx.strokeRect(sx - r, sy - r * 0.65, r * 2, r * 1.3);
          spaceCtx.beginPath();
          spaceCtx.moveTo(sx - r * 1.4, sy);
          spaceCtx.lineTo(sx + r * 1.4, sy);
          spaceCtx.stroke();
        } else if (obj.type === 'Schiff') {
          spaceCtx.fillStyle = obj.color;
          spaceCtx.beginPath();
          spaceCtx.moveTo(sx, sy - r);
          spaceCtx.lineTo(sx + r * 0.85, sy + r * 0.8);
          spaceCtx.lineTo(sx - r * 0.85, sy + r * 0.8);
          spaceCtx.closePath();
          spaceCtx.fill();
        } else {
          const grad = spaceCtx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.28, obj.color);
          grad.addColorStop(1, '#090d14');
          spaceCtx.fillStyle = obj.glow ? obj.color : grad;
          spaceCtx.beginPath();
          spaceCtx.arc(sx, sy, r, 0, Math.PI * 2);
          spaceCtx.fill();

          if (obj.ring) {
            spaceCtx.strokeStyle = 'rgba(232, 207, 152, 0.55)';
            spaceCtx.lineWidth = Math.max(1.2, r * 0.16);
            spaceCtx.beginPath();
            spaceCtx.ellipse(sx, sy, r * 1.9, r * 0.45, -0.25, 0, Math.PI * 2);
            spaceCtx.stroke();
          }
        }

        if (engine.selectedTarget && engine.selectedTarget.scope === 'system' && engine.selectedTarget.id === obj.id) {
          const box = Math.max(18, r + 10);
          spaceCtx.strokeStyle = '#38d9f5';
          spaceCtx.lineWidth = 1.5;
          drawBracket(spaceCtx, sx, sy, box);
          spaceCtx.fillStyle = '#38d9f5';
          spaceCtx.font = '600 10px system-ui, sans-serif';
          spaceCtx.fillText(`${obj.name} · ${Math.round(item.dist)} km`, sx + box + 6, sy - 4);
        }
      }
    }

    // 3. Richtungsanzeige für Ziel außerhalb des Sichtfelds oder Sternsystem
    const tVec = engine.getTargetVector();
    if (tVec) {
      const cam = engine.dirToCamera(tVec.dx, tVec.dy, tVec.dz);
      const inFront = cam.z > 0.1;
      const sx = inFront ? cx + (cam.x / cam.z) * fov : cx - cam.x * 999;
      const sy = inFront ? cy - (cam.y / cam.z) * fov : cy + cam.y * 999;
      const outOfBounds = !inFront || sx < 24 || sx > w - 24 || sy < 24 || sy > h - 24;

      if (engine.selectedTarget.scope === 'universe' && !outOfBounds) {
        spaceCtx.strokeStyle = '#f5a623';
        spaceCtx.lineWidth = 1.5;
        drawBracket(spaceCtx, sx, sy, 18);
        spaceCtx.fillStyle = '#f5a623';
        spaceCtx.font = '600 10px system-ui, sans-serif';
        spaceCtx.fillText(`SPRUNGZIEL: ${engine.selectedTarget.name}`, sx + 22, sy + 3);
      } else if (outOfBounds) {
        const ang = Math.atan2(sy - cy, sx - cx);
        const rad = Math.min(cx, cy) - 24;
        const ix = cx + Math.cos(ang) * rad;
        const iy = cy + Math.sin(ang) * rad;
        spaceCtx.save();
        spaceCtx.translate(ix, iy);
        spaceCtx.rotate(ang);
        spaceCtx.fillStyle = engine.selectedTarget.scope === 'universe' ? '#f5a623' : '#38d9f5';
        spaceCtx.beginPath();
        spaceCtx.moveTo(8, 0);
        spaceCtx.lineTo(-5, -5);
        spaceCtx.lineTo(-5, 5);
        spaceCtx.closePath();
        spaceCtx.fill();
        spaceCtx.restore();
      }
    }
  }

  function drawBracket(ctx, x, y, s) {
    const b = 6;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s + b); ctx.lineTo(x - s, y - s); ctx.lineTo(x - s + b, y - s);
    ctx.moveTo(x + s - b, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y - s + b);
    ctx.moveTo(x - s, y + s - b); ctx.lineTo(x - s, y + s); ctx.lineTo(x - s + b, y + s);
    ctx.moveTo(x + s - b, y + s); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y + s - b);
    ctx.stroke();
  }

  // --- Rechtes Display: Karte rendern ---
  function renderMap() {
    const w = mapCanvas.clientWidth;
    const h = mapCanvas.clientHeight;
    if (w <= 0 || h <= 0) return;
    const cx = w / 2;
    const cy = h / 2;

    mapCtx.fillStyle = '#070b10';
    mapCtx.fillRect(0, 0, w, h);

    mapCtx.strokeStyle = 'rgba(56, 217, 245, 0.14)';
    mapCtx.lineWidth = 1;
    const maxR = Math.min(cx, cy) - 10;
    for (let i = 1; i <= 3; i++) {
      mapCtx.beginPath();
      mapCtx.arc(cx, cy, (maxR / 3) * i, 0, Math.PI * 2);
      mapCtx.stroke();
    }

    mapHitTargets = [];
    const selectedId = engine.selectedTarget ? engine.selectedTarget.id : null;

    if (mapMode === 'system') {
      const scale = maxR / 460;
      const sx = cx + engine.ship.x * scale;
      const sy = cy + engine.ship.z * scale;
      mapCtx.fillStyle = '#38d9f5';
      mapCtx.beginPath();
      mapCtx.arc(sx, sy, 3, 0, Math.PI * 2);
      mapCtx.fill();

      for (const obj of engine.sector.objects) {
        const ox = cx + obj.x * scale;
        const oy = cy + obj.z * scale;
        const isSel = selectedId === obj.id;
        mapCtx.fillStyle = obj.color;
        mapCtx.beginPath();
        mapCtx.arc(ox, oy, isSel ? 4.8 : 3.2, 0, Math.PI * 2);
        mapCtx.fill();

        if (isSel) {
          mapCtx.strokeStyle = '#38d9f5';
          mapCtx.lineWidth = 1.4;
          mapCtx.beginPath();
          mapCtx.arc(ox, oy, 8, 0, Math.PI * 2);
          mapCtx.stroke();
        }
        mapHitTargets.push({ id: obj.id, x: ox, y: oy });
      }
    } else {
      const cur = engine.sector.system;
      const scale = maxR / 22;
      for (const sys of engine.systems) {
        const ox = cx + (sys.x - cur.x) * scale;
        const oy = cy + (sys.z - cur.z) * scale;
        if (ox < 6 || ox > w - 6 || oy < 6 || oy > h - 6) continue;

        const isCurrent = sys.id === engine.currentSystemId;
        const isSel = selectedId === sys.id;

        mapCtx.fillStyle = isCurrent ? '#38d9f5' : isSel ? '#f5a623' : '#d5e2f2';
        mapCtx.beginPath();
        mapCtx.arc(ox, oy, isCurrent || isSel ? 4.2 : 2.2, 0, Math.PI * 2);
        mapCtx.fill();

        if (isSel) {
          mapCtx.strokeStyle = '#f5a623';
          mapCtx.lineWidth = 1.4;
          mapCtx.beginPath();
          mapCtx.arc(ox, oy, 8, 0, Math.PI * 2);
          mapCtx.stroke();
        }
        mapHitTargets.push({ id: sys.id, x: ox, y: oy });
      }
    }
  }

  // --- HUD & Konsolen-Displays aktualisieren ---
  let lastSystemId = engine.currentSystemId;

  function updateUI() {
    if (lastSystemId !== engine.currentSystemId) {
      lastSystemId = engine.currentSystemId;
      rebuildMapList();
    }

    hudSystemName.textContent = engine.sector.system.name;
    hudCoords.textContent = `X:${Math.round(engine.ship.x)} Y:${Math.round(engine.ship.y)} Z:${Math.round(engine.ship.z)}`;
    const deg = ((Math.round((engine.ship.yaw * 180) / Math.PI) % 360) + 360) % 360;
    hudHeading.textContent = `${String(deg).padStart(3, '0')}° · ${Math.round(engine.ship.speed)} m/s`;
    hudJumpStatus.textContent =
      engine.jump.state === 'ready'
        ? 'SPRUNGKERN BEREIT'
        : engine.jump.state === 'jumping'
        ? 'SPRUNG AKTIV'
        : engine.jump.state === 'aligning'
        ? 'AUSRICHTUNG…'
        : `LÄDT ${Math.round(engine.jump.charge)}%`;
    hudStatusMsg.textContent = engine.statusMessage;

    // Linkes Display
    const sub = engine.subsystems;
    barEnergy.style.width = `${sub.energy}%`;
    valEnergy.textContent = `${sub.energy}%`;
    barShields.style.width = `${sub.shields}%`;
    valShields.textContent = `${sub.shields}%`;
    barWeapons.style.width = `${sub.weapons}%`;
    valWeapons.textContent = 'BEREIT';
    barEngines.style.width = `${Math.round(Math.max(15, engine.ship.throttle * 100))}%`;
    valEngines.textContent = engine.ship.throttle > 0.05 ? `${Math.round(engine.ship.throttle * 100)}%` : 'NOMINAL';
    barJump.style.width = `${sub.jump}%`;
    valJump.textContent = `${sub.jump}%`;

    // Schubregler
    const pct = Math.round(engine.ship.throttle * 100);
    throttleFill.style.height = `${pct}%`;
    throttleHandle.style.bottom = `${pct}%`;
    throttleReadout.textContent = `${pct}%`;

    // Mittleres Display (Zielinfo)
    if (engine.selectedTarget) {
      const t = engine.selectedTarget;
      targetName.textContent = t.name;
      targetType.textContent = t.type.toUpperCase();
      if (t.scope === 'system') {
        const d = Math.hypot(t.data.x - engine.ship.x, t.data.y - engine.ship.y, t.data.z - engine.ship.z);
        targetDist.textContent = `${d.toFixed(1)} km`;
        targetDesc.textContent = t.data.desc || 'Objekt im aktuellen System.';
      } else {
        const cur = engine.sector.system;
        const ly = Math.hypot(t.data.x - cur.x, t.data.y - cur.y, t.data.z - cur.z);
        targetDist.textContent = ly < 0.01 ? 'Aktuelles System' : `${ly.toFixed(2)} Lj`;
        targetDesc.textContent = `Sternsystem (${t.data.spectral || 'Stern'}). Mit „SPRUNG“ ausrichten und springen.`;
      }
    }
  }

  // Hauptschleife
  let lastTs = performance.now();
  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    engine.update(dt);
    renderSpace();
    renderMap();
    updateUI();

    requestAnimationFrame(frame);
  }

  setMapMode('system');
  syncModeButtons();
  updateJoystickVisual(0, 0);
  requestAnimationFrame(frame);
})(window);
