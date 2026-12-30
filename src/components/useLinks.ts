import { useEffect, useState } from 'react'
import { loadLinks } from '../lib/cloud'
import type { ShareLink } from '../lib/links'

/** The group's share links. `links` is null until they have loaded. */
export function useLinks(signedIn: boolean) {
  const [links, setLinks] = useState<ShareLink[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Runs a request that answers with the new list. */
  const run = async (request: () => Promise<ShareLink[]>) => {
    setBusy(true)
    setError('')
    try {
      setLinks(await request())
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }
  const reload = () => run(loadLinks)

  useEffect(() => {
    if (signedIn) void reload()
  }, [signedIn])

  return { links, busy, error, run, reload }
}
