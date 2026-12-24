import mongoose from "mongoose";
import Product from "../models/Product.js";
import { checkProductConflicts } from "../utils/conflicts.js";

const ALLOWED_FIELDS = [
  "name",
  "brand",
  "category",
  "routineSlot",
  "ingredients",
  "expiryDate",
];

function pickAllowedFields(body = {}) {
  const data = {};
  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) {
      data[field] =
        field === "expiryDate" && body[field] === "" ? null : body[field];
    }
  }
  return data;
}

function handleBadRequest(err, res, next) {
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ message: err.message });
  }
  return next(err);
}

export async function getProducts(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const products = await Product.find({ user: userId }).sort({ createdAt: -1 });
    res.json({ products });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const payload = pickAllowedFields(req.body);

    const product = await Product.create({
      ...payload,
      user: userId,
    });

    const userProducts = await Product.find({ user: userId });
    const conflicts = checkProductConflicts(userProducts);

    res.status(201).json({ product, conflicts });
  } catch (err) {
    handleBadRequest(err, res, next);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const updates = pickAllowedFields(req.body);
    if (Object.keys(updates).length === 0) {
      return res
        .status(400)
        .json({ message: "No valid fields provided for update" });
    }

    const product = await Product.findOne({ _id: id, user: userId });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    Object.assign(product, updates);
    await product.save();

    const userProducts = await Product.find({ user: userId });
    const conflicts = checkProductConflicts(userProducts);

    res.json({ product, conflicts });
  } catch (err) {
    handleBadRequest(err, res, next);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const product = await Product.findOneAndDelete({
      _id: id,
      user: userId,
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json({ message: "Product deleted" });
  } catch (err) {
    next(err);
  }
}

export async function getProductConflicts(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const userProducts = await Product.find({ user: userId });
    const conflicts = checkProductConflicts(userProducts);

    res.json({ count: conflicts.length, conflicts });
  } catch (err) {
    next(err);
  }
}

export async function getExpiringProducts(req, res, next) {
  try {
    const userId = req.user._id || req.user.id;
    const rawDays = req.query.days;
    const parsedDays = Number(rawDays);
    const days =
      rawDays !== undefined &&
      rawDays !== "" &&
      Number.isFinite(parsedDays) &&
      parsedDays >= 0
        ? Math.floor(parsedDays)
        : 30;

    const products = await Product.find({
      user: userId,
      expiryDate: { $ne: null },
    }).sort({ expiryDate: 1 });

    const now = new Date();
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const msPerDay = 1000 * 60 * 60 * 24;

    const expired = [];
    const expiringSoon = [];

    for (const product of products) {
      const exp = new Date(product.expiryDate);
      const expiryStart = new Date(
        Date.UTC(exp.getUTCFullYear(), exp.getUTCMonth(), exp.getUTCDate())
      );
      const daysRemaining = Math.round(
        (expiryStart.getTime() - todayStart.getTime()) / msPerDay
      );

      if (daysRemaining < 0) {
        expired.push({ ...product.toObject(), daysRemaining });
      } else if (daysRemaining <= days) {
        expiringSoon.push({ ...product.toObject(), daysRemaining });
      }
    }

    res.json({ daysThreshold: days, expired, expiringSoon });
  } catch (err) {
    next(err);
  }
}