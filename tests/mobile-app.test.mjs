import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import express from "express";
import ejs from "ejs";

test("mobile manifest and correctly sized icons are publicly served", async () => {
  const app = express();
  app.use(express.static("public"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(`${base}/manifest.webmanifest`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /manifest\+json/);
    const manifest = await response.json();
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.id, "/");
    for (const [file, size] of [
      ...manifest.icons.map(icon => [icon.src, Number(icon.sizes.split("x")[0])]),
      ["/icons/apple-touch-icon.png", 180]
    ]) {
      const icon = await fetch(base + file);
      assert.equal(icon.status, 200);
      assert.match(icon.headers.get("content-type"), /image\/png/);
      const png = Buffer.from(await icon.arrayBuffer());
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
    assert.ok(manifest.icons.some(icon => icon.sizes === "192x192"));
    assert.ok(manifest.icons.some(icon => icon.sizes === "512x512"));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("every page includes mobile app metadata without changing form tokens", async () => {
  const song = { id: 1, title: "Test", chords: "Am", video_url: "" };
  for (const page of ["index", "admin", "edit", "login"]) {
    const html = await ejs.renderFile(path.resolve(`views/${page}.ejs`), {
      songs: [song], song, isAdmin: true, csrfToken: "test-token",
      error: null, loginEnabled: true
    });
    assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/);
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
    assert.match(html, /rel="apple-touch-icon".*href="\/icons\/apple-touch-icon.png"/);
    assert.match(html, /name="_csrf" value="test-token"/);
  }
  const manifest = JSON.parse(await readFile("public/manifest.webmanifest", "utf8"));
  assert.equal(manifest.name, "Kumzitz");
});
