# Zen AI Sidebar

An AI chat sidebar for the Zen browser, installed as a Sine mod. Press **⌘E** (Ctrl+E on Windows/Linux) on any web page and chat about it, with the page sitting right next to the chat.

It works on macOS, Windows and Linux with Gemini, Claude, OpenAI, DeepSeek, Ollama or any OpenAI-compatible model, and on a Mac also with Apple Intelligence (on-device, no API key).

## Requirements

[Zen Browser](https://zen-browser.app) with the [Sine](https://github.com/CosmoCreeper/Sine) mod manager, on macOS, Windows or Linux. An AI to talk to: a free Gemini key is the quickest start, or run a model locally with Ollama, or use Apple Intelligence on a Mac.

## What it does

- **Chats about the page you're on.** Summaries, questions, explanations, fact-checks. YouTube videos are summarised automatically, with clickable timestamps.
- **Add more context.** Other tabs, tab groups, links on the page, selected text, screenshots, and dropped files (PDF, Word, Excel, PowerPoint, text, images).
- **Web search only when you ask.** Turn on the globe button and it searches the web, reads the best pages and answers with numbered sources. With the globe off it never goes online. (If you'd rather Gemini and Claude searched by themselves when a question needs it, set **Web search** in the settings.)
- **Follows links.** Say "open the second source" or paste a link that's on the page.
- **Works in Notion.** Reads the whole Notion page through your signed-in session, and goes between pages: it opens the subpages and linked pages that have what you asked about.
- **Shows its work.** A small activity line shows what it's doing (reading, searching, thinking), and you can expand it to see every page it opened.
- **Checks itself.** On Apple Intelligence it checks figures, dates and quotes against the page and sources, and flags anything it can't find.
- **Knows what it's reading.** Emails, recipes, products, job posts, discussions, code, PDFs, videos and puzzles are each handled in their own way: the site's own data (prices, ingredients, pay) comes first, tables and code are read properly, and on Apple Intelligence the help fits the page (a reply ready to paste, a recipe scaled in code, a puzzle hint from the board). On NYT Games it knows exactly which game you're on, the Midi as well as the Mini, and answers, checks and hints come from the NYT's own puzzle data (with your NYT sign-in) instead of the model's guesses.
- **Skills and mentions.** Saved prompts with `/`, and `@` to mention tabs or shape the answer (`@list`, `@steps`, `@table`).
- **Looks native.** It sits on the opposite side from your tab sidebar, matches your Zen space colours, and keeps history on your computer (optional).

## Install

1. Put the files at the root of a public GitHub repo and set `homepage` in `theme.json` to its URL.
2. In Zen: Settings → Sine → turn on **Enable installing JS from unofficial sources**. (Without this, Sine skips the script and nothing appears.)
3. Install the mod from the repo URL in Sine, make sure it's enabled, and restart Zen.
4. Disable the old *Page Summary* mod if you have it. Both use ⌘E.

The script must be named `dia-sidebar.uc.js`. On first open, a short guide helps you pick a model.

## Using Apple Intelligence with AFM Server (Mac only)

Apple Intelligence only exists on macOS, so on Windows and Linux it is never shown, offered or mentioned anywhere in the mod. Skip to *Other models* below.

Apple Intelligence runs on your Mac through **AFM Server**, a small menu bar app that lets other apps talk to Apple's on-device model. The mod is already set up for its default address, so you mostly just install it and leave it running.

**You need:** a Mac with Apple Silicon, macOS 26 (Tahoe) or later, and Apple Intelligence turned on and finished downloading (System Settings → Apple Intelligence & Siri).

**Set up**

1. Download the latest `afm-server` zip from the project's Releases page (github.com/Techopolis/afm-server/releases), unzip it, move `afm-server.app` to Applications and open it.
2. A lightning bolt appears in the menu bar. Green means the server is running. It starts by itself on port 11435.
3. In Zen, open the sidebar on a web page and pick **Apple Intelligence** from the model menu. Nothing else to configure.

**Keep it working**

- **You don't need to keep it open.** If AFM Server isn't running when you use Apple Intelligence, the mod starts it hidden in the background and waits for it (you can turn this off in the settings, under Apple Intelligence). The first answer after that takes a few seconds longer while the model loads. To have it running from login instead, add it in System Settings → General → Login Items & Extensions.
- **Quick test:** in Terminal, `curl http://127.0.0.1:11435/debug/health` should answer with `"status": "ok"`.
- **Changed the port?** Set the same port in the mod: Settings → Apple Intelligence → **AFM Server address**, for example `http://127.0.0.1:12000/v1`.
- **AFM Server asks for an API key?** Paste it into **AFM Server API key** in the same place. If it doesn't, leave that blank.
- **AFM Server's built-in tools stay off.** AFM Server can run shell commands and edit files on your Mac when a request has no tools of its own. The mod always sends its own (harmless) tool list, so those never run from the sidebar. For extra safety you can point `PI_WORKSPACE_ROOT` at an empty folder.
- **Leave AFM Server's own System Prompt setting empty or at its default** (⌘, in the app). The mod sends its own instructions with every message, and a second set may compete with them. If answers feel off, check it.

**Getting the best answers**

- Apple's on-device model has a small memory (about 4,096 tokens), so the mod works in several steps instead of one big one. That's what the **Effort** slider (model menu) controls. **Low** is quick. **Medium** is one careful pass. **High** reads long pages in parts, shows its answer straight away and then fact-checks it, correcting it only if something is wrong. **Max** checks twice. Higher effort is slower but more accurate, and it doesn't make answers longer.
- Press the **globe** for anything about the outside world or recent events. The model's own knowledge is limited, and it never searches the web unless the globe is on.
- It reads text only. It can't look at images, and a PDF has to have real text in it.
- Apple's safety rules can refuse some questions. Rephrase and try again.
- AFM Server handles about three requests at a time by default and queues the rest, so many chats at once will feel slower.

**If something's wrong**

| Problem | Likely fix |
|---|---|
| "Couldn't reach Apple Intelligence" or "couldn't be started" | Check AFM Server is installed in Applications (the mod starts it by itself), the bolt is green, and the port matches the mod's address. |
| Empty or generic replies | Apple Intelligence isn't on, or is still downloading. Check System Settings. |
| Port already in use | Change the port in AFM Server's menu bar controls, then update the address in the mod. |

## Windows and Linux

The setup guide opens the first time you press **Ctrl+E**. It leads with Google Gemini, which needs only a free API key from Google AI Studio. You can also use Claude, OpenAI or DeepSeek with an API key, or run a model on your own computer with Ollama (no key at all). Until a model is added, the pill at the top of the sidebar says *Choose a model*, and sending a message opens setup.

## Other models

Click the model name at the top left of the sidebar, then **Add or manage models…**. Gemini, Claude, OpenAI and DeepSeek need an API key. Ollama and other local servers need only their address. The **Effort** slider also sets how hard Claude, Gemini and GPT-5 / o-series models think. The mod picks the setting each model accepts (Claude 4.7 and newer, including 5.x, use adaptive thinking; older Claude models use a thinking budget) and quietly retries if a provider rejects one, so you don't have to configure anything. Keys are stored as plain text in `dia-sidebar-models.json` in your Firefox profile, never in this repo.

## Settings

Sine → this mod → settings. Changes apply straight away, including to a sidebar that's already open. Automatic summaries (on every new page you move to while the sidebar is open, or only on YouTube videos), web search (globe only, or also automatic for Gemini and Claude), Enter-to-send, search provider (Google, DuckDuckGo, Brave or SearXNG), what to attach, colours and text size, saving history, and, on a Mac, the AFM Server address and key under Apple Intelligence. You can also run the setup guide again from there (it removes the models you added, and asks first). Model and effort are in the sidebar's model menu.

## Privacy

- **Your chat goes only to the model you chose.** With Apple Intelligence or Ollama nothing leaves your computer.
- **The web is only touched when you ask.** With the globe on, your search words go to your chosen search provider (Google by default, with DuckDuckGo as the fallback) and the result pages are fetched by your browser. With the globe off, the sidebar only reads the page you're on and the links on it, unless you've set **Web search** to let Gemini and Claude search by themselves (their searches then run through Google or Anthropic).
- **Nothing is sent to the author.** There are no accounts, analytics or telemetry.
- **Everything is stored on your computer,** as plain-text files in your Firefox profile folder: `dia-sidebar-models.json` (your models and API keys), `dia-sidebar-chats.json` and `dia-sidebar-skills.json`. You can turn chat history off in the settings, and chats are never saved from private windows.

## If nothing appears

1. It only opens on a real web page. On a new tab the URL bar icon is dimmed on purpose.
2. No chat icon when you hover the URL bar means the script isn't running. Recheck the Sine steps above.
3. Open the Browser Console (⌘⇧J on a Mac, Ctrl+Shift+J on Windows and Linux) and search for `dia-sidebar`. You should see `loaded`. `Failed to load script` means the script has the wrong filename.

## Not included

Connected apps (Gmail, Calendar, Slack), voice dictation, HEIC images and memory. Old `.doc`, `.xls` and `.ppt` files aren't read, only the modern formats. Pages that need you signed in can't be opened from a link, so open them in a tab and add the tab.

## Files

`dia-sidebar.uc.js` (everything), `theme.json`, `preferences.json`, `chrome.css`, `settings.css` (the look of the settings page). See `CHANGELOG.md` for what's in each version.

## Credits and licence

Released under the MIT licence (see `LICENSE`). The provider logos in the setup guide are from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT) and the chat icon is from Ionicons (MIT); see `THIRD_PARTY_NOTICES.md`. The logos are trademarks of their owners and are shown only to identify each service. This project is not affiliated with or endorsed by Apple, Google, Anthropic, OpenAI, DeepSeek or Ollama.
