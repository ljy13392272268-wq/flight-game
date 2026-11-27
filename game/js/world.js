// The world the plane flies through: islands, mountain peaks, glowing rings,
// clouds and the runway island. Everything is placed by a seeded RNG so a
// screenshot scene rebuilds exactly, and objects recycle ahead of the plane
// as it flies past them.
import { makeRng, range, clamp } from './rng.js';

export const WORLD = {
  width: 1280,
  height: 800,
  horizon: 330,
  focal: 620,
  farZ: 2400,
  seaLevel: 0,
};

// Project a world point (x metres lateral, y metres up, z metres ahead) onto
// the screen. The camera sits at the plane, looking forward.
export function project(x, y, z, camX, camY) {
  const scale = WORLD.focal / (z + 60);
  return {
    x: WORLD.width / 2 + (x - camX) * scale,
    y: WORLD.horizon - (y - camY) * scale,
    scale,
  };
}

export function createWorld(seed, mission) {
  const rng = makeRng(seed);
  const world = {
    rng,
    seed,
    mission,
    rings: [],
    islands: [],
    clouds: [],
    peaks: [],
    runway: null,
    ringIndex: 0,
    storm: mission === 'storm',
    gust: 0,
    gustTimer: 0,
  };
  // The runway island is the destination: a flat island far ahead with a
  // lit strip the pilot can actually land on.
  world.runway = makeRunwayIsland(rng, mission);
  for (let i = 0; i < 7; i++) world.islands.push(makeIsland(rng, 300 + i * 300));
  for (let i = 0; i < 5; i++) world.peaks.push(makePeak(rng, 500 + i * 380));
  for (let i = 0; i < 14; i++) world.clouds.push(makeCloud(rng, 200 + i * 160, world.storm));
  layRings(world, rng, mission);
  return world;
}

function makeRunwayIsland(rng, mission) {
  const x = mission === 'delivery' ? 40 : -60;
  return { x, z: 1500, radius: 190, topY: 10, stripHalf: 13, stripLength: 320 };
}

function makeIsland(rng, z) {
  // Islands stay off the flight corridor so the pilot always has open sea
  // ahead; the corridor is where the rings and the runway live.
  const side = rng() < 0.5 ? -1 : 1;
  return {
    x: side * range(rng, 260, 750),
    z: z + range(rng, -80, 80),
    radius: range(rng, 90, 210),
    height: range(rng, 26, 70),
    palms: Math.floor(range(rng, 2, 7)),
    hue: pickHue(rng),
  };
}

function makePeak(rng, z) {
  const side = rng() < 0.5 ? -1 : 1;
  return {
    x: side * range(rng, 300, 680),
    z: z + range(rng, -60, 60),
    radius: range(rng, 60, 120),
    height: range(rng, 130, 240),
  };
}

function makeCloud(rng, z, storm) {
  return {
    x: range(rng, -800, 800),
    y: range(rng, 120, 320),
    z: z + range(rng, -60, 60),
    size: range(rng, 40, 110),
    dark: storm && rng() < 0.45,
    drift: range(rng, -6, 6),
  };
}

function pickHue(rng) {
  const hues = [150, 95, 170, 120];
  return hues[Math.floor(rng() * hues.length)];
}

// Rings form the route: a gentle slalom that climbs, dips and turns, so the
// pilot has to work the throttle and the bank instead of flying straight.
function layRings(world, rng, mission) {
  const count = mission === 'ring-run' ? 8 : mission === 'delivery' ? 4 : 6;
  let x = 0;
  let y = 110;
  let z = 420;
  for (let i = 0; i < count; i++) {
    x = clamp(x + range(rng, -160, 160), -420, 420);
    y = clamp(y + range(rng, -45, 45), 45, 220);
    z += range(rng, 260, 380);
    world.rings.push({ x, y, z, radius: 26, passed: false, index: i });
  }
  // After the last ring the runway sits on the route home.
  world.runway.z = z + 700;
  world.runway.x = clamp(x + range(rng, -80, 80), -200, 200);
}

export function updateWorld(world, plane, dt) {
  const speed = plane.speed;
  const advance = speed * dt;
  for (const ring of world.rings) ring.z -= advance;
  for (const island of world.islands) island.z -= advance;
  for (const peak of world.peaks) peak.z -= advance;
  for (const cloud of world.clouds) {
    cloud.z -= advance;
    cloud.x += cloud.drift * dt;
  }
  world.runway.z -= advance;

  // Recycle anything flown past so the archipelago never runs out.
  const rng = world.rng;
  for (const island of world.islands) {
    if (island.z < -120) Object.assign(island, makeIsland(rng, WORLD.farZ + range(rng, 0, 300)));
  }
  for (const peak of world.peaks) {
    if (peak.z < -120) Object.assign(peak, makePeak(rng, WORLD.farZ + range(rng, 0, 300)));
  }
  for (const cloud of world.clouds) {
    if (cloud.z < -120) Object.assign(cloud, makeCloud(rng, WORLD.farZ + range(rng, 0, 300), world.storm));
  }
  if (world.runway.z < -600) {
    world.runway.z = WORLD.farZ + 600;
    world.runway.x = range(rng, -200, 200);
  }

  // Storm gusts shove the plane sideways and up or down in slow waves.
  if (world.storm) {
    world.gustTimer -= dt;
    if (world.gustTimer <= 0) {
      world.gust = range(rng, -1, 1);
      world.gustTimer = range(rng, 1.2, 2.6);
    }
  } else {
    world.gust = 0;
  }
}

// The next ring the pilot should aim for.
export function nextRing(world) {
  return world.rings.find((ring) => !ring.passed) || null;
}

export function ringsRemaining(world) {
  return world.rings.filter((ring) => !ring.passed).length;
}
