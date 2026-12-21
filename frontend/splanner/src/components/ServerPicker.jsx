import { useState } from "react";
import {
  DEFAULT_SERVER_URL,
  clearServerUrl,
  getCustomServerUrl,
  isSplannerServer,
  normalizeServerUrl,
  saveServerUrl,
} from "../server";

const ServerPicker = () => {
  const customUrl = getCustomServerUrl();
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(customUrl || "");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (checking) return;
    setError(null);
    const url = normalizeServerUrl(address);
    if (!url) {
      setError("That doesn't look like a server address");
      return;
    }
    setChecking(true);
    if (await isSplannerServer(url)) {
      saveServerUrl(url);
      window.location.reload();
      return;
    }
    setChecking(false);
    setError(`No Splanner server found at ${url}`);
  };

  const handleUseDefault = () => {
    clearServerUrl();
    window.location.reload();
  };

  if (!open) {
    return (
      <div className="mt-6 flex flex-col items-center text-sm text-gray-500">
        {customUrl && <p className="break-all text-center">Server: {customUrl}</p>}
        <button type="button" onClick={() => setOpen(true)} className="h-11 px-4 font-medium underline">
          {customUrl ? "Change server" : "Use my own server"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 w-full max-w-xs flex flex-col gap-3">
      <label htmlFor="server-address" className="text-sm font-medium text-gray-700">
        Server address
      </label>
      <input
        id="server-address"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="192.168.1.20:8000"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus
        className="w-full h-12 px-4 rounded-xl border border-gray-300 bg-white text-base"
      />
      {error && <p role="alert" className="text-xs text-red-500 break-words">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setOpen(false); setError(null); setAddress(customUrl || ""); }}
          disabled={checking}
          className="flex-1 h-12 rounded-xl bg-white border border-gray-200 text-sm font-medium disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={checking || !address.trim()}
          className="flex-1 h-12 rounded-xl bg-gray-900 text-white text-sm font-semibold disabled:opacity-50"
        >
          {checking ? "Checking…" : "Connect"}
        </button>
      </div>
      {customUrl && DEFAULT_SERVER_URL && (
        <button
          type="button"
          onClick={handleUseDefault}
          disabled={checking}
          className="h-11 text-sm text-gray-500 underline disabled:opacity-50"
        >
          Use the default server
        </button>
      )}
    </form>
  );
};

export default ServerPicker;
