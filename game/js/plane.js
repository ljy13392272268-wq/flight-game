// The courier plane: its flight model and how it is drawn in the chase view.
// Flying rewards throttle and turn discipline: climbing bleeds speed, a hard
// bank bleeds speed, diving gains it, and below stall speed the plane sinks.
import { clamp, lerp } from './rng.js';

export const PLANE = {
  stallSpeed: 26,
  maxSpeed: 96,
  cruiseAlt: 110,
};

export function createPlane() {
  return {
    x: 0,
    alt: PLANE.cruiseAlt,
    speed: 52,
    heading: 0, // radians, 0 = straight ahead
    bank: 0, // radians, positive = banking right
    pitch: 0, // radians, positive = nose up
    throttle: 0.62,
    fuel: 100,
    damage: 0, // 0..100, 100 = destroyed
    vy: 0, // vertical speed m/s
    propAngle: 0,
    boost: 0,
  };
}

// One physics step. steer: { roll -1..1, pitch -1..1, throttleUp, throttleDown, boost }
export function updatePlane(plane, steer, world, dt) {
  // Throttle: W/S nudge it, Shift/Ctrl hold it at the ends.
  if (steer.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (steer.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  plane.boost = steer.boost && plane.fuel > 0 ? 1 : 0;

  // Bank follows the stick with a little lag, and the bank turns the plane.
  const targetBank = clamp(steer.roll, -1, 1) * 0.85;
  plane.bank = lerp(plane.bank, targetBank, clamp(dt * 3.2, 0, 1));
  plane.heading += plane.bank * plane.speed * 0.0016 * dt * 60 * 0.016;
  plane.heading = clamp(plane.heading, -0.9, 0.9);
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.x = clamp(plane.x, -900, 900);

  // Pitch: nose up climbs and costs speed, nose down dives and gains it.
  const targetPitch = clamp(steer.pitch, -1, 1) * 0.32;
  plane.pitch = lerp(plane.pitch, targetPitch, clamp(dt * 3.0, 0, 1));

  const targetSpeed = 18 + plane.throttle * 72 + (plane.boost ? 14 : 0);
  const speedRate = plane.pitch > 0 ? 0.35 : 0.6;
  plane.speed = lerp(plane.speed, targetSpeed, clamp(dt * speedRate, 0, 1));
  plane.speed -= Math.sin(plane.pitch) * 22 * dt;
  plane.speed = clamp(plane.speed, 8, PLANE.maxSpeed + 16);

  // Vertical speed comes from pitch and lift; below stall speed the plane sinks.
  const lift = plane.speed < PLANE.stallSpeed ? (plane.speed / PLANE.stallSpeed - 1) * 14 : 0;
  plane.vy = Math.sin(plane.pitch) * plane.speed * 0.9 + lift;
  plane.alt += plane.vy * dt;
  plane.alt = clamp(plane.alt, 0, 420);

  // Storm gusts shove the plane around.
  if (world && world.gust) {
    plane.x += world.gust * 14 * dt;
    plane.alt += world.gust * 4 * dt;
  }

  // Fuel drains with throttle; boost burns extra.
  if (plane.throttle > 0) {
    plane.fuel -= (0.35 + plane.throttle * 1.9 + plane.boost * 1.6) * dt;
    plane.fuel = Math.max(0, plane.fuel);
    if (plane.fuel <= 0) plane.throttle = 0;
  }

  plane.propAngle += dt * (6 + plane.throttle * 42);
}

export function addDamage(plane, amount) {
  plane.damage = clamp(plane.damage + amount, 0, 100);
  return plane.damage >= 100;
}

// Draw the plane from behind, centred on (cx, cy), banking with the turn.
// Cream fuselage, teal wings, orange courier stripe, spinning prop.
export function drawPlane(ctx, plane, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(performance.now() / 380) * 1.5 * scale);
  ctx.rotate(-plane.bank * 0.55);
  ctx.scale(scale, scale);

  // Soft shadow of the wings on the fuselage side.
  ctx.fillStyle = 'rgba(20, 40, 70, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 26, 78, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wings.
  ctx.fillStyle = '#1f7a6d';
  ctx.strokeStyle = '#155e54';
  ctx.lineWidth = 2;
  drawWing(ctx, -1);
  drawWing(ctx, 1);

  // Tailplane.
  ctx.fillStyle = '#1f7a6d';
  ctx.beginPath();
  ctx.moveTo(-34, -52);
  ctx.lineTo(-58, -66);
  ctx.lineTo(-58, -56);
  ctx.lineTo(-30, -44);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(34, -52);
  ctx.lineTo(58, -66);
  ctx.lineTo(58, -56);
  ctx.lineTo(30, -44);
  ctx.closePath();
  ctx.fill();

  // Tail fin.
  ctx.fillStyle = '#e8722a';
  ctx.beginPath();
  ctx.moveTo(-4, -50);
  ctx.lineTo(-8, -84);
  ctx.lineTo(10, -84);
  ctx.lineTo(12, -50);
  ctx.closePath();
  ctx.fill();

  // Fuselage.
  const fuselage = ctx.createLinearGradient(-14, 0, 14, 0);
  fuselage.addColorStop(0, '#f7ead0');
  fuselage.addColorStop(0.5, '#fff6e0');
  fuselage.addColorStop(1, '#e8d3ac');
  ctx.fillStyle = fuselage;
  ctx.strokeStyle = '#b89a68';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.quadraticCurveTo(15, -60, 15, -20);
  ctx.quadraticCurveTo(15, 22, 8, 34);
  ctx.quadraticCurveTo(0, 40, -8, 34);
  ctx.quadraticCurveTo(-15, 22, -15, -20);
  ctx.quadraticCurveTo(-15, -60, 0, -78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Orange courier stripe.
  ctx.fillStyle = '#e8722a';
  ctx.beginPath();
  ctx.moveTo(-15, -34);
  ctx.quadraticCurveTo(0, -28, 15, -34);
  ctx.lineTo(15, -24);
  ctx.quadraticCurveTo(0, -18, -15, -24);
  ctx.closePath();
  ctx.fill();

  // Canopy.
  ctx.fillStyle = '#274b63';
  ctx.beginPath();
  ctx.ellipse(0, -52, 8, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 230, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-2, -56, 3.5, 7, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Prop disc and blades at the nose.
  const prop = ctx.createRadialGradient(0, -78, 2, 0, -78, 26);
  prop.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  prop.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
  ctx.fillStyle = prop;
  ctx.beginPath();
  ctx.ellipse(0, -78, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -78);
  ctx.rotate(plane.propAngle);
  ctx.strokeStyle = 'rgba(40, 50, 60, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(22, 0);
  ctx.moveTo(0, -7);
  ctx.lineTo(0, 7);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#33414f';
  ctx.beginPath();
  ctx.arc(0, -78, 4, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: red port, green starboard, blinking white tail.
  const blink = Math.sin(performance.now() / 240) > 0;
  ctx.fillStyle = '#ff4d4d';
  ctx.beginPath();
  ctx.arc(-86, 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#37d67a';
  ctx.beginPath();
  ctx.arc(86, 2, 3, 0, Math.PI * 2);
  ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 38, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWing(ctx, side) {
  ctx.beginPath();
  ctx.moveTo(side * 10, -18);
  ctx.lineTo(side * 88, -6);
  ctx.lineTo(side * 92, 4);
  ctx.lineTo(side * 12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
