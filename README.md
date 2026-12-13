# Zen AI Sidebar

An AI chat sidebar for the Zen browser, installed as a Sine mod. Press **⌘E** (Ctrl+E on Windows/Linux) on any web page and chat about it, with the page sitting right next to the chat.

It works on macOS, Windows and Linux with Gemini, Claude, OpenAI, DeepSeek, Ollama or any OpenAI-compatible model, and on a Mac also with Apple Intelligence (on-device, no API key).

## Requirements

[Zen Browser](https://zen-browser.app) with the [Sine](https://github.com/CosmoCreeper/Sine) mod manager, on macOS, Windows or Linux. An AI to talk to: a free Gemini key is the quickest start, or run a model locally with Ollama, or use Apple Intelligence on a Mac.

## What it does

- **Chats about the page you're on.** Summaries, questions, explanations, fact-checks. YouTube videos are summarised automatically, with clickable timestamps.
- **Knows what's in front of you.** An empty chat greets you by what's on the page ("Making Creamy Lemon Pasta?", "Reviewing pull request #42?", "Stuck on the Midi?") with a few good questions to start from. It's worked out on your computer from the page's address, title and own data, with no model involved.
- **Add more context.** Other tabs, tab groups, links on the page, selected text, screenshots, and dropped files (PDF, Word, Excel, PowerPoint, text, images).
- **Web search only when you ask.** Turn on the globe button and it searches the web, reads the best pages and answers with numbered sources. With the globe off it never goes online. (If you'd rather Gemini and Claude searched by themselves when a question needs it, set **Web search** in the settings.)
- **Follows links.** Say "open the second source" or paste a link that's on the page.
- **Works in Notion and Google Docs.** Reads the whole Notion page, or a Google Doc, Sheet or Slides file, through your signed-in session. In Notion it also goes between pages: it opens the subpages and linked pages that have what you asked about.
- **Knows music pages.** On Rate Your Music, Album of the Year and Pitchfork it reads the scores, ratings, genres and reviews, and **Research this album** searches for what critics made of the record and the story behind it. RYM and AOTY turn automated visits away, so those two are only ever read from tabs you have open.
- **Compares your tabs.** With several products, albums, jobs, events or places open, **Compare with my other tabs** builds a table from each site's own data.
- **Does the sums in code.** Totals, averages, highest and lowest from a table on the page or an Excel or CSV file, and recipes and figures converted between units, are calculated and not left to the model.
- **Reads the fine print.** On terms, privacy policies and contracts it finds the clauses about renewals, refunds, your data and disputes in the whole document, and puts them in plain words.
- **Writes where you're writing.** If you were typing in a box on the page, **Insert** puts the draft there. It never presses Send.
- **Adds events to your calendar.** On an event's page it makes a calendar file and opens it in your calendar app, which asks before adding anything.
- **Tidies your tabs.** Mention `@Tabs` to find, group or close tabs. It shows what it would do, and nothing happens until you click.
- **Shows its work.** A small activity line shows what it's doing (reading, searching, thinking), and you can expand it to see every page it opened.
- **Checks itself.** On Apple Intelligence it checks figures, dates and quotes against the page and sources, and flags anything it can't find.
- **Knows what it's reading.** Emails, recipes, products, job posts, discussions, code, PDFs, videos and puzzles are each handled in their own way: the site's own data (prices, ingredients, pay) comes first, tables and code are read properly, and on Apple Intelligence the help fits the page (a reply ready to paste, a recipe scaled in code, a puzzle hint from the board). On NYT Games it knows exactly which game you're on, the Midi as well as the Mini, and answers, checks and hints come from the NYT's own puzzle data (with your NYT sign-in) instead of the model's guesses.
- **Remembers you, if you want it to.** Turn on **Memory** and it remembers what you tell it about yourself and the pages that hold your attention, as Dia did. It keeps only what matters: lasting facts about you, never passing or sensitive ones, and real pages you read, not front pages, feeds or tabs left open while you were away. An answer shaped by it says **Personalized with memory** underneath, or **Memory updated** when something is saved. Click it to see or forget those memories. Ask "what was that recipe I looked at yesterday?" and it searches your memory by itself, or mention `@Memory`. "Remember that…" and "forget…" work too. Everything it keeps is in the Memory sheet in the sidebar's menu, where you can change it, opt sites out or clear it. It's off until you turn it on, and the button at the top of the sidebar pauses it for one chat.
- **Skills and mentions.** Saved prompts with `/`, and `@` to mention tabs or shape the answer (`@list`, `@steps`, `@table`, `@Memory`).
- **Looks native.** It sits on the opposite side from your tab sidebar, matches your Zen space colours, and keeps history on your computer (optional).

## Install

1. Put the files at the root of a public GitHub repo and set `homepage` in `theme.json` to its URL.
2. In Zen: Settings → Sine → turn on **Enable installing JS from unofficial sources**. (Without this, Sine skips the script and nothing appears.)
3. Install the mod from the repo URL in Sine, make sure it's enabled, and restart Zen.
4. Disable the old *Page Summary* mod if you have it. Both use ⌘E.

The script must be named `dia-sidebar.uc.js`. On first open, a short guide helps you pick a model.

## Using Apple Intelligence (Mac only)

Apple Intelligence only exists on macOS, so on Windows and Linux it is never shown, offered or mentioned anywhere in the mod. Skip to *Other models* below.

**You need:** a Mac with Apple Silicon, macOS 26 or later, and Apple Intelligence turned on and finished downloading (System Settings → Apple Intelligence & Siri).

### macOS 27: built in

There's nothing to install. macOS 27 comes with a command called `fm` that lets other apps use Apple's on-device model, and the mod uses that.

1. Apple asks you to accept its terms once. In Terminal, run `sudo fm license`, type your Mac's password, read the terms, and agree if you're happy with them.
2. In Zen, open the sidebar on a web page and pick **Apple Intelligence** from the model menu.

The mod starts `fm`'s server when it's needed, on port 11436. It can only be reached from your own Mac, and it stops when Zen quits. Only the on-device model is used, never Apple's Private Cloud Compute.

Until you've accepted the terms, the mod uses AFM Server if it's installed. To keep using AFM Server anyway, set **Runs through** to **AFM Server** in the settings, under Apple Intelligence.

### macOS 26: AFM Server

On macOS 26 it goes through **AFM Server**, a small menu bar app that does the same job. The mod is already set up for its default address, so you mostly just install it.

1. Download the latest `afm-server` zip from the project's Releases page (github.com/Techopolis/afm-server/releases), unzip it, move `afm-server.app` to Applications and open it.
2. A lightning bolt appears in the menu bar. Green means the server is running. It starts by itself on port 11435.
3. In Zen, open the sidebar on a web page and pick **Apple Intelligence** from the model menu. Nothing else to configure.

Good to know:

- **You don't need to keep it open.** If AFM Server isn't running when you use Apple Intelligence, the mod starts it hidden in the background and waits for it (you can turn this off in the settings, under Apple Intelligence). The first answer after that takes a few seconds longer while the model loads. To have it running from login instead, add it in System Settings → General → Login Items & Extensions.
- **Quick test:** in Terminal, `curl http://127.0.0.1:11435/debug/health` should answer with `"status": "ok"`.
- **Changed the port?** Set the same port in the mod: Settings → Apple Intelligence → **AFM Server address**, for example `http://127.0.0.1:12000/v1`.
- **AFM Server asks for an API key?** Paste it into **AFM Server API key** in the same place. If it doesn't, leave that blank.
- **AFM Server's built-in tools stay off.** AFM Server can run shell commands and edit files on your Mac when a request has no tools of its own. The mod always sends its own (harmless) tool list, so those never run from the sidebar. For extra safety you can point `PI_WORKSPACE_ROOT` at an empty folder.
- **Leave AFM Server's own System Prompt setting empty or at its default** (⌘, in the app). The mod sends its own instructions with every message, and a second set may compete with them. If answers feel off, check it.

### Getting the best answers

- Apple's on-device model has a small memory (about 4,096 tokens), so the mod works in several steps instead of one big one. That's what the **Effort** slider (model menu) controls. **Low** is quick. **Medium** is one careful pass. **High** reads long pages in parts, shows its answer straight away and then fact-checks it, correcting it only if something is wrong. **Max** checks twice. Higher effort is slower but more accurate, and it doesn't make answers longer.
- Press the **globe** for anything about the outside world or recent events. The model's own knowledge is limited, and it never searches the web unless the globe is on.
- With macOS 27's own server it can look at pictures and screenshots. Through AFM Server it reads text only. Either way, a PDF has to have real text in it.
- Apple's safety rules can refuse some questions. Rephrase and try again.
- Only a few requests run at a time, so many chats at once will feel slower.

### If something's wrong

| Problem | Likely fix |
|---|---|
| It asks you to accept Apple's terms | Run `sudo fm license` in Terminal once, then press **Check again**. |
| "Couldn't reach Apple Intelligence" or "couldn't be started" | On macOS 27, `fm license --status` in Terminal says whether the terms are accepted. With AFM Server, check it's installed in Applications (the mod starts it by itself), the bolt is green, and the port matches the mod's address. |
| Empty or generic replies | Apple Intelligence isn't on, or is still downloading. Check System Settings. |
| AFM Server's port is already in use | Change the port in its menu bar controls, then update the address in the mod. |

## Windows and Linux

The setup guide opens the first time you press **Ctrl+E**. It leads with Google Gemini, which needs only a free API key from Google AI Studio. You can also use Claude, OpenAI or DeepSeek with an API key, or run a model on your own computer with Ollama (no key at all). Until a model is added, the pill at the top of the sidebar says *Choose a model*, and sending a message opens setup.

## Other models

Click the model name at the top left of the sidebar, then **Add or manage models…**. Gemini, Claude, OpenAI and DeepSeek need an API key. Ollama and other local servers need only their address. The **Effort** slider also sets how hard Claude, Gemini and GPT-5 / o-series models think. The mod picks the setting each model accepts (Claude 4.7 and newer, including 5.x, use adaptive thinking; older Claude models use a thinking budget) and quietly retries if a provider rejects one, so you don't have to configure anything. Under each cloud model, the menu shows how many requests and tokens the sidebar has sent it today, and how close you are to a daily limit once the provider has stated one. No provider lets a key look up its remaining quota, so these are the sidebar's own counts: use from other apps with the same key isn't included. For Gemini, **Gemini usage and limits** opens Google's own figures in AI Studio. Keys are stored as plain text in `dia-sidebar-models.json` in your Firefox profile, never in this repo.

## Settings

Sine → this mod → settings. Changes apply straight away, including to a sidebar that's already open. Automatic summaries (on every new page you move to while the sidebar is open, or only on YouTube videos), web search (globe only, or also automatic for Gemini and Claude), Enter-to-send, search provider (Google, DuckDuckGo, Brave or SearXNG), what to attach, colours and text size, Memory, saving history, and, on a Mac, what Apple Intelligence runs through, with AFM Server's address and key. You can also run the setup guide again from there (it removes the models you added, and asks first). Model and effort are in the sidebar's model menu.

## Privacy

- **Your chat goes only to the model you chose.** With Apple Intelligence or Ollama nothing leaves your computer.
- **The page you're on is looked at on your computer.** That's how the greeting knows what it is. Nothing from it goes to a model until you send a message, or a summary starts by itself (you can turn those off with **Summarize automatically**).
- **The web is only touched when you ask.** With the globe on, or when you press a button that searches (**Search the web**, **Research this album**, **Check reviews on the web**), your search words go to your chosen search provider (Google by default, with DuckDuckGo as the fallback) and the result pages are fetched by your browser. Otherwise the sidebar only reads the page you're on, what you attach, and the links on it, unless you've set **Web search** to let Gemini and Claude search by themselves (their searches then run through Google or Anthropic).
- **Memory is off until you turn it on.** When it's on, a page that has had 15 seconds of your attention is kept for 7 days, or 30 if you spent a while on it or came back, but only its title and a short description, taken from the page on your computer, with no model involved. It never keeps anything from private windows, banks, health sites, email and messages, password managers, sign-in, account and checkout pages, search results, or sites you opt out of. What it learns about you comes only from your own messages: when one says something about you, the model you're chatting with is asked whether there's anything worth keeping. What it remembers goes to your model only with a message you send.
- **Nothing is sent to the author.** There are no accounts, analytics or telemetry.
- **Everything is stored on your computer,** as plain-text files in your Firefox profile folder: `dia-sidebar-models.json` (your models and API keys), `dia-sidebar-chats.json`, `dia-sidebar-skills.json`, `dia-sidebar-usage.json` (today's request and token counts per model, with a fingerprint of each key, never the key itself) and, with Memory on, `dia-sidebar-memory.json`. You can turn chat history off in the settings, and chats are never saved from private windows.

## If nothing appears

1. It only opens on a real web page. On a new tab the URL bar icon is dimmed on purpose.
2. No chat icon when you hover the URL bar means the script isn't running. Recheck the Sine steps above.
3. Open the Browser Console (⌘⇧J on a Mac, Ctrl+Shift+J on Windows and Linux) and search for `dia-sidebar`. You should see `loaded`. `Failed to load script` means the script has the wrong filename.

## Not included

Connected accounts (Gmail, Google Calendar, Slack), voice dictation and HEIC images. Old `.doc`, `.xls` and `.ppt` files aren't read, only the modern formats. Pages that need you signed in can't be opened from a link, so open them in a tab and add the tab.

## Files

`dia-sidebar.uc.js` (everything), `theme.json`, `preferences.json`, `chrome.css`, `settings.css` (the look of the settings page). See `CHANGELOG.md` for what's in each version.

## Credits and licence

Released under the MIT licence (see `LICENSE`). The provider logos in the setup guide are from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT) and the chat icon is from Ionicons (MIT); see `THIRD_PARTY_NOTICES.md`. The logos are trademarks of their owners and are shown only to identify each service. This project is not affiliated with or endorsed by Apple, Google, Anthropic, OpenAI, DeepSeek or Ollama.
