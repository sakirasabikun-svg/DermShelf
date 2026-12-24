import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Article from "./src/models/Article.js";
import Tip from "./src/models/Tip.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

const ARTICLES = [
  {
    slug: "skin-barrier-repair-basics",
    title: "Signs of a Compromised Skin Barrier & How to Reset It",
    category: "barrier",
    readTime: "4 min read",
    summary:
      "Stinging from gentle products, sudden flakiness, and redness often point toward an overworked barrier. Here is how to simplify for a calmer baseline.",
    tags: ["ceramides", "recovery", "sensitive"],
    publishedAt: new Date("2026-12-01"),
    sections: [
      {
        heading: "Common signals to watch for",
        body: "When the outer lipid layer gets disrupted by over-exfoliation, harsh cleansers, or dry weather, water escapes more easily and irritants sting faster.",
        bullets: [
          "Tightness right after cleansing, even with mild water",
          "Products that used to feel comfortable suddenly tingling",
          "Patchy redness, flaking, or unexpected breakouts",
        ],
      },
      {
        heading: "A simple reset approach",
        body: "Most mild irritation calms down when strong actives are paused temporarily and your routine returns to gentle basics.",
        bullets: [
          "Pause retinoids, AHAs, BHAs, and scrubs for roughly 1–2 weeks",
          "Use lukewarm water and a non-foaming, fragrance-free cleanser",
          "Apply a moisturizer with ceramides, glycerin, or panthenol twice daily",
          "Keep daily broad-spectrum sunscreen in the morning",
        ],
      },
    ],
    keyTakeaway:
      "Reintroduce actives one at a time, starting 1–2 nights per week once stinging and flaking have settled.",
  },
  {
    slug: "smart-layering-retinol-and-acids",
    title: "How to Alternate Retinoids, AHAs, and BHAs Without Overdoing It",
    category: "actives",
    readTime: "5 min read",
    summary:
      "Strong ingredients often deliver steadier results when spaced across separate evenings instead of stacked into a single routine.",
    tags: ["retinol", "aha", "bha"],
    publishedAt: new Date("2026-12-04"),
    sections: [
      {
        heading: "Why splitting slots matters",
        body: "Combining retinoids with exfoliating acids in the same routine raises the chance of dryness, peeling, and sensitivity—especially for beginners or anyone adjusting to a new strength.",
        bullets: [],
      },
      {
        heading: "Example weekly rhythm",
        body: "A balanced schedule leaves recovery nights between stronger steps so the barrier can keep pace.",
        bullets: [
          "Exfoliation night: gentle BHA or AHA serum + plain moisturizer",
          "Retinoid night: pea-sized retinoid buffered between moisturizer layers",
          "Recovery nights: hydrating serum + barrier cream with no exfoliants",
          "Mornings: gentle cleanse, optional antioxidant serum, and SPF 30–50",
        ],
      },
    ],
    keyTakeaway:
      "Consistency with mild spacing typically outperforms stacking multiple strong treatments in one sitting.",
  },
  {
    slug: "sunscreen-reapplication-real-life",
    title: "Sunscreen Myths & Practical Reapplication Tips for Busy Days",
    category: "sun",
    readTime: "4 min read",
    summary:
      "High SPF on the bottle only helps when applied generously and refreshed during long stretches of daylight, sweat, or commuting.",
    tags: ["spf", "uv index", "daily care"],
    publishedAt: new Date("2026-12-07"),
    sections: [
      {
        heading: "Amount matters more than small SPF jumps",
        body: "Using too thin a layer sharply drops real-world protection. A commonly used rule of thumb is about two finger-lengths for the face and neck.",
        bullets: [],
      },
      {
        heading: "Making reapplication realistic",
        body: "If you are mostly indoors away from direct windows, morning application often covers much of the day. Outdoors, reapplying roughly every 2 hours—or after heavy sweating—keeps coverage more reliable.",
        bullets: [
          "Stick sunscreens make midday top-ups easy around the cheekbones and forehead",
          "Check UV peak hours in Skin Forecast before extended outdoor errands",
          "Pair sunscreen with shade, hats, and sunglasses on high-UV afternoons",
        ],
      },
    ],
    keyTakeaway:
      "The best sunscreen is the one comfortable enough to apply generously every morning.",
  },
  {
    slug: "humidity-vs-hydration-guide",
    title: "Dry vs. Humid Weather: Adjusting Moisturizer & Humectants",
    category: "hydration",
    readTime: "3 min read",
    summary:
      "Dewy skin in summer can suddenly feel tight in winter or air-conditioned rooms. Match textures to the humidity around you.",
    tags: ["hyaluronic acid", "humidity", "climate"],
    publishedAt: new Date("2026-12-09"),
    sections: [
      {
        heading: "When air is humid (70%+)",
        body: "Heavy balms can feel greasy during hot, sticky weather. Lightweight gel-creams, niacinamide serums, and fluid sunscreens generally layer more comfortably while still keeping skin hydrated.",
        bullets: [],
      },
      {
        heading: "When air is dry or AC-cooled (under ~35%)",
        body: "Water evaporates faster from the surface. Layer humectants like hyaluronic acid or glycerin onto slightly damp skin, then seal them in right away with a richer cream containing ceramides or squalane.",
        bullets: [],
      },
    ],
    keyTakeaway:
      "You rarely need to replace your entire shelf—swapping moisturizer weight between seasons is often enough.",
  },
  {
    slug: "purging-vs-breakouts-explained",
    title: "Skin Purging vs. Regular Breakouts: How to Tell Them Apart",
    category: "acne",
    readTime: "4 min read",
    summary:
      "Not every bump after starting a new product is a purge. Timing, location, and ingredient type give helpful clues.",
    tags: ["acne", "salicylic acid", "retinol"],
    publishedAt: new Date("2026-12-12"),
    sections: [
      {
        heading: "Which ingredients can cause purging",
        body: "Purging typically happens only with ingredients that speed up cell turnover—such as retinoids, AHAs, BHAs, or azelaic acid. A plain moisturizer, oil, or sunscreen usually will not cause purging.",
        bullets: [],
      },
      {
        heading: "Quick comparison cues",
        body: "",
        bullets: [
          "Location: purging usually appears in spots where you normally break out; reactions can pop up in new areas",
          "Duration: mild purging generally settles within about 4–6 weeks",
          "Comfort: intense itching, burning, or swelling points toward irritation rather than purging",
        ],
      },
    ],
    keyTakeaway:
      "If bumps keep worsening past 6 weeks or feel itchy and inflamed, pause the product and consider checking in with a dermatologist.",
  },
  {
    slug: "minimalist-3-step-routine-framework",
    title: "Building a Minimalist 3-Step Routine That Actually Sticks",
    category: "routine",
    readTime: "3 min read",
    summary:
      "Before adding serums and masks, a dependable cleanser, moisturizer, and sunscreen cover most daily skincare fundamentals.",
    tags: ["beginner", "minimalist", "consistency"],
    publishedAt: new Date("2026-12-15"),
    sections: [
      {
        heading: "The three core pillars",
        body: "",
        bullets: [
          "Cleanse: remove sunscreen, sweat, and grime gently without leaving skin squeaky-tight",
          "Moisturize: support barrier comfort with humectants and soothing lipids",
          "Protect (AM): finish mornings with broad-spectrum SPF 30 or higher",
        ],
      },
      {
        heading: "When to add targeted treatments",
        body: "Once the core trio feels comfortable for 2–4 weeks, you can introduce one targeted serum—like vitamin C, niacinamide, salicylic acid, or retinol—based on your main goal.",
        bullets: [],
      },
    ],
    keyTakeaway:
      "A steady 3-step routine done daily usually beats an elaborate 10-step routine abandoned after a week.",
  },
];

