import { connection } from "next/server";
import { handleZaloCallback } from "@/server/auth/zalo-login-http";

export async function GET(request: Request) {
  await connection();
  return handleZaloCallback(request);
}
