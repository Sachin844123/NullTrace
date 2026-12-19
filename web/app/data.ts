export const severities = ["Critical", "High", "Medium", "Low", "Info"];
export const statuses = [
  "Open",
  "Confirmed",
  "Under review",
  "Fixed",
  "False positive",
  "Accepted risk",
];
export type EventLog = { created_at: string; actor: string; action: string };
export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  workspace: string;
};
export type Repo = {
  id: string;
  name: string;
  description: string;
  language: string;
};
export type Issue = {
  id: string;
  title: string;
  description: string;
  severity: string;
  confidence: number;
  file: string;
  line: number;
  engine: string;
  evidence: string;
  recommendation: string;
  cwe: string;
  owasp: string;
  cvss: number | null;
  status: string;
  version: number;
  approved: boolean;
  remediation: string;
  history: EventLog[];
};
export type Assessment = {
  id: string;
  repository_id: string;
  revision: string;
  scope: string;
  methodology: string;
  created_at: string;
  findings: Issue[];
};
export type State = {
  user: User;
  members: User[];
  repositories: Repo[];
  assessments: Assessment[];
  logs: EventLog[];
};
export type RecordRow = Issue & { repo: Repo; assessment: Assessment };
export function rows(s: State) {
  const map = new Map(s.repositories.map((r) => [r.id, r]));
  return s.assessments.flatMap((a) =>
    a.findings.map((f) => ({
      ...f,
      repo: map.get(a.repository_id)!,
      assessment: a,
    })),
  );
}
export function compare(base: Issue[], target: Issue[]) {
  const key = (f: Issue) => JSON.stringify([f.engine, f.title, f.file, f.line]);
  const remaining = new Map<string, Issue[]>();
  for (const f of base) {
    const k = key(f);
    if (!remaining.has(k)) remaining.set(k, []);
    remaining.get(k)!.push(f);
  }
  const changes = target.map((f) => {
    const before = remaining.get(key(f))?.shift();
    const tags = [];
    if (!before) tags.push("New");
    else {
      if (before.severity !== f.severity)
        tags.push(before.severity + " → " + f.severity);
      if (before.status === "Fixed" && statuses.slice(0, 3).includes(f.status))
        tags.push("Reopened");
      else if (before.status !== f.status)
        tags.push(before.status + " → " + f.status);
      if (!tags.length) tags.push("Recurring");
    }
    return { f, tags };
  });
  return changes.concat(
    [...remaining.values()].flat().map((f) => ({ f, tags: ["Absent"] })),
  );
}
export const date = (v: string) =>
  new Date(v).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api(url: string, data?: unknown, method = "POST") {
  const res = await fetch(
    "/api/" + url,
    data === undefined
      ? { cache: "no-store" }
      : {
          method,
          body: JSON.stringify(data),
          headers: { "Content-Type": "application/json", "X-NullTrace": "1" },
        },
  );
  const response = await res.json().catch(() => null);
  if (!res.ok || !response)
    throw new ApiError(
      typeof response?.detail === "string"
        ? response.detail
        : "Unable to reach the workspace. Check the API and try again.",
      res.status,
    );
  return response;
}
export const go = (path: string) => {
  location.hash = path;
};
