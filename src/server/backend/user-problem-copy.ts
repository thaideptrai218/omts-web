import "server-only";
import { projectUserProblem, type UserProblem } from "@/shared/messages/user-problem";

const MAX_PROBLEM_BYTES = 64 * 1024;

/**
 * The allow-listed "what to fix" of a failed backend answer (see projectUserProblem), sent to the browser as `userProblem`.
 * Call with `response.clone()` BEFORE readBackendResponse consumes the body; anything unreadable gives undefined.
 */
export async function readUserProblem(copy: Response | undefined): Promise<UserProblem | undefined> {
  if (!copy || !copy.headers.get("content-type")?.toLowerCase().includes("json")) return undefined;
  try {
    const text = await copy.text();
    if (text.length > MAX_PROBLEM_BYTES) return undefined;
    return projectUserProblem(JSON.parse(text));
  } catch { return undefined; }
}
