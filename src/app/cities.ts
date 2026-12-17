export const CITIES = [
  {label: 'Москва', value: 'Moscow'},
  {label: 'Санкт-Петербург', value: 'Saint Petersburg'},
  {label: 'Казань', value: 'Kazan'},
  {label: 'Новосибирск', value: 'Novosibirsk'},
  {label: 'Екатеринбург', value: 'Yekaterinburg'},
  {label: 'Сочи', value: 'Sochi'},
];
export function cityValue(label: string): string | null {
  return CITIES.find(city => city.label === label)?.value ?? null;
}
