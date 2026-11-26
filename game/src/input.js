// Keyboard and mouse: the whole cockpit. Arrows or WASD fly the plane,
// W/S work the throttle, mouse steers by dragging, Space is the airbrake,
// R restarts a sortie, Enter starts, P pauses, M mutes.
export function makeInput(canvas) {
  const keys = new Set();
  const state = {
    roll: 0,
    pitch: 0,
    throttleUp: false,
    throttleDown: false,
    brake: false,
    mouseX: 0,
    mouseActive: false,
    pressed: new Set(),
  };

  function keyDown(e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!e.repeat) state.pressed.add(k);
    keys.add(k);
    refresh();
  }
  function keyUp(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(k);
    refresh();
  }
  function refresh() {
    const left = keys.has('ArrowLeft') || keys.has('a');
    const right = keys.has('ArrowRight') || keys.has('d');
    const up = keys.has('ArrowUp');
    const down = keys.has('ArrowDown');
    // Mouse drag adds to the stick; keyboard wins when both are held.
    // A small deadzone around centre stops the stick jittering on tiny
    // pointer wobbles; past the deadzone the response rescales to full.
    let roll = (right ? 1 : 0) - (left ? 1 : 0);
    if (roll === 0 && state.mouseActive) {
      const dead = 0.08;
      const m = state.mouseX;
      roll = Math.abs(m) <= dead ? 0 : ((Math.abs(m) - dead) / (1 - dead)) * Math.sign(m);
    }
    state.roll = roll;
    // Up arrow pushes the nose down (faster), Down pulls up (climb).
    state.pitch = (up ? -1 : 0) + (down ? 1 : 0);
    state.throttleUp = keys.has('w');
    state.throttleDown = keys.has('s');
    state.brake = keys.has(' ');
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', (e) => {
    state.mouseActive = true;
    // A click is a one-shot like Enter: the game loop consumes it to
    // start from the title or briefing, or to advance after a landing
    // or a crash. A mouse player should not have to find the keyboard
    // to begin.
    if (!e.repeat) state.pressed.add('click');
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state.mouseActive) return;
    const rect = canvas.getBoundingClientRect();
    state.mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    // The stick has to be recomputed on every move: without this the
    // drag did nothing at all until a key was pressed or the pointer
    // was released, so mouse steering was dead in real play.
    refresh();
  });
  canvas.addEventListener('pointerup', () => {
    state.mouseActive = false;
    state.mouseX = 0;
    refresh();
  });

  // One-shot keys, consumed by the game loop each frame.
  function consume(key) {
    if (!state.pressed.has(key)) return false;
    state.pressed.delete(key);
    return true;
  }
  return { state, consume };
}
