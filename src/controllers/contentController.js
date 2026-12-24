import Article from "../models/Article.js";
import Tip from "../models/Tip.js";

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getDayOfYearIndex(length) {
  if (length <= 0) return 0;
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const day = Math.floor(
    (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
  );
  return day % length;
}

async function getArticles(req, res) {
  try {
    const rawCategory = String(req.query.category || "").trim().toLowerCase();
    const rawSearch = String(req.query.search || "").trim();

    const filter = {};

    if (rawCategory && rawCategory !== "all") {
      filter.category = rawCategory;
    }

    if (rawSearch) {
      const pattern = new RegExp(escapeRegex(rawSearch), "i");
      filter.$or = [
        { title: pattern },
        { summary: pattern },
        { category: pattern },
        { tags: pattern },
      ];
    }

    const articles = await Article.find(filter).sort({
      publishedAt: -1,
      createdAt: -1,
    });

    res.status(200).json({ count: articles.length, articles });
  } catch (err) {
    res.status(500).json({
      message: "Failed to load articles.",
      error: err.message,
    });
  }
}

async function getArticleBySlug(req, res) {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!slug) {
      return res.status(400).json({ message: "Article slug is required." });
    }

    const article = await Article.findOne({ slug });
    if (!article) {
      return res.status(404).json({ message: "Article not found." });
    }

    res.status(200).json({ article });
  } catch (err) {
    res.status(500).json({
      message: "Failed to load article.",
      error: err.message,
    });
  }
}

async function getTips(req, res) {
  try {
    const rawSkinType = String(req.query.skinType || "").trim().toLowerCase();
    const rawTime = String(req.query.timeOfDay || "").trim().toUpperCase();

    const filter = {};

    if (rawSkinType && rawSkinType !== "all") {
      filter.skinType = { $in: [rawSkinType, "all"] };
    }

    if (rawTime && rawTime !== "ALL") {
      filter.timeOfDay = rawTime === "BOTH" ? "BOTH" : { $in: [rawTime, "BOTH"] };
    }

    const tips = await Tip.find(filter).sort({ createdAt: 1 });

    if (
      (rawSkinType && rawSkinType !== "all") ||
      (rawTime && rawTime !== "ALL")
    ) {
      tips.sort((a, b) => {
        if (rawSkinType && rawSkinType !== "all") {
          const aExactSkin = a.skinType === rawSkinType ? 0 : 1;
          const bExactSkin = b.skinType === rawSkinType ? 0 : 1;
          if (aExactSkin !== bExactSkin) return aExactSkin - bExactSkin;
        }
        if (rawTime && rawTime !== "ALL") {
          const aExactTime = a.timeOfDay === rawTime ? 0 : 1;
          const bExactTime = b.timeOfDay === rawTime ? 0 : 1;
          return aExactTime - bExactTime;
        }
        return 0;
      });
    }

    res.status(200).json({ count: tips.length, tips });
  } catch (err) {
    res.status(500).json({
      message: "Failed to load tips.",
      error: err.message,
    });
  }
}

async function getDailyTip(req, res) {
  try {
    const total = await Tip.countDocuments();
    if (total === 0) {
      return res.status(404).json({ message: "No tips available yet." });
    }

    const index = getDayOfYearIndex(total);
    const docs = await Tip.find().sort({ slug: 1 }).skip(index).limit(1);
    const tip = docs[0];

    res.status(200).json({ tip });
  } catch (err) {
    res.status(500).json({
      message: "Failed to load daily tip.",
      error: err.message,
    });
  }
}

export { getArticles, getArticleBySlug, getTips, getDailyTip };