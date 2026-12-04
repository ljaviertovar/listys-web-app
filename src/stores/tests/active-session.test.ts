import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useActiveSessionStore, initActiveSession } from '@/stores/active-session'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  // Reset store to initial state
  useActiveSessionStore.setState({ sessions: [], activeSession: null, otherCount: 0, isLoaded: false })
})

afterEach(() => vi.unstubAllGlobals())

describe('useActiveSessionStore', () => {
  it('derives the newest active session and counts the others', () => {
    useActiveSessionStore.getState().setSessions([
      { id: 'older', name: 'Older', started_at: '2026-01-01T00:00:00Z' },
      { id: 'newer', name: 'Newer', started_at: '2026-01-02T00:00:00Z' },
    ])
    const { sessions, activeSession, otherCount } = useActiveSessionStore.getState()
    expect(sessions.map(session => session.id)).toEqual(['newer', 'older'])
    expect(activeSession?.id).toBe('newer')
    expect(otherCount).toBe(1)
  })

  it('removes only the completed session', () => {
    useActiveSessionStore.getState().setSessions([{ id: 'one' }, { id: 'two' }])
    useActiveSessionStore.getState().clearActiveSession('one')
    expect(useActiveSessionStore.getState().sessions.map(session => session.id)).toEqual(['two'])
    expect(useActiveSessionStore.getState().otherCount).toBe(0)
  })

  it('clearActiveSession resets session but keeps isLoaded', () => {
    useActiveSessionStore.getState().setActiveSession({ id: 's-1' })
    useActiveSessionStore.getState().clearActiveSession()
    const { activeSession, isLoaded } = useActiveSessionStore.getState()
    expect(activeSession).toBeNull()
    // clearActiveSession does NOT reset isLoaded
    expect(isLoaded).toBe(true)
  })
})

describe('initActiveSession', () => {
  it('sets session when active session exists', async () => {
    const session = { id: 'session-1', name: 'Shopping Trip', base_list_id: 'l1', started_at: '2026-01-02T00:00:00Z' }
    fetchMock.mockResolvedValue(Response.json({ data: [{ ...session, isOwned: true }, { id: 'shared-trip', isOwned: false }] }))

    await initActiveSession()

    const { activeSession, isLoaded } = useActiveSessionStore.getState()
    expect(activeSession).toEqual({ ...session, isOwned: true })
    expect(useActiveSessionStore.getState().sessions[1]).toEqual({ id: 'shared-trip', isOwned: false })
    expect(isLoaded).toBe(true)
  })

  it('sets null when no active session', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: [] }))

    await initActiveSession()

    const { activeSession, isLoaded } = useActiveSessionStore.getState()
    expect(activeSession).toBeNull()
    expect(isLoaded).toBe(true)
  })

  it('sets null when user is not authenticated', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))

    await initActiveSession()

    const { activeSession, isLoaded } = useActiveSessionStore.getState()
    expect(activeSession).toBeNull()
    expect(isLoaded).toBe(true)
  })

  it('handles errors gracefully', async () => {
    fetchMock.mockRejectedValue(new Error('network error'))

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => { })

    await initActiveSession()

    const { activeSession, isLoaded } = useActiveSessionStore.getState()
    expect(activeSession).toBeNull()
    // isLoaded is set via setActiveSession in catch block
    expect(isLoaded).toBe(true)
    expect(consoleSpy).toHaveBeenCalled()

    consoleSpy.mockRestore()
  })
})
