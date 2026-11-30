#!/usr/bin/env node
/**
 * agentiaDSH version-compatibility check.
 *
 * Reads the `dshVersions` matrix from this package's package.json and compares
 * it against the DSH version of the checkout that contains the package.
 *
 * - fails when the checkout version is below `min`;
 * - warns when the version is not in `tested[]` (run the test suite and add
 *   the version to the matrix before shipping).
 *
 * Wire it into every DSH release test: `pnpm --filter @agentia/dsh-agentia-host test:version`.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginPackage = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))
const rootPackage = JSON.parse(readFileSync(join(here, '..', '..', '..', '..', 'package.json'), 'utf8'))

const version = String(rootPackage.version ?? '')
const matrix = pluginPackage.dshVersions ?? {}
const min = String(matrix.min ?? '0.0.0')
const tested = Array.isArray(matrix.tested) ? matrix.tested.map(String) : []

/** Compare two dotted versions with an optional prerelease suffix; -1/0/1. */
function compare(a, b) {
  const parse = (v) => {
    const [core, pre] = v.split('-', 2)
    return { core: core.split('.').map(Number), pre: pre === undefined ? null : pre }
  }
  const aParsed = parse(a)
  const bParsed = parse(b)
  for (let i = 0; i < 3; i += 1) {
    const x = aParsed.core[i] ?? 0
    const y = bParsed.core[i] ?? 0
    if (x !== y) return x < y ? -1 : 1
  }
  // A release outranks its own prerelease (0.2.1 > 0.2.1-rc.3).
  if (aParsed.pre === null && bParsed.pre !== null) return 1
  if (aParsed.pre !== null && bParsed.pre === null) return -1
  if (aParsed.pre === null && bParsed.pre === null) return 0
  return aParsed.pre === bParsed.pre ? 0 : (aParsed.pre < bParsed.pre ? -1 : 1)
}

const failures = []
if (compare(version, min) < 0) {
  failures.push(`DSH ${version} is below the minimum supported version ${min}`)
}
if (version !== '' && !tested.includes(version)) {
  console.warn(`agentia-dsh: DSH ${version} is not in dshVersions.tested[] — run the suite and add it`)
}
if (failures.length > 0) {
  for (const failure of failures) console.error(`agentia-dsh: ${failure}`)
  process.exit(1)
}
console.log(`agentia-dsh: DSH ${version} OK (min ${min}, ${tested.length} tested version(s))`)
