# Changelog

## 1.15.0

**See how much you've used**
- **Under each cloud model in the model menu,** the sidebar shows what it has sent that model today: "3 requests today · 4.5K tokens". The tokens are the ones each reply reports, so they're exact. A Gemini day ends at midnight Pacific time, when Google resets its daily limits. Other providers use your own midnight.
- **How close you are to the limit.** No provider lets an API key look up its remaining quota: Gemini sends no rate-limit headers, and Google has no API for it. But Google's quota errors state the limit that ran out, and the sidebar remembers it. From then on the menu shows "17 of 20 requests today" with a bar, which turns amber near the limit and red at it, with how long until the limit resets.
- **Models your key can't use are marked.** A model Google gives your key no quota for, such as one the free tier doesn't include, shows "Not in your free tier" in red after the first refusal. The mark goes as soon as the model answers, for example after you turn on billing.
- **Newest Flash, Flash-Lite and Pro** show the model they actually used ("gemini-3.8-flash: …"), and the quota it shares with any other entry for that model.
- **Gemini usage and limits** in the model menu opens Google's own figures in AI Studio, which include other apps using the same key. The sidebar can only count what it sends itself.
- Apple Intelligence and models on your own computer or network aren't counted. Claude reports its tokens; for OpenAI and other compatible servers, tokens are counted when the server reports them, and requests always.
- The counts are kept in `dia-sidebar-usage.json` in your profile folder, with a fingerprint of each key and never the key itself.

## 1.14.1

- **Newest Flash-Lite works again.** It picked the newest model with "flash-lite" in its name, which is now `gemini-3.8-flash-lite-tts`, a text-to-speech model. That model turns down the instructions every chat sends, so each message failed with "Developer instruction is not enabled for this model". Newest Flash, Flash-Lite and Pro now only pick models that can chat, and skip speech, image and transcription models. Newest Flash could also fall back to a speech model when its first choice was busy.
- **Gemini quota errors say what actually happened.** Google's reply names the quota that ran out, but the sidebar showed the same "rate-limited" message every time, which sounded like you had used too much. Now:
  - A model the Gemini API's free tier doesn't include (Google gives it a limit of 0) is named as such. It fails from the very first message, so waiting won't help: choose a model the free tier includes, such as Newest Flash, or turn on billing.
  - A daily quota that's used up says it resets at midnight Pacific time, and how long that is from now.
  - Too many requests in a minute says how many seconds to wait.
- **No pointless retries.** When a model has no quota, today's quota is gone, or Google asks for a wait longer than 10 seconds, the error now shows straight away instead of after retrying.
- The model menu no longer lists Gemini's transcription models, which can't chat.

## 1.14.0

