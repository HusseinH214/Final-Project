// Light / dark mode, with a toggle button in the top-right corner of every page.
// Load this in <head> (not at the end of <body>) so the saved theme applies before
// the page is drawn, with no white flash in dark mode.
//
// The button shows a sun in light mode and a moon in dark mode.
// The choice is remembered in this browser. Light is the default.

(function () {
  const THEME_KEY = "qa.theme";
  const root = document.documentElement;

  const ICONS = {
    sun:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/>' +
      '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>',
  };

  function savedTheme() {
    try {
      return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    } catch {
      return "light";  // storage blocked: just use light
    }
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const button = document.getElementById("theme-toggle");
    if (!button) return;
    const dark = theme === "dark";
    button.innerHTML = dark ? ICONS.moon : ICONS.sun;
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Dark mode on. Switch to light mode" : "Light mode on. Switch to dark mode");
    button.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }

  // Apply right away, before the page body is drawn.
  applyTheme(savedTheme());

  function addButton() {
    const button = document.createElement("button");
    button.id = "theme-toggle";
    button.type = "button";
    button.className = "theme-toggle";
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Storage blocked: the switch still works for this page.
      }
      applyTheme(next);
    });
    document.body.append(button);
    applyTheme(root.dataset.theme);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addButton);
  } else {
    addButton();
  }

  // Keep other open tabs in step when the theme is changed in one of them.
  window.addEventListener("storage", (e) => {
    if (e.key === THEME_KEY) applyTheme(e.newValue === "dark" ? "dark" : "light");
  });
})();
