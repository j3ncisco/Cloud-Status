// Auto-refresh countdown display.

let intervalId = null;

export function start(seconds, onTick) {
  let remaining = seconds;

  function tick() {
    const el = document.getElementById('countdown');
    if (el) el.textContent = `Refreshing in ${remaining}s`;
    if (remaining <= 0) {
      remaining = seconds;
      onTick();
    } else {
      remaining--;
    }
  }

  tick(); // immediate display
  if (intervalId) clearInterval(intervalId);
  intervalId = setInterval(tick, 1000);
}
