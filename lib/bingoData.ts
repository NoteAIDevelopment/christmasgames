export type BingoStage = "line" | "two-lines" | "full-house";
export type BingoCell = number | null;
export type BingoCard = BingoCell[][];

export const bingoCallIntervalMs = 5_000;

function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function createBingoCard(): BingoCard {
  const columns = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ].map(([minimum, maximum]) =>
    shuffled(Array.from({ length: maximum - minimum + 1 }, (_, index) => minimum + index)).slice(0, 5)
  );

  return Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 5 }, (_, column) => row === 2 && column === 2 ? null : columns[column][row])
  );
}

export function createBingoNumberOrder() {
  return shuffled(Array.from({ length: 75 }, (_, index) => index + 1));
}

export function getBingoDrawState(numberOrder: number[], startedAt: Date | null, now = Date.now()) {
  const elapsed = startedAt ? Math.max(0, now - startedAt.getTime()) : 0;
  const count = Math.min(numberOrder.length, Math.floor(elapsed / bingoCallIntervalMs));
  const calledNumbers = numberOrder.slice(0, count);

  return {
    calledNumbers,
    currentNumber: calledNumbers.length ? calledNumbers[calledNumbers.length - 1] : null,
    secondsUntilNext: count < numberOrder.length
      ? Math.ceil((bingoCallIntervalMs - (elapsed % bingoCallIntervalMs)) / 1000)
      : null,
  };
}

export function isValidBingo(
  card: BingoCard,
  markedNumbers: number[],
  calledNumbers: number[],
  stage: BingoStage
) {
  const called = new Set(calledNumbers);
  const marked = new Set(markedNumbers.filter((number) => called.has(number)));
  const isMarked = (cell: BingoCell) => cell === null || marked.has(cell);

  if (stage === "full-house") {
    return card.every((row) => row.every(isMarked));
  }

  const lines = [
    ...card,
    ...Array.from({ length: 5 }, (_, column) => card.map((row) => row[column])),
    card.map((row, index) => row[index]),
    card.map((row, index) => row[4 - index]),
  ];
  const completedLines = lines.filter((line) => line.every(isMarked)).length;
  return completedLines >= (stage === "line" ? 1 : 2);
}

export function bingoAwardPoints(stage: BingoStage) {
  if (stage === "line") return 500;
  if (stage === "two-lines") return 750;
  return 1000;
}

export function nextBingoStage(stage: BingoStage): BingoStage {
  if (stage === "line") return "two-lines";
  if (stage === "two-lines") return "full-house";
  return "full-house";
}
