import { useState } from "react";
import { getDisplayApi, useDisplay } from "../utils/useDisplay";

const SLEEP_OPTIONS = [
  { minutes: 0, label: "Never" },
  { minutes: 1, label: "1 min" },
  { minutes: 5, label: "5 min" },
  { minutes: 15, label: "15 min" },
  { minutes: 30, label: "30 min" },
];

// Desktop app only, and saved on this device rather than with the group.
const DisplaySettings = () => {
  const display = useDisplay();
  // Held locally so the thumb follows the finger without waiting on the app.
  const [brightness, setBrightness] = useState(display?.brightness ?? 100);

  if (!display) return null;

  const handleBrightness = (e) => {
    const value = Number(e.target.value);
    setBrightness(value);
    getDisplayApi().setBrightness(value);
  };

  return (
    <div className="bg-gray-50 rounded-xl px-4 py-3 flex flex-col gap-2">
      <p className="text-xs text-gray-400">Display (this device only)</p>
      <label className="flex items-center gap-3 text-sm font-medium text-gray-600">
        <span className="w-20 flex-shrink-0">Brightness</span>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={brightness}
          onChange={handleBrightness}
          className="flex-1 min-w-0 h-11"
          style={{ accentColor: "var(--red)" }}
        />
        <span className="w-10 text-right tabular-nums">{brightness}%</span>
      </label>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-20 flex-shrink-0 text-sm font-medium text-gray-600">Sleep after</span>
        <div className="flex flex-1 gap-1" role="group" aria-label="Sleep after">
          {SLEEP_OPTIONS.map(({ minutes, label }) => {
            const selected = display.sleepMinutes === minutes;
            return (
              <button
                key={minutes}
                aria-pressed={selected}
                onClick={() => getDisplayApi().setSleepMinutes(minutes)}
                className={`flex-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                  selected ? "text-white" : "bg-white border border-gray-200 text-gray-600"
                }`}
                style={selected ? { backgroundColor: "var(--red)" } : undefined}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      {display.sleepMinutes > 0 && (
        <p className="text-xs text-gray-400">Tap the screen to wake it.</p>
      )}
    </div>
  );
};

export default DisplaySettings;
