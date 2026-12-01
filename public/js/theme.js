const themeButton = document.querySelector("#theme");

function applyTheme(theme) {
  const selected = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selected;
  themeButton.setAttribute("aria-label", "Light theme");
  themeButton.setAttribute("aria-pressed", String(selected === "light"));
  themeButton.setAttribute("title", selected === "dark" ? "Switch to light theme" : "Switch to dark theme");
}

try {
  applyTheme(localStorage.getItem("kumzitz.theme"));
} catch (error) {
  console.warn("Unable to read the saved theme.", error);
  applyTheme("dark");
}

themeButton.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  try {
    localStorage.setItem("kumzitz.theme", document.documentElement.dataset.theme);
  } catch (error) {
    console.warn("Unable to save the selected theme.", error);
  }
});

themeButton.hidden = false;
