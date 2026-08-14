const HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  "#x27": "'",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(nbsp|amp|lt|gt|quot|#39|#x27);/g, (entity, name) => (
    HTML_ENTITIES[name] ?? entity
  ));
}
