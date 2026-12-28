import type { InstallProblem } from "./problem";

// The button's life, as data: idle → preparing → writing → done, or a problem to fix and retry.

export type InstallState =
  | { readonly step: "idle" | "preparing" | "done" }
  | { readonly step: "writing"; readonly share: number }
  | { readonly step: "failed"; readonly problem: InstallProblem };

export type InstallEvent =
  | { readonly type: "started" | "connected" | "finished" | "dismissed" }
  | { readonly type: "written"; readonly share: number }
  | { readonly type: "failed"; readonly problem: InstallProblem };

export const IDLE: InstallState = { step: "idle" };

export const isBusy = (state: InstallState): boolean =>
  state.step === "preparing" || state.step === "writing";

export function installReducer(state: InstallState, event: InstallEvent): InstallState {
  switch (event.type) {
    case "started":
      return { step: "preparing" };
    case "dismissed":
      return IDLE;
    case "connected":
      return { step: "writing", share: 0 };
    case "written":
      // Never step back, nor past the end.
      return state.step === "writing"
        ? { step: "writing", share: Math.min(1, Math.max(state.share, event.share)) }
        : state;
    case "finished":
      return { step: "done" };
    case "failed":
      return { step: "failed", problem: event.problem };
  }
}
