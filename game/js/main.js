// Sky Courier: the game itself. A courier prop plane over an island
// archipelago at sunset — thread the glowing rings, mind fuel and throttle,
// land on the runway island. Keyboard and mouse, no network, no files
// beyond this folder.
import { createWorld, updateWorld, nextRing, ringsRemaining, WORLD } from './world.js';
import { createPlane, updatePlane, addDamage, drawPlane } from './plane.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { MISSIONS, MISSION_ORDER, objectiveText, landingScore, timeBonus } from './missions.js';
import { bindInput, steerFromKeys, steerFromMouse, mouseIsDown } from './input.js';
import { ensureAudio, updateEngineSound, playRing, playLanding, playCrash, playClick, playWarning, toggleMute } from './audio.js';
import { clamp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  phase: 'title', // title | briefing | flying | paused | complete | crashed
  missionId: 'ring-run',
  mission: MISSIONS['ring-run'],
  missionName: MISSIONS['ring-run'].name,
  world: null,
  plane: null,
  score: 0,
  ringsLeft: 0,
  ringsPassed: 0,
  time: 0,
  distance: 0,
  objectiveText: '',
  crashReason: '',
  landing: null,
  breakdown: null,
  floaters: [],
  selectedMission: 0,
  frozen: false,
  shotMode: null,
  warnedLowFuel: false,
  warnedStall: false,
};

function startMission(missionId, seed) {
  state.missionId = missionId;
  state.mission = MISSIONS[missionId];
  state.missionName = state.mission.name;
  state.world = createWorld(seed ?? Math.floor(Math.random() * 100000), missionId);
  state.plane = createPlane();
  state.plane.fuel = state.mission.fuelStart;
  state.score = 0;
  state.ringsLeft = ringsRemaining(state.world);
  state.ringsPassed = 0;
  state.time = 0;
  state.distance = 0;
  state.crashReason = '';
  state.landing = null;
  state.breakdown = null;
  state.floaters = [];
  state.warnedLowFuel = false;
  state.warnedStall = false;
  state.objectiveText = objectiveText(state);
}

function startFlying() {
  state.phase = 'flying';
  ensureAudio();
  playClick();
}

function crash(reason) {
  if (state.phase !== 'flying') return;
  state.phase = 'crashed';
  state.crashReason = reason;
  playCrash();
}

function completeMission() {
  if (state.phase !== 'flying') return;
  const bonus = timeBonus(state.mission, state.time);
  state.score += bonus;
  state.breakdown = {
    rings: state.ringsPassed * 100,
    landing: state.landing ? state.landing.points : 0,
    time: bonus,
    total: state.score,
  };
  state.phase = 'complete';
  playLanding();
}

