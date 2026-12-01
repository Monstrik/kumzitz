import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, copyFile, symlink, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import express from "express";
import authModule from "../dist/admin-auth.js";

const require = createRequire(import.meta.url);
const { configureAdminAuth } = authModule;

function browser(server) {
    let cookie = "";
    return async (url, data) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
            redirect: "manual",
            headers: cookie ? { cookie } : {},
            ...(data === undefined ? {} : { method: "POST", body: new URLSearchParams(data) })
        });
        const cookies = new Map(cookie.split("; ").filter(Boolean).map(part => {
            const index = part.indexOf("=");
            return [part.slice(0, index), part.slice(index + 1)];
        }));
        for (const header of response.headers.getSetCookie()) {
            const pair = header.split(";")[0];
            const index = pair.indexOf("=");
            cookies.set(pair.slice(0, index), pair.slice(index + 1));
        }
        cookie = [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
        const text = await response.text();
        return {
            status: response.status, text, headers: response.headers,
            token: text.match(/name="_csrf" value="([^"]+)"/)?.[1],
            cookie
        };
    };
}

async function listen(app) {
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    return server;
}

test("admin login protects every song mutation and controls visibility", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "kumzitz-auth-"));
    const originalListen = express.application.listen;
    const originalEnv = { ...process.env };
    let server;
    try {
        await mkdir(path.join(directory, "dist"));
        await mkdir(path.join(directory, "src/data"), { recursive: true });
        for (const name of ["server.js", "song-store.js", "admin-auth.js"]) {
            await copyFile(path.resolve("dist", name), path.join(directory, "dist", name));
        }
        for (const name of ["node_modules", "views", "public"]) {
            await symlink(path.resolve(name), path.join(directory, name), "dir");
        }
        const file = path.join(directory, "src/data/songs.json");
        const original = [{ id: 1, title: "Test song", chords: "Am", video_url: "" }];
        await writeFile(file, JSON.stringify(original));
        Object.assign(process.env, {
            DATA_SOURCE: "local", ADMIN_PASSWORD: "test-password-only",
            SUPABASE_URL: "", SUPABASE_KEY: "", NODE_ENV: "test"
        });
        express.application.listen = function (port, callback) {
            server = originalListen.call(this, 0, "127.0.0.1", callback);
            return server;
        };
        require(path.join(directory, "dist/server.js"));
        await new Promise(resolve => server.once("listening", resolve));
        express.application.listen = originalListen;

        const guest = browser(server);
        const home = await guest("/");
        assert.equal(home.status, 200);
        assert.match(home.text, /href="\/login"/);
        assert.match(home.text, /data-transpose="1"/);
        assert.doesNotMatch(home.text, /Add Song|>Edit<|>Delete<|>Log out</);
        assert.equal(home.headers.get("cache-control"), "no-store");
        for (const url of ["/admin", "/edit/1"]) {
            const response = await guest(url);
            assert.equal(response.status, 302);
            assert.equal(response.headers.get("location"), "/login");
        }
        for (const url of ["/add-song", "/edit/1", "/delete/1"]) {
            assert.equal((await guest(url, { title: "Forged", chords: "C" })).status, 401);
        }
        assert.deepEqual(JSON.parse(await readFile(file, "utf8")), original);

        const admin = browser(server);
        const login = await admin("/login");
        assert.equal(login.status, 200);
        assert.match(login.headers.get("set-cookie"), /httponly/i);
        assert.match(login.headers.get("set-cookie"), /samesite=strict/i);
        assert.equal((await admin("/login", { password: "test-password-only" })).status, 403);
        const failed = await admin("/login", { password: "wrong", _csrf: login.token });
        assert.equal(failed.status, 401);
        assert.match(failed.text, /Incorrect password/);
        const success = await admin("/login", { password: "test-password-only", _csrf: failed.token });
        assert.equal(success.status, 302);
        assert.notEqual(success.cookie, login.cookie);
        const authenticated = await admin("/");
        assert.match(authenticated.text, /Add Song/);
        assert.match(authenticated.text, />Edit</);
        assert.match(authenticated.text, /class="song-button" href="\/edit\/1"/);
        assert.doesNotMatch(authenticated.text, /action="\/delete\//);
        assert.match(authenticated.text, /Log out/);
        assert.notEqual(authenticated.token, login.token);
        assert.equal((await guest("/")).text.includes("Add Song"), false);
        const _csrf = authenticated.token;
        assert.equal((await admin("/admin")).status, 200);
        const edit = await admin("/edit/1");
        assert.equal(edit.status, 200);
        assert.match(edit.text, /action="\/delete\/1"/);
        assert.match(edit.text, />Delete</);
        assert.match(edit.text, /onclick="return confirm\(/);
        assert.equal(edit.token, _csrf);
        for (const url of ["/add-song", "/edit/1", "/delete/1", "/logout"]) {
            assert.equal((await admin(url, { _csrf: "forged" })).status, 403);
        }
        assert.equal((await admin("/add-song", {
            _csrf, title: "New song", chords: "Em", video_url: ""
        })).status, 302);
        assert.equal(JSON.parse(await readFile(file, "utf8")).length, 2);
        assert.equal((await admin("/edit/1", {
            _csrf, title: "Updated", chords: "Dm", video_url: ""
        })).status, 302);
        assert.equal(JSON.parse(await readFile(file, "utf8"))[0].title, "Updated");
        assert.equal((await admin("/delete/1", { _csrf })).status, 302);
        assert.equal(JSON.parse(await readFile(file, "utf8")).length, 1);
        assert.equal((await admin("/logout", { _csrf })).status, 302);
        assert.doesNotMatch((await admin("/")).text, /Add Song|>Edit<|>Delete</);
        assert.equal((await admin("/delete/2", { _csrf })).status, 401);
    } finally {
        express.application.listen = originalListen;
        process.env = originalEnv;
        if (server) await new Promise(resolve => server.close(resolve));
        await rm(directory, { recursive: true, force: true });
    }
});

