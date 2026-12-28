import { describe, expect, it } from "vitest";
import { type BuildOutput, checkLayout, describePart, flashImages, padToWord, shard } from "./pack";

const bytes = (length: number, value: number) => new Uint8Array(length).fill(value);

function build(): BuildOutput {
  const parts = { bootloader: bytes(64, 1), partitions: bytes(32, 2), firmware: bytes(100, 4) };
  const factory = bytes(0x10000 + 100, 0xff);
  factory.set(parts.bootloader, 0);
  factory.set(parts.partitions, 0x8000);
  factory.set(bytes(0x2000, 3), 0xe000);
  factory.set(parts.firmware, 0x10000);
  return { ...parts, factory };
}

describe("flashImages", () => {
  it("places the four images PlatformIO uploads", () => {
    const images = flashImages("02-led", build());
    expect(images.map((i) => [i.address, i.data.length])).toEqual([
      [0x0, 64],
      [0x8000, 32],
      [0xe000, 0x2000],
      [0x10000, 100],
    ]);
  });

  it("never covers the flash where the board keeps its settings (0x9000 to 0xdfff)", () => {
    for (const { address, data } of flashImages("02-led", build()))
      expect(address + data.length <= 0x9000 || address >= 0xe000).toBe(true);
  });

  it("refuses a build whose merged image has something else at that address", () => {
    expect(() => flashImages("02-led", { ...build(), partitions: bytes(32, 9) })).toThrow("0x8000");
  });
});

describe("parts", () => {
  it("pads to whole words with erased flash", () => {
    expect([...padToWord(new Uint8Array([1, 2, 3, 4, 5]))]).toEqual([1, 2, 3, 4, 5, 255, 255, 255]);
  });

  it("names an image after its content, so labs share the identical ones", () => {
    const a = describePart(0, bytes(8, 7));
    expect(a.file).toMatch(/^[\da-f]{16}\.bin$/);
    expect(describePart(0x8000, bytes(8, 7)).file).toBe(a.file);
    expect(describePart(0, bytes(8, 6)).file).not.toBe(a.file);
  });

  it("refuses images that overlap", () => {
    const parts = [describePart(0, bytes(16, 1)), describePart(8, bytes(16, 1))];
    expect(() => checkLayout("02-led", parts)).toThrow("overlaps");
  });

  it("splits the labs between runners without losing any", () => {
    const all = ["a", "b", "c", "d", "e"];
    expect([0, 1].flatMap((i) => shard(all, i, 2)).sort()).toEqual(all);
  });
});
