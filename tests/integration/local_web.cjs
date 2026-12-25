const http = require("http"),
  fs = require("fs"),
  path = require("path");
const root = path.resolve(process.env.ROUNDCRAFT_FIXTURE_DIR, "dist");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};
http
  .createServer((req, res) => {
    if (req.url.startsWith("/api/")) {
      const up = http.request(
        {
          hostname: "127.0.0.1",
          port: 8765,
          path: req.url,
          method: req.method,
          headers: req.headers,
        },
        (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      up.on("error", () => {
        res.writeHead(502);
        res.end("local upstream unavailable");
      });
      req.pipe(up);
      return;
    }
    let f = path.resolve(
      root,
      "." + new URL(req.url, "http://localhost").pathname,
    );
    if (
      !f.startsWith(root + path.sep) ||
      !fs.existsSync(f) ||
      !fs.statSync(f).isFile()
    )
      f = path.join(root, "index.html");
    res.writeHead(200, {
      "Content-Type": mime[path.extname(f)] || "application/octet-stream",
    });
    fs.createReadStream(f).pipe(res);
  })
  .listen(5173, "127.0.0.1");
