import { LogInIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { signIn, type Provider } from "@/lib/account"

/** How each provider is named on its button. */
const NAMES: Record<Provider, string> = { github: "GitHub", google: "Google" }

/** One action per provider, for a step whose foot draws them the way it draws every action. */
export function signInActions(providers: Provider[]) {
  return providers.map((provider) => ({
    label: `Sign in with ${NAMES[provider]}`,
    icon: <LogInIcon data-icon="inline-start" />,
    onClick: () => signIn(provider),
  }))
}

/** The sign-in a card offers where there is no step: one button per provider, one under the other. */
export function SignInButtons({ providers }: { providers: Provider[] }) {
  return (
    <div className="flex flex-col gap-3">
      {signInActions(providers).map(({ label, icon, onClick }) => (
        <Button key={label} size="lg" className="h-11" onClick={onClick}>
          {icon}
          {label}
        </Button>
      ))}
    </div>
  )
}
