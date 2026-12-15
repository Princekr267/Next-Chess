import type { ThemeId, ThemeVoiceSlots } from "./types";

/**
 * Single source of truth for <= 8 theme voice slots per theme.
 * Plain, specific, sentence case, zero emoji; clarity always wins over theme.
 */
export const THEME_VOICES: Record<ThemeId, ThemeVoiceSlots> = {
  classic: {
    greeting: "Warm hearth chess, ready whenever you are.",
    resultWin: "You won.",
    resultDraw: "Game drawn.",
    resultLoss: "You lost.",
    loadingHistory: "Loading matches…",
    emptyFriends: "No friends yet. Share your code above or paste a friend's code to connect.",
    emptyHistory: "No recorded games yet. Play a bot match or online duel to start your ledger.",
    notFoundHeadline: "This board does not exist.",
  },
  frost: {
    greeting: "Crisp winter window, clear glass on the board.",
    resultWin: "Victory on clean ice.",
    resultDraw: "Match held to a draw.",
    resultLoss: "Defeat across the frost.",
    loadingHistory: "Clearing frost from records…",
    emptyFriends: "No challengers in your circle yet. Share your code to open a match.",
    emptyHistory: "No matches etched yet. Play a bot or friend game to record one.",
    notFoundHeadline: "This room has frozen over.",
  },
  midnight: {
    greeting: "Late hall, quiet clock, sharp focus.",
    resultWin: "Win before the bell.",
    resultDraw: "Honours even at midnight.",
    resultLoss: "Time ran cold.",
    loadingHistory: "Checking match ledger…",
    emptyFriends: "No rivals listed yet. Share your code for a late game.",
    emptyHistory: "No games logged yet.",
    notFoundHeadline: "Hall door closed.",
  },
  hearth: {
    greeting: "Lamplight on walnut, steady pace.",
    resultWin: "Well played by the hearth.",
    resultDraw: "Evenly shared.",
    resultLoss: "Better luck next round.",
    loadingHistory: "Opening match book…",
    emptyFriends: "No tablemates yet. Share your code to invite someone over.",
    emptyHistory: "No games saved yet.",
    notFoundHeadline: "Empty chair.",
  },
  evergreen: {
    greeting: "Green baize, brass inlay, quiet room.",
    resultWin: "Clean sweep on felt.",
    resultDraw: "Split point at the table.",
    resultLoss: "Outplayed on the baize.",
    loadingHistory: "Fetching club ledger…",
    emptyFriends: "No club partners yet. Share your code to connect.",
    emptyHistory: "No club games recorded yet.",
    notFoundHeadline: "Table not found.",
  },
};
