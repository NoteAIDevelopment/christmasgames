type ChristmasFact = {
  value: number;
  benchmark: number;
  benchmarkDisplay: string;
  actualDisplay: string;
  question: string;
  sourceName: string;
  sourceNote?: string;
  sourceUrl: string;
};

export const higherLowerFacts: ChristmasFact[] = [
  {
    value: 12,
    benchmark: 10,
    benchmarkDisplay: "10 presents",
    actualDisplay: "12 presents",
    question: "Average presents received per UK child at Christmas (2021 survey)",
    sourceName: "TechRound / Wealthify survey",
    sourceUrl: "https://techround.co.uk/news/733m-wasted-on-unwanted-christmas-gifts-for-children/",
  },
  {
    value: 478_081_019,
    benchmark: 500_000_000,
    benchmarkDisplay: "$500M",
    actualDisplay: "$478.1M",
    question: "Worldwide box office for Home Alone (1990)",
    sourceName: "Box Office Mojo",
    sourceNote: "Worldwide gross in USD; not adjusted for inflation.",
    sourceUrl: "https://www.boxofficemojo.com/title/tt0099785/",
  },
  {
    value: 27_500_000,
    benchmark: 20_000_000,
    benchmarkDisplay: "20 million trees",
    actualDisplay: "About 25–30 million trees",
    question: "Real Christmas trees sold in the U.S. each year",
    sourceName: "National Christmas Tree Association",
    sourceUrl: "https://realchristmastrees.org/education/quick-tree-facts/",
  },
  {
    value: 50_001,
    benchmark: 45_000,
    benchmarkDisplay: "45,000 lights",
    actualDisplay: "More than 50,000 lights",
    question: "LED lights on the Rockefeller Center Christmas tree",
    sourceName: "Rockefeller Center",
    sourceUrl: "https://www.rockefellercenter.com/holidays/rockefeller-center-christmas-tree/",
  },
  {
    value: 565_225_183,
    benchmark: 550_000_000,
    benchmarkDisplay: "$550M",
    actualDisplay: "$565.2M",
    question: "Worldwide box office for The Grinch (2018)",
    sourceName: "Box Office Mojo",
    sourceNote: "Worldwide gross in USD; not adjusted for inflation.",
    sourceUrl: "https://www.boxofficemojo.com/title/tt2709692/",
  },
  {
    value: 7,
    benchmark: 8,
    benchmarkDisplay: "8 years",
    actualDisplay: "About 7 years",
    question: "Average time to grow a typical 6–7 foot real Christmas tree",
    sourceName: "National Christmas Tree Association",
    sourceUrl: "https://realchristmastrees.org/education/quick-tree-facts/",
  },
  {
    value: 80,
    benchmark: 85,
    benchmarkDisplay: "85%",
    actualDisplay: "About 80%",
    question: "Artificial trees worldwide manufactured in China",
    sourceName: "National Christmas Tree Association",
    sourceUrl: "https://realchristmastrees.org/education/quick-tree-facts/",
  },
];
