const INGREDIENT_ALIASES = {
  retinol: [
    "retinol",
    "retinoid",
    "retinal",
    "retinaldehyde",
    "tretinoin",
    "adapalene",
    "tazarotene",
    "granactive retinoid",
  ],
  aha: [
    "aha",
    "alpha hydroxy acid",
    "glycolic acid",
    "lactic acid",
    "mandelic acid",
  ],
  bha: [
    "bha",
    "beta hydroxy acid",
    "salicylic acid",
    "betaine salicylate",
  ],
  "benzoyl peroxide": ["benzoyl peroxide", "bpo"],
  "vitamin c": [
    "vitamin c",
    "ascorbic acid",
    "l-ascorbic acid",
    "ethyl ascorbic acid",
    "sodium ascorbyl phosphate",
    "magnesium ascorbyl phosphate",
    "ascorbyl glucoside",
    "ascorbyl tetraisopalmitate",
  ],
};

const CONFLICT_RULES = [
  {
    pair: ["retinol", "aha"],
    severity: "high",
    reason: "Severe irritation and barrier damage risk",
  },
  {
    pair: ["retinol", "bha"],
    severity: "high",
    reason: "Over-exfoliation and dryness risk",
  },
  {
    pair: ["retinol", "benzoyl peroxide"],
    severity: "high",
    reason: "Deactivates retinol and causes irritation",
  },
  {
    pair: ["vitamin c", "aha"],
    severity: "medium",
    reason: "pH mismatch can reduce effectiveness and irritate",
  },
  {
    pair: ["vitamin c", "bha"],
    severity: "medium",
    reason: "Increased sensitivity and redness risk",
  },
  {
    pair: ["aha", "bha"],
    severity: "medium",
    reason: "Over-exfoliation if layered together",
  },
];

function normalizeList(items = []) {
  return items
    .map((item) => String(item).trim().toLowerCase())
    .filter(Boolean);
}

function matchesAlias(ingredient, alias) {
  if (alias.length <= 3) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(ingredient);
  }
  return ingredient.includes(alias);
}

function findMatchedIngredients(ingredients, groupKey) {
  const aliases = INGREDIENT_ALIASES[groupKey] || [groupKey];
  return ingredients.filter((ing) =>
    aliases.some((alias) => matchesAlias(ing, alias))
  );
}

export function checkIngredientConflicts(ingredients = []) {
  const normalized = normalizeList(ingredients);
  const warnings = [];

  for (const rule of CONFLICT_RULES) {
    const [a, b] = rule.pair;
    const matchedA = findMatchedIngredients(normalized, a);
    const matchedB = findMatchedIngredients(normalized, b);

    if (matchedA.length > 0 && matchedB.length > 0) {
      warnings.push({
        pair: rule.pair,
        severity: rule.severity,
        reason: rule.reason,
        matchedIngredients: [...new Set([...matchedA, ...matchedB])],
      });
    }
  }

  return warnings;
}

export function checkProductConflicts(products = []) {
  const warnings = [];

  for (const rule of CONFLICT_RULES) {
    const [a, b] = rule.pair;
    const productsWithA = [];
    const productsWithB = [];
    const matchedIngredients = new Set();

    for (const product of products) {
      const normalized = normalizeList(product.ingredients || []);
      const matchedA = findMatchedIngredients(normalized, a);
      const matchedB = findMatchedIngredients(normalized, b);

      if (matchedA.length > 0) {
        productsWithA.push(product);
        matchedA.forEach((ing) => matchedIngredients.add(ing));
      }
      if (matchedB.length > 0) {
        productsWithB.push(product);
        matchedB.forEach((ing) => matchedIngredients.add(ing));
      }
    }

    if (productsWithA.length > 0 && productsWithB.length > 0) {
      let sameRoutineSlot = false;
      const productMap = new Map();

      for (const pA of productsWithA) {
        const idA = String(pA._id || pA.id);
        productMap.set(idA, {
          id: idA,
          name: pA.name,
          routineSlot: pA.routineSlot,
        });

        for (const pB of productsWithB) {
          const idB = String(pB._id || pB.id);
          productMap.set(idB, {
            id: idB,
            name: pB.name,
            routineSlot: pB.routineSlot,
          });

          if (
            idA === idB ||
            pA.routineSlot === "BOTH" ||
            pB.routineSlot === "BOTH" ||
            pA.routineSlot === pB.routineSlot
          ) {
            sameRoutineSlot = true;
          }
        }
      }

      warnings.push({
        pair: rule.pair,
        severity: rule.severity,
        reason: rule.reason,
        sameRoutineSlot,
        matchedIngredients: [...matchedIngredients],
        products: [...productMap.values()],
      });
    }
  }

  return warnings;
}