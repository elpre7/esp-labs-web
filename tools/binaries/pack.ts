import { createHash } from "node:crypto";

// What the "install on the board" button needs for one lab: the flash images PlatformIO would
// upload, at the same addresses, with their checksums. Pure: no disk, no processes.

export interface BinaryPart {
  /** File name next to the env's document: named after its content, so labs share boot files. */
  readonly file: string;
  /** Flash address the file is written to. */
  readonly address: number;
  readonly size: number;
  /** Checked by the browser after the download. */
  readonly sha256: string;
  /** Checked against what the chip reads back from its flash. */
  readonly md5: string;
}

export interface BinaryDoc {
  readonly env: string;
  /** The esp-labs commit it was compiled from. */
  readonly commit: string;
  readonly parts: readonly BinaryPart[];
}

export interface FlashImage {
  readonly address: number;
  readonly data: Uint8Array;
}

/** What PlatformIO leaves in .pio/build/<env>/ for an ESP32-S3. */
export interface BuildOutput {
  readonly bootloader: Uint8Array;
  readonly partitions: Uint8Array;
  readonly firmware: Uint8Array;
  /** firmware.factory.bin: everything above, plus the boot selector, merged at its address. */
  readonly factory: Uint8Array;
}

/** Where the Arduino core puts each image on an ESP32-S3. */
const ADDRESS = { bootloader: 0x0, partitions: 0x8000, bootSelector: 0xe000, firmware: 0x10000 } as const;

const sameBytes = (a: Uint8Array, b: Uint8Array) => Buffer.compare(a, b) === 0;

/**
 * The images `pio run -t upload` would write. The merged image is not shipped as it is: its
 * padding would also erase what the board saved in between (a Wi-Fi password, paired phones).
 * It is the proof that each image goes where PlatformIO puts it.
 */
export function flashImages(env: string, build: BuildOutput): FlashImage[] {
  const images = [
    { address: ADDRESS.bootloader, data: build.bootloader },
    { address: ADDRESS.partitions, data: build.partitions },
    { address: ADDRESS.bootSelector, data: build.factory.subarray(ADDRESS.bootSelector, ADDRESS.firmware) },
    { address: ADDRESS.firmware, data: build.firmware },
  ];
  for (const { address, data } of images) {
    if (data.length === 0 || !sameBytes(data, build.factory.subarray(address, address + data.length)))
      throw new Error(`${env}: 0x${address.toString(16)} differs from PlatformIO's merged image`);
  }
  return images;
}

/** Flash is written in words: pad with 0xff (erased flash), as the flasher would. */
export function padToWord(data: Uint8Array): Uint8Array {
  const padded = new Uint8Array(Math.ceil(data.length / 4) * 4).fill(0xff);
  padded.set(data);
  return padded;
}

export function describePart(address: number, data: Uint8Array): BinaryPart {
  const sha256 = createHash("sha256").update(data).digest("hex");
  return {
    file: `${sha256.slice(0, 16)}.bin`,
    address,
    size: data.length,
    sha256,
    md5: createHash("md5").update(data).digest("hex"),
  };
}

/** Parts must follow each other without overlapping, or one would overwrite the next. */
export function checkLayout(env: string, parts: readonly BinaryPart[]): void {
  parts.forEach((part, i) => {
    const next = parts[i + 1];
    if (next && part.address + part.size > next.address)
      throw new Error(`${env}: the image at 0x${part.address.toString(16)} overlaps the next one`);
  });
}

/** The share of `items` that runner `index` of `count` compiles. */
export const shard = <T>(items: readonly T[], index: number, count: number): T[] =>
  items.filter((_, i) => i % count === index);
