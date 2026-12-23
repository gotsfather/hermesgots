/**
 * Your sent message lights its `/skill` and `@reference` words in its bubble, as the composer's field
 * did while it was typed, and leaves code, links and unknown words plain.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { MyBubble } from "@/components/chat-parts"
import { mount } from "./component-kit"

const lit = () =>
  [...document.querySelectorAll('[data-slot="my-bubble"] [data-pick]')].map(
    (one) => one.textContent,
  )

test("a sent message accents the skills and mentions it names", async () => {
  await mount(
    <MyBubble
      text="/plan the trip, then ask @Scout about **/review** and @Nobody"
      botName="Hermes"
      picks={{ skills: ["plan", "review"], mentions: ["Scout"] }}
    />,
    async () => {
      assert.deepEqual(lit(), ["/plan", "@Scout", "/review"])
    },
  )
})

test("code, links and paths stay plain", async () => {
  await mount(
    <MyBubble
      text="run `/plan` on /usr/bin/plan and [/plan](https://example.com) but /plan here"
      botName="Hermes"
      picks={{ skills: ["plan"], mentions: [] }}
    />,
    async () => {
      assert.deepEqual(lit(), ["/plan"], "only the bare word is lit")
    },
  )
})

test("a bubble with no names to match draws its words as before", async () => {
  await mount(<MyBubble text="/plan it" botName="Hermes" />, async () => {
    assert.deepEqual(lit(), [])
  })
})
