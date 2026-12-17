import "./globals.css";

export const metadata = {
  title: "medBook: medicine delivery",
  description: "Delivery partner dashboard for medKit orders.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <span className="brand">🛵 medBook <span>delivery partner</span></span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
