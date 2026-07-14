import { NextRequest, NextResponse } from "next/server";
import {
  allProcessSnapshots,
  ManagedProcessName,
  sendStdin,
  startProcess,
  stopProcess,
} from "@/lib/process-manager";

function isManagedProcess(value: unknown): value is ManagedProcessName {
  return value === "daemon" || value === "admin";
}

export async function GET() {
  return NextResponse.json(allProcessSnapshots());
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  if (!isManagedProcess(body.process)) {
    return NextResponse.json({ error: "process must be daemon or admin" }, { status: 400 });
  }

  if (body.action === "start") {
    return NextResponse.json(startProcess(body.process));
  }
  if (body.action === "stop") {
    return NextResponse.json(stopProcess(body.process));
  }
  if (body.action === "restart") {
    stopProcess(body.process);
    return NextResponse.json(startProcess(body.process));
  }
  if (body.action === "stdin") {
    try {
      return NextResponse.json(sendStdin(body.process, String(body.input || "")));
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "stdin failed" },
        { status: 400 },
      );
    }
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
