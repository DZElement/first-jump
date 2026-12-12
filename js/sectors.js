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

  function normalizeSystems() {
    const raw = Array.isArray(global.STERN_SYSTEME) ? global.STERN_SYSTEME : [];
    const list = raw.map((s, idx) => {
      const name = s.name || s.id || ('System ' + (idx + 1));
      const dist = Number(s.dist ?? s.distanz ?? s.lj ?? 0);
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
        x,
        y,
        z,
        color: s.color || s.farbe || '#ffe4a8',
        spec: s.spec || s.typ || 'G2V'
      };
    });

    if (list.length === 0) {
      list.push(
        { id: 'sol', name: 'Sol', dist: 0, x: 0, y: 0, z: 0, color: '#fff1c1', spec: 'G2V' },
        { id: 'alpha-centauri', name: 'Alpha Centauri', dist: 4.37, x: 1.6, y: -3.8, z: -1.4, color: '#ffe0a3', spec: 'G2V' }
      );
    }
    return list;
  }

  const SOL_OBJECTS = [
    { id: 'sol-sun', name: 'Sol', type: 'SONNE', radius: 95, x: 0, y: 40, z: -1800, color: '#ffe599', desc: 'Zentralstern des Heimatsektors' },
    { id: 'sol-earth', name: 'Erde', type: 'PLANET', radius: 34, x: -90, y: -18, z: 320, color: '#4da6ff', desc: 'Heimatwelt · Startsektor Sol' },
    { id: 'sol-moon', name: 'Mond', type: 'MOND', radius: 12, x: -25, y: 14, z: 260, color: '#cfd6de', desc: 'Natürlicher Satellit der Erde' },
    { id: 'sol-station', name: 'Orbitalstation Terra-1', type: 'STATION', radius: 14, x: 55, y: -8, z: 210, color: '#6ee7ff', desc: 'Versorgungs- und Sprungkontrollstation' },
    { id: 'sol-mars', name: 'Mars', type: 'PLANET', radius: 22, x: 420, y: 35, z: 760, color: '#d96b43', desc: 'Äußerer Gesteinsplanet' },
    { id: 'sol-asteroid', name: 'Ceres-Vektor', type: 'ASTEROID', radius: 10, x: -240, y: 65, z: 540, color: '#9aa3ad', desc: 'Erzreicher Körper im Gürtel' },
    { id: 'sol-ship', name: 'Frachter Meridian-04', type: 'SCHIFF', radius: 8, x: 110, y: 24, z: 290, color: '#f5a623', desc: 'Ziviler Systemtransporter auf Kurs' }
  ];

  const ALPHA_CENTAURI_OBJECTS = [
    { id: 'ac-sun-a', name: 'Alpha Centauri A', type: 'SONNE', radius: 92, x: -120, y: 50, z: -1650, color: '#ffe4a1', desc: 'Hauptstern des Alpha-Centauri-Systems' },
    { id: 'ac-sun-b', name: 'Alpha Centauri B', type: 'SONNE', radius: 68, x: 340, y: -30, z: -1450, color: '#ffc278', desc: 'Begleitstern im Doppelsternsystem' },
    { id: 'ac-planet', name: 'Chiron', type: 'PLANET', radius: 30, x: 70, y: -15, z: 360, color: '#58b89c', desc: 'Gesteinsplanet in der habitablen Zone' },
    { id: 'ac-moon', name: 'Chiron-Beta', type: 'MOND', radius: 11, x: 125, y: 12, z: 320, color: '#b7c4cf', desc: 'Kleiner Mond mit Eisoberfläche' },
    { id: 'ac-station', name: 'Relais Centauri-Nord', type: 'STATION', radius: 13, x: -65, y: 10, z: 230, color: '#6ee7ff', desc: 'Außenposten für den ersten Sprung' },
    { id: 'ac-asteroid', name: 'Centauri-7', type: 'ASTEROID', radius: 10, x: -180, y: -45, z: 460, color: '#8e98a3', desc: 'Dichter Metall-Asteroid' }
  ];

  const sectorCache = new Map();

  function generateSector(system) {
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
        type: 'SONNE',
        radius: 85 + Math.floor(rng() * 30),
        x: (rng() - 0.5) * 300,
        y: (rng() - 0.5) * 160,
        z: -1500 - rng() * 500,
        color: system.color || '#ffdca0',
        desc: 'Zentralstern (' + (system.spec || 'Hauptreihe') + ')'
      }
    ];

    const planetColors = ['#4d9be6', '#c97a4b', '#74b89a', '#c9b47a', '#8c83c9'];
    const planetCount = 2 + Math.floor(rng() * 3);
    for (let i = 1; i <= planetCount; i++) {
      const px = (rng() - 0.5) * 900;
      const py = (rng() - 0.5) * 180;
      const pz = 220 + i * 210 + rng() * 140;
      objects.push({
        id: `${key}-p${i}`,
        name: `${system.name} ${['I', 'II', 'III', 'IV', 'V'][i - 1]}`,
        type: 'PLANET',
        radius: 18 + Math.floor(rng() * 20),
        x: px,
        y: py,
        z: pz,
        color: planetColors[Math.floor(rng() * planetColors.length)],
        desc: `Planet im ${system.name}-System`
      });
      if (i === 1) {
        objects.push({
          id: `${key}-m1`,
          name: `${system.name} Ia`,
          type: 'MOND',
          radius: 9,
          x: px + 55,
          y: py + 18,
          z: pz - 30,
          color: '#c2cbd4',
          desc: `Mond von ${system.name} I`
        });
      }
    }

    objects.push({
      id: `${key}-ast`,
      name: `${system.name}-Gürtel A`,
      type: 'ASTEROID',
      radius: 10,
      x: (rng() - 0.5) * 480,
      y: (rng() - 0.5) * 120,
      z: 340 + rng() * 260,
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
