/**
 * agentiaDSH home resolution. The plugin state (policy, audit log, pending
 * consent queue) lives in `~/.dsh-agentia` by default; the `AGENTIA_HOME`
 * environment variable overrides it (tests, multi-user deployments).
 * @module @agentia/dsh-agentia-host/paths
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Resolve the agentiaDSH home directory.
 * @returns the home path (existing or not — the writer creates it).
 */
export function agentiaHome(): string {
  return process.env.AGENTIA_HOME ?? join(homedir(), '.dsh-agentia')
}

/** Absolute paths of the three agentiaDSH state files inside one home. */
export interface AgentiaPaths {
  /** The home directory itself. */
  home: string
  /** The share policy (JSON). */
  policy: string
  /** The append-only audit log (JSONL). */
  log: string
  /** The pending consent queue (JSON array). */
  pending: string
}

/**
 * Build the three state-file paths for one home.
 * @param home - the agentiaDSH home directory.
 * @returns the policy, log, and pending paths.
 */
export function pathsOf(home: string): AgentiaPaths {
  return {
    home,
    policy: join(home, 'policy.json'),
    log: join(home, 'shares.jsonl'),
    pending: join(home, 'pending.json'),
  }
}
