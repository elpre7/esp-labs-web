import { useId } from "react";
import { useTranslation } from "react-i18next";
import { RichText } from "@/ui/RichText";
import styles from "./InstallPanel.module.css";
import { boardSerial, useInstall } from "./use-install";

/**
 * "Install on the board": writes the lab to a real ESP32-S3 on the USB cable, from the browser.
 * Where the browser cannot open a serial port (phones, Safari, Firefox) it says what can.
 */
export function InstallPanel({ env }: { env: string }) {
  const { t } = useTranslation("lesson");
  const { state, busy, install } = useInstall(env);
  const hintId = useId();
  const serial = boardSerial();

  if (!serial) {
    return (
      <p className={styles.elsewhere}>{t("install.elsewhere")}</p>
    );
  }

  return (
    <div className={styles.panel}>
      <button
        type="button"
        className={styles.go}
        disabled={busy}
        aria-describedby={hintId}
        onClick={() => void install(serial)}
      >
        {t(state.step === "done" || state.step === "failed" ? "install.again" : "install.button")}
      </button>
      <p id={hintId} className={styles.hint}>
        <RichText text={t(busy ? "install.keep" : "install.hint")} />
      </p>
      {state.step === "writing" ? (
        <progress className={styles.bar} value={state.share} aria-label={t("install.writing")} />
      ) : null}
      <p className={styles.status} data-step={state.step} role="status">
        {state.step === "preparing" ? t("install.preparing") : null}
        {state.step === "writing" ? t("install.writing") : null}
        {state.step === "done" ? <RichText text={t("install.done")} /> : null}
        {state.step === "failed" ? <RichText text={t(`install.problem.${state.problem}`)} /> : null}
      </p>
    </div>
  );
}