const TIPS = [
  {
    slug: "tip-damp-humectant",
    title: "Apply humectants onto slightly damp skin",
    body: "Serums with hyaluronic acid or glycerin work best when skin is still lightly damp after cleansing. Follow quickly with a moisturizer to lock water in.",
    skinType: "dry",
    timeOfDay: "BOTH",
    category: "Hydration",
  },
  {
    slug: "tip-alternate-acids",
    title: "Space retinoids and exfoliating acids on separate nights",
    body: "Using retinol, AHA, and BHA on different evenings helps steady results while reducing dryness, peeling, and stinging.",
    skinType: "all",
    timeOfDay: "PM",
    category: "Actives",
  },
  {
    slug: "tip-spf-two-finger",
    title: "Measure sunscreen generously instead of stretching a drop",
    body: "Applying too thin a layer sharply lowers real-world UV protection. Aim for roughly two finger-lengths across your face and neck each morning.",
    skinType: "all",
    timeOfDay: "AM",
    category: "Sun Care",
  },
  {
    slug: "tip-gel-moisturizer",
    title: "Keep hydration lightweight on oily or humid days",
    body: "Skipping moisturizer altogether can leave oily skin feeling unbalanced. Reach for a light gel-cream with niacinamide or glycerin instead of heavy balms.",
    skinType: "oily",
    timeOfDay: "AM",
    category: "Hydration",
  },
  {
    slug: "tip-blotting-paper",
    title: "Blot midday shine gently rather than overwashing",
    body: "Washing your face repeatedly during the day can irritate the barrier. Press blotting paper or a clean tissue softly over oily areas.",
    skinType: "oily",
    timeOfDay: "AM",
    category: "Oil Control",
  },
  {
    slug: "tip-zone-moisturizing",
    title: "Treat oily and dry zones differently",
    body: "Combination skin often does better with targeted care—a lighter fluid over the T-zone and a richer cream along drier cheeks.",
    skinType: "combination",
    timeOfDay: "BOTH",
    category: "Routine",
  },
  {
    slug: "tip-patch-test",
    title: "Patch-test new actives before applying everywhere",
    body: "Test a small amount behind the ear or along the jawline for a couple of evenings to spot tingling or redness before full-face use.",
    skinType: "sensitive",
    timeOfDay: "PM",
    category: "Barrier",
  },
  {
    slug: "tip-lukewarm-water",
    title: "Stick to lukewarm water when cleansing",
    body: "Hot water strips surface lipids quickly and worsens redness or tightness. Lukewarm water clears sunscreen and sweat comfortably.",
    skinType: "sensitive",
    timeOfDay: "BOTH",
    category: "Cleansing",
  },
  {
    slug: "tip-bha-patience",
    title: "Give salicylic acid a few weeks before increasing strength",
    body: "Start with BHA 2–3 times weekly on congested areas. Jumping straight to daily exfoliation often irritates acne-prone skin.",
    skinType: "acne-prone",
    timeOfDay: "PM",
    category: "Blemish Care",
  },
  {
    slug: "tip-non-stripping-pm",
    title: "Never skip evening cleansing on acne-prone skin",
    body: "Leftover sunscreen, sweat, and airborne dust mix with sebum overnight. A gentle 45–60 second massage wash keeps pores calmer.",
    skinType: "acne-prone",
    timeOfDay: "PM",
    category: "Cleansing",
  },
  {
    slug: "tip-ceramide-seal",
    title: "Layer ceramides as the final evening step",
    body: "In dry weather or air-conditioned bedrooms, finishing with a ceramide-rich moisturizer helps soften tightness by morning.",
    skinType: "dry",
    timeOfDay: "PM",
    category: "Barrier",
  },
  {
    slug: "tip-tzone-acids",
    title: "Target exfoliants only where you need them",
    body: "On combination skin, you can sweep mild BHA across a congested nose and chin while keeping sensitive cheeks strictly hydrated.",
    skinType: "combination",
    timeOfDay: "PM",
    category: "Actives",
  },
];

async function runSeed() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;

  if (!mongoUri) {
    console.error("Missing MONGO_URI (or MONGODB_URI) in backend/.env");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB.");

    const articleOps = ARTICLES.map((article) => ({
      updateOne: {
        filter: { slug: article.slug },
        update: { $set: article },
        upsert: true,
      },
    }));

    const tipOps = TIPS.map((tip) => ({
      updateOne: {
        filter: { slug: tip.slug },
        update: { $set: tip },
        upsert: true,
      },
    }));

    const articleResult = await Article.bulkWrite(articleOps);
    const tipResult = await Tip.bulkWrite(tipOps);

    console.log(
      `Articles synced: ${ARTICLES.length} (inserted: ${articleResult.upsertedCount}, updated: ${articleResult.modifiedCount})`
    );
    console.log(
      `Tips synced: ${TIPS.length} (inserted: ${tipResult.upsertedCount}, updated: ${tipResult.modifiedCount})`
    );
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      console.log("MongoDB disconnected.");
    }
  }
}

runSeed();