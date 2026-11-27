// The three sorties. Each has a different goal so the flying stays a set of
// decisions, not one straight line: rings against the fuel clock, a parcel
// that must be landed, and a storm run where the wind fights back.
export const MISSIONS = {
  'ring-run': {
    id: 'ring-run',
    name: 'RING RUN',
    title: 'Ring Run',
    brief:
      'Thread all 8 glowing rings over the islands before the fuel runs dry. ' +
      'Climbing bleeds speed, hard banks bleed speed — fly smooth, fly fast.',
    parSeconds: 150,
    needsLanding: false,
    fuelStart: 100,
  },
  delivery: {
    id: 'delivery',
    name: 'ISLAND DELIVERY',
    title: 'Island Delivery',
    brief:
      'Carry the parcel through 4 guide rings, then put the plane down on the ' +
      'island runway. Come in slow, low and straight — a hard touchdown hurts.',
    parSeconds: 210,
    needsLanding: true,
    fuelStart: 100,
  },
  storm: {
    id: 'storm',
    name: 'STORM COURIER',
    title: 'Storm Courier',
    brief:
      'Six rings in a storm front, then land on the runway. Gusts shove the ' +
      'plane sideways — expect the wind and correct early.',
    parSeconds: 240,
    needsLanding: true,
    fuelStart: 100,
  },
};

export const MISSION_ORDER = ['ring-run', 'delivery', 'storm'];

// What the HUD shows as the current objective.
export function objectiveText(state) {
  const left = state.ringsLeft;
  if (state.phase === 'complete') return 'Sortie complete — well flown.';
  if (left > 0) return `Fly through the glowing rings — ${left} left`;
  if (state.mission.needsLanding) return 'All rings done — land on the runway island';
  return 'All rings done';
}

// Landing quality: a soft, slow, straight touchdown scores best.
export function landingScore(plane, runway) {
  const vs = Math.abs(plane.vy);
  const speed = plane.speed;
  const offCentre = Math.abs(plane.x - runway.x);
  const soft = Math.max(0, 1 - vs / 9);
  const slow = Math.max(0, 1 - Math.max(0, speed - 34) / 30);
  const straight = Math.max(0, 1 - offCentre / runway.stripHalf);
  const quality = soft * 0.5 + slow * 0.3 + straight * 0.2;
  return {
    points: Math.round(300 + quality * 200),
    quality,
    vs,
    speed,
    offCentre,
  };
}

// Time bonus against the mission's par time.
export function timeBonus(mission, seconds) {
  return Math.max(0, Math.round((mission.parSeconds - seconds) * 5));
}
