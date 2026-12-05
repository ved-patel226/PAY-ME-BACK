"use client";

import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

type Msg = {
  day: string;
  text: string;
  tone?: "owes" | "late" | "reply" | "paid";
};

const THREAD: Msg[] = [
  {
    day: "Monday 9:00 AM",
    text: "Hey Alex 👋 you owe Sam $68.98 for dinner at Luigi's.",
    tone: "owes",
  },
  { day: "", text: "lol yeah will do tonight", tone: "reply" },
  {
    day: "Monday 8:30 PM",
    text: "It's tonight. Still waiting on that $68.98.",
    tone: "owes",
  },
  {
    day: "Tuesday 7:12 AM",
    text: "Last chance before that insta post 👀",
    tone: "late",
  },
  { day: "Tuesday 7:13 AM", text: "ok ok sent it on venmo", tone: "reply" },
  { day: "", text: "Sam confirmed. We're cool right?", tone: "paid" },
];

export function NagThread() {
  const reduce = useReducedMotion();
  return (
    <div className="dm" aria-label="Example reminder messages in Instagram DMs">
      <div className="dm__bar" aria-hidden="true">
        <svg className="dm__icon" viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="dm__avatar"><img src="/logo-pfp.png" alt="" width={34} height={34} /></span>
        <div className="dm__who">
          <strong>paymeback0</strong>
          <span>Active now</span>
        </div>
        <svg className="dm__icon" viewBox="0 0 24 24" width="22" height="22"><path d="M6.6 3.5l2.6 2.6-1.6 2.4a12 12 0 0 0 7.9 7.9l2.4-1.6 2.6 2.6-1.9 2.6A16 16 0 0 1 4 6.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        <svg className="dm__icon" viewBox="0 0 24 24" width="24" height="24"><rect x="2.5" y="6" width="13" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M15.5 10.5l6-3.5v10l-6-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
      </div>
      <div className="dm__body" role="list">
        {THREAD.map((m, i) => {
          const mine = m.tone === "reply";
          const lastOfGroup = !mine && (THREAD[i + 1]?.tone === "reply" || i === THREAD.length - 1 || THREAD[i + 1]?.day !== "");
          return (
            <motion.div
              key={i}
              role="listitem"
              className={`dm__msg ${mine ? "dm__msg--me" : "dm__msg--them"}`}
              initial={reduce ? false : { opacity: 0, y: 24, scale: 0.92 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ type: "spring", stiffness: 260, damping: 22, delay: i * 0.35 }}
            >
              {m.day && <span className="dm__day">{m.day}</span>}
              <div className="dm__row">
                {!mine && <span className={`dm__mini${lastOfGroup ? "" : " dm__mini--hide"}`} aria-hidden="true"><img src="/logo-pfp.png" alt="" width={24} height={24} /></span>}
                <p>{m.text}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="dm__compose" aria-hidden="true">
        <span className="dm__cam">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        </span>
        <span className="dm__input">Message…</span>
      </div>
    </div>
  );
}

export function InstaCard() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [80, -80]);
  const rotate = useTransform(scrollYProgress, [0, 1], [8, -4]);
  return (
    <div ref={ref} className="insta-wrap">
      <motion.figure
        className="insta"
        style={reduce ? undefined : { y, rotate }}
        aria-label="A mock Instagram post shaming Alex"
      >
        <div className="insta__head">
          <span className="insta__avatar"><img src="/logo-pfp.png" alt="" width={32} height={32} /></span>
          <strong>paymeback0</strong>
        </div>
        <div className="insta__photo">
          <img src="/insta.jpg" alt="Sneakers up on a table in a coworking space" width={900} height={900} draggable={false} />
          <span className="insta__caption-overlay">
            i did this to myself for $68.98
          </span>
        </div>
        <figcaption>
          <strong>paymeback0</strong> just a reminder that{" "}
          <span className="insta__mention">@Sam</span> is broke. #paymeback #accountability
        </figcaption>
      </motion.figure>
    </div>
  );
}
