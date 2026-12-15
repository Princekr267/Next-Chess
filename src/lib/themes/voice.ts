import type { ThemeId, ThemeVoiceSlots } from "./types";

/**
 * Single source of truth for <= 8 theme voice slots per theme.
 * Plain, specific, sentence case, zero emoji; clarity always wins over theme.
 */
export const THEME_VOICES: Record<ThemeId, ThemeVoiceSlots> = {
  classic: {
    greeting: "Warm clay chess, ready whenever you are.",
    resultWin: "You won.",
    resultDraw: "Game drawn.",
    resultLoss: "You lost.",
    loadingHistory: "Loading matches…",
    emptyFriends: "No friends yet. Share your code above or paste a friend's code to connect.",
    emptyHistory: "No recorded games yet. Play a bot match or online duel to start your ledger.",
    notFoundHeadline: "Square not found.",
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
  summer: {
    greeting: "Bright stone tiles, clear noon light across the board.",
    resultWin: "Clear win at high noon.",
    resultDraw: "Even draw in the heat.",
    resultLoss: "Lost in open water.",
    loadingHistory: "Checking summer match sheet…",
    emptyFriends: "No players in your circle yet. Share your code for a match.",
    emptyHistory: "No games logged yet. Start a match to record your first result.",
    notFoundHeadline: "Closed for midday.",
  },
  monsoon: {
    greeting: "Rain on the glass, steady lamp across the board.",
    resultWin: "Clean win before the storm clears.",
    resultDraw: "Level game through the downpour.",
    resultLoss: "Outmaneuvered in the rain.",
    loadingHistory: "Fetching wet-ink match ledger…",
    emptyFriends: "No friends listed yet. Share your code for an evening match.",
    emptyHistory: "No matches recorded yet.",
    notFoundHeadline: "Street lamp went out on that link.",
  },
  autumn: {
    greeting: "Low golden sun across oiled walnut and maple.",
    resultWin: "Point taken cleanly at dusk.",
    resultDraw: "Shared honour at dusk.",
    resultLoss: "Beaten before dark.",
    loadingHistory: "Turning back the match log…",
    emptyFriends: "No rivals added yet. Share your code to invite someone.",
    emptyHistory: "No games recorded yet.",
    notFoundHeadline: "Trail ran out past the trees.",
  },
  evergreen: {
    greeting: "Green baize, brass inlay, quiet club room.",
    resultWin: "Clean sweep on felt.",
    resultDraw: "Split point at the table.",
    resultLoss: "Outplayed on the baize.",
    loadingHistory: "Fetching club ledger…",
    emptyFriends: "No club partners yet. Share your code to connect.",
    emptyHistory: "No club games recorded yet.",
    notFoundHeadline: "Table not found.",
  },
};
