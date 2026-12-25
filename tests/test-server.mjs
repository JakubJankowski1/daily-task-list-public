import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";

const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
};
const server = createServer(async (request, response) => {
  const path = request.url.split("?")[0];
  const file = path === "/" ? "/index.html" : path;
  if (
    !/^\/(index\.html|style\.css|favicon\.svg|src\/[a-z-]+\.js)$/.test(file)
  ) {
    response.writeHead(404).end("Not found");
    return;
  }
  try {
    const contents = await readFile(new URL(".." + file, import.meta.url));
    response
      .writeHead(200, {
        "Content-Type": types[extname(file)] + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(contents);
  } catch {
    response.writeHead(404).end("Not found");
  }
});
server.listen(4173, "127.0.0.1", () =>
  console.log("Daily Task List at http://127.0.0.1:4173/"),
);
