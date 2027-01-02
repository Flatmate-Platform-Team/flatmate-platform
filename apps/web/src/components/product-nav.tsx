import { avatarSrc } from "../lib/avatar";
import Link from "next/link";

const links = [
  ["Discover", "/dashboard"],
  ["Explore", "/discover"],
  ["Moments", "/stories"],
  ["Notifications", "/notifications"],
  ["Messages", "/messages"],
  ["Household", "/household"],
  ["Profile", "/profile"],
];

export function ProductNav({
  active = "Discover",
  name = "",
  avatarUrl,
}: {
  active?: string;
  name?: string;
  avatarUrl?: string | null;
}) {
  return (
    <header className="product-nav">
      <Link className="product-logo" href="/dashboard" aria-label="flattik dashboard">
        <img className="flattik-lockup" src="/flattik.svg" width="122" height="27" alt="flattik" />
      </Link>
      <nav className="product-links" aria-label="Product navigation">
        {links.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={active === label ? "page" : undefined}
            className={active === label ? "is-active" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Link className="product-avatar" href="/profile" aria-label="Open profile">
        {avatarUrl ? (
          <img className="ft-face" src={avatarSrc(avatarUrl)} alt="" />
        ) : (
          name.trim().charAt(0).toUpperCase() || "◯"
        )}
      </Link>
    </header>
  );
}
