import type { ThemeId, ThemeVoiceSlots } from "./types";

/**
 * Single source of truth for <= 8 theme voice slots per theme (4 live themes).
 * Plain, specific, sentence case, zero emoji; clarity always wins over theme.
 */
export const THEME_VOICES: Record<ThemeId, ThemeVoiceSlots> = {
  classic: {
    greeting: "Warm hearth light, carved board ready.",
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
    greeting: "Solstice afternoon. One more game?",
    resultWin: "Clear win at high noon.",
    resultDraw: "Even draw in the heat.",
    resultLoss: "Lost in open water.",
    loadingHistory: "Filling the pool…",
    emptyFriends: "No players in your circle yet. Share your code for a match.",
    emptyHistory: "No matches recorded yet.",
    notFoundHeadline: "This page dried up.",
  },
  monsoon: {
    greeting: "Rain on the glass, warm streetlamp over the board.",
    resultWin: "Clean win before the storm clears.",
    resultDraw: "Level game through the downpour.",
    resultLoss: "Outmaneuvered in the rain.",
    loadingHistory: "Fetching wet-ink match ledger…",
    emptyFriends: "No friends listed yet. Share your code for an evening match.",
    emptyHistory: "No matches recorded yet.",
    notFoundHeadline: "Streetlamp went out on that link.",
  },
};
