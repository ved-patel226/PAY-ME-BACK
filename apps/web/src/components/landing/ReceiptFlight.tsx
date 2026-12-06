"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

/**
 * One receipt for the whole landing page. The hero and "How it works" each keep an invisible placeholder
 * (data-receipt-slot); this fixed-position copy sits exactly on the hero slot, then glides into the
 * how-it-works slot as that section scrolls in, so the page shows a single receipt travelling down.
 *
 * Smoothness, in three parts:
 *  - The vertical curve leaves the hero with the page's speed and arrives with zero on-screen speed exactly
 *    when the how-it-works stage turns sticky (see `curve`); sideways motion, size, tilt and shadow use
 *    `smoother`, which also starts and ends at rest. So nothing jolts at either end.
 *  - The page itself scrolls smoothly (Lenis), and the receipt is positioned from Lenis's scroll event in the
 *    same animation frame. Wheel steps become one glide and the receipt never lags the page by a frame.
 *  - Mid-flight it swings, lifts and casts a deeper shadow, like it's picked up and set down.
 *
 * On narrow screens and with reduced motion, "How it works" has no sticky stage (see HowReceipt), so this
 * renders nothing: the hero receipt is the only one and the second copy is hidden.
 */
const RATIO = 511 / 332; // ticket.svg height / width
/**
 * Where underlinedTicket.svg differs from ticket.svg: one highlighter name per line (Ander, Asier, Ander, Ben,
 * Timo), as [top, bottom, left, right] in SVG units (332 x 511). Found by diffing the two images' pixels.
 * Each band is swiped in from the left when "Tag who ate what" is the active step (html.receipt-tagged).
 */
const TAGS: [number, number, number, number][] = [
  [107, 120, 215, 276],
  [131, 145, 204, 266],
  [157, 170, 205, 270],
  [183, 199, 222, 263],
  [209, 224, 193, 258],
];
const PAD = 3;
const pctY = (v: number) => `${(v / 511) * 100}%`;
const pctX = (v: number) => `${(v / 332) * 100}%`;
const HOW_ROTATE = 1.5; // resting tilt in how-it-works, matches .slip-wrap
const HOW_SHADOW = 0.12; // matches .slip-wrap's drop-shadow alpha
const SWING = -6; // extra degrees of tilt at mid-flight
const LIFT = 0.04; // extra scale at mid-flight
const SCROLL_LERP = 0.09; // Lenis smoothing per frame: lower is floatier

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Cubic with h(0)=0, h(1)=1, h'(0)=0 (leaves glued to the hero) and h'(1)=m. With m chosen so the receipt's
 * on-screen speed is zero at u=1, it lands exactly as the sticky stage stops moving.
 */
const curve = (u: number, m: number) => (m - 2) * u ** 3 + (3 - m) * u ** 2;
/** Zero speed and acceleration at both ends: for everything that doesn't scroll with the page (x, size, tilt). */
const smoother = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

/** Same breakpoint as HowReceipt's useNarrow and the 60rem media query. */
function useNarrow(query = "(max-width: 60rem)") {
  const [narrow, setNarrow] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return narrow;
}

export function ReceiptFlight() {
  const reduce = useReducedMotion();
  const narrow = useNarrow();
  const off = reduce || narrow !== false;
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (off) return;
    const hero = document.querySelector<HTMLElement>('[data-receipt-slot="hero"]');
    const how = document.querySelector<HTMLElement>('[data-receipt-slot="how"]');
    const scene = document.querySelector<HTMLElement>("[data-receipt-scene]");
    const stage = document.querySelector<HTMLElement>("[data-receipt-stage]");
    const track = stage?.parentElement; // not sticky: where the stage would be without sticking
    const el = ref.current;
    if (!hero || !how || !stage || !track || !el) return;

    let frame = 0;

    /** Raw scroll progress: 0 while the stage is a viewport below the fold, 1 when it turns sticky. */
    const progress = () => clamp01(1 - track.getBoundingClientRect().top / window.innerHeight);

    const render = (u: number) => {
      const vh = window.innerHeight;
      const a = hero.getBoundingClientRect();
      // .slip-wrap is rotated: its bounding box is too big, but the center is right and offsetWidth is unrotated.
      const b = how.getBoundingClientRect();
      const bw = how.offsetWidth;
      const heroY = a.top + a.height / 2;
      const howY = b.top + b.height / 2;

      // Before sticking, both slots scroll together, so their gap is constant: pick the end slope that cancels it.
      const gap = howY - (stage.getBoundingClientRect().top - track.getBoundingClientRect().top) - heroY;
      const m = gap > 1 ? Math.min(3, Math.max(0, vh / gap)) : 0;
      const ty = curve(u, m);
      const t = smoother(u);
      const arc = Math.sin(Math.PI * t) ** 2; // 0 at both ends (with zero slope), 1 mid-flight

      const w = lerp(a.width, bw, t);
      const h = w * RATIO;
      const cx = lerp(a.left + a.width / 2, b.left + b.width / 2, t);
      const cy = lerp(heroY, howY, ty);
      el.style.width = `${w}px`;
      el.style.transform =
        `translate3d(${cx - w / 2}px, ${cy - h / 2}px, 0) rotate(${HOW_ROTATE * t + SWING * arc}deg) scale(${1 + LIFT * arc})`;
      el.style.filter =
        `drop-shadow(0 ${18 + 22 * arc}px ${30 + 30 * arc}px rgb(12 15 13 / ${HOW_SHADOW * t + 0.1 * arc}))`;

      // Carry over the hero's "still printing" fade (.stage__scene's mask), clearing as it leaves the hero.
      if (scene) {
        const s = scene.getBoundingClientRect();
        const k = w / a.width; // hero px -> current px
        const from = (s.top + s.height * 0.78 - a.top) * k;
        const to = (s.bottom - a.top) * k;
        const push = (h + 1 - from) * t;
        const mask = `linear-gradient(to bottom, #000 ${from + push}px, transparent ${Math.max(to, from + 1) + push + t * h}px)`;
        el.style.maskImage = mask;
        el.style.webkitMaskImage = mask;
      }
    };

    const draw = () => {
      frame = 0;
      render(progress());
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    // Smooth scrolling for the page; it emits "scroll" from its own animation frame, so draw right there.
    const lenis = new Lenis({ autoRaf: true, lerp: SCROLL_LERP, anchors: true });
    lenis.on("scroll", draw);

    draw();
    setReady(true);
    document.documentElement.classList.add("receipt-flying");
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    ro.observe(hero);
    ro.observe(how);
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      window.removeEventListener("resize", schedule);
      ro.disconnect();
      document.documentElement.classList.remove("receipt-flying");
      setReady(false);
    };
  }, [off]);

  if (off) return null;
  return (
    <div ref={ref} className={`receipt-flight${ready ? " is-ready" : ""}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ticket.svg" alt="" width={332} height={511} draggable={false} />
      {TAGS.map(([y0, y1, x0, x1], i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          className="receipt-flight__tag"
          src="/underlinedTicket.svg"
          alt=""
          draggable={false}
          style={
            {
              "--t": pctY(y0 - PAD),
              "--b": pctY(511 - y1 - PAD),
              "--l": pctX(x0 - PAD),
              "--r": pctX(332 - x1 - PAD),
              "--i": i,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
