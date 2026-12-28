import { useId } from "react";
import { useTranslation } from "react-i18next";
import { RichText } from "@/ui/RichText";
import type { InstallState } from "./install-state";
import styles from "./InstallPanel.module.css";

interface InstallPanelProps {
  state: InstallState;
  busy: boolean;
  onInstall: () => void;
}

/** "Install on the board": the button, what it needs, and how it is going. */
export function InstallPanel({ state, busy, onInstall }: InstallPanelProps) {
  const { t } = useTranslation("lesson");
  const hintId = useId();
  return (
    <>
      <button
        type="button"
        className={styles.go}
        disabled={busy}
        aria-describedby={hintId}
        onClick={onInstall}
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
    </>
  );
}
