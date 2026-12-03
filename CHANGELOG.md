# Changelog

## 1.1.0

**Security**
- Every request to AFM Server now carries a client tool list (a placeholder the mod never runs). AFM Server uses its own built-in tools (shell commands and file reading, writing and deleting in ~/Documents) whenever a request has no client tools. The model reads untrusted web pages, so a page could otherwise have talked it into running something on your Mac.

**Faster on Apple Intelligence**
- With the globe on, the separate "should I search?" call is gone: the query is written straight away (one model call instead of two before every search).
- Notes on sources, notes on linked pages and the parts of a long page (High/Max) are read three at a time, which is what AFM Server handles at once, instead of one by one.
- High and Max now stream the answer straight away and fact-check it afterwards; it is only replaced if the check finds a problem. Before, nothing appeared until the draft, the check and the correction were all done.
- Pages and searches are remembered for a while (pages 20 minutes, searches 10), so follow-ups don't fetch them again.

**Better answers**
- Word games are worked out in code from the board the page reader sees: for Wordle, the letters in place, the letters in the word but in the wrong spot, the letters ruled out, the letters not yet tried and the guesses left; for Spelling Bee, the seven letters and the centre letter; and anything selected on a board (Connections). The model only has to turn these facts into a hint.
- One shared budget for the whole prompt on Apple Intelligence. Page, search results, earlier chat and attachments used to have separate limits that together could fill the 4,096-token window and leave the answer little room; now they shrink in order (chat, results, page, attachments) to leave space for the reply.
- Google's answer box (featured snippet, knowledge panel, weather, calculator) is used as the first source when Google shows one, and a search result whose page won't open still counts, using its summary.
- The router and the query writer reply through a fixed structure on Apple Intelligence (a tool call, which Apple's guided generation keeps to the schema) instead of free text the mod had to parse. The old text format is still understood as a fallback.

**Smoother**
- When Apple's safety filter refuses a harmless request (usually because of something on the page), the mod tries once more on its own with a leaner, neutral request.

## 1.0.1

**Reading pages you interact with (web games, forms, live pages)**
- The page reader now sees what's on screen, not just the text: tile and key states, selected cards, letters drawn in SVG and the values typed into fields. Wordle, Connections, Spelling Bee and similar games can now be read, so the assistant can give a real hint.
- Page text is read with innerText, so script and style code no longer floods the page with JavaScript (it often did on app-like pages).
- The current page stays attached after you send, until you remove it, and it is read again before every follow-up, so the answer always uses the page as it is right now, not as it was at your first message.
- If a page can't be read, the chat carries on without it (and searches when the globe is on) instead of stopping with an error.

**Web search**
- With the globe on, the assistant searches instead of opening a link on the page that only happens to share a word with your question. If links it opens all fail (paywall, sign-in, app-only page), it searches instead.
- Google is now the default search provider (DuckDuckGo stays as the automatic fallback).

**Loading indicator**
- Just one now: the pulsing text of whatever is running ("Thinking", "Searching the web", ...). The progress bar, the ring around the send button, the three dots, the spinners and the dot at the end of a streaming answer are gone.

**Housekeeping**
- Removed the stale `dia-sidebar_uc.js` copy; the mod only ever loaded `dia-sidebar.uc.js`.

## 1.0.0

First public release.

**Chat with any page**
- A Dia-style sidebar beside the page you're on. Press ⌘E (Ctrl+E on Windows and Linux).
- Add other tabs, tab groups, links on the page, selected text, screenshots and files (PDF, Word, Excel, PowerPoint, text, images) as context. Leave the current page out and it stays out.
- YouTube videos are summarised with clickable timestamps.
- Pause an answer at any time and resume it. Every loading indicator stops the instant you pause, and the next message can be queued while one is being written.

**Web search, only when you ask**
- Turn on the globe: the assistant writes a search query, picks the best pages, reads the relevant passages, and answers with numbered sources and publication dates. It checks whether the pages really cover the question and reads more or searches again if not.

**Models**
- Gemini, Claude, OpenAI (GPT-5 and o-series), DeepSeek, Ollama and any OpenAI-compatible server. The Effort slider sets how hard each one thinks, using the thinking style each model accepts, with automatic fallback if a provider rejects a setting.
- Apple Intelligence on a Mac, through AFM Server, with extra accuracy steps (read, draft, fact-check, correct) and a code-level check of figures, dates, quotes and citations against the sources.
- Windows and Linux never see Apple Intelligence or AFM anywhere; setup leads with Gemini and Ollama.

**Setup and polish**
- A first-run setup guide with provider logos, soft animated colour, and quick, clean motion throughout (all of it off when the system asks for reduced motion).
- Settings apply live. Chats are never saved from private windows.
