/**
 * Formats a user-supplied search string into a PostgREST double-quoted `ilike` pattern
 * so reserved logic-tree punctuation (`,`, `(`, `)`, `.`) and quotes/wildcards cannot break
 * PostgREST `.or(...)` syntax or trigger unintended wildcard matching.
 */
export function formatPostgrestIlikePattern(rawTerm: string): string | null {
  const cleaned = rawTerm
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;

  const likeEscaped = cleaned
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");

  const postgrestQuoted = likeEscaped
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');

  return `"%${postgrestQuoted}%"`;
}

/**
 * Builds deduplicated `<column>.ilike."%...%"` clauses for PostgREST `.or(...)` filters.
 */
export function buildPostgrestIlikeOrClauses(
  columns: readonly string[],
  rawTerms: readonly string[]
): string[] {
  const seen = new Set<string>();
  const clauses: string[] = [];

  for (const term of rawTerms) {
    const pattern = formatPostgrestIlikePattern(term);
    if (!pattern) continue;

    for (const column of columns) {
      const clause = `${column}.ilike.${pattern}`;
      if (!seen.has(clause)) {
        seen.add(clause);
        clauses.push(clause);
      }
    }
  }

  return clauses;
}
