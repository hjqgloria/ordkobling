// Game sounds through the Web Audio API, shared by the games.
//
// iPhone Safari only lets a page make sound in answer to a touch. The games
// play most sounds later, after the dictionary has answered, and Safari
// refuses an <audio> element started that late. An AudioContext that was
// resumed during a touch keeps running, so sounds can be started from it at
// any time. On iPhone a finger going down is not a touch in this sense, only
// the finger lifting is, so the context is woken on pointerup and touchend.

let context = null;
const buffers = new Map(); // src -> Promise of the decoded sound

function getContext() {
  if (context) return context;
  const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  try {
    // Mix with the player's own music instead of stopping it (Safari 17+).
    if (navigator.audioSession) navigator.audioSession.type = "ambient";
  } catch {
    // older browsers: the default is fine
  }
  context = new Ctx();
  return context;
}

// Resume the context if it is not running: the first touch starts it, later
// ones wake it again after iOS suspended it (other app, locked screen, a call).
function wake() {
  const ctx = getContext();
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
}

const WAKE_EVENTS = ["pointerup", "touchend", "keydown"];

// Load the given sound files and keep the context awake while the game is on
// screen. Returns a function that stops listening.
export function setUpSounds(srcs) {
  const ctx = getContext();
  if (!ctx) return () => {};
  for (const src of srcs) {
    if (buffers.has(src)) continue;
    const decoded = fetch(src)
      .then((res) => res.arrayBuffer())
      // the callback form, because older Safari has no promise version
      .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)));
    decoded.catch(() => buffers.delete(src)); // try again next time
    buffers.set(src, decoded);
  }
  WAKE_EVENTS.forEach((type) => document.addEventListener(type, wake, true));
  return () => WAKE_EVENTS.forEach((type) => document.removeEventListener(type, wake, true));
}

// Play a sound loaded with setUpSounds. Sounds may overlap.
export function playSound(src) {
  const decoded = buffers.get(src);
  if (!context || !decoded) return;
  decoded.then((buffer) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
  }).catch(() => {});
}
