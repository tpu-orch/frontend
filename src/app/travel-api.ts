import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {timeout} from 'rxjs';
import {API_CONFIG} from './api.config';
import {ControllerBooking, ControllerCreateRequest, HotelOption, RoomOption, TicketOption, TransferQuote, TransferRoute} from './controller.models';

@Injectable({providedIn: 'root'})
export class TravelApi {
  private readonly http = inject(HttpClient);
  private readonly base = API_CONFIG.baseUrl.replace(/\/$/, '');
  // Published TravelController endpoints. The UI keeps IDs internally; users select labels.
  tickets(from: string, to: string) {
    return this.http.get<TicketOption[]>(`${this.base}/tickets`, {params: {from, to}}).pipe(timeout(API_CONFIG.timeoutMs));
  }
  hotels(city: string) {
    return this.http.get<HotelOption[]>(`${this.base}/hotels`, {params: {city}}).pipe(timeout(API_CONFIG.timeoutMs));
  }
  rooms(hotelId: number, arrivalDate: string, departureDate: string, guestsCount: number) {
    return this.http.get<RoomOption[]>(`${this.base}/hotels/${hotelId}/rooms`, {params: {arrivalDate, departureDate, guestsCount}}).pipe(timeout(API_CONFIG.timeoutMs));
  }
  hotelAvailability(hotelId: number, startDate: string, endDate: string, guestsCount: number, arrivalDate?: string) {
    const timezoneName = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.http.get<string[]>(`${this.base}/hotels/${hotelId}/availability`, {
      params: {startDate, endDate, guestsCount, timezoneName, ...(arrivalDate ? {arrivalDate} : {})},
    }).pipe(timeout(API_CONFIG.timeoutMs));
  }
  transferQuote(route: TransferRoute) {
    return this.http.post<TransferQuote>(`${this.base}/transfers/quote`, route).pipe(timeout(API_CONFIG.timeoutMs));
  }
  createBooking(body: ControllerCreateRequest, key: string) {
    return this.http.post<ControllerBooking>(`${this.base}/composite-bookings`, body, {
      headers: {'Idempotency-Key': key},
      observe: 'response',
    }).pipe(timeout(API_CONFIG.timeoutMs));
  }
  controllerBooking(id: string) {
    return this.http.get<ControllerBooking>(`${this.base}/composite-bookings/${encodeURIComponent(id)}`).pipe(timeout(API_CONFIG.timeoutMs));
  }
  cancelControllerBooking(id: string) {
    return this.http.post<ControllerBooking>(`${this.base}/composite-bookings/${encodeURIComponent(id)}/cancellation`, null).pipe(timeout(API_CONFIG.timeoutMs));
  }
}

export function apiError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const serverMessage = typeof error.error?.message === 'string' ? error.error.message : '';
    const validation = Array.isArray(error.error?.detail) ? error.error.detail.map((item: {msg?: string}) => item.msg).filter(Boolean).join('; ') : '';
    if (error.status === 400) return serverMessage || 'Сервер отклонил параметры запроса.';
    if (error.status === 404) return serverMessage || 'Заказ или услуга не найдены.';
    if (error.status === 409) return serverMessage || 'Конфликт состояния заказа или ключа запроса.';
    if (error.status === 422) return validation || serverMessage || 'Проверьте введённые данные.';
    if (error.status === 503) return typeof error.error?.detail === 'string' ? error.error.detail : 'Сервис временно недоступен.';
  }
  return 'Не удалось получить ответ сервера. Проверьте подключение и повторите попытку. При отправке заказа проверьте историю: запрос мог быть принят.';
}
