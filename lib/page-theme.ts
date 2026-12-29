// The root layout also embeds this self-contained function before first paint.
export function applyPageTheme(pathname: string) {
  const portfolio = pathname === "/content" || pathname === "/content/";
  const key = portfolio ? "ws-content-theme" : "ws-theme";
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  let theme = portfolio || systemDark ? "dark" : "light";
  try {
    const preference = localStorage.getItem(key);
    if (preference === "light" || preference === "dark") theme = preference;
  } catch {
    // The page default also works when storage is unavailable.
  }
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-theme-key", key);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
}
