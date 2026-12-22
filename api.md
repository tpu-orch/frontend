## Предложение по расширению создания поездки

Ниже черновик расширения API. В текущем контракте создание заказа принимает `ticketId`, `hotel` и `transfer`. Дополнительные поля из черновика, в том числе `flight`, `insurance` и `simulation`, API отклоняет. [Действующий контракт контроллера](https://tpu-orch.github.io/travel-api-docs/?doc=controller-openapi#/)

Расширить существующий `POST /api/composite-bookings`

```json
{
  "ticketId": 10,
  "flight": {
    "departureCity": "Saint Petersburg",
    "arrivalCity": "Moscow",
    "departureDate": "2027-01-10",
    "returnDate": null,
    "passengers": 1
  },
  "hotel": {
    "roomId": 201,
    "city": "Moscow",
    "name": "Название отеля",
    "checkIn": "2027-01-10",
    "checkOut": "2027-01-15",
    "guests": 1,
    "arrivalDate": "2027-01-10T14:00:00+03:00",
    "departureDate": "2027-01-15T12:00:00+03:00"
  },
  "insurance": {
    "type": "Базовая"
  },
  "transfer": {
    "tariff_id": 1,
    "start_datetime": "2027-01-10T13:00:00+03:00",
    "start_latitude": 55.7558,
    "start_longitude": 37.6173,
    "end_latitude": 55.7658,
    "end_longitude": 37.6273,
    "route": "Аэропорт → Отель",
    "airport": "SVO",
    "hotel": "Название отеля",
    "date": "2027-01-10",
    "time": "13:00",
    "cars": 1
  },
  "simulation": {
    "flight": {"delaySeconds": 2, "successProbability": 100},
    "hotel": {"delaySeconds": 5, "successProbability": 100},
    "insurance": {"delaySeconds": 2, "successProbability": 100},
    "transfer": {"delaySeconds": 3, "successProbability": 0}
  }
}
```

- ID билета, номера и тарифа берутся из результатов поиска.
- `returnDate: null` — перелёт в одну сторону.
- `passengers`, `guests`, `cars` — количество (1–50 в текущем интерфейсе).
- `insurance.type` — «Базовая» или «Расширенная».
- `delaySeconds` — задержка ответа сервиса (0–60 секунд).
- `successProbability` — вероятность успеха (0–100%).
