import { useState } from 'react';
import { defaultTrip, isValidTrip, lastDay } from '../utils/trip';
import { useCart } from './useCart';

export function useTripDates() {
  const { trip, setTrip } = useCart();
  const [draft, setDraft] = useState(() => trip ?? defaultTrip());

  const update = (change) => {
    const next = { ...draft, ...change };
    setDraft(next);
    if (isValidTrip(next)) setTrip(next);
  };

  return {
    ...draft,
    endDate: lastDay(draft),
    isValid: isValidTrip(draft),
    setStartDate: (startDate) => update({ startDate }),
    setDays: (days) => update({ days: Math.max(1, Math.round(Number(days)) || 1) }),
    save: () => setTrip(draft),
  };
}