**Memory, as in Dia**
- **It can remember you.** Turn on **Memory** (in the settings, or from the sidebar's menu) and it remembers what you tell it about yourself, and the pages that hold your attention. Answers then fit you: a vegetarian recipe, your own city, the tools you use. It's off until you turn it on.
- **Only what matters.** A page is kept once it has had 15 seconds of your attention: the window in front, and you at the computer, so a tab left open while you're away doesn't count. Front pages, feeds, search results, error and robot-check pages, and pages with next to no text are never kept. A brief visit is kept for 7 days, a page you spend 2 minutes on or come back to for 30. Only its title and a short description are kept, taken from the page on your computer, with no model involved. Never private windows, banks, health sites, email and messages, password managers, or sign-in, account and checkout pages.
- **What it learns about you** comes only from your own messages, never from its answers, and only from a message that says something lasting about you ("I'm vegetarian", "I work as a nurse", "my dog is a beagle"). "Summarise this for my boss" or "I want it shorter" isn't even looked at. At most two facts are kept from a message, and anything passing (today, this page), vague, a mood, a task, or sensitive (health conditions, money, beliefs) is dropped, whatever the model suggests. Passwords, PINs, and card and account numbers are never kept.
- **Personalized with memory.** As in Dia, an answer that drew on what it remembers says so underneath. Click it to see which memories were used, and forget any of them. When something is saved it says **Memory updated** instead, with Undo. It comes in with a small animation: the mark draws itself and sends out a ripple and a few sparks, and a shimmer crosses the words. With reduced motion it simply appears.
- **Ask about what you saw before.** "What was that recipe I looked at yesterday?" or "the article I read about solar panels" searches your memory by itself, and understands today, yesterday, last week, "3 days ago" and weekdays. Pages you spent longer on come first. Mention **@Memory** to search it for any message. The activity line shows the pages it found, and the answer links to them.
- "Remember that…", "forget…" and "what do you remember about me?" work with every model and are done in code.
- **The Memory sheet** (sidebar menu → Memory) shows everything: edit or delete what it knows about you, add your own (one per line, so you can paste a list from another assistant), see how long you spent on each page, forget a page, opt a site out (which also forgets what it kept from there), or clear it all.
- **Answer without memory.** While Memory is on, a button at the top of the sidebar pauses it for the chat you're in: that chat neither uses nor adds to it. The next chat has it back.
- Everything is kept in `dia-sidebar-memory.json` in your profile folder, and goes to your model only with a message you send.

## 1.13.0

**Apple Intelligence without AFM Server (macOS 27)**
- **Nothing to install.** macOS 27 comes with its own way to reach the on-device model, a command called `fm`, and the sidebar now uses it. It's started when it's needed, can only be reached from your Mac, and stops when Zen quits. Apple asks you to accept its terms once, by running `sudo fm license` in Terminal. Until you have, the sidebar shows you the command with a Check again button, or carries on with AFM Server if you have it. macOS 26 still needs AFM Server.
- **It can look at pictures.** Through `fm`, screenshots and images go to the on-device model too. AFM Server still only takes text.
- **More of the page fits.** How much room a text takes is now worked out to match Apple's own counting, so ordinary writing gets more of the small window and tables of figures no longer overflow it.
- **A new setting, Runs through,** lets you keep using AFM Server instead.

**Knows what you're looking at**
- **Every page gets its own greeting.** "Stuck on the Midi?" now has company: "Making Creamy Lemon Pasta?", "Reviewing pull request #42?", "Listening to Blue?", "About to agree to this?". It covers recipes, products, albums, jobs, events, places, emails and inboxes, discussions, code, issues and pull requests, Google Docs, Sheets and Slides, Notion, PDFs, Wikipedia, articles and terms of service, each with its own questions to start from. It's worked out on your computer from the page's address, title and own data, without asking a model. A page it isn't sure about gets the plain greeting.

**Music: Rate Your Music, Album of the Year and Pitchfork**
- **The scores come straight from the page:** critic and user scores, how many ratings, the rank, genres, the label and the release date. Pitchfork's critic and its readers are kept apart, so neither gets the other's opinion.
- **Research this album.** One click searches for the reviews, the scores and the story behind the record, then reads a page from each publication. On Apple Intelligence every review is read on its own, and its name, score and source number are added in code, so nobody is credited with someone else's words.
- RYM and AOTY turn automated visits away, so the sidebar never opens them by itself. It reads the tabs you have open, and quotes what the search results show.

**Side by side**
- **Compare with my other tabs.** With several products, albums, jobs, events or places open, you get a table built from each site's own data, then what to make of it. "Which one is lightest?" is answered exactly.

**Worked out, not guessed**
- **Sums.** "What did I spend on food?", "what's the total?" and "which is the highest?" are added up in code from the table on the page, or from an attached Excel or CSV file.
- **Units.** Grams, ounces, cups, °C, °F, kilometres and miles are converted in code, for a whole recipe or just the figures you ask about.
- **Fine print.** On terms, privacy policies and contracts it finds the clauses that matter in the whole document (renewals, refunds, cancelling, your data, disputes) and says what they mean.
- **Calendar.** On an event's page, "Add to my calendar" makes a calendar file and opens it in your calendar app, which asks before it adds anything.

**Writing**
- **Insert.** If you were typing in a box on the page, a draft has an Insert button that puts it there. It never presses Send.
- **Translates and proofreads whole pages** on Apple Intelligence, part by part, showing the text as it goes. If you stop it, "carry on" picks up where it left off. Corrections are listed by comparing the two texts word by word.
- **Edits stick to your text.** "Make it shorter" or "translate this" now works on just that text, instead of sometimes coming back with a different one.

**Reads more**
- Google Docs, Sheets and Slides are read from the document itself, with your signed-in session.
- A pull request comes with its changes, not just its description.
- PDFs are read up to 120 pages, up from 40, with page numbers.
- Several tabs and files share the room fairly, and long ones are cut to the parts about your question. Before, the last one could vanish.
- A follow-up can still use what was found on the web for the answer before it.

**Tabs**
- **The Group tabs button works again.** It failed every time, because Zen needs to be told where to put the group.
- Tidying, finding, grouping and closing tabs with `@Tabs` are now dependable on Apple Intelligence. It only says what each tab is about, and code does the rest. The card names the tabs in each group before you agree.

**Fixed**
- If a web search fails, the sidebar says so and works from the page, instead of making up scores and reviews.
- The fact-check no longer mistakes the words between two quotes for a quote, or flags its own verdict on "is it worth it?".
- Columns in a narrow table wrap between words, not one letter per line.
- Notion's toggle arrows and some quote marks no longer come out garbled.

## 1.12.0

**A settings page that isn't a mess**
- **Nothing overlaps any more.** Section descriptions were drawn on top of the settings around them, in black boxes. Each section is now a card with a plain heading, and a short explanation sits under the setting it belongs to. The title and Close button stay put while you scroll, on/off settings are switches, and long menu texts are shorter. It works in light and dark, and in narrow windows.
- **No more "Show advanced options".** The options it was meant to hide showed anyway until you ticked and unticked it. The AFM Server settings are now simply in an Apple Intelligence section at the end (Mac only).
- **Running the setup guide again asks first.** One click on that box deleted the models you'd added, with their API keys. It's now a button with a confirmation. It also works every time; before, the box stayed ticked and every second click did nothing.

**New name.** The mod is now called Zen AI Sidebar. Your chats, models, Skills and settings carry over.

## 1.11.0

**NYT Games: right answers instead of guesses**
- **Answers come from the NYT's own puzzle.** For Wordle, Connections, Strands, Spelling Bee, Letter Boxed and the Mini, Midi and daily crosswords, asking for an answer reads the puzzle's own solution, loaded with your NYT sign-in the same way the game loads it. The answer is then written out in code, with no AI guessing: the whole solution, one clue ("what's 4 down?"), or one Connections group ("what's the purple group?"). Archive puzzles use their own day, and late in the evening the crossword goes by the date on the page.
- **Checks your guesses.** "Is it CRANE?", "is 4 down OREO?" and "are bass, cod, eel and gar a group?" get a yes or no from the real solution, without giving anything else away.
- **Hints that can't spoil it.** A hint is one safe fact worked out from the solution (a letter, a length, a group's theme), and each further hint gives a little more. The model is never told the answer, so it can't let it slip.
- **No made-up answers.** If the puzzle can't be read (crosswords need an NYT Games subscription, signed in in Zen) and the globe is off, it says so instead of guessing.

