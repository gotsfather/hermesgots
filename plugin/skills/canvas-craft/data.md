# Data that changes while the page is open

A page that shows data someone else can change — you from a chat or a routine, or the same canvas
open on another device — listens for it, so the reader never has to leave and come back:

```js
canvas.data.onChange(async ({ collections }) => {
  if (collections.includes("tasks")) render(await canvas.data.list("tasks"))
})
```

`onChange` is called once the device's copy has the new documents, with the collections that moved,
and returns a function that stops listening. Read again in it; it carries no documents. A page that
doesn't listen is offered a reload instead, which loses whatever the reader was doing.
