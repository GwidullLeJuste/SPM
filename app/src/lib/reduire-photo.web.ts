/** Sur ordinateur, la photo part telle quelle. */
export async function reduirePhoto(p: {
  uri: string;
  mimeType: string;
}): Promise<{ uri: string; mimeType: string }> {
  return { uri: p.uri, mimeType: p.mimeType };
}
