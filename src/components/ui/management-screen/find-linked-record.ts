/**
 * The row a link into a list names, among the rows its search returned: the id when the link carries one, else the exact code,
 * else the only row whose name (or phone) is exactly the searched text. Two rows of one name open neither: a link never guesses.
 */
export function findLinkedRecord<T extends { id: string; code: string; name: string; phoneNumber?: string | null }>(rows: readonly T[], term: string, id?: string): T | undefined {
  if (id) return rows.find((row) => row.id === id);
  const wanted = term.toLowerCase();
  const byCode = rows.find((row) => row.code.toLowerCase() === wanted);
  if (byCode) return byCode;
  const named = rows.filter((row) => row.name.toLowerCase() === wanted || row.phoneNumber?.toLowerCase() === wanted);
  return named.length === 1 ? named[0] : undefined;
}
