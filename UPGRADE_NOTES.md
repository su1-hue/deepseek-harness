# UPGRADE NOTES — DSH upgrade for su1-hue fork

Started: 2026-12-24 (Asia/Calcutta). Working checkout: `/home/realmont/services/deepseek-harness`
(origin = `su1-hue/deepseek-harness` fork, upstream = `deepseek-ai/deepseek-harness`).

## Target version decision (Phase 1, verified 2026-12-24)

- Requested target: **0.4.1** — **does not exist**.
  - npm `@deepseek-ai/dsh` dist-tags: `latest=0.3.0-rc.4`, `next=0.3.0-rc.5`, `alpha=0.4.0-alpha.1`.
  - Upstream tags: newest is `dsh-v0.4.0-alpha.1`; upstream master = `e018ed8b99`
    ("Merge pull request #11071 … worktree-release-vendor-0.4.0-alpha.1", 2026-12-23).
- **Effective target: `0.4.0-alpha.1` (upstream master `e018ed8b99`)** — newest available.
  Per user instruction "don't stop anywhere, continue and finish", proceeding with this
  target instead of stopping on the missing 0.4.1. Discrepancy flagged in final report.
- Fork sync check: `origin/master` (su1-hue) == upstream master == `e018ed8b99` after
  `git fetch origin --prune` (2026-12-24). Fork is synced; not far behind. No STOP.
- Note: local `gx10` branch already merged `dsh-v0.4.0-alpha.1` today (merge commit
  `d77b7282d3`, 18:36 +0530, post-merge fixup `9b13b2ed03`).

## Environment map (Phase 0/1 facts)

### Live service architecture (port 12344)

```
browser → https://12344.vr2.in
        → cloudflared tunnel (system service, /etc/cloudflared/config.yml, token auth)
        → 127.0.0.1:12344
        → dsh-gateway.py  (systemd user unit: dsh-gateway.service)
             - OIDC (Authentik) authorization-code + PKCE, JWKS/RS256 verify
             - auto-provisions local user per Authentik sub; roles admin/user
             - spawns ONE `dsh web` per user on ports 12500–12599
               (DSH_HOME=/home/realmont/.dsh-users/<sub>/)
             - reverse-proxies HTTP + WS to the owner's instance,
               injecting the instance auth cookie server-side
             - admin "view as user" with audit log; Origin CSRF; rate-limited /auth/*
        → per-user dsh web instance (HARNESS_DIR=/home/realmont/services/dsh-prod,
          CLI_ENTRY=apps/cli/src/bin.ts, NODE_BIN=node v24.22.1, --import tsx/esm)
```

- **Production code checkout: `/home/realmont/services/dsh-prod`** at `347d847b74`
  (2026-12-13, "web-app: ASH branding", version `0.2.1-rc.3`, describe
  `pre-sso-baseline-11-g347d847b74`) — same commit as `origin/gx10` tip pre-today.
  The fork checkout is NOT the live runtime.
- SSO login endpoint: `https://12390.vr2.in` → 127.0.0.1:12390 → docker
  `authentik-server-1` (ghcr.io/goauthentik/server:2026.8.5, 9000; TLS 12391→9443),
  issuer `https://12390.vr2.in/application/o/deepseek-harness`,
  admin group `deepseek-admins`, admin email su1@vr2.in.
- Gateway config: `~/.dsh-sso/config.env` (contains OIDC_CLIENT_SECRET, SESSION_SECRET,
  FERNET_KEY — never printed/committed). State: `~/.dsh-sso/{users,shares,senders,
  instances,revoked,tokens}.json`, `audit.log`, `template-home/`.
- Old generation (superseded, not running): `deepseek-harness.service`
  (single `dsh web` on 12345 from the fork checkout) + `deepseek-harness-proxy.service`
  (`dsh-proxy.py`, auto-login TCP pipe 12344→12345). Neither log file exists in /tmp;
  12345 not listening. Kept on disk as units + scripts.
