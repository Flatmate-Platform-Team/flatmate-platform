import { Spotlight } from "../components/spotlight";
const benefits = [
  {
    number: "01",
    symbol: "⌂",
    title: "A home that fits your life",
    description:
      "Explore shared homes by location, budget, and the details that make a place feel right.",
  },
  {
    number: "02",
    symbol: "◌",
    title: "People you can picture living with",
    description:
      "Get to know potential flatmates through the habits and routines that matter day to day.",
  },
  {
    number: "03",
    symbol: "↗",
    title: "A simpler way to share",
    description: "Split expenses and plan chores together once you move in.",
  },
];

const steps = [
  {
    number: "01",
    title: "Tell us what matters",
    description: "Choose a city, a comfortable budget, and the kind of home you want.",
  },
  {
    number: "02",
    title: "Explore your options",
    description: "Browse homes and people with a little more context from the start.",
  },
  {
    number: "03",
    title: "Start a conversation",
    description: "Find a promising fit and connect before making plans to move.",
  },
];

export default function Home() {
  return (
    <main className="ft-landing">
      <header className="shell nav">
        <a className="logo" href="/" aria-label="flattik home">
          <img
            className="flattik-lockup"
            src="/flattik.svg"
            width="122"
            height="27"
            alt="flattik"
          />
        </a>

        <nav className="links" aria-label="Main navigation">
          <a href="/discover">Discover</a>
          <a href="/flatmates">Flatmates</a>
          <a href="#how">How it works</a>
          <a href="#about">Our approach</a>
        </nav>

        <div className="nav-actions">
          <a className="login-link" href="/login">
            Log in
          </a>
          <a className="btn btn-small" href="/signup">
            Get started <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <section className="shell ft-intro">
        <div className="ft-copy">
          <div className="ft-eyeline">
            <span /> SHARED LIVING
          </div>
          <h1>
            Find your <br />
            people.
            <br />
            <em>Feel at home.</em>
          </h1>
          <p>Meet flatmates who share your routines and find a room that fits your budget.</p>
          <div className="ft-actions">
            <a className="btn" href="/flatmates">
              Find flatmates <span aria-hidden="true">↗</span>
            </a>
            <a href="/discover">
              Explore homes <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
        <div className="ft-deck">
          <Spotlight />
        </div>
      </section>

      <section className="shell intro-section" id="discover">
        <div className="section-heading">
          <div>
            <div className="eyebrow">MADE FOR REAL LIFE</div>
            <h2>A move is about more than an address.</h2>
          </div>
          <p>
            The right home is a feeling, a routine, and the people around your table. Find the
            pieces that fit you.
          </p>
        </div>

        <div className="benefit-grid" id="about">
          {benefits.map((benefit) => (
            <article className="benefit-card" key={benefit.number}>
              <div className="benefit-card-top">
                <span className="benefit-symbol" aria-hidden="true">
                  {benefit.symbol}
                </span>
                <span className="benefit-number">{benefit.number}</span>
              </div>
              <h3>{benefit.title}</h3>
              <p>{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="steps-section" id="how">
        <div className="shell steps-content">
          <div className="steps-heading">
            <div className="eyebrow eyebrow-light">A CALMER WAY TO GET THERE</div>
            <h2>Your next chapter, in three steps.</h2>
            <p>No rush. Start with a search, then see where a good conversation takes you.</p>
          </div>
          <div className="steps-grid">
            {steps.map((step) => (
              <article className="step-card" key={step.number}>
                <span className="step-number">{step.number}</span>
                <div className="step-rule" />
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
          <div className="steps-footer">
            <span>Thoughtful choices make a better move.</span>
            <a href="/signup">
              Take the first step <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      <section className="shell closing-section">
        <div className="closing-card">
          <div className="closing-spark" aria-hidden="true">
            ✳
          </div>
          <div>
            <div className="eyebrow eyebrow-light">A GOOD PLACE TO BEGIN</div>
            <h2>Make space for what’s next.</h2>
            <p>Start exploring homes and people who could make a new city feel familiar.</p>
          </div>
          <a className="btn btn-light" href="/discover">
            Explore homes <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>

      <footer className="shell footer">
        <a className="logo" href="/" aria-label="flattik home">
          <img
            className="flattik-lockup"
            src="/flattik.svg"
            width="122"
            height="27"
            alt="flattik"
          />
        </a>
        <p>
          <a href="/privacy">Privacy notice</a> · <a href="/terms">Terms of use</a>
        </p>
        <span>© {new Date().getFullYear()} flattik · Beta</span>
      </footer>
    </main>
  );
}
