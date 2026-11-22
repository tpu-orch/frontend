import {Component, Input} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TuiButton} from '@taiga-ui/core';
import {TuiCheckbox} from '@taiga-ui/kit';

export type BookingState = 'booked' | 'pending' | 'error' | 'cancelled';
export interface BookingItem {
  kind: 'flight' | 'hotel' | 'insurance' | 'transfer';
  name: string;
  detail: string;
  dates: string;
  state: BookingState;
  time: string;
}
export interface TravelOrder { historyKind?: 'flight' | 'hotel'; id: number; summary: string; items: BookingItem[]; alternativeChoices?: Partial<Record<BookingItem['kind'], string>>; }

@Component({
  selector: 'app-order-panel',
  imports: [FormsModule, TuiButton, TuiCheckbox],
  templateUrl: './order-panel.html',
  styleUrl: './order-panel.scss',
})
export class OrderPanel {
  @Input({required: true}) order!: TravelOrder;
  activeAlternativeKind: BookingItem['kind'] | null = null;
  ngOnChanges(): void {
    this.activeAlternativeKind = null;
  }
  get activeFailedItem(): BookingItem | undefined {
    return this.order.items.find(item => item.state === 'error' && item.kind === this.activeAlternativeKind)
      ?? this.order.items.find(item => item.state === 'error');
  }
  readonly alternatives: Record<BookingItem['kind'], {name: string; note: string}[]> = {
    flight: [{name: 'Прямой рейс', note: 'Без пересадок'}, {name: 'Рейс с пересадкой', note: 'Одна пересадка'}],
    hotel: [{name: 'Отель в центре', note: 'Стандартный номер'}, {name: 'Апартаменты', note: 'Отдельные апартаменты'}],
    insurance: [{name: 'Базовая страховка', note: 'Базовый вариант'}, {name: 'Расширенная страховка', note: 'Расширенный вариант'}],
    transfer: [{name: 'Такси Бизнес', note: ''}, {name: 'Индивидуальный трансфер', note: 'встреча с табличкой'}],
  };
  get failedItems(): BookingItem[] { return this.order.items.filter(item => item.state === 'error'); }
  selectedAlternative(kind: BookingItem['kind']): string {
    return this.order.alternativeChoices?.[kind] ?? this.alternatives[kind][0].name;
  }
  selectAlternative(kind: BookingItem['kind'], name: string, checked: boolean): void {
    this.order.alternativeChoices = {...this.order.alternativeChoices, [kind]: checked ? name : ''};
  }
  alternativeDescription(item: BookingItem, note: string): string {
    if (item.kind === 'transfer') {
      if (item.dates === 'дата · 1 машина') return note ? 'Дата · время · встреча с табличкой' : 'Дата · время · 1 машина';
      return [item.dates, note].filter(Boolean).join(' · ');
    }
    return [item.dates, note].filter(Boolean).join(' · ');
  }
  readonly labels: Record<BookingState, string> = {booked: 'Забронировано', pending: 'В процессе', error: 'Ошибка', cancelled: 'Отменено'};
  readonly assets = {
    flight: ['imgVector7', 'imgPlaneIcon'], hotel: ['imgVector10', 'imgGroup'],
    insurance: ['imgVector15', 'imgShieldIcon'], transfer: ['imgVector18', 'imgGroup1'],
  };
  get hasError(): boolean { return this.order.items.some(item => item.state === 'error'); }
  get state(): BookingState {
    if (this.order.items.every(item => item.state === 'cancelled')) return 'cancelled';
    return this.order.items.every(item => item.state === 'booked') ? 'booked' : 'pending';
  }
  chooseAlternative(kind: BookingItem['kind']): void {
    const choice = this.selectedAlternative(kind);
    if (!this.order.items.some(item => item.kind === kind && item.state === 'error') || !this.alternatives[kind].some(option => option.name === choice)) return;
    const time = new Date().toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
    this.order.items = this.order.items.map(item => item.kind !== kind ? item : ({...item,
      detail: item.kind === 'flight' ? `${item.detail} · ${choice}` : choice,
      state: 'booked', time,
    }));
  }
  cancel(): void {
    this.order.items = this.order.items.map(item => ({...item, state: 'cancelled'}));
  }
}
