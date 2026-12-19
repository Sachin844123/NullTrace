import {
  ArrowRight,
  ArrowDown,
  GitPullRequest,
  FileChartColumn,
  Layers,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import Terrain from "./Terrain";

export function Brand() {
  return (
    <a className="brand" href="#home">
      <svg viewBox="0 0 38 34" aria-hidden="true">
        <path
          d="M4 31V4h4l22 26h4V3M12 31V19M26 3v12"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      </svg>
      NullTrace
    </a>
  );
}
const steps = [
  [
    Layers,
    "Organize findings",
    "Bring assessment records together by repository, revision and severity.",
  ],
  [
    GitPullRequest,
    "Review remediation",
    "Track fixes, discuss changes and capture approval from a reviewer.",
  ],
  [
    FileChartColumn,
    "Export reports",
    "Share evidence, decisions and next steps in five report formats.",
  ],
] as const;
export default function Landing() {
  const [open, setOpen] = useState(false);
  return (
    <div className="landing" id="home">
      <header>
        <div className="bound bar">
          <Brand />
          <nav className={open ? "show" : ""} onClick={() => setOpen(false)}>
            <a href="#workflow">Workflow</a>
            <a href="#reports-info">Reports</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="actions">
            <a href="#login">Sign in</a>
            <a href="#register" className="btn primary">
              Get started <ArrowRight />
            </a>
            <button
              aria-label="Toggle menu"
              aria-expanded={open}
              className="burger"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="hero">
          <div className="bound">
            <Terrain />
            <div className="intro">
              <div className="eyebrow">
                <i />
                Open-source application security
              </div>
              <h1>
                Trace the
                <br />
                <span>unseen.</span>
              </h1>
              <p>
                Turn security findings into verified fixes. Track
                vulnerabilities, review remediation and publish assessment
                reports in one workspace.
              </p>
              <div className="actions">
                <a href="#register" className="btn primary">
                  Create workspace <ArrowRight />
                </a>
                <a className="btn" href="#workflow">
                  See workflow <ArrowDown />
                </a>
              </div>
            </div>
          </div>
        </div>
        <section className="bound steps" id="workflow" aria-label="Workflow">
          {steps.map(([Icon, title, desc]) => (
            <article key={title}>
              <Icon />
              <h2>{title}</h2>
              <p>{desc}</p>
            </article>
          ))}
        </section>
        <section className="bound info" id="reports-info">
          <h2>Assessment reports</h2>
          <div>
            <p>
              Use PDF or HTML for a review meeting. Export CSV for a
              spreadsheet, JSON for the full record, or SARIF for developer
              tools.
            </p>
            <a href="#register">
              Start a workspace <ArrowRight />
            </a>
          </div>
        </section>
        <section className="bound info" id="faq">
          <h2>Common questions</h2>
          <div>
            {[
              [
                "What can I import?",
                "Register a repository by name and enter an existing assessment by hand or upload a JSON array of findings. Remove sensitive values before import. Source code stays in your repository.",
              ],
              [
                "Who can approve fixes?",
                "Editors and admins can propose a fix. An admin approves the saved proposal. Changing it clears approval. Your team applies the change separately.",
              ],
              [
                "How are revisions compared?",
                "Choose two assessments from the same repository to compare reported titles, source locations, severity and status. A missing record alone cannot verify a fix.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="bound bar">
        <Brand />
        <a href="#home">Back to top ↑</a>
      </footer>
    </div>
  );
}
