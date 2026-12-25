/*
 * Carrousel circulaire des films (partie « Recent work » des pages univers).
 * Version sans React du composant « Circular Carousel » de React Bits (https://reactbits.dev),
 * réglée comme Valentin l'a choisi le 19.12.2026 : panorama, arrivée « assemble », cartes 3:4.
 * Chaque carte montre l'image fixe du film. La carte sous la souris (ou, sinon, celle de face) joue l'extrait du film :
 * une seule vidéo, peinte bande par bande dans des canvas pour suivre la courbure de la carte.
 * Toucher la carte de face ouvre le film dans la lightbox.
 *
 * Copyright (c) 2026 David Haz. MIT + Commons Clause License Condition v1.0 :
 * utilisable dans un site ; interdit de vendre ou de redistribuer le composant lui-même.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 */

const PANORAMA = { axis: "y", tilt: 0, curve: 1, spread: 1, inward: true, backfaces: false };

const SETTINGS = {
  intro: "assemble",
  aspectRatio: 0.75,
  gap: 25,
  autoplay: "drift",
  perCard: 5,           // secondes pour passer d'un film au suivant : le temps de le regarder
  direction: "left",
  draggable: true,
  momentum: 0.54,
  snap: true,
  pauseOnHover: false,  // l'anneau tourne sans s'arrêter, au téléphone comme sous la souris ; il ne se tient que sous le doigt
  parallax: 0.3,
  stretch: 0.5,
  depthFade: 1,
  fadeColor: "#0b0b0c",
  innerShade: 0.6,
  cornerRadius: 12,
  minCards: 8,          // anneau trop vide avec 2 films : on les répète
};

const INTRO_LENGTH = { assemble: 1500, none: 0 };
const TILES = 8, TILES_WIDE = 5;  // écran large : les cartes sont plus nombreuses et bien moins courbées
const OVERLAP = 2.5;
const DRAG_THRESHOLD = 5;
const SPRING = 118;
const SETTLE_SPEED = 9;
const TO_RAD = Math.PI / 180;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const easeOut = (t) => 1 - Math.pow(1 - t, 4);

/**
 * @param {HTMLElement} root   conteneur vide (sa hauteur est fixée en CSS)
 * @param {{src:string, title?:string, video?:string|null}[]} films  une entrée par film (image fixe, extrait vidéo)
 * @param {(index:number, from:{getBoundingClientRect():DOMRect}) => void} onOpen  ouvre le film n° index
 * @returns {{ destroy(): void }}
 */
