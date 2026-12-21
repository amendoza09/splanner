import { useState } from "react";
import { clearWeatherLocation, getWeatherPlace, setWeatherZip } from "../api";

const WeatherLocation = () => {
  const [place, setPlace] = useState(getWeatherPlace);
  const [zip, setZip] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    if (!/^\d{5}$/.test(zip)) {
      setError("Enter a 5-digit US ZIP code");
      return;
    }
    try {
      setSaving(true);
      setPlace(await setWeatherZip(zip));
      setZip("");
    } catch (err) {
      setError(err.response?.status === 404 ? "No place found for that ZIP code" : "Could not look up that ZIP code. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = () => {
    clearWeatherLocation();
    setPlace(null);
    setError(null);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-gray-50 rounded-xl px-4 py-3 flex flex-col gap-2">
      <label htmlFor="weather-zip" className="text-xs text-gray-400">Weather location</label>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>{place || "This device's location"}</span>
        {place && (
          <button type="button" onClick={handleClear} className="text-gray-500 underline">Clear</button>
        )}
      </div>
      <div className="flex gap-2">
        <input
          id="weather-zip"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          placeholder="US ZIP code"
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 bg-white"
        />
        <button
          type="submit"
          disabled={saving || !zip}
          className="px-5 rounded-lg bg-gray-900 text-white text-sm font-semibold disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </form>
  );
};

export default WeatherLocation;
