// Keyboard and mouse input. Keys are the pilot's hands: arrows steer and pitch,
// W/S work the throttle, Space is a short boost, P pauses, R restarts, M mutes.
// The mouse steers too: hold the left button and the plane follows the cursor.
export const keys = Object.create(null);

let mouseX = 640;
let mouseY = 400;
let mouseActive = false;
let mouseDown = false;
let mouseMovedAt = 0;

export function bindInput(canvas, hooks) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) keys[event.key.toLowerCase()] = true;
    if (hooks.onKey) hooks.onKey(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    keys[event.key.toLowerCase()] = false;
  });
  window.addEventListener('blur', () => {
    for (const key of Object.keys(keys)) keys[key] = false;
    mouseDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouseActive = true;
    mouseMovedAt = performance.now();
  });
  canvas.addEventListener('mousedown', (event) => {
    mouseDown = true;
    if (hooks.onClick) hooks.onClick(event);
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });
}

export function steerFromKeys() {
  return {
    roll: (keys['arrowleft'] || keys['a'] ? -1 : 0) + (keys['arrowright'] || keys['d'] ? 1 : 0),
    pitch: (keys['arrowup'] ? -1 : 0) + (keys['arrowdown'] ? 1 : 0),
    throttleUp: !!(keys['w'] || keys['shift']),
    throttleDown: !!(keys['s'] || keys['control']),
    boost: !!keys[' '],
  };
}

// Mouse steering fades out two seconds after the last move, so the keyboard
// always wins when the pilot goes back to it.
export function steerFromMouse(planeScreenX, planeScreenY) {
  if (!mouseActive || performance.now() - mouseMovedAt > 2000) return null;
  const dx = (mouseX - planeScreenX) / 320;
  const dy = (mouseY - planeScreenY) / 240;
  return { roll: dx, pitch: dy, active: mouseDown };
}

export function mouseIsDown() {
  return mouseDown;
}
