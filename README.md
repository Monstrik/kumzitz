# Kumzitz

An Express songbook with chords, videos, and per-song transposition controls.

## Run with local data

```sh
pnpm dev:local
```

Open http://localhost:3000. Songs are read from `src/data/songs.json`.
Adding, editing, and deleting songs saves changes to that file, including across
restarts. No Supabase credentials or connection are needed. Local changes do not
sync to Supabase.

## Run with Supabase

Set `SUPABASE_URL` and `SUPABASE_KEY` in `.env`, then run `pnpm dev`.
Supabase remains the default storage. You can also set `DATA_SOURCE=local` in
`.env` to make the default command use the local file.

For a compiled server, run `pnpm build`, then
`DATA_SOURCE=local node dist/server.js` (or omit `DATA_SOURCE` for Supabase).
The compiled server uses the same `src/data/songs.json`; keep it alongside the
project's `views` and `public` directories.

Use chords on their own lines (`Am G C`) or in brackets within lyrics
(`[Am]Hello`) for transposition. Transposition does not modify saved songs.
