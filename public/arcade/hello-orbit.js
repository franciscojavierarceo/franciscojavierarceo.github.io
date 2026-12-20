(() => {
  const byId = (id) => document.getElementById(id);
  const arena = byId("arena");
  const lanes = Array.from(byId("lanes").querySelectorAll("button"));
  const signalLayer = arena.querySelector(".signals");
  const startButton = byId("start");
  const duration = 20_000;
  const fallTime = 2_050;
  const spawnInterval = 650;
  const pattern = [1, 0, 1, 2, 2, 1, 0, 2, 1, 0, 0, 2];
  const bestKey = "hello-orbit-best";
  let best = 0;
  try {
    best = Math.max(0, Number(localStorage.getItem(bestKey)) || 0);
  } catch {
    // The game remains playable when storage is unavailable.
  }
  let running = false;
  let started, count, signals, score;
  const format = (value) => String(value).padStart(2, "0");
  byId("best").textContent = format(best);

  function steer(lane) {
    arena.dataset.lane = String(Math.min(2, Math.max(0, lane)));
  }

  function resetSignals() {
    signalLayer.replaceChildren();
    signals = [];
  }

  function spawn(index) {
    const lane = pattern[index % pattern.length];
    const el = document.createElement("span");
    el.className = "signal";
    el.textContent = "◆";
    el.style.left = `${(lane + 0.5) / 3 * 100}%`;
    signalLayer.append(el);
    signals.push({ lane, el, born: index * spawnInterval });
  }

  function finish() {
    running = false;
    resetSignals();
    if (score > best) {
      best = score;
      byId("best").textContent = format(best);
      try {
        localStorage.setItem(bestKey, String(best));
      } catch {
        // Best remains available for this visit.
      }
    }
    lanes.forEach((lane) => { lane.disabled = true; });
    byId("time").textContent = "00";
    byId("phase").textContent = score ? "TRANSMISSION RECEIVED" : "TRANSMISSION ENDED";
    byId("status").textContent = "Hello, World!";
    byId("result").textContent = score
      ? `${score} signal${score === 1 ? "" : "s"} carried your hello to orbit.`
      : "No signals caught this time. Give it another orbit!";
    startButton.firstChild.textContent = "Play again ";
    byId("panel").hidden = false;
    startButton.focus({ preventScroll: true });
  }

  function tick(now) {
    const elapsed = Math.max(0, now - started);
    if (elapsed >= duration) {
      finish();
      return;
    }
    byId("time").textContent = format(Math.ceil((duration - elapsed) / 1_000));
    while (elapsed >= count * spawnInterval && count * spawnInterval + fallTime <= duration) {
      spawn(count++);
    }
    signals = signals.filter(({ lane, el, born }) => {
      const progress = (elapsed - born) / fallTime;
      if (progress >= 1) {
        if (lane === Number(arena.dataset.lane)) {
          byId("score").textContent = format(++score);
        }
        el.remove();
        return false;
      }
      el.style.top = `${-4 + progress * 89}%`;
      return true;
    });
    requestAnimationFrame(tick);
  }

  startButton.addEventListener("click", () => {
    if (running) return;
    count = score = 0;
    resetSignals();
    steer(1);
    byId("score").textContent = "00";
    byId("time").textContent = "20";
    byId("panel").hidden = true;
    running = true;
    lanes.forEach((lane) => { lane.disabled = false; });
    lanes[1].focus({ preventScroll: true });
    started = performance.now();
    requestAnimationFrame(tick);
  });

  lanes.forEach((lane, index) => lane.addEventListener("click", () => steer(index)));
  arena.addEventListener("keydown", (event) => {
    if (!running || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    steer(Number(arena.dataset.lane) + (event.key === "ArrowLeft" ? -1 : 1));
    lanes[Number(arena.dataset.lane)].focus({ preventScroll: true });
  });
})();
