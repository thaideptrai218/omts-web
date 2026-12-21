import { isVietnameseText } from "./failure-text";

const FIELD = /^[A-Za-z0-9 .,()[\]$_-]{1,60}$/;

/**
 * The part of a failed answer that tells the user what to fix: the field(s) the backend names (MSG-GEN-01) and the text it wrote
 * for the user, only when that text is Vietnamese. English developer text and every other key are dropped.
 * Parsed on the server (backend body) and again in the browser (`userProblem` of the BFF answer).
 */
export type UserProblem = { field?: string; fields?: string[]; hint?: string; detail?: string };

export function projectUserProblem(value: unknown): UserProblem | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const body = value as Record<string, unknown>;
  const problem: UserProblem = {};
  if (typeof body.field === "string" && FIELD.test(body.field)) problem.field = body.field;
  if (Array.isArray(body.fields)) {
    const fields = body.fields.filter((name): name is string => typeof name === "string" && FIELD.test(name)).slice(0, 20);
    if (fields.length) problem.fields = fields;
  }
  if (isVietnameseText(body.hint)) problem.hint = body.hint;
  if (isVietnameseText(body.detail) && body.detail.length <= 400) problem.detail = body.detail;
  return Object.keys(problem).length ? problem : undefined;
}