// One fixed update step.
function step(dt) {
  const plane = state.plane;
  const world = state.world;
  if (state.phase === 'title') {
    // Attract mode: the plane flies itself over the islands.
    const autoSteer = {
      roll: Math.sin(state.time * 0.35) * 0.5,
      pitch: Math.sin(state.time * 0.22) * 0.25,
      throttleUp: plane.throttle < 0.6,
      throttleDown: plane.throttle > 0.62,
      boost: false,
    };
    updatePlane(plane, autoSteer, world, dt);
    updateWorld(world, plane, dt);
    state.distance += plane.speed * dt;
    state.time += dt;
    return;
  }
  if (state.phase !== 'flying') return;

  const keys = steerFromKeys();
  const mouse = steerFromMouse(640, 470);
  const steer = {
    roll: clamp(keys.roll + (mouse ? mouse.roll * 0.7 : 0), -1, 1),
    pitch: clamp(keys.pitch + (mouse ? mouse.pitch * 0.7 : 0), -1, 1),
    throttleUp: keys.throttleUp || (mouse && mouse.active && mouse.pitch < -0.3),
    throttleDown: keys.throttleDown,
    boost: keys.boost,
  };
  if (plane.fuel <= 0) steer.throttleUp = false;

  const prevRingZ = world.rings.map((ring) => ring.z);
  updatePlane(plane, steer, world, dt);
  updateWorld(world, plane, dt);
  state.time += dt;
  state.distance += plane.speed * dt;
  updateEngineSound(plane.throttle, plane.speed);

  // Ring collection: the ring crossed the plane while the plane was inside it.
  world.rings.forEach((ring, i) => {
    if (ring.passed) return;
    if (prevRingZ[i] > 0 && ring.z <= 0) {
      const dx = Math.abs(plane.x - ring.x);
      const dy = Math.abs(plane.alt - ring.y);
      if (dx < ring.radius && dy < ring.radius) {
        ring.passed = true;
        state.ringsPassed += 1;
        state.ringsLeft = ringsRemaining(world);
        state.score += 100;
        state.floaters.push({ x: 640, y: 340, text: '+100  RING', life: 1.4 });
        playRing();
        state.objectiveText = objectiveText(state);
        if (state.ringsLeft === 0 && !state.mission.needsLanding) completeMission();
      }
    }
  });

  // Mountain peaks are solid.
  for (const peak of world.peaks) {
    if (Math.abs(peak.z) < 26 && Math.abs(plane.x - peak.x) < peak.radius * 0.7 && plane.alt < peak.height * 0.85) {
      crash('You clipped a mountain peak.');
      return;
    }
  }

  // Storm clouds batter the hull.
  for (const cloud of world.clouds) {
    if (!cloud.dark) continue;
    if (Math.abs(cloud.z) < 40 && Math.abs(plane.x - cloud.x) < cloud.size * 0.9 && Math.abs(plane.alt - cloud.y) < cloud.size * 0.5) {
      plane.x += (Math.random() - 0.5) * 30 * dt;
      if (addDamage(plane, 14 * dt)) {
        crash('The storm tore the plane apart.');
        return;
      }
    }
  }

  // The runway: land on the strip, or ditch in the sea.
  const runway = world.runway;
  const overStrip = runway.z <= 0 && runway.z + runway.stripLength >= 0;
  if (overStrip && Math.abs(plane.x - runway.x) < runway.stripHalf) {
    if (plane.alt <= runway.topY + 3) {
      if (Math.abs(plane.vy) <= 9 && plane.speed <= 72) {
        state.landing = landingScore(plane, runway);
        state.score += state.landing.points;
        if (state.mission.needsLanding && state.ringsLeft === 0) {
          completeMission();
        } else {
          // Touch-and-go: full tanks, keep flying.
          plane.fuel = 100;
          state.score += 0;
          state.floaters.push({ x: 640, y: 340, text: `LANDED  +${state.landing.points}  — REFUELLED`, life: 2 });
          plane.alt = runway.topY + 4;
          plane.vy = Math.abs(plane.vy) * 0.4;
          playLanding();
        }
      } else {
        crash('Hard landing — the undercarriage gave way.');
      }
      return;
    }
  }
  if (plane.alt <= 2) {
    crash('You ditched in the sea.');
    return;
  }

  // Warnings, once per approach to the limit.
  if (plane.fuel < 15 && !state.warnedLowFuel) {
    state.warnedLowFuel = true;
    playWarning();
  }
  if (plane.speed < 28 && !state.warnedStall) {
    state.warnedStall = true;
    playWarning();
  }
  if (plane.speed >= 30) state.warnedStall = false;
  if (plane.fuel >= 20) state.warnedLowFuel = false;

  for (const floater of state.floaters) floater.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

function render() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  if (!state.world || !state.plane) return;
  drawScene(ctx, state);
  if (state.phase !== 'title') drawPlane(ctx, state.plane, 640, 470, 1);
  else drawPlane(ctx, state.plane, 640, 470, 1);
  if (state.phase === 'flying' || state.phase === 'paused') drawHud(ctx, state);
  drawFloaters(ctx);
  if (state.phase === 'title') drawTitle(ctx);
  if (state.phase === 'briefing') drawBriefing(ctx);
  if (state.phase === 'paused') drawPaused(ctx);
  if (state.phase === 'complete') drawComplete(ctx);
  if (state.phase === 'crashed') drawCrashed(ctx);
}

function drawFloaters(ctx) {
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    ctx.globalAlpha = clamp(floater.life, 0, 1);
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(floater.text, floater.x, floater.y - (1.4 - floater.life) * 40);
  }
  ctx.globalAlpha = 1;
}

function dim(ctx) {
  ctx.fillStyle = 'rgba(8, 18, 34, 0.55)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
}

