const portugueseAlphabetical = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function comparePortugueseAlphabetically(left: string, right: string): number {
  return portugueseAlphabetical.compare(left.trim(), right.trim()) ||
    left.localeCompare(right, "pt-BR");
}
