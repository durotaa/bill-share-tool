import { expect, test } from 'vitest'
import { groupCard, leftOutNotes, personCard, sinceSettled } from './card'
import { splitEqually } from './money'
import { personText } from './summary'
import type { AppState, Payment, Purchase } from './types'

const buy = (id: string, date: string, payerId: string, amount: number, to: string[]): Purchase => ({
  id, date, payerId, amount, description: id, split: 'equal', shares: splitEqually(amount, to),
})
const pay = (id: string, date: string, fromId: string, toId: string, amount: number): Payment => ({ id, date, fromId, toId, amount })
const state = (purchases: Purchase[], payments: Payment[] = []): AppState => ({
  version: 1,
  currency: 'NGN',
  friends: ['Ada', 'Ben', 'Chi'].map((n) => ({ id: n, name: n, archived: false })),
  purchases,
  payments,
})
const example = [
  buy('Dinner', '2026-01-01', 'Ada', 900000, ['Ada', 'Ben', 'Chi']),
  buy('Taxi', '2026-01-02', 'Ben', 600000, ['Ben', 'Chi']),
  buy('Snacks', '2026-01-03', 'Chi', 200000, ['Ada', 'Chi']),
]
const brief = (rows: { text: string; amount: string }[]) => rows.map((r) => `${r.text} ${r.amount}`)

test('group card shows transfers, reasons and balances', () => {
  const card = groupCard(state(example))
  expect(card.total).toBe('₦5,000')
  expect(card.sections.map((s) => s.heading)).toEqual(['Who pays whom', 'Why?', 'Balances'])
  expect(brief(card.sections[0].rows)).toEqual([
    'Chi pays Ada ₦5,000',
    'Not listed, because what they owe and are owed cancels out: Ben. ',
  ])
  expect(brief(card.sections[1].rows)).toContain('Snacks, paid by Chi −₦1,000')
  expect(brief(card.sections[2].rows)).toEqual(['Ada is owed ₦5,000', 'Ben settled', 'Chi owes ₦5,000'])
})

test('personal card adds up to what they pay', () => {
  const card = personCard(state(example), 'Chi')
  expect(card.label).toBe('Chi, you owe')
  expect(brief(card.sections[0].rows)).toEqual(['Ada ₦5,000'])
  expect(brief(card.sections[1].rows)).toEqual(['Dinner ₦3,000', 'Taxi ₦3,000', 'Snacks −₦1,000', 'You owe ₦5,000'])
})

test('history from before they were last settled is left out', () => {
  const s = state([...example, buy('Fuel', '2026-02-01', 'Ada', 100000, ['Chi'])], [pay('x', '2026-01-04', 'Chi', 'Ada', 500000)])
  expect(brief(personCard(s, 'Chi').sections[1].rows)).toEqual(['Fuel ₦1,000', 'You owe ₦1,000'])
})

test('long histories are totalled, not dropped', () => {
  const many = Array.from({ length: 10 }, (_, i) => buy(`P${i}`, `2026-01-1${i}`, 'Ada', 10000, ['Chi']))
  const rows = brief(personCard(state(many), 'Chi').sections[1].rows)
  expect(rows[0]).toBe('5 earlier items ₦500')
  expect(rows).toHaveLength(7)
})

test('a payer who covered a rounding gap still gets a card that adds up', () => {
  const rounded = { ...buy('Fuel', '2026-01-01', 'Ben', 99000, ['Ben', 'Ada']), amount: 100000 }
  const card = personCard(state([rounded, buy('Rent', '2026-01-02', 'Ada', 200000, ['Ben'])]), 'Ben')
  expect(brief(card.sections[1].rows)).toEqual(['Fuel −₦495', 'Rent ₦2,000', 'You owe ₦1,505'])
})

test('message to one person', () => {
  expect(personText(state(example), 'Chi')).toBe(
    [
      'Hi Chi, to settle up please pay:',
      'Ada: ₦5,000',
      '',
      'How it adds up:',
      'Dinner: ₦3,000 (Your share, paid by Ada)',
      'Taxi: ₦3,000 (Your share, paid by Ben)',
      'Snacks: −₦1,000 (You paid ₦2,000, and your share was ₦1,000)',
      'You owe: ₦5,000',
    ].join('\n'),
  )
})

test('a card for someone who is owed, or settled', () => {
  const owed = personCard(state(example), 'Ada')
  expect(owed.label).toBe('Ada, you are owed')
  expect(owed.total).toBe('₦5,000')
  expect(owed.sections[0].heading).toBe('Who pays you')
  expect(brief(owed.sections[0].rows)).toEqual(['Chi ₦5,000'])
  expect(owed.sections[1].rows.at(-1)).toMatchObject({ text: 'You are owed', amount: '₦5,000', tone: 'credit' })
  const settled = personCard(state(example), 'Ben')
  expect(settled).toEqual({ label: 'Ben, you are settled up', total: '₦0', sections: [] })
})

