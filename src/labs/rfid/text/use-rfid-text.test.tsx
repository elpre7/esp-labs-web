import { act, render, screen } from "@testing-library/react";
import i18next, { type BackendModule } from "i18next";
import { Suspense } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it } from "vitest";
import english from "@/locales/en/labs-rfid.json";
import spanish from "@/locales/es/labs-rfid.json";
import { overEnglish } from "./over-english";
import { TREE, useRfidText } from "./use-rfid-text";

function Panel() {
  const { t, en } = useRfidText();
  return <p>{overEnglish(en("screens", TREE), t("screens", TREE)).chip.when}</p>;
}

/** A Spanish reader's panel; `finishEnglish` ends the download of the English catalogue. */
async function renderInSpanish() {
  let finishEnglish: (error: Error | null) => void = () => {};
  const backend: BackendModule = {
    type: "backend",
    init() {},
    read(language, _namespace, callback) {
      if (language === "es") callback(null, spanish);
      else finishEnglish = (error) => callback(error, error ? null : english);
    },
  };
  const i18n = i18next.createInstance();
  await i18n
    .use(backend)
    .use(initReactI18next)
    .init({ lng: "es", fallbackLng: "en", ns: [], partialBundledLanguages: true });
  void i18n.loadNamespaces("labs-rfid");
  await act(async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <Suspense fallback="loading">
          <Panel />
        </Suspense>
      </I18nextProvider>,
    );
  });
  return (error: Error | null) => act(async () => finishEnglish(error));
}

describe("useRfidText", () => {
  it("waits for English when the reader's language arrives first", async () => {
    const finishEnglish = await renderInSpanish();
    expect(screen.getByText("loading")).toBeDefined();
    await finishEnglish(null);
    expect(screen.getByText(spanish.screens.chip.when)).toBeDefined();
  });

  it("shows the translation alone when English cannot be downloaded", async () => {
    const finishEnglish = await renderInSpanish();
    await finishEnglish(new Error("offline"));
    expect(screen.getByText(spanish.screens.chip.when)).toBeDefined();
  });
});
