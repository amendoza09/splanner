import { useEffect, useRef, useState } from "react";
import { getDisplayApi, useDisplay } from "../utils/useDisplay";

// `input` covers on-screen keyboards that don't send key events.
const ACTIVITY_EVENTS = ["pointerdown", "touchmove", "wheel", "keydown", "input"];

// A touch sends its click shortly after the finger lifts, so the layer stays up
// a little longer to keep the wake-up tap from pressing what's underneath.
const SHIELD_MS = 400;

const SleepScreen = () => {
  const display = useDisplay();
  const [shield, setShield] = useState(false);
  const shieldTimer = useRef(null);
  const asleep = display?.asleep ?? false;
  const sleepMinutes = display?.sleepMinutes ?? 0;

  useEffect(() => {
    if (asleep || !sleepMinutes) return;
    const limit = sleepMinutes * 60 * 1000;
    // performance.now() ignores clock changes; a Pi's clock can jump after boot.
    let lastActivity = performance.now();
    let timer;
    const check = () => {
      const remaining = lastActivity + limit - performance.now();
      if (remaining <= 0) getDisplayApi().setAsleep(true);
      else timer = setTimeout(check, remaining);
    };
    check();

    const markActive = () => { lastActivity = performance.now(); };
    const options = { capture: true, passive: true };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, markActive, options));
    return () => {
      clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, markActive, options));
    };
  }, [asleep, sleepMinutes]);

  // The wake-up key shouldn't type into a form that was left open.
  useEffect(() => {
    if (!asleep) return;
    const onKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      getDisplayApi().setAsleep(false);
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [asleep]);

  useEffect(() => () => clearTimeout(shieldTimer.current), []);

  if (!display) return null;

  const wake = () => {
    clearTimeout(shieldTimer.current);
    setShield(true);
    getDisplayApi().setAsleep(false);
  };

  const release = () => {
    clearTimeout(shieldTimer.current);
    shieldTimer.current = setTimeout(() => setShield(false), SHIELD_MS);
  };

  return (
    <>
      {!display.hardware && display.brightness < 100 && (
        <div
          data-testid="dim-layer"
          className="fixed inset-0 bg-black pointer-events-none z-[90]"
          style={{ opacity: 1 - display.brightness / 100 }}
        />
      )}
      {(asleep || shield) && (
        <div
          data-testid="sleep-layer"
          className={`fixed inset-0 z-[100] ${asleep ? "bg-black cursor-none" : ""}`}
          style={{ touchAction: "none" }}
          onPointerDown={wake}
          onPointerUp={release}
          onPointerCancel={release}
        />
      )}
    </>
  );
};

export default SleepScreen;
