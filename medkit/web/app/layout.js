import { Roboto, Roboto_Mono, Roboto_Serif, Caveat } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";

const roboto = Roboto({ subsets: ["latin"], weight: ["300", "400", "500", "700", "900"], variable: "--font-roboto" });
const robotoMono = Roboto_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-roboto-mono" });
const robotoSerif = Roboto_Serif({ subsets: ["latin"], style: ["italic"], weight: ["400", "500"], variable: "--font-roboto-serif" });
const caveat = Caveat({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-caveat" });

export const metadata = {
  title: "medkit · your prescriptions, remembered",
  description: "medkit reads your prescriptions, answers questions about them and gets medicines delivered home.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable} ${robotoSerif.variable} ${caveat.variable} dark`}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
