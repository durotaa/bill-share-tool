import { expect, test } from 'vitest'
import { explainDebt, fewestTransfers, leftOut, netBalances, pairDebts, settledByPayment, simplify, transfersFor } from './debts'
import { splitEqually } from './money'
import type { AppState, Mode, Payment, Purchase } from './types'

const people = (...ids: string[]) => ids.map((id) => ({ id, name: id, archived: false }))
let n = 100 // Ids sort in the order things were logged.
const buy = (payerId: string, amount: number, to: string[] | Record<string, number>): Purchase => ({
  id: `${n++}`,
  description: 'x',
  date: '2026-01-01',
  amount,
  payerId,
  split: Array.isArray(to) ? 'equal' : 'custom',
  shares: Array.isArray(to) ? splitEqually(amount, to) : to,
})
const pay = (fromId: string, toId: string, amount: number): Payment => ({
  id: `${n++}`,
  date: '2026-01-01',
  fromId,
  toId,
  amount,
})

const example = {
  friends: people('ada', 'ben', 'chi'),
  purchases: [buy('ada', 9000, ['ada', 'ben', 'chi']), buy('ben', 6000, ['ben', 'chi']), buy('chi', 2000, ['ada', 'chi'])],
  payments: [] as Payment[],
}

test('worked example: direct and simplified', () => {
  expect(pairDebts(example)).toEqual([
    { fromId: 'ben', toId: 'ada', amount: 3000 },
    { fromId: 'chi', toId: 'ada', amount: 2000 },
    { fromId: 'chi', toId: 'ben', amount: 3000 },
  ])
  expect(simplify(netBalances(example))).toEqual([{ fromId: 'chi', toId: 'ada', amount: 5000 }])
})

test('paying the simplified debt empties both views', () => {
  const paid = { ...example, payments: [pay('chi', 'ada', 5000)] }
  expect(simplify(netBalances(paid))).toEqual([])
  expect(pairDebts(paid)).toEqual([])
})

test('part payment leaves the rest', () => {
  const part = { ...example, payments: [pay('chi', 'ada', 2000)] }
  expect(simplify(netBalances(part))).toEqual([{ fromId: 'chi', toId: 'ada', amount: 3000 }])
})

test('payer who does not benefit, with custom shares', () => {
  const s = { friends: people('a', 'b', 'c'), purchases: [buy('a', 1000, { b: 700, c: 300 })], payments: [] }
  expect(pairDebts(s)).toEqual([
    { fromId: 'b', toId: 'a', amount: 700 },
    { fromId: 'c', toId: 'a', amount: 300 },
  ])
})

test.each([1000, 990, 1010])('shares of 1000 against a total of %i: the payer absorbs the gap', (total) => {
  const s = { friends: people('a', 'b', 'c'), purchases: [buy('a', total, { a: 300, b: 400, c: 300 })], payments: [] }
  expect(Object.fromEntries(netBalances(s))).toEqual({ a: 700, b: -400, c: -300 })
  expect(simplify(netBalances(s))).toHaveLength(2)
})

test('a pure circle needs no transfers', () => {
  const s = {
    friends: people('a', 'b', 'c'),
    purchases: [buy('a', 10, { b: 10 }), buy('b', 10, { c: 10 }), buy('c', 10, { a: 10 })],
    payments: [],
  }
  expect(simplify(netBalances(s))).toEqual([])
  expect(pairDebts(s)).toHaveLength(3)
})

test('finds separate groups that largest-first matching would miss', () => {
  const b = new Map([['a', 6], ['b', 5], ['c', 4], ['d', -9], ['e', -4], ['f', -2]])
  // {b,c,d} and {a,e,f} each balance, so four transfers are enough.
  expect(simplify(b)).toHaveLength(4)
})

function randomLedger(seed: number, size: number) {
  let x = seed + 1
  const rand = (max: number) => (x = (x * 48271) % 2147483647) % max
  const ids = Array.from({ length: size }, (_, i) => `f${i}`)
  const purchases = Array.from({ length: 1 + rand(15) }, () => {
    const to = ids.filter(() => rand(2))
    const p = buy(ids[rand(size)], 100 + rand(100000), to.length ? to : [ids[0]])
    return rand(2) ? p : { ...p, amount: p.amount + 50 - rand(100) } // Half have a rounding gap.
  })
  const payments = Array.from({ length: rand(5) }, () => {
    const from = rand(size)
    return pay(ids[from], ids[(from + 1 + rand(size - 1)) % size], 1 + rand(5000))
  })
  return { friends: people(...ids), purchases, payments }
}

