import { LogInIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { signIn, type Provider } from "@/lib/account"

/** How each provider is named on its button. */
const NAMES: Record<Provider, string> = { github: "GitHub", google: "Google" }

/**
 * One button per provider the deploy has, one under the other: the sign-in the setup wizard's first
 * step and the Sync card both offer. A provider absent here is one Identity doesn't have enabled,
 * so nothing offers a sign-in that would be refused (`netlify/lib/accounts.ts`, and the dashboard
 * setting `docs/agents/sync.md` names).
 */
export function SignInButtons({ providers }: { providers: Provider[] }) {
  return (
    <div className="flex w-full flex-col gap-3">
      {providers.map((provider) => (
        <Button
          key={provider}
          size="lg"
          className="h-11 w-full"
          onClick={() => signIn(provider)}
        >
          <LogInIcon data-icon="inline-start" />
          Sign in with {NAMES[provider]}
        </Button>
      ))}
    </div>
  )
}
