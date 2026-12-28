import { describe, expect, it } from "vitest";
import { IDLE, type InstallEvent, installReducer, isBusy } from "./install-state";
import { connectProblem, InstallError, isPortDismissed, problemOf } from "./problem";

const run = (...events: readonly InstallEvent[]) => events.reduce(installReducer, IDLE);
const named = (name: string) => Object.assign(new Error(name), { name });

describe("installReducer", () => {
  it("goes from the click to a finished install", () => {
    expect(run({ type: "started" }).step).toBe("preparing");
    expect(run({ type: "started" }, { type: "connected" })).toEqual({ step: "writing", share: 0 });
    expect(run({ type: "started" }, { type: "connected" }, { type: "finished" }).step).toBe("done");
  });

  it("never moves the progress backwards or past the end", () => {
    const written = (share: number): InstallEvent => ({ type: "written", share });
    expect(run({ type: "connected" }, written(0.6), written(0.2))).toEqual({ step: "writing", share: 0.6 });
    expect(run({ type: "connected" }, written(1.4))).toEqual({ step: "writing", share: 1 });
    expect(run(written(0.5))).toBe(IDLE);
  });

  it("is busy only while the board must stay connected", () => {
    expect(isBusy(IDLE)).toBe(false);
    expect(isBusy(run({ type: "started" }))).toBe(true);
    expect(isBusy(run({ type: "connected" }))).toBe(true);
    expect(isBusy(run({ type: "failed", problem: "lost" }))).toBe(false);
  });
});

describe("problems", () => {
  it("tells a closed port list from a failure", () => {
    expect(isPortDismissed(named("NotFoundError"))).toBe(true);
    expect(isPortDismissed(named("SecurityError"))).toBe(false);
  });

  it("tells a port in use from a silent board", () => {
    expect(connectProblem(named("NetworkError"))).toBe("busy");
    expect(connectProblem(named("InvalidStateError"))).toBe("busy");
    expect(connectProblem(new Error("Failed to connect with the device"))).toBe("noAnswer");
  });

  it("keeps the problem a step has named", () => {
    expect(problemOf(new InstallError("wrongChip"), "lost")).toBe("wrongChip");
    expect(problemOf(new Error("?"), "lost")).toBe("lost");
  });
});
