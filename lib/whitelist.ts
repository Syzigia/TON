/**
 * Whitelisted user IDs that have full dashboard access.
 * NOTE: Currently all authenticated users have access (waitlist disabled).
 * To re-enable waitlist, change isWhitelisted() to check whitelistedUsers.has(userId).
 *
 * Configure via WHITELISTED_USER_IDS env variable (comma-separated).
 * Example: WHITELISTED_USER_IDS=user_abc123,user_def456,user_ghi789
 */
const whitelistedUsers = new Set(
  (process.env.WHITELISTED_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
)

export function isWhitelisted(userId: string): boolean {
  // Waitlist disabled: all authenticated users have access
  return true
  // To re-enable waitlist, use: return whitelistedUsers.has(userId)
}
