# Phase 7: Windows CI & Distribution — Research

**Researched:** 2026-05-11
**Domain:** GitHub Actions CI, Tauri 2.x cross-platform release, NSIS bundling, Rust/SQLite linking
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Unsigned Windows installer — accepted. Users click through SmartScreen "Unknown publisher" warning. No code-signing certificate required.
- **D-02:** Tag push trigger (`v*.*.*`) — CI kicks off on every version tag push. No manual dispatch fallback needed.
- **D-03:** Both macOS (.dmg) and Windows (.exe NSIS) artifacts uploaded to the same GitHub Release automatically.
- **D-04:** `rusqlite` already has `features = ["bundled"]` in `src-tauri/Cargo.toml`. Researcher must verify whether `tauri-plugin-sql`'s `sqlite` feature also needs `LIBSQLITE3_SYS_USE_PKG_CONFIG=0` on the Windows CI runner.

### the agent's Discretion
- PR/push compile check strategy (whether to add a separate `check` job on PRs) — standard best practice is yes; planner decides.
- Exact `tauri-action` version and matrix runner OS labels (`windows-latest`, `macos-latest`) — planner decides.
- Whether to cache Rust/npm dependencies in the workflow for faster CI — planner decides.

### Deferred Ideas (OUT OF SCOPE)
- None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| WIN-01 | User can download a Windows installer (.exe, NSIS) that installs Taxy on Windows 10+ without any manual dependency setup | NSIS 3.10 pre-installed on windows-latest; VC++ 2022 runtime pre-installed on runner and common on end-user machines; SQLite bundled statically — no DLL dependency |
| WIN-02 | GitHub Actions automatically produces a Windows build artifact on each release (no manual steps required) | `tauri-apps/tauri-action@v0` handles build + release + artifact upload; tag push trigger automates the full flow |
</phase_requirements>

---

## Summary

Phase 7 is pure CI infrastructure — one YAML file creates an automated release pipeline for Tauri 2.x targeting macOS (arm64) and Windows (NSIS .exe). No application code changes are required.

The official `tauri-apps/tauri-action@v0` GitHub Action handles the full release lifecycle: it builds the Tauri app on each matrix runner, creates or updates a GitHub Release for the pushed tag, and uploads all produced artifacts automatically. The correct major-version alias tag is `@v0` (the `v1` reference in the dev-branch README does not exist as a published tag; `v0` is confirmed current, pointing to release `action-v0.6.2` from 2026-03-14).

The critical SQLite linker question (D-04) is resolved: **no environment variables are needed**. Both `rusqlite` and `tauri-plugin-sql`'s `sqlx-sqlite` depend on the same `libsqlite3-sys` crate (version `0.28.0`, confirmed in `Cargo.lock`). Because `rusqlite = { features = ["bundled"] }` activates the `bundled` feature on that shared crate, Cargo compiles SQLite from source for the entire build — including the `sqlx` path. No `pkg-config`, no `vcpkg`, no env vars.

**Primary recommendation:** Create `.github/workflows/release.yml` with a 2-runner matrix (macos-latest arm64 + windows-latest), tag push trigger `v*.*.*`, `npm ci` for frontend deps, `tauri-action@v0` for the release, and `--bundles nsis` in the Windows runner args to produce only the NSIS .exe (skipping the MSI which requires VBScript and is not in the success criteria).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Release artifact production | CI runner (GitHub Actions) | — | Builds happen on cloud runners; no local build involvement |
| Artifact upload to GitHub Release | `tauri-action` (GitHub Action) | GitHub Releases API | Action calls API using `GITHUB_TOKEN` |
| GitHub Release creation | `tauri-action` | — | Action creates the release for the pushed tag |
| Rust compilation (Windows) | `windows-latest` runner | MSVC toolchain | windows-latest has VS2022 + MSVC |
| Rust compilation (macOS) | `macos-latest` runner | Apple clang | M-series runner (arm64) |
| SQLite static linking | Cargo `bundled` feature | `cc` crate compiles SQLite from source | No system SQLite required |
| NSIS installer packaging | Tauri CLI on windows-latest | NSIS 3.10 (pre-installed) | Tauri CLI invokes NSIS |

---

## Standard Stack

