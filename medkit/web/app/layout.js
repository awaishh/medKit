import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import Nav from "@/components/Nav";

export const metadata = {
  title: "medKit: medicines from home, this winter",
  description: "Voice assistant that remembers prescriptions and orders medicines for elderly people.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <header className="topbar">
            <Link href="/" className="brand">🩺 medKit</Link>
            <Nav />
          </header>
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
