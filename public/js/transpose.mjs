const sharpNotes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNotes = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const naturalNotes = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const chordPattern = /^([A-G])([#b♯♭]?)((?:(?:maj|min|dim|aug|sus|add|omit|no|m|M)|\d+|[#b♯♭]\d+|[+°ø-]|\([#b♯♭]?\d+(?:,[#b♯♭]?\d+)*\))*)(?:\/([A-G])([#b♯♭]?))?$/;
const separatorPattern = /^(\s+|[|:[\]])$/;

function transposeNote(note, accidental, semitones) {
  const adjustment = accidental === "#" || accidental === "♯" ? 1
    : accidental === "b" || accidental === "♭" ? -1 : 0;
  const notes = accidental === "b" || accidental === "♭" ? flatNotes : sharpNotes;
  return notes[((naturalNotes[note] + adjustment + semitones) % 12 + 12) % 12];
}

function transposeChordLine(line, semitones) {
  const tokens = line.split(/(\s+|[|:[\]])/);
  const chords = tokens.filter(token => token && !separatorPattern.test(token));
  if (!chords.length || !chords.every(chord => chordPattern.test(chord))) {
    return line;
  }

  return tokens.map(token => {
    const match = token.match(chordPattern);
    if (!match) return token;
    const [, root, accidental, suffix, bass, bassAccidental] = match;
    const transposed = transposeNote(root, accidental, semitones) + suffix;
    return bass ? `${transposed}/${transposeNote(bass, bassAccidental, semitones)}` : transposed;
  }).join("");
}

export function transposeSong(text, semitones) {
  if (semitones % 12 === 0) return text;

  return text.split("\n").map(line => {
    // Chord-only lines and bracketed chords avoid interpreting lyric words as notes.
    const transposed = transposeChordLine(line, semitones);
    if (transposed !== line) return transposed;
    return line.replace(/\[([^\]\r\n]+)\]/g, (_, chords) =>
      `[${transposeChordLine(chords, semitones)}]`);
  }).join("\n");
}
