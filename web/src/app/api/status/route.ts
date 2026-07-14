import { NextResponse } from "next/server";
import { runPythonJson } from "@/lib/python";

export async function GET() {
  const result = await runPythonJson("web/python/status.py");
  if (!result.ok) {
    return NextResponse.json({
      dbReady: false,
      error: result.error,
      missingKeys: ["python"],
      stderr: result.stderr,
    });
  }
  return NextResponse.json(result.data);
}
