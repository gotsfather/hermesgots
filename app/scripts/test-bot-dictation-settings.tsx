/**
 * A bot's AI Dictation page: the words its speech leans towards, the model that tidies a take and the
 * level it is tidied at — the settings the host's `stt` tab cannot hold, since none is a
 * `config.yaml` key (ADR 0063, ADR 0234). Recovered from the Speech-to-text page's own tests, cut to
 * the three cards this page keeps.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  add,
  addButton,
  addField,
  editor,
  here,
  lines,
  loading,
  modelRow,
  off,
  openAdd,
  openCleanup,
  removeButton,
  routedEditor,
  row,
  seed,
  seedCache,
  sheetButton,
  speech,
  speechReads,
  switchIn,
  valueColour,
  valueOf,
  vocabulary,
  writes,
} from "./dictation-page-kit.tsx"
import {
  click,
  find,
  findAll,
  missing,
  mount,
  type,
  until,
} from "./component-kit.tsx"
import { connectionKey } from "@/lib/connection"
import { db } from "@/lib/db"

/** The page itself, and its row in the list beside it. */
const page = () => find("[data-bot-dictation-settings]")
const pageRow = () => find('[data-bot-page="dictation-settings"]')
const headings = () => findAll("[data-bot-dictation-settings] h2").map((one) => one.textContent)
/** Any button on screen showing nothing but Done: the footer every drill-in used to end with. */
const doneFooter = () => findAll("button").find((one) => one.textContent?.trim() === "Done") ?? null
/** The four cards the level picker draws, and which of them the host says is in play. */
const levelCards = () => findAll("[data-cleanup-level]")
const pressed = (level: string) =>
  findAll(`[data-cleanup-level="${level}"]`)[0]?.getAttribute("aria-pressed")

test("the list's last row opens AI Dictation, and the page draws its three cards", async () => {
  await seed(
    "page",
    ["dictation", "speech_model", "cleanup_level"],
    { vocabulary: ["Ada"] },
    { speech: speech() },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.ok(pageRow(), "the AI Dictation row is in the list beside the page")
    assert.ok(page(), "and the page is the one drawn")
    assert.equal(here(), "/settings/bots/bot-1/dictation-settings", "at the address of its own")
    assert.deepEqual(
      [...(page()?.querySelectorAll("[data-setting]") ?? [])].map(
        (one) => one.getAttribute("data-setting"),
      ),
      ["vocabulary", "cleanup-model", "cleanup-level"],
      "the three settings, each its own card",
    )
    assert.deepEqual(headings(), [], "no group headings: the rows need none")
    assert.equal(
      findAll("[data-bot-dictation-settings] input").length,
      0,
      "no text box sits inside a settings card",
    )
    assert.deepEqual(
      lines(row("vocabulary")),
      ["Vocabulary", "The words this bot's speech leans towards", "1 word"],
      "Vocabulary's title, its line and its count",
    )
    assert.deepEqual(
      lines(row("cleanup-model")),
      ["Cleanup model", "The model that tidies a take's finished words", "Default"],
      "Cleanup model's lines, its value the default",
    )
    assert.deepEqual(
      lines(row("cleanup-level")),
      ["Cleanup level", "How much the tidying changes in a take", "Light"],
      "and the level the host runs",
    )
  })
})

test("a host that can't hear a take draws no row, and its address lands on the bot's page", async () => {
  await seed("no-dictation", ["general_page", "speech_model"])
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.ok(missing('[data-bot-page="dictation-settings"]'), "no AI Dictation row")
    assert.ok(missing("[data-bot-dictation-settings]"), "no AI Dictation page")
    assert.equal(here(), "/settings/bots/bot-1", "the address is the bot's own")
    assert.ok(find("[data-bot-card]"), "and the bot's own page is drawn")
  })
})

test("Vocabulary reads Not set where the bot holds none, and its row drills into the words", async () => {
  await seed("vocabulary-none", ["dictation", "speech_model"], {}, { speech: speech() })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.equal(valueOf(row("vocabulary")), "Not set", "a setting holding nothing says so")
    assert.equal(valueColour(row("vocabulary")), "muted", "muted rather than the accent colour")
    await click(row("vocabulary"))
    assert.equal(
      here(),
      "/settings/bots/bot-1/dictation-settings/vocabulary",
      "the row drills into the words themselves",
    )
    assert.ok(vocabulary(), "and the words are what is drawn")
    assert.ok(!page(), "in place of the page")
  })
})

