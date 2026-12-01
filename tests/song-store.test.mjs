import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import storeModule from "../dist/song-store.js";

const { createLocalSongStore, SongNotFoundError } = storeModule;

test("local CRUD persists data, preserves extra columns, and serializes writes", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "kumzitz-test-"));
    const file = path.join(directory, "songs.json");
    const original = {
        id: 4, title: "Original", chords: "Am", video_url: null,
        created_at: "2020-01-01T00:00:00.000Z", origitn_url: "original-url"
    };
    try {
        await writeFile(file, JSON.stringify([original]));
        const store = createLocalSongStore(file);
        assert.deepEqual(await store.list(), [original]);
        assert.deepEqual(await store.get("4"), original);
        await Promise.all(Array.from({ length: 10 }, (_, index) =>
            store.add({ title: `Song ${index}`, chords: "Em", video_url: "" })));
        const saved = JSON.parse(await readFile(file, "utf8"));
        assert.equal(saved.length, 11);
        assert.equal(new Set(saved.map(song => song.id)).size, 11);
        assert.equal((await store.list()).at(-1).id, 4);
        await store.update("4", { title: "Edited", chords: "Dm", video_url: "video" });
        const restarted = createLocalSongStore(file);
        assert.deepEqual(await restarted.get("4"), {
            ...original, title: "Edited", chords: "Dm", video_url: "video"
        });
        await restarted.delete("4");
        await assert.rejects(restarted.get("4"), SongNotFoundError);
        await assert.rejects(restarted.update("missing", {}), SongNotFoundError);
        await assert.rejects(restarted.delete("missing"), SongNotFoundError);
        await restarted.add({ title: "After error", chords: "C", video_url: "" });
        assert.equal((await restarted.list()).length, 11);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("invalid or missing local data is reported without overwriting it", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "kumzitz-test-"));
    const file = path.join(directory, "songs.json");
    const store = createLocalSongStore(file);
    try {
        await assert.rejects(store.list(), /ENOENT/);
        for (const invalid of ["not json", "{}", '[{"id":1}]']) {
            await writeFile(file, invalid);
            await assert.rejects(store.list());
            await assert.rejects(store.add({ title: "New", chords: "Am", video_url: "" }));
            assert.equal(await readFile(file, "utf8"), invalid);
        }
        await writeFile(file, "[]");
        await store.add({ title: "New", chords: "Am", video_url: "" });
        assert.equal((await store.list())[0].id, 1);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
