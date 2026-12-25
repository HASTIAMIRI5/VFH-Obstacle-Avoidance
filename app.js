const arena = document.getElementById("arena");
const arenaCtx = arena.getContext("2d");
const histogram = document.getElementById("histogram");
const histCtx = histogram.getContext("2d");

const $ = (id) => document.getElementById(id);

const state = {
  running: false,
  tool: "obstacle",
  start: { x: 55, y: 300, angle: 0 },
  robot: { x: 55, y: 300, angle: 0 },
  goal: { x: 680, y: 150 },
  obstacles: [
    { x: 230, y: 270, r: 36 },
    { x: 350, y: 150, r: 46 },
    { x: 470, y: 330, r: 40 },
    { x: 590, y: 220, r: 30 }
  ],
  elapsed: 0,
  lastTime: 0,
  reached: false
};

function sizeCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return rect;
}

function arenaSize() {
  const rect = arena.getBoundingClientRect();
  return { w: rect.width, h: rect.height };
}

function resize() {
  sizeCanvas(arena, arenaCtx);
  sizeCanvas(histogram, histCtx);
  draw();
  drawHistogram();
}

function getConfig() {
  return {
    sensorRange: Number($("range").value),
    safety: Number($("safety").value),
    sectorWidth: Number($("sector").value),
    speed: Number($("speed").value) / 10
  };
}

function rangeGradient(id, min, max, value) {
  const pct = ((value - min) / (max - min)) * 100;
  $(id).style.background = `linear-gradient(to right, var(--blue) 0 ${pct}%, #e9ebf1 ${pct}% 100%)`;
}

function bindRange(id, outputId, suffix, callback) {
  const input = $(id);
  const update = () => {
    $(outputId).textContent = `${input.value}${suffix}`;
    rangeGradient(id, Number(input.min), Number(input.max), Number(input.value));
    callback?.();
  };
  input.addEventListener("input", update);
  update();
}

bindRange("range", "rangeValue", " px", draw);
bindRange("safety", "safetyValue", " px", draw);
bindRange("sector", "sectorValue", "°", () => { analyze(); draw(); });
bindRange("speed", "speedValue", "", () => {});

function scalePoint(point) {
  const { w, h } = arenaSize();
  const baseW = 760;
  const baseH = 520;
  return { x: point.x / baseW * w, y: point.y / baseH * h };
}

function toBase(clientX, clientY) {
  const rect = arena.getBoundingClientRect();
  const { w, h } = arenaSize();
  return {
    x: (clientX - rect.left) / w * 760,
    y: (clientY - rect.top) / h * 520
  };
}

function drawGrid(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f8f9fc";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#edf0f5";
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 40; y < h; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
}

