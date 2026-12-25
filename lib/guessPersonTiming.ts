export const guessPersonClueIntervalMs = 10_000;
export const guessPersonAnswerWindowMs = 45_000;
export const guessPersonFinalClueAtMs = guessPersonClueIntervalMs * 2;
export const guessPersonRoundDurationMs = guessPersonFinalClueAtMs + guessPersonAnswerWindowMs;

export function getGuessPersonTiming(startedAt: Date | null, now = Date.now()) {
  const elapsed = startedAt ? Math.max(0, now - startedAt.getTime()) : 0;
  const clueIndex = Math.min(2, Math.floor(elapsed / guessPersonClueIntervalMs));
  const nextBoundary = clueIndex < 2
    ? guessPersonClueIntervalMs * (clueIndex + 1)
    : guessPersonRoundDurationMs;

  return {
    elapsed,
    clueIndex,
    secondsRemaining: Math.max(0, Math.ceil((nextBoundary - elapsed) / 1000)),
    answerWindowOpen: elapsed >= guessPersonFinalClueAtMs,
    expired: elapsed >= guessPersonRoundDurationMs,
  };
}
