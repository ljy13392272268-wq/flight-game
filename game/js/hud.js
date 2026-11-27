// The instruments: airspeed and altitude tapes, a heading compass, fuel and
// throttle bars, score and the mission objective. Lit amber and cyan on
// translucent panels, so they read as flown instruments, not drawn labels.
import { clamp } from './rng.js';

const AMBER = '#ffc85e';
const CYAN = '#7fe3ff';
const PANEL = 'rgba(10, 22, 38, 0.62)';

function panel(ctx, x, y, w, h, radius) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius || 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function tape(ctx, x, y, w, h, value, step, unit, format, accent) {
  panel(ctx, x, y, w, h, 8);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();
  const centre = y + h / 2;
  const pxPerUnit = h / (step * 6);
  const base = Math.floor(value / step) * step;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    const ty = centre - (v - value) * pxPerUnit;
    if (ty < y + 8 || ty > y + h - 8) continue;
    const major = v % (step * 2) === 0;
    ctx.strokeStyle = major ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + 6, ty);
    ctx.lineTo(x + (major ? 18 : 12), ty);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = 'rgba(230, 244, 255, 0.9)';
      ctx.fillText(format(v), x + 22, ty);
    }
  }
  ctx.restore();
  // Current value readout: a lit band across the tape, text inside it.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x + 4, centre - 12, w - 8, 24, 5);
  ctx.fill();
  ctx.fillStyle = '#0a1626';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(format(value), x + w / 2, centre);
  ctx.fillStyle = 'rgba(230, 244, 255, 0.75)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText(unit, x + w / 2, y + h - 9);
}

export function drawHud(ctx, state) {
  const { plane } = state;
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.round(plane.alt * 3.281);
  const headingDeg = Math.round(((plane.heading * 180) / Math.PI + 360) % 360);

  // Airspeed tape, left.
  tape(ctx, 16, 84, 96, 210, knots, 10, 'KT', (v) => String(Math.round(v)), AMBER);
  // Altitude tape, right.
  tape(ctx, 1168, 84, 96, 210, feet, 100, 'FT', (v) => String(Math.round(v)), CYAN);

  // Heading compass, top centre.
  drawCompass(ctx, 640, 30, headingDeg);

  // Fuel, score and rings, top right.
  panel(ctx, 1064, 16, 200, 56, 10);
  ctx.fillStyle = 'rgba(230, 244, 255, 0.8)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FUEL', 1078, 32);
  const fuelW = 118;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.roundRect(1124, 24, fuelW, 12, 6);
  ctx.fill();
  const fuelFrac = clamp(plane.fuel / 100, 0, 1);
  ctx.fillStyle = fuelFrac > 0.3 ? '#39d67a' : fuelFrac > 0.15 ? AMBER : '#ff5a5a';
  ctx.beginPath();
  ctx.roundRect(1124, 24, fuelW * fuelFrac, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(plane.fuel)}%`, 1252, 31);
  ctx.fillStyle = 'rgba(230, 244, 255, 0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, 1252, 56);

  // Rings remaining, top left under the tape: stacked so long mission
  // names never collide with the count.
  panel(ctx, 16, 16, 220, 76, 10);
  ctx.fillStyle = 'rgba(230, 244, 255, 0.8)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MISSION', 30, 32);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(state.missionName, 30, 54);
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`RINGS ${state.ringsLeft} LEFT`, 30, 74);

  // Throttle bar and vertical speed, bottom centre.
  drawThrottle(ctx, 640, 756, plane);
  drawVerticalSpeed(ctx, 640, 756, plane);

  // Objective line, below the compass so it never covers the heading.
  ctx.fillStyle = 'rgba(10, 22, 38, 0.55)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const objective = state.objectiveText;
  const textWidth = ctx.measureText(objective).width;
  ctx.beginPath();
  ctx.roundRect(640 - textWidth / 2 - 14, 92, textWidth + 28, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(objective, 640, 106);

  // Damage bar, bottom left.
  if (plane.damage > 0) {
    panel(ctx, 16, 728, 200, 56, 10);
    ctx.fillStyle = 'rgba(230, 244, 255, 0.8)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HULL', 30, 744);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(76, 738, 124, 12, 6);
    ctx.fill();
    ctx.fillStyle = plane.damage > 60 ? '#ff5a5a' : AMBER;
    ctx.beginPath();
    ctx.roundRect(76, 738, 124 * (1 - plane.damage / 100), 12, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`${100 - Math.round(plane.damage)}%`, 30, 768);
  }

  // Warnings, flashing centre screen.
  const warnings = [];
  if (plane.speed < 28 && state.phase === 'flying') warnings.push('STALL — PUSH THE THROTTLE');
  if (plane.fuel < 15 && plane.fuel > 0) warnings.push('LOW FUEL — FIND THE RUNWAY');
  if (plane.alt < 25 && plane.vy < -6) warnings.push('PULL UP');
  if (warnings.length > 0 && Math.sin(state.time * 6) > -0.2) {
    ctx.fillStyle = '#ff5a5a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(warnings[0], 640, 200);
  }
}

function drawCompass(ctx, cx, cy, headingDeg) {
  panel(ctx, cx - 150, cy - 18, 300, 36, 18);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - 150, cy - 18, 300, 36, 18);
  ctx.clip();
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pxPerDeg = 3;
  for (let d = -60; d <= 60; d += 15) {
    const deg = (headingDeg + d + 360) % 360;
    const x = cx + d * pxPerDeg;
    const label = deg % 90 === 0 ? ['N', 'E', 'S', 'W'][Math.round(deg / 90) % 4] : String(deg);
    ctx.fillStyle = deg % 90 === 0 ? AMBER : 'rgba(230, 244, 255, 0.85)';
    ctx.fillText(label, x, cy);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(x, cy + 12);
    ctx.lineTo(x, cy + 16);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 18);
  ctx.lineTo(cx + 6, cy - 18);
  ctx.lineTo(cx, cy - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${String(headingDeg).padStart(3, '0')}°`, cx, cy + 30);
}

function drawThrottle(ctx, cx, cy, plane) {
  const x = cx - 170;
  const w = 340;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, cy - 8, w, 14, 7);
  ctx.fill();
  const frac = clamp(plane.throttle, 0, 1);
  const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
  gradient.addColorStop(0, '#39d67a');
  gradient.addColorStop(0.6, AMBER);
  gradient.addColorStop(1, '#ff5a5a');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(x + 2, cy - 6, (w - 4) * frac, 10, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(230, 244, 255, 0.9)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('THR', x, cy - 16);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(frac * 100)}%`, x + w, cy - 16);
  if (plane.boost) {
    ctx.fillStyle = '#ff9d4d';
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('BOOST', cx, cy - 16);
  }
}

function drawVerticalSpeed(ctx, cx, cy, plane) {
  const vy = plane.vy;
  const arrow = vy > 1 ? '▲' : vy < -1 ? '▼' : '—';
  ctx.fillStyle = vy < -6 ? '#ff5a5a' : 'rgba(230, 244, 255, 0.9)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${arrow} ${Math.abs(Math.round(vy * 3.28))} ft/s`, cx + 190, cy + 4);
}
