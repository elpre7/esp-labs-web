import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openMonitor } from "./monitor";

/** A serial port as Chrome behaves: a new stream after a line error, none once it is unplugged. */
function fakePort() {
  let input: ReadableStreamDefaultController<Uint8Array>;
  const stream = () => new ReadableStream<Uint8Array>({ start: (c) => void (input = c) });
  const sent: string[] = [];
  const port = {
    opened: false,
    readable: null as ReadableStream<Uint8Array> | null,
    writable: null as WritableStream<Uint8Array> | null,
    open() {
      port.opened = true;
      port.readable = stream();
      port.writable = new WritableStream({
        write: (bytes) => void sent.push(new TextDecoder().decode(bytes)),
      });
      return Promise.resolve();
    },
    setSignals: () => Promise.resolve(),
    close() {
      if (port.readable?.locked || port.writable?.locked) throw new TypeError("locked");
      port.opened = false;
      return Promise.resolve();
    },
  };
  return {
    port: port as unknown as SerialPort,
    isOpen: () => port.opened,
    sent,
    prints: (bytes: Uint8Array) => input.enqueue(bytes),
    lineError() {
      const broken = input;
      port.readable = stream();
      broken.error(new Error("framing"));
    },
    unplug() {
      port.readable = null;
      port.writable = null;
      input.error(new Error("lost"));
    },
  };
}

describe("openMonitor", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function start() {
    const board = fakePort();
    const text: string[] = [];
    const onLost = vi.fn();
    const opening = openMonitor(board.port, { onText: (t) => text.push(t), onLost });
    await vi.runAllTimersAsync();
    return { board, text, onLost, monitor: await opening };
  }
  const bytes = (s: string) => new TextEncoder().encode(s);

  it("hands over what the board prints, across characters cut in half and line errors", async () => {
    const { board, text } = await start();
    const ohm = bytes("220 Ω\n");
    board.prints(ohm.slice(0, 5));
    board.prints(ohm.slice(5));
    await vi.runAllTimersAsync();
    board.lineError();
    await vi.runAllTimersAsync();
    board.prints(bytes("still here\n"));
    await vi.runAllTimersAsync();
    expect(text.join("")).toBe("220 Ω\nstill here\n");
  });

  it("sends each line in order, ended with LF", async () => {
    const { board, monitor } = await start();
    await Promise.all([monitor.send("blink 200"), monitor.send("help")]);
    expect(board.sent).toEqual(["blink 200\n", "help\n"]);
  });

  it("frees the port when it closes, without reporting a lost board", async () => {
    const { board, monitor, onLost } = await start();
    await monitor.close();
    expect(board.isOpen()).toBe(false);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("tells once when the board is unplugged", async () => {
    const { board, monitor, onLost } = await start();
    board.unplug();
    await vi.runAllTimersAsync();
    expect(onLost).toHaveBeenCalledOnce();
    await monitor.close();
  });
});