export function createCarousel(root, films, onOpen) {
  if (!films.length) return { destroy() {} };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const L = PANORAMA;

  // cartes : les films, répétés si besoin pour remplir l'anneau
  let cards, count, step;
  const deal = (min) => {
    count = films.length * Math.ceil(min / films.length);
    cards = Array.from({ length: count }, (_, i) => ({ film: i % films.length, ...films[i % films.length] }));
    step = 360 / count;
  };

  const s = {
    intro: reduced ? "none" : SETTINGS.intro,
    autoplay: reduced ? "off" : SETTINGS.autoplay,
    parallax: reduced ? 0 : SETTINGS.parallax,
    stretch: reduced ? 0 : SETTINGS.stretch,
    momentum: SETTINGS.momentum,
  };

  let cardW, cardH, radius, perspective, tiles, edge;
  const geometry = () => {
    // largeur des cartes proportionnelle au conteneur (158 px sur un téléphone de 390 px)
    const W = root.clientWidth, wide = W > 600;
    cardW = wide ? clamp(Math.round(Math.min(W * 0.3, innerHeight * 0.36)), 140, 460) : clamp(Math.round(W * 0.405), 140, 300);
    // écran large : assez de cartes pour que l'anneau dépasse l'écran. Avec 8 cartes seulement, celles des côtés
    // passaient tout près de l'œil, géantes, et l'image était coupée en haut et en bas.
    deal(wide ? Math.max(SETTINGS.minCards, Math.ceil((2 * Math.PI * W * 0.6) / (cardW + SETTINGS.gap))) : SETTINGS.minCards);
    const T = wide ? TILES_WIDE : TILES;
    cardH = cardW / SETTINGS.aspectRatio;
    root.style.setProperty("--cc-h", `${Math.round(cardH)}px`);
    const n = Math.max(count, 3);
    const pitch = (cardW + SETTINGS.gap) * L.spread;
    const chord = pitch / (2 * Math.sin(Math.PI / n));
    const arc = (n * pitch) / (2 * Math.PI);
    radius = Math.max(chord + (arc - chord) * L.curve, cardW * 0.6);
    perspective = radius;
    const bend = radius / L.curve;
    // la hauteur utile : celle des cartes au bord de l'écran, plus proches donc plus hautes que celle du milieu
    edge = Math.atan(W / 2 / radius) / TO_RAD;
    root.style.setProperty("--cc-view", wide ? `${Math.ceil(cardH / Math.cos((edge + step / T) * TO_RAD) + cardH * 0.06)}px` : "");
    tiles = Array.from({ length: T }, (_, index) => {
      const len = cardW / T;
      const start = index * len - (index > 0 ? OVERLAP / 2 : 0);
      const end = (index + 1) * len + (index < T - 1 ? OVERLAP / 2 : 0);
      const center = (start + end) / 2 - cardW / 2;
      const alpha = center / bend;
      const shift = bend * Math.sin(alpha);
      const depth = bend * (1 - Math.cos(alpha));
      const turn = (-alpha * 180) / Math.PI;
      return { index, start, size: end - start, move: `translate3d(${shift}px, 0px, ${depth}px) rotateY(${turn}deg)` };
    });
  };

  /* ─── DOM ─── */
  root.classList.add("circular-carousel");
  root.dataset.shape = "panorama";
  root.dataset.axis = "y";
  root.dataset.draggable = "";
  root.setAttribute("role", "region");
  root.setAttribute("aria-roledescription", "carousel");
  root.setAttribute("aria-label", "Films");
  root.tabIndex = 0;
  root.style.setProperty("--cc-fade", SETTINGS.fadeColor);
  root.style.setProperty("--cc-radius", `${SETTINGS.cornerRadius}px`);
  root.style.setProperty("--cc-inner", (1 - SETTINGS.innerShade).toFixed(3));

  const view = document.createElement("div");
  view.className = "circular-carousel__view";
  const stage = document.createElement("div");
  stage.className = "circular-carousel__stage";
  const camera = document.createElement("div");
  camera.className = "circular-carousel__camera";
  const ring = document.createElement("div");
  ring.className = "circular-carousel__ring";
  camera.appendChild(ring); stage.appendChild(camera); view.appendChild(stage);
  const live = document.createElement("div");
  live.className = "circular-carousel__live";
  live.setAttribute("aria-live", "polite");
  root.replaceChildren(view, live);

  let cardEls = [];
  const buildCards = () => {
    cardEls = cards.map((item, index) => {
      const card = document.createElement("div");
      card.className = "circular-carousel__card";
      card.dataset.ccIndex = index;
      card.setAttribute("role", "group");
      card.setAttribute("aria-roledescription", "slide");
      card.setAttribute("aria-label", item.title || "Film");
      tiles.forEach((tile) => {
        const first = tile.index === 0, last = tile.index === tiles.length - 1, r = "var(--cc-radius)";
        const t = document.createElement("div");
        t.className = "circular-carousel__tile";
        t.setAttribute("aria-hidden", "true");
        Object.assign(t.style, { left: `${-tile.size / 2}px`, top: `${-cardH / 2}px`, width: `${tile.size}px`, height: `${cardH}px`, transform: tile.move });
        const frame = document.createElement("div");
        frame.className = "circular-carousel__frame";
        Object.assign(frame.style, { height: `${cardH}px`, borderRadius: `${first ? r : 0} ${last ? r : 0} ${last ? r : 0} ${first ? r : 0}` });
        const img = document.createElement("img");
        img.className = "circular-carousel__photo";
        img.src = item.src; img.alt = ""; img.draggable = false; img.decoding = "async";
        Object.assign(img.style, { left: `${-tile.start}px`, top: "0px", width: `${cardW}px`, height: `${cardH}px` });
        const shade = document.createElement("div");
        shade.className = "circular-carousel__shade";
        frame.append(img, shade);
        t.appendChild(frame);
        card.appendChild(t);
      });
      return card;
    });
    ring.replaceChildren(...cardEls);
  };

  /* ─── État ─── */
  const dragSign = L.inward ? -1 : 1;
  const hoverPause = SETTINGS.pauseOnHover;
  const state = {
    angle: 0, velocity: 0, seen: false, target: null, dir: (SETTINGS.direction === "right" ? 1 : -1) * dragSign,
    press: null, drag: false, hover: false, pointer: { inside: false, x: 0, y: 0 },
    yaw: 0, pitch: 0, intro: null, introDone: false, ready: false, holdUntil: 0,
    suppressClick: false, wheelTimer: 0, fit: 1, last: 0, active: -1, hoverIndex: -1,
  };
  let raf = 0, visible = true;
  const nearest = (a) => Math.round(a / step) * step;

  const measure = () => {
    const rect = root.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const width = rect.width * 0.94, height = rect.height * 0.92;
    const fit = Math.min(1, width / width, height / cardH);
    state.fit = fit;
    stage.style.perspective = `${perspective}px`;
    stage.style.transform = `translate3d(0, 0, 0) scale(${fit})`;
  };

  const introCard = (elapsed, landing) => {
    if (!state.intro) return 1;
    const reach = Math.abs(wrap(landing + state.angle));
    const p = easeOut(clamp((elapsed - (reach / 180) * 420) / 1080, 0, 1));
    return 1 + 0.6 * (1 - p);
  };

  const advance = (dt, now) => {
    if (!state.introDone && state.ready) {
      if (!state.intro) {
        if (s.intro === "none") state.introDone = true;
        else state.intro = { start: now };
      }
      if (state.intro && now - state.intro.start >= INTRO_LENGTH[s.intro]) { state.intro = null; state.introDone = true; }
    }
    const paused = (hoverPause && state.hover) || state.drag || now < state.holdUntil;
    const cruise = s.autoplay === "drift" && !paused ? (step / SETTINGS.perCard) * state.dir : 0;
    let busy = Boolean(state.intro) || state.drag;

    if (state.drag) {
      // l'angle suit le doigt
    } else if (state.target !== null) {
      let remaining = dt;
      const damping = 2 * Math.sqrt(SPRING);
      while (remaining > 0) {
        const h = Math.min(remaining, 1 / 240);
        state.velocity += (SPRING * (state.target - state.angle) - damping * state.velocity) * h;
        state.angle += state.velocity * h;
        remaining -= h;
      }
      if (Math.abs(state.target - state.angle) < 0.004 && Math.abs(state.velocity) < 0.03) {
        state.angle = state.target; state.velocity = 0; state.target = null;
      }
      busy = true;
    } else {
      const tau = 0.18 + s.momentum * 1.5;
      state.velocity += (cruise - state.velocity) * (1 - Math.exp(-dt / tau));
      state.angle += state.velocity * dt;
      if (cruise === 0 && SETTINGS.snap && Math.abs(state.velocity) < SETTLE_SPEED) state.target = nearest(state.angle);
      busy = busy || cruise !== 0 || Math.abs(state.velocity) > 0.01 || state.target !== null;
    }
    if (now < state.holdUntil) busy = true;

    const ease = 1 - Math.exp(-dt / 0.35);
    const aimYaw = state.pointer.inside ? state.pointer.x * s.parallax * 9 : 0;
    const aimPitch = state.pointer.inside ? -state.pointer.y * s.parallax * 6 : 0;
    state.yaw += (aimYaw - state.yaw) * ease;
    state.pitch += (aimPitch - state.pitch) * ease;
    if (Math.abs(aimYaw - state.yaw) > 0.01 || Math.abs(aimPitch - state.pitch) > 0.01) busy = true;
    return busy;
  };

  /* ─── Extrait vidéo sur une carte ─── */
  let preview = null;
  const stopPreview = () => {
    if (!preview) return;
    cancelAnimationFrame(preview.raf);
    preview.video.pause(); preview.video.removeAttribute("src"); preview.video.load();
    preview.canvases.forEach((c) => c.remove());
    preview = null;
  };
  const startPreview = (index) => {
    if (preview && preview.index === index) return;
    stopPreview();
    const item = cards[index];
    if (!item.video || reduced) return;
    const video = document.createElement("video");
    video.muted = true; video.loop = true; video.playsInline = true; video.preload = "auto";
    video.setAttribute("muted", ""); video.setAttribute("playsinline", "");
    video.src = item.video;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const canvases = [...cardEls[index].querySelectorAll(".circular-carousel__frame")].map((frame, k) => {
      const c = document.createElement("canvas");
      c.className = "circular-carousel__video";
      c.width = Math.round(tiles[k].size * dpr); c.height = Math.round(cardH * dpr);
      frame.insertBefore(c, frame.querySelector(".circular-carousel__shade"));
      return c;
    });
    const ctxs = canvases.map((c) => c.getContext("2d"));
    // l'image entière d'abord, puis les bandes : sinon le film peut avancer entre deux bandes et la carte se coupe
    const whole = document.createElement("canvas");
    whole.width = Math.round(cardW * dpr); whole.height = Math.round(cardH * dpr);
    const wctx = whole.getContext("2d", { alpha: false });
    const p = { index, video, canvases, raf: 0, shown: false };
    const draw = () => {
      p.raf = requestAnimationFrame(draw);
      const vw = video.videoWidth, vh = video.videoHeight;
      if (video.readyState < 2 || !vw) return;
      // même recadrage que l'image (object-fit: cover), découpé selon les bandes de la carte
      const k = Math.max(cardW / vw, cardH / vh);
      const sx0 = (vw - cardW / k) / 2, sy0 = (vh - cardH / k) / 2;
      wctx.drawImage(video, sx0, sy0, cardW / k, cardH / k, 0, 0, whole.width, whole.height);
      ctxs.forEach((ctx, i) => ctx.drawImage(whole, tiles[i].start * dpr, 0, tiles[i].size * dpr, whole.height, 0, 0, canvases[i].width, canvases[i].height));
      if (!p.shown) { p.shown = true; canvases.forEach((c) => c.classList.add("is-on")); }
    };
    preview = p;
    // lecture refusée (mode économie d'énergie…) : la carte garde son image fixe
    video.play().then(() => { if (preview === p) p.raf = requestAnimationFrame(draw); }, () => {});
  };
  const syncPreview = () => {
    if (!state.ready || !state.seen) { stopPreview(); return; }
    const want = state.hoverIndex >= 0 ? state.hoverIndex : state.introDone ? state.active : -1;
    if (want < 0) stopPreview(); else startPreview(want);
  };

  /** La carte sous la souris : l'anneau tourne, elle change donc même quand la souris ne bouge pas. */
  const under = (now) => {
    if (!state.pointer.inside || !state.mouse || now < state.lookAt) return;
    state.lookAt = now + 200;
    const card = document.elementFromPoint(...state.mouse)?.closest("[data-cc-index]");
    state.hoverIndex = card && root.contains(card) ? Number(card.dataset.ccIndex) : -1;
  };

  const render = (now) => {
    under(now);
    const elapsed = state.intro ? now - state.intro.start : 0;
    const swell = 1 + s.stretch * 0.12 * Math.min(1, Math.abs(state.velocity) / 420);
    const spin = state.intro ? -32 * state.dir * (1 - easeOut(clamp(elapsed / INTRO_LENGTH.assemble, 0, 1))) : 0;
    const angle = state.angle + spin;
    const R = radius * swell;
    camera.style.transform = `translate3d(0, 0, ${perspective - 1}px) rotateX(${L.tilt + state.pitch}deg) rotateY(${state.yaw}deg)`;
    ring.style.transform = `rotateY(${angle}deg)`;
    for (let i = 0; i < count; i++) {
      const card = cardEls[i];
      const base = i * step;
      card.style.transform = `rotateY(${base}deg) translateZ(${-R * introCard(elapsed, base)}px)`;
      const world = wrap(base + angle);
      card.style.visibility = Math.abs(world) > Math.min(86, edge + step + 12) ? "hidden" : "";
      const facing = Math.cos(world * TO_RAD);
      card.style.setProperty("--cc-depth", (SETTINGS.depthFade * Math.pow((1 - facing) / 2, 1.25)).toFixed(3));
    }
    const index = ((Math.round(-state.angle / step) % count) + count) % count || 0;
    if (index !== state.active) {
      state.active = index;
      live.textContent = cards[index].title || "";
      root.dispatchEvent(new CustomEvent("carousel:change", { detail: { film: cards[index].film } }));
    }
    syncPreview();
  };

  const frame = (now) => {
    raf = 0;
    const dt = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
    state.last = now;
    const busy = advance(dt, now);
    render(now);
    if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame);
    else state.last = 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };

  const focusIndex = (index) => {
    let target = -index * step;
    target += 360 * Math.round((state.angle - target) / 360);
    state.target = target;
    state.holdUntil = performance.now() + 2800;
    wake();
  };
  const stepBy = (delta) => {
    const base = state.target ?? nearest(state.angle);
    state.target = base - delta * step * dragSign;
    state.holdUntil = performance.now() + 2800;
    wake();
  };

  /** Rectangle de la carte vue de face (union de ses bandes), pour que la lightbox s'ouvre depuis elle. */
  const cardBox = (index) => ({
    getBoundingClientRect() {
      const rects = [...cardEls[index].children].map((t) => t.getBoundingClientRect());
      const l = Math.min(...rects.map((r) => r.left)), t = Math.min(...rects.map((r) => r.top));
      const r = Math.max(...rects.map((r) => r.right)), b = Math.max(...rects.map((r) => r.bottom));
      return new DOMRect(l, t, r - l, b - t);
    },
  });
  const open = (index) => onOpen(cards[index].film, cardBox(index));

  /* ─── Événements ─── */
  const updatePointer = (e) => {
    const rect = root.getBoundingClientRect();
    state.pointer.x = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    state.pointer.y = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  };
  const onDown = (e) => {
    state.suppressClick = false;
    if (e.button !== 0) return;
    state.press = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: state.angle, moved: false, origin: 0, samples: [{ time: performance.now(), angle: state.angle }] };
  };
  const onMove = (e) => {
    if (e.pointerType === "mouse") {
      if (e.movementX || e.movementY) state.hover = true; // un vrai geste, pas la page qui glisse sous la souris
      state.pointer.inside = true; updatePointer(e);
      state.mouse = [e.clientX, e.clientY]; state.lookAt = 0;
      under(performance.now());
      syncPreview();
    }
    const press = state.press;
    if (!press || press.id !== e.pointerId) { wake(); return; }
    const delta = e.clientX - press.x, cross = e.clientY - press.y;
    if (!press.moved) {
      if (Math.abs(delta) < DRAG_THRESHOLD) return;
      // geste surtout vertical sur écran tactile : c'est un défilement de la page
      if (Math.abs(cross) > Math.abs(delta) * 1.2 && e.pointerType !== "mouse") { state.press = null; return; }
      press.moved = true; press.origin = delta;
      state.drag = true; state.target = null; state.velocity = 0;
      root.dataset.dragging = "";
      try { root.setPointerCapture(e.pointerId); } catch {}
    }
    const perPixel = 180 / (Math.PI * radius * state.fit);
    state.angle = press.angle + (delta - press.origin) * perPixel * dragSign;
    const now = performance.now();
    press.samples.push({ time: now, angle: state.angle });
    while (press.samples.length > 2 && now - press.samples[0].time > 110) press.samples.shift();
    wake();
  };
  const onUp = (e) => {
    const press = state.press;
    if (!press || press.id !== e.pointerId) return;
    state.press = null;
    if (!press.moved) return;
    state.drag = false;
    delete root.dataset.dragging;
    state.suppressClick = true;
    const first = press.samples[0], last = press.samples[press.samples.length - 1];
    const span = (last.time - first.time) / 1000;
    const velocity = span > 0.008 ? clamp((last.angle - first.angle) / span, -1400, 1400) : 0;
    state.velocity = velocity;
    if (Math.abs(velocity) > 60) state.dir = Math.sign(velocity);
    const coasting = s.autoplay === "drift" && !(hoverPause && state.hover && e.pointerType === "mouse");
    if (SETTINGS.snap && !coasting) {
      const tau = 0.18 + s.momentum * 1.5;
      state.target = Math.round((state.angle + velocity * tau * 0.55) / step) * step;
    }
    wake();
  };
  const onEnter = (e) => { if (e.pointerType === "mouse") wake(); };
  const onLeave = (e) => {
    if (e.pointerType === "mouse") { state.hover = false; state.pointer.inside = false; state.hoverIndex = -1; syncPreview(); }
    wake();
  };
  // toucher une carte, de face ou de côté, ouvre son film
  const onClick = (e) => {
    if (state.suppressClick) { state.suppressClick = false; return; }
    // entre deux cartes, au doigt : la plus proche (elles tournent, viser juste n'est pas toujours possible)
    let card = e.target.closest?.("[data-cc-index]");
    for (let d = 6; !card && d <= 42 && e.pointerType !== "mouse"; d += 6) {
      for (const x of [e.clientX - d, e.clientX + d]) card = card || document.elementFromPoint(x, e.clientY)?.closest("[data-cc-index]");
    }
    if (!card || !root.contains(card)) return;
    const index = Number(card.dataset.ccIndex);
    if (index !== state.active) focusIndex(index);
    open(index);
  };
  const onKey = (e) => {
    if (e.key === "ArrowRight") stepBy(1);
    else if (e.key === "ArrowLeft") stepBy(-1);
    else if (e.key === "Home") focusIndex(0);
    else if (e.key === "End") focusIndex(count - 1);
    else if (e.key === "Enter" || e.key === " ") open(state.active);
    else return;
    e.preventDefault();
  };
  const onWheel = (e) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
    if (!delta) return;
    e.preventDefault();
    const perPixel = 180 / (Math.PI * radius * state.fit);
    state.target = null;
    state.angle -= delta * perPixel * dragSign;
    state.velocity = -delta * perPixel * dragSign * 30;
    state.holdUntil = performance.now() + 1600;
    clearTimeout(state.wheelTimer);
    state.wheelTimer = setTimeout(() => { if (SETTINGS.snap) state.target = nearest(state.angle + state.velocity * 0.12); wake(); }, 140);
    wake();
  };
  const onVisibility = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; state.last = 0; } else wake();
  };

  const listeners = [
    ["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp],
    ["pointerenter", onEnter], ["pointerleave", onLeave], ["click", onClick], ["keydown", onKey],
  ];
  listeners.forEach(([t, f]) => root.addEventListener(t, f));
  root.addEventListener("wheel", onWheel, { passive: false });
  document.addEventListener("visibilitychange", onVisibility);

  let lastW = 0, lastH = innerHeight;
  const resize = new ResizeObserver(() => {
    if (Math.abs(root.clientWidth - lastW) > 40 || (root.clientWidth > 600 && Math.abs(innerHeight - lastH) > 60)) { lastW = root.clientWidth; lastH = innerHeight; stopPreview(); geometry(); buildCards(); state.angle = 0; state.velocity = 0; state.target = null; state.active = state.hoverIndex = -1; }
    measure(); render(performance.now()); wake();
  });
  // l'anneau se met en mouvement un peu avant d'arriver à l'écran ; l'extrait vidéo attend d'être vu
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake(); else { cancelAnimationFrame(raf); raf = 0; state.last = 0; }
  }, { rootMargin: "30% 0px" });
  const seen = new IntersectionObserver(([entry]) => { state.seen = entry.isIntersecting; syncPreview(); });
  const onScroll = () => { if (state.hover) { state.hover = false; wake(); } };

  lastW = root.clientWidth;
  geometry();
  buildCards();
  measure();
  render(performance.now());
  resize.observe(root);
  io.observe(root);
  seen.observe(root);
  window.addEventListener("scroll", onScroll, { passive: true });

  // on attend les images (2,4 s au plus) avant de faire apparaître l'anneau
  let cancelled = false;
  const load = (src) => new Promise((res) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => (im.decode ? im.decode().then(res, res) : res());
    im.onerror = res;
    im.src = src;
  });
  Promise.race([Promise.all(films.map((f) => load(f.src))), new Promise((r) => setTimeout(r, 2400))]).then(() => {
    if (cancelled) return;
    state.ready = true;
    root.dataset.ready = "";
    wake();
    syncPreview();
  });

  return {
    destroy() {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopPreview();
      resize.disconnect(); io.disconnect(); seen.disconnect();
      window.removeEventListener("scroll", onScroll);
      clearTimeout(state.wheelTimer);
      listeners.forEach(([t, f]) => root.removeEventListener(t, f));
      root.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
