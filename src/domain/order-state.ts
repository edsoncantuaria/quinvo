import type { OrderState } from '../db/schema';

export type OrderEvent = 'accept' | 'pay' | 'complete' | 'expire' | 'cancel' | 'reopen';

/** Máquina de estados do pedido. Qualquer transição fora desta tabela é proibida. */
const TRANSITIONS: Record<OrderState, Partial<Record<OrderEvent, OrderState>>> = {
  open: { accept: 'awaiting_payment', cancel: 'cancelled' },
  awaiting_payment: { pay: 'confirmed', expire: 'expired', cancel: 'cancelled' },
  confirmed: { complete: 'completed' },
  completed: {},
  expired: { reopen: 'open' },
  cancelled: {},
};

export function nextState(state: OrderState, event: OrderEvent): OrderState | null {
  return TRANSITIONS[state][event] ?? null;
}

export const canTransition = (state: OrderState, event: OrderEvent): boolean =>
  nextState(state, event) !== null;

export type OrderGroup = 'abertos' | 'curso' | 'encerrados';
const GROUPS: Record<OrderState, OrderGroup> = {
  open: 'abertos',
  awaiting_payment: 'curso',
  confirmed: 'curso',
  completed: 'encerrados',
  expired: 'encerrados',
  cancelled: 'encerrados',
};
export const groupOf = (state: OrderState): OrderGroup => GROUPS[state];
