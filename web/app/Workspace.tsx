import { useRef, useEffect, useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MotionConfig, motion } from "framer-motion";
import {
  PanelLeft,
  Sun,
  Moon,
  LayoutDashboard,
  FolderGit2,
  ListChecks,
  ClipboardList,
  GitCompare,
  FileChartColumn,
  ScrollText,
  Settings,
  Users,
  Search,
  Plus,
  X,
  RefreshCw,
} from "lucide-react";
import {
  api,
  ApiError,
  go,
  rows,
  type EventLog,
  type State,
  type RecordRow,
} from "./data";
import { Form, Field, Credentials, NewAssessment, NewRepo } from "./Forms";
import { Brand } from "./Landing";
import {
  Dashboard,
  Comparison,
  AssessmentView,
  Explorer,
  FindingView,
  History,
  Logs,
  Empty,
} from "./Records";
const links = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["repositories", "Repositories", FolderGit2],
  ["assessments", "Assessments", ClipboardList],
  ["findings", "Findings", ListChecks],
  ["compare", "Compare", GitCompare],
  ["reports", "Reports", FileChartColumn],
  ["logs", "Audit log", ScrollText],
  ["members", "Members", Users],
  ["account", "Account", Settings],
] as const;
const titles: Record<string, string> = {
  ...Object.fromEntries(links),
  add: "Add repository",
  new: "New assessment",
  assessment: "Assessment details",
  repo: "Repository details",
  finding: "Finding review",
};
// Exports write activity on the server without changing the cached workspace.
// Fetch the log when it opens so those events appear immediately.
function AuditLog({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0);
  const size = 50;
  const { data, error, refetch } = useQuery<EventLog[]>({
    queryKey: ["logs", userId, offset],
    queryFn: () => api("logs?offset=" + offset + "&limit=" + (size + 1)),
    gcTime: 0,
    retry: false,
  });
  if (error)
    return (
      <div role="alert">
        {error.message} <button onClick={() => refetch()}>Retry</button>
      </div>
    );
  if (!data) return <div role="status">Loading activity…</div>;
  return (
    <>
      <div className="bar">
        <p>Page {offset / size + 1} · Newest first</p>
        <div className="actions">
          {offset > 0 && (
            <button onClick={() => setOffset(offset - size)}>Previous</button>
          )}
          {data.length > size && (
            <button onClick={() => setOffset(offset + size)}>Next</button>
          )}
        </div>
      </div>
      <Logs events={data.slice(0, size)} />
    </>
  );
}
function Content({
  s,
  page,
  id,
  list,
}: {
  s: State;
  page: string;
  id: string;
  list: RecordRow[];
}) {
  const { user, repositories, assessments } = s;
  const write = user.role !== "viewer";
  const repo = repositories.find((r) => r.id === id);
  const a = assessments.find((a) => a.id === id);
  const f = list.find((f) => f.id === id);
  switch (page) {
    case "dashboard":
      return <Dashboard s={s} list={list} />;
    case "add":
      if (write)
        return (
          <div className="panel narrow">
            <NewRepo />
          </div>
        );
      break;
    case "new":
      if (write)
        return (
          <div className="panel narrow">
            <NewAssessment state={s} id={id} />
          </div>
        );
      break;
    case "repositories":
      return !repositories.length ? (
        <Empty>No repositories yet</Empty>
      ) : (
        <ul className="list">
          {repositories.map((r) => (
            <li key={r.id}>
              <div>
                <a className="link" href={"#repo/" + r.id}>
                  {r.name}
                </a>
                <p>{r.language}</p>
              </div>
              <span>
                {assessments.filter((a) => a.repository_id === r.id).length}{" "}
                assessments
              </span>
            </li>
          ))}
        </ul>
      );
    case "repo":
      if (repo)
        return (
          <>
            <article className="panel stack">
              <h2>{repo.name}</h2>
              <p>{repo.language}</p>
              <p>{repo.description}</p>
            </article>
            <h2>Assessment history</h2>
            <History
              s={s}
              items={assessments.filter((a) => a.repository_id === repo.id)}
            />
            <h2>Reported findings</h2>
            <Explorer list={list.filter((f) => f.repo.id === id)} />
          </>
        );
      break;
    case "assessments":
    case "reports":
      return <History s={s} exports={page === "reports"} />;
    case "assessment":
      if (a)
        return (
          <AssessmentView
            s={s}
            a={a}
            list={list.filter((f) => f.assessment.id === id)}
          />
        );
      break;
    case "findings":
      return <Explorer list={list} initial={id} />;
    case "finding":
      if (f) return <FindingView key={f.version} s={s} f={f} />;
      break;
    case "compare":
      return <Comparison s={s} />;
    case "logs":
      return <AuditLog userId={user.id} />;
    case "members":
      if (user.role === "admin")
        return (
          <div className="pair">
            <div>
              <h2>Workspace members</h2>
              <ul className="list">
                {s.members.map((m) => (
                  <li key={m.id}>
                    <div>
                      {m.name}
                      <p>{m.email}</p>
                    </div>
                    {m.role}
                  </li>
                ))}
              </ul>
            </div>
            <section className="panel stack">
              <h2>Add member</h2>
              <Form path="members" label="Add member">
                <Credentials />
                <label>
                  Role
                  <select name="role">
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                  </select>
                </label>
              </Form>
            </section>
          </div>
        );
      break;
    case "account":
      return (
        <div className="pair">
          <div className="stack">
            <h2>{user.name}</h2>
            <p>
              {user.email} · {user.role}
            </p>
            <Form path="logout" label="Sign out" done={() => go("home")} />
          </div>
          <section className="panel stack">
            <h2>Change password</h2>
            <Form path="password" label="Update password">
              <Field
                label="Current password"
                name="current"
                type="password"
                max={128}
              />
              <Field
                label="New password (12+ characters)"
                name="password"
                type="password"
                max={128}
              />
            </Form>
          </section>
        </div>
      );
  }
  return (
    <a className="link" href="#dashboard">
      Record unavailable. Return to dashboard
    </a>
  );
}
export default function Workspace({ route }: { route: string }) {
  const [page, id] = route.split("/");
  const [light, theme] = useState(
    () => localStorage.getItem("theme") === "light",
  );
  const [toggle, collapse] = useState(false),
    [text, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    data: s,
    error,
    refetch,
    isFetching,
  } = useQuery<State, ApiError>({
    queryKey: ["workspace"],
    queryFn: () => api("state"),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const list = useMemo(() => (s ? rows(s) : []), [s]);
  function launch() {
    search("");
    dialog.current?.showModal();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        launch();
      }
      if (e.key === "Escape") collapse(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    dialog.current?.close();
    if (window.innerWidth <= 800) collapse(false);
  }, [route]);
  if (error || !s)
    return (
      <main className="auth">
        <section className="panel stack">
          <Brand />
          {error ? (
            error.status === 401 ? (
              <a className="btn primary" href="#login">
                Sign in to continue
              </a>
            ) : (
              <>
                <p role="alert">{error.message}</p>
                <button onClick={() => refetch()}>Retry</button>
              </>
            )
          ) : (
            <div className="loading" role="status">
              Loading workspace…
            </div>
          )}
        </section>
      </main>
    );
  const menu = links.filter(
    ([path]) => path !== "members" || s.user.role === "admin",
  );
  const choices = [
    ...menu.map(([url, title]) => ({ url, title })),
    ...s.repositories.map((r) => ({ url: "repo/" + r.id, title: r.name })),
    ...s.assessments.map((a) => ({
      url: "assessment/" + a.id,
      title: "Revision · " + a.revision,
    })),
    ...list.map((f) => ({
      url: "finding/" + f.id,
      title: f.title + " · " + f.file + " · " + f.assessment.revision,
    })),
  ]
    .filter((c) => c.title.toLowerCase().includes(text.toLowerCase()))
    .slice(0, 30);
  const addRepo = page === "repositories" || !s.repositories.length;
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={
          "workspace " + (light ? "light " : "") + (toggle ? "toggle" : "")
        }
      >
        <aside>
          <Brand />
          <nav>
            {menu.map(([path, title, Icon]) => (
              <a
                key={path}
                href={"#" + path}
                aria-current={page === path ? "page" : undefined}
                onClick={() => {
                  if (window.innerWidth <= 800) collapse(false);
                }}
              >
                <Icon />
                {title}
              </a>
            ))}
          </nav>
          <a href="#account" className="profile">
            {s.user.name}
            <p>{s.user.role}</p>
          </a>
        </aside>
        {toggle && (
          <button
            className="overlay"
            aria-label="Close navigation"
            onClick={() => collapse(false)}
          />
        )}
        <div className="desk">
          <header className="bar">
            <div className="actions">
              <button
                aria-label="Toggle sidebar"
                onClick={() => collapse(!toggle)}
              >
                <PanelLeft />
              </button>
              <span className="truncate">{s.user.workspace}</span>
            </div>
            <div className="actions">
              <button aria-keyshortcuts="Control+k Meta+k" onClick={launch}>
                <Search />
                <span className="sr-only">Search workspace</span>
                <kbd>Ctrl K</kbd>
              </button>
              <button
                disabled={isFetching}
                aria-label="Refresh workspace"
                onClick={() => refetch()}
              >
                <RefreshCw />
              </button>
              <button
                aria-label="Switch theme"
                onClick={() => {
                  localStorage.setItem("theme", light ? "dark" : "light");
                  theme(!light);
                }}
              >
                {light ? <Moon /> : <Sun />}
              </button>
            </div>
          </header>
          <motion.main
            className="stack"
            key={route}
            initial={{ opacity: 0.65, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15 }}
          >
            <div className="bar">
              <h1>
                {Object.hasOwn(titles, page) ? titles[page] : "Unavailable"}
              </h1>
              {s.user.role !== "viewer" &&
                [
                  "repositories",
                  "assessments",
                  "repo",
                  "dashboard",
                  "findings",
                ].includes(page) &&
                !(page === "dashboard" && !s.repositories.length) && (
                  <a
                    className="btn primary"
                    href={
                      addRepo ? "#add" : page === "repo" ? "#new/" + id : "#new"
                    }
                  >
                    <Plus />
                    {addRepo ? "Add repository" : "New assessment"}
                  </a>
                )}
            </div>
            <Content s={s} page={page} list={list} id={id} />
          </motion.main>
        </div>
        <dialog ref={dialog} aria-label="Search workspace">
          <div className="stack">
            <div className="bar">
              <h2>Search workspace</h2>
              <button
                aria-label="Close search"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <input
              ref={(el) => {
                if (el) el.setAttribute("autofocus", "");
              }}
              aria-label="Search pages and records"
              value={text}
              onChange={(e) => search(e.target.value)}
              placeholder="Pages, repositories, revisions, findings"
              onKeyDown={(e) => {
                if (e.key === "Enter" && choices.length) {
                  dialog.current?.close();
                  go(choices[0].url);
                }
              }}
            />
            {choices.map((c) => (
              <a
                className="link"
                key={c.url}
                href={"#" + c.url}
                onClick={() => dialog.current?.close()}
              >
                {c.title}
              </a>
            ))}
            {!choices.length && <p>No matching records</p>}
          </div>
        </dialog>
      </div>
    </MotionConfig>
  );
}
