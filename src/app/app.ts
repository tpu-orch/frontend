import {RecentOrders} from './recent-orders';
import {OrderPanel, TravelOrder, BookingItem} from './order-panel';
import { Component, ElementRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterOutlet } from '@angular/router';
import { TuiDay } from '@taiga-ui/cdk';
import { TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat } from '@taiga-ui/core';
import { TuiDataListWrapper, TuiAvatar, TuiCheckbox, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber } from '@taiga-ui/kit';

@Component({
  selector: 'app-root',
  imports: [RecentOrders, OrderPanel, RouterOutlet, FormsModule, TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat,
    TuiDataListWrapper, TuiAvatar, TuiCheckbox, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  userName = '';
  get userInitial(): string {
    return Array.from(this.userName.trim())[0]?.toLocaleUpperCase('ru-RU') || 'И';
  }

  orderError = '';
  orders: TravelOrder[] = [];
  currentOrder: TravelOrder | null = null;
  submitted = false;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  selectOrder(order: TravelOrder): void {
    this.currentOrder = order;
  }

  get errors(): Record<string, string> {
    if (!this.submitted) return {};
    const errors: Record<string, string> = {};
    const text = (key: string, value: string | null, message: string) => {
      if (!value?.trim()) errors[key] = message;
    };
    const date = (key: string, value: TuiDay | null) => {
      if (!value) errors[key] = 'Укажите полную дату';
      else if (value.dayBefore(TuiDay.currentLocal())) errors[key] = 'Дата не должна быть в прошлом';
    };
    const quantity = (key: string, value: number | null) => {
      if (value === null || !Number.isInteger(value) || value < 1 || value > 50) errors[key] = 'Введите целое число от 1 до 50';
    };
    text('departure-city', this.departureCity, 'Выберите город отправления');
    text('arrival-city', this.arrivalCity, 'Выберите город прибытия');
    if (this.departureCity && this.departureCity === this.arrivalCity) errors['arrival-city'] = 'Города отправления и прибытия должны отличаться';
    date('departure-date', this.departureDate);
    quantity('passengers', this.passengers);
    if (this.roundTrip) {
      date('return-date', this.returnDate);
      if (this.departureDate && this.returnDate?.dayBefore(this.departureDate)) errors['return-date'] = 'Возвращение не может быть раньше вылета';
    }
    text('hotel-city', this.hotelCity, 'Выберите город');
    text('hotel-name', this.hotelName, 'Введите название отеля');
    date('check-in', this.checkIn);
    date('check-out', this.checkOut);
    if (this.checkIn && this.checkOut && !this.checkIn.dayBefore(this.checkOut)) errors['check-out'] = 'Выезд должен быть позже заезда';
    quantity('hotel-guests', this.guests);
    text('insurance-type', this.insuranceType, 'Выберите тип страховки');
    text('transfer-route', this.transferRoute, 'Выберите маршрут');
    text('transfer-airport', this.airport, 'Введите название аэропорта');
    text('transfer-hotel', this.transferHotel, 'Введите название или адрес отеля');
    date('transfer-date', this.transferDate);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(this.transferTime)) errors['transfer-time'] = 'Укажите время';
    quantity('transfer-cars', this.cars);
    return errors;
  }

  get hasErrors(): boolean { return Object.keys(this.errors).length > 0; }

  createOrder(): void {
    this.orderError = '';
    this.submitted = true;
    const errors = this.errors;
    if (Object.keys(errors).length) {
      this.orderError = 'Заполните обязательные поля и исправьте ошибки.';
      this.flightOpen = this.flightOpen || ['departure-city', 'arrival-city', 'departure-date', 'return-date', 'passengers'].some(key => errors[key]);
      this.hotelOpen = this.hotelOpen || ['hotel-city', 'hotel-name', 'check-in', 'check-out', 'hotel-guests'].some(key => errors[key]);
      this.transferOpen = this.transferOpen || Object.keys(errors).some(key => key.startsWith('transfer-'));
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const time = new Date().toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
    const items: BookingItem[] = [];
    items.push({kind: 'flight', name: 'Авиабилеты', detail: `${this.departureCity} → ${this.arrivalCity}`, dates: `${this.dateLabel(this.departureDate)}${this.roundTrip ? ' – ' + this.dateLabel(this.returnDate) : ''} · ${this.quantityLabel(this.passengers, ['пассажир', 'пассажира', 'пассажиров'])}`, state: this.flightChecked ? 'error' : 'booked', time});
    items.push({kind: 'hotel', name: 'Отель', detail: [this.hotelCity, this.hotelName.trim()].join(' · '), dates: `${this.dateLabel(this.checkIn)} – ${this.dateLabel(this.checkOut)} · ${this.quantityLabel(this.guests, ['гость', 'гостя', 'гостей'])}`, state: this.hotelChecked ? 'error' : 'booked', time});
    items.push({kind: 'insurance', name: 'Страховка', detail: this.insuranceType, dates: '', state: this.insuranceChecked ? 'error' : 'booked', time});
    items.push({kind: 'transfer', name: 'Трансфер', detail: `${this.transferRoute}${this.airport || this.transferHotel ? ' · ' + [this.airport, this.transferHotel].filter(Boolean).join(' → ') : ''}`, dates: `${this.dateLabel(this.transferDate)}${this.transferTime ? ' · ' + this.transferTime : ''} · ${this.quantityLabel(this.cars, ['машина', 'машины', 'машин'])}`, state: this.transferChecked ? 'error' : 'booked', time});
    const latest = this.orders[0];
    if (latest && JSON.stringify(latest.items.map(({kind, detail, dates, state}) => ({kind, detail, dates, state}))) === JSON.stringify(items.map(({kind, detail, dates, state}) => ({kind, detail, dates, state})))) {
      this.currentOrder = latest;
      return;
    }
    this.currentOrder = {id: (latest?.id ?? 0) + 1, summary: items[0].detail + (items[0].dates ? ' · ' + items[0].dates : ''), items};
    this.orders = [this.currentOrder, ...this.orders];
    this.submitted = false;
    this.flightOpen = this.hotelOpen = this.transferOpen = false;
  }

  hotelChecked = false;
  insuranceChecked = false;
  transferChecked = false;
  hotelOpen = false;
  transferOpen = false;
  hotelCity: string | null = null;
  hotelName = '';
  checkIn: TuiDay | null = null;
  checkOut: TuiDay | null = null;
  guests: number | null = 1;
  insuranceType = 'Базовая';
  readonly insuranceTypes = ['Базовая', 'Расширенная'];
  transferRoute = 'Аэропорт → Отель';
  readonly transferRoutes = ['Аэропорт → Отель', 'Отель → Аэропорт'];
  airport = '';
  transferHotel = '';
  transferDate: TuiDay | null = null;
  transferTime = '';
  cars: number | null = 1;

  private hotelCityEdited = false;
  private transferHotelEdited = false;

  setArrivalCity(value: string | null): void {
    this.arrivalCity = value;
    if (!this.hotelCityEdited) this.hotelCity = value;
  }

  setHotelCity(value: string | null): void {
    this.hotelCity = value;
    this.hotelCityEdited = true;
  }

  setHotelName(value: string): void {
    this.hotelName = value;
    if (!this.transferHotelEdited) this.transferHotel = value;
  }

  setTransferHotel(value: string): void {
    this.transferHotel = value;
    this.transferHotelEdited = true;
  }

  setCheckIn(value: TuiDay | null): void {
    this.checkIn = value;
    this.earliestCheckOut = (value || this.today).append({day: 1});
    if (this.checkOut?.dayBefore(this.earliestCheckOut)) this.checkOut = null;
  }

  dateLabel(value: TuiDay | null): string {
    return value ? value.toString() : 'дата';
  }

  quantityLabel(value: number | null, forms: readonly string[]): string {
    if (value === null) return '—';
    const last = value % 10;
    const teen = value % 100 >= 11 && value % 100 <= 14;
    return `${value} ${forms[teen ? 2 : last === 1 ? 0 : last >= 2 && last <= 4 ? 1 : 2]}`;
  }

  flightChecked = false;
  flightOpen = false;
  roundTrip = true;
  departureCity: string | null = null;
  arrivalCity: string | null = null;
  departureDate: TuiDay | null = null;
  returnDate: TuiDay | null = null;
  passengers: number | null = 1;
  readonly today = TuiDay.currentLocal();
  earliestCheckOut = this.today.append({day: 1});
  readonly cities = ['Москва', 'Санкт-Петербург', 'Сочи', 'Казань', 'Новосибирск', 'Калининград', 'Екатеринбург'];

  setDepartureDate(value: TuiDay | null): void {
    this.departureDate = value;
    if (value && this.returnDate?.dayBefore(value)) {
      this.returnDate = null;
    }
  }
}
