"use client";

import { motion, useReducedMotion } from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  const reduce = useReducedMotion();
  const still = !!reduce;

  return (
    <section className="hero">
      <div className="hero__bg" aria-hidden="true" />
      <div className="container hero__copy">
        <motion.h1
          initial={still ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          They never pay you&nbsp;back.
        </motion.h1>
        <motion.p
          className="lead"
          initial={still ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          Snap the receipt, tag who ate what, and we text everyone until they
          pay. You never have to bring it up again.
        </motion.p>
        <motion.div
          className="actions"
          initial={still ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          <a className="btn btn--primary btn--lg" href="/scan">
            Split a receipt
          </a>
          <a className="btn btn--ghost btn--lg" href="#nagging">
            See the nagging
          </a>
        </motion.div>
      </div>

      <div className="stage">
        <div
          className="stage__glow"
          aria-hidden="true"
        />

        <div className="stage__scene">
          {/* load-in: the receipt prints up from below */}
          <motion.div
            className="stage__print"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <motion.div
              className="stage__receipt"
            >
              <motion.div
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
            aria-hidden="true"
          >
            <Bubble
              from="Pay Me Back"
              text="Hey Alex, you owe Sam $68.98 for Luigi's 🍝"
            />
          </motion.div>
          <motion.div
            className="float float--2"
            aria-hidden="true"
          >
            <div className="pill pill--paid">
              <Check /> Jo paid $41.98
            </div>
          </motion.div>
          <motion.div
            className="float float--3"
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
