/** All money is held as whole minor units (kobo, cents), never decimals. */
export type Minor = number

export interface Friend {
  id: string
  /** What is shown everywhere. No two people have the same one. */
  name: string
  /** Archived friends keep their history but are not offered for new purchases. */
  archived: boolean
}

export interface Purchase {
  id: string
  description: string
  /** YYYY-MM-DD */
  date: string
  amount: Minor
  payerId: string
  split: 'equal' | 'custom'
  /** What each beneficiary's portion cost. May differ from `amount`; the payer absorbs the gap. */
  shares: Record<string, Minor>
}

/** direct: everyone pays whoever they owe. fewest: debts are combined into as few payments as possible. */
export type Mode = 'direct' | 'fewest'

export interface Payment {
  id: string
  date: string
  fromId: string
  toId: string
  amount: Minor
  /** The mode in use when it was paid. Missing in older data, which means fewest. */
  mode?: Mode
}

/** The person whose account this is. Their id is also in `friends`, which holds their display name. */
export interface Owner {
  id: string
  firstName: string
  /** May be empty. */
  lastName: string
}

export interface AppState {
  version: 1
  currency: string
  /** When true, custom shares must add up to the total. Missing in older data, which means false. */
  exactShares?: boolean
  /** How debts are settled. Missing in older data, which means fewest. */
  mode?: Mode
  /** Missing until they enter their name in Settings. */
  owner?: Owner
  friends: Friend[]
  purchases: Purchase[]
  payments: Payment[]
}

export interface Debt {
  fromId: string
  toId: string
  amount: Minor
}
