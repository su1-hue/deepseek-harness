/**
 * Machine identity for the Agentia Enterprise license model.
 *
 * Every server running the plugin derives a stable **serial** from the
 * machine's `/etc/machine-id` (falling back to hostname + a persisted salt).
 * The serial is what the license server binds each licence key to — it is
 * the "unique identify / serial number" of a client deployment, so a key
 * activated on one server does not work on another.
 */
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Unambiguous alphabet for serial groups (no 0/O, 1/I/L). */
const SERIAL_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

/**
 * Root directory for machine-level (not per-user) enterprise state, shared by
 * every per-user instance on this host. Override with AGENTIA_ENTERPRISE_HOME.
 */
export function machineHome(): string {
  const env = process.env.AGENTIA_ENTERPRISE_HOME
  if (env) return env
  return join(homedir(), '.agentia-enterprise')
}

function readMachineId(): string {
  try {
    return readFileSync('/etc/machine-id', 'utf8').trim()
  } catch {
    return ''
  }
}

function readDmiUuid(): string {
  try {
    return readFileSync('/sys/class/dmi/id/product_uuid', 'utf8').trim()
  } catch {
    return ''
  }
}

function firstMacAddress(): string {
  try {
    for (const iface of readdirSync('/sys/class/net').sort()) {
      if (iface === 'lo') continue
      try {
        const addr = readFileSync(join('/sys/class/net', iface, 'address'), 'utf8').trim()
        if (addr && addr !== '00:00:00:00:00:00') return addr
      } catch { /* next interface */ }
    }
  } catch { /* no net sysfs */ }
  return ''
}

function diskSerials(): string {
  const out: string[] = []
  try {
    for (const dev of readdirSync('/sys/block').sort()) {
      try {
        const s = readFileSync(join('/sys/block', dev, 'device', 'serial'), 'utf8').trim()
        if (s) out.push(`${dev}:${s}`)
      } catch { /* no serial for this device */ }
    }
  } catch { /* no /sys/block */ }
  return out.join('|')
}

/**
 * Hardware fingerprint: sha256 over every identity source available on this
 * machine (OS machine-id, DMI product UUID, first NIC MAC, disk serials,
 * hostname). Different brands/models contribute different fields; the union
 * is what makes a collision across heterogeneous fleets improbable — and the
 * license server arbitrates the rare residual collision (see deriveSerial).
 */
export function collectFingerprint(): string {
  const parts = [readMachineId(), readDmiUuid(), firstMacAddress(), diskSerials(), process.env.HOSTNAME ?? '']
  return createHash('sha256').update(parts.join('|')).digest('hex')
}

/** Coarse human-readable hardware hint (brand/model) for the admin console. */
export function hardwareHint(): string {
  try {
    const vendor = readFileSync('/sys/class/dmi/id/sys_vendor', 'utf8').trim()
    const product = readFileSync('/sys/class/dmi/id/product_name', 'utf8').trim()
    return [vendor, product].filter(Boolean).join(' ')
  } catch {
    return ''
  }
}

function saltPath(): string {
  return join(machineHome(), 'salt')
}

/** Persisted per-install salt: keeps the serial stable across restarts. */
function ensureSalt(): string {
  try {
    return readFileSync(saltPath(), 'utf8').trim()
  } catch {
    const seed = randomBytes(16).toString('hex')
    mkdirSync(machineHome(), { recursive: true, mode: 0o700 })
    writeFileSync(saltPath(), seed + '\n')
    try { chmodSync(saltPath(), 0o600) } catch { /* best effort */ }
    return seed
  }
}

/**
 * Fresh collision salt: called when the license server reports that this
 * serial is already owned by a different hardware fingerprint (cloned image,
 * duplicated template). A new salt yields a NEW serial, so the machine
 * re-registers cleanly while the original owner keeps the contested serial.
 */
export function regenerateCollisionSalt(): string {
  const seed = randomBytes(16).toString('hex')
  mkdirSync(machineHome(), { recursive: true, mode: 0o700 })
  writeFileSync(saltPath(), seed + '\n')
  try { chmodSync(saltPath(), 0o600) } catch { /* best effort */ }
  return seed
}

/**
 * Derive the stable serial `SRV-XXXXX-XXXXX-XXXXX` for this machine.
 * Seed = hardware fingerprint + persisted per-install salt, so:
 *  - stable across restarts (same salt),
 *  - unique across clones (a clone that hits the server's conflict
 *    arbitration gets a fresh salt → fresh serial),
 *  - unique across brands/models (fingerprint unions all HW identity).
 */
export function deriveSerial(): string {
  const salt = ensureSalt()
  const fp = collectFingerprint()
  const digest = createHash('sha256').update(`agentia-enterprise:v2:${fp}:${salt}`).digest()
  const groups: string[] = []
  let remaining = 15
  while (remaining > 0) {
    const take = Math.min(5, remaining)
    let group = ''
    for (let i = 0; i < take; i++) {
      group += SERIAL_ALPHABET[(digest[groups.length * 5 + i] ?? 0) % SERIAL_ALPHABET.length]
    }
    groups.push(group)
    remaining -= take
  }
  return `SRV-${groups.join('-')}`
}

export interface MachineState {
  serial: string
  hostname: string
  /** License server (licence + payment) base URL. */
  server: string
  createdAt: string
  /** Hardware fingerprint hash (sent with every verify for conflict arbitration). */
  fingerprint: string
  /** Coarse brand/model hint for the admin console. */
  hwHint: string
}

export const DEFAULT_LICENSE_SERVER = 'https://license.vr2.in'

function machineStatePath(): string {
  return join(machineHome(), 'machine.json')
}

/** Load machine state, deriving the serial and default server on first run. */
export function ensureMachineState(): MachineState {
  const fingerprint = collectFingerprint()
  const hwHint = hardwareHint()
  try {
    const raw = JSON.parse(readFileSync(machineStatePath(), 'utf8')) as Partial<MachineState>
    if (raw.serial && raw.hostname && raw.server) {
      // Refresh volatile identity fields; keep the persisted serial.
      return { ...raw, fingerprint, hwHint } as MachineState
    }
  } catch { /* first run */ }
  const state: MachineState = {
    serial: deriveSerial(),
    hostname: typeof process.env.HOSTNAME === 'string' && process.env.HOSTNAME ? process.env.HOSTNAME : 'agentia-server',
    server: process.env.AGENTIA_LICENSE_SERVER ?? DEFAULT_LICENSE_SERVER,
    createdAt: new Date().toISOString(),
    fingerprint,
    hwHint,
  }
  mkdirSync(machineHome(), { recursive: true, mode: 0o700 })
  writeFileSync(machineStatePath(), JSON.stringify(state, null, 2) + '\n')
  try { chmodSync(machineStatePath(), 0o600) } catch { /* best effort */ }
  return state
}

/**
 * Re-derive the serial after a collision-salt regeneration (serial conflict
 * arbitration) and persist the refreshed machine state.
 */
export function rederiveMachineState(prev: MachineState): MachineState {
  const state: MachineState = {
    ...prev,
    serial: deriveSerial(),
    fingerprint: collectFingerprint(),
    hwHint: hardwareHint(),
  }
  saveMachineState(state)
  return state
}

/** Persist a change to the machine state (e.g. a new license server URL). */
export function saveMachineState(state: MachineState): void {
  mkdirSync(machineHome(), { recursive: true, mode: 0o700 })
  writeFileSync(machineStatePath(), JSON.stringify(state, null, 2) + '\n')
  try { chmodSync(machineStatePath(), 0o600) } catch { /* best effort */ }
}
