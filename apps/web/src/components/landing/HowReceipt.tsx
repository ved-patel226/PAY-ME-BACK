"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";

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
          How it works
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
      <div className="how__stage" data-receipt-stage>
        <Receipt />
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

function Receipt() {
  return (
    <div className="slip-wrap" data-receipt-slot="how">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="slip-img"
        src="/ticket.svg"
        alt="A restaurant receipt"
        width={332}
        height={511}
        draggable={false}
      />
    </div>
  );
}
