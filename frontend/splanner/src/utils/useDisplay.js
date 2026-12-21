import { useEffect, useState } from "react";

// Exposed by preload.js; undefined on the website.
export const getDisplayApi = () => window.splannerDisplay;

// The main process owns this state. Returns null on the website.
export function useDisplay() {
  const [state, setState] = useState(() => getDisplayApi()?.getState() ?? null);

  useEffect(() => getDisplayApi()?.onChange(setState), []);

  return state;
}
