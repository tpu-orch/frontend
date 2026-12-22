import {TravelApi, apiError} from './travel-api';
import {HttpErrorResponse} from '@angular/common/http';
import {TravelOrder} from './travel.models';
import {toTravelOrder} from './booking-adapter';
import {API_CONFIG} from './api.config';
import {CITIES, cityValue} from './cities';
import {ControllerCreateRequest, HotelOption, RoomOption, TicketOption, TransferQuote, TransferRoute} from './controller.models';
import {DestroyRef} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {EMPTY, catchError, exhaustMap, filter, finalize, forkJoin, map, of, timer} from 'rxjs';
import {RecentOrders} from './recent-orders';
import {OrderPanel} from './order-panel';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiDay, TuiMonth } from '@taiga-ui/cdk';
import { TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat } from '@taiga-ui/core';
import { TuiDataListWrapper, TuiAvatar, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber } from '@taiga-ui/kit';

interface PendingBooking {
  key: string;
  body: ControllerCreateRequest;
  preview: TravelOrder;
}

const pendingBookingKey = 't-travel-pending-booking';
type StayDate = 'arrival' | 'departure';

class StayCalendar {
  month = TuiMonth.currentLocal();
  disabled: (day: TuiDay) => boolean = () => true;
  version = 0;
  loading = false;
  empty = false;
  error = '';

  reset(month: TuiMonth): number {
    this.month = month;
    this.disabled = () => true;
    this.loading = this.empty = false;
    this.error = '';
    return ++this.version;
  }
}

