import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { Express, RequestHandler } from "express";
import cookieSession from "cookie-session";
import { rateLimit } from "express-rate-limit";

export const requireAdmin: RequestHandler = (req, res, next) => {
    if (!req.session?.isAdmin) {
        if (req.method === "GET") res.redirect("/login");
        else res.status(401).send("Admin login required.");
        return;
    }
    next();
};

export const requireCsrf: RequestHandler = (req, res, next) => {
    if (typeof req.body?._csrf !== "string" || req.body._csrf !== req.session?.csrfToken) {
        res.status(403).send("Invalid form token. Reload the page and try again.");
        return;
    }
    next();
};

export function configureAdminAuth(app: Express) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password) console.warn("ADMIN_PASSWORD is not set; admin login is disabled.");

    if (process.env.VERCEL === "1") app.set("trust proxy", 1);
    const lifetime = 8 * 60 * 60 * 1000;
    // Stable across instances; changing the password or secret invalidates existing cookies.
    const signingKey = password
        ? createHmac("sha256", process.env.SESSION_SECRET || password)
            .update(`kumzitz-admin-session:${password}`).digest("hex")
        : randomBytes(32).toString("hex");
    app.use(cookieSession({
        name: "kumzitz.sid",
        keys: [signingKey],
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production" || process.env.VERCEL === "1",
        maxAge: lifetime
    }));
    app.use((req, res, next) => {
        const now = Date.now();
        if (!req.session || typeof req.session.expiresAt !== "number" ||
            req.session.expiresAt <= now) {
            req.session = { expiresAt: now + lifetime };
        }
        req.session.csrfToken ||= randomBytes(32).toString("hex");
        res.locals.csrfToken = req.session.csrfToken;
        res.locals.isAdmin = req.session.isAdmin === true;
        res.set("Cache-Control", "no-store");
        next();
    });

    app.get("/login", (req, res) => {
        if (req.session?.isAdmin) {
            res.redirect("/");
            return;
        }
        res.status(password ? 200 : 503).render("login", {
            error: password ? null : "Admin login is not configured. Set ADMIN_PASSWORD in .env.",
            loginEnabled: Boolean(password)
        });
    });

    app.post("/login", rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: "Too many login attempts. Try again in 15 minutes."
    }), requireCsrf, (req, res) => {
        if (!password) {
            res.status(503).render("login", { error: "Admin login is not configured.", loginEnabled: false });
            return;
        }
        const submitted = typeof req.body?.password === "string" ? req.body.password : "";
        const digest = (value: string) => createHash("sha256").update(value).digest();
        if (!timingSafeEqual(digest(submitted), digest(password))) {
            res.status(401).render("login", { error: "Incorrect password.", loginEnabled: true });
            return;
        }
        req.session = {
            isAdmin: true,
            csrfToken: randomBytes(32).toString("hex"),
            expiresAt: Date.now() + lifetime
        };
        res.redirect("/");
    });

    app.post("/logout", requireAdmin, requireCsrf, (req, res) => {
        req.session = null;
        res.redirect("/");
    });
}
