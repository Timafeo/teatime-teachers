import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { getAccountAccess, keyChoices } from "./account-access";
import { isServiceProvider } from "./providers";

export async function schoolKeyFor(userId: string, provider: string) {
  if (!isServiceProvider(provider)) return null;
  const access = await getAccountAccess(userId);
  const available = await keyChoices(userId);
  if (!access?.schoolId || !available.options.some((option) => option.id === `${provider}:school`)) return null;
  const [sealed] = await getDb()
    .select({ ciphertext: connections.ciphertext, nonce: connections.nonce })
    .from(connections)
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, access.schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, provider),
      ),
    )
    .limit(1);
  if (!sealed) return null;
  return { schoolId: access.schoolId, provider, ciphertext: sealed.ciphertext, nonce: sealed.nonce };
}
