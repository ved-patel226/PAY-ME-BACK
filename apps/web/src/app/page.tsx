import { Waitlist } from "@/components/Waitlist";

export default function Home() {
  return (
    <>
      <header className="nav">
        <div className="container">
          <div className="brand">
            <a className="mark" href="#top">Pay Me Back</a>
            <span className="badge">AI-powered B2C SaaS</span>
          </div>
          <a href="#join">Get early access</a>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="container">
            <div>
              <h1>They never pay you back.</h1>
              <p className="lead">Snap the receipt, tag who ate what, and we do the chasing.</p>
              <div className="actions">
                <a className="btn btn--primary" href="#join">Get early access</a>
                <a className="btn" href="#nagging">See the nagging</a>
              </div>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="how">
          <div className="container">
            <h2 id="how">Three steps. Then you&rsquo;re done.</h2>
            <div className="cells">
              <div className="cell"><span className="figure">1</span><h3>Upload the receipt</h3><p>Take a photo at the table.</p></div>
              <div className="cell"><span className="figure">2</span><h3>Tag who ate what</h3><p>Shared plates, tax and tip split evenly.</p></div>
              <div className="cell"><span className="figure">3</span><h3>Walk away</h3><p>We message everyone until they pay.</p></div>
            </div>
          </div>
        </section>

        <section className="section band" id="nagging" aria-labelledby="nag">
          <div className="container">
            <h2 id="nag">We nag so you don&rsquo;t have to.</h2>
            <div className="schedule">
              <div className="schedule__row"><span className="schedule__day">Day 1</span><p className="schedule__msg schedule__msg--owes">Hey, you owe Sam $14.50 for dinner.</p></div>
              <div className="schedule__row"><span className="schedule__day">Day 1.5</span><p className="schedule__msg schedule__msg--owes">Still waiting on that $14.50.</p></div>
              <div className="schedule__row"><span className="schedule__day">Day 2</span><p className="schedule__msg schedule__msg--late">Sam has now mentioned this to everyone.</p></div>
            </div>
          </div>
        </section>

        <section className="section ink" aria-labelledby="insta">
          <div className="container">
            <h2 id="insta">Still not paying?</h2>
            <p className="lead">We&rsquo;ll post embarrassing pictures of you on your Instagram, on your behalf.</p>
          </div>
        </section>

        <section className="section" id="join" aria-labelledby="join-h">
          <div className="container">
            <h2 id="join-h">Never again.</h2>
            <Waitlist />
            <p className="joke">AI-powered. B2C. SaaS. We said all three so investors would stop asking.</p>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container">
          <a className="mark" href="#top">Pay Me Back</a>
          <nav aria-label="Footer"><a href="#nagging">The nagging</a><a href="#join">Get early access</a></nav>
        </div>
      </footer>
    </>
  );
}
