const themeButton = document.querySelector("#theme");

function applyTheme(theme) {
  const selected = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selected;
  themeButton.textContent = selected === "dark" ? "Light theme" : "Dark theme";
  themeButton.setAttribute("aria-label", "Light theme");
  themeButton.setAttribute("aria-pressed", String(selected === "light"));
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
