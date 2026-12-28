import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restartBoard } from "./board-serial";

/** The board's two transistors: RTS alone pulls reset down, DTR alone pulls BOOT down. */
function board() {
  const line = { dtr: true, rts: true };
  const starts: ("program" | "bootloader")[] = [];
  return {
    starts,
    setSignals({ dataTerminalReady = line.dtr, requestToSend = line.rts }: SerialOutputSignals) {
      const wasReset = line.rts && !line.dtr;
      Object.assign(line, { dtr: dataTerminalReady, rts: requestToSend });
      if (wasReset && !(line.rts && !line.dtr)) starts.push(line.dtr ? "bootloader" : "program");
      return Promise.resolve();
    },
  };
}

describe("restartBoard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("restarts the board into its program, whatever the lines were doing", async () => {
    const port = board();
    const done = restartBoard(port);
    await vi.runAllTimersAsync();
    await done;
    expect(port.starts).toEqual(["program"]);
  });
});

describe("chooseBoardPort", () => {
  beforeEach(() => vi.resetModules());

  const port = (connected: boolean) => ({ connected }) as SerialPort;
  const serial = (requestPort: () => Promise<SerialPort>) => ({ requestPort }) as Serial;

  it("asks once: a board that has answered is not asked for again while it is plugged in", async () => {
    const { chooseBoardPort, rememberBoard } = await import("./board-serial");
    const [first, other] = [port(true), port(true)];
    expect(await chooseBoardPort(serial(() => Promise.resolve(first)))).toBe(first);
    rememberBoard(first);
    expect(await chooseBoardPort(serial(() => Promise.resolve(other)))).toBe(first);
  });

  it("asks again after the board was unplugged", async () => {
    const { chooseBoardPort, rememberBoard } = await import("./board-serial");
    const other = port(true);
    rememberBoard(port(false));
    expect(await chooseBoardPort(serial(() => Promise.resolve(other)))).toBe(other);
  });

  it("takes a closed port list as a change of mind", async () => {
    const { chooseBoardPort } = await import("./board-serial");
    const closed = Object.assign(new Error("No port selected"), { name: "NotFoundError" });
    expect(await chooseBoardPort(serial(() => Promise.reject(closed)))).toBeUndefined();
  });
});
