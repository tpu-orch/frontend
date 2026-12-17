import type {ControllerBooking} from './controller.models';

export type BookingKind = 'flight' | 'hotel' | 'insurance' | 'transfer';
export type BookingState = 'booked' | 'pending' | 'error' | 'cancelled';
export type OrderState = BookingState | 'partial';
export interface Alternative { id: string; name: string; note: string; }
export interface BookingItem {
  kind: BookingKind; name: string; detail: string; dates: string;
  state: BookingState; time: string; alternatives: Alternative[];
}
export interface TravelOrder {
  id: string; summary: string; route: string; dates: string;
  state: OrderState; canCancel: boolean; items: BookingItem[];
  historyKind?: 'flight' | 'hotel';
  serverStatus?: ControllerBooking['status'];
}
export interface BookingSimulation { delaySeconds: number; successProbability: number; }
export interface CreateTripRequest {
  simulation: Record<BookingKind, BookingSimulation>;
  flight: {departureCity: string; arrivalCity: string; departureDate: string; returnDate: string | null; passengers: number};
  hotel: {city: string; name: string; checkIn: string; checkOut: string; guests: number};
  insurance: {type: string};
  transfer: {route: string; airport: string; hotel: string; date: string; time: string; cars: number};
}

// Предлагаемый контракт полной поездки для контроллера, пока не опубликован.
export interface FullTripRequest extends CreateTripRequest {
  ticketId: number;
  hotel: CreateTripRequest['hotel'] & {roomId: number; arrivalDate: string; departureDate: string};
  transfer: CreateTripRequest['transfer'] & {
    tariff_id: number; start_datetime: string;
    start_latitude: number; start_longitude: number;
    end_latitude: number; end_longitude: number;
  };
}
