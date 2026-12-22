import type {ControllerBooking} from './controller.models';

export type BookingKind = 'flight' | 'hotel' | 'insurance' | 'transfer';
export type BookingState = 'booked' | 'pending' | 'error' | 'cancelled';
export type OrderState = BookingState | 'partial';
export interface BookingItem {
  kind: BookingKind; name: string; detail: string; dates: string;
  state: BookingState;
  serverStatus?: ControllerBooking['steps'][number]['status'];
  error?: string;
}
export interface TravelOrder {
  id: string; summary: string; route: string; dates: string;
  state: OrderState; canCancel: boolean; items: BookingItem[];
  historyKind?: 'flight' | 'hotel';
  serverStatus?: ControllerBooking['status'];
}