## 1.10.0

**Notion**
- **Reads Notion pages properly.** A Notion page is read through Notion itself, with your signed-in session: all of it, not just the part on screen, with its headings, lists, to-dos, toggles, quotes, code, tables, and a database row's properties. If Notion can't be reached, the page on screen is read block by block instead.
- **Goes between pages.** Subpages, links to pages and pages mentioned in the text come back as links the sidebar can open. Ask about something that lives on a subpage and it opens that page. If the page it opened lists an even closer match, it goes on to that one, up to two more steps, without an extra model call. Pages it found earlier in the chat can be opened later ("open the hiring plan"). Before, a link to another Notion page opened an empty shell. Gemini and Claude follow Notion subpages too.

**Long pages on Apple Intelligence**
- **Read in parts, then answered from notes.** A page too long for the on-device model is split into parts. Each part gets its own small request for the notes that matter to your question, three at a time, and the answer is written from those notes instead of from whichever passages fit. Medium now does this for pages well over what fits (four parts at most); High and Max did already. When there are many notes, they're merged in one more pass so none are cut off.
- **A better retry.** If AFM Server gives up on a request that held a long page, the retry reads the page in parts first.

## 1.9.2

- **No more "(Local fallback)" echoes as answers.** When Apple's on-device model fails, AFM Server sends back a stand-in reply that repeats the last line of the request ("(Local fallback) Apple Intelligence unavailable: returning a synthetic response…"), and it was shown as the answer. It's now caught before anything appears. The sidebar tries once more with a much shorter request. If that fails too, it says plainly that Apple Intelligence couldn't answer, with a Retry button.
- **Requests fit the on-device window more reliably.** Puzzle boards and answer lists ("1A ABBA, 4A …") are mostly one-letter pieces, which the size estimate undercounted, so a puzzle question with web results could overflow the 4,096-token window. They're now counted piece by piece.

