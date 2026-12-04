/**
 * Convert HTTP status / server error messages from room join into clear,
 * user-friendly explanations when an invite link fails.
 */
export function formatInviteJoinError(
  status: number | undefined,
  serverError: string | undefined,
  roomCode: string,
): string {
  const code = roomCode.trim().toUpperCase();

  if (status === 404) {
    return `Room ${code} was not found. The invite link may be invalid or expired.`;
  }

  if (status === 409) {
    if (serverError?.toLowerCase().includes("just joined")) {
      return `Room ${code} was just joined by another player.`;
    }
    return `Room ${code} is no longer open — the game is already in progress or finished.`;
  }

  if (status === 403) {
    return `Room ${code} is private and already full.`;
  }

  if (status === 401) {
    return `Please sign in to join room ${code}.`;
  }

  if (serverError) {
    return `Could not join room ${code}: ${serverError}`;
  }

  return `Could not join room ${code} due to a connection error. Please try again.`;
}
