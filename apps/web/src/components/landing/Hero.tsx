"use client";

import { useRef, type PointerEvent } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

function useParallax(v: MotionValue<number>, from: number, to: number) {
  return useTransform(v, [0, 1], [from, to]);
}

export function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  // scroll drives the receipt up out of the slot and flattens its tilt
  const { scrollYProgress } = useScroll({
    target: stage,
    offset: ["start end", "end start"],
  });
  const p = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    mass: 0.4,
  });

  const receiptY = useParallax(p, 20, -220);
  const receiptRotX = useParallax(p, 28, -6);
  const receiptRotZ = useParallax(p, -7, 4);
  const receiptScale = useParallax(p, 0.88, 1.04);
  const stampScale = useTransform(p, [0.42, 0.52], [2.4, 1]);
  const stampOpacity = useTransform(p, [0.42, 0.48], [0, 1]);

  // floating messages move at their own depths
  const b1 = useParallax(p, 220, -260);
  const b2 = useParallax(p, 120, -120);
  const b3 = useParallax(p, 300, -340);
  const b4 = useParallax(p, 80, -60);
  const glowScale = useParallax(p, 0.85, 1.05);

  // pointer tilt
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const tiltX = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), {
    stiffness: 150,
    damping: 18,
  });
  const tiltY = useSpring(useTransform(mx, [-0.5, 0.5], [-10, 10]), {
    stiffness: 150,
    damping: 18,
  });
  const driftX = useSpring(useTransform(mx, [-0.5, 0.5], [-24, 24]), {
    stiffness: 80,
    damping: 20,
  });
  const driftY = useSpring(useTransform(my, [-0.5, 0.5], [-16, 16]), {
    stiffness: 80,
    damping: 20,
  });

  function onMove(e: PointerEvent<HTMLElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }
  function onLeave() {
    mx.set(0);
    my.set(0);
  }

  const still = !!reduce;

  return (
    <section className="hero" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="hero__bg" aria-hidden="true" />
      <div className="container hero__copy">
        <motion.h1
          initial={still ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.05 }}
        >
          They never pay you&nbsp;back.
        </motion.h1>
        <motion.p
          className="lead"
          initial={still ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.15 }}
        >
          Snap the receipt, tag who ate what, and we text everyone until they
          pay. You never have to bring it up again.
        </motion.p>
        <motion.div
          className="actions"
          initial={still ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.25 }}
        >
          <a className="btn btn--primary btn--lg" href="/scan">
            Split a receipt
          </a>
          <a className="btn btn--ghost btn--lg" href="#nagging">
            See the nagging
          </a>
        </motion.div>
      </div>

      <div className="stage" ref={stage}>
        <motion.div
          className="stage__glow"
          style={still ? undefined : { scale: glowScale }}
          aria-hidden="true"
        />

        <div className="stage__scene">
          {/* load-in: the receipt prints up from below */}
          <motion.div
            className="stage__print"
            initial={still ? false : { y: "70%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 1.4, ease: EASE, delay: 0.35 }}
          >
            <motion.div
              className="stage__receipt"
              style={
                still
                  ? undefined
                  : {
                      y: receiptY,
                      rotateX: receiptRotX,
                      rotateZ: receiptRotZ,
                      scale: receiptScale,
                    }
              }
            >
              <motion.div
                style={still ? undefined : { rotateX: tiltX, rotateY: tiltY }}
                className="stage__tilt"
              >
                <div className="receipt-img">
                  <img
                    src="/receipt.png"
                    alt="A long restaurant receipt"
                    width={433}
                    height={1083}
                    draggable={false}
                  />
                  <motion.span
                    className="rc-stamp"
                    style={
                      still
                        ? undefined
                        : { scale: stampScale, opacity: stampOpacity }
                    }
                    aria-hidden="true"
                  >
                    OVERDUE
                  </motion.span>
                </div>
              </motion.div>
            </motion.div>
          </motion.div>

          <motion.div
            className="float float--1"
            style={still ? undefined : { y: b1, x: driftX }}
            aria-hidden="true"
          >
            <Bubble
              from="Pay Me Back"
              text="Hey Alex, you owe Sam $68.98 for Luigi's 🍝"
            />
          </motion.div>
          <motion.div
            className="float float--2"
            style={still ? undefined : { y: b2, x: driftY }}
            aria-hidden="true"
          >
            <div className="pill pill--paid">
              <Check /> Jo paid $41.98
            </div>
          </motion.div>
          <motion.div
            className="float float--3"
            style={still ? undefined : { y: b3, x: driftX }}
            aria-hidden="true"
          >
            <Bubble
              from="Pay Me Back"
              text="Day 3. Your mom has been cc'd."
              tone="late"
            />
          </motion.div>
          <motion.div
            className="float float--4"
            style={still ? undefined : { y: b4, x: driftY }}
            aria-hidden="true"
          >
            <div className="pill">
              <span className="pill__avatars">
                <i style={{ background: "#0f9f5c" }}>S</i>
                <i style={{ background: "#ff5a36" }}>A</i>
                <i style={{ background: "#1f8bff" }}>J</i>
              </span>{" "}
              3 people tagged
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function Bubble({
  from,
  text,
  tone,
}: {
  from: string;
  text: string;
  tone?: "late";
}) {
  return (
    <div
      className={`bubble-card${tone === "late" ? " bubble-card--late" : ""}`}
    >
      <span className="bubble-card__from">{from} · now</span>
      <p>{text}</p>
    </div>
  );
}

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M2.5 7.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