@Component({
  selector: 'app-root',
  imports: [RecentOrders, OrderPanel, FormsModule, TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat,
    TuiDataListWrapper, TuiAvatar, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly api = inject(TravelApi);
  private readonly destroyRef = inject(DestroyRef);
  loading = false;
  saving = false;
  connectionError = '';
  actionError = '';
  private mutationVersion = 0;
  private readonly knownIds: string[] = this.readKnownIds();
  private readonly orderSnapshots = this.readOrderSnapshots();
  ordersRequestInFlight = false;
  private pendingCreate = this.readPendingCreate();
  ticketOptions: TicketOption[] = [];
  selectedTicket: TicketOption | null = null;
  hotelOptions: HotelOption[] = [];
  selectedHotel: HotelOption | null = null;
  roomOptions: RoomOption[] = [];
  selectedRoom: RoomOption | null = null;
  transferQuote: TransferQuote | null = null;
  selectedTariffId: number | null = null;
  searchError = '';
  searching = false;
  private flightVersion = 0;
  private hotelVersion = 0;
  private roomVersion = 0;
  private transferVersion = 0;
  private readonly failedOrderIds = new Set<string>();
  private availableTickets: TicketOption[] = [];
  flightMonth = TuiMonth.currentLocal();
  flightDateDisabled: (day: TuiDay) => boolean = () => true;
  flightsLoading = false;
  noFlightDates = false;
  readonly arrivalCalendar = new StayCalendar();
  readonly departureCalendar = new StayCalendar();

  private invalidateFlight(): void {
    this.flightVersion++;
    this.flightsLoading = this.noFlightDates = false;
    this.availableTickets = [];
    this.flightDateDisabled = () => true;
    this.departureDate = null;
    this.ticketOptions = [];
    this.selectedTicket = null;
    this.invalidateTransfer();
  }
  private invalidateHotel(): void {
    this.hotelVersion++;
    this.hotelOptions = [];
    this.selectedHotel = null;
    this.checkIn = this.checkOut = null;
    this.arrivalCalendar.reset(TuiMonth.currentLocal());
    this.departureCalendar.reset(TuiMonth.currentLocal());
    this.invalidateRoom();
    this.invalidateTransfer();
  }
  private invalidateRoom(): void {
    this.roomVersion++;
    this.roomOptions = [];
    this.selectedRoom = null;
  }
  private invalidateTransfer(): void {
    this.transferVersion++;
    this.transferQuote = null;
    this.selectedTariffId = null;
  }
  setDepartureCity(value: string | null): void {
    this.departureCity = value;
    this.invalidateFlight();
    this.searchTickets();
  }
  setCheckOut(value: TuiDay | null): void {
    this.checkOut = value && !this.departureCalendar.disabled(value) ? value : null;
    this.invalidateRoom();
    if (this.checkOut) this.searchRooms();
  }
  setGuests(value: number | null): void {
    this.guests = value;
    this.refreshHotelAvailability();
  }
  setTransferRoute(value: string): void {
    this.transferRoute = value;
    this.invalidateTransfer();
  }
  setTransferDate(value: TuiDay | null): void {
    this.transferDate = value;
    this.invalidateTransfer();
  }
  setTransferTime(value: string): void {
    this.transferTime = value;
    this.invalidateTransfer();
  }
  searchTickets(): void {
    const from = cityValue(this.departureCity ?? '');
    const to = cityValue(this.arrivalCity ?? '');
    if (!from || !to || from === to) return;
    const version = ++this.flightVersion;
    this.flightsLoading = true;
    this.noFlightDates = false;
    this.searchError = '';
    this.api.tickets(from, to).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (version === this.flightVersion) this.flightsLoading = false;
    })).subscribe({
      next: tickets => {
        if (version !== this.flightVersion) return;
        this.availableTickets = tickets.filter(ticket =>
          !ticket.flight.isCancelled && ticket.reservationStatus === 'AVAILABLE' &&
          !this.flightDay(ticket).dayBefore(this.today),
        );
        const dates = new Set(this.availableTickets.map(ticket => this.apiDate(this.flightDay(ticket))));
        this.flightDateDisabled = day => !dates.has(this.apiDate(day));
        this.noFlightDates = dates.size === 0;
        if (this.departureDate && this.flightDateDisabled(this.departureDate)) this.departureDate = null;
        if (!this.departureDate && dates.size) {
          const first = TuiDay.jsonParse([...dates].sort()[0]);
          this.flightMonth = new TuiMonth(first.year, first.month);
        }
        this.showTicketsForDate();
      },
      error: error => {
        if (version !== this.flightVersion) return;
        this.availableTickets = [];
        this.flightDateDisabled = () => true;
        this.showTicketsForDate();
        this.searchError = apiError(error);
      },
    });
  }

  private flightDay(ticket: TicketOption): TuiDay {
    return TuiDay.fromLocalNativeDate(new Date(ticket.flight.departureDate));
  }

  private showTicketsForDate(): void {
    const day = this.departureDate;
    this.ticketOptions = day ? this.availableTickets.filter(ticket => this.flightDay(ticket).daySame(day)) : [];
    if (this.selectedTicket && !this.ticketOptions.some(ticket => ticket.id === this.selectedTicket?.id)) {
      this.selectedTicket = null;
      this.invalidateTransfer();
    }
  }

  chooseTicket(ticket: TicketOption): void {
    this.selectedTicket = this.selectedTicket?.id === ticket.id ? null : ticket;
    this.invalidateTransfer();
  }

  searchHotels(): void {
    const city = cityValue(this.hotelCity ?? '');
    this.invalidateHotel();
    if (!city) return;
    const version = this.hotelVersion;
    const name = this.hotelName.trim().toLocaleLowerCase();
    this.searching = true; this.searchError = '';
    this.api.hotels(city).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.searching = false)).subscribe({
      next: hotels => {
        if (version !== this.hotelVersion) return;
        this.hotelOptions = hotels.filter(hotel => !name || hotel.name.toLocaleLowerCase().includes(name));
        if (!this.hotelOptions.length) this.searchError = 'Отелей не найдено.';
      },
      error: error => { if (version === this.hotelVersion) this.searchError = apiError(error); },
    });
  }

  chooseHotel(hotel: HotelOption): void {
    if (this.selectedHotel?.id === hotel.id) return;
    this.selectedHotel = hotel;
    this.checkIn = this.checkOut = null;
    this.refreshHotelAvailability();
    this.invalidateTransfer();
  }

  loadHotelDates(kind: StayDate, month: TuiMonth): void {
    const calendar = kind === 'arrival' ? this.arrivalCalendar : this.departureCalendar;
    const version = calendar.reset(month);
    const hotel = this.selectedHotel;
    const guests = this.guests;
    const arrival = this.checkIn;
    if (!hotel || !guests || !Number.isInteger(guests) || guests < 1 || (kind === 'departure' && !arrival)) return;

    const next = month.append({month: 1});
    calendar.loading = true;
    this.api.hotelAvailability(
      hotel.id, this.apiDate(new TuiDay(month.year, month.month, 1)),
      this.apiDate(new TuiDay(next.year, next.month, 1)), guests,
      kind === 'departure' && arrival ? this.apiDate(arrival) : undefined,
    ).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (version === calendar.version) calendar.loading = false;
    })).subscribe({
      next: days => {
        if (version !== calendar.version) return;
        const dates = new Set(days);
        calendar.disabled = day => !dates.has(this.apiDate(day));
        calendar.empty = !days.some(day => day >= this.apiDate(this.today));
        if (kind === 'arrival' && this.checkIn?.monthSame(month) && calendar.disabled(this.checkIn)) {
          this.setCheckIn(null);
        }
        if (kind === 'departure' && this.checkOut?.monthSame(month) && calendar.disabled(this.checkOut)) {
          this.setCheckOut(null);
        }
      },
      error: error => { if (version === calendar.version) calendar.error = apiError(error); },
    });
  }

  private refreshHotelAvailability(): void {
    this.invalidateRoom();
    this.loadHotelDates('arrival', this.checkIn ?? this.arrivalCalendar.month);
    this.loadHotelDates('departure', this.checkOut ?? this.earliestCheckOut);
    if (this.checkIn && this.checkOut && this.guests) this.searchRooms();
  }

  searchRooms(): void {
    if (!this.selectedHotel || !this.checkIn || !this.checkOut || !this.guests ||
        !Number.isInteger(this.guests) || this.guests < 1 || this.checkIn.dayBefore(this.today) ||
        !this.checkIn.dayBefore(this.checkOut)) {
      this.searchError = 'Выберите отель, число гостей и даты. Дата выезда должна быть позже даты заезда.';
      return;
    }
    this.invalidateRoom();
    const version = this.roomVersion;
    this.searching = true; this.searchError = '';
    this.api.rooms(this.selectedHotel.id, this.localIso(this.checkIn, '14:00'), this.localIso(this.checkOut, '12:00'), this.guests)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.searching = false)).subscribe({
        next: rooms => { if (version === this.roomVersion) { this.roomOptions = rooms; if (!rooms.length) this.searchError = 'Свободных номеров нет.'; } },
        error: error => { if (version === this.roomVersion) this.searchError = apiError(error); },
      });
  }

  get airportLabel(): string {
    const airport = this.selectedTicket?.flight.to;
    return airport?.codeIata ?? airport?.city ?? '';
  }

  private transferSelection(): TransferRoute | null {
    const airport = this.selectedTicket?.flight.to;
    const hotel = this.selectedHotel;
    if (airport?.latitude == null || airport.longitude == null ||
        hotel?.latitude == null || hotel.longitude == null ||
        !this.transferDate || this.transferDate.dayBefore(this.today) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(this.transferTime)) return null;

    const reverse = this.transferRoute === 'Отель → Аэропорт';
    return {
      start_datetime: this.localIso(this.transferDate, this.transferTime),
      start_latitude: reverse ? hotel.latitude : airport.latitude,
      start_longitude: reverse ? hotel.longitude : airport.longitude,
      end_latitude: reverse ? airport.latitude : hotel.latitude,
      end_longitude: reverse ? airport.longitude : hotel.longitude,
    };
  }

  quoteTransfer(): void {
    const route = this.transferSelection();
    if (!route) {
      this.searchError = 'Выберите билет и отель с координатами, затем укажите дату и время трансфера.';
      return;
    }
    this.invalidateTransfer();
    const version = this.transferVersion;
    this.searching = true; this.searchError = '';
    this.api.transferQuote(route)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.searching = false)).subscribe({
        next: quote => { if (version === this.transferVersion) { this.transferQuote = quote; if (!quote.tariffs.length) this.searchError = 'Доступных тарифов нет.'; } },
        error: error => { if (version === this.transferVersion) this.searchError = apiError(error); },
      });
  }

  private localIso(day: TuiDay, time: string): string {
    return new Date(`${this.apiDate(day)}T${time}:00`).toISOString();
  }

  ticketDate(value: string): string {
    return new Date(value).toLocaleString('ru-RU', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  }

  private readPendingCreate(): PendingBooking | null {
    try {
      const value = JSON.parse(localStorage.getItem(pendingBookingKey) ?? 'null') as PendingBooking | null;
      if (!value || typeof value.key !== 'string' || !value.body || !value.preview ||
          !(value.body.ticketId || value.body.hotel || value.body.transfer)) return null;
      return value;
    } catch { return null; }
  }

  private storePendingCreate(value: PendingBooking | null): boolean {
    try {
      if (value) localStorage.setItem(pendingBookingKey, JSON.stringify(value));
      else localStorage.removeItem(pendingBookingKey);
      this.pendingCreate = value;
      return true;
    } catch { return false; }
  }

  get hasPendingCreate(): boolean {
    return this.pendingCreate !== null;
  }

  private readOrderSnapshots(): Record<string, TravelOrder> {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('t-travel-order-snapshots') ?? '{}');
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
      return value as Record<string, TravelOrder>;
    } catch { return {}; }
  }

  private storeOrderSnapshots(): void {
    try { localStorage.setItem('t-travel-order-snapshots', JSON.stringify(this.orderSnapshots)); }
    catch { /* Локальные данные остаются в памяти. */ }
  }

  private storeKnownIds(): boolean {
    try {
      localStorage.setItem('t-travel-booking-ids', JSON.stringify(this.knownIds));
      return true;
    } catch { return false; }
  }

  private readKnownIds(): string[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('t-travel-booking-ids') ?? '[]');
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && /^[1-9][0-9]{0,18}$/.test(id)) : [];
    } catch { return []; }
  }

  private fetchKnownOrders(ids = this.knownIds) {
    if (!ids.length) return of([] as TravelOrder[]);
    return forkJoin(ids.map(id => this.api.controllerBooking(id).pipe(
      map(booking => {
        this.failedOrderIds.delete(id);
        return toTravelOrder(booking, this.orderSnapshots[id]);
      }),
      catchError(error => {
        this.failedOrderIds.add(id);
        this.connectionError = apiError(error);
        return of(this.orderSnapshots[id] ?? null);
      }),
    ))).pipe(map(orders => orders.filter((order): order is TravelOrder => order !== null)));
  }

  ngOnInit(): void {
    if (this.pendingCreate) {
      this.orderError = 'Есть сохранённый запрос. Нажмите «Повторить отправку», чтобы получить результат.';
    }
    this.refreshOrders();
    const historyPollEvery = Math.ceil(API_CONFIG.historyPollMs / API_CONFIG.pollMs);
    timer(API_CONFIG.pollMs, API_CONFIG.pollMs).pipe(
      map(tick => {
        const refreshHistory = (tick + 1) % historyPollEvery === 0;
        const ids = new Set(this.orders.filter(order => order.state === 'pending' ||
          (refreshHistory && order.state === 'partial')).map(order => order.id));
        if (refreshHistory) {
          for (const id of this.failedOrderIds) ids.add(id);
        }
        return [...ids];
      }),
      filter(ids => ids.length > 0 && !this.ordersRequestInFlight && !this.loading && !this.saving),
      exhaustMap(ids => {
        this.ordersRequestInFlight = true;
        const version = this.mutationVersion;
        return this.fetchKnownOrders(ids).pipe(
          finalize(() => this.ordersRequestInFlight = false),
          filter(() => version === this.mutationVersion),
          catchError(error => { this.connectionError = apiError(error); return EMPTY; }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(orders => {
      const byId = new Map([...this.orders, ...orders].map(order => [order.id, order]));
      this.updateOrders(this.knownIds.map(id => byId.get(id)).filter(order => order !== undefined));
    });
  }

  refreshOrders(): void {
    if (this.loading || this.ordersRequestInFlight || this.saving) return;
    this.loading = true;
    this.ordersRequestInFlight = true;
    const version = this.mutationVersion;
    this.fetchKnownOrders().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.loading = false; this.ordersRequestInFlight = false; })).subscribe({
      next: orders => { if (version === this.mutationVersion) this.updateOrders(orders); },
      error: error => this.connectionError = apiError(error),
    });
  }

  private updateOrders(orders: TravelOrder[]): void {
    this.refreshChangedOffers(orders);
    this.orders = orders;
    if (this.currentOrder) this.currentOrder = orders.find(order => order.id === this.currentOrder!.id) ?? null;
    for (const order of orders) this.orderSnapshots[order.id] = order;
    this.storeOrderSnapshots();
    if (!this.failedOrderIds.size) this.connectionError = '';
  }

  private acceptOrder(order: TravelOrder): void {
    this.refreshChangedOffers([order]);
    this.orders = [order, ...this.orders.filter(existing => existing.id !== order.id)];
    this.currentOrder = order;
    this.orderSnapshots[order.id] = order;
    this.storeOrderSnapshots();
    this.failedOrderIds.delete(order.id);
    if (!this.failedOrderIds.size) this.connectionError = '';
  }

  private refreshChangedOffers(orders: TravelOrder[]): void {
    const changed = orders.flatMap(order => order.items.filter(item =>
      (item.state === 'cancelled' || item.state === 'booked') &&
      this.orderSnapshots[order.id]?.items.find(previous => previous.kind === item.kind)?.state !== item.state,
    ));
    if (changed.some(item => item.kind === 'flight')) this.searchTickets();
    if (this.selectedHotel && changed.some(item => item.kind === 'hotel')) this.refreshHotelAvailability();
  }

  cancelOrder(): void {
    const order = this.currentOrder;
    if (!order?.canCancel || this.saving) return;
    this.saving = true;
    this.actionError = '';
    this.mutationVersion++;
    this.api.cancelControllerBooking(order.id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false)).subscribe({
      next: result => this.acceptOrder(toTravelOrder(result, order)),
      error: error => {
        this.failedOrderIds.add(order.id);
        this.actionError = apiError(error);
        this.connectionError = this.actionError;
      },
    });
  }

  userName = '';
  get userInitial(): string {
    return Array.from(this.userName.trim())[0]?.toLocaleUpperCase('ru-RU') || '?';
  }

  orderError = '';
  orders: TravelOrder[] = this.knownIds.map(id => this.orderSnapshots[id]).filter((order): order is TravelOrder => !!order);
  currentOrder: TravelOrder | null = null;

  selectOrder(order: TravelOrder): void {
    if (this.saving) return;
    this.currentOrder = order;
    this.actionError = '';
  }

  createOrder(): void {
    if (this.saving) return;
    this.orderError = '';
    if (this.pendingCreate) {
      this.sendBooking(this.pendingCreate);
      return;
    }

    const body = this.supportedBookingBody();
    if (!body) {
      this.orderError = 'Выберите доступный билет, номер или тариф трансфера в результатах поиска.';
      return;
    }
    this.sendBooking({body, key: this.newBookingKey(), preview: this.previewSelectedOrder()});
  }

  private newBookingKey(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

    // The HTTP demo can use random bytes even when randomUUID is unavailable.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  // Идентификаторы берутся только из предложений, выбранных пользователем.
  private supportedBookingBody(): ControllerCreateRequest | null {
    const body: ControllerCreateRequest = {};
    const ticket = this.selectedTicket;
    if (ticket) {
      if (!Number.isSafeInteger(ticket.id) || ticket.id < 1 || ticket.reservationStatus !== 'AVAILABLE') return null;
      body.ticketId = ticket.id;
    }

    const hotel = this.selectedHotel;
    const room = this.selectedRoom;
    if (room) {
      if (!hotel || room.hotelId !== hotel.id || !Number.isSafeInteger(room.id) ||
        room.id < 1 || !this.checkIn || !this.checkOut || !this.checkIn.dayBefore(this.checkOut)) return null;
      body.hotel = {
        roomId: room.id,
        arrivalDate: this.localIso(this.checkIn, '14:00'),
        departureDate: this.localIso(this.checkOut, '12:00'),
      };
    }

    const tariff = this.transferQuote?.tariffs.find(option => option.tariff_id === this.selectedTariffId);
    if (tariff) {
      const route = this.transferSelection();
      if (!route || !Number.isSafeInteger(tariff.tariff_id) || tariff.tariff_id < 1) return null;
      body.transfer = {tariff_id: tariff.tariff_id, ...route};
    }
    return Object.keys(body).length ? body : null;
  }

  private previewSelectedOrder(): TravelOrder {
    const items: TravelOrder['items'] = [];
    if (this.selectedTicket) items.push({
      kind: 'flight', name: 'Авиабилеты', detail: `${this.departureCity} → ${this.arrivalCity}`,
      dates: this.dateLabel(this.departureDate), state: 'pending',
    });
    if (this.selectedRoom) items.push({
      kind: 'hotel', name: 'Отель', detail: this.selectedHotel?.name ?? '',
      dates: `${this.dateLabel(this.checkIn)} – ${this.dateLabel(this.checkOut)}`,
      state: 'pending',
    });
    if (this.selectedTariffId) items.push({
      kind: 'transfer', name: 'Трансфер', detail: this.transferRoute,
      dates: this.dateLabel(this.transferDate), state: 'pending',
    });
    return {
      id: '', summary: 'Поездка', route: items[0].detail, dates: items[0].dates,
      state: 'pending', canCancel: false, items, historyKind: this.selectedTicket ? 'flight' : 'hotel',
    };
  }

  private sendBooking(pending: PendingBooking): void {
    if (!this.storePendingCreate(pending)) {
      this.orderError = 'Не удалось сохранить запрос для безопасного повтора. Бронирование не отправлено.';
      return;
    }
    this.saving = true;
    this.mutationVersion++;
    this.api.createBooking(pending.body, pending.key)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false))
      .subscribe({
        next: response => {
          const booking = response.body;
          const location = response.headers.get('Location');
          if (response.status !== 202 || !booking || typeof booking.id !== 'string' ||
              !/^[1-9][0-9]{0,18}$/.test(booking.id) || location !== `/api/composite-bookings/${booking.id}` ||
              !Array.isArray(booking.steps) || !booking.steps.length) {
            this.orderError = 'Подтверждение заказа не получено. Нажмите «Повторить отправку» для проверки.';
            return;
          }
          if (!this.knownIds.includes(booking.id)) this.knownIds.unshift(booking.id);
          this.acceptOrder(toTravelOrder(booking, pending.preview));
          if (!this.storeKnownIds() || !this.storePendingCreate(null)) {
            this.orderError = 'Заказ принят, но его не удалось сохранить в истории. Повторная отправка вернёт тот же заказ.';
            return;
          }
          this.selectedTicket = null;
          this.invalidateTransfer();
          this.invalidateRoom();
          this.orderError = '';
        },
        error: error => {
          if (error instanceof HttpErrorResponse && [400, 404, 405, 409, 422].includes(error.status)) {
            this.storePendingCreate(null);
            this.orderError = apiError(error);
          } else {
            this.orderError = 'Ответ на запрос не получен. Нажмите «Повторить отправку», чтобы проверить заказ.';
          }
        },
      });
  }

  private apiDate(day: TuiDay): string {
    return `${day.year}-${String(day.month + 1).padStart(2, '0')}-${String(day.day).padStart(2, '0')}`;
  }

  hotelOpen = false;
  transferOpen = false;
  hotelCity: string | null = null;
  hotelName = '';
  checkIn: TuiDay | null = null;
  checkOut: TuiDay | null = null;
  guests: number | null = 1;
  transferRoute = 'Аэропорт → Отель';
  readonly transferRoutes = ['Аэропорт → Отель', 'Отель → Аэропорт'];
  transferDate: TuiDay | null = null;
  transferTime = '';

  private hotelCityEdited = false;

  setArrivalCity(value: string | null): void {
    this.arrivalCity = value;
    this.invalidateFlight();
    this.searchTickets();
    if (!this.hotelCityEdited) {
      this.hotelCity = value;
      this.searchHotels();
    }
  }

  setHotelCity(value: string | null): void {
    this.hotelCity = value;
    this.searchHotels();
    this.hotelCityEdited = true;
  }

  setHotelName(value: string): void {
    this.hotelName = value;
    this.invalidateHotel();
  }

  setCheckIn(value: TuiDay | null): void {
    this.checkIn = value && !this.arrivalCalendar.disabled(value) ? value : null;
    this.checkOut = null;
    this.invalidateRoom();
    this.earliestCheckOut = (this.checkIn || this.today).append({day: 1});
    this.loadHotelDates('departure', this.earliestCheckOut);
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

  flightOpen = false;
  departureCity: string | null = null;
  arrivalCity: string | null = null;
  departureDate: TuiDay | null = null;
  readonly today = TuiDay.currentLocal();
  earliestCheckOut = this.today.append({day: 1});
  readonly cities = CITIES.map(city => city.label);

  setDepartureDate(value: TuiDay | null): void {
    this.departureDate = value && !this.flightDateDisabled(value) ? value : null;
    if (this.departureDate) this.flightMonth = this.departureDate;
    this.showTicketsForDate();
  }
}