test("the Vocabulary detail lists the bot's words, each with a way to remove it", async () => {
  await seed("vocabulary-detail", ["dictation"], { vocabulary: ["Gots", "Ada"] })
  await mount(editor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    assert.ok(vocabulary(), "the words are the page's own content")
    const body = vocabulary()?.textContent ?? ""
    assert.match(body, /Gots/, "the bot's first word")
    assert.match(body, /Ada/, "and the second")
    assert.ok(removeButton("Ada"), "each word has a button that names the word it removes")
    assert.equal(findAll("[data-vocabulary] h2").length, 0, "no heading over the list")
    assert.equal(addField(), null, "and no add field on the list: the header's + opens one")
    assert.doesNotMatch(body, /No words yet\./, "the empty line stays away while words are held")
  })
})

test("the Vocabulary detail says No words yet. as a line of text, not a card", async () => {
  await seed("vocabulary-empty", ["dictation"])
  await mount(editor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    assert.match(vocabulary()?.textContent ?? "", /No words yet\./, "the empty list says so")
    assert.ok(!removeButton("Gots"), "with no word to remove")
    assert.equal(
      vocabulary()?.querySelector("[data-settings-group]"),
      null,
      "and no card around a list holding nothing",
    )
  })
})

test("the header's + opens the word sheet, and Add writes it into the bot's record", async () => {
  await seed("adding", ["dictation"])
  await mount(routedEditor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    assert.equal(addField(), null, "no field on the page itself")
    await openAdd()
    assert.equal(
      find('[data-slot="sheet-title"]')?.textContent,
      "Add a word",
      "the sheet says what it adds",
    )
    assert.equal(addButton()?.getAttribute("aria-label"), "Add a word", "and the + names it too")
    assert.equal(sheetButton("Add")?.hasAttribute("disabled"), true, "Add waits for a word")
    await type(addField(), "Gots")
    assert.equal(sheetButton("Add")?.hasAttribute("disabled"), false, "and opens once one is typed")
    await add()
    await until(async () => Boolean(removeButton("Gots")), "the word on the list")
    const saved = await db.profiles.get("bot-1")
    assert.deepEqual(saved?.vocabulary, ["Gots"], "and in the bot's record")
    assert.ok((saved?.updatedAt ?? 0) > 1, "the record is stamped as changed")
    assert.equal(addField(), null, "the sheet closes on the write")
  })
})

test("a word the list already holds is not added again", async () => {
  await seed("repeated", ["dictation"], { vocabulary: ["Gots"] })
  await mount(routedEditor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    await openAdd()
    await type(addField(), "gots")
    await add()
    assert.equal((await db.profiles.get("bot-1"))?.vocabulary?.length, 1, "the list keeps one")
    assert.ok(!removeButton("gots"), "the spelling it already has stands")
    assert.ok(removeButton("Gots"), "and the word it holds is untouched")
  })
})

test("a word removed from the screen leaves the record", async () => {
  await seed("removing", ["dictation"], { vocabulary: ["Gots", "Ada"] })
  await mount(editor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    await click(removeButton("Ada"))
    await until(async () => !removeButton("Ada"), "the word to leave the screen")
    assert.deepEqual((await db.profiles.get("bot-1"))?.vocabulary, ["Gots"])
    assert.ok(removeButton("Gots"), "the words beside it stay")
  })
})

test("the Vocabulary page has no Done of its own: the screen's back returns to the page", async () => {
  await seed("vocabulary-back", ["dictation"], { vocabulary: ["Gots"] }, { speech: speech() })
  await mount(routedEditor("/settings/bots/bot-1/dictation-settings/vocabulary"), async () => {
    await until(async () => Boolean(vocabulary()), "the words")
    assert.equal(find("h1")?.textContent, "Vocabulary", "the screen is titled with the page")
    assert.equal(doneFooter(), null, "and no Done footer repeats the header's way out")
    await click(find('button[aria-label="Back"]'))
    await until(async () => Boolean(page()), "the page the row sits in")
    assert.equal(here(), "/settings/bots/bot-1/dictation-settings", "the page's own address")
    assert.ok(!vocabulary(), "with the list gone")
  })
})

test("Cleanup model reads Default where nothing is picked, and opens the bot's own models", async () => {
  await seed("cleanup-allowed", ["dictation", "speech_model"], {}, { speech: speech() })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.equal(valueOf(row("cleanup-model")), "Default", "nothing picked reads as the default")
    assert.equal(valueColour(row("cleanup-model")), "accent", "and the default is what is in play")
    await openCleanup()
    assert.equal(
      find('[data-slot="sheet-title"]')?.textContent,
      "Cleanup model",
      "the pick's sheet is titled Cleanup model",
    )
    assert.equal(
      modelRow("Default")?.getAttribute("aria-checked"),
      "true",
      "Default is the pick holding nothing means",
    )
    assert.ok(modelRow("Anthropic"), "and the bot's own providers sit under it")
  })
})

