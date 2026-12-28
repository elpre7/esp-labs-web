import { describe, expect, it } from "vitest";
import { TerminalLog, toneOf } from "./terminal-log";

const texts = (log: TerminalLog) => log.getSnapshot().map((l) => l.text);

describe("TerminalLog.write", () => {
  it("puts lines back together from the pieces a port delivers", () => {
    const log = new TerminalLog();
    ["Now: mo", "de=fade\r", "\nblink", "\r\n\r\nready\r\n"].forEach(log.write);
    expect(texts(log)).toEqual(["Now: mode=fade", "blink", "", "ready"]);
  });

  it("shows a line that has not ended yet, and stamps it when it starts", () => {
    let now = Date.UTC(2026, 0, 1, 10, 0, 0);
    const log = new TerminalLog({ clock: () => now });
    log.write("Joining.");
    now += 5000;
    log.write("..");
    expect(log.getSnapshot()).toMatchObject([{ text: "Joining...", stamp: "10:00:00.000" }]);
  });

  it("keeps what the reader types out of the board's own lines", () => {
    const log = new TerminalLog();
    log.write("half a li");
    log.line("blink", "you");
    log.write("ne\n");
    expect(texts(log)).toEqual(["half a li", "blink", "ne"]);
  });

  it("keeps only the newest lines", () => {
    const log = new TerminalLog({ maxLines: 2 });
    log.write("1\n2\n3\n");
    expect(texts(log)).toEqual(["2", "3"]);
  });
});

describe("toneOf", () => {
  it("colours the firmware's log levels", () => {
    expect(toneOf("[  1820][E][main.cpp:63] setup(): no screen")).toBe("error");
    expect(toneOf("[ 99][W][main.cpp:9] loop(): unknown command")).toBe("warn");
    expect(toneOf("E (99) octal_psram: PSRAM chip is not connected")).toBe("error");
    expect(toneOf("Error 404")).toBe("plain");
  });
});
