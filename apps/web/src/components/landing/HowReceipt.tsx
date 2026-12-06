"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";

const STEPS = [
  {
    when: "At the table",
    title: "Snap the receipt.",
    body: "That friend who 'forgot their wallet' now has a line-by-line receipt with their name on it.",
  },
  {
    when: "On the way out",
    title: "Tag who ate what.",
    body: "A multiple choice: what did you eat? If you tick the same item as someone else, it's split evenly.",
  },
  {
    when: "All next week",
    title: "Walk away.",
    body: "Everyone is told what they owe, then reminded until they pay.",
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

  // From "Tag who ate what" on, the flying receipt (ReceiptFlight) swipes in its highlighter name tags.
  const tagged = !static_ && step >= 1;
  useEffect(() => {
    document.documentElement.classList.toggle("receipt-tagged", tagged);
    return () => document.documentElement.classList.remove("receipt-tagged");
  }, [tagged]);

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
