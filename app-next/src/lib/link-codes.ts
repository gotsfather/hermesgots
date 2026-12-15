import type { LinkCode } from "@/lib/registry"

/** How long a held code must still have to run for setup to show it again. */
const SPARE_MS = 60_000

/**
 * One link code per account until it nearly expires, so stepping back and forth shows the same
 * command. A code is bound to the account that minted it, so another account never reuses it.
 */
export function linkCodes(make: () => Promise<LinkCode>) {
  let current: { account: string; code: LinkCode } | undefined
  let minting: { account: string; code: Promise<LinkCode> } | undefined
  return {
    held(account: string) {
      return current?.account === account && current.code.expiresAt - Date.now() > SPARE_MS
        ? current.code
        : undefined
    },
    mint(account: string) {
      if (minting?.account === account) return minting.code
      const code = make()
      minting = { account, code }
      code.then(
        (minted) => {
          current = { account, code: minted }
        },
        () => undefined,
      )
      void code
        .finally(() => {
          if (minting?.code === code) minting = undefined
        })
        .catch(() => undefined)
      return code
    },
  }
}
