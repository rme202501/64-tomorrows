import { loadStory } from "./data.js";
import { clamp, scrollLock } from "./util.js";

/**
 * Chapter contract (js/chapters/<id>.js, default export):
 *   length       scroll length in viewport heights (default 3)
 *   interactive  true if the layer needs pointer events while active
 *   fade         false to manage layer opacity yourself (default: crossfade over ~0.4 viewport at each end)
 *   fadeIn       viewport heights to fade in over, when it should differ from the default
 *   gates        progress values where an autoplay starts; a fast scroll that overshoots one is pulled back to it
 *   mount(layer, ctx)          build DOM once (called lazily before the chapter is reached)
 *   update(p, ctx)             scroll progress 0..1 inside the chapter, only while active
 *   enter(dir, ctx)            dir = 1 entering from above, -1 from below
 *   leave(dir, ctx)            dir = 1 leaving downward, -1 leaving upward
 */
export const CHAPTERS = [
  "hero", "phone", "grid64", "spread", "why", "wind", "lying", "pdfs", "plinko",
  "northeast", "care", "jacket", "party", "finale",
];

const TITLES = {
  hero: "64 Tomorrows", phone: "Your weather app", grid64: "64 forecasts", spread: "The spread grows", why: "Why it happens",
  wind: "Wind", lying: "One number", pdfs: "A whole curve", plinko: "Simulate the weather", northeast: "The Northeast",
  care: "Do you care?", jacket: "Walking to class", party: "A lawn party", finale: "Takeaways",
};

const FADE_VH = 0.45;
const SMOOTH_S = 0.12;

gsap.registerPlugin(ScrollTrigger);

const noop = () => {};
const stubWorld = new Proxy({ ready: Promise.resolve() }, {
  get: (t, k) => (k in t ? t[k] : noop),
});
const stubHud = new Proxy({}, { get: () => noop });

async function optionalImport(path) {
  try {
    return await import(path);
  } catch (err) {
    console.warn(`[story] ${path} not loaded:`, err.message);
    return null;
  }
}

function placeholder(id) {
  return {
    length: 2,
    mount(layer) {
      layer.innerHTML = `<div class="placeholder"><p class="t-kicker">chapter</p><h2 class="t-title">${id}</h2></div>`;
    },
  };
}

