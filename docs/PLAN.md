# NullTrace implementation checklist

Scope is management of previously assessed issues. No code collection, detection, analysis jobs, automated exploit testing or automated source modification.

- [x] Inspect workspace, tooling and resources. Choose a single API process, local SQLite and optional PostgreSQL.
- [x] Define /api contracts for sessions, repositories, assessment imports, findings, decisions and exports.
- [x] Implement tenant membership, password and session lifecycle, input limits, migrations and event log.
- [x] Accept bounded assessment records and compare reported findings by repository, engine, file, title and location.
- [x] Build the responsive public site, workspace navigation, filters, status history, proposed fixes and approval.
- [x] Map imported records to their file references. Provide export formats and a command-line client.
- [x] Test API behavior, role boundaries, UI interactions, keyboard and viewport support.
- [x] Document deployment, trust boundaries and actual verification results.

## Visual direction

Obsidian #0B1018 canvas, slate #1E293B dividers, cyan #38BDF8 actions, silver #E2E8F0 copy and ice #86E7FF highlights. Manrope for the wordmark and display type, Inter for controls and reading, monospace for references.

    mark     product links       account actions
    left-aligned headline        traced topography
    primary and secondary        contour lines
    workflow steps across the content grid

    workspace rail | search and account controls
                   | title and contextual action
                   | report data and review controls

Replace a generic hero dashboard preview with a contour drawing whose reference points echo source locations. No fictional metrics. Restrict decoration to the public site. Keep tables scannable with text for every status, native inputs, focus styles and accessible horizontal overflow.
