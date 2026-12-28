import type { ESPLoader } from "esptool-js";
import { BOARD_BAUD, restartBoard } from "@/lib/board-serial";
import { createLogger, errorData } from "@/lib/logger";
import type { FlashFile } from "./download";
import { connectProblem, InstallError } from "./problem";

const log = createLogger("install");

const CHIP = "ESP32-S3";
/** The bootloader answers at the labs' own speed; the images then go four times faster. */
const FLASH_BAUD = 460_800;

export interface FlashListener {
  onConnected(): void;
  /** Share of all the images written so far, 0 to 1. */
  onWritten(share: number): void;
}

/**
 * Resets the board into its bootloader, checks the chip and speeds the line up. Writes nothing to
 * the flash. These are the steps of esptool-js's own `main()`, which cannot be used here: on an
 * ESP32-S3 it also reads the chip revision from a register that only the first ESP32 has.
 */
async function connect(loader: ESPLoader, port: SerialPort): Promise<void> {
  try {
    await loader.detectChip();
  } catch (cause) {
    throw new InstallError(connectProblem(cause), { cause });
  }
  const { chip } = loader;
  if (chip.CHIP_NAME !== CHIP) {
    // Let that board go back to its own program.
    await restartBoard(port);
    throw new InstallError("wrongChip");
  }
  // Only logged, and used to pick the helper program on chips that have more than one.
  chip.getChipRevision = () => Promise.resolve(0);
  try {
    await chip.postConnect?.(loader);
    await loader.runStub();
    await loader.changeBaud();
  } catch (cause) {
    throw new InstallError("noAnswer", { cause });
  }
}

async function write(
  loader: ESPLoader,
  files: readonly FlashFile[],
  onWritten: (share: number) => void,
): Promise<void> {
  const total = files.reduce((sum, f) => sum + f.size, 0);
  let before = 0;
  for (const file of files) {
    const done = before;
    await loader.writeFlash({
      fileArray: [{ data: file.data, address: file.address }],
      // The images already carry this board's flash settings, and only their own addresses are
      // erased: a Wi-Fi password saved on the board survives, as with `pio run -t upload`.
      flashMode: "keep",
      flashFreq: "keep",
      flashSize: "keep",
      eraseAll: false,
      compress: true,
      // Compared with what the chip reads back from its flash.
      calculateMD5Hash: () => file.md5,
      reportProgress: (_, sent, size) => onWritten((done + (file.size * sent) / size) / total),
    });
    before += file.size;
  }
}

/** Writes a lab to the board on `port`, checks it, and restarts the board into it. */
export async function flash(
  port: SerialPort,
  files: readonly FlashFile[],
  { onConnected, onWritten }: FlashListener,
): Promise<void> {
  // The flasher only downloads when someone installs a lab.
  const { ESPLoader, Transport } = await import("esptool-js");
  const transport = new Transport(port);
  const loader = new ESPLoader({
    transport,
    baudrate: FLASH_BAUD,
    romBaudrate: BOARD_BAUD,
    terminal: { clean: () => {}, write: () => {}, writeLine: (line) => log.debug(line.trim()) },
  });
  try {
    await connect(loader, port);
    onConnected();
    try {
      await write(loader, files, onWritten);
      // esptool-js's own "hard_reset" only releases the reset line, which nobody has pulled down.
      await restartBoard(port);
    } catch (cause) {
      throw new InstallError("lost", { cause });
    }
  } finally {
    // Free the port for the serial monitor, whatever happened.
    await transport.disconnect().catch((error: unknown) =>
      log.debug("port was already closed", errorData(error)),
    );
  }
}
