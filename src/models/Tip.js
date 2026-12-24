import mongoose from "mongoose";

const tipSchema = new mongoose.Schema(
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
    body: {
      type: String,
      required: true,
      trim: true,
    },
    skinType: {
      type: String,
      enum: ["all", "oily", "dry", "combination", "sensitive", "acne-prone"],
      default: "all",
      lowercase: true,
      trim: true,
    },
    timeOfDay: {
      type: String,
      enum: ["AM", "PM", "BOTH"],
      default: "BOTH",
      uppercase: true,
      trim: true,
    },
    category: {
      type: String,
      default: "Daily Care",
      trim: true,
    },
  },
  { timestamps: true }
);

const Tip = mongoose.model("Tip", tipSchema);

export default Tip;