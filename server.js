import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { connectDB } from "./src/config/db.js";
import authRoutes from "./src/routes/auth.routes.js";
import productRoutes from "./src/routes/productRoutes.js";
import contentRoutes from "./src/routes/contentRoutes.js";

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = [
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  process.env.CLIENT_ORIGIN,
]
  .filter(Boolean)
  .map((url) => url.trim().replace(/\/$/, ""));

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        const err = new Error(`Blocked by CORS: ${origin}`);
        err.statusCode = 403;
        callback(err);
      }
    },
    credentials: true,
  })
);
app.use(express.json());

app.get("/api/v1/health", (_req, res) => {
  res.json({ status: "ok", app: "DermShelf" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1", contentRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.statusCode || 500).json({
    message: err.message || "Internal server error",
  });
});

async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Server start failed:", err.message);
  process.exit(1);
});