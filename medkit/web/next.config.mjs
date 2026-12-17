import { fileURLToPath } from "url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false, // hide the Next.js dev badge (it overlapped the logo)
  // The web app lives in its own folder inside the repo.
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  // Allow opening the dev site from a phone on the same Wi-Fi (to scan the QR medical card).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*"],
};

export default nextConfig;
