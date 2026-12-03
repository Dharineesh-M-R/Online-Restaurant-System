/**
 * Prevents background polling intervals and out-of-order GET requests
 * from overwriting optimistic UI updates or freshly committed mutations.
 */
export class PollGuard {
  private epoch = 0;
  private activeMutations = 0;
  private cooldownUntil = 0;

  /**
   * Call before issuing a GET fetch.
   * Returns a monotonic token, or null if skipped due to an active mutation/cooldown.
   */
  beginPoll(force = false): number | null {
    if (this.activeMutations > 0) {
      return null;
    }
    if (force) {
      this.cooldownUntil = 0;
    } else if (Date.now() < this.cooldownUntil) {
      return null;
    }
    return ++this.epoch;
  }

  /**
   * Call after a GET response resolves, right before calling React setState.
   * Discards stale responses if a newer poll, invalidation, or mutation happened.
   */
  shouldApply(token: number | null, ignoreCooldown = false): boolean {
    if (token === null) return false;
    if (token !== this.epoch || this.activeMutations > 0) return false;
    if (!ignoreCooldown && Date.now() < this.cooldownUntil) return false;
    return true;
  }

  /**
   * Call immediately when an optimistic UI change / write mutation starts.
   * Invalidates any currently in-flight GET poll so it cannot roll back UI state.
   */
  beginMutation(): void {
    this.epoch += 1;
    this.activeMutations += 1;
  }

  /**
   * Call in `finally` when the write mutation finishes.
   * Keeps a short cooldown before periodic polls resume to avoid read-after-write races.
   */
  endMutation(cooldownMs = 450): void {
    this.epoch += 1;
    this.activeMutations = Math.max(0, this.activeMutations - 1);
    if (this.activeMutations === 0 && cooldownMs > 0) {
      this.cooldownUntil = Math.max(this.cooldownUntil, Date.now() + cooldownMs);
    }
  }

  /**
   * Invalidate any in-flight polls without locking future polls (e.g. context/table switch).
   */
  invalidate(): void {
    this.epoch += 1;
  }

  get hasActiveMutations(): boolean {
    return this.activeMutations > 0;
  }
}
