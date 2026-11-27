// Everything the pilot sees outside the cockpit: sunset sky, sun, distant
// mountains, glittering sea, islands, the runway island, storm clouds and
// the glowing target rings. All of it is drawn, nothing is an image file.
import { WORLD, project } from './world.js';
import { clamp } from './rng.js';

export function drawScene(ctx, state) {
  const { world, plane } = state;
  drawSky(ctx, state);
  drawDistantMountains(ctx, state);
  drawSea(ctx, state);
  drawRunwayIsland(ctx, state);
  drawIslands(ctx, state);
  drawPeaks(ctx, state);
  drawClouds(ctx, state);
  drawRings(ctx, state);
  drawPlaneShadow(ctx, state);
  void world;
  void plane;
}

function drawSky(ctx, state) {
  const storm = state.world.storm;
  const top = storm ? '#3a3f5e' : '#2e4d7b';
  const mid = storm ? '#6d6a80' : '#7fb2d9';
  const low = storm ? '#c98d6b' : '#ffd9a0';
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.horizon + 40);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.55, mid);
  gradient.addColorStop(1, low);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.horizon + 40);

  // Sun, low over the sea.
  const sunX = 1010;
  const sunY = 218;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 196, 110, 0.55)');
  glow.addColorStop(1, 'rgba(255, 196, 110, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
}

function drawDistantMountains(ctx, state) {
  // Two slow parallax ridges; they drift with the heading so turning the
  // plane pans the world.
  const offset = state.plane.heading * 160;
  drawRidge(ctx, offset * 0.4, WORLD.horizon, 150, 'rgba(74, 92, 140, 0.55)', 0);
  drawRidge(ctx, offset * 0.7, WORLD.horizon, 90, 'rgba(52, 68, 112, 0.75)', 700);
}

function drawRidge(ctx, offset, baseY, height, color, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, baseY);
  const step = 90;
  for (let x = -40; x <= WORLD.width + 40; x += step) {
    const px = x - ((offset + phase) % (step * 2));
    const peak = height * (0.4 + 0.6 * Math.abs(Math.sin((x + phase) * 0.021)));
    ctx.lineTo(px + step / 2, baseY - peak);
    ctx.lineTo(px + step, baseY);
  }
  ctx.lineTo(WORLD.width + 40, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawSea(ctx, state) {
  const gradient = ctx.createLinearGradient(0, WORLD.horizon, 0, WORLD.height);
  gradient.addColorStop(0, state.world.storm ? '#3d6a72' : '#2f8f8a');
  gradient.addColorStop(0.5, state.world.storm ? '#1f4d5e' : '#17617e');
  gradient.addColorStop(1, '#0d3a56');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, WORLD.horizon, WORLD.width, WORLD.height - WORLD.horizon);

  // Sun glitter: a shimmering band under the sun.
  const sunX = 1010;
  const t = state.time;
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 26; i++) {
    const wobble = Math.sin(t * 1.4 + i * 1.7) * 22;
    const y = WORLD.horizon + 26 + i * 16;
    const width = 26 + i * 7;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 220, 150, 0.5)' : 'rgba(255, 240, 200, 0.28)';
    ctx.fillRect(sunX - width / 2 + wobble, y, width, 2.5);
  }
  ctx.restore();

  // Wave sparkles drifting past.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  for (let i = 0; i < 40; i++) {
    const z = 200 + ((i * 173 + state.distance * 0.9) % 2000);
    const scale = WORLD.focal / (z + 60);
    const x = ((i * 331) % 1280) - state.plane.x * scale * 0.4;
    const y = WORLD.horizon + 30 + ((i * 97) % 430) * (1 - scale * 0.35);
    if (x > -10 && x < WORLD.width + 10) ctx.fillRect(x, y, 14 * scale + 4, 1.6);
  }
}

