import { transposeSong } from "./transpose.mjs";

document.querySelectorAll(".song").forEach(song => {
  const text = song.querySelector(".song-text");
  const controls = song.querySelector(".transposition-controls");
  const status = song.querySelector("[data-transposition]");
  const original = text.textContent;
  let semitones = 0;

  controls.querySelectorAll("[data-transpose]").forEach(button => {
    button.addEventListener("click", () => {
      semitones = (semitones + Number(button.dataset.transpose)) % 12;
      text.textContent = transposeSong(original, semitones);
      status.textContent = semitones === 0 ? "Original key"
        : `${semitones > 0 ? "+" : ""}${semitones} semitone${Math.abs(semitones) === 1 ? "" : "s"}`;
    });
  });

  controls.hidden = false;
});
