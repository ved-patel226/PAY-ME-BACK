import { Hero } from "@/components/landing/Hero";
import { HowReceipt } from "@/components/landing/HowReceipt";
import { ReceiptFlight } from "@/components/landing/ReceiptFlight";
import { InstaCard, NagThread, Reveal } from "@/components/landing/Motion";
import { GITHUB_URL, IG_HANDLE, IG_URL } from "@/lib/social";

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
            Start
          </a>
        </div>
      </header>

      {/* The one visible receipt: travels from the hero into "How it works". Before <main> so hero bubbles stay on top. */}
      <ReceiptFlight />

      <main id="top">
        <Hero />

        <section
          className="section section--how"
          id="how"
          aria-labelledby="how-h"
        >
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
              <h2 id="nag-h">We do the nagging.</h2>
              <p className="lead">
                The first message is polite. They get meaner on a schedule, and
                they stop once YOU get the money you deserve.
              </p>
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
                We&rsquo;ll post feet pictures of them on our Instagram, on your
                behalf. Tagged, obviously.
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
        <div className="container footer__top">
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
          </div>
          <nav aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#nagging">The nagging</a>
            <a href="#insta">Escalation</a>
            <a href="/scan">Start</a>
            <a href="/signin">Sign in</a>
          </nav>
        </div>

        <div className="container footer__bottom">
          <p className="footer__legal">
            &copy; {new Date().getFullYear()} Pay Me Back
          </p>
          <nav className="footer__social" aria-label="Social">
            <a href={IG_URL} target="_blank" rel="noopener noreferrer">
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
              </svg>
              @{IG_HANDLE}
            </a>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
                />
              </svg>
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}
