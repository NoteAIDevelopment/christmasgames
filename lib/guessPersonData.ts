export type GuessPerson = {
  name: string;
  aliases: string[];
  clues: [string, string, string];
};

export const guessPeople: GuessPerson[] = [
  { name: "Sue", aliases: ["Susan", "Nanna", "Nana"], clues: ["Female, 40+", "Grey hair", "Good at Cards Against Humanity"] },
  { name: "Garry", aliases: ["Gary", "Gaz", "Grumpy"], clues: ["Male, 50+", "Grey, short hair", "Grumpy"] },
  { name: "Connor", aliases: [], clues: ["Male, below 30", "Black hair", "Can now drive"] },
  { name: "Damo", aliases: ["Damien"], clues: ["Male, middle-aged", "Short hair", "Electricals"] },
  { name: "Wayne", aliases: [], clues: ["Male, 40+", "Short hair", "Golf"] },
  { name: "Jo", aliases: ["Joanne", "Jojo"], clues: ["Female, 40+", "Blonde / black hair", "Two dogs"] },
];

export function normalizePersonName(name: string) {
  return name.toLowerCase().replace(/[^a-z]/g, "");
}

export function isCorrectPerson(index: number, guess: string) {
  const person = guessPeople[index];
  return Boolean(
    person &&
    [person.name, ...person.aliases].some((acceptedName) => normalizePersonName(acceptedName) === normalizePersonName(guess))
  );
}

export function createGuessPersonOrder() {
  const order = guessPeople.map((_, index) => index);
  for (let index = order.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[swapIndex]] = [order[swapIndex], order[index]];
  }
  if (order.every((personIndex, index) => personIndex === index)) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  return order;
}

export function getGuessPersonDataIndex(personOrder: number[] | undefined, personIndex: number) {
  if (
    !personOrder ||
    personOrder.length !== guessPeople.length ||
    new Set(personOrder).size !== guessPeople.length ||
    !personOrder.every((index) => Number.isInteger(index) && index >= 0 && index < guessPeople.length)
  ) {
    return personIndex;
  }
  return personOrder[personIndex] ?? personIndex;
}
