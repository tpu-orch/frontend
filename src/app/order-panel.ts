import {BookingItem, BookingKind, BookingState, TravelOrder} from './travel.models';
import {Component, Input, Output, EventEmitter} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TuiButton} from '@taiga-ui/core';
import {TuiCheckbox} from '@taiga-ui/kit';

@Component({
  selector: 'app-order-panel',
  imports: [FormsModule, TuiButton, TuiCheckbox],
  templateUrl: './order-panel.html',
  styleUrl: './order-panel.scss',
})
export class OrderPanel {
  @Input() busy = false;
  @Input() error = '';
  @Output() alternativeChosen = new EventEmitter<{kind: BookingKind; alternativeId: string}>();
  @Output() cancelRequested = new EventEmitter<void>();
  private selectedOrderId = '';
  private choices: Partial<Record<BookingKind, string>> = {};
  @Input({required: true}) order!: TravelOrder;
  activeAlternativeKind: BookingItem['kind'] | null = null;
  ngOnChanges(): void {
    if (this.selectedOrderId !== this.order.id) {
      this.selectedOrderId = this.order.id;
      this.activeAlternativeKind = null;
      this.choices = {};
    }
  }
  get activeFailedItem(): BookingItem | undefined {
    return this.order.items.find(item => item.state === 'error' && item.kind === this.activeAlternativeKind)
      ?? this.order.items.find(item => item.state === 'error');
  }
  get failedItems(): BookingItem[] { return this.order.items.filter(item => item.state === 'error'); }
  selectedAlternative(kind: BookingKind): string {
    const choice = this.choices[kind] ?? '';
    return this.order.items.find(item => item.kind === kind)?.alternatives.some(option => option.id === choice) ? choice : '';
  }
  selectAlternative(kind: BookingKind, id: string, checked: boolean): void {
    this.choices[kind] = checked ? id : '';
  }
  readonly labels: Record<BookingState, string> = {booked: 'Забронировано', pending: 'В процессе', error: 'Ошибка', cancelled: 'Отменено'};
  readonly assets = {
    flight: ['imgVector7', 'imgPlaneIcon'], hotel: ['imgVector10', 'imgGroup'],
    insurance: ['imgVector15', 'imgShieldIcon'], transfer: ['imgVector18', 'imgGroup1'],
  };
  get hasError(): boolean { return this.order.items.some(item => item.state === 'error'); }
  get state() { return this.order.state; }
  chooseAlternative(kind: BookingKind): void {
    const alternativeId = this.selectedAlternative(kind);
    if (!this.busy && alternativeId) this.alternativeChosen.emit({kind, alternativeId});
  }
  cancel(): void {
    if (!this.busy && this.order.canCancel) this.cancelRequested.emit();
  }
}
