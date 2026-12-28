import { createInstance, type ReadCallback } from "i18next";
import { expect, it } from "vitest";
import { waitForFallback } from "./fallback-ready";

/** A Spanish reader's instance whose "labs-rfid" catalogues arrive when the test answers. */
async function openInSpanish() {
  const answer = new Map<string, ReadCallback>();
  const i18n = waitForFallback(createInstance(), "en");
  await i18n
    .use({
      type: "backend",
      init() {},
      read(language: string, namespace: string, callback: ReadCallback) {
        if (namespace === "common") callback(null, {});
        else answer.set(language, callback);
      },
    })
    .init({ lng: "es", fallbackLng: "en", ns: ["common"], defaultNS: "common" });
  void i18n.loadNamespaces("labs-rfid");
  return { ready: () => i18n.hasLoadedNamespace("labs-rfid"), answer };
}

it("a namespace is ready once its translation and its English are both in", async () => {
  const { ready, answer } = await openInSpanish();
  answer.get("es")?.(null, { hello: "hola" });
  expect(ready()).toBe(false);
  answer.get("en")?.(null, { hello: "hello" });
  expect(ready()).toBe(true);
});

it("an English catalogue that fails to load does not hold the translation back", async () => {
  const { ready, answer } = await openInSpanish();
  answer.get("es")?.(null, { hello: "hola" });
  answer.get("en")?.(new Error("offline"), null);
  expect(ready()).toBe(true);
});
