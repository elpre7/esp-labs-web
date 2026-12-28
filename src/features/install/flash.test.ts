import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restart } from "./flash";

/** The board's two transistors: RTS alone pulls reset down, DTR alone pulls BOOT down. */
function board() {
  const line = { dtr: true, rts: true };
  const starts: ("program" | "bootloader")[] = [];
  const set = (change: Partial<typeof line>) => {
    const wasReset = line.rts && !line.dtr;
    Object.assign(line, change);
    const isReset = line.rts && !line.dtr;
    if (wasReset && !isReset) starts.push(line.dtr ? "bootloader" : "program");
    return Promise.resolve();
  };
  return {
    starts,
    setDTR: (dtr: boolean) => set({ dtr }),
    setRTS: (rts: boolean) => set({ rts }),
  };
}

describe("restart", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("restarts the board into its program, whatever the lines were doing", async () => {
    const port = board();
    const done = restart(port);
    await vi.runAllTimersAsync();
    await done;
    expect(port.starts).toEqual(["program"]);
  });
});
