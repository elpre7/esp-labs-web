import { useEffect, useRef, useState } from "react";
import { createLogger, errorData } from "@/lib/logger";
import { TerminalLog } from "@/ui/terminal/terminal-log";
import { type Monitor, openMonitor } from "./monitor";

const log = createLogger("monitor");

const MAX_LINES = 500;
/** The reader's own clock, as `pio device monitor` stamps its lines. */
const localTime = () => Date.now() - new Date().getTimezoneOffset() * 60_000;

/** `busy`: another program or tab holds the port; `lost`: the board was unplugged. */
export type MonitorState =
  | { readonly step: "closed" | "opening" | "open" }
  | { readonly step: "failed"; readonly problem: "busy" | "lost" };

const CLOSED: MonitorState = { step: "closed" };

/** A serial monitor for the real board. It closes with the component that uses it. */
export function useMonitor() {
  const [state, setState] = useState<MonitorState>(CLOSED);
  const [lines] = useState(() => new TerminalLog({ clock: localTime, maxLines: MAX_LINES }));
  const monitor = useRef<Monitor>(undefined);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void monitor.current?.close();
    };
  }, []);

  async function open(port: SerialPort) {
    // An install that ends after the reader has left the lesson must not take the port.
    if (!mounted.current) return;
    lines.clear();
    setState({ step: "opening" });
    try {
      const opened = await openMonitor(port, {
        onText: lines.write,
        onLost: () => {
          monitor.current = undefined;
          setState({ step: "failed", problem: "lost" });
        },
      });
      if (!mounted.current) return void opened.close();
      monitor.current = opened;
      setState({ step: "open" });
    } catch (error) {
      log.warn("monitor did not open", errorData(error));
      // `connected` is missing from older Chromes: only a clear "no" means unplugged.
      setState({ step: "failed", problem: port.connected === false ? "lost" : "busy" });
    }
  }

  async function close() {
    const opened = monitor.current;
    monitor.current = undefined;
    await opened?.close();
    setState(CLOSED);
  }

  function send(line: string) {
    lines.line(line, "you");
    void monitor.current?.send(line);
  }

  function restart() {
    monitor.current?.restart().catch((error: unknown) =>
      log.debug("restart failed", errorData(error)),
    );
  }

  return { state, lines, open, close, send, restart };
}
