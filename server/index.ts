import "dotenv/config";
import express from "express";
import cors from "cors";
import { UPLOAD_ROOT, APP_VERSION } from "./constants";
import { registerCacheInvalidation } from "./redis";
import { registerAccountRoutes } from "./routes/account";
import { registerIntegrationsRoutes } from "./routes/integrations";
import { registerSettingsRoutes } from "./routes/settings";
import { registerDashboardRoutes } from "./routes/dashboard";
import { registerRolesRoutes } from "./routes/roles";
import { registerCategoriesRoutes } from "./routes/categories";
import { registerProductsRoutes } from "./routes/products";
import { registerBillsRoutes } from "./routes/bills";
import { registerUsersRoutes } from "./routes/users";
import { registerCartRoutes } from "./routes/cart";
import { ensureSchema } from "./db/ensureSchema";
import { generalRateLimit, authRateLimit } from "./rateLimit";

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(cors());
app.use(express.json());

// Cache invalidation runs before all routes so it sees every successful write.
registerCacheInvalidation(app);

app.use("/api", generalRateLimit);
app.use("/api/login", authRateLimit);
app.use("/api/signup", authRateLimit);

registerAccountRoutes(app);
registerIntegrationsRoutes(app);
registerSettingsRoutes(app);
registerDashboardRoutes(app);
registerRolesRoutes(app);
registerCategoriesRoutes(app);
registerProductsRoutes(app);
registerBillsRoutes(app);
registerUsersRoutes(app);
registerCartRoutes(app);

app.use("/uploads", express.static(UPLOAD_ROOT, { fallthrough: false, maxAge: "7d" }));
app.get("/api/version", (_req, res) => res.json({ version: APP_VERSION }));
app.get("/api/version/check", async (_req, res) => {
  let latest: string | null = null;
  try {
    const r = await fetch("https://raw.githubusercontent.com/aspect0093/Bill-In/Release/package.json");
    if (r.ok) {
      const d = await r.json();
      latest = d.version || null;
    }
  } catch { /* ignore */ }
  const updateAvailable = !!latest && latest !== APP_VERSION;
  res.json({ current: APP_VERSION, latest, updateAvailable });
});
app.use(express.static("client/dist"));
app.get("*", (_req, res) => res.sendFile("index.html", { root: "client/dist" }));

const port = Number(process.env.PORT) || 3001;
ensureSchema().then(() => app.listen(port, () => console.log(`Server on ${port}`)));
