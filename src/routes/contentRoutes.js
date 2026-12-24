import express from "express";
import {
  getArticles,
  getArticleBySlug,
  getTips,
  getDailyTip,
} from "../controllers/contentController.js";

const router = express.Router();

router.get("/articles", getArticles);
router.get("/articles/:slug", getArticleBySlug);

router.get("/tips/daily", getDailyTip);
router.get("/tips", getTips);

export default router;