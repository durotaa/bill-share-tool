import { useLayoutEffect, useRef, useState } from 'react'
import type { Tab } from '../App'

interface Step {
  title: string
  text: string
  tab: Tab
  /** What to highlight on that screen. */
  target: string
  /** Used when the target isn't there yet, such as Mark as paid when nobody owes anything. */
  otherwise?: { target: string; note: string }
}

const CURRENT_TAB = 'nav [aria-current]'

const STEPS: Step[] = [
  {
    title: 'Add your friends',
    text: 'Add everyone you share costs with here. You only do this once per person.',
    tab: 'Friends',
    target: 'main .add-friend',
  },
  {
    title: 'Add a purchase',
    text: 'Tap this when someone pays for something. Enter the total, who paid and who it was for, then type each share or split it equally.',
    tab: 'Settle up',
    target: 'header .add',
  },
  {
    title: 'See who pays whom',
    text: 'This is the fewest payments that clear everything. Open a line under Why? to see the purchases behind it.',
    tab: 'Settle up',
    target: '.transfers li',
    otherwise: { target: CURRENT_TAB, note: 'Payments appear here once someone owes money.' },
  },
  {
    title: 'Mark as paid',
    text: 'Tap Mark as paid when someone sends the money. You can enter part of the amount. Check it first, because it can’t be changed after saving.',
    tab: 'Settle up',
    target: '.transfers button',
    otherwise: { target: CURRENT_TAB, note: 'The button appears here once someone owes money.' },
  },
  {
    title: 'Share the balance',
    text: 'Tap Share card to send a link, picture or message. A link always shows the latest settlement. Sign in to make one.',
    tab: 'Settle up',
    target: '.share-button',
    otherwise: { target: CURRENT_TAB, note: 'The button appears here after your first purchase.' },
  },
  {
    title: 'Look back in History',
    text: 'Every purchase and payment is listed here. You can edit a purchase, but payments stay locked.',
    tab: 'History',
    target: CURRENT_TAB,
  },
]

const GAP = 8

/** Points at each main feature in turn, on the real screen. */
export function Walkthrough({ onTab, onClose }: { onTab: (tab: Tab) => void; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const [missing, setMissing] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const step = STEPS[index]
  const last = index === STEPS.length - 1

  const go = (next: number) => {
    onTab(STEPS[next].tab)
    setIndex(next)
  }

  useLayoutEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
    return () => el.close()
  }, [])

  useLayoutEffect(() => {
    const find = () => {
      const target = document.querySelector(step.target)
      return target ?? (step.otherwise ? document.querySelector(step.otherwise.target) : null)
    }
    const place = () => {
      setMissing(!document.querySelector(step.target))
      const target = find()
      if (!target) return
      const box = target.getBoundingClientRect()
      Object.assign(ring.current!.style, {
        left: `${box.left - GAP}px`,
        top: `${box.top - GAP}px`,
        width: `${box.width + GAP * 2}px`,
        height: `${box.height + GAP * 2}px`,
      })
      const { offsetWidth: width, offsetHeight: height } = card.current!
      const below = box.bottom + GAP * 2.5
      const above = box.top - GAP * 2.5 - height
      const fitsBelow = below + height <= innerHeight - GAP
      const left = box.left + box.width / 2 - width / 2
      // Kept on screen, even if that means covering part of a very tall target.
      const clamp = (n: number, most: number) => Math.max(GAP, Math.min(n, most - GAP))
      card.current!.style.top = `${clamp(fitsBelow ? below : above, innerHeight - height)}px`
      card.current!.style.left = `${clamp(left, innerWidth - width)}px`
    }
    const found = find()
    if (found) {
      found.scrollIntoView({ block: 'center' })
      const { top, bottom } = found.getBoundingClientRect()
      // On a short screen neither side has room for the card, so move the target to the top.
      if (Math.max(top, innerHeight - bottom) < card.current!.offsetHeight + GAP * 4) window.scrollBy(0, top - GAP * 2)
    }
    place()
    // The page can still move, for example when the phone turns or someone else's purchase arrives.
    const watch = new ResizeObserver(place)
    watch.observe(document.body)
    watch.observe(card.current!)
    window.addEventListener('scroll', place)
    window.addEventListener('resize', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [step])

  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-label="How it works"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="ring" ref={ring} />
      <div className="tour-card" ref={card}>
        <div aria-live="polite">
          <p className="muted">Step {index + 1} of {STEPS.length}</p>
          <h2>{step.title}</h2>
          <p>{step.text}</p>
          {missing && step.otherwise && <p className="muted">{step.otherwise.note}</p>}
        </div>
        <div className="buttons">
          {!last && <button className="link" onClick={onClose}>Skip</button>}
          {index > 0 && <button onClick={() => go(index - 1)}>Back</button>}
          <button className="primary" autoFocus onClick={() => (last ? onClose() : go(index + 1))}>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
