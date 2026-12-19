import { Roboto, Roboto_Mono } from "next/font/google";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700", "900"], variable: "--font-roboto" });
const robotoMono = Roboto_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-roboto-mono" });

export const metadata = {
  title: "medbook · delivery captain app",
  description: "medbook: deliver medicines from nearby pharmacies to medkit patients and earn fast.",
  icons: { icon: "/icon.png" },
};

export const viewport = { themeColor: "#f8c537", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