test('random ledgers: balances sum to zero and both views clear them', () => {
  for (let seed = 0; seed < 300; seed++) {
    const s = randomLedger(seed, 2 + (seed % 13))
    const net = netBalances(s)
    expect([...net.values()].reduce((a, b) => a + b, 0)).toBe(0)
    const open = [...net.values()].filter(Boolean).length
    const simple = simplify(net)
    expect(simple.length).toBeLessThanOrEqual(Math.max(0, open - 1))
    for (const debts of [simple, pairDebts(s), fewestTransfers(s)]) {
      const left = new Map(net)
      for (const d of debts) {
        expect(d.amount).toBeGreaterThan(0)
        left.set(d.fromId, left.get(d.fromId)! + d.amount)
        left.set(d.toId, left.get(d.toId)! - d.amount)
      }
      expect([...left.values()].every((v) => v === 0)).toBe(true)
    }
    for (const d of pairDebts(s)) {
      const e = explainDebt(d, s)
      const total = [...e.purchases, ...e.payments].reduce((sum, i) => sum + i.amount, e.offset)
      expect(total).toBe(d.amount)
      if (!s.payments.length) expect(e.offset).toBe(0)
    }
  }
})

const direct = (p: Payment): Payment => ({ ...p, mode: 'direct' })
const brief = (debts: { fromId: string; toId: string; amount: number }[]) => debts.map((d) => `${d.fromId}>${d.toId} ${d.amount}`)

test('the mode decides who pays whom, and older data keeps the fewest transfers', () => {
  const s: AppState = { version: 1, currency: 'NGN', ...example }
  expect(brief(transfersFor(s))).toEqual(['chi>ada 5000'])
  expect(leftOut(s)).toEqual(['ben'])
  expect(brief(transfersFor({ ...s, mode: 'direct' }))).toEqual(['ben>ada 3000', 'chi>ada 2000', 'chi>ben 3000'])
  expect(leftOut({ ...s, mode: 'direct' })).toEqual([])
})

test('switching after a part payment: it counts towards debts through others', () => {
  expect(brief(pairDebts({ ...example, payments: [pay('chi', 'ada', 4000)] }))).toEqual(['ben>ada 1000', 'chi>ben 1000'])
  expect(pairDebts({ ...example, payments: [pay('chi', 'ada', 5000)] })).toEqual([])
})

test('a direct payment changes only the debt between those two people', () => {
  const circle = [buy('b', 10, { a: 10 }), buy('c', 10, { b: 10 }), buy('a', 10, { c: 10 }), buy('a', 5, { d: 5 })]
  const s = { friends: people('a', 'b', 'c', 'd'), purchases: circle, payments: [direct(pay('d', 'a', 5))] }
  expect(brief(pairDebts(s))).toEqual(['a>b 10', 'b>c 10', 'c>a 10'])
})

test('after switching, nobody who has paid is asked to pay again', () => {
  // The fewest transfers may pair people who never dealt with each other.
  const purchases = [buy('b', 10, { a: 10 }), buy('d', 10, { c: 10 })]
  const s = { friends: people('a', 'b', 'c', 'd'), purchases, payments: [pay('a', 'd', 10)] }
  expect(brief(pairDebts(s))).toEqual(['c>b 10'])
})

test('an earlier payment does not touch purchases logged later', () => {
  const s = { ...example, payments: [pay('chi', 'ada', 5000)] }
  const later = [buy('ada', 1000, { ben: 1000 }), buy('ben', 800, { chi: 800 }), buy('ada', 500, { chi: 500 })]
  expect(brief(pairDebts({ ...s, purchases: [...s.purchases, ...later] }))).toEqual(['ben>ada 1000', 'chi>ada 500', 'chi>ben 800'])
})

