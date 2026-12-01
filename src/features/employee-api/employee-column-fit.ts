/** Width of the longest login name in the loaded rows (about 7px a character plus cell padding), within a sensible range. */
export function usernameColumnWidth(usernames: readonly string[]) {
  const longest = usernames.reduce((max, name) => Math.max(max, name.length + 1), 0);
  return Math.min(200, Math.max(120, longest * 7 + 20));
}
