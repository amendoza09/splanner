import { useEffect, useState } from "react";

const MESSAGES = {
  current: "Up to date",
  checking: "Checking for updates…",
  downloading: "Downloading an update…",
  ready: "Update ready. It installs overnight, or you can do it now.",
  installing: "Installing. Splanner will restart…",
  error: "The last update attempt failed. It will be tried again.",
};

// Only the published Raspberry Pi app updates itself, so this shows nothing on
// the website and in other builds.
const SoftwareUpdate = () => {
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!window.desktopUpdates) return;
    let active = true;
    window.desktopUpdates.getState().then((s) => { if (active) setState(s); });
    const unsubscribe = window.desktopUpdates.onState(setState);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!state) return null;

  const { status, version } = state;

  return (
    <div className="bg-gray-50 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
      <div>
        <p className="text-xs text-gray-400 mb-1">Version {version}</p>
        <p className="text-sm">{MESSAGES[status]}</p>
      </div>
      {status === "ready" && (
        <button onClick={() => window.desktopUpdates.install()} className="px-4 rounded-lg bg-gray-900 text-white text-sm font-semibold flex-shrink-0">
          Update now
        </button>
      )}
      {(status === "current" || status === "error") && (
        <button onClick={() => window.desktopUpdates.check()} className="px-4 text-sm text-gray-500 underline flex-shrink-0">
          Check now
        </button>
      )}
    </div>
  );
};

export default SoftwareUpdate;