test('random switching: every mode clears the same balances, and settling in either finishes', () => {
  for (let seed = 0; seed < 300; seed++) {
    let s: AppState = { version: 1, currency: 'NGN', ...randomLedger(seed, 2 + (seed % 7)) }
    s = { ...s, payments: s.payments.map((p, i) => (i % 2 ? direct(p) : p)) }
    for (let turn = 0; ; turn++) {
      expect(turn).toBeLessThan(80)
      const net = netBalances(s)
      const debts = pairDebts(s)
      for (const d of debts) {
        expect(d.amount).toBeGreaterThan(0)
        net.set(d.fromId, net.get(d.fromId)! + d.amount)
        net.set(d.toId, net.get(d.toId)! - d.amount)
        const e = explainDebt(d, s)
        expect([...e.purchases, ...e.payments].reduce((sum, i) => sum + i.amount, e.offset)).toBe(d.amount)
      }
      expect([...net.values()].every((v) => v === 0)).toBe(true)
      const mode: Mode = (seed + turn) % 3 ? 'direct' : 'fewest'
      const [next] = transfersFor({ ...s, mode })
      if (!next) {
        if (mode === 'direct') break
        continue
      }
      const amount = turn < 4 ? Math.ceil(next.amount / 2) : next.amount
      s = { ...s, payments: [...s.payments, { ...pay(next.fromId, next.toId, amount), mode }] }
    }
    expect(simplify(netBalances(s))).toEqual([])
  }
})

test('until someone clears their bill, everything is combined', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = { ...randomLedger(seed, 2 + (seed % 7)), payments: [] }
    expect(fewestTransfers(s)).toEqual(simplify(netBalances(s)))
  }
})

test('after clearing, a new purchase stays between the people in it', () => {
  const start = {
    friends: people('ada', 'chi', 'ola'),
    purchases: [buy('ada', 4000, { chi: 1500, ola: 2500 })],
    payments: [pay('ola', 'ada', 2500)],
  }
  const more = (...added: Purchase[]) => ({ ...start, purchases: [...start.purchases, ...added] })
  expect(brief(fewestTransfers(start))).toEqual(['chi>ada 1500'])
  // Combined with the open bill, ola would be asked to pay ada.
  const s = more(buy('chi', 1000, { ola: 1000 }))
  expect(brief(simplify(netBalances(s)))).toEqual(['ola>ada 1000', 'chi>ada 500'])
  expect(brief(fewestTransfers(s))).toEqual(['chi>ada 1500', 'ola>chi 1000'])
  // Another purchase between the same two joins the first.
  expect(brief(fewestTransfers(more(...s.purchases.slice(1), buy('ola', 400, { chi: 400 }))))).toEqual(['chi>ada 1500', 'ola>chi 600'])
  // Paying it leaves the other bill alone.
  expect(brief(fewestTransfers({ ...s, payments: [...s.payments, pay('ola', 'chi', 1000)] }))).toEqual(['chi>ada 1500'])
})

test('without clearing first, a new purchase can still be combined', () => {
  const s = {
    friends: people('ada', 'chi', 'ola'),
    purchases: [buy('ada', 4000, { chi: 1500, ola: 2500 })],
    payments: [pay('ola', 'ada', 2000)],
  }
  const next = { ...s, purchases: [...s.purchases, buy('chi', 1000, { ola: 1000 })] }
  expect(brief(fewestTransfers(next))).toEqual(['ola>ada 1500', 'chi>ada 500'])
})

test('random use: after clearing, a new purchase never changes what outsiders pay', () => {
  let checked = 0
  for (let seed = 0; seed < 400; seed++) {
    let s: AppState = { version: 1, currency: 'NGN', ...randomLedger(seed, 3 + (seed % 5)), payments: [] }
    const later = randomLedger(seed + 1000, s.friends.length).purchases
    for (let turn = 0; turn < 12; turn++) {
      const before = fewestTransfers(s)
      if (turn % 2 === 0 && before.length) {
        const d = before[(seed + turn) % before.length]
        s = { ...s, payments: [...s.payments, pay(d.fromId, d.toId, d.amount)] }
        // The rest may be paired differently, but nobody gains a payment they had already cleared.
        const after = fewestTransfers(s)
        for (const id of [d.fromId, d.toId])
          if (before.every((x) => x === d || (x.fromId !== id && x.toId !== id)))
            expect(after.some((x) => x.fromId === id || x.toId === id)).toBe(false)
        continue
      }
      const p = { ...later[turn % later.length], id: `${n++}` }
      const inIt = new Set([p.payerId, ...Object.keys(p.shares)])
      const fresh = [...inIt].some((id) => !before.some((d) => d.fromId === id || d.toId === id) && settledByPayment(s, id))
      s = { ...s, purchases: [...s.purchases, p] }
      if (!fresh || !Object.keys(p.shares).some((id) => id !== p.payerId)) continue
      checked++
      const outside = (debts: typeof before) => brief(debts.filter((d) => !inIt.has(d.fromId) || !inIt.has(d.toId))).sort()
      expect(outside(fewestTransfers(s))).toEqual(outside(before))
    }
  }
  expect(checked).toBeGreaterThan(100)
})
