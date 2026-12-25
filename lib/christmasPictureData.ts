export type ChristmasPicture = {
  fileName: string;
  answer: string;
  aliases: string[];
};

export const christmasPictures: ChristmasPicture[] = [
  {
    fileName: "christmashat.jpg",
    answer: "Santa hat",
    aliases: ["Christmas hat", "Santa's hat", "Santa Claus hat", "Father Christmas hat", "Santa cap"],
  },
  {
    fileName: "nutcracker.jpg",
    answer: "Nutcracker",
    aliases: ["Nutcracker soldier", "Christmas nutcracker", "Nutcracker doll", "Toy soldier"],
  },
  {
    fileName: "presents.jpg",
    answer: "Presents",
    aliases: ["Gifts", "Christmas presents", "Christmas gifts", "Wrapped presents", "Gift boxes"],
  },
  {
    fileName: "snowglobe.jpg",
    answer: "Snow globe",
    aliases: ["Snowglobe", "Christmas snow globe", "Snow globe ornament"],
  },
  {
    fileName: "wreath.jpg",
    answer: "Wreath",
    aliases: ["Christmas wreath", "Door wreath", "Christmas door wreath", "Holiday wreath"],
  },
];

export function normalizePictureAnswer(answer: string) {
  return answer.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function isCorrectPictureAnswer(index: number, guess: string) {
  const picture = christmasPictures[index];
  if (!picture) return false;
  const normalizedGuess = normalizePictureAnswer(guess);
  return [picture.answer, ...picture.aliases].some(
    (answer) => normalizePictureAnswer(answer) === normalizedGuess
  );
}