### Core
| Library/Tool | Version | Purpose | Why Standard |
|--------------|---------|---------|--------------|
| `tauri-apps/tauri-action` | `@v0` (0.6.2) | Build + release Tauri app on GitHub Actions | Official Tauri action; handles multi-platform matrix + artifact upload |
| `actions/checkout` | `@v4` | Clone repo on runner | Standard GitHub action |
| `dtolnay/rust-toolchain` | `@stable` | Install Rust stable on runner | Preferred over `actions-rs/toolchain` (maintained) |
| `actions/setup-node` | `@v4` | Node.js LTS setup | Standard; supports `cache: 'npm'` |
| `swatinem/rust-cache` | `@v2` | Cache Rust target dir between runs | Reduces build time by ~60% on cache hit |

### Supporting
| Library/Tool | Version | Purpose | When to Use |
|--------------|---------|---------|-------------|
| `actions/cache` | `@v4` | Manual dependency caching | Fallback if swatinem/rust-cache@v2 misses |

### Version verification
```bash
# tauri-action latest release (verified 2026-05-11)
# https://github.com/tauri-apps/tauri-action/releases/latest
# → action-v0.6.2 (2026-03-14)
# → floating tag: v0
```
[VERIFIED: GitHub API `repos/tauri-apps/tauri-action/releases/latest`]

---

## Architecture Patterns

### System Architecture Diagram

```
Git push v*.*.* tag
        │
        ▼
GitHub Actions trigger
        │
        ├──────────────────────────┐
        ▼                          ▼
  macos-latest runner        windows-latest runner
  (arm64)                    (x64 MSVC)
        │                          │
  checkout + node LTS        checkout + node LTS
  rust stable                rust stable
  npm ci                     npm ci
  tauri-action@v0            tauri-action@v0
  (args: --target            (args: --bundles nsis)
   aarch64-apple-darwin)          │
        │                    Cargo compile
  Cargo compile              → NSIS .exe
  → macOS .dmg                    │
        │                          │
        └──────────┬───────────────┘
                   ▼
        GitHub Release (tag = pushed tag)
        ├── Taxy_0.1.0_aarch64.dmg
        └── Taxy_0.1.0_x64-setup.exe
```

### Recommended Project Structure
```
.github/
└── workflows/
    ├── release.yml      # tag-push → build macOS + Windows → GitHub Release
    └── check.yml        # PR → compile check on windows-latest only (optional)
```

### Pattern 1: Tag-Push Release Workflow

**What:** On `push: tags: ['v*.*.*']`, matrix-build macOS and Windows, create GitHub Release, upload artifacts.
**When to use:** Every version release.

```yaml
# Source: https://v2.tauri.app/distribute/pipelines/github/
# Adapted: tag trigger (not branch), npm not yarn, macOS+Windows only, --bundles nsis on Windows

name: Release

on:
  push:
    tags:
      - 'v*.*.*'

jobs:
  release:
    permissions:
      contents: write
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: 'macos-latest'
            args: '--target aarch64-apple-darwin'
          - platform: 'windows-latest'
            args: '--bundles nsis'
    runs-on: ${{ matrix.platform }}

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: lts/*
          cache: 'npm'

      - name: Install Rust stable
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: ${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin' || '' }}

      - name: Cache Rust build
        uses: swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Install frontend dependencies
        run: npm ci

      - name: Build and release
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          tagName: ${{ github.ref_name }}
          releaseName: 'Taxy ${{ github.ref_name }}'
          releaseBody: 'See the assets to download and install.'
          releaseDraft: false
          prerelease: false
          args: ${{ matrix.args }}
```

### Pattern 2: PR Compile Check Workflow (Agent Discretion)

**What:** On every pull request, compile the app on windows-latest to catch build regressions. No artifact upload.
**When to use:** Each PR — catches Windows linker issues before they reach a release.

```yaml
# Source: https://github.com/tauri-apps/tauri-action/blob/dev/examples/test-build-only.yml (adapted)

name: Check

on:
  pull_request:

jobs:
  check:
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: 'windows-latest'
            args: '--bundles nsis'
    runs-on: ${{ matrix.platform }}

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: lts/*
          cache: 'npm'

      - name: Install Rust stable
        uses: dtolnay/rust-toolchain@stable

      - name: Cache Rust build
        uses: swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Install frontend dependencies
        run: npm ci

      - name: Build check (no release)
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          args: ${{ matrix.args }}
          # No tagName/releaseName = build only, no release created
```

### Anti-Patterns to Avoid