function card(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 24, 44, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('SKY COURIER', 640, 250);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Fly the sunset route. Thread the rings. Land the parcel.', 640, 296);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234, 246, 255, 0.85)';
  ctx.fillText('Arrows steer · W / S throttle · Space boost · Mouse steers too · P pause · M mute', 640, 340);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#7fe3ff';
  ctx.fillText('CHOOSE YOUR SORTIE — press 1, 2 or 3', 640, 420);
  MISSION_ORDER.forEach((id, i) => {
    const mission = MISSIONS[id];
    const y = 460 + i * 62;
    const selected = state.selectedMission === i;
    ctx.fillStyle = selected ? 'rgba(255, 200, 94, 0.16)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(340, y, 600, 50, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffc85e' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1} · ${mission.title}`, 366, y + 31);
    ctx.fillStyle = 'rgba(234, 246, 255, 0.75)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(mission.id === 'ring-run' ? '8 rings' : mission.id === 'delivery' ? '4 rings + landing' : '6 rings + storm landing', 914, y + 31);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER to fly', 640, 680);
  if (Math.sin(state.time * 3) > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('An original game — no real aircraft, places or brands.', 640, 716);
  }
}

function drawBriefing(ctx) {
  dim(ctx);
  card(ctx, 340, 210, 600, 340);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc85e';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(state.mission.title, 640, 268);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '17px system-ui, sans-serif';
  wrapText(ctx, state.mission.brief, 640, 312, 520, 26);
  ctx.fillStyle = 'rgba(234, 246, 255, 0.8)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Par time ${state.mission.parSeconds}s  ·  Fuel ${state.mission.fuelStart}%  ·  Rings ${state.world.rings.length}`, 640, 452);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER to take off', 640, 512);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const test = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth) lines.push(word);
    else lines[lines.length - 1] = test;
  }
  lines.forEach((line, i) => ctx.fillText(line, cx, y + i * lineHeight));
}

function drawPaused(ctx) {
  dim(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 380);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234, 246, 255, 0.85)';
  ctx.fillText('Press P to keep flying · R to restart the sortie', 640, 424);
}

function drawComplete(ctx) {
  dim(ctx);
  card(ctx, 380, 190, 520, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#39d67a';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('SORTIE COMPLETE', 640, 252);
  const b = state.breakdown || { rings: 0, landing: 0, time: 0, total: state.score };
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '18px system-ui, sans-serif';
  const rows = [
    [`Rings  (${state.ringsPassed} × 100)`, b.rings],
    ['Landing', b.landing],
    ['Time bonus', b.time],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillText(label, 430, 312 + i * 36);
    ctx.textAlign = 'right';
    ctx.fillText(`+${value}`, 850, 312 + i * 36);
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(430, 436);
  ctx.lineTo(850, 436);
  ctx.stroke();
  ctx.fillStyle = '#ffc85e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', 430, 480);
  ctx.textAlign = 'right';
  ctx.fillText(String(b.total), 850, 480);
  ctx.fillStyle = '#fff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Flown in ${Math.round(state.time)}s`, 640, 540);
  ctx.fillStyle = 'rgba(234, 246, 255, 0.85)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('R to fly again  ·  ENTER for the next sortie', 640, 566);
}

function drawCrashed(ctx) {
  dim(ctx);
  card(ctx, 380, 220, 520, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('DOWN', 640, 288);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(state.crashReason, 640, 332);
  ctx.fillStyle = 'rgba(234, 246, 255, 0.85)';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`Score ${state.score}  ·  Rings ${state.ringsPassed}/${state.world.rings.length}  ·  ${Math.round(state.time)}s flown`, 640, 380);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to try again', 640, 452);
}

// Screenshot scenes: deterministic setups driven by ?shot= and ?seed=, the
// same mechanism the starter uses. The game renders these states itself.
function setupShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 7);
  if (!shot) return false;
  state.shotMode = shot;
  if (shot === 'flight') {
    startMission('ring-run', seed);
    state.plane.alt = 120;
    state.plane.speed = 62;
    state.plane.throttle = 0.72;
    state.world.runway.z = 950;
    state.world.runway.x = 130;
    preSim(5, { roll: 0.25, pitch: 0.05 });
    state.phase = 'flying';
  } else if (shot === 'rings') {
    startMission('ring-run', seed);
    const ring = state.world.rings[0];
    ring.z = 300;
    ring.x = 40;
    ring.y = 115;
    state.plane.alt = 112;
    state.plane.speed = 58;
    state.plane.throttle = 0.68;
    preSim(1.2, { roll: 0.1, pitch: 0 });
    state.phase = 'flying';
  } else if (shot === 'landing') {
    startMission('delivery', seed);
    state.world.runway.z = 300;
    state.world.runway.x = 0;
    state.plane.alt = 46;
    state.plane.speed = 44;
    state.plane.throttle = 0.45;
    state.plane.x = 0;
    preSim(1, { roll: 0, pitch: 0.12 });
    state.phase = 'flying';
  } else if (shot === 'score') {
    startMission('ring-run', seed);
    state.plane.alt = 120;
    state.plane.speed = 60;
    state.plane.throttle = 0.7;
    preSim(4, { roll: 0.2, pitch: 0 });
    state.score = 840;
    state.ringsPassed = 8;
    state.ringsLeft = 0;
    state.time = 74;
    state.breakdown = { rings: 800, landing: 0, time: 40, total: 840 };
    state.phase = 'complete';
  } else {
    return false;
  }
  state.frozen = true;
  state.objectiveText = objectiveText(state);
  return true;
}

