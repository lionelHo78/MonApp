export const CATEGORIES = [
  "Fruits & légumes",
  "Produits frais",
  "Viande & poisson",
  "Épicerie",
  "Boissons",
  "Maison",
  "Autres",
];

const LOOKUP = new Map(
  CATEGORIES.map((category) => [category.toLocaleLowerCase("fr"), category]),
);

export function normalizeCategory(value) {
  if (typeof value !== "string") return "Autres";
  return LOOKUP.get(value.trim().toLocaleLowerCase("fr")) || "Autres";
}
