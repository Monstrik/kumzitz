import assert from "node:assert/strict";
import test from "node:test";
import { transposeSong } from "../public/js/transpose.mjs";

test("transposes minor chords from Am to Em", () => {
  assert.equal(transposeSong("Am Dm E7", -5), "Em Am B7");
  assert.equal(transposeSong("Am", 7), "Em");
});

test("transposes up and down across octave boundaries", () => {
  assert.equal(transposeSong("B C F E", 1), "C C# F# F");
  assert.equal(transposeSong("C F", -1), "B E");
});

test("supports accidentals, slash bass notes, and chord suffixes", () => {
  assert.equal(
    transposeSong("Bbmaj7 F#m7 C/G Bdim7 Esus4 Aadd9 C7(b9,#11)", 2),
    "Cmaj7 G#m7 D/A C#dim7 F#sus4 Badd9 D7(b9,#11)"
  );
  assert.equal(transposeSong("D♭ A♯m G/B", 1), "D Bm G#/C");
});

test("preserves lyrics, whitespace, and chord separators", () => {
  const text = "  Am  | G\tC\r\nA beautiful day\nCome home\n[Am]Hello [C/G]world\n";
  assert.equal(
    transposeSong(text, 2),
    "  Bm  | A\tD\r\nA beautiful day\nCome home\n[Bm]Hello [D/A]world\n"
  );
});

test("preserves the original spelling at zero and whole-octave offsets", () => {
  const text = "Bb F# D♭\n[Am]Hello";
  for (const offset of [0, 12, -12]) {
    assert.equal(transposeSong(text, offset), text);
  }
  assert.equal(transposeSong("", 1), "");
});

test("buttons transpose each song independently from its original text", async () => {
  function createSong(original) {
    const text = { textContent: original };
    const status = { textContent: "Original key" };
    const buttons = [-1, 1].map(step => ({
      dataset: { transpose: String(step) },
      addEventListener(event, listener) {
        assert.equal(event, "click");
        this.click = listener;
      }
    }));
    const controls = { hidden: true, querySelectorAll: () => buttons };
    return {
      text, status, buttons, controls,
      querySelector: selector => ({
        ".song-text": text,
        ".transposition-controls": controls,
        "[data-transposition]": status
      })[selector]
    };
  }

  const first = createSong("Am C/G");
  const second = createSong("Bb F");
  const previousDocument = globalThis.document;
  globalThis.document = { querySelectorAll: () => [first, second] };
  try {
    await import("../public/js/song-transposition.mjs");
    assert.equal(first.controls.hidden, false);
    assert.equal(second.controls.hidden, false);
    first.buttons[1].click();
    assert.equal(first.text.textContent, "A#m C#/G#");
    assert.equal(first.status.textContent, "+1 semitone");
    assert.equal(second.text.textContent, "Bb F");
    first.buttons[0].click();
    assert.equal(first.text.textContent, "Am C/G");
    assert.equal(first.status.textContent, "Original key");
    second.buttons[0].click();
    assert.equal(second.text.textContent, "A E");
    assert.equal(second.status.textContent, "-1 semitone");
    for (let step = 0; step < 12; step++) first.buttons[1].click();
    assert.equal(first.text.textContent, "Am C/G");
    assert.equal(first.status.textContent, "Original key");
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
