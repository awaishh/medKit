import "./globals.css";

export const metadata = {
  title: "medShop Partner",
  description: "Receive and fulfil medicine orders from medKit.",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
