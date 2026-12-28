/** All money is held as whole minor units (kobo, cents), never decimals. */
export type Minor = number

export interface Friend {
  id: string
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

export interface Payment {
  id: string
  date: string
  fromId: string
  toId: string
  amount: Minor
}

export interface AppState {
  version: 1
  currency: string
  /** When true, custom shares must add up to the total. Missing in older data, which means false. */
  exactShares?: boolean
  friends: Friend[]
  purchases: Purchase[]
  payments: Payment[]
}

export interface Debt {
  fromId: string
  toId: string
  amount: Minor
}
