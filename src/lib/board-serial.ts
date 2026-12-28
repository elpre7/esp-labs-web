import { createLogger, errorData } from "./logger";

// The real board on the USB cable, through the browser's Web Serial API: finding its port and
// restarting it. Installing a lab and the serial monitor both build on this.

const log = createLogger("board");

/** The speed every lab prints at (`monitor_speed`), and the chip's bootloader too. */
export const BOARD_BAUD = 115_200;

/** How long the reset line stays down. */
const RESET_MS = 100;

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

let known: SerialPort | undefined;

/** Call once an ESP32-S3 has answered on `port`: from then on nobody has to pick it again. */
export function rememberBoard(port: SerialPort): void {
  known = port;
}

/**
 * The board's port: the one already known while it is plugged in, else the reader's choice.
 * Undefined when they close the list. Call it first in a click handler: the browser only shows
 * its list for a user's action.
 */
export async function chooseBoardPort(serial: Serial): Promise<SerialPort | undefined> {
  if (known?.connected) return known;
  try {
    return await serial.requestPort({
      filters: BOARD_USB_VENDORS.map((usbVendorId) => ({ usbVendorId })),
    });
  } catch (error) {
    // Closing the list is a change of mind, not a failure.
    if (!(error instanceof Error && error.name === "NotFoundError"))
      log.warn("port not granted", errorData(error));
    return undefined;
  }
}

/**
 * Restarts the board into its program. RTS alone holds the chip's reset line down; with DTR on as
 * well nothing happens, and DTR alone would leave it waiting in its bootloader. DTR is sent again
 * after each change of RTS because Windows' USB serial driver does not send RTS on its own.
 */
export async function restartBoard(port: Pick<SerialPort, "setSignals">): Promise<void> {
  const reset = async (down: boolean) => {
    await port.setSignals({ requestToSend: down });
    await port.setSignals({ dataTerminalReady: false });
  };
  await port.setSignals({ dataTerminalReady: false });
  await reset(true);
  await new Promise((resolve) => setTimeout(resolve, RESET_MS));
  await reset(false);
}
