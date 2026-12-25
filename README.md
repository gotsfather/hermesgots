<p align="center">
  <img src="assets/hero.png" alt="Gots: Hermes bots that got your back!" width="100%">
</p>

<p align="center">
  <a href="docs/wiki/README.md"><img src="https://img.shields.io/badge/Read-the_wiki-3F9E2A?style=for-the-badge" alt="Read the wiki"></a>
  <a href="https://hermesgots.dev"><img src="https://img.shields.io/badge/Website-hermesgots.dev-10B981?style=for-the-badge" alt="Website"></a>
  <a href="https://discord.gg/ZfHdrEPVA"><img src="https://img.shields.io/badge/Chat-Discord-5865F2?style=for-the-badge" alt="Discord"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License: MIT"></a>
</p>

**Gots is an app for AI agents that run on your own computer.** Ask from your phone, close the app, and come back to finished work. The agents run on [Hermes Agent](https://hermesagent.com), which is free and open source, like Gots.

<table>
<tr>
<td><img src="docs/wiki/images/chat.png" width="210" alt="A chat with a bot that sent a helper to get three quotes"></td>
<td><img src="docs/wiki/images/research.png" width="210" alt="A finished research guide with its sources"></td>
<td><img src="docs/wiki/images/code.png" width="210" alt="Coding sessions waiting for an answer"></td>
<td><img src="docs/wiki/images/canvas.png" width="210" alt="Small apps a bot made"></td>
</tr>
<tr>
<td align="center"><b>Chat</b><br><sub>Say what you need.</sub></td>
<td align="center"><b>Research</b><br><sub>Answers with their sources.</sub></td>
<td align="center"><b>Code</b><br><sub>Changes as pull requests.</sub></td>
<td align="center"><b>Canvas</b><br><sub>Small apps, made for you.</sub></td>
</tr>
</table>

There's more: [routines](docs/wiki/routines.md) on a schedule, [rooms](docs/wiki/rooms.md) with several bots, [meeting notes](docs/wiki/meetings.md), [calls](docs/wiki/calls.md), and [dictation](docs/wiki/dictation.md) into any app.

## Get started

You need a computer that stays on, and a phone or browser. On the computer:

```bash
# 1. Install Hermes, and set it up
curl -fsSL https://hermesagent.com/install.sh | bash
hermes setup

# 2. Add the Gots plugin
hermes plugins install gotsfather/hermesgots/plugin --enable

# 3. Link it, then start it in the background
hermes gots link
hermes gateway install
hermes gateway restart
```

Then [get the app](docs/wiki/get-the-app.md) for web, Android or Mac, and enter the address and key from step 3.

**Never done this before?** The [Quick start](docs/wiki/quick-start.md) explains every step, and how to reach your computer from your phone.

## Read more

The [wiki](docs/wiki/README.md) has everything else. It's also at [hermesgots.dev/wiki](https://hermesgots.dev/wiki), with search.

| I want to | Go to |
| --- | --- |
| Understand what this is | [What is Gots?](docs/wiki/what-is-gots.md) |
| Fix a problem | [Troubleshooting](docs/wiki/troubleshooting.md) |
| Know who can see my data | [Your data and privacy](docs/wiki/privacy.md) |
| Host the web app myself | [Self-hosting](docs/wiki/self-hosting.md) |
| Change the code | [Contributing](CONTRIBUTING.md) |

## License

[MIT](LICENSE)
