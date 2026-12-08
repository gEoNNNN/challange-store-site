/**
 * Etichete sezoniere pe care adminul le poate pune pe produse.
 * Adaugă aici o intrare nouă ca să apară automat în panoul de admin.
 */
export const PRODUCT_TAGS = [{ id: "craciun", label: "Crăciun" }] as const;

export type ProductTag = (typeof PRODUCT_TAGS)[number]["id"];

export function isProductTag(value: string): value is ProductTag {
  return PRODUCT_TAGS.some((tag) => tag.id === value);
}
