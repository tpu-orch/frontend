import {Component, EventEmitter, Input, Output} from '@angular/core';
import {TravelOrder} from './order-panel';

@Component({
  selector: 'app-recent-orders',
  templateUrl: './recent-orders.html',
  styleUrl: './recent-orders.scss',
})
export class RecentOrders {
  @Input({required: true}) orders: TravelOrder[] = [];
  @Input() selectedId: number | null = null;
  @Output() orderSelected = new EventEmitter<TravelOrder>();
  expanded = false;
  readonly labels = {completed: 'Выполнен', partial: 'Частично выполнен', pending: 'В процессе', cancelled: 'Отменён', failed: 'Ошибка'};
  get visibleOrders(): TravelOrder[] { return this.expanded ? this.orders : this.orders.slice(0, 3); }
  status(order: TravelOrder): keyof RecentOrders['labels'] {
    const states = order.items.map(item => item.state);
    if (!states.length) return 'pending';
    if (states.every(state => state === 'cancelled')) return 'cancelled';
    if (states.every(state => state === 'booked')) return 'completed';
    if (states.includes('pending')) return 'pending';
    if (states.includes('booked')) return 'partial';
    return 'failed';
  }
  route(order: TravelOrder): string { return order.summary.split(' · ')[0]; }
  dates(order: TravelOrder): string { return order.summary.split(' · ')[1] || 'Даты не указаны'; }
}
