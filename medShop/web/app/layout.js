import { Roboto, Roboto_Mono } from "next/font/google";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-roboto" });
const robotoMono = Roboto_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-roboto-mono" });

export const metadata = {
  title: "medshop · pharmacy partner portal",
  description: "medshop is the pharmacy portal for medkit orders: order checklist, catalogue and stock.",
  icons: { icon: "/icon.png" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable}`}>
      <body className="min-h-screen bg-rx-surface font-sans text-rx-ink antialiased">{children}</body>
    </html>
  );
}
