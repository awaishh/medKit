import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "medKit: medicines from home, this winter",
  description: "Voice assistant that remembers prescriptions and orders medicines for elderly people.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">🩺 medKit</Link>
          <nav>
            <Link href="/">👵 Patient</Link>
            <Link href="/caregiver">🧑‍⚕️ Caregiver</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
