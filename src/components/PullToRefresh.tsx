import { useEffect, useRef } from 'react'

/** How far to pull before letting go refreshes, in pixels on screen. */
const ENOUGH = 70
const MOST = 100

const installed =
  window.matchMedia('(display-mode: standalone)').matches ||
  Boolean((navigator as Navigator & { standalone?: boolean }).standalone) // iPhones

/** Browsers have this gesture, but an app opened from the home screen may not. */
export function PullToRefresh() {
  const spinner = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!installed) return
    // Stops the device adding its own bounce or refresh to the same pull.
    document.documentElement.style.overscrollBehaviorY = 'none'
    const el = spinner.current!
    let start: { x: number; y: number } | null = null
    let pulled = 0
    let refreshing = false

    const show = (distance: number) => {
      pulled = distance
      el.style.transform = `translate(-50%, ${distance}px) rotate(${distance * 3}deg)`
      el.style.opacity = String(Math.min(1, distance / ENOUGH))
      el.classList.toggle('ready', distance >= ENOUGH)
    }
    const begin = (e: TouchEvent) => {
      const free = !refreshing && e.touches.length === 1 && window.scrollY <= 0 && !document.querySelector('dialog[open]')
      start = free ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      el.classList.remove('letting-go')
    }
    const move = (e: TouchEvent) => {
      if (!start) return
      const down = e.touches[0].clientY - start.y
      const across = Math.abs(e.touches[0].clientX - start.x)
      // The first movement decides: scrolling the page or swiping sideways is not a pull.
      if (e.touches.length > 1 || (!pulled && (down < 0 || across > down))) {
        start = null
        return show(0)
      }
      if (e.cancelable) e.preventDefault()
      show(Math.min(MOST, Math.max(0, down * 0.5)))
    }
    const finish = (refresh: boolean) => {
      if (!start) return
      start = null
      el.classList.add('letting-go')
      if (!refresh || pulled < ENOUGH) return show(0)
      refreshing = true
      show(ENOUGH)
      el.classList.add('spinning')
      location.reload()
    }
    const end = () => finish(true)
    const cancel = () => finish(false)

    document.addEventListener('touchstart', begin, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', cancel)
    return () => {
      document.documentElement.style.overscrollBehaviorY = ''
      document.removeEventListener('touchstart', begin)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [])

  if (!installed) return null
  return (
    <div className="pull" ref={spinner} aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.1-5M19 3.5V8h-4.5" /></svg>
    </div>
  )
}
