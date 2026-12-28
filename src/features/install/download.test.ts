import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadProgram } from "./download";

const image = new Uint8Array([0xe9, 1, 2, 3]);
const part = {
  file: "0123456789abcdef.bin",
  address: 0x10000,
  size: image.length,
  sha256: createHash("sha256").update(image).digest("hex"),
  md5: createHash("md5").update(image).digest("hex"),
};

function serve(files: Readonly<Record<string, BodyInit | undefined>>) {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const body = files[String(url).split("/").pop() ?? ""];
    return new Response(body ?? null, { status: body === undefined ? 404 : 200 });
  });
}

describe("downloadProgram", () => {
  afterEach(() => vi.unstubAllGlobals());

  const program = JSON.stringify({ env: "02-led", commit: "abc", parts: [part] });

  it("returns every image with its bytes", async () => {
    serve({ "02-led.json": program, [part.file]: image });
    expect(await downloadProgram("02-led")).toEqual([{ ...part, data: image }]);
  });

  it("refuses an image that does not match its checksum", async () => {
    serve({ "02-led.json": program, [part.file]: new Uint8Array([0xe9, 1, 2, 4]) });
    await expect(downloadProgram("02-led")).rejects.toMatchObject({ problem: "download" });
  });

  it("reports a lab that is not there", async () => {
    serve({});
    await expect(downloadProgram("nope")).rejects.toMatchObject({ problem: "download" });
  });
});
