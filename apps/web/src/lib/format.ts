import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function formatMoney(cents: number, hidden = false, currency = 'BRL') {
  if (hidden) return 'R$ •••••';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100);
}

export function formatDate(date: string) {
  return format(parseISO(date), "dd 'de' MMM", { locale: ptBR });
}

export function monthLabel(date = new Date()) {
  const label = format(date, 'MMMM yyyy', { locale: ptBR });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function moneyToCents(value: string) {
  const normalized = value
    .replace(/\s/g, '')
    .replace(/R\$/i, '')
    .replace(/\./g, '')
    .replace(',', '.');
  return Math.round(Number(normalized) * 100);
}
