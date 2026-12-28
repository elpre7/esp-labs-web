import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/Button";
import { Terminal } from "@/ui/terminal/Terminal";
import styles from "./MonitorPanel.module.css";
import type { useMonitor } from "./use-monitor";

interface MonitorPanelProps {
  monitor: ReturnType<typeof useMonitor>;
  /** While a lab is being written the port is taken. */
  disabled: boolean;
  onOpen: () => void;
}

/** The serial monitor of the reader's own board: what it prints, and a line to type to it. */
export function MonitorPanel({ monitor, disabled, onOpen }: MonitorPanelProps) {
  const { t } = useTranslation("lesson");
  const hintId = useId();
  const { state, lines, close, send, restart } = monitor;
  const open = state.step === "open";
  const lost = state.step === "failed" && state.problem === "lost";
  return (
    <>
      <Button
        className={styles.toggle}
        disabled={disabled || state.step === "opening"}
        aria-describedby={hintId}
        onClick={open ? () => void close() : onOpen}
      >
        {t(open ? "monitor.close" : "monitor.open")}
      </Button>
      <p id={hintId} className={styles.hint}>
        {t("monitor.hint")}
      </p>
      {/* After losing the board its last words stay on screen, without the input line. */}
      {open || lost ? (
        <div className={styles.live}>
          <Terminal
            log={lines}
            title={t("monitor.title")}
            label={t("monitor.label")}
            onCommand={open ? send : undefined}
          />
          {open ? <Button onClick={restart}>{t("monitor.restart")}</Button> : null}
        </div>
      ) : null}
      <p className={styles.problem} role="status">
        {lost ? t("monitor.lost") : null}
        {state.step === "failed" && state.problem === "busy" ? t("install.problem.busy") : null}
      </p>
    </>
  );
}