test('settled group', () => {
  const card = groupCard(state(example, [pay('x', '2026-01-04', 'Chi', 'Ada', 500000)]))
  expect(card.label).toBe('Everyone is settled up')
  expect(card.sections.map((s) => s.heading)).toEqual(['Balances'])
})

test('dropping settled lines never changes the total', () => {
  const lines = [5, -5, 3, 4, -7, 2, 6].map((amount, i) => ({ id: `${i}`, date: '2026-01-01', text: '', amount }))
  expect(sinceSettled(lines).map((l) => l.amount)).toEqual([2, 6])
})

test('paying directly: the group card lists every debt', () => {
  const card = groupCard({ ...state(example), mode: 'direct' })
  expect(card.total).toBe('₦8,000')
  expect(brief(card.sections[0].rows)).toEqual(['Ben pays Ada ₦3,000', 'Chi pays Ada ₦2,000', 'Chi pays Ben ₦3,000'])
  expect(brief(card.sections[2].rows)).toEqual(['Ada is owed ₦5,000', 'Ben pays and gets the same', 'Chi owes ₦5,000'])
})

test('paying directly: someone who pays and is paid sees both', () => {
  const s: AppState = { ...state(example), mode: 'direct' }
  const card = personCard(s, 'Ben')
  expect(card).toMatchObject({ label: 'Ben, you owe', total: '₦3,000' })
  expect(card.sections.map((x) => [x.heading, ...brief(x.rows)])).toEqual([
    ['Please pay', 'Ada ₦3,000'],
    ['Who pays you', 'Chi ₦3,000'],
    ['Why?', 'You owe Ada ₦3,000', 'Dinner, paid by Ada ₦3,000'],
  ])
  expect(personText(s, 'Chi')).toContain('please pay:\nAda: ₦2,000\nBen: ₦3,000\n\nHow it adds up:\nYou owe Ada: ₦2,000\n')
  expect(personCard(s, 'Ada')).toMatchObject({ label: 'Ada, you are owed', total: '₦5,000' })
  const paid = [['Ben', 'Ada', 300000], ['Chi', 'Ada', 200000], ['Chi', 'Ben', 300000]] as const
  const payments = paid.map(([from, to, amount], i): Payment => ({ ...pay(`x${i}`, '2026-01-04', from, to, amount), mode: 'direct' }))
  expect(personCard({ ...s, payments }, 'Ben')).toEqual({ label: 'Ben, you are settled up', total: '₦0', sections: [] })
})

test('someone who has paid is told apart from someone whose debts cancel out', () => {
  // Ids sort in the order things were logged.
  const start = [buy('1', '2026-01-01', 'Ada', 900000, ['Ada', 'Ben', 'Chi']), buy('2', '2026-01-02', 'Ben', 300000, ['Chi'])]
  const cancels = 'Not listed, because what they owe and are owed cancels out: Ben.'
  expect(leftOutNotes(state(start))).toEqual([cancels])
  const more = [...start, buy('3', '2026-01-03', 'Ada', 100000, ['Ben'])]
  expect(leftOutNotes(state(more))).toEqual([])
  const paid = [pay('4', '2026-01-04', 'Ben', 'Ada', 100000)]
  expect(leftOutNotes(state(more, paid))).toEqual(['Already settled by payment: Ben.'])
  // Buying only for themselves changes nothing.
  expect(leftOutNotes(state([...more, buy('5', '2026-01-05', 'Ben', 5000, ['Ben'])], paid))).toEqual(['Already settled by payment: Ben.'])
})

test('fewest transfers: a card for someone with an old bill and a new one', () => {
  const s = state(
    [buy('1', '2026-01-01', 'Ada', 300000, ['Ben', 'Chi']), buy('3', '2026-01-03', 'Ben', 100000, ['Chi'])],
    [pay('2', '2026-01-02', 'Chi', 'Ada', 150000)],
  )
  expect(brief(groupCard(s).sections[0].rows)).toEqual(['Ben pays Ada ₦1,500', 'Chi pays Ben ₦1,000'])
  const card = personCard(s, 'Ben')
  expect(card).toMatchObject({ label: 'Ben, you owe', total: '₦1,500' })
  expect(card.sections.map((x) => [x.heading, ...brief(x.rows)])).toEqual([
    ['Please pay', 'Ada ₦1,500'],
    ['Who pays you', 'Chi ₦1,000'],
    ['Why?', 'You owe Ada ₦1,500', '1, paid by Ada ₦1,500', 'Chi owes you ₦1,000', '3, paid by you ₦1,000'],
  ])
  expect(personCard(s, 'Chi')).toMatchObject({ label: 'Chi, you owe', total: '₦1,000' })
})
