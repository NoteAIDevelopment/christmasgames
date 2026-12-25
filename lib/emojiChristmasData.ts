export type EmojiMovieQuestion = {
  clue: string;
  answer: string;
  acceptedAnswers: string[];
};

export const emojiChristmasQuestions: EmojiMovieQuestion[] = [
  { clue: "🏠👦🎄", answer: "Home Alone", acceptedAnswers: ["home alone"] },
  { clue: "🧝🎅🍪", answer: "Elf", acceptedAnswers: ["elf"] },
  { clue: "💚😠🎁", answer: "The Grinch", acceptedAnswers: ["the grinch", "grinch"] },
  { clue: "🚂❄️🎅", answer: "The Polar Express", acceptedAnswers: ["the polar express", "polar express"] },
  { clue: "🎅📜🏠", answer: "The Santa Clause", acceptedAnswers: ["the santa clause", "santa clause"] },
  { clue: "👻🕰️🎄", answer: "A Christmas Carol", acceptedAnswers: ["a christmas carol", "christmas carol", "scrooge"] },
  {
    clue: "🚗🎄💡",
    answer: "National Lampoon's Christmas Vacation",
    acceptedAnswers: ["national lampoon's christmas vacation", "christmas vacation"],
  },
  {
    clue: "🎅🏙️⚖️",
    answer: "Miracle on 34th Street",
    acceptedAnswers: ["miracle on 34th street", "miracle on 34th st"],
  },
];

export function normalizeMovieAnswer(answer: string) {
  return answer.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function isCorrectMovieAnswer(index: number, guess: string) {
  const question = emojiChristmasQuestions[index];
  if (!question) return false;
  const normalizedGuess = normalizeMovieAnswer(guess);
  return [question.answer, ...question.acceptedAnswers].some(
    (answer) => normalizeMovieAnswer(answer) === normalizedGuess
  );
}