## 1.9.1

- **⌘E no longer slides out the tab sidebar.** In compact mode, opening the chat also brought out Zen's tab sidebar and kept it out while the chat was open. Zen shows that sidebar while anything in it is marked "open", and with the single toolbar the chat's URL-bar button (marked open while the chat shows) sits inside it. The button now marks itself in a way Zen doesn't watch.

## 1.9.0

**Knows what it's reading.** The page reader picks up more, and on Apple Intelligence each kind of page gets help fitted to it: the right part of the page, the right checks, and a line telling the model what it's looking at. If you're curious, the Browser Console says what each page was treated as.

- **Knows exactly which game.** On NYT Games it goes by the page address, so the Midi is the Midi, not the Mini, whatever the page's menus mention. Every model is told which game it is, what it is (the Midi is newer than the on-device model), and which of its neighbours it isn't. That covers the Mini, Midi and daily crossword, Connections and Connections: Sports Edition, and the other NYT, LinkedIn and Guardian games. With no telling address, it goes by the title, then by the board's size (a 5×5 grid on the NYT is the Mini, 9×9 the Midi, 15×15 the daily). Hint searches name the right game, and an archive puzzle's own date instead of today's. The empty chat says which game it found ("Stuck on the Midi?").
- **Puzzles on any site.** Puzzle help (from the board, without looking through the page's links or checking hints away) now works beyond NYT: LinkedIn games, the Guardian, Washington Post, LA Times, USA Today, The Atlantic, Merriam-Webster and New Yorker puzzles, Puzzmo, Wordle Unlimited and other Wordle-likes, Sudoku and crossword sites, Minesweeper, chess puzzles, GeoGuessr and more. Elsewhere, a page whose address or title says it's a puzzle and that has a board on screen counts too, as does any recognised Wordle board, letter hive, or grid of crossword or sudoku boxes.
- **Email.** In Gmail, Outlook, iCloud Mail, Proton Mail, Yahoo, Fastmail and HEY, the inbox's links aren't looked through. Follow-ups like "make it more formal" keep the email. A reply comes as just the email, in your voice, without a subject line or [Your Name] placeholders.
- **Writing anywhere.** "Reply to this", "rewrite it", "make it shorter", "translate this", "proofread": the result is just the finished text, ready to paste. It's no longer fact-checked against the page or tagged "Heads-up: I couldn't find 3pm", since a draft isn't meant to be on the page, and nothing is looked up or read in parts first.
- **Explaining and studying.** At High and Max, the fact-checker no longer strips the analogy out of Explain simply, or the cards out of Flashcards. Figures are still checked.
- **Videos and summaries.** Follow-up questions about a video keep its transcript (a question rarely uses the speaker's words). When a long transcript or article is shortened for the small model, a summary covers the start, middle and end evenly instead of whichever stretch repeats the most words. A video's title, length and chapters are always kept, and "summarize in bullet points" no longer picks out lines that mention bullets.
- **Shopping.** The product's own data (name, brand, price, availability, rating and number of reviews) comes first, including Amazon's product fields. Spec tables are read, and other products' links aren't looked through.
- **Recipes.** The ingredients, steps, times and servings from the recipe's own data come first, instead of being lost in the life story around them. "Double it", "halve it" or "for 6 people" gets every amount worked out in code, in kitchen fractions (1 1/2 cups doubled is 3 cups).
- **Discussions.** On Reddit, Hacker News, X, Bluesky, Threads, Stack Overflow and similar sites, the whole thread is read, not just the first post. Hacker News comments keep their first paragraph and their author's name. Answers say what commenters think, as their views, not as facts.
- **Code and docs.** Code keeps its line breaks (it was squashed onto one line), and GitHub's file view is read. The model quotes code and names exactly.
- **PDFs.** A PDF open in Firefox's viewer is read from the file, up to 40 pages, instead of only the few pages the viewer had drawn. Follow-ups don't download it again.
- **Tables, job posts, events and places.** Table rows are read on every page (Wikipedia infoboxes, standings, schedules), as are definition lists. Job posts lead with the title, employer, location, pay and type, events with dates, place and tickets, and restaurants and shops with their address, hours and rating.

**Liquid Glass is gone.** The message box, header and menus are back to the plain look on every Mac, and the setting is removed.

## 1.8.1

**Puzzles on Apple Intelligence**
- **Help comes from the board.** On NYT games (Wordle, Connections, Spelling Bee, Strands, the Mini…) and any page with a board it recognises, asking for help no longer goes through the page's links first. Links like "Wordle Review" or "How to play" share words with any question about the game, so it spent an extra on-device call looking through them and sometimes answered from them instead of from your board. Links are still opened if you ask for them outright, and the globe still searches the web.
- **Follow-ups keep the board.** "Is it SLATE?" or "I'm stuck" used to be judged not about the page (none of their words are on it) and were answered without it.
- **Hints aren't checked away.** At Medium effort and above, the check that removes anything the page doesn't say stripped the clue out of a hint, since a hint is by design something the page doesn't say. It's skipped on puzzles unless the answer used a web search. High no longer reads a puzzle page in parts either.
- **A leaner prompt.** Once a Wordle board has been worked out in code, its raw tiles and keys are left out of the on-device prompt, along with the page's links, which leaves more of the small window for the board and your question. The model is told it's helping with a puzzle: one hint at a time, different from the last, and not the answer unless you ask.
- At High and Max, the fact-check no longer runs when there's nothing to check against (no page or sources), where it could remove correct parts of an answer.

## 1.8.0

**Smoother**
- **Streaming no longer flickers.** Answers used to be rebuilt from scratch about ten times a second, which restarted every fade, made source icons blink and threw away any text you'd selected. Now only what changed is updated, and new text fades in once.
- **Your question stays in view.** When you send, your message moves to the top and the answer is written below it, instead of the chat jumping down a line at a time.
- **Cards don't re-animate.** The cards above the message box used to replay their entrance animation (and reload their pictures) many times while a page loaded. They now update in place.
- **Opening starts at once and closing is a single slide.** Blurs stay on while the sidebar moves, so the glass no longer snaps back in at the end, and closing no longer uses a copy of the chat. Reopening while it closes turns the slide around instead of jumping.
- Chat history, Skills and Models crossfade with the chat instead of blinking, and the answer eases into place when the activity line above it shrinks.

**Answers**
- **Optional automatic web search.** A new **Web search** setting lets Gemini and Claude search by themselves when a question needs it. It's off by default: the internet is still only used while the globe is on.
- **Claude:** Claude 4.6 and later use Anthropic's newer web search tool (it filters what it reads before answering), falling back to the basic one if a model refuses it. The instructions and earlier conversation are cached, so follow-up messages are faster and cheaper.
- The page now goes only with the message it's needed for, instead of again with every earlier message of the chat, so long chats about long pages stay smaller.

## 1.7.3

- **No grey flash when closing.** Zen's space colour comes from the window itself, which web code can't copy, so imitating it gave a grey flash. Now nothing is imitated: the real sidebar stays while its chat slides out, then hides, and for a moment the page area's own background (what Firefox shows until the page has repainted at its new width) is see-through, so the window's real space colour shows there instead of black or grey.

## 1.7.2

- **Fixed text staying on screen while the sidebar closes.** The copy of the chat that covers the page during closing could come out see-through in Zen (the space colour isn't painted on the sidebar's own parent elements), leaving the text floating over the page. It now takes the colour actually drawn behind the sidebar, always has a solid colour underneath, and lets the text leave before its background fades. A safety timer removes it after 0.7 seconds whatever happens.

## 1.7.1

- **Fixed the flash just after opening.** The sidebar's old CSS slide-in restarted (from invisible) the moment the newer opening animation finished, so the chat appeared, vanished for a frame and faded in again. That old animation is gone.
- **Opening starts from its first frame.** It waits until the chat is laid out, instead of jumping a third of the way in while it was still being built. Nothing inside re-blurs its background while it moves.
- **No black flash when closing.** The page now takes back the space at once, underneath a copy of the chat (with the window's own background) that slides away on top, so Firefox's moment of repainting the page is never seen.
- **The top blur no longer tints.** It was boosting colour saturation, which turned a navy space into a brighter blue band. It's a plain blur now, the same shade as the rest of the sidebar.

## 1.7.0

- **The sidebar can suggest a web search.** With the globe off, when a question really needs the web (a release date, a price, today's news, or something the page doesn't cover), a small "Might need the web" line appears under the answer with a **Search the web** button. It searches for that one message only; the globe stays as you left it. It's kept rare: the model has to flag it and there has to be a reason (the answer admits the page doesn't have it, or the question is plainly about something current). It never appears for summaries, translations, rewrites or Skills; at most once every four messages; "Not now" backs it off for eight, twice ends it for that chat; and never once you've turned the globe off yourself in that chat.
- **The top edge is a blur, not a shadow.** With Liquid Glass, the chat scrolling under the header turns frosted and fades, with no tint, so there's no dark band across the top.
- Fixed a false "Heads-up: I couldn't find…" note when a figure was only in the page's title.

## 1.6.1

- **Liquid Glass is back to its fuller look, more gently.** Clearer glass, a rim of light around the edges, a faint inner glow and sheen, header buttons as small glass capsules, glass on the activity pill and suggestions, and a soft press effect, each at a lower strength than in 1.5.0. The highlight that followed the pointer and the glass send/pause button stay out; the send button keeps its normal solid look. The animation performance fixes from 1.6.0 stay in.

## 1.6.0

**Smoother animations**
- Opening and closing no longer animate the sidebar's width, which re-laid out the whole web page on every frame. The page changes width once and the chat slides in and out on the graphics card.
- Streamed text fades in without a blur filter, which was expensive to draw about ten times a second.
- Fewer live blurs: only the message box, menus, the source preview and the jump button have one. The edges where the chat meets the header and the message box are a soft fade instead of two extra full-width blurs.
- The activity pill no longer animates its width, and the chat's spacing updates once the message box has finished growing, not on every frame.

**Calmer Liquid Glass**
- The glass is now frosted and restrained: mostly opaque fills, a hairline edge, soft short shadows, plain header icons, and no moving highlight, bright rim or springy squeeze.

**Daily puzzles (Wordle and friends)**
- Searches for a hint name the game and today's date ("wordle hint december 3 2026"), with a second search for that day's answer, so they don't find another day's hints.
- Every answer is now told today's date.
- The puzzle number and date are picked up when the page shows them, and the board is read on more kinds of game pages: tiles that only carry a colour, and games built inside shadow DOM.
- The Browser Console shows what each page read found (search for "dia-sidebar"), to help diagnose a page that reads badly.

**Reading a page's links**
- How many links are opened now depends on effort. On Apple Intelligence: 3 at Low and Medium, 10 at High, 16 at Max. On cloud models: 4, 5, 15 and 25.
- On High and Max, a question about the links in general ("what do these links say?", "summarise the sources") opens most of them, if not all: the most relevant first, spread across sites. Asking about a page that is mostly links (a front page, a roundup) does the same.
- Each page gets its share of the prompt, so all of them reach the answer instead of the last ones being cut off. On Apple Intelligence, the notes on each page are sized to fit.
- Questions like "what do these links say?" or "are any of the stories about Apple?" are now recognised as being about the links.

## 1.5.0

- **Liquid Glass on macOS Tahoe and later.** The controls that float over the chat become glass: the message box, the header buttons, the activity pill, the suggestions, menus, source previews and the jump button. That means a blurred, brightened view of what's behind, a thin fill tinted with your space colour, a bright rim of light around the edge, and a highlight that follows your pointer. Pressing a glass control squeezes it slightly. The chat now scrolls beneath the header and the message box, with a soft blur where they meet it, as in Tahoe's own apps. The chat text itself stays solid and readable.
- It turns on by itself with macOS Tahoe (26) or later. It never appears on Windows or Linux, and it switches off when the system asks for reduced transparency. Setting: Appearance → Liquid Glass (Automatic, On, Off; Mac only).

## 1.4.0

**Polish**
- **Opening and closing ease the page.** The page now eases narrower and wider as the sidebar slides in and out, instead of snapping. The chat slides at its full width and is never squeezed. Switching tabs stays instant.
- **A starting screen.** An empty chat suggests things to ask about the page you're on: Summarize, Key takeaways and Explain simply on articles; Summarize, Key moments and TL;DR on videos; Give me a hint, How am I doing? and Explain the rules on puzzles. Your own Skills appear too.
- **Source previews.** Hovering a citation like [1], or a source under the answer, shows a small card with the site, the title and a line from the page.
- **Jump to latest.** Scroll up while there's more below and an arrow appears to bring you back down.
- The message box grows and shrinks smoothly as you type.
- The thinking section opens and closes smoothly (a click mid-way reverses it).
- Copy buttons turn into a tick and say "Copied" for a moment.
- When the step changes, the words in the activity pill crossfade and the pill eases to its new width. It's still the one loading indicator.
- Sources under an answer arrive one after another.
- Starting a new chat or opening one from History crossfades, and the opened chat appears as one piece.
- All of it follows the system's reduce motion setting.

## 1.3.0

- **AFM Server starts itself.** If you use Apple Intelligence while AFM Server isn't running, the mod opens it hidden in the background (no window, not brought to the front) and waits until it's ready, showing "Starting Apple Intelligence" meanwhile. It is also started when you open the sidebar or pick Apple Intelligence, so it's usually ready by the time you've typed. Only the AFM Server app installed on your Mac is opened, and only when the server address is on this Mac. If it isn't installed, the answer says where to get it. Turn it off under Advanced: "Start AFM Server automatically in the background when it isn't running".

## 1.2.0

- **The page stays attached, but only goes with messages that are about it.** A follow-up that plainly isn't about the page you're on ("what's the capital of France?") is answered without it, so it doesn't fill the small model's memory or pull the answer towards the page. It errs towards keeping the page: it is left out only when nothing in the message points at it (no "this" or "it", no "the article", no summarise or hint) and none of its words appear on the page. A follow-up to such a message ("and Germany?") stays off the page too. When the page is left out, its pill in your message is dimmed and the answer says so, with a **Use the page** button that answers again with it.
- The sentence said before a search now speaks to you ("The tweet doesn't say when it ships, so let me look that up") instead of narrating ("ldt is talking about… and wants the release date"). One that narrates anyway is dropped.
- Asked when something will come out, and the sources only give a related date (a beta, an announcement), the answer now says what that date is and that the actual date isn't given.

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
- An AI chat sidebar beside the page you're on. Press ⌘E (Ctrl+E on Windows and Linux).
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
