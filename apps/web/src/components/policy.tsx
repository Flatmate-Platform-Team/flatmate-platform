import { betaPolicies, supportEmail } from "@flatmate/shared";
import s from "./policy.module.css";
export default function Policy({ kind }: { kind: keyof typeof betaPolicies }) {
  const { title, intro, sections } = betaPolicies[kind];
  return (
    <main className={s.page}>
      <article>
        <nav>
          <a href="/">
            <img alt="flattik" src="/flattik.svg" width="132" height="29" />
          </a>
          <a href={kind === "privacy" ? "/terms" : "/privacy"}>
            {kind === "privacy" ? "Terms of use" : "Privacy notice"}
          </a>
        </nav>
        <small>BETA · DRAFT FOR REVIEW</small>
        <h1>{title}</h1>
        <p>{intro}</p>
        {sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
        <footer>
          Contact flattik · <a href={"mailto:" + supportEmail}>{supportEmail}</a>
        </footer>
      </article>
    </main>
  );
}
