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
  readonly path: string;
}

interface Metadata {
  readonly prog_path?: string;
  readonly extra?: {
    readonly flash_images?: readonly { readonly offset: string; readonly path: string }[];
    readonly application_offset?: string;
  };
}

/**
 * The images of one environment, from `pio project metadata --json-output`: the bootloader, the
 * partition table and the boot selector (flash_images), then the program itself.
 */
export function flashImages(metadata: unknown, env: string): FlashImage[] {
  const meta = (metadata as Readonly<Record<string, Metadata | undefined>>)[env];
  const program = meta?.prog_path?.replace(/\.elf$/, ".bin");
  const images = meta?.extra?.flash_images ?? [];
  const offset = meta?.extra?.application_offset;
  if (!program || !offset || images.length === 0) throw new Error(`${env}: no flash images in the metadata`);
  const parts = [...images, { offset, path: program }].map(({ offset: at, path }) => ({
    address: Number(at),
    path,
  }));
  if (parts.some((p) => !Number.isSafeInteger(p.address))) throw new Error(`${env}: bad flash offset`);
  return parts.sort((a, b) => a.address - b.address);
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
