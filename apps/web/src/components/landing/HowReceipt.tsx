"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

const PEOPLE = {
  sam: { name: "Sam", color: "#0f9f5c" },
  alex: { name: "Alex", color: "#ff5a36" },
  jo: { name: "Jo", color: "#1f8bff" },
  all: { name: "All 3", color: "#0c0f0d" },
} as const;
type Who = keyof typeof PEOPLE;

// Numbers add up: Alex's share is the $68.98 the nagging thread chases.
const ITEMS: { name: string; price: string; who: Who }[] = [
  { name: "Cacio e pepe", price: "22.00", who: "sam" },
  { name: "Negroni ×2", price: "30.00", who: "alex" },
  { name: "Rigatoni vodka", price: "21.00", who: "alex" },
  { name: "Margherita", price: "17.00", who: "jo" },
  { name: "Burrata", price: "18.00", who: "all" },
];
const TOTALS: [string, string][] = [
  ["Subtotal", "108.00"],
  ["Tax", "9.59"],
  ["Tip", "26.35"],
];
const SPLIT: { who: Who; amount: string; note: string }[] = [
  { who: "alex", amount: "68.98", note: "owes Sam" },
  { who: "jo", amount: "34.98", note: "owes Sam" },
  { who: "sam", amount: "39.98", note: "paid the bill" },
];

const STEPS = [
  {
    when: "At the table",
    title: "Snap the receipt.",
    body: "One photo before the card machine comes round. We read every line, plus tax and tip, so nobody squints at it later.",
  },
  {
    when: "On the way out",
    title: "Tag who ate what.",
    body: "Tap a line, tap a name. Shared plates, tax and tip get split evenly between everyone on them.",
  },
  {
    when: "All next week",
    title: "Walk away.",
    body: "Everyone is told what they owe, then reminded until they pay. You never send the awkward text.",
  },
];

function useNarrow(query = "(max-width: 60rem)") {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return narrow;
}

export function HowReceipt() {
  const reduce = useReducedMotion();
  const narrow = useNarrow();
  const [active, setActive] = useState(0);
  const onEnter = useCallback((i: number) => setActive(i), []);

  // Narrow screens and reduced motion get the finished receipt, no scrollytelling.
  const static_ = narrow || !!reduce;
  const step = static_ ? 2 : active;

  return (
    <div className={`how${static_ ? " how--static" : ""}`}>
      <div className="how__steps">
        <h2 id="how-h" className="how__title">
          Three steps. Then you&rsquo;re&nbsp;done.
        </h2>
        {STEPS.map((s, i) => (
          <Step
            key={s.title}
            index={i}
            {...s}
            active={static_ || step === i}
            onEnter={onEnter}
          />
        ))}
      </div>
      <div className="how__stage">
        <Receipt step={step} still={!!reduce} />
      </div>
    </div>
  );
}

function Step({
  index,
  when,
  title,
  body,
  active,
  onEnter,
}: {
  index: number;
  when: string;
  title: string;
  body: string;
  active: boolean;
  onEnter: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (inView) onEnter(index);
  }, [inView, index, onEnter]);

  return (
    <div ref={ref} className={`how__step${active ? " is-active" : ""}`}>
      <p className="how__when">{when}</p>
      <h3>{title}</h3>
      <p className="how__body">{body}</p>
    </div>
  );
}

function Receipt({ step, still }: { step: number; still: boolean }) {
  const tagged = step >= 1;
  const settled = step >= 2;

  return (
    <div className="slip-wrap">
      <div
        className="slip"
        role="img"
        aria-label="A restaurant receipt from Luigi's, tagged by person and split: Alex owes Sam $68.98, Jo owes Sam $34.98."
      >
        <div className="slip__head">
          <strong>LUIGI&rsquo;S</strong>
          <span>Trattoria · Table 12</span>
          <span>Fri 8:42 PM · Server: Marco</span>
        </div>

        <ul className="slip__items">
          {ITEMS.map((it, i) => {
            const p = PEOPLE[it.who];
            return (
              <li
                key={it.name}
                className={`slip__row${tagged ? " is-tagged" : ""}`}
                style={
                  {
                    "--who": p.color,
                    transitionDelay: tagged && !still ? `${i * 90}ms` : "0ms",
                  } as CSSProperties
                }
              >
                <span className="slip__name">{it.name}</span>
                <AnimatePresence>
                  {tagged && (
                    <motion.span
                      className="slip__tag"
                      initial={still ? false : { opacity: 0, scale: 0.6, x: 10 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.15 } }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 26,
                        delay: still ? 0 : i * 0.09,
                      }}
                    >
                      {p.name}
                    </motion.span>
                  )}
                </AnimatePresence>
                <span className="slip__amt">{it.price}</span>
              </li>
            );
          })}
        </ul>

        <dl className="slip__totals">
          {TOTALS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div className="slip__grand">
            <dt>Total</dt>
            <dd>$143.94</dd>
          </div>
        </dl>

        <div className={`slip__split${settled ? " is-on" : ""}`}>
          <p className="slip__splithead">Split</p>
          {SPLIT.map((s, i) => {
            const p = PEOPLE[s.who];
            return (
              <motion.div
                key={s.who}
                className="slip__owe"
                style={{ "--who": p.color } as CSSProperties}
                initial={false}
                animate={settled ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
                transition={{ duration: 0.5, ease: EASE, delay: settled && !still ? 0.1 + i * 0.1 : 0 }}
              >
                <span className="slip__who">{p.name}</span>
                <span className="slip__note">{s.note}</span>
                <span className="slip__amt">{s.amount}</span>
              </motion.div>
            );
          })}
        </div>

      </div>
    </div>
  );
}
