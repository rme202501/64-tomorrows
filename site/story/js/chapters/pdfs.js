/**
 * Chapter "A whole curve": for forecast days 1, 5, 10 and 15, compares the app's single-spike distribution of the daily high with
 * the kernel density estimate of the 64 real forecasts, which widens with lead time.
 */
import { seg, ease, clamp, lerp } from "../util.js";
import {
  windowDays, dayStats, tempDomain, kde, tempGradient, fitCanvas, roundRect, FONT,
} from "../pdfs/common.js";

const START = 0.05;
const END = 0.72;
const H0 = 0.025;
const DAYS = [1, 5, 10, 15];
const CAPTIONS = [
  "Think of each forecast as a probability distribution: how likely every possible high is. Your app shows one number, so all of its probability sits in a single spike.",
  "WeatherNext 3's 64 forecasts give the real distribution. Where the curve is taller, more of the 64 land on that temperature.",
  "Further out, the real distribution spreads wider. The app's spike stays just as sharp.",
  "Same forecast, two distributions. The app's spike claims a certainty the real forecast doesn't have.",
];
const APP_SD = 0.25;

const capSoft = (v, cap) => v / (1 + (v / cap) ** 10) ** (1 / 10);

export default {
  length: 3.7,

  mount(layer, ctx) {
    layer.classList.add("pdfs");
    layer.innerHTML = `
      <div class="pd-wrap">
        <header class="pd-head">
          <p class="t-kicker">Highest temperature in each 24-hour stretch, Harvard Yard</p>
          <h2 class="t-title pd-title">One number, or a whole curve?</h2>
          <div class="pd-legend">
            <span class="pd-key is-app"><svg viewBox="0 0 28 18" aria-hidden="true"><path d="M2 17H11.6Q13.4 17 13.7 1.2Q14 0.5 14.3 1.2Q14.6 17 16.4 17H26"/></svg><b>Your app</b><span>one number, all the probability on it</span></span>
            <span class="pd-key is-wn"><svg viewBox="0 0 28 18" aria-hidden="true"><defs><linearGradient id="pd-key-g" x1="0" x2="1"><stop offset="0" stop-color="#6fb0ff"/><stop offset=".55" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff7a45"/></linearGradient></defs><path d="M1 17C7 17 9 4 14 4S21 17 27 17Z"/></svg><b>WeatherNext 3</b><span>the true distribution, from 64 forecasts</span></span>
          </div>
          <div class="pd-caps">${CAPTIONS.map((c) => `<p class="t-caption pd-cap">${c}</p>`).join("")}</div>
        </header>
        <div class="pd-plot"><canvas class="pd-canvas" role="img" aria-label="For each forecast day, two probability distributions of the daily high: the weather app's single spike, and WeatherNext 3's curve from 64 forecasts, which widens with lead time."></canvas></div>
      </div>`;
    this.layer = layer;
    this.canvas = layer.querySelector(".pd-canvas");
    this.caps = [...layer.querySelectorAll(".pd-cap")];
    this.head = layer.querySelector(".pd-head");
    this.legend = layer.querySelector(".pd-legend");
    this.ctx = ctx;
    this.p = 0;
    this.days = windowDays(ctx.data, DAYS).map(dayStats);
    this.domain = tempDomain(this.days, 5, 4);
    const n = this.days.length;
    const weights = this.days.map((_, i) => (i === 0 ? 1.6 : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let acc = START;
    this.slots = weights.map((w) => {
      const a = acc;
      acc += ((END - START) * w) / total;
      return [a, acc];
    });
    this.n = n;
    const [a0, b0] = this.slots[0];
    const second = this.slots[1]?.[0] ?? END;
    this.capBreaks = [a0 + (b0 - a0) * 0.55, second + (END - second) * 0.15, END + 0.01];
    this.layout = null;
    this.ro = new ResizeObserver(() => { this.layout = null; this.draw(); });
    this.ro.observe(this.canvas);
  },

  enter(dir, ctx) {
    ctx.hud.show(false);
    ctx.veil(1);
    ctx.world.setDim(1);
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => { if (ctx.active === "pdfs") ctx.world.setVisible(false); }, 700);
    if (document.fonts?.status !== "loaded") document.fonts?.ready.then(() => this.draw());
  },

  leave(dir, ctx) {
    clearTimeout(this.hideTimer);
    cancelAnimationFrame(this.raf);
    if (dir < 0) ctx.world.setVisible(true);
  },

  update(p, ctx) {
    this.p = p;
    ctx.veil(1);
    const cap = this.capBreaks.filter((b) => p >= b).length;
    this.caps.forEach((el, i) => el.classList.toggle("is-on", i === cap));
    const [a0, b0] = this.slots[0];
    this.legend.classList.toggle("show-wn", p >= a0 + (b0 - a0) * 0.3);
    this.head.style.setProperty("--pd-in", "1");
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => this.draw());
  },

  computeLayout() {
    const mobile = this.ctx.mobile;
    const { g, w, h } = fitCanvas(this.canvas, mobile);
    const n = this.n;
    const L = mobile ? 70 : 150;
    const R = mobile ? 54 : 110;
    const bottom = mobile ? 50 : 58;
    const pill = mobile ? 30 : 34;
    const a = 1.25;
    const gap = Math.min(mobile ? 120 : 190, (h - bottom - pill - 10) / (n - 1 + a));
    const spike = gap * a;
    const used = (n - 1 + a) * gap;
    const free = Math.max(0, h - bottom - pill - 10 - used);
    const yLast = h - bottom - 4 - free * 0.45;
    const base = this.days.map((_, i) => yLast - (n - 1 - i) * gap);
    const [lo, hi] = this.domain;
    const xL = L;
    const xR = w - R;
    const xOf = (F) => xL + ((F - lo) / (hi - lo)) * (xR - xL);
    const step = 1;
    const m = Math.ceil((xR - xL) / step) + 1;
    const dxF = ((hi - lo) * step) / (xR - xL);
    const finals = this.days.map((s) => kde(new Float32Array(m), s.sorted, lo, dxF, s.h, s.p50, 1));
    const peak = Math.max(...finals.map((f) => Math.max(...f)));
    const scale = (0.6 * spike) / peak;
    this.layout = {
      g, w, h, mobile, gap, spike, base, axisY: yLast + 12, xL, xR, xOf, m, step, dxF, lo, hi, finals, scale, bottom,
      grad: tempGradient(g, xL, xR, lo, hi, 0.92),
      gradLine: tempGradient(g, xL, xR, lo, hi, 1),
      tmp: new Float32Array(m),
      ys: new Float32Array(m),
    };
  },

  dayState(i, p) {
    const [a, b] = this.slots[i];
    const len = b - a;
    return {
      appear: ease.out(seg(p, a, a + len * 0.22)),
      morph: ease.inOut(seg(p, a + len * 0.3, a + len * 0.96)),
      current: p >= a && (i === this.n - 1 ? p < END + 0.02 : p < this.slots[i + 1][0]),
      label: ease.out(seg(p, a, a + len * 0.3)),
    };
  },

  draw() {
    if (!this.canvas.isConnected) return;
    if (!this.layout) this.computeLayout();
    const Lo = this.layout;
    const { g, w, h, xL, xR, xOf, m, step, dxF, lo, hi, base, spike, scale, mobile } = Lo;
    const p = this.p;
    g.clearRect(0, 0, w, h);

    const axisIn = ease.out(seg(p, 0.01, 0.08));
    const final = ease.inOut(seg(p, END + 0.01, END + 0.07));
    this.drawAxis(axisIn);

    for (let i = 0; i < this.n; i++) {
      const st = this.dayState(i, p);
      const y0 = base[i];
      g.save();
      g.globalAlpha = st.label;
      g.strokeStyle = "rgba(244,241,234,0.14)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(xL, y0 + 0.5);
      g.lineTo(xR, y0 + 0.5);
      g.stroke();
      g.restore();
      if (st.appear <= 0) continue;
      this.drawDay(i, st, y0, final);
    }

    for (let i = 0; i < this.n; i++) {
      const st = this.dayState(i, p);
      if (st.label <= 0) continue;
      this.drawLabels(i, st, base[i], final);
    }

    for (let i = 0; i < this.n; i++) {
      const st = this.dayState(i, p);
      if (st.appear <= 0) continue;
      this.drawNeedle(i, st, base[i], final);
    }
  },

  drawAxis(k) {
    const { g, h, xL, xR, xOf, lo, hi, bottom, mobile } = this.layout;
    if (k <= 0) return;
    g.save();
    g.globalAlpha = k;
    const y = this.layout.axisY;
    g.strokeStyle = "rgba(244,241,234,0.22)";
    g.beginPath();
    g.moveTo(xL, y + 0.5);
    g.lineTo(xL + (xR - xL) * k, y + 0.5);
    g.stroke();
    const tick = (hi - lo) > 40 ? 10 : 5;
    g.font = `400 ${mobile ? 10 : 11}px ${FONT.mono}`;
    g.fillStyle = "rgba(244,241,234,0.5)";
    g.textAlign = "center";
    g.textBaseline = "top";
    for (let F = Math.ceil(lo / tick) * tick; F <= hi; F += tick) {
      const x = xOf(F);
      g.fillRect(Math.round(x), y, 1, 4);
      g.fillText(`${F}°`, x, y + 8);
    }
    g.font = `500 ${mobile ? 11 : 12}px ${FONT.sans}`;
    g.fillStyle = "rgba(244,241,234,0.72)";
    g.textBaseline = "top";
    g.fillText("Highest temperature of the day (°F)", (xL + xR) / 2, y + (mobile ? 26 : 30));
    g.restore();
  },

  curveFor(i, st) {
    const Lo = this.layout;
    const s = this.days[i];
    if (st.morph >= 1) return Lo.finals[i];
    const hh = Math.exp(lerp(Math.log(H0), Math.log(s.h), st.morph));
    return kde(Lo.tmp, s.sorted, Lo.lo, Lo.dxF, hh, s.p50, st.morph);
  },

  drawDay(i, st, y0, final) {
    const Lo = this.layout;
    const { g, xL, m, step, scale, spike, ys } = Lo;
    const dens = this.curveFor(i, st);
    const grow = st.appear;
    for (let j = 0; j < m; j++) ys[j] = y0 - capSoft(dens[j] * scale, spike) * grow;

    g.beginPath();
    g.moveTo(xL, y0);
    for (let j = 0; j < m; j++) g.lineTo(xL + j * step, ys[j]);
    g.lineTo(xL + (m - 1) * step, y0);
    g.closePath();
    g.fillStyle = "#05070d";
    g.fill();
    const emerge = ease.out(clamp(st.morph / 0.2));
    g.save();
    g.globalAlpha = emerge;
    g.fillStyle = Lo.grad;
    g.fill();
    g.restore();

    const shade = g.createLinearGradient(0, y0 - spike * 0.6, 0, y0);
    shade.addColorStop(0, "rgba(5,7,13,0)");
    shade.addColorStop(1, "rgba(5,7,13,0.38)");
    g.fillStyle = shade;
    g.fill();

    g.beginPath();
    for (let j = 0; j < m; j++) {
      const x = xL + j * step;
      if (j === 0) g.moveTo(x, ys[j]); else g.lineTo(x, ys[j]);
    }
    g.save();
    g.globalAlpha = emerge;
    g.strokeStyle = Lo.gradLine;
    g.lineWidth = st.current ? 2 : 1.4;
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.55)";
    g.lineWidth = 0.8;
    g.stroke();
    g.restore();
  },

  drawNeedle(i, st, y0, final) {
    const Lo = this.layout;
    const { g, xOf, spike, mobile } = Lo;
    const s = this.days[i];
    const xc = xOf(s.p50);
    const sd = Math.max(1, xOf(s.p50 + APP_SD) - xc);
    const top = y0 - spike * st.appear;
    const hot = st.current ? 1 : final;

    g.save();
    g.beginPath();
    g.moveTo(xc - 4 * sd, y0);
    for (let k = -40; k <= 40; k++) {
      const u = k / 10;
      g.lineTo(xc + u * sd, y0 - (y0 - top) * Math.exp(-0.5 * u * u));
    }
    g.lineTo(xc + 4 * sd, y0);
    g.closePath();
    g.globalAlpha = lerp(0.5, 1, hot);
    g.shadowColor = "rgba(255,255,255,0.55)";
    g.shadowBlur = st.current ? 14 : 6;
    g.fillStyle = "#ffffff";
    g.fill();
    g.restore();

    if (!st.current || final >= 0.5 || st.appear < 0.5) return;
    const k = 1;
    g.save();
    g.font = `600 ${mobile ? 11 : 12}px ${FONT.sans}`;
    g.textBaseline = "middle";
    g.textAlign = "left";
    const ph = mobile ? 20 : 22;

    const text = `Your app: ${Math.round(s.p50)}°, nothing else`;
    const pw = g.measureText(text).width + 16;
    const px = clamp(xc - pw / 2, Lo.xL - 8, Lo.xR + 8 - pw);
    const py = top - ph - 8;
    g.globalAlpha = k;
    roundRect(g, px, py, pw, ph, ph / 2);
    g.fillStyle = "#ffffff";
    g.fill();
    g.fillStyle = "#05070d";
    g.fillText(text, px + 8, py + ph / 2 + 0.5);

    const w = st.morph >= 0.6 ? 1 : 0;
    if (w > 0) {
      const wt = mobile ? `WeatherNext 3: ${Math.round(s.p10)}-${Math.round(s.p90)}°` : `WeatherNext 3: 8 in 10 between ${Math.round(s.p10)}° and ${Math.round(s.p90)}°`;
      const ww = g.measureText(wt).width + 16;
      const left = xOf(s.p10) - 14 - ww;
      const wx = left >= Lo.xL - 8 ? left : Math.min(Lo.xR + 8 - ww, xOf(s.p90) + 14);
      const wy = y0 - spike * 0.34 - ph / 2;
      g.globalAlpha = k * w;
      roundRect(g, wx, wy, ww, ph, ph / 2);
      g.fillStyle = "rgba(5,7,13,0.82)";
      g.fill();
      g.strokeStyle = "rgba(255,210,122,0.75)";
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = "#ffd27a";
      g.fillText(wt, wx + 8, wy + ph / 2 + 0.5);
    }
    g.restore();
  },

  drawLabels(i, st, y0, final) {
    const Lo = this.layout;
    const { g, xL, xR, mobile } = Lo;
    const s = this.days[i];
    const on = st.current || final > 0;
    g.save();
    g.globalAlpha = on ? 1 : 0.85;
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.fillStyle = "#f4f1ea";
    g.font = `400 ${mobile ? 20 : 28}px ${FONT.serif}`;
    g.fillText(mobile ? s.day.short : s.day.label, 0, y0 - 4);
    g.font = `400 ${mobile ? 9 : 10}px ${FONT.mono}`;
    g.fillStyle = "rgba(244,241,234,0.5)";
    g.fillText(s.day.range.toUpperCase(), 0, y0 + (mobile ? 9 : 11));
    g.restore();

    if (st.morph < 0.4) return;
    g.save();
    g.globalAlpha = on ? 1 : 0.85;
    const lo = Math.round(s.min);
    const hi = Math.round(s.max);
    const x = xR + (mobile ? 8 : 14);
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.font = `600 ${mobile ? 12 : 15}px ${FONT.sans}`;
    g.fillStyle = "#f4f1ea";
    g.fillText(`${lo}-${hi}°`, x, y0 - 4);
    g.font = `400 ${mobile ? 9 : 10}px ${FONT.mono}`;
    g.fillStyle = "rgba(244,241,234,0.5)";
    g.fillText(`APP ${Math.round(s.p50)}°`, x, y0 + (mobile ? 9 : 11));
    g.restore();
  },
};
