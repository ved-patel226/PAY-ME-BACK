"use client";

import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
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

type Msg = { day: string; text: string; tone?: "owes" | "late" | "reply" | "paid" };

const THREAD: Msg[] = [
  { day: "Day 1 · 9:00 AM", text: "Hey Alex 👋 you owe Sam $68.98 for dinner at Luigi's.", tone: "owes" },
  { day: "", text: "lol yeah will do tonight", tone: "reply" },
  { day: "Day 1.5 · 8:30 PM", text: "It's tonight. Still waiting on that $68.98.", tone: "owes" },
  { day: "Day 2 · 7:12 AM", text: "Sam has now mentioned this to everyone in the group chat.", tone: "late" },
  { day: "Day 2 · 7:13 AM", text: "ok ok sent it on venmo", tone: "reply" },
  { day: "", text: "Sam confirmed. You're square ✓", tone: "paid" },
];

export function NagThread() {
  const reduce = useReducedMotion();
  return (
    <div className="thread" role="list" aria-label="Example reminder messages">
      <div className="thread__bar" aria-hidden="true">
        <span className="thread__avatar">PMB</span>
        <div>
          <strong>Pay Me Back</strong>
          <span>WhatsApp</span>
        </div>
      </div>
      {THREAD.map((m, i) => (
        <motion.div
          key={i}
          role="listitem"
          className={`msg msg--${m.tone}`}
          initial={reduce ? false : { opacity: 0, y: 24, scale: 0.92 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ type: "spring", stiffness: 260, damping: 22, delay: i * 0.35 }}
        >
          {m.day && <span className="msg__day">{m.day}</span>}
          <p>{m.text}</p>
        </motion.div>
      ))}
    </div>
  );
}

export function InstaCard() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [80, -80]);
  const rotate = useTransform(scrollYProgress, [0, 1], [8, -4]);
  return (
    <div ref={ref} className="insta-wrap">
      <motion.figure className="insta" style={reduce ? undefined : { y, rotate }} aria-label="A mock Instagram post shaming Alex">
        <div className="insta__head">
          <span className="insta__avatar">A</span>
          <strong>alex.eats</strong>
          <span className="insta__sponsored">Posted by Pay Me Back</span>
        </div>
        <div className="insta__photo" aria-hidden="true">
          <span>🫣</span>
          <span className="insta__caption-overlay">me at 14, owing $68.98</span>
        </div>
        <figcaption>
          <strong>alex.eats</strong> just a reminder that I still owe Sam for Luigi&rsquo;s. #paymeback #accountability
        </figcaption>
      </motion.figure>
    </div>
  );
}
