(function () {
  const EVENTS = { noel: true, newyear: true, lunar: true, midautumn: true };
  const SHEETS = {
    noel: { src: "assets/noel_figure.png", w: 1774, h: 887 },
    newyear: { src: "assets/new_year_figure.png", w: 1536, h: 1024 },
    lunar: { src: "assets/lunar_new_year_figure.png", w: 1344, h: 756 },
    man: { src: "assets/mid_autum_man_figure.png", w: 1493, h: 640 },
    rabbit: { src: "assets/mid_autum_rabbits_figure.png", w: 1344, h: 756 }
  };
  const STAR_COLORS = ["#ffffff", "#ffe9c4", "#d4fbff", "#c7d8ff", "#fff4e8"];
  const FIREWORK_COLORS = ["#4285F4", "#EA4335", "#FBBC05", "#34A853", "#FF6D01", "#AB47BC", "#00ACC1"];
  const SANTA = [[99, 33, 284, 276], [423, 33, 285, 282], [741, 39, 283, 276], [1057, 39, 267, 276], [1374, 33, 349, 282]];
  const TREES = [[53, 362, 203, 283], [296, 362, 203, 283], [528, 363, 202, 282], [761, 363, 207, 282]];
  const SNOW_STRIPS = [[1099, 348, 634, 93], [1097, 442, 641, 110], [1099, 564, 633, 84], [1096, 655, 643, 88], [1092, 753, 649, 116]];
  const SNOW_PILES = [[47, 689, 235, 110], [304, 694, 201, 102], [540, 724, 157, 73]];
  const FLAKES = [[742, 719, 40, 38], [806, 717, 39, 38], [868, 713, 29, 28], [985, 716, 31, 28], [738, 784, 51, 58], [819, 792, 56, 61], [906, 784, 49, 53], [990, 790, 47, 53]];
  const HOUSES = [
    [11, 715, 109, 210], [127, 747, 121, 178], [248, 739, 114, 186], [362, 756, 126, 169],
    [488, 737, 160, 188], [648, 729, 152, 196], [800, 700, 122, 225], [922, 744, 120, 181],
    [1042, 762, 143, 163], [1185, 736, 111, 189], [1296, 754, 127, 171], [1423, 701, 108, 224]
  ];
  const CRACKERS = [[88, 75, 114, 355], [293, 75, 199, 346], [560, 75, 209, 320], [833, 75, 208, 311], [1135, 75, 113, 199]];
  const LIXI = [[236, 503, 273, 179], [561, 503, 228, 181], [842, 481, 265, 202]];
  const CUOI = [[23, 186, 276, 282], [317, 187, 276, 281], [613, 187, 274, 281], [901, 187, 276, 281], [1194, 186, 276, 282]];
  const RABBIT_LEFT = [[92, 118, 145, 123], [331, 92, 165, 150], [587, 79, 172, 134], [849, 105, 176, 133], [1115, 105, 136, 136]];
  const RABBIT_RIGHT = [[95, 316, 138, 136], [323, 301, 172, 133], [586, 289, 172, 132], [837, 315, 178, 133], [1112, 315, 138, 136]];
  const RABBIT_POUND = [[79, 514, 145, 168], [333, 515, 146, 167], [575, 500, 124, 182], [848, 516, 171, 171], [1098, 518, 175, 169]];

  function node(tag, className) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    return item;
  }

  function paint(el, sheetName, rect, height) {
    const sheet = SHEETS[sheetName];
    const scale = height / rect[3];
    el.style.width = Math.round(rect[2] * scale) + "px";
    el.style.height = Math.round(height) + "px";
    el.style.backgroundImage = "url(" + sheet.src + ")";
    el.style.backgroundRepeat = "no-repeat";
    el.style.backgroundSize = Math.round(sheet.w * scale) + "px " + Math.round(sheet.h * scale) + "px";
    el.style.backgroundPosition = Math.round(-rect[0] * scale) + "px " + Math.round(-rect[1] * scale) + "px";
  }

  function sprite(sheetName, rect, height, className) {
    const el = node("span", "sprite" + (className ? " " + className : ""));
    paint(el, sheetName, rect, height);
    return el;
  }

  function seqBox(frames, height) {
    const maxH = Math.max.apply(null, frames.map((frame) => frame[3]));
    const maxW = Math.max.apply(null, frames.map((frame) => frame[2]));
    const scale = height / maxH;
    return { scale: scale, w: Math.ceil(maxW * scale), h: Math.ceil(height) };
  }

  function paintBox(el, sheetName, rect, box, anchor) {
    const sheet = SHEETS[sheetName];
    const scale = box.scale;
    const dw = rect[2] * scale;
    const dh = rect[3] * scale;
    let ox = (box.w - dw) / 2;
    let oy = anchor === "center" ? (box.h - dh) / 2 : box.h - dh;
    el.style.width = box.w + "px";
    el.style.height = box.h + "px";
    el.style.backgroundImage = "url(" + sheet.src + ")";
    el.style.backgroundRepeat = "no-repeat";
    el.style.backgroundSize = Math.round(sheet.w * scale) + "px " + Math.round(sheet.h * scale) + "px";
    el.style.backgroundPosition = Math.round(-rect[0] * scale + ox) + "px " + Math.round(-rect[1] * scale + oy) + "px";
  }

  function loopBox(el, sheetName, frames, height, ms, start) {
    const box = seqBox(frames, height);
    let index = start || 0;
    paintBox(el, sheetName, frames[index], box, "bottom");
    const timer = setInterval(() => {
      if (!el.isConnected) {
        clearInterval(timer);
        return;
      }
      index = (index + 1) % frames.length;
      paintBox(el, sheetName, frames[index], box, "bottom");
    }, ms);
    return box;
  }

  function reduceMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function fitCanvas(canvas, sky) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, sky.clientWidth);
    const height = Math.max(1, sky.clientHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: width, height: height, ctx: ctx };
  }

  function initStars(sky) {
    const width = sky._w;
    const height = sky._h;
    const count = Math.max(72, Math.floor((width * height) / 1400));
    const stars = [];
    for (let i = 0; i < count; i++) {
      const radius = Math.pow(Math.random(), 2.2) * 2.15 + 0.55;
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height * 0.92,
        radius: radius,
        color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
        baseAlpha: Math.random() * 0.55 + 0.3,
        twinkleSpeed: Math.random() * 0.003 + 0.001,
        phase: Math.random() * Math.PI * 2,
        hasFlare: radius > 1.55
      });
    }
    sky._stars = stars;
    sky._shooting = [];
  }

  function cacheSkyPaint(sky) {
    const ctx = sky._bgCtx;
    const width = sky._w;
    const height = sky._h;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, "#02040a");
    skyGrad.addColorStop(0.55, "#070d1f");
    skyGrad.addColorStop(0.88, "#0e1936");
    skyGrad.addColorStop(1, "#152244");
    const nebula = ctx.createRadialGradient(width * 0.65, height * 0.3, 4, width * 0.65, height * 0.3, Math.max(width * 0.55, 40));
    nebula.addColorStop(0, "rgba(66, 133, 244, 0.08)");
    nebula.addColorStop(0.5, "rgba(138, 80, 180, 0.04)");
    nebula.addColorStop(1, "rgba(0, 0, 0, 0)");
    sky._skyGrad = skyGrad;
    sky._nebula = nebula;
  }

  function pushTrail(trail, x, y, max) {
    if (trail.length === max) {
      const point = trail.shift();
      point.x = x;
      point.y = y;
      trail.push(point);
      return;
    }
    trail.push({ x: x, y: y });
  }

  function drawNightSky(sky, time, animate) {
    const ctx = sky._bgCtx;
    const width = sky._w;
    const height = sky._h;
    ctx.fillStyle = sky._skyGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = sky._nebula;
    ctx.fillRect(0, 0, width, height);

    (sky._stars || []).forEach((star) => {
      const twinkle = animate ? Math.sin(time * star.twinkleSpeed + star.phase) : 0;
      const alpha = Math.max(0.12, Math.min(1, star.baseAlpha + twinkle * 0.35));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
      if (star.hasFlare && twinkle > 0.2) {
        const flareLen = star.radius * (3.2 + twinkle * 2);
        ctx.strokeStyle = star.color;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(star.x - flareLen, star.y);
        ctx.lineTo(star.x + flareLen, star.y);
        ctx.moveTo(star.x, star.y - flareLen);
        ctx.lineTo(star.x, star.y + flareLen);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    if (!animate) return;
    if (Math.random() < 0.006 && sky._shooting.length < 2) {
      const angle = (Math.PI / 180) * (25 + Math.random() * 20);
      const speed = 3.2 + Math.random() * 1.8;
      sky._shooting.push({
        x: Math.random() * width * 0.85,
        y: Math.random() * height * 0.35,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 28 + Math.random() * 22,
        alpha: 1,
        decay: 0.028 + Math.random() * 0.016
      });
    }
    for (let i = sky._shooting.length - 1; i >= 0; i--) {
      const shot = sky._shooting[i];
      shot.x += shot.vx;
      shot.y += shot.vy;
      shot.alpha -= shot.decay;
      if (shot.alpha <= 0) {
        sky._shooting.splice(i, 1);
        continue;
      }
      const tailX = shot.x - (shot.vx / 6) * shot.length;
      const tailY = shot.y - (shot.vy / 6) * shot.length;
      const grad = ctx.createLinearGradient(shot.x, shot.y, tailX, tailY);
      grad.addColorStop(0, "rgba(255, 255, 255, " + shot.alpha + ")");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(tailX, tailY);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  function launchRocket(sky) {
    const width = sky._w;
    const height = sky._h;
    const floor = sky._launchY;
    const startX = width * (0.18 + Math.random() * 0.64);
    const targetX = width * (0.12 + Math.random() * 0.76);
    const targetY = Math.min(floor - 18, height * (0.12 + Math.random() * 0.28));
    const angle = Math.atan2(targetY - floor, targetX - startX);
    const speed = 2.6 + Math.random() * 0.6;
    sky._rockets.push({
      x: startX,
      y: floor,
      targetY: targetY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
      trail: []
    });
  }

  function explode(sky, x, y, baseColor) {
    if (sky._particles.length > 70) return;
    const count = 40 + Math.floor(Math.random() * 14);
    const multi = Math.random() > 0.6;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 2.9 + 0.95;
      sky._particles.push({
        x: x,
        y: y,
        color: multi ? FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)] : baseColor,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: Math.random() * 0.016 + 0.014,
        size: Math.random() * 1.8 + 1.1,
        trail: []
      });
    }
  }

  function drawFireworks(sky) {
    const ctx = sky._fwCtx;
    const width = sky._w;
    const height = sky._h;
    const ground = sky._groundY || height;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, ground);
    ctx.clip();

    for (let i = sky._rockets.length - 1; i >= 0; i--) {
      const rocket = sky._rockets[i];
      pushTrail(rocket.trail, rocket.x, Math.min(rocket.y, ground), 6);
      rocket.x += rocket.vx;
      rocket.y += rocket.vy;
      rocket.vy += 0.045;
      ctx.beginPath();
      if (rocket.trail.length) {
        ctx.moveTo(rocket.trail[0].x, rocket.trail[0].y);
        ctx.lineTo(rocket.x, Math.min(rocket.y, ground));
      }
      ctx.strokeStyle = rocket.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (rocket.y <= rocket.targetY || rocket.vy >= 0) {
        explode(sky, rocket.x, Math.min(rocket.y, ground - 8), rocket.color);
        sky._rockets.splice(i, 1);
      }
    }

    for (let i = sky._particles.length - 1; i >= 0; i--) {
      const particle = sky._particles[i];
      pushTrail(particle.trail, particle.x, particle.y, 4);
      particle.vx *= 0.96;
      particle.vy *= 0.96;
      particle.vy += 0.03;
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.alpha -= particle.decay;
      if (particle.alpha <= 0 || particle.y > ground + 6) {
        sky._particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(particle.alpha, 0);
      if (particle.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(particle.trail[0].x, particle.trail[0].y);
        for (let t = 1; t < particle.trail.length; t++) ctx.lineTo(particle.trail[t].x, particle.trail[t].y);
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = particle.size;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function resizeSky(sky) {
    const bg = fitCanvas(sky._bg, sky);
    sky._bgCtx = bg.ctx;
    sky._w = bg.width;
    sky._h = bg.height;
    const row = sky.parentElement && sky.parentElement.querySelector(".house-row");
    const groundInset = sky._fireworks ? (row ? row.offsetHeight : 74) : 0;
    sky._groundY = Math.max(24, bg.height - groundInset);
    sky._launchY = sky._groundY;
    cacheSkyPaint(sky);
    initStars(sky);
    if (sky._fw) {
      const fw = fitCanvas(sky._fw, sky);
      sky._fwCtx = fw.ctx;
      sky._rockets = [];
      sky._particles = [];
    }
    if (sky._still) drawNightSky(sky, 0, false);
  }

  function startSky(sky, fireworks) {
    const bg = document.createElement("canvas");
    bg.className = "sky-canvas";
    sky.append(bg);
    sky._bg = bg;
    sky._fireworks = !!fireworks;
    sky._still = reduceMotion();
    if (fireworks) {
      const fw = document.createElement("canvas");
      fw.className = "fw-canvas";
      sky.append(fw);
      sky._fw = fw;
      sky._rockets = [];
      sky._particles = [];
      sky._lastLaunch = 0;
    }
    sky._stage = sky.parentElement;
    sky._timers = [];
    resizeSky(sky);
    if (sky._still) return;
    if (fireworks) {
      sky._timers.push(setTimeout(() => { if (sky.isConnected) launchRocket(sky); }, 180));
      sky._timers.push(setTimeout(() => { if (sky.isConnected) launchRocket(sky); }, 620));
    }
    const tick = (time) => {
      if (!sky.isConnected) {
        releaseSky(sky);
        return;
      }
      if (!document.hidden) {
        drawNightSky(sky, time, true);
        if (sky._fw) {
          if (time - sky._lastLaunch > 1100 && sky._rockets.length < 2) {
            launchRocket(sky);
            sky._lastLaunch = time;
          }
          drawFireworks(sky);
        }
      }
      sky._raf = requestAnimationFrame(tick);
    };
    sky._raf = requestAnimationFrame(tick);
  }

  function releaseSky(sky) {
    if (sky._raf) cancelAnimationFrame(sky._raf);
    sky._raf = 0;
    (sky._timers || []).forEach((id) => clearTimeout(id));
    sky._timers = [];
    sky._rockets = [];
    sky._particles = [];
    sky._shooting = [];
    const stage = sky._stage;
    if (stage && stage._observer) {
      stage._observer.disconnect();
      stage._observer = null;
    }
  }

  function starSky(stage, fireworks) {
    const sky = node("div", "event-sky night-sky");
    stage.append(sky);
    startSky(sky, fireworks);
    return sky;
  }

  function fillHouses(row) {
    const width = Math.max(1, row.clientWidth);
    const maxH = Math.max.apply(null, HOUSES.map((rect) => rect[3]));
    const scale = 72 / maxH;
    row.replaceChildren();
    let used = 0;
    while (used < width) {
      const rect = HOUSES[Math.floor(Math.random() * HOUSES.length)];
      const house = sprite("newyear", rect, Math.max(1, Math.round(rect[3] * scale)), "houses");
      row.append(house);
      used += house.offsetWidth || Math.round(rect[2] * scale);
    }
    row._houseCount = row.children.length;
  }

  function houseRow(stage) {
    const row = node("div", "house-row");
    stage.append(row);
    fillHouses(row);
    return row;
  }

  function snowflakes(host) {
    for (let i = 0; i < 18; i++) {
      const flake = sprite("noel", FLAKES[i % FLAKES.length], 11 + (i % 4) * 2, "flake");
      flake.style.left = (2 + (i * 13) % 96) + "%";
      flake.style.animationDelay = ((i * 0.37) % 4.2).toFixed(2) + "s";
      flake.style.animationDuration = (3.2 + (i % 5) * 0.35) + "s";
      host.append(flake);
    }
  }

  function fillSnow(roof) {
    const width = Math.max(1, roof.clientWidth);
    roof.querySelectorAll(".snow-strip").forEach((strip) => strip.remove());
    let used = 0;
    let index = 0;
    while (used < width) {
      const strip = sprite("noel", SNOW_STRIPS[index % SNOW_STRIPS.length], 42, "snow-strip");
      roof.append(strip);
      used += strip.offsetWidth || 240;
      index += 1;
    }
  }

  function snowRoof(stage) {
    const roof = node("div", "snow-roof");
    stage.append(roof);
    fillSnow(roof);
    SNOW_PILES.forEach((rect, index) => {
      const pile = sprite("noel", rect, 20, "snow-pile");
      pile.style.left = (10 + index * 30) + "%";
      roof.append(pile);
    });
    return roof;
  }

  function playCracker(host, delay, height) {
    const box = seqBox(CRACKERS, height);
    const fig = node("span", "sprite cracker-fig");
    host.append(fig);
    let step = 0;
    paintBox(fig, "lunar", CRACKERS[0], box, "bottom");
    setTimeout(() => {
      if (!fig.isConnected) return;
      const timer = setInterval(() => {
        if (!fig.isConnected) {
          clearInterval(timer);
          return;
        }
        step = (step + 1) % 5;
        fig.style.opacity = "1";
        paintBox(fig, "lunar", CRACKERS[step], box, "bottom");
      }, 150);
    }, delay);
  }

  function gateDecor(stage) {
    const narrow = stage.clientWidth < 520;
    const packH = narrow ? 26 : 34;
    const crackerH = narrow ? 56 : 68;
    ["left", "right"].forEach((side, sideIndex) => {
      const gate = node("div", "gate gate-" + side);
      const rect = LIXI[Math.floor(Math.random() * LIXI.length)];
      const pack = sprite("lunar", rect, packH, "lixi");
      pack.style.setProperty("--a", (side === "left" ? -16 : 16) + "deg");
      const crackers = node("div", "cracker-col");
      playCracker(crackers, sideIndex * 220, crackerH);
      gate.append(pack, crackers);
      stage.append(gate);
    });
  }

  function buildNoel(stage) {
    const sky = starSky(stage);
    snowflakes(sky);
    const treeA = node("span", "sprite tree tree-a");
    const treeB = node("span", "sprite tree tree-b");
    loopBox(treeA, "noel", TREES, 86, 180, 0);
    loopBox(treeB, "noel", TREES, 86, 180, 2);
    stage.append(treeA, treeB);
    const lane = node("div", "santa-lane");
    const santa = node("span", "sprite santa");
    const box = loopBox(santa, "noel", SANTA, 78, 130, 0);
    santa.style.setProperty("--santa-w", box.w + "px");
    lane.append(santa);
    stage.append(lane);
    snowRoof(stage);
  }

  function buildNight(stage, lunar) {
    stage.classList.add("night");
    const sky = starSky(stage, true);
    houseRow(stage);
    if (lunar) gateDecor(stage);
  }

  function hopRabbit(stage, frames, left, dir) {
    const rabbit = node("span", "sprite rabbit hop-" + dir);
    rabbit.style.left = left;
    loopBox(rabbit, "rabbit", frames, 48, 110, 0);
    stage.append(rabbit);
  }

  function buildMidautumn(stage) {
    stage.classList.add("day");
    const sky = starSky(stage);
    sky.append(node("span", "moon"));
    const cuoi = node("span", "sprite cuoi");
    loopBox(cuoi, "man", CUOI, 100, 220, 0);
    stage.append(cuoi);
    hopRabbit(stage, RABBIT_RIGHT, "30%", "right");
    hopRabbit(stage, RABBIT_LEFT, "50%", "left");
    const poundA = node("span", "sprite rabbit pound");
    poundA.style.left = "68%";
    loopBox(poundA, "rabbit", RABBIT_POUND, 54, 140, 0);
    const poundB = node("span", "sprite rabbit pound");
    poundB.style.left = "84%";
    loopBox(poundB, "rabbit", RABBIT_POUND, 54, 140, 2);
    stage.append(poundA, poundB);
  }

  function refit(stage) {
    const sky = stage.querySelector(".night-sky");
    if (sky) {
      const width = sky.clientWidth;
      const height = sky.clientHeight;
      if (sky._fitW !== width || sky._fitH !== height) {
        sky._fitW = width;
        sky._fitH = height;
        resizeSky(sky);
      }
    }
    const row = stage.querySelector(".house-row");
    if (row && row._fitW !== row.clientWidth) {
      row._fitW = row.clientWidth;
      fillHouses(row);
    }
    const roof = stage.querySelector(".snow-roof");
    if (roof && roof._fitW !== roof.clientWidth) {
      roof._fitW = roof.clientWidth;
      fillSnow(roof);
    }
  }

  window.mountStandingEvent = function (card, forced) {
    const name = String(forced || (window.VNU_CONFIG || {}).EVENT || "").toLowerCase();
    if (!card || !EVENTS[name]) return;
    card.classList.add("has-event", "event-" + name);
    const stage = node("div", "event-stage");
    stage.setAttribute("aria-hidden", "true");
    card.prepend(stage);
    if (name === "noel") buildNoel(stage);
    else if (name === "midautumn") buildMidautumn(stage);
    else buildNight(stage, name === "lunar");
    refit(stage);
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!stage.isConnected) {
          observer.disconnect();
          return;
        }
        refit(stage);
      });
      observer.observe(stage);
      stage._observer = observer;
    }
  };
})();
