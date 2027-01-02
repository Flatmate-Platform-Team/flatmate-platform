import CookieConsent from "@/components/cookie-consent";
import "./globals.css";
import "./moments.css";
import "./motion.css";
import "./circle.css";
import "./listing-controls.css";

export const metadata = {
  title: "flattik — Find your people. Find your place.",
  description: "Discover spaces and compatible flatmates.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <CookieConsent />
      </body>
    </html>
  );
}
