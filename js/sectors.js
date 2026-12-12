// First Jump · Sternsysteme und Sektor-Daten (getrennt von Logik & Darstellung)
(function (global) {
  'use strict';

  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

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

  let cachedSystems = null;

  function normalizeSystems() {
    if (cachedSystems) return cachedSystems;
    const raw = Array.isArray(global.STERN_SYSTEME) ? global.STERN_SYSTEME : [];
    const list = raw.map((s, idx) => {
      const name = s.name || s.id || ('System ' + (idx + 1));
      const dist = Number(s.distance ?? s.dist ?? s.distanz ?? s.lj ?? 0);
      const ra = Number(s.ra ?? 0);
      const dec = Number(s.dec ?? 0);
      let x = s.x;
      let y = s.y;
      let z = s.z;
      if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') {
        const raRad = degToRad(ra);
        const decRad = degToRad(dec);
        x = dist * Math.cos(decRad) * Math.cos(raRad);
        y = dist * Math.sin(decRad);
        z = dist * Math.cos(decRad) * Math.sin(raRad);
      }
      return {
        id: s.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        dist,
        distLy: dist,
        x,
        y,
        z,
        color: s.color || s.farbe || '#ffe4a8',
        spec: s.spec || s.typ || 'G2V',
        spectral: s.spec || s.typ || 'G2V'
      };
    });

    if (list.length === 0) {
      list.push(
        { id: 'sol', name: 'Sol', dist: 0, distLy: 0, x: 0, y: 0, z: 0, color: '#fff1c1', spec: 'G2V', spectral: 'G2V' },
        { id: 'alpha-centauri', name: 'Alpha Centauri', dist: 4.37, distLy: 4.37, x: 1.6, y: -3.8, z: -1.4, color: '#ffe0a3', spec: 'G2V', spectral: 'G2V' }
      );
    }
    cachedSystems = list;
    return list;
  }

  const SOL_OBJECTS = [
    { id: 'sol-sun', name: 'Sol', type: 'Sonne', radius: 75, x: -220, y: 65, z: -850, color: '#ffe599', glow: true, desc: 'Zentralstern des Heimatsektors' },
    { id: 'earth', name: 'Erde', type: 'Planet', radius: 34, x: -28, y: -8, z: -10, color: '#4da6ff', desc: 'Heimatwelt · Startsektor Sol' },
    { id: 'sol-moon', name: 'Mond', type: 'Mond', radius: 11, x: 42, y: 14, z: 25, color: '#cfd6de', desc: 'Natürlicher Satellit der Erde' },
    { id: 'sol-station', name: 'Orbitalstation Terra-1', type: 'Station', radius: 10, x: 52, y: -12, z: 75, color: '#6ee7ff', desc: 'Versorgungs- und Sprungkontrollstation' },
    { id: 'sol-mars', name: 'Mars', type: 'Planet', radius: 22, x: 260, y: 24, z: -260, color: '#d96b43', desc: 'Äußerer Gesteinsplanet' },
    { id: 'sol-asteroid', name: 'Ceres-Vektor', type: 'Asteroid', radius: 10, x: -180, y: 42, z: -120, color: '#9aa3ad', desc: 'Erzreicher Körper im Gürtel' },
    { id: 'sol-ship', name: 'Frachter Meridian-04', type: 'Schiff', radius: 7, x: 18, y: 20, z: 65, color: '#f5a623', desc: 'Ziviler Systemtransporter auf Kurs' }
  ];

  const ALPHA_CENTAURI_OBJECTS = [
    { id: 'ac-sun-a', name: 'Alpha Centauri A', type: 'Sonne', radius: 78, x: -180, y: 55, z: -820, color: '#ffe4a1', glow: true, desc: 'Hauptstern des Alpha-Centauri-Systems' },
    { id: 'ac-sun-b', name: 'Alpha Centauri B', type: 'Sonne', radius: 56, x: 220, y: -25, z: -760, color: '#ffc278', glow: true, desc: 'Begleitstern im Doppelsternsystem' },
    { id: 'ac-planet', name: 'Chiron', type: 'Planet', radius: 30, x: 24, y: -10, z: -20, color: '#58b89c', ring: true, desc: 'Gesteinsplanet in der habitablen Zone' },
    { id: 'ac-moon', name: 'Chiron-Beta', type: 'Mond', radius: 10, x: 85, y: 14, z: 10, color: '#b7c4cf', desc: 'Kleiner Mond mit Eisoberfläche' },
    { id: 'ac-station', name: 'Relais Centauri-Nord', type: 'Station', radius: 10, x: -55, y: 8, z: 65, color: '#6ee7ff', desc: 'Außenposten für den ersten Sprung' },
    { id: 'ac-asteroid', name: 'Centauri-7', type: 'Asteroid', radius: 10, x: -145, y: -32, z: -90, color: '#8e98a3', desc: 'Dichter Metall-Asteroid' }
  ];

  const sectorCache = new Map();

  function generateSector(systemOrId) {
    const systems = normalizeSystems();
    let system = systemOrId;
    if (typeof systemOrId === 'string') {
      system = systems.find((s) => s.id === systemOrId || s.name.toLowerCase() === systemOrId.toLowerCase()) || systems[0];
    }
    if (!system) system = systems[0];

    const key = system.id || system.name;
    if (sectorCache.has(key)) return sectorCache.get(key);

    const lower = (system.name || '').toLowerCase();
    if (lower === 'sol' || lower.startsWith('sol ')) {
      const data = { system, objects: SOL_OBJECTS.map((o) => ({ ...o })) };
      sectorCache.set(key, data);
      return data;
    }
    if (lower.includes('alpha centauri')) {
      const data = { system, objects: ALPHA_CENTAURI_OBJECTS.map((o) => ({ ...o })) };
      sectorCache.set(key, data);
      return data;
    }

    const rng = mulberry32(hashString(system.name || 'sector'));
    const objects = [
      {
        id: key + '-sun',
        name: system.name,
        type: 'Sonne',
        radius: 68 + Math.floor(rng() * 24),
        x: (rng() - 0.5) * 320,
        y: (rng() - 0.5) * 140,
        z: -780 - rng() * 240,
        color: system.color || '#ffdca0',
        glow: true,
        desc: 'Zentralstern (' + (system.spec || 'Hauptreihe') + ')'
      }
    ];

    const planetColors = ['#4d9be6', '#c97a4b', '#74b89a', '#c9b47a', '#8c83c9'];
    const planetCount = 2 + Math.floor(rng() * 3);
    for (let i = 1; i <= planetCount; i++) {
      const px = (rng() - 0.5) * 360;
      const py = (rng() - 0.5) * 110;
      const pz = 40 - i * 115 + (rng() - 0.5) * 50;
      objects.push({
        id: `${key}-p${i}`,
        name: `${system.name} ${['I', 'II', 'III', 'IV', 'V'][i - 1]}`,
        type: 'Planet',
        radius: 18 + Math.floor(rng() * 18),
        x: px,
        y: py,
        z: pz,
        color: planetColors[Math.floor(rng() * planetColors.length)],
        ring: rng() > 0.72,
        desc: `Planet im ${system.name}-System`
      });
      if (i === 1) {
        objects.push({
          id: `${key}-m1`,
          name: `${system.name} Ia`,
          type: 'Mond',
          radius: 9,
          x: px + 48,
          y: py + 16,
          z: pz + 24,
          color: '#c2cbd4',
          desc: `Mond von ${system.name} I`
        });
      }
    }

    objects.push({
      id: `${key}-ast`,
      name: `${system.name}-Gürtel A`,
      type: 'Asteroid',
      radius: 10,
      x: (rng() - 0.5) * 260,
      y: (rng() - 0.5) * 90,
      z: -60 + (rng() - 0.5) * 140,
      color: '#939da8',
      desc: 'Unvermessen · Rohstoffvorkommen'
    });

    const data = { system, objects };
    sectorCache.set(key, data);
    return data;
  }

  global.FirstJumpSectors = {
    getAllSystems: normalizeSystems,
    getSector: generateSector
  };
})(window);
