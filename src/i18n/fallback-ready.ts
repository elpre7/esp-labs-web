import type { i18n } from "i18next";

/**
 * Makes `instance` report a namespace as loaded only once its `fallback` language has settled too.
 * i18next itself is satisfied with the language on screen, so when a translation lands before the
 * English catalogue, useTranslation stops suspending and whatever needs English finds nothing: raw
 * keys, or undefined subtrees. A fallback that failed to load counts as settled, so readers of a
 * translated page are never left waiting for it.
 */
export function waitForFallback(instance: i18n, fallback: string): i18n {
  const hasLoaded = instance.hasLoadedNamespace;
  instance.hasLoadedNamespace = (ns, options) =>
    hasLoaded(ns, options) && hasLoaded(ns, { ...options, lng: fallback });
  return instance;
}
