import { useEffect, useReducer } from "react";
import { rememberBoard } from "@/lib/board-serial";
import { createLogger, errorData } from "@/lib/logger";
import { downloadProgram } from "./download";
import { flash } from "./flash";
import { IDLE, installReducer, isBusy } from "./install-state";
import { problemOf } from "./problem";

const log = createLogger("install");

/** Puts the lab on the board at the given port. */
export function useInstall(env: string) {
  const [state, dispatch] = useReducer(installReducer, IDLE);
  const busy = isBusy(state);

  // Leaving now would leave half a program on the board: let the browser ask first.
  useEffect(() => {
    if (!busy) return undefined;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  /** True once the board runs the lab. */
  async function install(port: SerialPort): Promise<boolean> {
    dispatch({ type: "started" });
    try {
      const files = await downloadProgram(env);
      await flash(port, files, {
        onConnected: () => {
          rememberBoard(port);
          dispatch({ type: "connected" });
        },
        onWritten: (share) => dispatch({ type: "written", share }),
      });
      log.info("lab installed", { env });
      dispatch({ type: "finished" });
      return true;
    } catch (error) {
      const cause = error instanceof Error && error.cause ? error.cause : error;
      log.warn("install failed", { env, ...errorData(cause) });
      dispatch({ type: "failed", problem: problemOf(error, "lost") });
      return false;
    }
  }

  return { state, busy, install };
}