test("a cleanup model picked from a provider is written to the host, and the row names it", async () => {
  const calls = await seed(
    "cleanup-pick",
    ["dictation", "speech_model"],
    {},
    {
      speech: speech(),
      next: speech({
        cleanup: {
          model: { provider: "anthropic", model: "claude-x" },
          allowed: true,
          reason: null,
          level: "light",
        },
      }),
    },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await openCleanup()
    await click(modelRow("Anthropic"))
    await until(async () => Boolean(modelRow("claude-x")), "the provider's models")
    await click(modelRow("claude-x"))
    assert.deepEqual(
      writes(calls)[0]?.body,
      { cleanup_model: { provider: "anthropic", model: "claude-x" } },
      "one pick, the cleanup model that moved",
    )
    assert.equal(valueOf(row("cleanup-model")), "anthropic/claude-x", "the row names the pick")
    await until(async () => !modelRow("claude-x"), "the sheet to close behind the pick")
  })
})

test("the pick's Default row clears the cleanup model the bot had", async () => {
  const calls = await seed(
    "cleanup-clear",
    ["dictation", "speech_model"],
    {},
    {
      speech: speech({
        cleanup: {
          model: { provider: "anthropic", model: "claude-x" },
          allowed: true,
          reason: null,
          level: "light",
        },
      }),
      next: speech(),
    },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.equal(valueOf(row("cleanup-model")), "anthropic/claude-x", "the pick the bot holds")
    await openCleanup()
    assert.equal(modelRow("Default")?.getAttribute("aria-checked"), "false", "Default is not in play")
    await click(modelRow("Default"))
    assert.deepEqual(writes(calls)[0]?.body, { cleanup_model: null }, "clearing writes null, alone")
    assert.equal(valueOf(row("cleanup-model")), "Default", "and the row is back to the default")
  })
})

test("a host that withholds the model-override permission says so instead of offering it", async () => {
  const reason =
    "This host doesn't let Gots pick the model. Allow it with `hermes plugins enable gots`."
  await seed(
    "cleanup-denied",
    ["dictation", "speech_model"],
    {},
    { speech: speech({ cleanup: { model: null, allowed: false, reason, level: "light" } }) },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    const refused = row("cleanup-model")
    assert.ok(refused, "the row is still on the page")
    assert.deepEqual(
      lines(refused),
      ["Cleanup model", reason, "Default"],
      "its purpose line is the host's own sentence, word for word",
    )
    assert.notEqual(refused?.tagName, "BUTTON", "with no pick behind it: a tap the host ignores")
    await click(refused)
    assert.equal(findAll("[data-pick-list]").length, 0, "so no sheet opens")
  })
})

test("Cleanup level is one row that names the level, and its sheet offers all four", async () => {
  const calls = await seed(
    "cleanup-levels",
    ["dictation", "speech_model", "cleanup_level"],
    {},
    {
      speech: speech(),
      next: speech({ cleanup: { model: null, allowed: true, reason: null, level: "high" } }),
    },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(row("cleanup-level")), "the Cleanup level row")
    assert.ok(missing("[data-cleanup-level]"), "no cards on the page itself: they live in the sheet")
    await click(row("cleanup-level"))
    await until(async () => levelCards().length === 4, "the four levels")
    assert.equal(
      find('[data-slot="sheet-title"]')?.textContent,
      "Cleanup level",
      "the sheet is titled for the row it opened from",
    )
    assert.deepEqual(
      levelCards().map((card) => card.getAttribute("data-cleanup-level")),
      ["none", "light", "medium", "high"],
      "every level, weakest first",
    )
    assert.equal(pressed("light"), "true", "the one in play is marked")
    assert.equal(pressed("high"), "false", "and only one card is")
    assert.ok(
      levelCards().every((card) => (card.textContent ?? "").length > 40),
      "each card says what it changes and shows the same sentence at its level",
    )
    await click(find('[data-cleanup-level="high"]'))
    assert.deepEqual(writes(calls)[0]?.body, { cleanup_level: "high" }, "one level, written to the host")
    await until(
      async () => lines(row("cleanup-level")).at(-1) === "High",
      "the row naming the level the host now runs",
    )
    assert.ok(missing("[data-cleanup-level]"), "and the sheet closed behind the pick")
  })
})