- **Using `tauri-action@v1`:** The `v1` tag does NOT exist. The current major alias is `@v0`. Using `@v1` will fail with "action not found". [VERIFIED: GitHub API refs/tags check]
- **Using `yarn install` instead of `npm ci`:** This project uses npm (confirmed `package-lock.json` present, no `yarn.lock`). Always use `npm ci` for reproducible installs.
- **Omitting `permissions: contents: write`:** `tauri-action` must create/update GitHub Releases. Without this permission, the action fails with a 403.
- **Using `targets: "all"` on Windows without `--bundles nsis`:** `bundle.targets: "all"` in `tauri.conf.json` will attempt to build both NSIS and MSI. The MSI (WiX) path is not needed per SC-1 and adds complexity. Use `--bundles nsis` in the Windows matrix args to override.
- **Setting `LIBSQLITE3_SYS_USE_PKG_CONFIG=0`:** Not needed. The `bundled` feature in `rusqlite` already bypasses pkg-config and compiles SQLite from source. Adding this env var is redundant and could cause confusion.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| GitHub Release creation | Custom `gh release create` shell script | `tauri-actions@v0` `tagName` + `releaseName` | tauri-action handles artifact discovery, multi-arch uploads, draft/prerelease flags, and idempotent release upsert |
| Artifact upload | `actions/upload-release-asset` | `tauri-action@v0` | Action already knows where Tauri places bundle artifacts per platform |
| NSIS installer creation | Custom NSIS script | Tauri CLI `--bundles nsis` | Tauri's bundler handles NSIS script generation, icon embedding, installer naming |
| Rust dependency caching | `actions/cache` + custom key | `swatinem/rust-cache@v2` | Handles cache keying by Cargo.lock, workspace, and OS automatically |
| SQLite static linking | `SQLITE3_LIB_DIR` env + pre-built sqlite3.lib | `rusqlite features = ["bundled"]` | Already in Cargo.toml; compiles SQLite from source — no external dependency |

**Key insight:** `tauri-action@v0` is specifically designed for the Tauri release use case. It knows the artifact paths for each platform, handles the GitHub Release API correctly across a matrix run (multiple jobs uploading to the same release), and replaces `__VERSION__` in tag/release names automatically.

---

## SQLite Linker Analysis (D-04 Resolution)

> **Verdict: No environment variables needed. The `bundled` feature is fully sufficient.**

**Dependency chain analysis** (verified from `src-tauri/Cargo.lock`):

```
rusqlite 0.31.0
  └── libsqlite3-sys 0.28.0  [features: bundled ← activated by rusqlite]

tauri-plugin-sql 2.x
  └── sqlx 0.8.0
        └── sqlx-sqlite 0.8.0
              └── libsqlite3-sys 0.28.0  [same crate]
```

**Cargo feature merging rule:** When multiple crates depend on the same crate, Cargo compiles it once with the union of all requested features. Since `rusqlite` requests `bundled`, and both `rusqlite` and `sqlx-sqlite` share `libsqlite3-sys 0.28.0` (confirmed single entry in Cargo.lock), `libsqlite3-sys` is compiled with `bundled` enabled for the whole build.

**What `bundled` does** [VERIFIED: rusqlite README]:
> "bundled uses a bundled version of SQLite. This is a good option for cases where linking to SQLite is complicated, such as Windows."
> When bundled is active, the `cc` crate compiles SQLite C source from the embedded copy — no system SQLite, no pkg-config, no vcpkg lookup.

**Result:** On `windows-latest`, the Rust compile will statically link a fresh SQLite built from source. No `libsqlite3.dll` dependency in the produced `.exe`. SC-3 ("no SQLite linker errors") and SC-4 ("no SQLite DLL missing") are satisfied by the existing `Cargo.toml`.

---

## Common Pitfalls

### Pitfall 1: `tauri-action@v1` Does Not Exist
**What goes wrong:** Workflow fails at action checkout step with "Unable to resolve action".
**Why it happens:** The dev-branch README was updated to show `@v1` in anticipation of a future release, but the published tag is still `@v0` (0.6.2).
**How to avoid:** Always use `tauri-apps/tauri-action@v0`. Verify with `gh api repos/tauri-apps/tauri-action/git/refs/tags`.
**Warning signs:** Job fails immediately in "Set up job" step.
[VERIFIED: GitHub API — `v0` tag exists, `v1` tag returns 404]

