import { BOARD_BAUD, restartBoard } from "@/lib/board-serial";
import { createLogger, errorData } from "@/lib/logger";

// A serial connection to the real board: what it prints comes in as text, lines go out.
// What passes through is never logged: it can hold a Wi-Fi password.

const log = createLogger("monitor");

/** Text is handed over in batches, so a lab that prints a lot does not render on every byte. */
const BATCH_MS = 50;
/** Chrome's default (255 bytes) overflows when a busy page reads late. */
const BUFFER_BYTES = 16_384;

export interface MonitorListener {
  onText(text: string): void;
  /** The board went away: the cable, or its power. Not called after `close()`. */
  onLost(): void;
}

export interface Monitor {
  /** Sends one line, ended like the terminal's monitor does (`monitor_eol = LF`). */
  send(line: string): Promise<void>;
  restart(): Promise<void>;
  /** Frees the port for the flasher, or for another program. */
  close(): Promise<void>;
}

/** Opens the port and restarts the board, so its start-up lines are the first thing to read. */
export async function openMonitor(
  port: SerialPort,
  { onText, onLost }: MonitorListener,
): Promise<Monitor> {
  await port.open({ baudRate: BOARD_BAUD, bufferSize: BUFFER_BYTES });

  let closing = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let sending = Promise.resolve();
  let pending = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (pending) onText(pending);
    pending = "";
  }

  async function read() {
    const decoder = new TextDecoder();
    // A line error (the restart causes some) ends the stream, and the port offers a new one.
    // When the board is gone it offers none.
    while (port.readable && !closing) {
      reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          pending += decoder.decode(value, { stream: true });
          timer ??= setTimeout(flush, BATCH_MS);
        }
      } catch (error) {
        log.debug("read interrupted", errorData(error));
      } finally {
        reader.releaseLock();
      }
    }
    flush();
  }

  async function write(line: string) {
    const writer = port.writable?.getWriter();
    if (!writer) return;
    try {
      await writer.write(new TextEncoder().encode(`${line}\n`));
    } catch (error) {
      // The reading side notices a lost board and tells.
      log.debug("write failed", errorData(error));
    } finally {
      writer.releaseLock();
    }
  }

  const shut = () =>
    port.close().catch((error: unknown) => log.debug("port was already closed", errorData(error)));

  const reading = read().then(async () => {
    if (closing) return;
    closing = true;
    await shut();
    onLost();
  });

  const monitor: Monitor = {
    send: (line) => (sending = sending.then(() => write(line))),
    restart: () => restartBoard(port),
    async close() {
      if (closing) return;
      closing = true;
      await sending;
      await reader?.cancel().catch(() => {});
      await reading;
      await shut();
    },
  };

  try {
    await monitor.restart();
  } catch (error) {
    await monitor.close();
    throw error;
  }
  return monitor;
}
