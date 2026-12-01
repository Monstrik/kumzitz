import dotenv from "dotenv";
import express, { ErrorRequestHandler } from "express";
import path from "path";
import { createLocalSongStore, createSupabaseSongStore, SongNotFoundError } from "./song-store";

dotenv.config();

const local = process.env.DATA_SOURCE === "local";
if (process.env.DATA_SOURCE && !["local", "supabase"].includes(process.env.DATA_SOURCE)) {
    throw new Error("DATA_SOURCE must be local or supabase");
}
const songs = local
    ? createLocalSongStore(path.resolve(__dirname, "../src/data/songs.json"))
    : createSupabaseSongStore();

const app = express();
const PORT = 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.use(express.static(path.join(__dirname, '../public')));

app.use(express.urlencoded({ extended: true }));


app.get("/", async (req, res) => {

    res.render('index', { songs: await songs.list() });
});

app.get("/admin", (req, res) => {
    res.render('admin');
});

app.post("/add-song", async (req, res) => {

    const { title, chords, video_url } = req.body;

    await songs.add({ title, chords, video_url });

    res.redirect("/");
});

app.get("/edit/:id", async (req, res) => {
    const { id } = req.params;
    res.render('edit', { song: await songs.get(id) });
});

app.post("/edit/:id", async (req, res) => {
    const { id } = req.params;
    const { title, chords, video_url } = req.body;

    await songs.update(id, { title, chords, video_url });

    res.redirect("/");
});

app.post("/delete/:id", async (req, res) => {
    const { id } = req.params;

    await songs.delete(id);

    res.redirect("/");
});

const handleError: ErrorRequestHandler = (error, req, res, next) => {
    if (error instanceof SongNotFoundError) {
        res.status(404).send(error.message);
        return;
    }
    console.error(error);
    res.status(500).send("Unable to process songs. Check the server logs.");
};
app.use(handleError);

app.listen(PORT, () => {
    console.log(`Running on http://localhost:${PORT}`);
    console.log(`Song storage: ${local ? "src/data/songs.json" : "Supabase"}`);
});