import { connection } from "next/server";
import { handleAttendanceSheet } from "@/server/attendance-sheet/attendance-sheet-http";
export async function GET(request: Request) { await connection(); return handleAttendanceSheet(request); }
export const POST = (request: Request) => handleAttendanceSheet(request);