- "DeepSeek proxy on 12345" (user's description) = the old
  `deepseek-harness.service`/`dsh-proxy.py` pair; the live entry point is the SSO
  gateway on 12344. 12345 is not in the cloudflared ingress (not publicly exposed).
- Per-user DSH homes: 16 dirs under `~/.dsh-users/<uuid>/` (profiles/sessions/
  storages/workspaces/attachments). Default home `~/.dsh` also exists.
- Live user instances at snapshot time (instances.json): ports 12510, 12532, 12539,
  12548, 12589 (12589 = this session's user 95212317-…).

### Other local services (must not disturb)

phplist (8080/1025/8025 docker), authentik (12390/12391 docker), tesla2used-mysql
(3307), hrms (20007 docker), agentia stack (12300 agent, 12333, 12353, 12393 on
0.0.0.0), vite dev (5173), 8000, 3000, 45367, 45674, 20241, 11000, 9230/9231.
Toolchain: Node v24.22.1 / npm 11.19.1 / pnpm 11.28.5 (user-local,
`/home/realmont/.local/lib/nodejs/node-v24.22.1-linux-arm64/bin`).

### Git state at start (2026-12-24)

- Branch `gx10-delete-session-plugin` @ `d706dce777` (WIP: delete-session plugin,
  agentia-enterprise, ASH assets, locale updates).
- **In-progress merge**: `gx10` (`9b13b2ed03`, contains 0.4.0-alpha.1) into
  `gx10-delete-session-plugin`, started 18:56 +0530, **28 unmerged files**
  (locales, workspace-controller, workspace, web-app package.json, pnpm-lock.yaml),
  ~18k other files auto-merged/staged.
- `gx10` @ `9b13b2ed03` (fast-forward over `origin/gx10` = `347d847b74`).
- `master` @ `e018ed8b99` == upstream master. `backup/pre-alpha1-20261224` @
  `3cbcf70c48`. `agentia-dsh` also present.
- Untracked: ~40 `*.bak*` files, `webos-favicon-scratch/` (ASH favicon assets),
  root `.env` (gitignored, secret — excluded from commits, included in archive).
- No stashes. SSH: `~/.ssh/gitsu1` authenticates to GitHub as **su1-hue**
  (ssh -T verified). No `github-su1` alias exists in `~/.ssh/config`; the default
  `github.com` mapping already resolves to su1-hue, so pushes use
  `git@github.com:su1-hue/deepseek-harness.git` (no config changes).

## Step log

- [x] 2026-12-24 P0/P1: environment recorded (ports, services, checkouts, homes,
      tunnel, SSO, toolchain, git state, npm dist-tags, fork sync check).
- [ ] P0: push `gx10` to su1-hue (pre-approved by user).
- [ ] P0: snapshot in-progress merge → `backup/pre-upgrade-20261224` + tag + push.
- [ ] P0: outside-repo archive (repo tree, dsh-prod, ~/.dsh, ~/.dsh-users,
      ~/.dsh-sso, .env, systemd units, proxy scripts, cloudflared config, DBs)
      + readability verification.
- [ ] P1: current-behavior tests (HTTP/WS/login) saved to log.
- [ ] P2: merge-base/feature inventory, release-notes review, trial merge,
      UPGRADE_PLAN.md.
- [ ] P3: baseline build/typecheck/lint/tests in clean worktree.
- [ ] P4: merge upstream master into `upgrade/dsh-0.4.0-alpha.1`, resolve 28
      conflicts + any new ones, plugin-ize where possible, lockfile regen.
- [ ] P5: staging on unused ports with data copy; e2e admin + 2 users.
- [ ] P6: report, deploy to 12344 (fresh backup, smoke tests, rollback ready),
      ask before pushing final result to origin.

## Hard rules (user)

- No touching live 12344 service / 12345 proxy until Phase 6 approval.
- No `git reset --hard`, `git clean`, `git push --force`, GitHub sync-fork/discard.
- No bulk conflict resolution (`-X ours/theirs`), no deleting/skipping/weakening
  tests, no disabling auth/isolation, no printing/committing secrets, no pushing
  without approval (gx10 push pre-approved by user 2026-12-24).
- Long command output → log files under `.upgrade-logs/` (kept out of commits).
