import { ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { pythonBin, pythonEnv, projectRoot } from "./python";

export type ManagedProcessName = "daemon" | "admin";

type ManagedProcess = {
  child: ChildProcessWithoutNullStreams | null;
  command: string[];
  exitCode: number | null;
  logs: string[];
  name: ManagedProcessName;
  startedAt: string | null;
};

type Registry = Record<ManagedProcessName, ManagedProcess>;

const MAX_LOG_LINES = 1_000;

declare global {
  // eslint-disable-next-line no-var
  var __openOutreachProcesses: Registry | undefined;
}

function commandFor(name: ManagedProcessName): string[] {
  if (name === "admin") {
    return [pythonBin(), "manage.py", "runserver", "127.0.0.1:8000"];
  }
  return [pythonBin(), "manage.py", "rundaemon"];
}

function emptyProcess(name: ManagedProcessName): ManagedProcess {
  return {
    child: null,
    command: commandFor(name),
    exitCode: null,
    logs: [],
    name,
    startedAt: null,
  };
}

function registry(): Registry {
  if (!globalThis.__openOutreachProcesses) {
    globalThis.__openOutreachProcesses = {
      daemon: emptyProcess("daemon"),
      admin: emptyProcess("admin"),
    };
  }
  return globalThis.__openOutreachProcesses;
}

function appendLog(process: ManagedProcess, line: string): void {
  const stamped = `[${new Date().toLocaleTimeString()}] ${line}`;
  process.logs.push(stamped);
  if (process.logs.length > MAX_LOG_LINES) {
    process.logs.splice(0, process.logs.length - MAX_LOG_LINES);
  }
}

function wireLogs(process: ManagedProcess, child: ChildProcessWithoutNullStreams): void {
  const handleChunk = (prefix: string, chunk: Buffer | string) => {
    chunk
      .toString()
      .split(/\r?\n/)
      .filter(Boolean)
      .forEach((line) => appendLog(process, `${prefix}${line}`));
  };

  child.stdout.on("data", (chunk) => handleChunk("", chunk));
  child.stderr.on("data", (chunk) => handleChunk("stderr: ", chunk));
  child.on("error", (error) => appendLog(process, `error: ${error.message}`));
  child.on("exit", (code, signal) => {
    process.exitCode = code;
    process.child = null;
    appendLog(process, `process exited (${signal || `code ${code}`})`);
  });
}

export function processSnapshot(name: ManagedProcessName) {
  const process = registry()[name];
  return {
    command: process.command.join(" "),
    exitCode: process.exitCode,
    logs: process.logs,
    pid: process.child?.pid ?? null,
    running: Boolean(process.child && !process.child.killed),
    startedAt: process.startedAt,
  };
}

export function allProcessSnapshots() {
  return {
    admin: processSnapshot("admin"),
    daemon: processSnapshot("daemon"),
  };
}

export function startProcess(name: ManagedProcessName) {
  const process = registry()[name];
  if (process.child && !process.child.killed) {
    return processSnapshot(name);
  }

  process.command = commandFor(name);
  process.exitCode = null;
  process.startedAt = new Date().toISOString();
  appendLog(process, `starting: ${process.command.join(" ")}`);

  const [command, ...args] = process.command;
  const child = spawn(command, args, {
    cwd: projectRoot(),
    env: pythonEnv(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  process.child = child;
  wireLogs(process, child);
  return processSnapshot(name);
}

export function stopProcess(name: ManagedProcessName) {
  const process = registry()[name];
  if (!process.child || process.child.killed) {
    return processSnapshot(name);
  }
  appendLog(process, "stopping process");
  process.child.kill("SIGTERM");
  setTimeout(() => {
    if (process.child && !process.child.killed) {
      appendLog(process, "force stopping process");
      process.child.kill("SIGKILL");
    }
  }, 4_000);
  return processSnapshot(name);
}

export function sendStdin(name: ManagedProcessName, input: string) {
  const process = registry()[name];
  if (!process.child || process.child.killed) {
    throw new Error(`${name} is not running`);
  }
  process.child.stdin.write(`${input}\n`);
  appendLog(process, `stdin: ${input}`);
  return processSnapshot(name);
}