function draw() {
  const { w, h } = arenaSize();
  drawGrid(arenaCtx, w, h);
  const sx = w / 760;
  const sy = h / 520;

  arenaCtx.save();
  arenaCtx.scale(sx, sy);

  const goal = state.goal;
  arenaCtx.strokeStyle = "rgba(84,200,196,.65)";
  arenaCtx.lineWidth = 1.5;
  arenaCtx.setLineDash([5, 5]);
  arenaCtx.beginPath();
  arenaCtx.arc(goal.x, goal.y, 22, 0, Math.PI * 2);
  arenaCtx.stroke();
  arenaCtx.setLineDash([]);
  arenaCtx.fillStyle = "#54c8c4";
  arenaCtx.beginPath();
  arenaCtx.arc(goal.x, goal.y, 7, 0, Math.PI * 2);
  arenaCtx.fill();
  arenaCtx.fillStyle = "#6eaaa6";
  arenaCtx.font = '500 9px "DM Mono", monospace';
  arenaCtx.fillText("GOAL", goal.x - 13, goal.y - 29);

  state.obstacles.forEach((obstacle) => {
    arenaCtx.fillStyle = "rgba(240,154,107,.14)";
    arenaCtx.beginPath();
    arenaCtx.arc(obstacle.x, obstacle.y, obstacle.r + getConfig().safety - 20, 0, Math.PI * 2);
    arenaCtx.fill();
    arenaCtx.fillStyle = "#ed9a78";
    arenaCtx.beginPath();
    arenaCtx.arc(obstacle.x, obstacle.y, obstacle.r, 0, Math.PI * 2);
    arenaCtx.fill();
    arenaCtx.strokeStyle = "rgba(184,105,65,.28)";
    arenaCtx.lineWidth = 1;
    arenaCtx.stroke();
  });

  const config = getConfig();
  arenaCtx.strokeStyle = "rgba(93,112,232,.16)";
  arenaCtx.lineWidth = 1;
  arenaCtx.setLineDash([4, 5]);
  arenaCtx.beginPath();
  arenaCtx.arc(state.robot.x, state.robot.y, config.sensorRange, 0, Math.PI * 2);
  arenaCtx.stroke();
  arenaCtx.setLineDash([]);

  arenaCtx.save();
  arenaCtx.translate(state.robot.x, state.robot.y);
  arenaCtx.rotate(state.robot.angle);
  arenaCtx.fillStyle = "#10182d";
  arenaCtx.beginPath();
  arenaCtx.moveTo(13, 0);
  arenaCtx.lineTo(-9, 9);
  arenaCtx.lineTo(-5, 0);
  arenaCtx.lineTo(-9, -9);
  arenaCtx.closePath();
  arenaCtx.fill();
  arenaCtx.fillStyle = "#aab6ff";
  arenaCtx.beginPath();
  arenaCtx.arc(3, 0, 3.5, 0, Math.PI * 2);
  arenaCtx.fill();
  arenaCtx.restore();

  arenaCtx.restore();
  drawHistogram();
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function degrees(a) {
  let d = Math.round(a * 180 / Math.PI);
  if (d < 0) d += 360;
  return d;
}

function analyze() {
  const config = getConfig();
  const count = Math.max(12, Math.ceil(360 / config.sectorWidth));
  const sectors = new Array(count).fill(0);
  let nearest = Infinity;

  state.obstacles.forEach((obstacle) => {
    const dx = obstacle.x - state.robot.x;
    const dy = obstacle.y - state.robot.y;
    const distance = Math.hypot(dx, dy);
    nearest = Math.min(nearest, distance - obstacle.r);
    if (distance > config.sensorRange + obstacle.r) return;

    const obstacleAngle = Math.atan2(dy, dx);
    const spread = Math.asin(Math.min(1, (obstacle.r + config.safety) / Math.max(distance, 1)));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI;
      const diff = Math.abs(normalizeAngle(angle - obstacleAngle));
      if (diff < spread) {
        const risk = 1 - diff / Math.max(spread, .001);
        const density = risk * (1 - Math.max(0, distance - obstacle.r - config.safety) / config.sensorRange);
        sectors[i] = Math.max(sectors[i], density);
      }
    }
  });

  const goalAngle = Math.atan2(state.goal.y - state.robot.y, state.goal.x - state.robot.x);
  let bestIndex = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI;
    const goalDiff = Math.abs(normalizeAngle(angle - goalAngle));
    const score = 1 - goalDiff / Math.PI - sectors[i] * 2.4;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  const chosenAngle = (bestIndex / count) * Math.PI * 2 - Math.PI;
  const distanceToGoal = Math.hypot(state.goal.x - state.robot.x, state.goal.y - state.robot.y);
  return { sectors, chosenAngle, goalAngle, distanceToGoal, nearest };
}

function drawHistogram() {
  const rect = histogram.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  histCtx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * .58;
  const radius = Math.min(w * .34, h * .42);
  const result = analyze();

  histCtx.strokeStyle = "#edf0f5";
  histCtx.lineWidth = 1;
  [0.33, 0.66, 1].forEach((scale) => {
    histCtx.beginPath();
    histCtx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
    histCtx.stroke();
  });
  for (let i = 0; i < 12; i++) {
    const angle = i / 12 * Math.PI * 2 - Math.PI / 2;
    histCtx.beginPath();
    histCtx.moveTo(cx, cy);
    histCtx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    histCtx.stroke();
  }

  const count = result.sectors.length;
  for (let i = 0; i < count; i++) {
    const risk = result.sectors[i];
    const angle = i / count * Math.PI * 2 - Math.PI / 2;
    const nextAngle = (i + 1) / count * Math.PI * 2 - Math.PI / 2;
    const inner = radius * .22;
    const outer = inner + risk * (radius - inner);
    histCtx.beginPath();
    histCtx.arc(cx, cy, inner, angle, nextAngle);
    histCtx.arc(cx, cy, outer, nextAngle, angle, true);
    histCtx.closePath();
    histCtx.fillStyle = risk > .18 ? `rgba(237,154,120,${0.35 + risk * .55})` : "rgba(100,198,177,.38)";
    histCtx.fill();
  }

  histCtx.strokeStyle = "#5d70e8";
  histCtx.lineWidth = 2.5;
  histCtx.beginPath();
  histCtx.moveTo(cx, cy);
  histCtx.lineTo(cx + Math.cos(result.chosenAngle - Math.PI / 2) * radius * .82, cy + Math.sin(result.chosenAngle - Math.PI / 2) * radius * .82);
  histCtx.stroke();

  histCtx.fillStyle = "#10182d";
  histCtx.beginPath();
  histCtx.arc(cx, cy, 4, 0, Math.PI * 2);
  histCtx.fill();

  const labels = ["N", "E", "S", "W"];
  histCtx.fillStyle = "#a5a9b7";
  histCtx.font = '500 8px "DM Mono", monospace';
  histCtx.textAlign = "center";
  histCtx.fillText(labels[0], cx, cy - radius - 8);
  histCtx.fillText(labels[1], cx + radius + 9, cy + 3);
  histCtx.fillText(labels[2], cx, cy + radius + 13);
  histCtx.fillText(labels[3], cx - radius - 9, cy + 3);
  histCtx.textAlign = "left";

  updateTelemetry(result);
}

