export const MAX_COUNTERS = 3;

export function quoteState(quote, side) {
  const last = quote.rounds[quote.rounds.length - 1];
  const countersUsed = quote.rounds.filter((round) => !round.agreed).length - 1;
  const open = ['sent', 'countered'].includes(quote.status);
  const myTurn = open && last.by !== side;
  return { last, countersUsed, open, myTurn, canCounter: myTurn && !last.agreed && countersUsed < MAX_COUNTERS };
}
