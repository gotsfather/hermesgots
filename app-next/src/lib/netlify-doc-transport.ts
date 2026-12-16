import { callFunction, failure, functionUrl } from "@/lib/account"
import { documentTransport } from "@/lib/doc-transport"

/** The Netlify sync function as the app's document transport. */
export const netlifyDocs = documentTransport(
  (method, doc, body) => callFunction(method, functionUrl("sync", { doc }), body),
  failure,
)
