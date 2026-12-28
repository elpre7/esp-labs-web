// What can go wrong between the button and a running lab, as the reader needs to hear it.

/**
 * - `busy`: another program holds the serial port
 * - `noAnswer`: the chip never entered its bootloader
 * - `wrongChip`: something answered, but it is not an ESP32-S3
 * - `download`: the lab's program did not arrive, or arrived damaged
 * - `lost`: the board went away, or read back something else, while writing
 */
export type InstallProblem = "busy" | "noAnswer" | "wrongChip" | "download" | "lost";

export class InstallError extends Error {
  readonly problem: InstallProblem;
  constructor(problem: InstallProblem, options?: ErrorOptions) {
    super(`install failed: ${problem}`, options);
    this.name = "InstallError";
    this.problem = problem;
  }
}

const named = (error: unknown, ...names: readonly string[]) =>
  error instanceof Error && names.includes(error.name);

/** Closing the browser's port list is a change of mind, not a failure. */
export const isPortDismissed = (error: unknown): boolean => named(error, "NotFoundError");

/** Why the first contact failed: the port would not open, or it opened and nobody answered. */
export const connectProblem = (error: unknown): InstallProblem =>
  named(error, "InvalidStateError", "NetworkError") ? "busy" : "noAnswer";

/** The problem behind any error; `fallback` for one that no step has named. */
export const problemOf = (error: unknown, fallback: InstallProblem): InstallProblem =>
  error instanceof InstallError ? error.problem : fallback;
