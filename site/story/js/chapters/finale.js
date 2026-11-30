/**
 * Closing chapter "Takeaways": the final lessons over a golden-hour 3D scene, then credits and an interactive butterfly-effect explorer
 * (lazy loaded from chaos/explorer.js).
 */
import { skyState } from "../world/astro.js";
import { seg, ease, autoplay } from "../util.js";
import { setStyle, flag } from "../decide/common.js";

const LINES = [
  { html: "Further out, expect <em>more uncertainty.</em>", sub: "Each day ahead, the 64 forecasts drift further apart.", at: 0.02 },
  { html: "Short term, you'll be <em>okay.</em>", sub: "For the next day or two, the 64 forecasts still agree closely.", at: 0.14 },
  { html: "When a plan depends on the weather, look at the spread.", sub: "Check the range or the chance, not just the one number.", at: 0.26 },
  { html: "Most of the time, you don't <em>really</em> care.", sub: "You can usually wait and decide that morning, when the forecast is sharp.", at: 0.4, cls: "is-coda" },
];
const P_EXPLORE = 0.58;
const P_CREDITS = 0.72;

const fmtRun = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric", hour: "2-digit", hourCycle: "h23",
});

function goldenHour(data) {
  const out = { sun: { set() {} }, moon: { set() {} } };
  const noon = +data.timeAt(data.leadForDay(1, 12));
  for (let m = 0; m <= 8 * 60; m += 5) {
    const ms = noon + m * 60e3;
    skyState(ms, out);
    if (out.sunAlt <= 6) return new Date(ms);
  }
  return new Date(noon + 5 * 3600e3);
}

export default {
  length: 2.6,
  gates: [0.04],
  interactive: true,

  mount(layer, ctx) {
    const { data } = ctx;
    this.time = goldenHour(data);
    const lat = data.meta.grid_lat ?? data.meta.lat;
    const lon = data.meta.grid_lon ?? data.meta.lon;
    const run = `${fmtRun.format(data.init).replace(/, (\d+)$/, " $1")}Z`;

    layer.classList.add("fn");
    layer.innerHTML = `
      <div class="fn-shade"></div>
      <div class="fn-inner">
        <div class="fn-lines">
          ${LINES.map((l) => `<div class="fn-item ${l.cls ?? ""}"><p class="fn-line">${l.html}</p><p class="fn-sub">${l.sub}</p></div>`).join("")}
        </div>
        <div class="fn-explore glass">
          <svg class="fn-explore-icon" viewBox="0 0 40 40" aria-hidden="true">
            <g fill="#ffb547"><ellipse cx="13" cy="15" rx="9" ry="7" transform="rotate(-28 13 15)"/><ellipse cx="14" cy="27" rx="6" ry="4.6" transform="rotate(28 14 27)"/></g>
            <g fill="#6fb0ff"><ellipse cx="27" cy="15" rx="9" ry="7" transform="rotate(28 27 15)"/><ellipse cx="26" cy="27" rx="6" ry="4.6" transform="rotate(-28 26 27)"/></g>
            <rect x="19" y="10" width="2" height="22" rx="1" fill="#f4f1ea"/>
          </svg>
          <div class="fn-explore-text">
            <p class="fn-explore-q">Play with the butterfly effect yourself</p>
            <p class="fn-explore-a">Spin it in 3D, reshape today's 64 starting points, and watch day 15 change completely.</p>
          </div>
          <button type="button" class="btn is-primary fn-explore-go">Open the explorer</button>
        </div>
        <footer class="fn-credits">
          <p class="fn-data"><b>Data</b> Google WeatherNext 3 ensemble statistics, run ${data.meta.run} (${run}), Harvard Yard grid point (${lat.toFixed(2)}°N, ${Math.abs(lon).toFixed(2)}°W). Members reconstructed from stored quantiles (p10-p90).</p>
          <p class="fn-team"><b>Team</b> Henry Mattoni, Ryan Eto, Luke Tan. CS1710.</p>
          <nav class="fn-links">
            <a class="btn" href="https://rme202501.github.io/64-tomorrows/prototype/dashboards/uncertainty/">Uncertainty dashboards</a>
            <button type="button" class="btn fn-top">Back to the top</button>
          </nav>
        </footer>
      </div>`;
    this.lines = [...layer.querySelectorAll(".fn-item")].map((node, i) => ({ node, at: LINES[i].at }));
    this.credits = layer.querySelector(".fn-credits");
    this.explore = layer.querySelector(".fn-explore");
    layer.querySelector(".fn-explore-go").addEventListener("click", async () => {
      if (!this.chaos) {
        const { createChaosExplorer } = await import("../chaos/explorer.js");
        this.chaos = createChaosExplorer(ctx);
      }
      this.chaos.open();
    });
    this.layer = layer;
    this.auto = autoplay((q) => this.render(q, ctx), [{ at: 0.04, to: 1, dur: 6 }]);
    const geo = { top: Infinity, end: Infinity };
    const measure = () => {
      const section = document.getElementById("ch-finale");
      geo.top = section ? section.offsetTop : Infinity;
      geo.end = document.documentElement.scrollHeight - innerHeight;
    };
    ScrollTrigger.addEventListener("refresh", measure);
    measure();
    let queued = false;
    const pinEnd = () => {
      queued = false;
      if (scrollY < geo.top - 2 && layer.classList.contains("is-active")) {
        layer.classList.remove("is-active");
        layer.style.opacity = "0";
        return;
      }
      const atEnd = scrollY >= geo.end - 2;
      if (!atEnd || layer.classList.contains("is-active")) return;
      layer.classList.add("is-active");
      layer.style.opacity = "1";
      this.enter(1, ctx);
      this.auto.snap(1);
    };
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(pinEnd);
    }, { passive: true });
    requestAnimationFrame(pinEnd);
    layer.querySelector(".fn-top").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: ctx.reduced ? "auto" : "smooth" });
    });
  },

  enter(dir, ctx) {
    const { world } = ctx;
    world.setVisible(true);
    world.setCamera("hero");
    world.setTime(this.time);
    world.setWeather({ cloud: 25, rain: 0, wind: 6 });
    world.setDim(0.35);
    world.setUncertainty(0);
    ctx.hud.show(false);
    this.auto.snap(-1);
  },

  leave(dir, ctx) {
    if (dir > 0) {
      this.layer.classList.add("is-active");
      return;
    }
    ctx.world.setUncertainty(0);
  },

  update(p, ctx) {
    this.auto.update(p, ctx.reduced);
  },

  render(q, ctx) {
    ctx.veil(1 - ease.out(seg(q, 0, 0.05)));

    this.lines.forEach((line, li) => {
      const t = ease.out(seg(q, line.at, line.at + 0.1));
      setStyle(line.node, "opacity", t.toFixed(3));
      setStyle(line.node, "transform", `translate3d(0, ${((1 - t) * 14).toFixed(1)}px, 0)`);
    });
    const e = ease.out(seg(q, P_EXPLORE, P_EXPLORE + 0.1));
    setStyle(this.explore, "opacity", e.toFixed(3));
    setStyle(this.explore, "transform", `translateY(${((1 - e) * 14).toFixed(1)}px)`);
    flag(this.explore, "is-live", e > 0.5);
    const c = ease.out(seg(q, P_CREDITS, P_CREDITS + 0.12));
    setStyle(this.credits, "opacity", c.toFixed(3));
    setStyle(this.credits, "transform", `translateY(${((1 - c) * 14).toFixed(1)}px)`);
    flag(this.credits, "is-live", c > 0.5);
  },
};
