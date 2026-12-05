import type { ProductCategory } from "@tryme/types";

/**
 * Best-effort category inference from text the merchant's page already exposes
 * (JSON-LD `category`, Shopify product type, breadcrumbs, product name).
 * English and French keywords; more languages can be added here.
 * Order matters: more specific words first (e.g. "t-shirt dress" is a dress).
 */
const RULES: [ProductCategory, RegExp][] = [
  ["dresses", /\b(dress(es)?|robes?|gowns?|jumpsuits?|combinaisons?)\b/i],
  ["skirts", /\b(skirts?|jupes?)\b/i],
  ["jeans", /\b(jeans?|denim)\b/i],
  ["shorts", /\b(shorts?|bermudas?)\b/i],
  ["pants", /\b(pants?|trousers?|chinos?|joggers?|leggings?|pantalons?)\b/i],
  ["hoodies", /\b(hood(ie|y|ies)|sweat-?shirt à capuche|capuche)\b/i],
  ["pullovers", /\b(pull-?overs?|sweaters?|jumpers?|cardigans?|knit(wear)?|pulls?|sweat-?shirts?)\b/i],
  ["jackets", /\b(jackets?|coats?|blazers?|parkas?|vestes?|manteaux?|manteau|blousons?|gilets?)\b/i],
  ["t_shirts", /\b(t-?shirts?|tee-?shirts?|tees?|tank ?tops?|débardeurs?|polos?)\b/i],
  ["shirts", /\b(shirts?|blouses?|chemises?|chemisiers?|tops?|hauts?)\b/i],
  ["shoes", /\b(shoes?|sneakers?|boots?|sandals?|heels|loafers?|chaussures?|baskets?|bottes?)\b/i],
  ["hats", /\b(hats?|caps?|beanies?|chapeaux?|chapeau|casquettes?|bonnets?)\b/i],
  ["accessories", /\b(bags?|belts?|scarf|scarves|sunglasses|glasses|jewel(le)?ry|watch(es)?|sacs?|ceintures?|écharpes?|lunettes|bijoux)\b/i],
];

export function inferCategory(...texts: (string | undefined | null)[]): ProductCategory | undefined {
  for (const text of texts) {
    if (!text) continue;
    for (const [cat, re] of RULES) if (re.test(text)) return cat;
  }
  return undefined;
}
