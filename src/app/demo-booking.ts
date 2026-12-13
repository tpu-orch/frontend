import {DestroyRef, Injectable, inject} from '@angular/core';
import type {BookingItem, TravelOrder} from './order-panel';

export interface DemoSettings { delay: number; probability: number; }

@Injectable({providedIn: 'root'})
export class DemoBooking {
  readonly settings: Record<BookingItem['kind'], DemoSettings> = {
    flight: {delay: 2, probability: 80},
    hotel: {delay: 2, probability: 80},
    insurance: {delay: 2, probability: 80},
    transfer: {delay: 2, probability: 80},
  };
  private readonly timers = new Map<BookingItem, ReturnType<typeof setTimeout>>();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.timers.forEach(timer => clearTimeout(timer));
      this.timers.clear();
    });
  }

  set(kind: BookingItem['kind'], field: keyof DemoSettings, value: number | null): void {
    const maximum = field === 'delay' ? 60 : 100;
    this.settings[kind][field] = Math.min(maximum, Math.max(0, Math.round(Number(value) || 0)));
  }

  // Только локальная демонстрация. Настройки фиксируются в момент отправки.
  book(order: TravelOrder, item: BookingItem): void {
    const previous = this.timers.get(item);
    if (previous !== undefined) clearTimeout(previous);
    const {delay, probability} = this.settings[item.kind];
    item.state = 'pending';
    item.time = new Date().toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
    this.timers.set(item, setTimeout(() => {
      this.timers.delete(item);
      if (!order.items.includes(item) || item.state !== 'pending') return;
      item.state = Math.random() * 100 < probability ? 'booked' : 'error';
      item.time = new Date().toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
    }, delay * 1000));
  }

  cancel(order: TravelOrder): void {
    order.items.forEach(item => {
      const timer = this.timers.get(item);
      if (timer !== undefined) clearTimeout(timer);
      this.timers.delete(item);
      item.state = 'cancelled';
    });
  }
}
