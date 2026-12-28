import { useTranslation } from "react-i18next";
import { InstallPanel } from "@/features/install/InstallPanel";
import { useInstall } from "@/features/install/use-install";
import { MonitorPanel } from "@/features/monitor/MonitorPanel";
import { useMonitor } from "@/features/monitor/use-monitor";
import { boardSerial, chooseBoardPort } from "@/lib/board-serial";
import styles from "./RealBoard.module.css";

/**
 * The reader's own board on the USB cable: install the lab on it, then read it and type to it.
 * Where the browser cannot open a serial port (phones, Safari, Firefox) it says what can.
 */
export function RealBoard({ env }: { env: string }) {
  const { t } = useTranslation("lesson");
  const serial = boardSerial();
  return serial ? (
    <BoardOnCable env={env} serial={serial} />
  ) : (
    <p className={styles.elsewhere}>{t("install.elsewhere")}</p>
  );
}

function BoardOnCable({ env, serial }: { env: string; serial: Serial }) {
  const installer = useInstall(env);
  const monitor = useMonitor();

  // Like `pio run -t upload -t monitor`. A port has one user at a time, so the monitor steps aside.
  async function install() {
    const port = await chooseBoardPort(serial);
    if (!port) return;
    await monitor.close();
    if (await installer.install(port)) await monitor.open(port);
  }

  async function openMonitor() {
    const port = await chooseBoardPort(serial);
    if (port) await monitor.open(port);
  }

  return (
    <div className={styles.board}>
      <InstallPanel
        state={installer.state}
        busy={installer.busy}
        onInstall={() => void install()}
      />
      <MonitorPanel monitor={monitor} disabled={installer.busy} onOpen={() => void openMonitor()} />
    </div>
  );
}
