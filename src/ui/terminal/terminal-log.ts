// A serial monitor's content, kept outside React so plain code (simulated command handlers,
// timers, frame loops, the real board's port) can print to it. <Terminal> subscribes to it.

export type Tone = "plain" | "info" | "warn" | "error" | "you";

export interface TerminalLine {
  readonly id: number;
  readonly stamp: string;
  readonly text: string;
  readonly tone: Tone;
}

/** What simulation code gets: print a line, or wipe the screen. */
export interface TerminalPrinter {
  line(text: string, tone?: Tone): void;
  clear(): void;
}

const MAX_LINES = 200;
/** Text without line ends (a wrong speed, a binary dump) still breaks into lines. */
const MAX_LENGTH = 1000;
// Stamps count from the session the guide's examples were captured in, like the real monitor.
const EPOCH = Date.UTC(2026, 9, 11, 14, 2, 0);

function simulatedClock(): () => number {
  const start = performance.now();
  return () => EPOCH + (performance.now() - start);
}

/** The level the firmware's own log lines carry: "[ 1820][E][main.cpp:63]…" or "E (99) wifi: …". */
export function toneOf(text: string): Tone {
  const level = /^(?:\[ *\d+\]\[([EWI])\]|([EWI]) \(\d+\) )/.exec(text);
  switch (level?.[1] ?? level?.[2]) {
    case "E":
      return "error";
    case "W":
      return "warn";
    case "I":
      return "info";
    default:
      return "plain";
  }
}

export class TerminalLog implements TerminalPrinter {
  #lines: readonly TerminalLine[] = [];
  #listeners = new Set<() => void>();
  #nextId = 0;
  /** The last line is still being written: `write` goes on with it. */
  #open = false;
  readonly #clock: () => number;
  readonly #maxLines: number;

  /** `clock` gives the stamps, as UTC milliseconds; simulators use the default. */
  constructor({ clock = simulatedClock(), maxLines = MAX_LINES } = {}) {
    this.#clock = clock;
    this.#maxLines = maxLines;
  }

  line = (text: string, tone: Tone = "plain"): void => {
    this.#open = false;
    this.#show([...this.#lines, this.#make(text, tone)]);
  };

  /** Raw text as a port delivers it: in pieces, with its own line ends, coloured by log level. */
  write = (chunk: string): void => {
    const lines = [...this.#lines];
    const pieces = chunk.replaceAll("\r", "").split("\n");
    pieces.forEach((piece, i) => {
      const last = i === pieces.length - 1;
      const started = this.#open ? lines.pop() : undefined;
      // The text after the final line end is not a line yet.
      if (!started && last && !piece) return;
      const text = (started?.text ?? "") + piece;
      lines.push({ ...(started ?? this.#make("", "plain")), text, tone: toneOf(text) });
      this.#open = last && text.length < MAX_LENGTH;
    });
    this.#show(lines);
  };

  clear = (): void => {
    this.#open = false;
    this.#lines = [];
    this.#emit();
  };

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): readonly TerminalLine[] => this.#lines;

  #make(text: string, tone: Tone): TerminalLine {
    const stamp = new Date(this.#clock()).toISOString().slice(11, 23);
    return { id: this.#nextId++, stamp, text, tone };
  }

  #show(lines: readonly TerminalLine[]) {
    this.#lines = lines.length > this.#maxLines ? lines.slice(-this.#maxLines) : lines;
    this.#emit();
  }

  #emit() {
    this.#listeners.forEach((l) => l());
  }
}
