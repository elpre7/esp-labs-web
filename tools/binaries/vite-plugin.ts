import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

// Ships the compiled labs next to the guide, for the "install on the board" button:
//   binaries/<env>.json     one lab's flash images: address, size and checksums (tools/binaries/pack.ts)
//   binaries/<hash>.bin     the images, shared between labs when they are identical
// Dev: served from the folder. Build: emitted as static assets. Without the folder nothing is
// emitted and the button is not part of the build (VITE_BINARIES_URL is set to "").

const DIR = "binaries";
const NAME = /^[\w-]+\.(json|bin)$/;

export function binariesPlugin(options: { dir: string }): Plugin {
  const dir = resolve(options.dir);
  const files = () => (existsSync(dir) ? readdirSync(dir).filter((f) => NAME.test(f)) : []);
  return {
    name: "bench-binaries",
    config() {
      // Tests stub their own; everywhere else no compiled labs means no button.
      if (process.env.VITEST || files().length > 0) return undefined;
      return { define: { "import.meta.env.VITE_BINARIES_URL": JSON.stringify("") } };
    },
    configureServer(server) {
      server.middlewares.use(`/${DIR}/`, (req, res, next) => {
        const name = decodeURIComponent((req.url ?? "").split("?")[0]?.replace(/^\//, "") ?? "");
        if (!NAME.test(name) || !existsSync(join(dir, name))) return next();
        res.setHeader("Content-Type", name.endsWith(".json") ? "application/json" : "application/octet-stream");
        res.setHeader("Cache-Control", "no-store");
        res.end(readFileSync(join(dir, name)));
      });
    },
    generateBundle() {
      const names = files();
      for (const name of names)
        this.emitFile({ type: "asset", fileName: `${DIR}/${name}`, source: readFileSync(join(dir, name)) });
      this.info(`${names.filter((f) => f.endsWith(".json")).length} compiled labs from ${dir}`);
    },
  };
}
