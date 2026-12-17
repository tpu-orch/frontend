import {TravelApi, apiError} from './travel-api';
import {HttpErrorResponse} from '@angular/common/http';
import {BookingKind, BookingSimulation, FullTripRequest, TravelOrder} from './travel.models';
import {toTravelOrder} from './booking-adapter';
import {API_CONFIG} from './api.config';
import {CITIES, cityValue} from './cities';
import {ControllerCreateRequest, HotelOption, RoomOption, TicketOption, TransferQuote} from './controller.models';
import {DestroyRef} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {EMPTY, catchError, exhaustMap, filter, finalize, forkJoin, map, of, timer} from 'rxjs';
import {RecentOrders} from './recent-orders';
import {OrderPanel} from './order-panel';
import { Component, ElementRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiDay } from '@taiga-ui/cdk';
import { TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat } from '@taiga-ui/core';
import { TuiDataListWrapper, TuiAvatar, TuiCheckbox, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber } from '@taiga-ui/kit';

@Component({
  selector: 'app-root',
  imports: [RecentOrders, OrderPanel, FormsModule, TuiRoot, TuiButton, TuiTextfield, TuiNumberFormat,
    TuiDataListWrapper, TuiAvatar, TuiCheckbox, TuiChevron, TuiInputDate, TuiSelect, TuiInputNumber],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly simulation: Record<BookingKind, BookingSimulation> = {
    flight: {delaySeconds: 2, successProbability: 80},
    hotel: {delaySeconds: 2, successProbability: 80},
    insurance: {delaySeconds: 2, successProbability: 80},
    transfer: {delaySeconds: 2, successProbability: 80},
  };
  setSimulation(kind: BookingKind, field: keyof BookingSimulation, value: number | null): void {
    this.simulation[kind][field] = Math.max(0, Math.min(field === 'delaySeconds' ? 60 : 100, Math.round(Number(value) || 0)));
  }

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
  private pendingCreate: {signature: string; key: string; body: FullTripRequest; preview?: TravelOrder} | null = this.readPendingCreate();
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
  private historyFetchFailed = false;

  private invalidateFlight(): void {
    this.flightVersion++;
    this.ticketOptions = [];
    this.selectedTicket = null;
    this.invalidateTransfer();
  }
  private invalidateHotel(): void {
    this.hotelVersion++;
    this.hotelOptions = [];
    this.selectedHotel = null;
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
  }
  setReturnDate(value: TuiDay | null): void {
    this.returnDate = value;
    this.invalidateFlight();
  }
  setPassengers(value: number | null): void {
    this.passengers = value;
    this.invalidateFlight();
  }
  setRoundTrip(value: boolean): void {
    this.roundTrip = value;
    this.invalidateFlight();
  }
  setCheckOut(value: TuiDay | null): void {
    this.checkOut = value;
    this.invalidateRoom();
  }
  setGuests(value: number | null): void {
    this.guests = value;
    this.invalidateRoom();
  }
  setTransferRoute(value: string): void {
    this.transferRoute = value;
    this.invalidateTransfer();
  }
  setAirport(value: string): void {
    this.airport = value;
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
  setCars(value: number | null): void {
    this.cars = value;
    this.invalidateTransfer();
  }

  searchTickets(): void {
    const from = cityValue(this.departureCity ?? '');
    const to = cityValue(this.arrivalCity ?? '');
    if (!from || !to || !this.departureDate) { this.searchError = 'Укажите города и дату вылета.'; return; }
    this.invalidateFlight();
    const version = this.flightVersion;
    const departureDate = this.apiDate(this.departureDate);
    this.searching = true; this.searchError = '';
    this.api.tickets(from, to).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.searching = false)).subscribe({
      next: tickets => {
        if (version !== this.flightVersion) return;
        this.ticketOptions = tickets.filter(ticket => !ticket.flight.isCancelled && ticket.reservationStatus === 'AVAILABLE' && ticket.flight.departureDate.slice(0, 10) === departureDate);
        if (!this.ticketOptions.length) this.searchError = 'Билетов на эту дату нет.';
      },
      error: error => { if (version === this.flightVersion) this.searchError = apiError(error); },
    });
  }

  chooseTicket(ticket: TicketOption): void {
    this.selectedTicket = ticket;
    this.invalidateTransfer();
  }

  searchHotels(): void {
    const city = cityValue(this.hotelCity ?? '');
    if (!city) { this.searchError = 'Выберите город отеля.'; return; }
    this.invalidateHotel();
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
    this.selectedHotel = hotel;
    this.invalidateRoom();
    this.invalidateTransfer();
  }

  searchRooms(): void {
    if (!this.selectedHotel || !this.checkIn || !this.checkOut || !this.guests) { this.searchError = 'Выберите отель, даты и число гостей.'; return; }
    this.invalidateRoom();
    const version = this.roomVersion;
    this.searching = true; this.searchError = '';
    this.api.rooms(this.selectedHotel.id, this.localIso(this.checkIn, '14:00'), this.localIso(this.checkOut, '12:00'), this.guests)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.searching = false)).subscribe({
        next: rooms => { if (version === this.roomVersion) { this.roomOptions = rooms; if (!rooms.length) this.searchError = 'Свободных номеров нет.'; } },
        error: error => { if (version === this.roomVersion) this.searchError = apiError(error); },
      });
  }

  quoteTransfer(): void {
    const airport = this.selectedTicket?.flight.to;
    const hotel = this.selectedHotel;
    if (!airport || !hotel || airport.latitude == null || airport.longitude == null || hotel.latitude == null || hotel.longitude == null || !this.transferDate || !this.transferTime) {
      this.searchError = 'Для расчёта трансфера нужны координаты аэропорта и отеля, дата и время. У выбранных предложений координат может не быть.';
      return;
    }
    const reverse = this.transferRoute === 'Отель → Аэропорт';
    const start = reverse ? hotel : airport;
    const end = reverse ? airport : hotel;
    this.invalidateTransfer();
    const version = this.transferVersion;
    this.searching = true; this.searchError = '';
    this.api.transferQuote({start_datetime: this.localIso(this.transferDate, this.transferTime), start_latitude: start.latitude!, start_longitude: start.longitude!, end_latitude: end.latitude!, end_longitude: end.longitude!})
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

  private readPendingCreate(): {signature: string; key: string; body: FullTripRequest; preview?: TravelOrder} | null {
    try {
      const value = JSON.parse(localStorage.getItem('t-travel-pending-create') ?? 'null');
      return value && typeof value.signature === 'string' && typeof value.key === 'string' && value.body?.flight && value.body?.insurance && value.body?.simulation ? value : null;
    } catch { return null; }
  }

  private storePendingCreate(): boolean {
    try {
      if (this.pendingCreate) localStorage.setItem('t-travel-pending-create', JSON.stringify(this.pendingCreate));
      else localStorage.removeItem('t-travel-pending-create');
      return true;
    } catch { return false; }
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

  private storeKnownIds(): void {
    try { localStorage.setItem('t-travel-booking-ids', JSON.stringify(this.knownIds)); }
    catch { /* Заказы останутся в памяти до обновления страницы. */ }
  }

  private readKnownIds(): string[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('t-travel-booking-ids') ?? '[]');
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && /^[1-9][0-9]{0,18}$/.test(id)) : [];
    } catch { return []; }
  }

  private fetchKnownOrders() {
    this.historyFetchFailed = false;
    if (!this.knownIds.length) return of([] as TravelOrder[]);
    return forkJoin(this.knownIds.map(id => this.api.controllerBooking(id).pipe(
      map(booking => toTravelOrder(booking, this.orders.find(order => order.id === id) ?? this.orderSnapshots[id])),
      catchError(error => { this.historyFetchFailed = true; this.connectionError = apiError(error); return of(this.orders.find(order => order.id === id) ?? this.orderSnapshots[id] ?? null); }),
    ))).pipe(map(orders => orders.filter((order): order is TravelOrder => order !== null)));
  }

  ngOnInit(): void {
    if (this.pendingCreate) {
      this.orderError = 'Есть сохранённый запрос. Нажмите «Готово», чтобы повторить его без заполнения формы.';
    }
    this.refreshOrders();
    timer(API_CONFIG.pollMs, API_CONFIG.pollMs).pipe(
      filter(() => !this.ordersRequestInFlight && !this.loading && !this.saving && (!!this.connectionError && this.knownIds.length > 0 || this.orders.some(order => order.state === 'pending' || order.state === 'partial' || order.items.some(item => item.state === 'pending')))),
      exhaustMap(() => {
        this.ordersRequestInFlight = true;
        const version = this.mutationVersion;
        return this.fetchKnownOrders().pipe(
          finalize(() => this.ordersRequestInFlight = false),
          filter(() => version === this.mutationVersion),
          catchError(error => { this.connectionError = apiError(error); return EMPTY; }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(orders => this.updateOrders(orders));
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
    this.orders = orders;
    if (this.currentOrder) this.currentOrder = orders.find(order => order.id === this.currentOrder!.id) ?? null;
    for (const order of orders) this.orderSnapshots[order.id] = order;
    this.storeOrderSnapshots();
    if (!this.historyFetchFailed) this.connectionError = '';
  }

  private acceptOrder(order: TravelOrder): void {
    this.orders = [order, ...this.orders.filter(existing => existing.id !== order.id)];
    this.currentOrder = order;
    this.orderSnapshots[order.id] = order;
    this.storeOrderSnapshots();
    this.connectionError = '';
  }

  orderAction(event: {kind: BookingKind; alternativeId: string} | null): void {
    const order = this.currentOrder;
    if (!order || this.saving) return;
    if (event) {
      this.actionError = 'Выбор альтернативы пока не поддерживается API контроллера. Нужен контракт от бэкенда.';
      return;
    }
    this.saving = true;
    this.actionError = '';
    this.mutationVersion++;
    this.api.cancelControllerBooking(order.id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false)).subscribe({
      next: result => this.acceptOrder(toTravelOrder(result, order)),
      error: error => this.actionError = apiError(error),
    });
  }

  userName = '';
  get userInitial(): string {
    return Array.from(this.userName.trim())[0]?.toLocaleUpperCase('ru-RU') || '?';
  }

  orderError = '';
  orders: TravelOrder[] = this.knownIds.map(id => this.orderSnapshots[id]).filter((order): order is TravelOrder => !!order);
  currentOrder: TravelOrder | null = null;
  submitted = false;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  selectOrder(order: TravelOrder): void {
    if (this.saving) return;
    this.currentOrder = order;
    this.actionError = '';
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

  createOrder(): void {
    if (this.saving) return;
    this.orderError = '';
    if (this.pendingCreate) { this.retryPendingBooking(); return; }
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
    const supported = this.supportedBookingBody();
    if (!supported?.ticketId || !supported.hotel || !supported.transfer) {
      this.orderError = 'Выберите билет, номер отеля и тариф трансфера.';
      return;
    }
    const body: FullTripRequest = {
      ticketId: supported.ticketId,
      flight: {
        departureCity: cityValue(this.departureCity!) ?? this.departureCity!,
        arrivalCity: cityValue(this.arrivalCity!) ?? this.arrivalCity!,
        departureDate: this.apiDate(this.departureDate!),
        returnDate: this.roundTrip ? this.apiDate(this.returnDate!) : null,
        passengers: this.passengers!,
      },
      hotel: {
        ...supported.hotel,
        city: cityValue(this.hotelCity!) ?? this.hotelCity!,
        name: this.hotelName.trim(),
        checkIn: this.apiDate(this.checkIn!),
        checkOut: this.apiDate(this.checkOut!),
        guests: this.guests!,
      },
      insurance: {type: this.insuranceType},
      transfer: {
        ...supported.transfer,
        route: this.transferRoute,
        airport: this.airport.trim(),
        hotel: this.transferHotel.trim(),
        date: this.apiDate(this.transferDate!),
        time: this.transferTime,
        cars: this.cars!,
      },
      simulation: structuredClone(this.simulation),
    };
    this.sendSupportedBooking(body);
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
      const airport = ticket?.flight.to;
      if (!airport || !hotel || !this.transferDate || !this.transferTime ||
        !Number.isSafeInteger(tariff.tariff_id) || tariff.tariff_id < 1 ||
        airport.latitude == null || airport.longitude == null ||
        hotel.latitude == null || hotel.longitude == null) return null;
      const reverse = this.transferRoute === 'Отель → Аэропорт';
      const start = reverse ? hotel : airport;
      const end = reverse ? airport : hotel;
      body.transfer = {
        tariff_id: tariff.tariff_id,
        start_datetime: this.localIso(this.transferDate, this.transferTime),
        start_latitude: start.latitude!, start_longitude: start.longitude!,
        end_latitude: end.latitude!, end_longitude: end.longitude!,
      };
    }
    return Object.keys(body).length ? body : null;
  }

  private previewSelectedOrder(): TravelOrder {
    const route = `${this.departureCity ?? 'Откуда'} → ${this.arrivalCity ?? 'Куда'}`;
    const dates = [this.departureDate && this.apiDate(this.departureDate), this.roundTrip && this.returnDate && this.apiDate(this.returnDate)].filter(Boolean).join(' — ');
    const items: TravelOrder['items'] = [];
    if (this.selectedTicket) items.push({
      kind: 'flight', name: 'Авиабилеты', detail: route, dates,
      state: 'pending', time: '', alternatives: [],
    });
    if (this.selectedRoom) items.push({
      kind: 'hotel', name: 'Отель', detail: this.selectedHotel?.name ?? this.hotelName,
      dates: [this.checkIn && this.apiDate(this.checkIn), this.checkOut && this.apiDate(this.checkOut)].filter(Boolean).join(' — '),
      state: 'pending', time: '', alternatives: [],
    });
    if (this.insuranceType) items.push({
      kind: 'insurance', name: 'Страховка', detail: this.insuranceType,
      dates: '', state: 'pending', time: '', alternatives: [],
    });
    if (this.selectedTariffId) items.push({
      kind: 'transfer', name: 'Трансфер', detail: this.transferRoute,
      dates: this.transferDate ? this.apiDate(this.transferDate) : '',
      state: 'pending', time: '', alternatives: [],
    });
    return {id: '', summary: 'Поездка', route, dates, state: 'pending', canCancel: false, items, historyKind: 'flight'};
  }

  // Отправка полной поездки по предложенному расширению API контроллера.
  private sendSupportedBooking(body: FullTripRequest): void {
    if (this.saving) return;
    const signature = JSON.stringify(body);
    if (this.pendingCreate && this.pendingCreate.signature !== signature) {
      this.orderError = 'Сначала нужно разрешить результат предыдущего запроса.';
      return;
    }
    const pending = this.pendingCreate ?? {signature, key: crypto.randomUUID(), body, preview: this.previewSelectedOrder()};
    this.pendingCreate = pending;
    if (!this.storePendingCreate()) {
      this.orderError = 'Не удалось сохранить запрос для безопасного повтора. Бронирование не отправлено.';
      return;
    }
    this.saving = true;
    this.mutationVersion++;
    this.api.createFullTrip(pending.body, pending.key)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false))
      .subscribe({
        next: response => {
          const booking = response.body;
          if (response.status !== 202 || !booking || typeof booking.id !== 'string' || !booking.steps?.some(step => step.service === 'insurance')) {
            this.orderError = 'Сервер вернул неожиданный ответ. Запрос сохранён для проверки и повтора.';
            return;
          }
          if (!this.knownIds.includes(booking.id)) this.knownIds.unshift(booking.id);
          this.storeKnownIds();
          this.acceptOrder(toTravelOrder(booking, pending.preview ? {...pending.preview, id: booking.id} : undefined));
          this.pendingCreate = null;
          this.storePendingCreate();
          this.orderError = '';
        },
        error: error => {
          this.orderError = error instanceof HttpErrorResponse && error.status === 404
            ? 'Бэкенд ещё не добавил API полной поездки.' : apiError(error);
          if (error instanceof HttpErrorResponse && [400, 404, 409, 422].includes(error.status)) {
            // Контроллер подтвердил отказ; этот запрос не нужно повторять с прежним ключом.
            this.pendingCreate = null;
            this.storePendingCreate();
          }
          // Сбой сети/таймаут/503 оставляет исходное тело и ключ для безопасного повтора.
        },
      });
  }

  // Кнопка «Готово» повторяет сохранённый запрос после перезагрузки без полей формы.
  retryPendingBooking(): void {
    if (!this.pendingCreate || this.saving) return;
    this.sendSupportedBooking(this.pendingCreate.body);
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
  insuranceType = '';
  readonly insuranceTypes = ['Базовая', 'Расширенная'];
  transferRoute = '';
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
    this.invalidateFlight();
    if (!this.hotelCityEdited) { this.hotelCity = value; this.invalidateHotel(); }
  }

  setHotelCity(value: string | null): void {
    this.hotelCity = value;
    this.invalidateHotel();
    this.hotelCityEdited = true;
  }

  setHotelName(value: string): void {
    this.hotelName = value;
    this.invalidateHotel();
    if (!this.transferHotelEdited) this.transferHotel = value;
  }

  setTransferHotel(value: string): void {
    this.transferHotel = value;
    this.invalidateTransfer();
    this.transferHotelEdited = true;
  }

  setCheckIn(value: TuiDay | null): void {
    this.checkIn = value;
    this.invalidateRoom();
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

  flightOpen = false;
  roundTrip = true;
  departureCity: string | null = null;
  arrivalCity: string | null = null;
  departureDate: TuiDay | null = null;
  returnDate: TuiDay | null = null;
  passengers: number | null = 1;
  readonly today = TuiDay.currentLocal();
  earliestCheckOut = this.today.append({day: 1});
  readonly cities = CITIES.map(city => city.label);

  setDepartureDate(value: TuiDay | null): void {
    this.departureDate = value;
    this.invalidateFlight();
    if (value && this.returnDate?.dayBefore(value)) {
      this.returnDate = null;
    }
  }
}
