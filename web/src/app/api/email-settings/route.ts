import { NextRequest, NextResponse } from "next/server";
import { runPythonJson } from "@/lib/python";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const result = await runPythonJson("web/python/apply_email_settings.py", body);
  if (!result.ok) {
    return NextResponse.json(result, { status: 500 });
  }
  return NextResponse.json(result.data);
}
