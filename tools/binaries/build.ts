import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectLayout } from "../firmware/layout.ts";
import { parsePlatformio } from "../firmware/platformio.ts";
import { type BinaryDoc, checkLayout, describePart, flashImages, padToWord, shard } from "./pack.ts";

// Compiles the labs with PlatformIO and packs what the "install on the board" button flashes:
//   node tools/binaries/build.ts --firmware ../esp-labs --out ../esp-labs-bin [--shard 0/6] [--env 02-led]
// Writes <out>/<env>.json and the images it names. Needs uv (it installs PlatformIO).

const { values } = parseArgs({
  options: {
    firmware: { type: "string", default: "../esp-labs" },
    out: { type: "string", default: "../esp-labs-bin" },
    shard: { type: "string", default: "0/1" },
    env: { type: "string", multiple: true },
  },
});

const root = resolve(values.firmware);
const out = resolve(values.out);
const [index = 0, count = 1] = values.shard.split("/").map(Number);

const layout = detectLayout(root);
if (!layout) throw new Error(`no labs/ folder in ${root}`);
const all = layout.projects.flatMap(({ ini }) =>
  parsePlatformio(readFileSync(ini, "utf8")).map(({ name }) => ({ env: name, dir: dirname(ini) })),
);
const wanted = values.env ? all.filter((e) => values.env?.includes(e.env)) : shard(all, index, count);
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const pio = (args: readonly string[]) => ["run", "pio", ...args];

mkdirSync(out, { recursive: true });
for (const { env, dir } of wanted) {
  console.log(`::group::${env}`);
  execFileSync("uv", pio(["run", "-d", dir, "-e", env]), { cwd: root, stdio: "inherit" });
  const metadata: unknown = JSON.parse(
    execFileSync("uv", pio(["project", "metadata", "-d", dir, "-e", env, "--json-output"]), {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  const parts = flashImages(metadata, env).map(({ address, path }) => {
    const data = padToWord(readFileSync(path));
    const part = describePart(address, data);
    writeFileSync(join(out, part.file), data);
    return part;
  });
  checkLayout(env, parts);
  writeFileSync(join(out, `${env}.json`), JSON.stringify({ env, commit, parts } satisfies BinaryDoc));
  console.log("::endgroup::");
  console.log(`${env}: ${parts.map((p) => `0x${p.address.toString(16)}+${p.size}`).join(" ")}`);
}
