import { env } from "@/config/env";
import { fetchJson } from "@/lib/http";
import { InstallError } from "./problem";
import { type ProgramPart, ProgramSchema } from "./schema";

export interface FlashFile extends ProgramPart {
  readonly data: Uint8Array;
}

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

async function downloadPart(base: string, part: ProgramPart): Promise<FlashFile> {
  const response = await fetch(new URL(part.file, base));
  if (!response.ok) throw new Error(`GET ${part.file} failed with ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  // Never write a truncated or altered image to a board.
  if (hex(await crypto.subtle.digest("SHA-256", data)) !== part.sha256)
    throw new Error(`${part.file} does not match its checksum`);
  return { ...part, data };
}

/** Is the button part of this build? tools/binaries turns the URL off when nothing was compiled. */
export const isInstallBuilt = (): boolean => env.binariesUrl !== null;

/** Fetches a lab's flash images and checks each one. */
export async function downloadProgram(name: string): Promise<readonly FlashFile[]> {
  try {
    const base = new URL(env.binariesUrl ?? "./binaries/", document.baseURI).href;
    const program = await fetchJson(
      new URL(`${encodeURIComponent(name)}.json`, base).href,
      ProgramSchema,
    );
    return await Promise.all(program.parts.map((part) => downloadPart(base, part)));
  } catch (cause) {
    throw new InstallError("download", { cause });
  }
}
