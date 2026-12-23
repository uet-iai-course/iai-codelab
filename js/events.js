(function () {
  const EVENTS = { noel: true, newyear: true, lunar: true, midautumn: true };
  const SHEETS = {
    noel: { src: "assets/noel_figure.png", w: 1774, h: 887 },
    newyear: { src: "assets/new_year_figure.png", w: 1536, h: 1024 },
    lunar: { src: "assets/lunar_new_year_figure.png", w: 1344, h: 756 },
    man: { src: "assets/mid_autum_man_figure.png", w: 1493, h: 640 },
    rabbit: { src: "assets/mid_autum_rabbits_figure.png", w: 1344, h: 756 },
    sky: { src: "assets/sky_figure.png", w: 1344, h: 756 }
  };
  const SANTA = [[99, 33, 284, 276], [423, 33, 285, 282], [741, 39, 283, 276], [1057, 39, 267, 276], [1374, 33, 349, 282]];
  const TREES = [[53, 362, 203, 283], [296, 362, 203, 283], [528, 363, 202, 282], [761, 363, 207, 282]];
  const SNOW_STRIPS = [[1099, 348, 634, 93], [1097, 442, 641, 110], [1099, 564, 633, 84], [1096, 655, 643, 88], [1092, 753, 649, 116]];
  const SNOW_PILES = [[47, 689, 235, 110], [304, 694, 201, 102], [540, 724, 157, 73]];
  const FLAKES = [[742, 719, 40, 38], [806, 717, 39, 38], [868, 713, 29, 28], [985, 716, 31, 28], [738, 784, 51, 58], [819, 792, 56, 61], [906, 784, 49, 53], [990, 790, 47, 53]];
  const FIREWORK = [1171, 36, 311, 322];
  const HOUSES = [
    [11, 715, 109, 210], [127, 747, 121, 178], [248, 739, 114, 186], [362, 756, 126, 169],
    [488, 737, 160, 188], [648, 729, 152, 196], [800, 700, 122, 225], [922, 744, 120, 181],
    [1042, 762, 143, 163], [1185, 736, 111, 189], [1296, 754, 127, 171], [1423, 701, 108, 224]
  ];
  const SKY = [[334, 38, 676, 123], [334, 177, 676, 123], [334, 316, 676, 123], [334, 456, 676, 123], [334, 595, 676, 123]];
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

  function paintSkyTile(el, rect, scale) {
    const sheet = SHEETS.sky;
    el.style.width = Math.ceil(rect[2] * scale) + "px";
    el.style.height = Math.ceil(rect[3] * scale) + "px";
    el.style.backgroundImage = "url(" + sheet.src + ")";
    el.style.backgroundRepeat = "no-repeat";
    el.style.backgroundSize = Math.ceil(sheet.w * scale) + "px " + Math.ceil(sheet.h * scale) + "px";
    el.style.backgroundPosition = Math.round(-rect[0] * scale) + "px " + Math.round(-rect[1] * scale) + "px";
  }

  function fillStarSky(sky) {
    const height = Math.max(1, sky.clientHeight);
    const scale = height / SKY[0][3];
    const tileW = Math.ceil(SKY[0][2] * scale);
    const step = Math.max(1, tileW - 2);
    const count = Math.max(1, Math.ceil((sky.clientWidth + 2) / step));
    sky.querySelectorAll(".sky-tile").forEach((tile) => tile.remove());
    const tiles = [];
    for (let i = 0; i < count; i++) {
      const tile = node("span", "sprite sky-tile");
      paintSkyTile(tile, SKY[sky._frame || 0], scale);
      tile.style.left = (i * step) + "px";
      sky.append(tile);
      tiles.push(tile);
    }
    sky._tiles = tiles;
    sky._scale = scale;
    sky._tileW = tileW;
    sky._tileCount = count;
  }

  function starSky(stage) {
    const sky = node("div", "event-sky night-sky");
    sky._frame = 0;
    stage.append(sky);
    fillStarSky(sky);
    const timer = setInterval(() => {
      if (!sky.isConnected) {
        clearInterval(timer);
        return;
      }
      sky._frame = ((sky._frame || 0) + 1) % SKY.length;
      (sky._tiles || []).forEach((tile) => paintSkyTile(tile, SKY[sky._frame], sky._scale));
    }, 220);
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

  function playFirework(host, delay) {
    const fig = sprite("newyear", FIREWORK, 56, "firework");
    host.append(fig);
    function place() {
      fig.style.left = (10 + Math.random() * 80).toFixed(2) + "%";
      fig.style.top = (10 + Math.random() * 46).toFixed(2) + "%";
    }
    function burst() {
      if (!fig.isConnected) return;
      place();
      fig.classList.remove("firework-burst");
      void fig.offsetWidth;
      fig.classList.add("firework-burst");
      setTimeout(burst, 2200 + Math.random() * 2600);
    }
    setTimeout(burst, delay);
  }

  function fillFireworks(sky) {
    sky.querySelectorAll(".firework").forEach((item) => item.remove());
    const count = Math.max(3, Math.round(sky.clientWidth / 340));
    for (let i = 0; i < count; i++) {
      playFirework(sky, Math.round(Math.random() * 2800));
    }
    sky._fireworkCount = count;
  }

  function playCracker(host, delay, height) {
    const box = seqBox(CRACKERS, height);
    const fig = node("span", "sprite cracker-fig");
    host.append(fig);
    let step = 0;
    paintBox(fig, "lunar", CRACKERS[0], box, "bottom");
    setTimeout(() => {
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
    const sky = starSky(stage);
    houseRow(stage);
    fillFireworks(sky);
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
        fillStarSky(sky);
        if (stage.classList.contains("night")) fillFireworks(sky);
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
    }
  };
})();
