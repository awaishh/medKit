import "./globals.css";

export const metadata = {
  title: "medShop: pharmacy partner portal",
  description: "Receive and answer medicine order requests from medKit.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a href="/" className="brand">🏪 medShop <span>pharmacy partner portal</span></a>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
