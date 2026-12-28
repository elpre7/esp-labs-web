import { useTranslation } from "react-i18next";
import { SOURCE_LOCALE } from "@/i18n/locales";

/** Option for reading a whole catalogue subtree. */
export const TREE = { returnObjects: true } as const;

const ENGLISH = { lng: SOURCE_LOCALE } as const;

/**
 * The labs-rfid `t`, and `en`: the same lookup in English. Lists read whole with TREE (flow
 * steps, screen callouts) go through overEnglish(en(key, TREE), t(key, TREE)), so a partial
 * translation never leaves a hole.
 *
 * Each catalogue is its own download, and `t` is ready as soon as the reader's language is in:
 * `en` has to wait (suspend) for English itself. If English could not be downloaded, the
 * translation stands alone.
 */
export function useRfidText() {
  const { t, i18n } = useTranslation("labs-rfid");
  const { t: en } = useTranslation("labs-rfid", ENGLISH);
  return { t, en: i18n.hasResourceBundle(SOURCE_LOCALE, "labs-rfid") ? en : t };
}
