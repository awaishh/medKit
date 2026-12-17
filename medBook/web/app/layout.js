import "./globals.css";

export const metadata = {
  title: "medBook Rider",
  description: "Delivery partner app for medKit medicine orders.",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
