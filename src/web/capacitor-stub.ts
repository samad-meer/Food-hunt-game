// Artifact build only: no native platform in a browser.
export const Capacitor = { isNativePlatform: () => false };
export const App = { addListener: () => Promise.resolve(), exitApp: () => Promise.resolve() };
