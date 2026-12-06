import { requireUser } from "../lib/identity.ts"

/**
 * The signed-in account, as the app has to see it. Signing in is Identity's; which *account* a
 * sign-in is belongs to Gots (`lib/accounts.ts`), since one person can prove the same address
 * through more than one provider and Identity keeps a user per provider.
 *
 * `GET account?route=owner` answers the id every sealed document is keyed by. The app resolves it
 * once per identity and holds it, so a page that cannot resolve one writes nothing rather than
 * writing under an id another identity already owns.
 */
export default async (req: Request) => {
  if (req.method !== "GET") return Response.json({ error: "Not found" }, { status: 404 })
  const user = await requireUser(req)
  if (user instanceof Response) return user
  const route = new URL(req.url).searchParams.get("route") ?? ""
  if (route !== "owner") return Response.json({ error: "Not found" }, { status: 404 })
  return Response.json(
    { owner: user.id },
    { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } },
  )
}