function drawIslands(ctx, state) {
  const { plane } = state;
  const sorted = [...state.world.islands].sort((a, b) => b.z - a.z);
  for (const island of sorted) {
    if (island.z < -40 || island.z > WORLD.farZ) continue;
    const base = project(island.x, 0, island.z, plane.x, plane.alt);
    const top = project(island.x, island.height, island.z, plane.x, plane.alt);
    const radius = island.radius * base.scale;
    if (radius < 3) continue;
    // Sand rim.
    ctx.fillStyle = '#e8d29a';
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, radius, radius * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    // Green dome.
    ctx.fillStyle = `hsl(${island.hue}, 52%, 38%)`;
    ctx.beginPath();
    ctx.moveTo(base.x - radius, base.y);
    ctx.quadraticCurveTo(base.x - radius * 0.7, top.y, base.x, top.y);
    ctx.quadraticCurveTo(base.x + radius * 0.7, top.y, base.x + radius, base.y);
    ctx.closePath();
    ctx.fill();
    // Highlight on the sunny side.
    ctx.fillStyle = `hsla(${island.hue}, 55%, 55%, 0.5)`;
    ctx.beginPath();
    ctx.moveTo(base.x - radius * 0.55, base.y - 2);
    ctx.quadraticCurveTo(base.x - radius * 0.4, top.y + 4, base.x - radius * 0.1, top.y + 2);
    ctx.quadraticCurveTo(base.x - radius * 0.35, base.y - radius * 0.12, base.x - radius * 0.55, base.y - 2);
    ctx.closePath();
    ctx.fill();
    // Palm silhouettes, only while the dome is on screen.
    if (base.y < 760) {
      ctx.strokeStyle = '#1e4d33';
      ctx.lineWidth = Math.max(1, 2 * base.scale);
      for (let p = 0; p < island.palms; p++) {
        const px = base.x + (p - island.palms / 2) * radius * 0.5;
        const py = base.y - radius * 0.16 - (p % 2) * radius * 0.08;
        const h = radius * 0.22;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + 2, py - h);
        ctx.moveTo(px + 2, py - h);
        ctx.lineTo(px - 8, py - h - 5);
        ctx.moveTo(px + 2, py - h);
        ctx.lineTo(px + 10, py - h - 4);
        ctx.stroke();
      }
    }
  }
}

