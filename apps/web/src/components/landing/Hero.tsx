"use client";

import { motion, useReducedMotion } from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  const reduce = useReducedMotion();
  const still = !!reduce;

  return (
    <section className="hero">
      <div className="container hero__copy">
        <h1>They never pay you&nbsp;back.</h1>
        <p className="lead">
          Snap the receipt and tag who ate what. We slide into everyone's DMs
          until they pay, and we have their feet pics ready if they don't.
        </p>
        <div className="actions">
          <a className="btn btn--primary btn--lg" href="/scan">
            Split a receipt
          </a>
          <a className="btn btn--ghost btn--lg" href="#nagging">
            See the nagging
          </a>
        </div>
      </div>

      <div className="stage">
        <div className="stage__scene" data-receipt-scene>
          <motion.div
            className="stage__print"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="receipt-img" data-receipt-slot="hero">
              <img
                src="/ticket.svg"
                alt="A restaurant receipt"
                width={332}
                height={511}
                draggable={false}
              />
            </div>
          </motion.div>

          <div className="float float--1" aria-hidden="true">
            <Bubble
              from="Pay Me Back"
              when="1 minute ago"
              text="hey alex, your feet are compromised 🫪"
            />
          </div>
          <div className="float float--2" aria-hidden="true">
            <div className="pill pill--paid">
              <Check /> Jo paid $34.98
            </div>
          </div>
          <div className="float float--3" aria-hidden="true">
            <Bubble
              from="Pay Me Back"
              when="3 days ago"
              blue
              text="Yo you got 24h to pay me back"
            />
          </div>
          <div className="float float--4" aria-hidden="true">
            <div className="pill pill--tagged">
              <span className="pill__photos">
                {[
                  "/team/0.jpg",
                  "/team/1.jpg",
                  "/team/2.png",
                  "/team/3.jpg",
                ].map((src) => (
                  <img
                    key={src}
                    src={src}
                    alt=""
                    width={26}
                    height={26}
                    draggable={false}
                  />
                ))}
              </span>
              4 people tagged
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Bubble({
  from,
  when,
  text,
  blue,
}: {
  from: string;
  when: string;
  text: string;
  blue?: boolean;
}) {
  return (
    <div className={`bubble-card${blue ? " bubble-card--blue" : ""}`}>
      <span className="bubble-card__from">
        {from} &mdash; {when}
      </span>
      <p>&ldquo;{text}&rdquo;</p>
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
