const fs = require("fs");
const path = require("path");

const MIN_BRIGHTNESS = 10;
const MAX_BRIGHTNESS = 100;
const SLEEP_MINUTES = [0, 1, 5, 15, 30]; // 0 = never
const SAVE_DELAY_MS = 500;

const clampBrightness = (percent) =>
  Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, Math.round(percent)));

// Finds a backlight this user may write to. Without one (HDMI, Mac, Windows,
// missing permission) the page dims and blacks itself out instead.
function findBacklight(root) {
  let names;
  try {
    names = fs.readdirSync(root);
  } catch {
    return null;
  }
  for (const name of names) {
    const file = path.join(root, name, "brightness");
    try {
      fs.accessSync(file, fs.constants.W_OK);
      const max = Number(fs.readFileSync(path.join(root, name, "max_brightness"), "utf8"));
      if (max > 0) return { file, max };
    } catch {
      // Not usable; try the next one.
    }
  }
  return null;
}

// Lives in the main process so that sleep survives the nightly page reload.
function createDisplay({ stateFile, backlightRoot = "/sys/class/backlight", onChange = () => {} }) {
  let backlight = findBacklight(backlightRoot);
  let brightness = MAX_BRIGHTNESS;
  let sleepMinutes = 0;
  let asleep = false;
  let saveTimer = null;
  let resumeSleep = false;

  const getState = () => ({ brightness, sleepMinutes, asleep, hardware: Boolean(backlight) });

  const apply = () => {
    if (!backlight) return;
    const raw = asleep ? 0 : Math.max(1, Math.round((backlight.max * brightness) / 100));
    try {
      fs.writeFileSync(backlight.file, String(raw));
    } catch (e) {
      console.error("Backlight write failed, dimming in the page instead:", e.message);
      backlight = null;
    }
  };

  const write = (extra) => {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      fs.writeFileSync(stateFile, JSON.stringify({ brightness, sleepMinutes, ...extra }));
    } catch (e) {
      console.error("Could not save display settings:", e.message);
    }
  };

  // Dragging the slider makes many changes; write to the SD card once.
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, SAVE_DELAY_MS);
  };

  const readBacklight = () => {
    try {
      const raw = Number(fs.readFileSync(backlight.file, "utf8"));
      // 0 means an earlier run was killed while asleep.
      return raw > 0 ? clampBrightness((raw / backlight.max) * 100) : MAX_BRIGHTNESS;
    } catch {
      return MAX_BRIGHTNESS;
    }
  };

  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(stateFile, "utf8")) ?? {};
  } catch {
    // First run, or an unreadable file: use the defaults.
  }
  if (Number.isFinite(saved.brightness)) brightness = clampBrightness(saved.brightness);
  else if (backlight) brightness = readBacklight();
  if (SLEEP_MINUTES.includes(saved.sleepMinutes)) sleepMinutes = saved.sleepMinutes;
  if (saved.resumeAsleep === true) {
    asleep = true;
    write(); // Only for this start.
  }
  apply();

  return {
    getState,
    setBrightness(percent) {
      if (!Number.isFinite(percent)) return;
      brightness = clampBrightness(percent);
      apply();
      save();
      onChange(getState());
    },
    setSleepMinutes(minutes) {
      if (!SLEEP_MINUTES.includes(minutes)) return;
      sleepMinutes = minutes;
      save();
      onChange(getState());
    },
    setAsleep(value) {
      if (asleep === Boolean(value)) return;
      asleep = Boolean(value);
      apply();
      onChange(getState());
    },
    // While on, an app that quits asleep starts asleep again.
    resumeSleepAfterRestart(value) {
      resumeSleep = value;
    },
    // Never leave the screen dark with no app running to wake it.
    shutdown() {
      if (asleep && resumeSleep) write({ resumeAsleep: true });
      else if (saveTimer) write();
      if (asleep) {
        asleep = false;
        apply();
      }
    },
  };
}

module.exports = { createDisplay };
