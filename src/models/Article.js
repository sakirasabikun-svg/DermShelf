import mongoose from "mongoose";

const sectionSchema = new mongoose.Schema(
  {
    heading: { type: String, trim: true, default: "" },
    body: { type: String, trim: true, default: "" },
    bullets: [{ type: String, trim: true }],
  },
  { _id: false }
);

const articleSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: ["barrier", "actives", "sun", "hydration", "acne", "routine"],
      default: "routine",
    },
    readTime: {
      type: String,
      default: "4 min read",
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    tags: [{ type: String, trim: true, lowercase: true }],
    publishedAt: {
      type: Date,
      default: Date.now,
    },
    sections: [sectionSchema],
    keyTakeaway: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const Article = mongoose.model("Article", articleSchema);

export default Article;