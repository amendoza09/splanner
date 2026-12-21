// The website and the desktop/Raspberry Pi app share one build. Every
// difference between them belongs here, so components never check for Electron.
export const isDesktopApp = /Electron/i.test(navigator.userAgent);

// The landing page and the site header. The desktop app skips both and opens
// on the calendar, or on the join screen when no group is saved.
export const showWebsite = !isDesktopApp;

// The desktop app can be pointed at a self-hosted server. The website always
// uses the server it was built for.
export const canChangeServer = isDesktopApp;

// A wall-mounted touchscreen has no keyboard, so the desktop app brings its own.
export const hasOnScreenKeyboard = isDesktopApp;

// Elsewhere the keyboard only opens for a touch. Some Raspberry Pi touchscreens
// report touches as mouse clicks, so on Linux any tap on a text field opens it.
export const keyboardOnAnyTap = isDesktopApp && /Linux/i.test(navigator.userAgent);
