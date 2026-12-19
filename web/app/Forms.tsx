import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, go, severities, type State } from "./data";
import { ArrowRight } from "lucide-react";
import { Brand } from "./Landing";
import Terrain from "./Terrain";

export function Form({
  children,
  path,
  label,
  prepare,
  done,
  patch = false,
}: {
  children?: ReactNode;
  path: string;
  label: string;
  prepare?: (values: Record<string, string>) => unknown;
  done?: (response: { id: string }) => void;
  patch?: boolean;
}) {
  const client = useQueryClient();
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [success, saved] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form)) as Record<
          string,
          string
        >;
        set(true);
        fail("");
        saved(false);
        try {
          const result = await api(
            path,
            prepare ? prepare(data) : data,
            patch ? "PATCH" : "POST",
          );
          if (["register", "login", "logout"].includes(path))
            client.removeQueries({ queryKey: ["workspace"] });
          else await client.invalidateQueries({ queryKey: ["workspace"] });
          if (form.isConnected) form.reset();
          saved(true);
          done?.(result);
        } catch (e) {
          fail(e instanceof Error ? e.message : "Unable to save.");
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      {success && !done && <p role="status">Saved</p>}
      <button disabled={busy} className="btn primary">
        {busy ? "Saving…" : label} <ArrowRight />
      </button>
    </form>
  );
}
export function Field({
  label,
  name,
  type = "text",
  optional = false,
  max = 100,
  value,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  optional?: boolean;
  max?: number;
  value?: string;
  placeholder?: string;
}) {
  const props = {
    name,
    required: !optional,
    maxLength: max,
    defaultValue: value,
    placeholder,
  };
  return (
    <label>
      {label}
      {type === "textarea" ? (
        <textarea {...props} rows={4} />
      ) : (
        <input
          {...props}
          type={type}
          minLength={type === "password" ? 12 : undefined}
          autoComplete={
            type === "password"
              ? name === "current"
                ? "current-password"
                : "new-password"
              : type === "email"
                ? "email"
                : undefined
          }
        />
      )}
    </label>
  );
}
export function Credentials() {
  return (
    <>
      <Field label="Full name" name="name" />
      <Field label="Email" name="email" type="email" max={254} />
      <Field
        label="Password (12+ characters)"
        name="password"
        type="password"
        max={128}
      />
    </>
  );
}
export function Auth({ signup }: { signup: boolean }) {
  return (
    <main className="auth">
      <Terrain />
      <div className="panel stack">
        <Brand />
        <h1>{signup ? "Create workspace" : "Welcome back"}</h1>
        <Form
          prepare={(v) =>
            signup ? v : { email: v.email, password: v.current }
          }
          path={signup ? "register" : "login"}
          label={signup ? "Create workspace" : "Sign in"}
          done={() => go("dashboard")}
        >
          {signup ? (
            <>
              <Field label="Workspace name" name="workspace" />
              <Credentials />
            </>
          ) : (
            <>
              <Field label="Email" type="email" name="email" max={254} />
              <Field
                label="Password"
                type="password"
                name="current"
                max={128}
              />
            </>
          )}
        </Form>
        <a className="link" href={signup ? "#login" : "#register"}>
          {signup ? "Already registered? Sign in" : "Create a new workspace"}
        </a>
      </div>
    </main>
  );
}
export function NewRepo() {
  return (
    <Form
      path="repositories"
      label="Add repository"
      done={(r) => go("repo/" + r.id)}
    >
      <Field
        label="Repository name"
        name="name"
        placeholder="organization / project"
      />
      <Field
        label="Primary language (optional)"
        name="language"
        optional
        max={80}
      />
      <Field
        label="Description (optional)"
        name="description"
        type="textarea"
        optional
        max={4000}
      />
    </Form>
  );
}
export function NewAssessment({ state, id }: { state: State; id?: string }) {
  const [mode, choose] = useState("Manual entry"),
    [json, edit] = useState("[]"),
    [err, setErr] = useState("");
  if (!state.repositories.length)
    return (
      <a className="btn primary" href="#add">
        Add a repository first
      </a>
    );
  return (
    <Form
      path="assessments"
      label="Save assessment"
      done={(r) => go("assessment/" + r.id)}
      prepare={({ repository_id, revision, scope, methodology, ...entry }) => {
        let findings = [];
        if (mode === "Manual entry")
          findings = [
            {
              ...entry,
              line: Number(entry.line),
              confidence: Number(entry.confidence),
              cvss: entry.cvss ? Number(entry.cvss) : null,
            },
          ];
        if (mode === "JSON import") {
          if (err) throw new Error(err);
          try {
            findings = JSON.parse(json);
          } catch {
            throw new Error("Enter a valid JSON array.");
          }
          if (!Array.isArray(findings) || findings.length > 100)
            throw new Error("Use an array of up to 100 records.");
        }
        return { repository_id, revision, scope, methodology, findings };
      }}
    >
      <div className="pair">
        <label>
          Repository
          <select name="repository_id" defaultValue={id}>
            {state.repositories.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <Field name="revision" label="Revision" max={128} />
      </div>
      <div className="pair">
        <Field name="scope" label="Scope" optional type="textarea" max={4000} />
        <Field
          name="methodology"
          label="Methodology"
          optional
          type="textarea"
          max={4000}
        />
      </div>
      <label>
        Finding records
        <select value={mode} onChange={(e) => choose(e.target.value)}>
          {["Manual entry", "JSON import", "No findings"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {mode !== "No findings" && (
        <p>
          Only record authorized assessments. Remove secrets and personal data
          before saving evidence.
        </p>
      )}
      {mode === "Manual entry" ? (
        <>
          <Field label="Finding title" name="title" max={200} />
          <div className="pair">
            <label>
              Severity
              <select name="severity" defaultValue="Medium">
                {severities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Confidence (%)
              <input
                type="number"
                min={0}
                max={100}
                name="confidence"
                required
              />
            </label>
            <Field name="file" label="Relative file path" max={500} />
            <label>
              Line
              <input name="line" type="number" min={1} required />
            </label>
            <Field name="engine" label="Detection engine" />
            <Field name="cwe" label="CWE (optional)" optional />
            <Field name="owasp" label="OWASP (optional)" optional />
            <label>
              CVSS (optional)
              <input type="number" name="cvss" min="0" max="10" step="0.1" />
            </label>
          </div>
          <Field
            name="description"
            type="textarea"
            optional
            label="Description"
            max={4000}
          />
          <Field
            name="evidence"
            type="textarea"
            label="Redacted evidence"
            max={4000}
          />
          <Field
            name="recommendation"
            type="textarea"
            label="Recommendation"
            optional
            max={4000}
          />
        </>
      ) : mode === "JSON import" ? (
        <>
          <p>
            Up to 100 objects per array. Each needs title, severity, file, line,
            engine, confidence and evidence. Use a whole number from 0 to 100
            for confidence.
          </p>
          <label>
            Load JSON file
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 1000000) throw Error();
                  edit(await file.text());
                  setErr("");
                } catch {
                  setErr("Choose a readable JSON file under 1 MB.");
                }
              }}
            />
          </label>
          {err && <p role="alert">{err}</p>}
          <label>
            Review records
            <textarea
              value={json}
              rows={9}
              onChange={(e) => {
                edit(e.target.value);
                setErr("");
              }}
            />
          </label>
        </>
      ) : null}
    </Form>
  );
}
