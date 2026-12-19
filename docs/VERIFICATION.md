# Trust boundaries and verification history

## Intended operation

Use one private instance for a small team that is authorized to store the assessment records. Workspace members, including viewers, can see all evidence and download all reports for their workspace. Redact personal information and secrets upstream. Limit database, backup, local host and report access independently of the application.

| Boundary | Control | Remaining responsibility |
| --- | --- | --- |
| Browser or CLI to API | Argon2id password hashes, expiring sessions, custom write header, JSON schema and request size limits | Provide HTTPS outside loopback, protect registration, configure proxy limits and rotate credentials |
| Workspace to stored data | Tenant-scoped queries, separate roles and server-side permission checks | Restrict database credentials and enforce host access controls. Application roles do not isolate administrators of the database |
| Submitted text to review and export | Text fields, escaped output and basic masking of common credential labels | Redact before import. Protect exported files. Stored evidence remains readable |
| Review to approval | Version checks, recorded actor and time, reset approval on edits | Admins can approve their own changes. Require a second reviewer operationally when needed |
| API to event log | Application records account, import, review and export activity | No tamper-proof archival. Set backup and retention policies for the database and downloads |

No project files are loaded by reference. Repository and file names in reports are text. No changes are applied to a repository by this system.

## Local checks on 19 December 2026

- Python 3.12 on Windows. The combined test suite passed 17 cases for records, sessions, permissions, workspace separation, validation, report formats and the CLI. Starlette emitted a deprecation warning about its HTTPX test client.
- Next.js production build and TypeScript checks passed. The public page uses local fonts and a canvas illustration.
- All six frontend tests passed in the local Playwright suite with in-memory SQLite. These include a comparison unit test, three public page viewport tests and two Chrome workflows. They covered registration, repository setup, manual entry, map rendering, chart filtering, remediation approval, a review decision, all five downloads, JSON validation, comparison, search, themes, navigation, sign-out, sign-in, viewer permissions and password changes.
- No axe violations were returned by the configured checks on the final run. Public layouts were checked at 390, 820 and 1440 pixels. Nine workspace views passed page-width checks at each size. These checks do not cover every form combination.
- Docker Desktop ran PostgreSQL 17.12 and the API on the local Compose network. The setup job exited with code 0. Both Alembic and the database reported revision `0001` at head. The persistent database started empty, separate from the native SQLite workspace.
- All six checks passed again through the Docker web proxy on port 3000 using a temporary PostgreSQL database. The browser verified all five export events appeared immediately on opening the audit log. On the first run a desktop click timed out during a concurrent image build. The final run used the completed images and a 30-second action timeout.
- No Cloudflare audit skill installation, isolated audit, independent penetration test or production release was performed. These functional results are not a security certification.

## Accessibility checks

| Observation | WCAG criterion | Priority | Change |
| --- | --- | --- | --- |
| Workflow icon obscured the first mobile heading | 1.4.10 Reflow | High | Restored the mobile text inset and checked the phone screenshot |
| Hero graphic crossed the tablet description | 1.4.3 Contrast | Medium | Moved the fade away from the text and reviewed the tablet screenshot |
| Search button label obscured its visible shortcut | 2.5.3 Label in Name | Medium | Combined the accessible search text and visible shortcut in the button content |

Automated axe checks cover a subset of WCAG A and AA rules. Screen reader testing, 200% zoom, other browsers and a complete manual keyboard review remain open. See [test instructions](../CONTRIBUTING.md).