test("the Hearing prompt row is not offered until Developer is on", async () => {
  await seed(
    "hearing-hidden",
    ["dictation", "speech_model", "cleanup_level", "hearing_prompt"],
    {},
    { speech: speech() },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.equal(row("hearing-prompt"), null, "no Developer switch, no experimental row")
    assert.ok(row("cleanup-model"), "while the cleanup's own row is still there")
  })
})

test("a host that takes a level but not a Hearing prompt draws the level alone", async () => {
  await seed(
    "hearing-absent",
    ["dictation", "speech_model", "cleanup_level"],
    {},
    { speech: speech() },
  )
  await db.settings.update("settings", { developer: true })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.ok(row("cleanup-level"), "the level the host does take is offered")
    await until(async () => Boolean(row("cleanup-model")), "the cleanup's own rows")
    assert.equal(row("hearing-prompt"), null, "and no switch for the prompt it never took")
  })
})

test("a Developer's Hearing prompt switch is written to the host and read back", async () => {
  const calls = await seed(
    "hearing-shown",
    ["dictation", "speech_model", "cleanup_level", "hearing_prompt"],
    {},
    { speech: speech(), next: speech({ hearing: { sent: true } }) },
  )
  await db.settings.update("settings", { developer: true })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    // The switch waits on the device's own read of the Developer flag, so it lands after the rows.
    await until(async () => Boolean(switchIn("hearing-prompt")), "the Hearing prompt switch")
    assert.equal(
      switchIn("hearing-prompt")?.getAttribute("aria-checked"),
      "false",
      "a bot hears its takes unprompted until it says otherwise",
    )
    await click(switchIn("hearing-prompt"))
    assert.deepEqual(writes(calls)[0]?.body, { hearing_prompt: true }, "one switch, written to the host")
    await until(
      async () => switchIn("hearing-prompt")?.getAttribute("aria-checked") === "true",
      "the switch reading back on",
    )
    // The host answered the block it now holds, so this device's copy moves with it.
    const profile = await db.profiles.get("bot-1")
    assert.ok(profile)
    await until(
      async () => (await db.speechCache.get(connectionKey(profile)))?.speech.hearing.sent === true,
      "the write kept on this device",
    )
  })
})

test("a host too old to take a level offers the cleanup model alone", async () => {
  await seed("levels-absent", ["dictation", "speech_model"], {}, { speech: speech() })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.ok(row("cleanup-model"), "the model's row is still there")
    assert.equal(row("cleanup-level"), null, "and no level the host would refuse to store")
  })
})

test("a bot whose takes leave the host greys Cleanup's rows and says nothing about it", async () => {
  const calls = await seed(
    "cleanup-cloud",
    ["dictation", "speech_model", "cleanup_level", "hearing_prompt"],
    {},
    {
      speech: speech({
        provider: { name: "groq", backend: null, cloud: true },
        hearing: { sent: false },
      }),
    },
  )
  await db.settings.update("settings", { developer: true })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(row("hearing-prompt")), "the cleanup's rows")
    for (const name of ["cleanup-level", "cleanup-model"])
      assert.equal(off(row(name)), true, `the rows are drawn as shut, ${name} takes no taps`)
    const card = row("cleanup-level")?.closest("[data-settings-group]")
    assert.equal(
      /only available|local models/i.test(card?.textContent ?? ""),
      false,
      "and no sentence explains the greying",
    )
    assert.equal(off(switchIn("hearing-prompt")), true, "nor the Hearing prompt's switch")
    await click(row("cleanup-level"))
    assert.equal(findAll("[data-cleanup-levels]").length, 0, "so nothing opens under it")
    assert.deepEqual(writes(calls), [], "and the row's value is not written")
  })
})

test("a bot that hears on its own host keeps Cleanup live", async () => {
  await seed(
    "cleanup-local",
    ["dictation", "speech_model", "cleanup_level"],
    {},
    { speech: speech({ provider: { name: "local", backend: "local", cloud: false } }) },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(row("cleanup-level")), "the cleanup's rows")
    assert.equal(off(row("cleanup-level")), false, "the level takes taps")
    assert.equal(off(row("cleanup-model")), false, "and so does the model")
    await click(row("cleanup-level"))
    await until(async () => Boolean(find("[data-cleanup-levels]")), "the level's own cards")
  })
})

