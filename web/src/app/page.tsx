"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  KeyRound,
  Mail,
  Play,
  RefreshCw,
  Save,
  Send,
  ServerCog,
  Settings,
  ShieldCheck,
  Square,
  Terminal,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Status = {
  dbReady: boolean;
  databasePath?: string;
  missingKeys?: string[];
  missingTables?: string[];
  error?: string;
  config?: {
    aiModel: string;
    llmConfigured: boolean;
    llmApiBaseConfigured: boolean;
    bettercontactConfigured: boolean;
    contactsHubToken: boolean;
    contactsApiUrl: string;
  };
  profile?: {
    username: string;
    linkedinUsername: string;
    active: boolean;
    legalAccepted: boolean;
    newsletter: boolean;
    newsletterProcessed: boolean;
    contributeToHub: boolean;
    connectDailyLimit: number;
    followUpDailyLimit: number;
    hasCookies: boolean;
  } | null;
  counts?: Record<string, number>;
  dealsByState?: Record<string, number>;
  tasksByStatus?: Record<string, number>;
  tasksByType?: Record<string, number>;
  email?: {
    mailboxCount: number;
    remainingToday: number;
    mailboxes: Array<{
      username: string;
      fromAddress: string;
      dailyLimit: number;
      sentToday: number;
      headroomToday: number;
    }>;
  };
};

type ProcessSnapshot = {
  command: string;
  exitCode: number | null;
  logs: string[];
  pid: number | null;
  running: boolean;
  startedAt: string | null;
};

type ProcessState = {
  admin: ProcessSnapshot;
  daemon: ProcessSnapshot;
};

const blankProcesses: ProcessState = {
  admin: { command: "", exitCode: null, logs: [], pid: null, running: false, startedAt: null },
  daemon: { command: "", exitCode: null, logs: [], pid: null, running: false, startedAt: null },
};

const REQUIRED_SETUP_KEYS = new Set([
  "ai_model",
  "campaign_name",
  "campaign_objective",
  "legal_acceptance",
  "linkedin_email",
  "linkedin_password",
  "llm_api_key",
  "product_description",
]);

const OPTIONAL_SETUP_KEYS = new Set([
  "booking_link",
  "connect_daily_limit",
  "contribute_to_hub",
  "follow_up_daily_limit",
  "newsletter",
  "seed_urls",
]);

const SETUP_LABELS: Record<string, string> = {
  ai_model: "AI model",
  booking_link: "booking link",
  campaign_name: "campaign name",
  campaign_objective: "campaign objective",
  connect_daily_limit: "connect daily limit",
  contribute_to_hub: "contacts hub preference",
  follow_up_daily_limit: "follow-up daily limit",
  legal_acceptance: "legal acceptance",
  linkedin_email: "LinkedIn email",
  linkedin_password: "LinkedIn password",
  llm_api_key: "LLM API key",
  newsletter: "newsletter preference",
  product_description: "product description",
  seed_urls: "seed URLs",
};

function boolText(value: boolean | undefined) {
  return value ? "yes" : "no";
}

function fieldValue(form: FormData, key: string) {
  return String(form.get(key) || "").trim();
}

function StatusPill({
  icon,
  label,
  tone,
}: {
  icon?: React.ReactNode;
  label: string;
  tone: "good" | "warn" | "neutral" | "bad";
}) {
  return (
    <span className={`status-pill ${tone}`}>
      {icon}
      {label}
    </span>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="metric">
      <div className="metric-icon">{icon}</div>
      <div>
        <div className="metric-value">{value}</div>
        <div className="metric-label">{label}</div>
      </div>
    </div>
  );
}

