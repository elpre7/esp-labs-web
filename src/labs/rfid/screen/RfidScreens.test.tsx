import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { r3 } from "@/content/lessons/rfid/r3";
import { resolveLesson } from "@/domain/lesson";
import { i18n } from "@/i18n/i18n";
import es from "@/locales/es/labs-rfid.json";
import { RfidScreens } from "./RfidScreens";

// The English catalogue arrives when the test says so, after the Spanish one.
const english = vi.hoisted(() => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  return { arrive, arrived };
});
vi.mock("@/locales/en/labs-rfid.json", async (importOriginal) => {
  await english.arrived;
  return importOriginal();
});

beforeAll(async () => {
  // Never on screen, so the canvas (missing in jsdom) is never drawn.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  await i18n.changeLanguage("es");
});
afterAll(async () => {
  vi.unstubAllGlobals();
  english.arrive();
  await i18n.changeLanguage("en");
});

it("waits for the English catalogue when the translation lands first", async () => {
  const lesson = resolveLesson(r3);
  const slot = (key: string) => (
    <Suspense fallback="loading">
      <RfidScreens key={key} lesson={lesson} panel={lesson.panels[1]} />
    </Suspense>
  );
  const { rerender } = render(slot("R2"));
  await vi.waitFor(() => expect(i18n.hasResourceBundle("es", "labs-rfid")).toBe(true));
  expect(i18n.hasResourceBundle("en", "labs-rfid")).toBe(false);

  // The reader moves to the next lesson: a fresh widget renders with only Spanish loaded.
  rerender(slot("R3"));
  expect(screen.getByText("loading")).toBeTruthy();

  await act(async () => english.arrive());
  expect(await screen.findByText(es.screens.card.when)).toBeTruthy();
});
