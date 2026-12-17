import {ControllerBooking} from './controller.models';
import {BookingItem, BookingKind, BookingState, OrderState, TravelOrder} from './travel.models';

const serviceNames: Record<ControllerBooking['steps'][number]['service'], [BookingKind, string]> = {
  ticket: ['flight', 'Авиабилеты'], hotel: ['hotel', 'Отель'], transfer: ['transfer', 'Трансфер'], insurance: ['insurance', 'Страховка'],
};

const stepStates: Record<ControllerBooking['steps'][number]['status'], BookingState> = {
  NOT_STARTED: 'pending', IN_PROGRESS: 'pending', RESERVED: 'booked',
  REJECTED: 'error', FAILED: 'error', CANCELLATION_IN_PROGRESS: 'pending',
  CANCELLED: 'cancelled', CANCELLATION_FAILED: 'error',
};

const orderStates: Record<ControllerBooking['status'], OrderState> = {
  IN_PROGRESS: 'pending', COMPENSATING: 'pending', COMPLETED: 'booked',
  FAILED: 'error', PARTIALLY_COMPENSATED: 'partial',
  CANCELLATION_IN_PROGRESS: 'pending', CANCELLED: 'cancelled',
};
const statusDescription: Record<ControllerBooking['status'], string> = {
  IN_PROGRESS: 'Бронирование выполняется', COMPENSATING: 'Отменяются уже подтверждённые услуги',
  COMPLETED: 'Все услуги подтверждены', FAILED: 'Бронирование не выполнено',
  PARTIALLY_COMPENSATED: 'Отмена подтверждённых услуг завершилась не полностью',
  CANCELLATION_IN_PROGRESS: 'Выполняется отмена заказа', CANCELLED: 'Заказ отменён',
};

// Presentation adapter only. The server status is retained verbatim as well.
export function toTravelOrder(booking: ControllerBooking, previous?: TravelOrder): TravelOrder {
  const items: BookingItem[] = booking.steps.map(step => {
    const [kind, name] = serviceNames[step.service];
    const prior = previous?.items.find(item => item.kind === kind);
    return {
      kind, name, detail: step.error?.message ?? prior?.detail ?? `Статус: ${step.status}`,
      dates: prior?.dates ?? '', state: stepStates[step.status],
      time: step.status.replaceAll('_', ' '), alternatives: prior?.alternatives ?? [],
    };
  });
  return {
    id: booking.id, summary: `${statusDescription[booking.status]} · ${previous?.route ?? 'Поездка'}`,
    route: previous?.route ?? 'Поездка', dates: previous?.dates ?? booking.createdAt,
    state: orderStates[booking.status], serverStatus: booking.status,
    canCancel: booking.status === 'COMPLETED' ||
      (booking.status === 'PARTIALLY_COMPENSATED' && booking.steps.some(step => step.status === 'CANCELLATION_FAILED')),
    items, historyKind: previous?.historyKind,
  };
}
