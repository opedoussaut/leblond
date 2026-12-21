"use client";

import { useEffect, useRef, useState } from "react";

type WakeStatus = "pending" | "active" | "unavailable";

/** Fullscreen is progressive enhancement: the same player also works as a viewport overlay. */
export function useTrainingFocus() {
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(false);
  const [wakeStatus, setWakeStatus] = useState<WakeStatus>("pending");
  const requested = useRef(false);
  const wasNative = useRef(false);
  const generation = useRef(0);

  function exit() {
    requested.current = false;
    wasNative.current = false;
    generation.current++;
    setActive(false);
    if (document.fullscreenElement === containerRef.current) {
      void document.exitFullscreen().catch(() => {});
    }
    toggleRef.current?.focus({ preventScroll: true });
  }

  function enter() {
    const element = containerRef.current;
    requested.current = true;
    const attempt = ++generation.current;
    setWakeStatus("pending");
    setActive(true);
    // Must run in the click handler, before transient user activation expires.
    if (!element?.requestFullscreen || document.fullscreenElement) return;
    try {
      void element.requestFullscreen().then(() => {
        if (generation.current !== attempt && !requested.current && document.fullscreenElement === element) {
          void document.exitFullscreen().catch(() => {});
        }
      }).catch(() => { /* Keep the viewport overlay when fullscreen is denied. */ });
    } catch { /* Older browsers can throw synchronously. */ }
  }

  useEffect(() => {
    const element = containerRef.current;
    function change() {
      if (document.fullscreenElement === element && element) {
        if (requested.current) wasNative.current = true;
        else void document.exitFullscreen().catch(() => {});
      } else if (wasNative.current) {
        // Escape or the browser's own fullscreen exit.
        wasNative.current = false;
        requested.current = false;
        generation.current++;
        setActive(false);
        toggleRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      requested.current = false;
      wasNative.current = false;
      generation.current++;
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const element = containerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    toggleRef.current?.focus({ preventScroll: true });
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape" && document.fullscreenElement !== element) {
        event.preventDefault();
        requested.current = false;
        generation.current++;
        setActive(false);
        toggleRef.current?.focus({ preventScroll: true });
      }
      if (event.key !== "Tab" || !element) return;
      const focusable = Array.from(element.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      )).filter((node) => node.getClientRects().length > 0 && !node.closest("[inert]"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (!element.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", keydown);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let pending = false;
    let sentinel: WakeLockSentinel | null = null;
    const released = () => {
      sentinel = null;
      if (!stopped) setWakeStatus(document.visibilityState === "visible" ? "unavailable" : "pending");
    };
    async function acquire() {
      if (stopped || pending || document.visibilityState !== "visible") return;
      if (sentinel && !sentinel.released) { setWakeStatus("active"); return; }
      if (!navigator.wakeLock) { setWakeStatus("unavailable"); return; }
      pending = true;
      setWakeStatus("pending");
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped || document.visibilityState !== "visible") {
          await next.release().catch(() => {});
          return;
        }
        if (next.released) { setWakeStatus("unavailable"); return; }
        sentinel = next;
        next.addEventListener("release", released, { once: true });
        setWakeStatus("active");
      } catch {
        if (!stopped) setWakeStatus("unavailable");
      } finally {
        pending = false;
      }
    }
    const visibility = () => {
      if (document.visibilityState === "visible") void acquire();
      else setWakeStatus("pending");
    };
    const timer = window.setTimeout(() => { void acquire(); }, 0);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      if (sentinel) {
        sentinel.removeEventListener("release", released);
        void sentinel.release().catch(() => {});
      }
    };
  }, [active]);

  return { containerRef, toggleRef, active, wakeStatus, enter, exit };
}
