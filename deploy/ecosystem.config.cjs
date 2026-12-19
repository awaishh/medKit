// The six parts of medKit on one server: three APIs and three websites (NODE_ENV=production)
const app = (name, cwd, script, args) => ({ name, cwd: `${__dirname}/${cwd}`, script, args, env: { NODE_ENV: "production" }, max_memory_restart: "600M" });
module.exports = {
  apps: [
    app("kit-api", "medkit/server", "src/index.js"),
    app("shop-api", "medShop/server", "src/index.js"),
    app("book-api", "medBook/server", "src/index.js"),
    app("kit-web", "medkit/web", "node_modules/next/dist/bin/next", "start -p 3000 -H 127.0.0.1"),
    app("shop-web", "medShop/web", "node_modules/next/dist/bin/next", "start -p 3001 -H 127.0.0.1"),
    app("book-web", "medBook/web", "node_modules/next/dist/bin/next", "start -p 3002 -H 127.0.0.1"),
  ],
};
