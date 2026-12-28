import { useEffect, useReducer } from "react";
import { createLogger, errorData } from "@/lib/logger";
import { downloadProgram } from "./download";
import { flash } from "./flash";
import { IDLE, installReducer, isBusy } from "./install-state";
import { isPortDismissed, problemOf } from "./problem";

const log = createLogger("install");

/**
 * USB makers of the serial chips behind the board's COM port, so the browser's list shows only
 * likely ports. The chip's own USB port (Espressif, 0x303a) is left out: the labs use COM.
 */
const BOARD_USB_VENDORS = [
  0x10c4, // Silicon Labs CP210x
  0x1a86, // WCH CH34x
  0x0403, // FTDI
  0x067b, // Prolific
];

/** Chrome and Edge on a computer; undefined in browsers that cannot open a serial port. */
export const boardSerial = (): Serial | undefined =>
  typeof navigator !== "undefined" && "serial" in navigator ? navigator.serial : undefined;

/** Asks for the board's port, then puts the lab on it. */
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

  async function install(serial: Serial) {
    let port: SerialPort;
    try {
      // First, while the click still counts: the browser only shows its list for a user's action.
      port = await serial.requestPort({
        filters: BOARD_USB_VENDORS.map((usbVendorId) => ({ usbVendorId })),
      });
    } catch (error) {
      if (!isPortDismissed(error)) log.warn("port not granted", errorData(error));
      dispatch({ type: "dismissed" });
      return;
    }
    dispatch({ type: "started" });
    try {
      const files = await downloadProgram(env);
      await flash(port, files, {
        onConnected: () => dispatch({ type: "connected" }),
        onWritten: (share) => dispatch({ type: "written", share }),
      });
      log.info("lab installed", { env });
      dispatch({ type: "finished" });
    } catch (error) {
      const cause = error instanceof Error && error.cause ? error.cause : error;
      log.warn("install failed", { env, ...errorData(cause) });
      dispatch({ type: "failed", problem: problemOf(error, "lost") });
    }
  }

  return { state, busy, install };
}
