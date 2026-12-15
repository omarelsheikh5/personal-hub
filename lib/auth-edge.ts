/**
 * Edge-runtime-safe owner email verification helper.
 * Reads OWNER_EMAIL lazily on the server/edge and never throws if unset.
 */
export function isOwnerEmail(email: string | null | undefined): boolean {
  const configuredOwner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!configuredOwner || !email) {
    return false;
  }
  return email.trim().toLowerCase() === configuredOwner;
}
