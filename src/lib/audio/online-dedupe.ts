/**
 * Deduplicates sound playback for online room moves keyed by authoritative room `version`.
 * Ensures a move arriving via both Pusher and HTTP polling never sounds twice,
 * and an optimistic local move is only sounded once when committed.
 */
export class MoveVersionDedupe {
  private lastSoundedVersion: number;

  constructor(initialVersion = 0) {
    this.lastSoundedVersion = initialVersion;
  }

  /**
   * Returns true (and advances `lastSoundedVersion`) iff `version` is strictly newer
   * than the last version for which a sound was played.
   */
  shouldPlay(version: number | null | undefined): boolean {
    if (typeof version !== "number" || !Number.isFinite(version)) {
      return false;
    }
    if (version <= this.lastSoundedVersion) {
      return false;
    }
    this.lastSoundedVersion = version;
    return true;
  }

  /** Records a version silently (e.g., on initial load or optimistic server ack). */
  markSeen(version: number | null | undefined): void {
    if (typeof version === "number" && Number.isFinite(version) && version > this.lastSoundedVersion) {
      this.lastSoundedVersion = version;
    }
  }

  getLastVersion(): number {
    return this.lastSoundedVersion;
  }
}