test("missing password disables login and repeated login attempts are limited", async () => {
    const previousPassword = process.env.ADMIN_PASSWORD;
    const previousNodeEnv = process.env.NODE_ENV;
    const servers = [];
    try {
        process.env.NODE_ENV = "test";
        for (const password of ["", "test-password-only"]) {
            process.env.ADMIN_PASSWORD = password;
            const app = express();
            app.set("view engine", "ejs");
            app.set("views", path.resolve("views"));
            app.use(express.urlencoded({ extended: true }));
            configureAdminAuth(app);
            const server = await listen(app);
            servers.push(server);
            const request = browser(server);
            const login = await request("/login");
            if (!password) {
                assert.equal(login.status, 503);
                assert.doesNotMatch(login.text, /name="password"/);
                assert.equal((await request("/login", { password: "", _csrf: "" })).status, 403);
            } else {
                for (let attempt = 0; attempt < 10; attempt++) {
                    assert.equal((await request("/login", { password: "wrong", _csrf: login.token })).status, 401);
                }
                assert.equal((await request("/login", {
                    password, _csrf: login.token
                })).status, 429);
            }
        }
    } finally {
        if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
        else process.env.ADMIN_PASSWORD = previousPassword;
        if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = previousNodeEnv;
        await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    }
});

test("Vercel HTTPS cookies and form tokens work across separate instances", async () => {
    const originalEnv = { ...process.env };
    const servers = [];
    const originalNow = Date.now;
    try {
        Object.assign(process.env, {
            VERCEL: "1", NODE_ENV: "production",
            ADMIN_PASSWORD: "cross-instance-test-password",
            SESSION_SECRET: "cross-instance-test-signing-secret"
        });
        for (let index = 0; index < 2; index++) {
            const app = express();
            app.set("view engine", "ejs");
            app.set("views", path.resolve("views"));
            app.use(express.urlencoded({ extended: true }));
            configureAdminAuth(app);
            app.get("/", (req, res) => res.json({
                isAdmin: res.locals.isAdmin, token: res.locals.csrfToken
            }));
            servers.push(await listen(app));
        }
        async function request(instance, url, cookie = "", data) {
            return fetch(`http://127.0.0.1:${servers[instance].address().port}${url}`, {
                redirect: "manual",
                headers: { cookie, "x-forwarded-proto": "https" },
                ...(data === undefined ? {} : { method: "POST", body: new URLSearchParams(data) })
            });
        }
        const getCookies = response => response.headers.getSetCookie()
            .map(header => header.split(";")[0]).join("; ");
        const login = await request(0, "/login");
        assert.match(login.headers.get("set-cookie"), /secure/i);
        const cookie = getCookies(login);
        assert.match(cookie, /kumzitz\.sid\.sig=/);
        const token = (await login.text()).match(/name="_csrf" value="([^"]+)"/)[1];
        const success = await request(1, "/login", cookie, {
            password: process.env.ADMIN_PASSWORD, _csrf: token
        });
        assert.equal(success.status, 302);
        const adminCookie = getCookies(success);
        const authenticated = await (await request(0, "/", adminCookie)).json();
        assert.equal(authenticated.isAdmin, true);
        assert.notEqual(authenticated.token, token);
        const forged = await request(1, "/logout", adminCookie, { _csrf: token });
        assert.equal(forged.status, 403);
        const logout = await request(1, "/logout", adminCookie, { _csrf: authenticated.token });
        assert.equal(logout.status, 302);
        assert.match(logout.headers.get("set-cookie"), /expires=Thu, 01 Jan 1970/i);
        const tampered = adminCookie.replace(/kumzitz\.sid=./, "kumzitz.sid=x");
        assert.equal((await (await request(0, "/", tampered)).json()).isAdmin, false);
        Date.now = () => originalNow() + 8 * 60 * 60 * 1000 + 1000;
        assert.equal((await (await request(1, "/", adminCookie)).json()).isAdmin, false);
    } finally {
        Date.now = originalNow;
        process.env = originalEnv;
        await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    }
});
