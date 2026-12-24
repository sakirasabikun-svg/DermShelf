import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
    },
    brand: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      enum: [
        "cleanser",
        "toner",
        "serum",
        "moisturizer",
        "sunscreen",
        "treatment",
        "other",
      ],
      default: "other",
    },
    routineSlot: {
      type: String,
      enum: ["AM", "PM", "BOTH"],
      default: "BOTH",
    },
    ingredients: {
      type: [String],
      default: [],
    },
    expiryDate: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

productSchema.pre("save", async function () {
  if (Array.isArray(this.ingredients)) {
    this.ingredients = this.ingredients
      .map((item) => String(item).trim().toLowerCase())
      .filter(Boolean);
  }
});

const Product = mongoose.model("Product", productSchema);

export default Product;