async function boot() {
  const mobileQuery = matchMedia("(max-width: 720px)");
  const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");
  const bus = new EventTarget();

  const data = await loadStory();
  const veilEl = document.getElementById("world-veil");
  let veilOpacity = 0;
  let occludeTimer = 0;
  const ctx = {
    data,
    bus,
    gsap,
    get mobile() { return mobileQuery.matches; },
    get reduced() { return reducedQuery.matches; },
    world: stubWorld,
    hud: stubHud,
    veil(opacity) {
      const o = +opacity;
      if (o === veilOpacity) return;
      veilOpacity = o;
      veilEl.style.opacity = String(o);
      clearTimeout(occludeTimer);
      if (o >= 0.995) occludeTimer = setTimeout(() => ctx.world.setOccluded(true), 700);
      else ctx.world.setOccluded(false);
    },
    scrollToChapter(id) {
      scrollLock.releaseAll();
      scrollLock.bypass(5);
      addEventListener("scrollend", () => scrollLock.bypass(0.15), { once: true });
      const sec = document.getElementById(`ch-${id}`);
      if (sec) window.scrollTo({ top: sec.offsetTop, behavior: reducedQuery.matches ? "auto" : "smooth" });
    },
    active: null,
  };
  window.__story = ctx;

  const tag = document.getElementById("archive-tag");
  const made = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: data.meta.tz ?? "America/New_York" }).format(data.init);
  tag.textContent = `Archived forecast from ${made}. Not live.`;
  tag.hidden = false;

  const [worldMod, hudMod, ...chapterMods] = await Promise.all([
    optionalImport("./world/world.js"),
    optionalImport("./world/hud.js"),
    ...CHAPTERS.map((id) => optionalImport(`./chapters/${id}.js`)),
  ]);

  if (worldMod?.createWorld) {
    try {
      ctx.world = await worldMod.createWorld(document.getElementById("world"), ctx);
    } catch (err) {
      console.error("[story] world failed", err);
    }
  }
  if (hudMod?.createHud) ctx.hud = hudMod.createHud(document.getElementById("hud"), ctx);

  const story = document.getElementById("story");
  const layers = document.getElementById("layers");
  const nav = document.getElementById("progress");

  const chapters = CHAPTERS.map((id, k) => {
    const mod = chapterMods[k]?.default ?? placeholder(id);
    const section = document.createElement("section");
    section.className = "chapter";
    section.id = `ch-${id}`;
    section.dataset.chapter = id;
    story.append(section);
    const layer = document.createElement("div");
    layer.className = "layer";
    layer.dataset.layer = id;
    if (mod.interactive) layer.classList.add("is-interactive");
    layers.append(layer);
    const dot = document.createElement("button");
    dot.type = "button";
    const title = TITLES[id] ?? id;
    dot.setAttribute("aria-label", title);
    dot.dataset.title = title;
    dot.addEventListener("click", () => ctx.scrollToChapter(id));
    nav.append(dot);
    return { id, mod, section, layer, dot, mounted: false, active: false, progress: 0, target: 0, shown: 0, span: 1, opacity: "" };
  });

  /*
   * A chapter is active for (length - 1) viewports of scroll. Every section but the last is exactly that tall and
   * active from "top top" to "bottom top", so one chapter hands straight to the next with no dead scroll between.
   */
  const sizeSections = () => {
    chapters.forEach((ch, k) => {
      const len = ch.mod.length ?? 3;
      ch.section.style.height = `${(k === chapters.length - 1 ? len : len - 1) * 100}lvh`;
    });
  };
  sizeSections();

  const mount = (ch) => {
    if (ch.mounted) return;
    ch.mounted = true;
    try {
      ch.mod.mount?.(ch.layer, ctx);
    } catch (err) {
      console.error(`[story] mount ${ch.id}`, err);
    }
  };

  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const ch = chapters.find((c) => c.section === e.target);
      idle(() => mount(ch), { timeout: 1500 });
    }
  }, { rootMargin: "150% 0px 150% 0px" });
  chapters.forEach((ch) => io.observe(ch.section));
  mount(chapters[0]);

  const applyFade = (ch) => {
    if (ch.mod.fade === false) return;
    const f = (FADE_VH * window.innerHeight) / Math.max(1, ch.span);
    const fIn = ((ch.mod.fadeIn ?? FADE_VH) * window.innerHeight) / Math.max(1, ch.span);
    const p = ch.shown;
    const fadeIn = ch === chapters[0] ? 1 : clamp(p / fIn);
    const fadeOut = ch === chapters[chapters.length - 1] ? 1 : clamp((1 - p) / f);
    const o = Math.min(fadeIn, fadeOut).toFixed(3);
    if (ch.opacity !== o) { ch.opacity = o; ch.layer.style.opacity = o; }
  };

  const render = (ch) => {
    applyFade(ch);
    try { ch.mod.update?.(ch.shown, ctx); } catch (err) { console.error(`[story] update ${ch.id}`, err); }
  };

  /*
   * Scroll input arrives in steps (mouse wheels jump ~100px a notch), so chapters are fed a progress value
   * that eases toward the real scroll position each frame instead of jumping with it.
   */
  let ticking = false;
  let lastT = 0;
  const tick = (now) => {
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;
    const k = 1 - Math.exp(-dt / SMOOTH_S);
    let moving = false;
    for (const ch of chapters) {
      if (!ch.active || ch.shown === ch.target) continue;
      const d = ch.target - ch.shown;
      ch.shown = ctx.reduced || Math.abs(d) < 2e-4 ? ch.target : ch.shown + d * k;
      if (ch.shown !== ch.target) moving = true;
      render(ch);
    }
    if (moving) requestAnimationFrame(tick);
    else { ticking = false; lastT = 0; }
  };
  const kick = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(tick);
  };

  chapters.forEach((ch, k) => {
    ScrollTrigger.create({
      trigger: ch.section,
      start: k === 0 ? -1 : "top top",
      end: k === chapters.length - 1 ? "bottom bottom" : "bottom top+=1",
      onRefresh(self) { ch.span = self.end - self.start; },
      onToggle(self) {
        if (k === chapters.length - 1 && !self.isActive && self.direction > 0) return;
        ch.active = self.isActive;
        ch.span = self.end - self.start;
        ch.target = self.progress;
        ch.shown = self.progress;
        ch.layer.classList.toggle("is-active", self.isActive);
        ch.dot.classList.toggle("is-active", self.isActive);
        if (self.isActive) {
          mount(ch);
          ctx.active = ch.id;
          chapters.forEach((c, j) => c.dot.classList.toggle("is-done", j < k));
          try { ch.mod.enter?.(self.direction, ctx); } catch (err) { console.error(err); }
          render(ch);
        } else {
          ch.opacity = "0";
          ch.layer.style.opacity = "0";
          try { ch.mod.leave?.(self.direction, ctx); } catch (err) { console.error(err); }
        }
      },
      onUpdate(self) {
        ch.progress = self.progress;
        ch.target = self.progress;
        if (ch.active) kick();
      },
    });
  });

  const FORWARD_KEYS = new Set(["ArrowDown", "PageDown", "End", " ", "Spacebar"]);
  const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  addEventListener("wheel", (e) => {
    if (e.deltaY > 0 && scrollLock.locked()) e.preventDefault();
  }, { passive: false });
  let touchY = 0;
  addEventListener("touchstart", (e) => { touchY = e.touches[0]?.clientY ?? 0; }, { passive: true });
  addEventListener("touchmove", (e) => {
    const y = e.touches[0]?.clientY ?? 0;
    if (y < touchY && scrollLock.locked() && !typing(e.target)) e.preventDefault();
    touchY = y;
  }, { passive: false });
  addEventListener("keydown", (e) => {
    if (!FORWARD_KEYS.has(e.key) || (e.key === " " && e.shiftKey) || typing(e.target)) return;
    if (e.key === " " && e.target instanceof HTMLButtonElement) return;
    if (scrollLock.locked()) e.preventDefault();
  });
  /*
   * Runs in the capture phase so it sees each scroll before ScrollTrigger does: a pinned or gated position is
   * restored before any chapter can register that it was scrolled past.
   */
  let gates = [];
  const measureGates = () => {
    const armed = new Map(gates.map((g) => [g.key, g.armed]));
    gates = chapters.flatMap((ch, k) => (ch.mod.gates ?? []).map((at, j) => {
      const span = k === chapters.length - 1 ? ch.section.offsetHeight - innerHeight : ch.section.offsetHeight;
      const key = `${ch.id}:${j}`;
      return { key, y: Math.round(ch.section.offsetTop + at * span), armed: armed.get(key) ?? true };
    }));
  };
  ScrollTrigger.addEventListener("refresh", measureGates);
  measureGates();
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY;
    if (scrollLock.bypassing || ctx.reduced) { lastY = y; return; }
    const pin = scrollLock.y;
    if (pin != null && y > pin + 2) {
      window.scrollTo({ top: pin, behavior: "instant" });
      lastY = pin;
      return;
    }
    const slack = innerHeight * 0.2;
    for (const g of gates) {
      if (!g.armed && y < g.y - slack) g.armed = true;
      else if (g.armed && lastY <= g.y && y > g.y + slack) {
        g.armed = false;
        const to = g.y + 2;
        scrollLock.hold("gate", 0.5);
        window.scrollTo({ top: to, behavior: "instant" });
        lastY = to;
        return;
      }
    }
    lastY = y;
  }, { passive: true, capture: true });

  const bar = document.getElementById("progress-bar");
  const syncBar = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? clamp(scrollY / max).toFixed(4) : 0})`;
  };
  addEventListener("scroll", syncBar, { passive: true });
  syncBar();

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { sizeSections(); ScrollTrigger.refresh(); }, 150);
  });

  await ctx.world.ready;
  ScrollTrigger.refresh();
  document.getElementById("loader").classList.add("is-done");
}

boot().catch((err) => {
  console.error(err);
  const p = document.querySelector("#loader p");
  if (p) p.textContent = "Could not load the forecast data.";
});