// Run the physics forward in fixed steps so a shot is the same every time.
function preSim(seconds, steer) {
  const steps = Math.round(seconds * 60);
  const savedPhase = state.phase;
  state.phase = 'flying';
  for (let i = 0; i < steps; i++) {
    const s = {
      roll: steer.roll * Math.sin(i / 60),
      pitch: steer.pitch,
      throttleUp: false,
      throttleDown: false,
      boost: false,
    };
    const plane = state.plane;
    const world = state.world;
    const prevRingZ = world.rings.map((ring) => ring.z);
    updatePlane(plane, s, world, 1 / 60);
    updateWorld(world, plane, 1 / 60);
    state.time += 1 / 60;
    state.distance += plane.speed / 60;
    world.rings.forEach((ring, j) => {
      if (!ring.passed && prevRingZ[j] > 0 && ring.z <= 0) {
        const dx = Math.abs(plane.x - ring.x);
        const dy = Math.abs(plane.alt - ring.y);
        if (dx < ring.radius && dy < ring.radius) {
          ring.passed = true;
          state.ringsPassed += 1;
          state.ringsLeft = ringsRemaining(world);
          state.score += 100;
        }
      }
    });
    if (plane.alt <= 2) plane.alt = 40;
  }
  state.phase = savedPhase;
}

function onKey(key) {
  ensureAudio();
  if (key === 'm') {
    toggleMute();
    return;
  }
  if (state.phase === 'title') {
    if (key === '1' || key === '2' || key === '3') {
      state.selectedMission = Number(key) - 1;
      playClick();
    } else if (key === 'enter') {
      startMission(MISSION_ORDER[state.selectedMission]);
      state.phase = 'briefing';
      playClick();
    }
    return;
  }
  if (state.phase === 'briefing') {
    if (key === 'enter') startFlying();
    return;
  }
  if (state.phase === 'flying') {
    if (key === 'p' || key === 'escape') state.phase = 'paused';
    if (key === 'r') {
      startMission(state.missionId);
      state.phase = 'briefing';
    }
    return;
  }
  if (state.phase === 'paused') {
    if (key === 'p' || key === 'escape' || key === 'enter') state.phase = 'flying';
    if (key === 'r') {
      startMission(state.missionId);
      state.phase = 'briefing';
    }
    return;
  }
  if (state.phase === 'complete') {
    if (key === 'r') {
      startMission(state.missionId);
      state.phase = 'briefing';
    } else if (key === 'enter') {
      const next = (MISSION_ORDER.indexOf(state.missionId) + 1) % MISSION_ORDER.length;
      startMission(MISSION_ORDER[next]);
      state.phase = 'briefing';
    }
    return;
  }
  if (state.phase === 'crashed') {
    if (key === 'r' || key === 'enter') {
      startMission(state.missionId);
      state.phase = 'briefing';
    }
  }
}

function onClick() {
  ensureAudio();
  if (state.phase === 'title') {
    startMission(MISSION_ORDER[state.selectedMission]);
    state.phase = 'briefing';
  } else if (state.phase === 'briefing') {
    startFlying();
  } else if (state.phase === 'complete' || state.phase === 'crashed') {
    startMission(state.missionId);
    state.phase = 'briefing';
  }
}

bindInput(canvas, { onKey, onClick });

// The title screen flies over a live world behind it.
startMission('ring-run', 20261127);
state.phase = 'title';

const shot = setupShot();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    step(dt);
    state.time += 0; // time advances inside step while flying or in attract mode
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Mark the page ready for the screenshot tool: the first frame is painted.
// The state handle is for local play-testing only.
window.__skyCourierReady = true;
window.__skyCourier = state;
