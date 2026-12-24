import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    skinType: {
      type: String,
      enum: ["Oily", "Dry", "Combination", "Sensitive", "Normal"],
      default: "Combination",
    },
    concerns: [{ type: String, trim: true }],
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);