### Pitfall 2: `targets: "all"` Builds Both NSIS and MSI on Windows
**What goes wrong:** `bundle.targets: "all"` in `tauri.conf.json` triggers both NSIS and WiX (MSI) bundlers on the Windows runner. WiX requires VBScript optional feature; this can fail on some runner configurations or add unexpected artifacts to the release.
**Why it happens:** `"all"` means all supported bundle types for the current OS. On Windows, that includes nsis, msi, and app.
**How to avoid:** Pass `--bundles nsis` as the `args` for the `windows-latest` matrix entry. This restricts the Windows build to NSIS only.
**Warning signs:** Tauri CLI output shows "WiX compilation failed" or two Windows artifacts appear in the release.
[VERIFIED: Tauri docs — "targets: all or msi requires VBSCRIPT optional feature"]

### Pitfall 3: `npm install` Instead of `npm ci` in CI
**What goes wrong:** `npm install` may update `package-lock.json`, causing non-deterministic builds or even a git dirty state that confuses the workflow.
**Why it happens:** Common copy-paste from local dev instructions.
**How to avoid:** Always use `npm ci` in CI workflows — it installs exactly what's in `package-lock.json` and fails if there's a mismatch.
**Warning signs:** Build succeeds locally but fails CI, or CI installs different package versions over time.

### Pitfall 4: Missing `permissions: contents: write`
**What goes wrong:** `tauri-action` fails with HTTP 403 when trying to create or update the GitHub Release.
**Why it happens:** GitHub Actions default token permissions are read-only for repository contents.
**How to avoid:** Add `permissions: contents: write` at the job level (or workflow level).
**Warning signs:** Action step logs show "Resource not accessible by integration" or 403 error from GitHub API.
[VERIFIED: tauri-action README — permissions block shown in all examples]

### Pitfall 5: Tag Name Mismatch Between Pushed Tag and `tagName` Parameter
**What goes wrong:** tauri-action creates a release with a tag like `app-v0.1.0` but the workflow was triggered by pushing `v0.1.0`. Two separate tags/releases may appear.
**Why it happens:** The official example uses `tagName: app-v__VERSION__` which creates a new tag from the app version, independent of the git tag that triggered the workflow.
**How to avoid:** When using `push: tags:` trigger, set `tagName: ${{ github.ref_name }}` to use the exact pushed tag. Ensure `tauri.conf.json` `version` matches the git tag before pushing (e.g., tag `v0.1.0` when `tauri.conf.json` has `"version": "0.1.0"`).
**Warning signs:** Two releases appear in GitHub, or `tauri-action` tries to push a second tag.

### Pitfall 6: Rust Cache Key Collision Between macOS and Windows
**What goes wrong:** `swatinem/rust-cache@v2` may hit a cache from the wrong OS if the cache key doesn't include the runner OS.
**Why it happens:** If cache keys are configured manually without OS in the key.
**How to avoid:** Use `swatinem/rust-cache@v2` with default configuration — it automatically includes the OS, Rust version, and Cargo.lock hash in the key.
**Warning signs:** Build fails with "binary format mismatch" or linker errors on cache hit.

---

## Code Examples

### Complete release.yml (Production-Ready)

```yaml
# Source: https://v2.tauri.app/distribute/pipelines/github/ (official)
# Adapted for: npm, tag trigger, macOS arm64 + Windows NSIS only

name: Release

on:
  push:
    tags:
      - 'v*.*.*'

jobs:
  release:
    permissions:
      contents: write
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: 'macos-latest'
            args: '--target aarch64-apple-darwin'
          - platform: 'windows-latest'
            args: '--bundles nsis'

    runs-on: ${{ matrix.platform }}

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: lts/*
          cache: 'npm'

      - name: Install Rust stable
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: ${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin' || '' }}

      - name: Cache Rust build artifacts
        uses: swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Install frontend dependencies
        run: npm ci

      - name: Build app and publish release
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          tagName: ${{ github.ref_name }}
          releaseName: 'Taxy ${{ github.ref_name }}'
          releaseBody: 'Download the installer for your platform from the Assets below.'
          releaseDraft: false
          prerelease: false
          args: ${{ matrix.args }}
```

### Check Workflow (PR Compile Gate)

