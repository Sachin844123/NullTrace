import { useState } from "react";
import dynamic from "next/dynamic";
import { Download, FolderGit2 } from "lucide-react";
import {
  compare,
  date,
  severities,
  statuses,
  type State,
  type EventLog,
  type Assessment,
  type RecordRow,
} from "./data";
import { Form, Field } from "./Forms";
const FileMap = dynamic(() => import("./Map"), { ssr: false });
const Chart = dynamic(() => import("./Chart"), { ssr: false });
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty stack">
      <FolderGit2 />
      <h2>{children}</h2>
    </div>
  );
}
export function Logs({ events }: { events: EventLog[] }) {
  return events.length ? (
    <ol className="list">
      {events.map((e, i) => (
        <li key={i}>
          <div>
            {e.action}
            <p>
              {e.actor} · {date(e.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  ) : (
    <Empty>No activity yet</Empty>
  );
}
export function Exports({ id }: { id: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {["pdf", "html", "csv", "json", "sarif"].map((fmt) => (
        <a
          key={fmt}
          download
          className="btn compact"
          href={"/api/reports/" + id + "." + fmt}
        >
          <Download />
          {fmt.toUpperCase()}
        </a>
      ))}
    </div>
  );
}
export function History({
  s,
  items = s.assessments,
  exports = false,
}: {
  s: State;
  items?: Assessment[];
  exports?: boolean;
}) {
  if (!items.length) return <Empty>No assessments recorded</Empty>;
  return (
    <ul className="list">
      {items.map((a) => (
        <li key={a.id}>
          <div>
            <a className="link" href={"#assessment/" + a.id}>
              {s.repositories.find((r) => r.id === a.repository_id)?.name} /{" "}
              {a.revision}
            </a>
            <p>
              {date(a.created_at)} · {a.findings.length} findings
            </p>
          </div>
          {exports ? (
            <Exports id={a.id} />
          ) : (
            <a className="btn compact" href={"#assessment/" + a.id}>
              View assessment
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
export function Dashboard({ s, list }: { s: State; list: RecordRow[] }) {
  const active = list.filter((f) => statuses.slice(0, 3).includes(f.status));
  if (!s.repositories.length)
    return (
      <article className="welcome panel stack">
        <FolderGit2 size={36} />
        <h2>Welcome to {s.user.workspace}</h2>
        <p>
          {s.user.role === "viewer"
            ? "Your team’s repositories and findings will appear here."
            : "Register your first repository to record an assessment and track remediation."}
        </p>
        {s.user.role !== "viewer" && (
          <a href="#add" className="btn primary">
            Add repository
          </a>
        )}
      </article>
    );
  return (
    <>
      <section className="metrics panel">
        {[
          ["Repositories", s.repositories.length, "repositories"],
          ["Assessments", s.assessments.length, "assessments"],
          ["Active findings", active.length, "findings/active"],
          [
            "Fixed",
            list.filter((f) => f.status === "Fixed").length,
            "findings/Fixed",
          ],
        ].map(([name, count, path]) => (
          <a key={name} href={"#" + path}>
            {name}
            <strong>{count}</strong>
          </a>
        ))}
      </section>
      {active.length > 0 && <Chart list={active} />}
      <div className="pair">
        <section>
          <h2>Latest assessments</h2>
          <History items={s.assessments.slice(0, 5)} s={s} />
        </section>
        <section>
          <h2>Recent activity</h2>
          <Logs events={s.logs.slice(0, 5)} />
        </section>
      </div>
    </>
  );
}
function Severity({ value }: { value: string }) {
  return <span className={"sev " + value}>{value}</span>;
}
export function Explorer({
  list,
  initial = "",
}: {
  list: RecordRow[];
  initial?: string;
}) {
  const [query, search] = useState(""),
    [page, turn] = useState(0);
  const [filters, update] = useState<Record<string, string>>({
    Severity: severities.includes(initial) ? initial : "",
    Status: initial === "Fixed" ? "Fixed" : initial ? "Active" : "",
  });
  const options = (values: string[]) =>
    Array.from(new Set(values.filter(Boolean))).sort();
  const fields: Record<string, string[]> = {
    Repository: options(list.map((f) => f.repo.name)),
    Severity: severities,
    Language: options(list.map((f) => f.repo.language)),
    Engine: options(list.map((f) => f.engine)),
    CWE: options(list.map((f) => f.cwe)),
    Status: ["Active", ...statuses],
  };
  const results = list.filter(
    (f) =>
      (!query ||
        [f.title, f.file, f.id, f.assessment.revision]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (!filters.Status ||
        (filters.Status === "Active"
          ? statuses.slice(0, 3).includes(f.status)
          : filters.Status === f.status)) &&
      f.confidence >= Number(filters.confidence || 0) &&
      Object.entries({
        Repository: f.repo.name,
        Severity: f.severity,
        Language: f.repo.language,
        Engine: f.engine,
        CWE: f.cwe,
      }).every(([k, v]) => !filters[k] || filters[k] === v),
  );
  if (!list.length) return <Empty>No findings recorded</Empty>;
  return (
    <>
      <div className="filters">
        <input
          placeholder="Search title, file, ID or revision"
          aria-label="Search findings"
          type="search"
          value={query}
          onChange={(e) => {
            turn(0);
            search(e.target.value);
          }}
        />
        {Object.entries(fields).map(([k, opts]) => (
          <select
            key={k}
            value={filters[k] || ""}
            aria-label={k}
            onChange={(e) => {
              turn(0);
              update({ ...filters, [k]: e.target.value });
            }}
          >
            <option value="">{k}</option>
            {opts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
        <input
          type="number"
          min={0}
          max={100}
          value={filters.confidence || ""}
          aria-label="Minimum confidence"
          placeholder="Min. confidence"
          onChange={(e) => {
            turn(0);
            update({ ...filters, confidence: e.target.value });
          }}
        />
        <button
          className="link"
          onClick={() => {
            turn(0);
            update({});
            search("");
          }}
        >
          Clear filters
        </button>
      </div>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="Matching findings"
      >
        <table>
          <thead>
            <tr>
              {[
                "Finding",
                "Severity",
                "Revision",
                "Engine",
                "Confidence",
                "Status",
              ].map((n) => (
                <th scope="col" key={n}>
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.slice(page * 20, page * 20 + 20).map((f) => (
              <tr key={f.id}>
                <td>
                  <a className="link" href={"#finding/" + f.id}>
                    {f.title}
                  </a>
                  <p>
                    {f.file} · L{f.line}
                  </p>
                </td>
                <td>
                  <Severity value={f.severity} />
                </td>
                <td>
                  {f.repo.name} / {f.assessment.revision}
                </td>
                <td>{f.engine}</td>
                <td>{f.confidence}%</td>
                <td>{f.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bar">
        <span>{results.length} matching records</span>
        {results.length > 20 && (
          <div className="actions">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              Previous
            </button>
            <button
              disabled={(page + 1) * 20 >= results.length}
              onClick={() => turn(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </>
  );
}
export function AssessmentView({
  s,
  a,
  list,
}: {
  s: State;
  a: Assessment;
  list: RecordRow[];
}) {
  const [map, show] = useState(false);
  return (
    <>
      <article className="panel stack">
        <a className="link" href={"#repo/" + a.repository_id}>
          {s.repositories.find((r) => r.id === a.repository_id)?.name}
        </a>
        <h2>{a.revision}</h2>
        <p>{date(a.created_at)}</p>
        {a.scope && (
          <div>
            Scope<p>{a.scope}</p>
          </div>
        )}
        {a.methodology && (
          <div>
            Methodology<p>{a.methodology}</p>
          </div>
        )}
        <Exports id={a.id} />
      </article>
      <div className="bar">
        <h2>Findings</h2>
        {!!list.length && (
          <button className="btn compact" onClick={() => show(!map)}>
            {map ? "Hide map" : "Show map"}
          </button>
        )}
      </div>
      {map && <FileMap assessment={a} />}
      <Explorer list={list} />
    </>
  );
}
export function FindingView({ s, f }: { s: State; f: RecordRow }) {
  const write = s.user.role !== "viewer",
    path = "findings/" + f.id;
  return (
    <>
      <article className="panel stack">
        <a className="link" href={"#assessment/" + f.assessment.id}>
          {f.repo.name} / {f.assessment.revision}
        </a>
        <div className="actions">
          <Severity value={f.severity} />
          {f.status}
        </div>
        <h2>{f.title}</h2>
        <p>{f.description}</p>
        <p>
          Record {f.id} · {f.engine} · {f.confidence}% confidence
        </p>
        <p>
          {[f.cwe, f.owasp, f.cvss != null ? "CVSS " + f.cvss : ""]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <h3>Reported evidence</h3>
        <code>
          {f.file} · Line {f.line}
        </code>
        <pre>{f.evidence}</pre>
        {f.recommendation && (
          <>
            <h3>Recommendation</h3>
            <p>{f.recommendation}</p>
          </>
        )}
      </article>
      <div className="pair">
        <section className="panel stack">
          <h2>Remediation</h2>
          {f.remediation && (
            <>
              <pre>{f.remediation}</pre>
              <p>{f.approved ? "Approved" : "Awaiting approval"}</p>
            </>
          )}
          {s.user.role === "admin" && f.remediation && !f.approved && (
            <Form
              path={path}
              patch
              label="Approve proposal"
              prepare={() => ({ approve: true, version: f.version })}
            />
          )}
          {write && (
            <Form
              path={path}
              patch
              label="Save proposal"
              prepare={(data) => ({ ...data, version: f.version })}
            >
              <Field
                name="remediation"
                label="Proposed changes and verification steps"
                type="textarea"
                max={8000}
                value={f.remediation}
              />
              <p>
                Edits reset approval. Saving leaves repository files unchanged.
              </p>
            </Form>
          )}
        </section>
        <section className="panel stack">
          <h2>Review</h2>
          {write && (
            <Form
              path={path}
              patch
              label="Save review"
              prepare={(data) => ({ ...data, version: f.version })}
            >
              <label>
                Status
                <select name="status" defaultValue={f.status}>
                  {statuses.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <Field
                label="Review note"
                name="note"
                type="textarea"
                optional
                max={1000}
              />
            </Form>
          )}
          <h3>History</h3>
          <Logs events={f.history} />
        </section>
      </div>
    </>
  );
}
export function Comparison({ s }: { s: State }) {
  const repos = s.repositories.filter(
    (r) => s.assessments.filter((a) => a.repository_id === r.id).length > 1,
  );
  const [repo, set] = useState(repos[0]?.id);
  const [ids, pick] = useState<string[]>([]);
  if (!repos.length)
    return (
      <Empty>
        Record two assessments of one repository to compare revisions
      </Empty>
    );
  const items = s.assessments.filter((a) => a.repository_id === repo);
  const [base, target] = [1, 0].map(
    (i) => items.find((a) => a.id === ids[i]) || items[i],
  );
  const changes = compare(base.findings, target.findings);
  return (
    <>
      <label>
        Repository
        <select
          value={repo}
          onChange={(e) => {
            set(e.target.value);
            pick([]);
          }}
        >
          {repos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <div className="pair">
        {[1, 0].map((i) => (
          <label key={i}>
            {i ? "Baseline" : "Comparison"}
            <select
              value={ids[i] || items[i].id}
              onChange={(e) => {
                const copy = ids.slice();
                copy[i] = e.target.value;
                pick(copy);
              }}
            >
              {items.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.revision} · {date(a.created_at)} · {a.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {base === target ? (
        <p>Choose two different assessments.</p>
      ) : (
        <>
          <p>
            Matches require the same title, file, line and engine. Absent
            records may reflect a change in scope. Statuses reflect current
            review decisions.
          </p>
          <h2>
            {changes.length} records ·{" "}
            {target.findings.filter((f) => f.status === "Fixed").length} marked
            fixed in comparison
          </h2>
          <ul className="list">
            {changes.map(({ f, tags }) => (
              <li key={f.id}>
                <div>
                  <a className="link" href={"#finding/" + f.id}>
                    {f.title}
                  </a>
                  <p>
                    {f.file} · L{f.line}
                  </p>
                </div>
                <span>{tags.join(" · ")}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
