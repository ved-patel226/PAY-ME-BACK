import { Hero } from "@/components/landing/Hero";
import { HowReceipt } from "@/components/landing/HowReceipt";
import { InstaCard, NagThread, Reveal } from "@/components/landing/Motion";

export default function Home() {
  return (
    <>
      <header className="nav nav--float">
        <div className="container">
          <a className="mark" href="#top">
            <img
              className="mark__icon"
              src="/logo.png"
              alt=""
              width={28}
              height={28}
            />
            Pay Me Back
          </a>
          <nav className="nav__links" aria-label="Primary">
            <a href="#how">How it works</a>
            <a href="#nagging">The nagging</a>
            <a href="#insta">Escalation</a>
          </nav>
          <a className="btn btn--primary btn--sm" href="/scan">
            Try it
          </a>
        </div>
      </header>

      <main id="top">
        <Hero />

        <section className="section section--how" id="how" aria-labelledby="how-h">
          <div className="container">
            <HowReceipt />
          </div>
        </section>

        <section
          className="section section--sunk"
          id="nagging"
          aria-labelledby="nag-h"
        >
          <div className="container split">
            <Reveal className="split__copy">
              <h2 id="nag-h">We nag so you don&rsquo;t have&nbsp;to.</h2>
              <p className="lead">
                Friendly at first. Then less friendly. Reminders escalate on a
                schedule until the money shows up.
              </p>
              <ul className="ticks">
                <li>Reminders arrive as Instagram DMs, written by AI</li>
                <li>
                  They reply &ldquo;sent it on Venmo&rdquo; and we back off
                </li>
                <li>You confirm, and the chasing stops</li>
              </ul>
            </Reveal>
            <NagThread />
          </div>
        </section>

        <section
          className="section section--ink"
          id="insta"
          aria-labelledby="insta-h"
        >
          <div className="container split">
            <Reveal className="split__copy">
              <h2 id="insta-h">Still not paying?</h2>
              <p className="lead">
                We&rsquo;ll post feet pictures of you on our Instagram, on your
                behalf.
              </p>
              <p className="fineprint">We don't even need consent!</p>
            </Reveal>
            <InstaCard />
          </div>
        </section>

        <section className="section" id="join" aria-labelledby="join-h">
          <div className="container">
            <Reveal className="cta">
              <h2 id="join-h">Lost your money? We found&nbsp;it.</h2>
              <p className="lead">
                It&rsquo;s sitting in your friends&rsquo; Venmo. Snap the
                receipt and we&rsquo;ll go get it back.
              </p>
              <div className="actions">
                <a className="btn btn--light btn--lg" href="/scan">
                  Split a receipt
                </a>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container">
          <div className="footer__brand">
            <a className="mark" href="#top">
              <img
                className="mark__icon"
                src="/logo.png"
                alt=""
                width={28}
                height={28}
              />
              Pay Me Back
            </a>
            <p>Lost your money? We found it</p>
          </div>
          <nav aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#nagging">The nagging</a>
            <a href="/scan">Try it</a>
            <a href="/signin">Sign in</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
