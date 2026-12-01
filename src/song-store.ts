import { randomUUID } from "crypto";
import { readFile, rename, unlink, writeFile } from "fs/promises";
import { createClient } from "@supabase/supabase-js";

type SongInput = { title: string; chords: string; video_url: string };
type Song = SongInput & { id: string | number; created_at?: string; [key: string]: unknown };

export class SongNotFoundError extends Error {
    constructor() {
        super("Song not found");
    }
}

export interface SongStore {
    list(): Promise<Song[]>;
    get(id: string): Promise<Song>;
    add(input: SongInput): Promise<void>;
    update(id: string, input: SongInput): Promise<void>;
    delete(id: string): Promise<void>;
}

export function createLocalSongStore(filePath: string): SongStore {
    async function readSongs(): Promise<Song[]> {
        const songs: unknown = JSON.parse(await readFile(filePath, "utf8"));
        if (!Array.isArray(songs) || !songs.every(song =>
            song !== null && typeof song === "object" &&
            (typeof song.id === "number" || typeof song.id === "string") &&
            typeof song.title === "string" && typeof song.chords === "string"
        )) {
            throw new Error(`Invalid songs data in ${filePath}`);
        }
        return songs;
    }

    // Serialize read-modify-write operations so simultaneous requests cannot lose updates.
    let pending: Promise<void> = Promise.resolve();
    function change(update: (songs: Song[]) => void): Promise<void> {
        async function run() {
            const songs = await readSongs();
            update(songs);
            const temporary = `${filePath}.${randomUUID()}.tmp`;
            try {
                await writeFile(temporary, JSON.stringify(songs, null, 2) + "\n", { flag: "wx" });
                await rename(temporary, filePath);
            } finally {
                try {
                    await unlink(temporary);
                } catch (error) {
                    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
                        throw error;
                    }
                }
            }
        }
        pending = pending.then(run, run);
        return pending;
    }

    function find(songs: Song[], id: string): Song {
        const song = songs.find(song => String(song.id) === id);
        if (!song) throw new SongNotFoundError();
        return song;
    }

    return {
        async list() {
            const songs = await readSongs();
            return songs.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
        },
        async get(id) {
            return find(await readSongs(), id);
        },
        add(input) {
            return change(songs => {
                const id = songs.reduce((max, song) =>
                    typeof song.id === "number" ? Math.max(max, song.id) : max, 0) + 1;
                songs.push({ ...input, id, created_at: new Date().toISOString() });
            });
        },
        update(id, input) {
            return change(songs => { Object.assign(find(songs, id), input); });
        },
        delete(id) {
            return change(songs => { songs.splice(songs.indexOf(find(songs, id)), 1); });
        }
    };
}

export function createSupabaseSongStore(): SongStore {
    const { SUPABASE_URL, SUPABASE_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_KEY) {
        throw new Error("SUPABASE_URL and SUPABASE_KEY are required; use pnpm dev:local for local data.");
    }
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
    return {
        async list() {
            const { data, error } = await supabase.from("songs").select("*")
                .order("created_at", { ascending: false });
            if (error) throw error;
            return data;
        },
        async get(id) {
            const { data, error } = await supabase.from("songs").select("*").eq("id", id).single();
            if (error) throw error;
            return data;
        },
        async add(input) {
            const { error } = await supabase.from("songs").insert(input);
            if (error) throw error;
        },
        async update(id, input) {
            const { error } = await supabase.from("songs").update(input).eq("id", id);
            if (error) throw error;
        },
        async delete(id) {
            const { error } = await supabase.from("songs").delete().eq("id", id);
            if (error) throw error;
        }
    };
}
