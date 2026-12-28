import { expect, test } from 'vitest'
import { cleanAmount, formatMoney, parseAmount, splitEqually, toInput } from './money'

test('parses clear amounts and rejects ambiguous ones', () => {
  expect(parseAmount('9000')).toBe(900000)
  expect(parseAmount(' 9,000.5 ')).toBe(900050)
  expect(parseAmount('0.29')).toBe(29)
  for (const bad of ['', '0', '-5', '1,5', '1.234', 'abc', '9 000', '99999999999999999'])
    expect(parseAmount(bad)).toBeNull()
})

test('amount fields keep only numbers', () => {
  expect(cleanAmount('abc')).toBe('')
  expect(cleanAmount('₦9,000.50')).toBe('9000.50')
  expect(cleanAmount('12.3.45')).toBe('12.34')
  expect(cleanAmount('-5e3')).toBe('53')
})

test('formats and round-trips', () => {
  expect(formatMoney(900000, 'NGN')).toBe('₦9,000')
  expect(formatMoney(-900005, 'NGN')).toBe('−₦9,000.05')
  expect(parseAmount(toInput(123456789))).toBe(123456789)
})

test('uneven splits hand out every leftover unit', () => {
  expect(splitEqually(100, ['a', 'b', 'c'])).toEqual({ a: 34, b: 33, c: 33 })
  expect(splitEqually(1001, ['a', 'b'])).toEqual({ a: 501, b: 500 })
})
