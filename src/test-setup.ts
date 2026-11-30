// Node 25+ defines its own localStorage global, which hides jsdom's.
// Use jsdom's so tests behave the same on every Node version.
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom;
if (dom && typeof globalThis.localStorage?.clear !== "function") {
    Object.defineProperty(globalThis, "localStorage", {
        value: dom.window.localStorage,
        configurable: true,
    });
}
