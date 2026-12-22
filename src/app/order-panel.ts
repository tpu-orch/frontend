import {BookingItem, BookingState, TravelOrder} from './travel.models';
import {Component, Input, Output, EventEmitter} from '@angular/core';
import {TuiButton} from '@taiga-ui/core';

@Component({
  selector: 'app-order-panel',
  imports: [TuiButton],
  templateUrl: './order-panel.html',
  styleUrl: './order-panel.scss',
})
export class OrderPanel {
  @Input() busy = false;
  @Input() error = '';
  @Output() cancelRequested = new EventEmitter<void>();
  @Input({required: true}) order!: TravelOrder;
  private readonly labels: Record<NonNullable<BookingItem['serverStatus']>, string> = {
    NOT_STARTED: 'Ожидает очереди',
    IN_PROGRESS: 'Бронируется',
    RESERVED: 'Забронировано',
    REJECTED: 'Бронирование отклонено',
    FAILED: 'Ошибка бронирования',
    CANCELLATION_IN_PROGRESS: 'Отменяется',
    CANCELLED: 'Отменено',
    CANCELLATION_FAILED: 'Ошибка отмены',
  };
  private readonly cachedLabels: Record<BookingState, string> = {
    booked: 'Забронировано', pending: 'В процессе', error: 'Ошибка', cancelled: 'Отменено',
  };
  readonly assets = {
    flight: ['imgVector7', 'imgPlaneIcon'], hotel: ['imgVector10', 'imgGroup'],
    insurance: ['imgVector15', 'imgShieldIcon'], transfer: ['imgVector18', 'imgGroup1'],
  };
  get state() { return this.order.state; }
  stepLabel(item: BookingItem): string {
    return item.serverStatus ? this.labels[item.serverStatus] : this.cachedLabels[item.state];
  }
  cancel(): void {
    if (!this.busy && this.order.canCancel) this.cancelRequested.emit();
  }
}
