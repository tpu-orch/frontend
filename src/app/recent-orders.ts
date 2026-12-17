import {Component, EventEmitter, Input, Output} from '@angular/core';
import {TravelOrder} from './travel.models';

@Component({
  selector: 'app-recent-orders',
  templateUrl: './recent-orders.html',
  styleUrl: './recent-orders.scss',
})
export class RecentOrders {
  @Input({required: true}) orders: TravelOrder[] = [];
  @Input() selectedId: string | null = null;
  @Output() orderSelected = new EventEmitter<TravelOrder>();
  @Input() unavailable = false;
  expanded = false;
  readonly labels = {completed: 'Выполнен', partial: 'Частично выполнен', pending: 'В процессе', cancelled: 'Отменён', failed: 'Ошибка'};
  get visibleOrders(): TravelOrder[] { return this.expanded ? this.orders : this.orders.slice(0, 3); }
  status(order: TravelOrder): keyof RecentOrders['labels'] {
    return order.state === 'booked' ? 'completed' : order.state === 'error' ? 'failed' : order.state;
  }

  route(order: TravelOrder): string { return order.route; }
  dates(order: TravelOrder): string { return order.dates || 'Даты не указаны'; }
}