function drawPeaks(ctx, state) {
  const { plane } = state;
  const sorted = [...state.world.peaks].sort((a, b) => b.z - a.z);
  for (const peak of sorted) {
    if (peak.z < -40 || peak.z > WORLD.farZ) continue;
    const base = project(peak.x, 0, peak.z, plane.x, plane.alt);
    const top = project(peak.x, peak.height, peak.z, plane.x, plane.alt);
    const radius = peak.radius * base.scale;
    if (radius < 3) continue;
    const gradient = ctx.createLinearGradient(base.x, top.y, base.x, base.y);
    gradient.addColorStop(0, '#5d6b7a');
    gradient.addColorStop(1, '#2c3a4a');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(base.x - radius, base.y);
    ctx.lineTo(base.x, top.y);
    ctx.lineTo(base.x + radius, base.y);
    ctx.closePath();
    ctx.fill();
    // Snow cap.
    ctx.fillStyle = 'rgba(240, 246, 252, 0.9)';
    ctx.beginPath();
    ctx.moveTo(base.x - radius * 0.28, top.y + (base.y - top.y) * 0.24);
    ctx.lineTo(base.x, top.y);
    ctx.lineTo(base.x + radius * 0.28, top.y + (base.y - top.y) * 0.24);
    ctx.lineTo(base.x + radius * 0.12, top.y + (base.y - top.y) * 0.3);
    ctx.lineTo(base.x, top.y + (base.y - top.y) * 0.26);
    ctx.lineTo(base.x - radius * 0.12, top.y + (base.y - top.y) * 0.3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRunwayIsland(ctx, state) {
  const { plane } = state;
  const runway = state.world.runway;
  if (!runway || runway.z < -700 || runway.z > WORLD.farZ + 400) return;
  const near = project(runway.x, runway.topY, runway.z, plane.x, plane.alt);
  const far = project(runway.x, runway.topY, runway.z + runway.stripLength, plane.x, plane.alt);
  const nearW = runway.radius * near.scale;
  const farW = runway.radius * far.scale;
  if (nearW < 4 && farW < 4) return;
  // Flat island.
  ctx.fillStyle = '#3f7d4e';
  ctx.beginPath();
  ctx.ellipse(near.x, near.y, Math.max(nearW, 6), Math.max(nearW * 0.24, 3), 0, 0, Math.PI * 2);
  ctx.fill();
  // The strip itself, drawn in perspective between the near and far ends.
  const halfNear = runway.stripHalf * near.scale;
  const halfFar = runway.stripHalf * far.scale;
  ctx.fillStyle = '#3a3f46';
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear, near.y);
  ctx.lineTo(far.x - halfFar, far.y);
  ctx.lineTo(far.x + halfFar, far.y);
  ctx.lineTo(near.x + halfNear, near.y);
  ctx.closePath();
  ctx.fill();
  // Centreline dashes.
  ctx.strokeStyle = '#f5f5f0';
  ctx.lineWidth = Math.max(1, 2.5 * near.scale);
  const dashes = 6;
  for (let i = 0; i < dashes; i++) {
    const t0 = i / dashes;
    const t1 = (i + 0.5) / dashes;
    const z0 = runway.z + t0 * runway.stripLength;
    const z1 = runway.z + t1 * runway.stripLength;
    const p0 = project(runway.x, runway.topY + 0.4, z0, plane.x, plane.alt);
    const p1 = project(runway.x, runway.topY + 0.4, z1, plane.x, plane.alt);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  // Threshold lights: green at the near end, red at the far end.
  drawLightRow(ctx, near, halfNear, '#39d67a');
  drawLightRow(ctx, far, halfFar, '#ff5a5a');
  // Windsock on the side.
  const sock = project(runway.x + runway.radius * 0.7, runway.topY + 26, runway.z + 60, plane.x, plane.alt);
  if (sock.scale > 0.15) {
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = Math.max(1, 2 * sock.scale);
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y + 18 * sock.scale);
    ctx.lineTo(sock.x, sock.y);
    ctx.stroke();
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y);
    ctx.lineTo(sock.x + 22 * sock.scale + (state.world.gust || 0) * 6, sock.y + 3 * sock.scale);
    ctx.lineTo(sock.x, sock.y + 7 * sock.scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawLightRow(ctx, p, half, color) {
  ctx.fillStyle = color;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(p.x + (i * half) / 2, p.y, Math.max(1.5, 3 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(ctx, state) {
  const { plane } = state;
  const sorted = [...state.world.clouds].sort((a, b) => b.z - a.z);
  for (const cloud of sorted) {
    if (cloud.z < -40 || cloud.z > WORLD.farZ) continue;
    const p = project(cloud.x, cloud.y, cloud.z, plane.x, plane.alt);
    const size = cloud.size * p.scale;
    if (size < 2) continue;
    ctx.save();
    ctx.globalAlpha = cloud.dark ? 0.85 : 0.75;
    ctx.fillStyle = cloud.dark ? '#4a4a58' : '#ffffff';
    for (const [dx, dy, r] of [[-0.9, 0.1, 0.55], [0, -0.25, 0.75], [0.9, 0.12, 0.5], [0.3, 0.25, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * size, p.y + dy * size, r * size, r * size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRings(ctx, state) {
  const { plane } = state;
  const sorted = [...state.world.rings].sort((a, b) => b.z - a.z);
  for (const ring of sorted) {
    if (ring.z < -30 || ring.z > WORLD.farZ) continue;
    const p = project(ring.x, ring.y, ring.z, plane.x, plane.alt);
    const radius = ring.radius * p.scale;
    if (radius < 2) continue;
    const pulse = 1 + Math.sin(state.time * 3 + ring.index) * 0.05;
    const r = radius * pulse;
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.7, p.x, p.y, r * 1.6);
    if (ring.passed) {
      glow.addColorStop(0, 'rgba(120, 220, 160, 0.12)');
      glow.addColorStop(1, 'rgba(120, 220, 160, 0)');
    } else {
      glow.addColorStop(0, 'rgba(255, 200, 90, 0.22)');
      glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.strokeStyle = ring.passed ? 'rgba(110, 220, 150, 0.75)' : '#ffc85e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.strokeStyle = ring.passed ? 'rgba(220, 255, 230, 0.9)' : '#fff3d0';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    // Ring number, so the pilot can count the route.
    if (!ring.passed && r > 12) {
      ctx.fillStyle = '#fff3d0';
      ctx.font = `bold ${Math.max(11, Math.min(26, r * 0.5))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ring.index + 1), p.x, p.y);
    }
  }
}

function drawPlaneShadow(ctx, state) {
  const { plane } = state;
  const p = project(plane.x, 0, 90, plane.x, plane.alt);
  const width = clamp(90 - plane.alt * 0.14, 18, 90);
  ctx.fillStyle = `rgba(10, 30, 50, ${clamp(0.34 - plane.alt * 0.0006, 0.06, 0.34)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, width, width * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
}
