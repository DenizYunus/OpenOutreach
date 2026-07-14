import { spawn } from "node:child_process";
import path from "node:path";

export type PythonResult<T = unknown> = {
  ok: boolean;
  data?: T;
  error?: string;
  stderr?: string;
};

export function projectRoot(): string {
  if (process.env.OPENOUTREACH_ROOT) {
    return path.resolve(/* turbopackIgnore: true */ process.env.OPENOUTREACH_ROOT);
  }
  return path.basename(process.cwd()) === "web"
    ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..")
    : process.cwd();
}

export function pythonBin(): string {
  return process.env.OPENOUTREACH_PYTHON || path.join(/* turbopackIgnore: true */ projectRoot(), ".venv", "bin", "python");
}

export function pythonEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DJANGO_SETTINGS_MODULE: "openoutreach.settings",
    PYTHONUNBUFFERED: "1",
  };
}

export function runPythonJson<T = unknown>(
  scriptRelativePath: string,
  input?: unknown,
): Promise<PythonResult<T>> {
  return new Promise((resolve) => {
    const root = projectRoot();
    const child = spawn(pythonBin(), [scriptRelativePath], {
      cwd: root,
      env: pythonEnv(),
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      resolve({
        ok: false,
        error: error.message,
      });
    });
    child.on("close", (code) => {
      if (code !== 0) {
        resolve({
          ok: false,
          error: `Python helper exited with code ${code}`,
          stderr: stderr.trim(),
        });
        return;
      }
      try {
        resolve({
          ok: true,
          data: JSON.parse(stdout || "{}") as T,
          stderr: stderr.trim() || undefined,
        });
      } catch (error) {
        resolve({
          ok: false,
          error: error instanceof Error ? error.message : "Could not parse Python JSON",
          stderr: stderr.trim(),
        });
      }
    });

    if (input !== undefined) {
      child.stdin.write(JSON.stringify(input));
    }
    child.stdin.end();
  });
}
