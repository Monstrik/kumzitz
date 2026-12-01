import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { Express, RequestHandler } from "express";
import session from "express-session";
import { rateLimit } from "express-rate-limit";

declare module "express-session" {
    interface SessionData {
        isAdmin?: boolean;
        csrfToken?: string;
    }
}

export const requireAdmin: RequestHandler = (req, res, next) => {
    if (!req.session.isAdmin) {
        if (req.method === "GET") res.redirect("/login");
        else res.status(401).send("Admin login required.");
        return;
    }
    next();
};

export const requireCsrf: RequestHandler = (req, res, next) => {
    if (typeof req.body?._csrf !== "string" || req.body._csrf !== req.session.csrfToken) {
        res.status(403).send("Invalid form token. Reload the page and try again.");
        return;
    }
    next();
};

export function configureAdminAuth(app: Express) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password) console.warn("ADMIN_PASSWORD is not set; admin login is disabled.");

    app.use(session({
        name: "kumzitz.sid",
        secret: randomBytes(32).toString("hex"),
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "strict",
            secure: process.env.NODE_ENV === "production",
            maxAge: 8 * 60 * 60 * 1000
        }
    }));
    app.use((req, res, next) => {
        req.session.csrfToken ||= randomBytes(32).toString("hex");
        res.locals.csrfToken = req.session.csrfToken;
        res.locals.isAdmin = req.session.isAdmin === true;
        res.set("Cache-Control", "no-store");
        next();
    });

    app.get("/login", (req, res) => {
        if (req.session.isAdmin) {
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
    }), requireCsrf, (req, res, next) => {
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
        req.session.regenerate(error => {
            if (error) return next(error);
            req.session.isAdmin = true;
            req.session.csrfToken = randomBytes(32).toString("hex");
            req.session.save(error => {
                if (error) return next(error);
                res.redirect("/");
            });
        });
    });

    app.post("/logout", requireAdmin, requireCsrf, (req, res, next) => {
        req.session.destroy(error => {
            if (error) return next(error);
            res.clearCookie("kumzitz.sid", { path: "/" });
            res.redirect("/");
        });
    });
}
