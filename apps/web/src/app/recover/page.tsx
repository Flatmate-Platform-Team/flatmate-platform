import AccountSecurity from "@/components/account-security";

export default function Recover() {
  return (
    <main className="product-page">
      <div className="shell" style={{ maxWidth: 580, paddingTop: 56 }}>
        <a href="/">
          <img src="/flattik.svg" width="136" height="30" alt="Flattik" />
        </a>
        <AccountSecurity recovery />
        <a className="text-link" href="/login">
          Back to sign in
        </a>
      </div>
    </main>
  );
}
