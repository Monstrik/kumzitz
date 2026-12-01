import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const script = await readFile(new URL("../public/js/theme.js", import.meta.url), "utf8");

function setup(saved, blocked = false) {
  const root = { dataset: {} };
  const button = {
    hidden: true,
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(event, listener) {
      assert.equal(event, "click");
      this.click = listener;
    }
  };
  const warnings = [];
  const storage = new Map(saved ? [["kumzitz.theme", saved]] : []);
  vm.runInNewContext(script, {
    document: {
      documentElement: root,
      querySelector: selector => selector === "#theme" ? button : null
    },
    localStorage: {
      getItem(key) {
        if (blocked) throw new Error("Storage blocked");
        return storage.get(key);
      },
      setItem(key, value) {
        if (blocked) throw new Error("Storage blocked");
        storage.set(key, value);
      }
    },
    console: { warn: (...args) => warnings.push(args) }
  });
  return { root, button, storage, warnings };
}

test("theme defaults to dark and can switch between light and dark", () => {
  const { root, button, storage } = setup();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(button.hidden, false);
  assert.equal(button.attributes.title, "Switch to light theme");
  for (const theme of ["light", "dark"]) {
    button.click();
    assert.equal(root.dataset.theme, theme);
    assert.equal(storage.get("kumzitz.theme"), theme);
    assert.equal(button.attributes["aria-pressed"], String(theme === "light"));
    assert.equal(button.attributes.title, theme === "light" ? "Switch to dark theme" : "Switch to light theme");
    assert.equal(button.attributes["aria-label"], "Light theme");
  }
});

test("restores a saved theme and ignores invalid saved values", () => {
  assert.equal(setup("light").root.dataset.theme, "light");
  assert.equal(setup("invalid").root.dataset.theme, "dark");
});

test("theme switch still works when browser storage is blocked", () => {
  const { root, button, warnings } = setup(undefined, true);
  assert.equal(root.dataset.theme, "dark");
  button.click();
  assert.equal(root.dataset.theme, "light");
  assert.equal(warnings.length, 2);
});
