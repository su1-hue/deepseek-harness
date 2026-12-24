/**
 * Shared-session presence for the SSO gateway build: the peers following this
 * Session as stacked avatars, plus a live "X is typing…" line. The gateway's
 * /api/presence SSE channel carries per-session online and typing rosters
 * (each a `{sub,name,email}` record); this header widget renders them. The
 * widget renders nothing when the build is not served behind the gateway, so
 * it is inert for self-hosted instances.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './session-presence.module.css'

type SessionPresenceProps =
  PropsRuntime<'conversation.session.header.utilities'> & PropsLocale<'workspace'>

interface PresenceUser {
  sub: string
  name: string
  email: string
}

interface PresenceEvent {
  type?: string
  sessionId?: string
  online?: PresenceUser[]
  typing?: PresenceUser[]
  sub?: string
  active?: boolean
  shared?: { sessionId?: string; online?: PresenceUser[]; typing?: PresenceUser[] }[]
}

/** The SSO identity the page gateway injected, when this build runs behind one. */
function ssoSelf(): { sub?: string; username?: string } | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as Window & { __DSH_SSO__?: { sub?: string; username?: string } }).__DSH_SSO__
}

const AVATAR_COLORS = [
  '#5b8def', '#e0619a', '#3aa981', '#d99a2b', '#8b6fe8', '#d95f5f', '#4aa3c3', '#7fa650',
] as const

/** A stable hue per user so a peer's avatar keeps its color across sessions. */
function avatarColor(sub: string): string {
  let hash = 0
  for (let i = 0; i < sub.length; i += 1) hash = (hash * 31 + sub.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length] ?? AVATAR_COLORS[0]
}

function initialOf(name: string): string {
  const trimmed = name.trim()
  return trimmed === '' ? '?' : trimmed.charAt(0).toUpperCase()
}

/**
 * Header presence entry.
 * @param props - the Session seat and locale.
 * @returns avatars and the typing line, or nothing outside the gateway / alone.
 */
export function SessionPresenceWidget(props: SessionPresenceProps) {
  const self = ssoSelf()
  if (self === undefined || self.sub === undefined) return null
  return <PresenceBody {...props} selfSub={self.sub} />
}

function PresenceBody({
  sessionId, selfSub, t,
}: SessionPresenceProps & { selfSub: string }) {
  const [online, setOnline] = useState<PresenceUser[]>([])
  const [typingSubs, setTypingSubs] = useState<Set<string>>(() => new Set())
  // Bumped whenever a new sub→name lands so a typing label resolves once the
  // roster (which names the typers) has arrived.
  const [nameVersion, setNameVersion] = useState(0)
  const nameMapRef = useRef<Map<string, string>>(new Map())
  const sessionIdRef = useRef(sessionId)
  sessionIdRef.current = sessionId

  useEffect(() => {
    const source = new EventSource('/api/presence')
    const remember = (list: PresenceUser[] | undefined): void => {
      let grew = false
      for (const user of list ?? []) {
        if (user.sub !== undefined && nameMapRef.current.get(user.sub) !== user.name) {
          nameMapRef.current.set(user.sub, user.name)
          grew = true
        }
      }
      if (grew) setNameVersion(version => version + 1)
    }
    source.onmessage = (message) => {
      let event: PresenceEvent
      try {
        event = JSON.parse(message.data)
      } catch {
        return
      }
      const sid = sessionIdRef.current
      if (event.type === 'snapshot') {
        const entry = (event.shared ?? []).find(item => item.sessionId === sid)
        if (entry === undefined) return
        remember(entry.online)
        remember(entry.typing)
        setOnline((entry.online ?? []).filter(user => user.sub !== '' && user.sub !== selfSub))
      } else if (event.type === 'presence') {
        if (event.sessionId !== sid) return
        remember(event.online)
        remember(event.typing)
        setOnline((event.online ?? []).filter(user => user.sub !== '' && user.sub !== selfSub))
      } else if (event.type === 'typing') {
        const sub = event.sub
        if (event.sessionId !== sid || sub === undefined || sub === selfSub) return
        setTypingSubs((previous) => {
          const next = new Set(previous)
          if (event.active === true) next.add(sub)
          else next.delete(sub)
          return next
        })
      }
    }
    return () => { source.close() }
  }, [selfSub])

  const typingNames = useMemo(() => {
    void nameVersion
    return [...typingSubs].map(sub => nameMapRef.current.get(sub) ?? sub.slice(0, 8))
  }, [typingSubs, nameVersion])

  if (online.length === 0 && typingNames.length === 0) return null

  const visible = online.slice(0, 3)
  const overflow = online.length - visible.length
  return (
    <div className={css.wrap}>
      {online.length > 0 && (
        <div className={css.avatars} aria-label={t('presence.online', { name: online.map(u => u.name).join(', ') })}>
          {visible.map(user => (
            <span key={user.sub} className={css.avatar} style={{ background: avatarColor(user.sub) }} title={user.name}>
              {initialOf(user.name)}
            </span>
          ))}
          {overflow > 0 && <span className={css.more} title={online.slice(3).map(u => u.name).join(', ')}>+{overflow}</span>}
        </div>
      )}
      {typingNames.length > 0 && (
        <span className={css.typing} role="status">
          {t('presence.typing', { name: typingNames.join(', ') })}
        </span>
      )}
    </div>
  )
}
