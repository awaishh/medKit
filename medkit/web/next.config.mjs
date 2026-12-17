import { fileURLToPath } from "url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The web app lives in its own folder inside the repo.
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
};

export default nextConfig;