test("a host that carries no level keeps the page it had, cloud route or not", async () => {
  await seed(
    "cleanup-old-host",
    ["dictation", "speech_model"],
    {},
    { speech: speech({ provider: { name: "groq", backend: null, cloud: true } }) },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(row("cleanup-model")), "the cleanup's rows")
    assert.equal(off(row("cleanup-model")), false, "and the model row stays as it was")
  })
})

test("the page opens on the last answer this device read, its rows muted until a fresh one lands", async () => {
  const calls = await seed(
    "cached-page",
    ["dictation", "speech_model", "stt_settings", "cleanup_level"],
    {},
    { speech: speech({ stt: undefined }), stallSpeech: true },
  )
  await seedCache()
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(row("cleanup-level")), "the rows the cached copy holds")
    assert.equal(loading(), null, "rows rather than a loader")
    for (const name of ["cleanup-level", "cleanup-model"])
      assert.equal(off(row(name)), true, `${name} takes no taps until the host answers`)
    await click(row("cleanup-level"))
    assert.equal(findAll("[data-cleanup-levels]").length, 0, "so a tap on it opens nothing")
    assert.deepEqual(writes(calls), [], "and nothing is written from a value that may be stale")
  })
})

test("a cleanup pick the host refuses leaves the old model in place, under its own sentence", async () => {
  const sentence = "That model can't tidy a take on this host."
  const calls = await seed(
    "cleanup-refused",
    ["dictation", "speech_model"],
    {},
    { speech: speech(), refuse: sentence },
  )
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await openCleanup()
    await click(modelRow("Anthropic"))
    await until(async () => Boolean(modelRow("claude-x")), "the provider's models")
    await click(modelRow("claude-x"))
    const notice = '[data-bot-dictation-settings] [role="alert"]'
    await until(async () => Boolean(find(notice)), "the host's sentence")
    assert.deepEqual(
      writes(calls)[0]?.body,
      { cleanup_model: { provider: "anthropic", model: "claude-x" } },
      "the pick was written",
    )
    assert.equal(valueOf(row("cleanup-model")), "Default", "the old model stays in place")
    assert.equal(
      find(notice)?.textContent?.trim(),
      sentence,
      "and the host's own sentence, in full, leads the page",
    )
    assert.equal(
      findAll(`${notice} button`).length,
      0,
      "with no control: a write has nothing a retry could re-run",
    )
  })
})

test("a bot this device never read shows a loader in place of its rows", async () => {
  await seed("loading", ["dictation", "speech_model"], {}, { stallSpeech: true })
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    assert.ok(loading(), "a loader, rather than a page of blanks")
    assert.equal(row("cleanup-model"), null, "and none of the page's rows")
  })
})

test("a failed read leaves the cached copy muted, under the host's own sentence", async () => {
  await seed(
    "cached-failed",
    ["dictation", "speech_model", "cleanup_level"],
    {},
    { refuseSpeech: "Speech-to-text is turned off on this host." },
  )
  await seedCache()
  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    await until(async () => Boolean(find("[data-bot-dictation-settings] [role='alert']")), "the sentence")
    assert.match(
      find("[data-bot-dictation-settings] [role='alert']")?.textContent ?? "",
      /turned off on this host/,
      "the reason the copy may be old",
    )
    assert.equal(valueOf(row("cleanup-level")), "Light", "the cached answer stays under it")
    assert.equal(off(row("cleanup-level")), true, "muted, not trusted")
  })
})

test("a read the host refused says so, with a way to ask again, and the tap draws the page", async () => {
  const calls = await seed(
    "refused-read",
    ["dictation", "speech_model", "cleanup_level"],
    {},
    { speech: speech(), speechRefusals: 1 },
  )

  await mount(editor("/settings/bots/bot-1/dictation-settings"), async () => {
    const notice = '[data-bot-dictation-settings] [role="alert"]'
    await until(async () => Boolean(find(notice)), "the refusal to be said")
    assert.equal(
      find(notice)?.textContent?.trim(),
      "Speech-to-text is turned off on this host.",
      "the notice holds the host's own sentence",
    )
    const retry = findAll(`${notice} button`)[0] ?? null
    assert.ok(retry, "and one control offering to ask the same read again")
    assert.equal(speechReads(calls).length, 1, "the page asked its speech read once, and was refused")

    await click(retry)
    await until(async () => Boolean(row("cleanup-level")), "the host's own answer")

    assert.equal(speechReads(calls).length, 2, "the tap asked the same route again, once")
    assert.ok(missing(notice), "the notice goes with it")
  })
})
