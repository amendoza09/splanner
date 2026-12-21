import { WEEKDAYS, presetOptions, weekdayOf } from '../utils/recurrence';

const FIELD = "border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400";
const UNIT_OPTIONS = [["daily", "days"], ["weekly", "weeks"], ["monthly", "months"], ["yearly", "years"]];

// `value` is the form state from utils/recurrence; `startKey` is the event's
// date as "yyyy-MM-dd", or "" while none is chosen.
const RepeatPicker = ({ value, onChange, startKey }) => {
  const set = (changes) => onChange({ ...value, ...changes });
  const custom = value.preset === "custom";
  const freq = custom ? value.freq : value.preset;
  const ownDay = startKey ? weekdayOf(startKey) : null;
  const skipsShortMonths = (freq === "monthly" && Number(startKey.slice(8)) > 28)
    || (freq === "yearly" && startKey.slice(5) === "02-29");

  const toggleDay = (day) => set({
    days: value.days.includes(day) ? value.days.filter(d => d !== day) : [...value.days, day],
  });

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor="repeat" className="text-xs text-gray-500 mb-1 block">Repeat</label>
        <select id="repeat" className={`${FIELD} w-full min-h-[44px]`}
          value={value.preset} onChange={e => set({ preset: e.target.value })}>
          {presetOptions(startKey).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>

      {custom && (
        <div className="flex items-center gap-2 text-sm">
          <span>Every</span>
          <input type="number" min="1" max="99" inputMode="numeric" aria-label="Repeat interval"
            className={`${FIELD} w-20 min-h-[44px]`}
            value={value.interval} onChange={e => set({ interval: e.target.value })} />
          <select aria-label="Repeat unit" className={`${FIELD} flex-1 min-h-[44px]`}
            value={value.freq} onChange={e => set({ freq: e.target.value })}>
            {UNIT_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      )}

      {custom && value.freq === "weekly" && (
        <div className="flex gap-1">
          {WEEKDAYS.map((label, day) => {
            const selected = day === ownDay || value.days.includes(day);
            return (
              <button key={label} type="button" aria-pressed={selected}
                // The event's own day is always part of the repeat.
                disabled={day === ownDay}
                onClick={() => toggleDay(day)}
                className={`flex-1 rounded-lg text-xs font-medium ${selected ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-700'}`}
                style={{ minWidth: 0 }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {skipsShortMonths && (
        <p className="text-xs text-gray-500">
          {freq === "yearly" ? "Only appears in leap years." : "Months without this date are skipped."}
        </p>
      )}

      {value.preset !== "none" && (
        <div className="flex items-center gap-2 text-sm">
          <span>Ends</span>
          <select aria-label="Repeat ends" className={`${FIELD} flex-1 min-w-0 min-h-[44px]`}
            value={value.end} onChange={e => set({ end: e.target.value })}>
            <option value="never">Never</option>
            <option value="on">On a date</option>
            <option value="after">After</option>
          </select>
          {value.end === "on" && (
            <input type="date" aria-label="Repeat end date" className={`${FIELD} flex-1 min-w-0`}
              min={startKey} value={value.until} onChange={e => set({ until: e.target.value })} />
          )}
          {value.end === "after" && (
            <>
              <input type="number" min="1" max="365" inputMode="numeric" aria-label="Number of times"
                className={`${FIELD} w-20 min-h-[44px]`}
                value={value.count} onChange={e => set({ count: e.target.value })} />
              <span>times</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default RepeatPicker;
