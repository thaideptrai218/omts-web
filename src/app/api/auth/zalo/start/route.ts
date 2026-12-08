import { connection } from "next/server";
import { handleZaloStart } from "@/server/auth/zalo-login-http";

export async function GET() {
  await connection();
  return handleZaloStart();
}