function CountList({ values }: { values?: Record<string, number> }) {
  const entries = Object.entries(values || {});
  if (!entries.length) {
    return <p className="muted">No rows yet.</p>;
  }
  return (
    <div className="count-list">
      {entries.map(([key, value]) => (
        <div key={key} className="count-row">
          <span>{key}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function MissingSetup({ missing }: { missing: string[] }) {
  if (!missing.length) {
    return <StatusPill icon={<CheckCircle2 size={14} />} label="Setup complete" tone="good" />;
  }

  const required = missing.filter((key) => REQUIRED_SETUP_KEYS.has(key));
  const optional = missing.filter((key) => OPTIONAL_SETUP_KEYS.has(key));
  const unknown = missing.filter((key) => !REQUIRED_SETUP_KEYS.has(key) && !OPTIONAL_SETUP_KEYS.has(key));

  return (
    <div className="missing-box">
      <div>
        <strong>Required before the daemon can run</strong>
        <p>{required.length ? required.map((key) => SETUP_LABELS[key] || key).join(", ") : "none"}</p>
      </div>
      {(optional.length > 0 || unknown.length > 0) && (
        <div>
          <strong>Optional or defaulted by the setup form</strong>
          <p>{[...optional, ...unknown].map((key) => SETUP_LABELS[key] || key).join(", ")}</p>
        </div>
      )}
    </div>
  );
}

function ProcessPanel({
  name,
  process,
  busy,
  onAction,
}: {
  name: "daemon" | "admin";
  process: ProcessSnapshot;
  busy: string;
  onAction: (name: "daemon" | "admin", action: string, input?: string) => Promise<void>;
}) {
  const [stdin, setStdin] = useState("");
  return (
    <section className="panel process-panel">
      <div className="panel-heading">
        <div>
          <h2>{name === "daemon" ? "Daemon" : "Django Admin"}</h2>
          <p>{process.command || "No command loaded yet."}</p>
        </div>
        <StatusPill
          icon={process.running ? <Activity size={14} /> : <Square size={14} />}
          label={process.running ? `running pid ${process.pid}` : "stopped"}
          tone={process.running ? "good" : "neutral"}
        />
      </div>
      <div className="button-row">
        <button
          className="button primary"
          disabled={busy !== ""}
          onClick={() => onAction(name, "start")}
          type="button"
        >
          <Play size={16} />
          Start
        </button>
        <button
          className="button"
          disabled={busy !== ""}
          onClick={() => onAction(name, "stop")}
          type="button"
        >
          <Square size={16} />
          Stop
        </button>
        <button
          className="button"
          disabled={busy !== ""}
          onClick={() => onAction(name, "restart")}
          type="button"
        >
          <RefreshCw size={16} />
          Restart
        </button>
        {name === "admin" && (
          <a className="button link-button" href="http://127.0.0.1:8000/admin/" target="_blank">
            <ExternalLink size={16} />
            Open
          </a>
        )}
      </div>
      <div className="stdin-row">
        <input
          aria-label={`${name} stdin`}
          disabled={!process.running || busy !== ""}
          onChange={(event) => setStdin(event.target.value)}
          placeholder="Send a line to stdin"
          value={stdin}
        />
        <button
          className="icon-button"
          disabled={!process.running || !stdin || busy !== ""}
          onClick={() => {
            onAction(name, "stdin", stdin);
            setStdin("");
          }}
          title="Send stdin"
          type="button"
        >
          <Send size={16} />
        </button>
      </div>
      <pre className="log-pane">{process.logs.slice(-160).join("\n") || "Logs will appear here."}</pre>
    </section>
  );
}

export default function Home() {
  const [status, setStatus] = useState<Status | null>(null);
  const [processes, setProcesses] = useState<ProcessState>(blankProcesses);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const [statusResponse, processResponse] = await Promise.all([
      fetch("/api/status", { cache: "no-store" }),
      fetch("/api/process", { cache: "no-store" }),
    ]);
    setStatus(await statusResponse.json());
    setProcesses(await processResponse.json());
  }, []);

  useEffect(() => {
    refresh();
    const interval = window.setInterval(refresh, 3_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const missing = status?.missingKeys || [];
  const ready = Boolean(status?.dbReady && missing.length === 0);
  const setupState = useMemo(() => {
    if (!status?.dbReady) return "Database is not migrated yet";
    if (missing.includes("python")) return "Python environment missing";
    if (missing.includes("database")) return "Database is not migrated yet";
    if (missing.length) return "Setup required";
    return "Ready to run";
  }, [missing, status?.dbReady]);

  async function callProcess(name: "daemon" | "admin", action: string, input?: string) {
    setBusy(`${name}:${action}`);
    setNotice("");
    try {
      await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, input, process: name }),
      });
      await refresh();
    } finally {
      setBusy("");
    }
  }

  async function submitSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy("setup");
    setNotice("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiModel: fieldValue(form, "aiModel"),
          bookingLink: fieldValue(form, "bookingLink"),
          campaignName: fieldValue(form, "campaignName"),
          campaignObjective: fieldValue(form, "campaignObjective"),
          connectDailyLimit: fieldValue(form, "connectDailyLimit"),
          contributeToHub: form.get("contributeToHub") === "on",
          followUpDailyLimit: fieldValue(form, "followUpDailyLimit"),
          legalAcceptance: form.get("legalAcceptance") === "on",
          linkedinEmail: fieldValue(form, "linkedinEmail"),
          linkedinPassword: String(form.get("linkedinPassword") || ""),
          llmApiBase: fieldValue(form, "llmApiBase"),
          llmApiKey: String(form.get("llmApiKey") || ""),
          markNewsletterProcessed: form.get("markNewsletterProcessed") === "on",
          newsletter: form.get("newsletter") === "on",
          productDescription: fieldValue(form, "productDescription"),
          seedUrls: fieldValue(form, "seedUrls"),
        }),
      });
      const body = await response.json();
      setNotice(response.ok ? "Setup saved." : body.error || "Setup failed.");
      await refresh();
    } finally {
      setBusy("");
    }
  }

  async function submitEmailSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy("email");
    setNotice("");
    try {
      const response = await fetch("/api/email-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bettercontactKey: String(form.get("bettercontactKey") || ""),
          dailyLimit: fieldValue(form, "dailyLimit"),
          mailboxes: String(form.get("mailboxes") || ""),
        }),
      });
      const body = await response.json();
      const report = body.report ? ` Parsed ${body.report.parsed}, stored ${body.report.stored}.` : "";
      setNotice(response.ok ? `Email settings saved.${report}` : body.error || "Email setup failed.");
      await refresh();
    } finally {
      setBusy("");
    }
  }

  return (
    <main>
      <header className="topbar">
        <div>
          <p className="eyebrow">Local Console</p>
          <h1>OpenOutreach</h1>
        </div>
        <div className="topbar-actions">
          <StatusPill
            icon={ready ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
            label={setupState}
            tone={ready ? "good" : "warn"}
          />
          <button className="button" disabled={busy !== ""} onClick={refresh} type="button">
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
      </header>

      {notice && <div className="notice">{notice}</div>}
      {status?.error && <div className="notice warning">Status check: {status.error}</div>}

      <section className="overview-band">
        <div className="metric-grid">
          <Metric icon={<Database size={18} />} label="Database" value={status?.dbReady ? "ready" : "not ready"} />
          <Metric icon={<ServerCog size={18} />} label="Campaigns" value={status?.counts?.campaigns ?? 0} />
          <Metric icon={<Activity size={18} />} label="Leads" value={status?.counts?.leads ?? 0} />
          <Metric icon={<Mail size={18} />} label="Email headroom" value={status?.email?.remainingToday ?? 0} />
          <Metric icon={<KeyRound size={18} />} label="LLM configured" value={boolText(status?.config?.llmConfigured)} />
          <Metric icon={<ShieldCheck size={18} />} label="Hub contribution" value={boolText(status?.profile?.contributeToHub)} />
        </div>
      </section>

      <div className="content-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>System</h2>
              <p>{status?.databasePath || "Waiting for status."}</p>
            </div>
            <Settings size={18} />
          </div>
          <div className="split">
            <div>
              <h3>Profile</h3>
              <div className="details-list">
                <span>LinkedIn</span>
                <strong>{status?.profile?.linkedinUsername || "not configured"}</strong>
                <span>Legal accepted</span>
                <strong>{boolText(status?.profile?.legalAccepted)}</strong>
                <span>Saved cookies</span>
                <strong>{boolText(status?.profile?.hasCookies)}</strong>
                <span>Newsletter processed</span>
                <strong>{boolText(status?.profile?.newsletterProcessed)}</strong>
              </div>
            </div>
            <div>
              <h3>Config</h3>
              <div className="details-list">
                <span>AI model</span>
                <strong>{status?.config?.aiModel || "not set"}</strong>
                <span>BetterContact</span>
                <strong>{boolText(status?.config?.bettercontactConfigured)}</strong>
                <span>Contacts token</span>
                <strong>{boolText(status?.config?.contactsHubToken)}</strong>
                <span>Mailboxes</span>
                <strong>{status?.email?.mailboxCount ?? 0}</strong>
              </div>
            </div>
          </div>
          <div className="spacer" />
          <h3>Setup Checklist</h3>
          <MissingSetup missing={missing} />
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Pipeline</h2>
              <p>Deal states and pending queue shape.</p>
            </div>
            <Activity size={18} />
          </div>
          <div className="split">
            <div>
              <h3>Deals</h3>
              <CountList values={status?.dealsByState} />
            </div>
            <div>
              <h3>Tasks</h3>
              <CountList values={status?.tasksByStatus} />
              <div className="spacer" />
              <CountList values={status?.tasksByType} />
            </div>
          </div>
        </section>
      </div>

      <div className="process-grid">
        <ProcessPanel busy={busy} name="daemon" onAction={callProcess} process={processes.daemon} />
        <ProcessPanel busy={busy} name="admin" onAction={callProcess} process={processes.admin} />
      </div>

      <section className="form-band">
        <form className="panel form-panel" onSubmit={submitSetup}>
          <div className="panel-heading">
            <div>
              <h2>Setup</h2>
              <p>Writes the same Django records that terminal onboarding creates.</p>
            </div>
            <Save size={18} />
          </div>
          <div className="form-grid">
            <label>
              Campaign name
              <input defaultValue="LinkedIn Outreach" name="campaignName" placeholder="LinkedIn Outreach" />
            </label>
            <label>
              Booking link
              <input name="bookingLink" placeholder="https://cal.com/you" />
            </label>
            <label>
              LinkedIn email
              <input autoComplete="username" name="linkedinEmail" placeholder="you@example.com" />
            </label>
            <label>
              LinkedIn password
              <input autoComplete="current-password" name="linkedinPassword" type="password" />
            </label>
            <label>
              AI model
              <input name="aiModel" placeholder="openai:gpt-4o" />
            </label>
            <label>
              LLM API key
              <input name="llmApiKey" type="password" />
            </label>
            <label>
              LLM API base
              <input name="llmApiBase" placeholder="Only for openai_compatible:*" />
            </label>
            <label>
              Connect daily limit
              <input defaultValue="20" min="1" name="connectDailyLimit" type="number" />
            </label>
            <label>
              Follow-up daily limit
              <input defaultValue="25" min="1" name="followUpDailyLimit" type="number" />
            </label>
          </div>
          <label>
            Product or service description
            <textarea name="productDescription" rows={4} />
          </label>
          <label>
            Campaign objective
            <textarea name="campaignObjective" rows={4} />
          </label>
          <label>
            LinkedIn seed profile URLs
            <textarea name="seedUrls" rows={3} />
          </label>
          <div className="check-grid">
            <label className="check-label">
              <input defaultChecked name="legalAcceptance" type="checkbox" />
              I accept the legal notice
            </label>
            <label className="check-label">
              <input name="newsletter" type="checkbox" />
              Subscribe to newsletter
            </label>
            <label className="check-label">
              <input name="contributeToHub" type="checkbox" />
              Contribute to contacts hub
            </label>
            <label className="check-label">
              <input defaultChecked name="markNewsletterProcessed" type="checkbox" />
              Skip first-run newsletter and hub override
            </label>
          </div>
          <button className="button primary" disabled={busy !== ""} type="submit">
            <Save size={16} />
            Save Setup
          </button>
        </form>

        <form className="panel form-panel" onSubmit={submitEmailSettings}>
          <div className="panel-heading">
            <div>
              <h2>Email Setup</h2>
              <p>Stores BetterContact and IceMail mailbox credentials locally.</p>
            </div>
            <Mail size={18} />
          </div>
          <label>
            BetterContact API key
            <input name="bettercontactKey" type="password" />
          </label>
          <label>
            Per-mailbox daily limit
            <input defaultValue="30" min="1" name="dailyLimit" type="number" />
          </label>
          <label>
            IceMail App Passwords sheet
            <textarea
              name="mailboxes"
              placeholder="Email,App Password"
              rows={8}
            />
          </label>
          <button className="button primary" disabled={busy !== ""} type="submit">
            <Save size={16} />
            Save Email Settings
          </button>
        </form>
      </section>

      <footer>
        <Terminal size={16} />
        Next runs on 127.0.0.1:3000. Python commands use .venv/bin/python by default.
      </footer>
    </main>
  );
}