```yaml
# Source: https://github.com/tauri-apps/tauri-action/blob/dev/examples/test-build-only.yml (adapted)

name: Check

on:
  pull_request:

jobs:
  check-windows:
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: 'windows-latest'
            args: '--bundles nsis'

    runs-on: ${{ matrix.platform }}

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: lts/*
          cache: 'npm'

      - name: Install Rust stable
        uses: dtolnay/rust-toolchain@stable

      - name: Cache Rust build artifacts
        uses: swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Install frontend dependencies
        run: npm ci

      - name: Compile check (no release)
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        # No tagName/releaseName = build only, no GitHub Release created
        with:
          args: ${{ matrix.args }}
```

### Release Trigger Command (how to release)

```bash
# Update version in tauri.conf.json and Cargo.toml first, then:
git tag v0.2.0
git push origin v0.2.0
# → CI creates GitHub Release "Taxy v0.2.0" with macOS .dmg + Windows .exe
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `actions-rs/toolchain@v1` | `dtolnay/rust-toolchain@stable` | ~2023 | `actions-rs` is archived/unmaintained; `dtolnay` is the current standard |
| `tauri-apps/tauri-action@v0` (branch-based trigger) | `tauri-apps/tauri-action@v0` (tag-based trigger) | Configurable | Tag trigger aligns with "release on version tag" pattern |
| `yarn install` | `npm ci` | N/A (project-specific) | This project uses npm, not yarn |
| `actions/setup-node@v1` | `actions/setup-node@v4` | 2023 | v4 supports `cache: 'npm'` directly |

**Deprecated/outdated:**
- `actions-rs/toolchain@v1`: The `actions-rs` org is archived. Use `dtolnay/rust-toolchain@stable` instead.
- `tauri-action@v1` reference in tauri-action dev README: Tag doesn't exist yet — use `@v0`.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Fresh Windows 10 end-user machines have VC++ 2022 runtime pre-installed | Common Pitfalls (not listed as pitfall because it's almost universally true) | App fails to launch on rare machines without any VC++ runtime; fix by bundling VC++ redistributable via NSIS hook |
| A2 | `macos-latest` runner is arm64 (M-series) | Standard Stack / Workflow YAML | If runner changes to x86_64, arm64-targeted binary won't run on Intel Macs — add Intel matrix row |

**If this table is empty:** It's not — two low-risk assumptions flagged above.

---

## Open Questions

1. **Intel Mac support**
   - What we know: macOS-latest is arm64. Adding `--target x86_64-apple-darwin` produces a separate x86_64 .dmg.
   - What's unclear: Does the user's audience include Intel Mac users?
   - Recommendation: Planner can add an Intel macOS matrix row if needed. For circle-of-friends use, arm64-only is likely sufficient. Universal binary (`--target universal-apple-darwin`) is an option but requires both targets and increases build time.

2. **`releaseDraft: true` vs `false`**
   - What we know: `releaseDraft: false` publishes the release immediately.
   - What's unclear: User preference for reviewing artifacts before publishing.
   - Recommendation: Use `false` for fully automated releases per D-02 ("no manual steps"). If the user wants a review step, `true` requires manual publish in GitHub UI.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `gh` CLI | Local tagging + release management | ✓ | 2.92.0 | GitHub web UI |
| Node.js | Frontend build | ✓ | 20.19.6 (LTS) | — |
| npm | Dependency install | ✓ | 11.6.4 | — |
| Rust / rustc | Tauri Rust compilation | ✓ | 1.95.0 (stable) | — |
| NSIS 3.10 | Windows installer (on windows-latest runner) | ✓ (CI-side) | 3.10 | — |
| WiX 3.14.1 | Windows MSI (on windows-latest runner) | ✓ (CI-side) | 3.14.1 | N/A — using NSIS instead |
| VC++ 2022 Runtime | Windows app launch (on runner + end-user) | ✓ (runner) | 14.50 | NSIS hook to bundle VC++ redist |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None blocking.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest 4.1.5 |
| Config file | `vitest.config.ts` |
| Quick run command | `npx vitest run` |
| Full suite command | `npx vitest run --reporter=verbose` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WIN-01 | NSIS .exe installs without dependency prompts | manual smoke | — (CI artifact download + install on fresh VM) | ❌ manual-only |
| WIN-02 | CI produces artifact on tag push | smoke (CI run) | `gh release view v0.1.0 --json assets` after tag push | ❌ CI-side |

> **Note:** This phase produces no testable Rust/TypeScript code. The deliverable is a YAML workflow file. Validation is:
> 1. **YAML lint** — `npx js-yaml .github/workflows/release.yml` (syntax check)
> 2. **Dry-run build on PR** — the `check.yml` PR workflow compiles on windows-latest, proving the Windows toolchain works before a real release
> 3. **Live release smoke test** — push `v0.1.0` tag, verify release appears with both artifacts

### Sampling Rate
- **Per task commit:** `npx js-yaml .github/workflows/release.yml` (yaml syntax)
- **Per wave merge:** Trigger the `check.yml` PR workflow on a test PR targeting `main`
- **Phase gate:** Push `v0.1.0-rc1` pre-release tag; confirm both `.dmg` and `.exe` appear as release assets

### Wave 0 Gaps
- [ ] `.github/workflows/release.yml` — main deliverable; covers WIN-02
- [ ] `.github/workflows/check.yml` — PR compile gate (optional but recommended)

*(No existing test infrastructure covers CI workflow validation — YAML lint + CI execution is the validation mechanism.)*

---

## Security Domain

> `security_enforcement` not explicitly disabled — section included.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | CI uses `GITHUB_TOKEN` (scoped, auto-rotated) |
| V3 Session Management | No | Not applicable — CI pipeline |
| V4 Access Control | Yes | `permissions: contents: write` scoped minimally; no other elevated permissions |
| V5 Input Validation | No | No user input in CI pipeline |
| V6 Cryptography | No | Unsigned build (D-01); no secrets stored |

### Known Threat Patterns for CI/CD

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Dependency poisoning via compromised action | Tampering | Pin action versions to commit SHA for high-security; `@v0` floating tag is standard for Tauri action |
| `GITHUB_TOKEN` scope creep | Elevation of Privilege | Set `permissions: contents: write` only; don't use `write-all` |
| Secret exposure in logs | Information Disclosure | No secrets in this workflow beyond `GITHUB_TOKEN` (auto-managed by GitHub) |

> **D-01 (unsigned) security note:** SmartScreen will warn on first launch. This is acceptable per locked decision. Users click "Run anyway". No mitigation needed in this phase.

---

## Sources

### Primary (HIGH confidence)
- [/tauri-apps/tauri-docs] — GitHub Actions workflow template, NSIS bundler docs, bundle targets docs
- [/websites/v2_tauri_app] — Official v2.tauri.app pipeline documentation; confirmed workflow YAML
- GitHub API `repos/tauri-apps/tauri-action/releases/latest` — Confirmed latest release `action-v0.6.2` (2026-03-14)
- GitHub API `repos/tauri-apps/tauri-action/git/refs/tags` — Confirmed `v0` tag exists, `v1` does NOT exist
- `tauri-apps/tauri-action` README (dev branch + legacy/v0 branch) — Confirmed `@v0` usage
- `tauri-apps/tauri-action` action.yml (v0 tag) — Confirmed inputs/parameters
- `rusqlite` README — Confirmed `bundled` feature compiles SQLite from source, works on Windows
- `tauri-apps/tauri-plugin-sql` Cargo.toml (v2 branch) — Confirmed uses `sqlx` not `rusqlite`
- `launchbadge/sqlx` sqlx-sqlite Cargo.toml — Confirmed depends on `libsqlite3-sys`
- `src-tauri/Cargo.lock` (project) — Confirmed single `libsqlite3-sys 0.28.0` entry shared by both crates
- GitHub Actions runner images README (Windows 2022) — Confirmed NSIS 3.10, WiX 3.14.1, VC++ 2022 pre-installed

### Secondary (MEDIUM confidence)
- `tauri-apps/tauri-action` examples directory — `publish-to-auto-release.yml`, `test-build-only.yml`

### Tertiary (LOW confidence)
- A1: VC++ 2022 runtime ubiquity on end-user Windows 10+ machines — industry knowledge, not formally verified

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified via GitHub API and official docs
- Workflow YAML: HIGH — derived from official tauri-action examples with project-specific adaptations
- SQLite analysis: HIGH — verified from actual Cargo.lock + official crate documentation
- NSIS on windows-latest: HIGH — verified from actions/runner-images README
- VC++ on end-user machines: LOW — assumed common knowledge

**Research date:** 2026-05-11
**Valid until:** 2026-08-11 (90 days; tauri-action/runner-images update frequently, re-verify action version before next release phase)
