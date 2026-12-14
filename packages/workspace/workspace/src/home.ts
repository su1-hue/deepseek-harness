/**
 * Minimal DeepSeek Harness home resolution for the registry's own artifact
 * cleanup. It mirrors `@deepseek-ai/dsh-home-paths` precedence — a `$DSH_HOME`
 * override (empty or whitespace-only is treated as unset), then `~/.dsh` —
 * without adding a package dependency to the workspace registry.
 * @module @deepseek-ai/dsh-workspace/src/home
 */

import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** Directory name for the default DeepSeek Harness home under the OS home. */
const DSH_HOME_DIR_NAME = '.dsh'

/** Environment variable that overrides the default DeepSeek Harness home. */
const DSH_HOME_ENV = 'DSH_HOME'

/** Expand supported tilde prefixes against the operating-system home. */
function expandHomePath(path: string): string {
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

/**
 * Resolve the DeepSeek Harness home from `$DSH_HOME` or the `~/.dsh` default.
 * An empty or whitespace-only `$DSH_HOME` is treated as unset, so a blank
 * override never resolves the home to the current working directory.
 * @param env - environment mapping to read; defaults to `process.env`.
 * @returns the normalized absolute home path.
 */
export function resolveDshHome(env: Record<string, string | undefined> = process.env): string {
  const fromEnv = env[DSH_HOME_ENV]
  const selected = fromEnv !== undefined && fromEnv.trim().length > 0 ? fromEnv : join(homedir(), DSH_HOME_DIR_NAME)
  return resolve(expandHomePath(selected))
}

/**
 * Join path segments onto the resolved DeepSeek Harness home.
 * @param segments - path segments appended to the home; an empty list returns the home itself.
 * @returns the normalized absolute joined path.
 */
export function dshHomePath(...segments: string[]): string {
  return join(resolveDshHome(), ...segments)
}