function updateTelemetry(result) {
  $("distanceMetric").textContent = `${Math.round(result.distanceToGoal)} px`;
  $("headingMetric").textContent = `${String(degrees(state.robot.angle)).padStart(3, "0")}°`;
  $("clearanceMetric").textContent = Number.isFinite(result.nearest) ? `${Math.max(0, Math.round(result.nearest))} px` : "clear";

  const degreesChosen = degrees(result.chosenAngle);
  const arrow = degreesChosen >= 315 || degreesChosen < 45 ? "→"
    : degreesChosen < 135 ? "↓"
    : degreesChosen < 225 ? "←" : "↑";
  $("decisionArrow").textContent = arrow;

  if (state.reached) {
    $("decisionText").textContent = "Goal reached";
    $("decisionSubtext").textContent = "Trajectory complete";
  } else if (!state.running) {
    $("decisionText").textContent = "Stand by";
    $("decisionSubtext").textContent = "Start the simulation";
  } else {
    $("decisionText").textContent = `${String(degreesChosen).padStart(3, "0")}° heading`;
    $("decisionSubtext").textContent = result.distanceToGoal < 80 ? "Approaching goal" : "Best clear sector";
  }
}

function tick(time) {
  if (!state.running) return;
  if (!state.lastTime) state.lastTime = time;
  const dt = Math.min((time - state.lastTime) / 16.67, 2);
  state.lastTime = time;
  state.elapsed += dt / 60;
  $("timeMetric").textContent = `${state.elapsed.toFixed(1)}s`;

  const result = analyze();
  let desired = result.chosenAngle;
  const goalDistance = result.distanceToGoal;
  if (goalDistance < 25) {
    state.reached = true;
    state.running = false;
    $("status").className = "status complete";
    $("statusText").textContent = "GOAL REACHED";
    $("runIcon").textContent = "↺";
    $("runText").textContent = "Run again";
  } else {
    const diff = normalizeAngle(desired - state.robot.angle);
    state.robot.angle += diff * Math.min(1, dt * .09);
    const config = getConfig();
    state.robot.x += Math.cos(state.robot.angle) * config.speed * dt;
    state.robot.y += Math.sin(state.robot.angle) * config.speed * dt;

    state.robot.x = Math.max(16, Math.min(744, state.robot.x));
    state.robot.y = Math.max(16, Math.min(504, state.robot.y));
  }

  draw();
  if (state.running) requestAnimationFrame(tick);
}

function setRunning(running) {
  state.running = running;
  state.lastTime = 0;
  $("status").className = `status ${running ? "running" : ""}`;
  $("statusText").textContent = running ? "NAVIGATING" : "SIMULATION READY";
  $("runIcon").textContent = running ? "Ⅱ" : "▶";
  $("runText").textContent = running ? "Pause" : (state.reached ? "Run again" : "Run simulation");
  if (running) {
    state.reached = false;
    requestAnimationFrame(tick);
  } else {
    draw();
  }
}

$("runButton").addEventListener("click", () => {
  if (state.reached) resetRun();
  setRunning(!state.running);
});

function resetRun() {
  state.running = false;
  state.reached = false;
  state.elapsed = 0;
  state.robot.x = state.start.x;
  state.robot.y = state.start.y;
  state.robot.angle = state.start.angle;
  $("timeMetric").textContent = "0.0s";
  $("status").className = "status";
  $("statusText").textContent = "SIMULATION READY";
  $("runIcon").textContent = "▶";
  $("runText").textContent = "Run simulation";
  draw();
}

$("resetRun").addEventListener("click", resetRun);
$("resetParams").addEventListener("click", () => {
  $("range").value = 180; $("safety").value = 38;
  $("sector").value = 12; $("speed").value = 18;
  bindRange("range", "rangeValue", " px"); bindRange("safety", "safetyValue", " px");
  bindRange("sector", "sectorValue", "°"); bindRange("speed", "speedValue", "");
  draw();
});

document.querySelectorAll(".tool").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    state.tool = button.dataset.tool;
  });
});

$("clearObstacles").addEventListener("click", () => {
  state.obstacles = [];
  draw();
});

arena.addEventListener("pointermove", (event) => {
  const rect = arena.getBoundingClientRect();
  const point = toBase(event.clientX, event.clientY);
  $("coordinateText").textContent = `X ${String(Math.round(point.x)).padStart(3, "0")} · Y ${String(Math.round(point.y)).padStart(3, "0")}`;
});

arena.addEventListener("pointerdown", (event) => {
  const point = toBase(event.clientX, event.clientY);
  if (state.tool === "goal") {
    state.goal = point;
  } else {
    const existing = state.obstacles.find((obstacle) => Math.hypot(obstacle.x - point.x, obstacle.y - point.y) < obstacle.r);
    if (existing) {
      state.obstacles = state.obstacles.filter((obstacle) => obstacle !== existing);
    } else {
      state.obstacles.push({ x: point.x, y: point.y, r: 28 + Math.random() * 16 });
    }
  }
  draw();
});

window.addEventListener("resize", resize);
resize();
