import axios from "axios";
import { canChangeServer } from "./platform";

const SERVER_KEY = "serverUrl";
const CHECK_TIMEOUT_MS = 8000;

export const DEFAULT_SERVER_URL = process.env.REACT_APP_API_URL;

export const getCustomServerUrl = () =>
  canChangeServer ? localStorage.getItem(SERVER_KEY) : null;

export const getServerUrl = () => getCustomServerUrl() || DEFAULT_SERVER_URL;

// Home servers rarely have HTTPS, so a local address typed without a scheme
// gets http and anything else gets https.
const isLocalHost = (host) =>
  !host.includes(".") || host.endsWith(".local") || /^\d+(\.\d+){3}$/.test(host);

// Turns what someone typed into a server address, or null if it isn't one.
export const normalizeServerUrl = (input) => {
  const text = input.trim();
  if (!text) return null;
  try {
    if (/^[a-z][a-z\d+.-]*:\/\//i.test(text)) {
      const url = new URL(text);
      return /^https?:$/.test(url.protocol) ? url.origin : null;
    }
    const url = new URL(`http://${text}`);
    return isLocalHost(url.hostname) ? url.origin : new URL(`https://${text}`).origin;
  } catch {
    return null;
  }
};

// Looks up a code that can never exist. Only a Splanner server with a working
// database gives this exact answer, and servers of any version support it.
export const isSplannerServer = async (url) => {
  try {
    const res = await axios.get(`${url}/group/-`, {
      timeout: CHECK_TIMEOUT_MS,
      validateStatus: (status) => status === 404,
    });
    return res.data?.detail === "Group not found";
  } catch {
    return false;
  }
};

// The API client and socket read the address once at startup, so both of these
// need a page reload to take effect.
export const saveServerUrl = (url) => localStorage.setItem(SERVER_KEY, url);
export const clearServerUrl = () => localStorage.removeItem(SERVER_KEY);
