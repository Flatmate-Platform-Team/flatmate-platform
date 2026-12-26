import Link from "next/link";
import { ProductNav } from "../../components/product-nav";

export default function CompatibilityHome() {
  return (
    <main className="product-page">
      <ProductNav active="Discover" />
      <div className="feature-shell compatibility-page">
        <header className="feature-heading">
          <p className="dashboard-kicker">FLATMATE COMPATIBILITY</p>
          <h1>Compare home styles.</h1>
          <p>Choose a flatmate in discovery to compare your saved preferences.</p>
        </header>
        <Link className="btn" href="/flatmates">
          Browse flatmates ↗
        </Link>
      </div>
    </main>
  );
}
