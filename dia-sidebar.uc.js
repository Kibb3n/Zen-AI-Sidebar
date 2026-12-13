// ==UserScript==
// @name         Zen AI Sidebar
// @description  AI chat sidebar: docked panel, Skills, @-mentions, attachments, history, key moments on YouTube
// @include      main
// ==/UserScript==

(() => {
  const diaMain = () => {
  const ID = "dia-sidebar";
  const PREF = "mod.dia-sidebar.";
  const NS = "http://www.w3.org/1999/xhtml";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MSG = "dia-sidebar:text";
  const SEL_MSG = "dia-sidebar:selection";
  const MAX_CHARS = 24000;
  const PAGE_MAX = 160000; // how much of a page, a PDF or a file is kept; what goes to the model is picked from it to fit the question
  const MAX_REFS = 12;
  const VERSION = "1.15.0";
  const DEFAULT_PROMPT = "Summarize this page into concise bullet points.";
  const SYSTEM =
    "You are an AI assistant living in a sidebar next to the web page the user is viewing. " +
    "Use the page content and anything the user attached (tabs, selected text, files, images). " +
    "Be concise and direct: lead with the answer, avoid filler and heavy formatting. Use markdown (short bullets, " +
    "tables and fenced code blocks only when they help). When asked to summarize, reply in 5-8 concise bullet points " +
    "(bold only key terms) with no preamble. If the page does not contain the answer, say so instead of guessing.";

  // ---------- Skills (saved prompts) ----------
  // prompt "" = the configurable summary instruction
  const SKILLS = [
    { id: "summarize", name: "Summarize", prompt: "" },
    { id: "takeaways", name: "Key takeaways", prompt: "What are the key takeaways? Answer in a few concise bullets." },
    { id: "simple", name: "Explain simply", prompt: "Explain this in plain language for a curious beginner. Keep it short and add one concrete analogy." },
    { id: "actions", name: "Action items", prompt: "List any action items, decisions or next steps from this. If there are none, say so." },
    { id: "flashcards", name: "Flashcards", prompt: "Create 6-10 study flashcards from this. Write each as a bullet: **Q:** question — **A:** short answer." },
    { id: "factcheck", name: "Fact-check", prompt: "Pick the main factual claims, say which look well supported by the text and which are unsupported, vague or need checking elsewhere. Be brief." },
    { id: "proofread", name: "Proofread", prompt: "Proofread the selected or attached text (or, if there is none, the user's message). Show the corrected version first, then a short list of what you changed." },
    { id: "translate", name: "Translate", prompt: "Translate the selected text into English. If nothing is selected, translate the whole page. Keep the tone, the meaning and the paragraphs." },
  ];
  // shown instead of the page skills when the sidebar is open on a YouTube video
  const YT_SKILLS = [
    { id: "yt-summarize", name: "Summarize", prompt: "Summarize this video in 5-7 concise bullet points. Do not include any timestamps." },
    { id: "yt-moments", name: "Key moments", prompt: "Identify the most important moments across the ENTIRE video, from start to finish. Give 6-10 bullets total — never one per line, and do not stop partway through. Group related content into a single moment. Begin each bullet with the [mm:ss] timestamp of the transcript line where that moment STARTS (the line whose text is about it, not the line before), then a short one-line description. If a Chapters list is given, give one bullet per chapter, starting with exactly that chapter's listed time and naming the chapter. Bold at most one key term per bullet." },
    { id: "yt-takeaways", name: "Takeaways", prompt: "What are the main takeaways from this video? Answer in a few concise bullet points with no timestamps." },
    { id: "yt-tldr", name: "TL;DR", prompt: "Give a two-sentence TL;DR of this video. No timestamps." },
  ];
  // appended to the system prompt whenever a search tool is available, so the model searches on its own
  const SEARCH_NUDGE =
    "You have a live web search tool. Use it automatically, without asking permission, whenever the answer depends on current, recent or outside information " +
    "(news, prices, scores, weather, people, companies, products, software versions, events, anything described as latest or current) or whenever you are not sure. " +
    "Do not search for questions about the page itself, rewriting, translating, math, or timeless knowledge. " +
    "Write specific search queries: use the real names, product or version numbers and the year instead of words like it/this/that, " +
    "work out what \"it\" is from the page and the chat, ask for the exact fact you need (price, release date, specs, score, fix) rather than the bare topic, and drop filler words. " +
    "If the first results are off-target or do not answer the question, search again with different, more specific wording before you answer. " +
    "When you do need to look something up, first say one short, friendly sentence about what the page already tells them (or doesn't) and that you're checking further, then search, then carry on with the answer.";
  // How a good query is written. Shared by the routers below so models without a search tool search for the right thing.
  const QUERY_RULES =
    "HOW TO WRITE THE QUERY: it must find the exact thing the user means, so make it specific. " +
    "Replace it/this/that/they/he/she with the real name, taken from the page title, the page excerpt or the recent chat. " +
    "Keep the distinctive words: names, products, model or version numbers, places, error messages. Add the year when the question is about something latest, current or new. " +
    "Drop filler such as please, can you, tell me, search for, what is. Ask for the specific fact wanted (price, release date, specs, score, how to fix) instead of only the topic. " +
    "Use double quotes only around an exact name or error message that must match word for word. One topic per query, usually 3 to 9 words, never a full sentence. " +
    "Examples: page 'Framework Laptop 13 review', user 'how much is it?' -> SEARCH: framework laptop 13 price. " +
    "Chat about the Lakers, user 'who won last night?' -> SEARCH: lakers game result last night. " +
    "User 'why do I get ECONNREFUSED 127.0.0.1:5432' -> SEARCH: ECONNREFUSED 127.0.0.1:5432 postgres fix. " +
    "Only when the question has two separate parts or one query may miss, add an extra line ALT: with a second query for the other part or from a different angle.";
  // A dedicated step that writes the query from the whole conversation (used for every web search, whichever model is chosen)
  const QUERY_WRITER_SYSTEM =
    "You write the web search query for a browser assistant. You are given the page the user is on, the conversation so far and the user's latest message. " +
    "Do not copy the latest message. Work out what the user actually wants to find out right now, using the whole conversation: their earlier questions, the answers already given, " +
    "what 'it', 'that', 'them', 'the second one', 'more' or 'what about X' refers to, and the page they are on. Then write the query a careful researcher would type to find exactly that. " +
    "Reply with exactly two lines. First line: SAY: one short, casual first-person sentence (max 25 words) spoken to the user as \"you\" (never describing the user or the page's author in the third person) about what the page already tells them, if anything, and that you're looking further. Second line: SEARCH: followed by the query. " + QUERY_RULES + " Never add anything else.";
  // For models without a built-in search tool: one quick call decides whether (and what) to search
  const ROUTER_SYSTEM =
    "You help a browser assistant decide whether it must look further than the page the user is viewing to answer their latest message. " +
    "Reply with exactly NO when the page excerpt (or general knowledge, rewriting, summarizing, translating, math, coding help) is enough. " +
    "Otherwise reply with two lines. First line: SAY: one short, casual sentence in the first person (max 25 words) spoken to the user as \"you\" (never describing the user or the page's author in the third person) saying what the page does or doesn't tell them about their question and that you're going to look further. " +
    "If you are not sure what the page says, just say you'll look it up. Second line: SEARCH: followed by one specific web search query (see the rules below), or LINKS: followed by comma-separated numbers from the supplied page-link list (no more than the number allowed). " +
    "Choose LINKS when the user asks about a link embedded in the page and one of the listed links fits. " +
    "Choose a search for news, recent or changing facts, prices, products, people or companies you may not know, facts the page doesn't contain, or when the user asks to look something up online. " + QUERY_RULES + " Never add anything else.";
  const ROUTER_LINKS =
    "You help a browser assistant decide whether it should open links that are embedded in the page the user is viewing, to answer their latest message. You may only use the numbered links in the supplied list: there is no web search. " +
    "Reply with exactly NO when the page excerpt is enough. Otherwise reply with two lines. First line: SAY: one short, casual sentence in the first person (max 25 words) spoken to the user as \"you\" (never describing the user or the page's author in the third person) saying what the page does or doesn't tell them and that you'll check a link on the page. " +
    "Second line: LINKS: followed by comma-separated numbers from the list, no more than the number allowed (when the user asks to open or read links in general, pick that many). Never add anything else.";
  const ROUTER_FORCED =
    "Act on the user's latest message using the recent chat, the page excerpt and the supplied page-link list. Reply with two lines. First line: SAY: one short, casual first-person sentence (max 25 words) spoken to the user as \"you\" (never describing the user or the page's author in the third person) about what the page already tells them, if anything, and that you're going to look further. " +
    "Second line: if they ask to search/read/follow links embedded in the current page, LINKS: followed by the relevant numbers from the list (no more than the number allowed); otherwise SEARCH: followed by the single best web search query (see the rules below). " + QUERY_RULES + " Never add anything else.";
  // @formats: steer the shape of the answer
  const FORMATS = [
    { id: "list", name: "list", hint: "Bulleted list", prompt: "Format the answer as a concise bulleted list." },
    { id: "table", name: "table", hint: "Markdown table", prompt: "Present the answer as a markdown table." },
    { id: "code", name: "code", hint: "Code blocks", prompt: "Answer with code in fenced code blocks and minimal prose." },
    { id: "email", name: "email", hint: "Ready-to-send email", prompt: "Write the answer as a ready-to-send email: subject line, greeting, body, sign-off." },
    { id: "tldr", name: "tldr", hint: "Two sentences max", prompt: "Answer in two sentences at most." },
    { id: "steps", name: "steps", hint: "Numbered steps", prompt: "Format the answer as short numbered steps." },
  ];
  // the protocol for "@Tabs": the model proposes actions, the user confirms them with one click
  const TABS_PROTOCOL =
    "The user wants to manage their open tabs. Their open tabs are listed above with numeric ids. Explain briefly what you'd do, " +
    "then END your reply with ONE fenced block tagged `tabs` containing JSON: " +
    '{"actions":[{"type":"close","ids":[1,2]},{"type":"group","ids":[3,4],"name":"Short name"},{"type":"open","urls":["https://…"]},{"type":"switch","id":5}]}. ' +
    "Only use ids from the list. Never close pinned tabs. The user will review and confirm before anything happens.";

  const ICONS = {
    gauge: "M2.5 11.5a5.5 5.5 0 1 1 11 0M8 11.5l2.6-3.2",
    chat: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11H4.5A1.5 1.5 0 0 1 3 9.5z",
    new: "M7 3H4.5A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5V9M11.3 2.7l2 2L8 10l-2.7.7L6 8z",
    close: "M4 4l8 8M12 4l-8 8",
    send: "M8 13V3M3.5 7.5L8 3l4.5 4.5",
    stop: "M5 3.5h6A1.5 1.5 0 0 1 12.5 5v6a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 11V5A1.5 1.5 0 0 1 5 3.5z",
    pause: "M5.2 3.5h1.6a.7.7 0 0 1 .7.7v7.6a.7.7 0 0 1-.7.7H5.2a.7.7 0 0 1-.7-.7V4.2a.7.7 0 0 1 .7-.7zM9.2 3.5h1.6a.7.7 0 0 1 .7.7v7.6a.7.7 0 0 1-.7.7H9.2a.7.7 0 0 1-.7-.7V4.2a.7.7 0 0 1 .7-.7z",
    history: "M8 3.2a4.8 4.8 0 1 1-4.5 3.2M2.6 3v3.4H6M8 5.6V8l1.7 1.1",
    plus: "M8 3.5v9M3.5 8h9",
    minus: "M3.5 8h9",
    clip: "M10.8 6.2L6.6 10.4a1.3 1.3 0 0 0 1.9 1.9l4.3-4.3a2.8 2.8 0 0 0-4-4L4.6 8.3a4.3 4.3 0 0 0 6.1 6.1l2-2",
    spark: "M6.5 2.5l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3L2 7l3.3-1.2zM12 9.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z",
    edit: "M3 13l.7-2.8 6.9-6.9a1.4 1.4 0 0 1 2 2L5.8 12.3z",
    copy: "M5.5 5.5h7v7h-7zM3.5 10.5v-7h7",
    refresh: "M13 8a5 5 0 1 1-1.6-3.7M13 2.8v2.7h-2.7",
    trash: "M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8",
    search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5l3 3",
    chev: "M4.5 6.5L8 10l3.5-3.5",
    page: "M4 2.5h5l3 3v8H4zM9 2.5v3h3",
    folder: "M2.5 4.5h4l1.2 1.5h5.8v6.5h-11z",
    tabs: "M3.5 3h9A1.5 1.5 0 0 1 14 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7A1.5 1.5 0 0 1 3.5 3zM2 6.5h12M4.6 4.8h.01M6.6 4.8h.01",
    play: "M5.5 3.8v8.4L12 8z",
    check: "M3.5 8.5l3 3 6-6.5",
    sidebar: "M3.5 3h9A1.5 1.5 0 0 1 14 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7A1.5 1.5 0 0 1 3.5 3zM9.5 3v10M11.4 6.2v3.6",
    chevs: "M5.5 6.3L8 3.8l2.5 2.5M5.5 9.7L8 12.2l2.5-2.5",
    camera: "M2 6.4A1.4 1.4 0 0 1 3.4 5h1.5l.9-1.5h4.4l.9 1.5h1.5A1.4 1.4 0 0 1 14 6.4v5.2a1.4 1.4 0 0 1-1.4 1.4H3.4A1.4 1.4 0 0 1 2 11.6zM8 10.6a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z",
    globe: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM2.5 8h11M8 2.5c1.6 1.5 2.4 3.4 2.4 5.5S9.6 12 8 13.5C6.4 12 5.6 10.1 5.6 8S6.4 4 8 2.5z",
    drop: "M8 11V3M4.5 6.5L8 3l3.5 3.5M3 11.5v1A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5v-1",
    calendar: "M3.5 4h9A1.5 1.5 0 0 1 14 5.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-6A1.5 1.5 0 0 1 3.5 4zM2 7h12M5.3 2.5v3M10.7 2.5v3",
    insert: "M8 2.5v7M5 6.8L8 9.8l3-3M3 13h10",
    memory: "M8 3.6C7.2 2.8 5.4 2.9 5 4.3 3.8 4.4 3.1 5.7 3.6 6.8 2.7 7.6 2.9 9.2 4 9.7 4 11 5.3 11.8 6.4 11.3 6.9 12.2 7.6 12.5 8 12.4M8 3.6c.8-.8 2.6-.7 3 .7 1.2.1 1.9 1.4 1.4 2.5.9.8.7 2.4-.4 2.9 0 1.3-1.3 2.1-2.4 1.6-.5.9-1.2 1.2-1.6 1.1M8 3.6v8.8",
    block: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM4.1 4.1l7.8 7.8",
  };
  const FILLED = new Set(["stop", "play", "pause"]);

  // Provider logos in the setup guide: MIT-licensed artwork from LobeHub Icons (github.com/lobehub/lobe-icons). The marks belong to their owners.
  const LOGOS = {
    apple: {  d: "M11.932 6.908c.95 0 2.727-1.291 4.595-1.1.782.032 2.976.316 4.388 2.38-.113.069-2.622 1.528-2.593 4.565.034 3.617 3.166 4.828 3.221 4.85-.029.086-.506 1.723-1.658 3.416-1.002 1.463-2.039 2.919-3.675 2.95-1.606.03-2.125-.955-3.96-.955s-2.409.923-3.931.984c-1.581.06-2.78-1.58-3.79-3.037-2.065-2.98-3.64-8.422-1.527-12.087 1.051-1.824 2.93-2.98 4.969-3.009 1.549-.032 3.011 1.043 3.96 1.043zM16.552 0c.153 1.407-.411 2.817-1.251 3.833-.837 1.013-2.214 1.804-3.555 1.7-.185-1.378.495-2.814 1.27-3.712C13.883.805 15.346.05 16.553 0z" },
    gemini: { c: "#3186FF", d: "M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" },
    claude: { c: "#D97757", d: "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" },
    openai: {  d: "M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" },
    deepseek: { c: "#4D6BFE", d: "M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z" },
    ollama: {  d: "M7.905 1.09c.216.085.411.225.588.41.295.306.544.744.734 1.263.191.522.315 1.1.362 1.68a5.054 5.054 0 012.049-.636l.051-.004c.87-.07 1.73.087 2.48.474.101.053.2.11.297.17.05-.569.172-1.134.36-1.644.19-.52.439-.957.733-1.264a1.67 1.67 0 01.589-.41c.257-.1.53-.118.796-.042.401.114.745.368 1.016.737.248.337.434.769.561 1.287.23.934.27 2.163.115 3.645l.053.04.026.019c.757.576 1.284 1.397 1.563 2.35.435 1.487.216 3.155-.534 4.088l-.018.021.002.003c.417.762.67 1.567.724 2.4l.002.03c.064 1.065-.2 2.137-.814 3.19l-.007.01.01.024c.472 1.157.62 2.322.438 3.486l-.006.039a.651.651 0 01-.747.536.648.648 0 01-.54-.742c.167-1.033.01-2.069-.48-3.123a.643.643 0 01.04-.617l.004-.006c.604-.924.854-1.83.8-2.72-.046-.779-.325-1.544-.8-2.273a.644.644 0 01.18-.886l.009-.006c.243-.159.467-.565.58-1.12a4.229 4.229 0 00-.095-1.974c-.205-.7-.58-1.284-1.105-1.683-.595-.454-1.383-.673-2.38-.61a.653.653 0 01-.632-.371c-.314-.665-.772-1.141-1.343-1.436a3.288 3.288 0 00-1.772-.332c-1.245.099-2.343.801-2.67 1.686a.652.652 0 01-.61.425c-1.067.002-1.893.252-2.497.703-.522.39-.878.935-1.066 1.588a4.07 4.07 0 00-.068 1.886c.112.558.331 1.02.582 1.269l.008.007c.212.207.257.53.109.785-.36.622-.629 1.549-.673 2.44-.05 1.018.186 1.902.719 2.536l.016.019a.643.643 0 01.095.69c-.576 1.236-.753 2.252-.562 3.052a.652.652 0 01-1.269.298c-.243-1.018-.078-2.184.473-3.498l.014-.035-.008-.012a4.339 4.339 0 01-.598-1.309l-.005-.019a5.764 5.764 0 01-.177-1.785c.044-.91.278-1.842.622-2.59l.012-.026-.002-.002c-.293-.418-.51-.953-.63-1.545l-.005-.024a5.352 5.352 0 01.093-2.49c.262-.915.777-1.701 1.536-2.269.06-.045.123-.09.186-.132-.159-1.493-.119-2.73.112-3.67.127-.518.314-.95.562-1.287.27-.368.614-.622 1.015-.737.266-.076.54-.059.797.042zm4.116 9.09c.936 0 1.8.313 2.446.855.63.527 1.005 1.235 1.005 1.94 0 .888-.406 1.58-1.133 2.022-.62.375-1.451.557-2.403.557-1.009 0-1.871-.259-2.493-.734-.617-.47-.963-1.13-.963-1.845 0-.707.398-1.417 1.056-1.946.668-.537 1.55-.849 2.485-.849zm0 .896a3.07 3.07 0 00-1.916.65c-.461.37-.722.835-.722 1.25 0 .428.21.829.61 1.134.455.347 1.124.548 1.943.548.799 0 1.473-.147 1.932-.426.463-.28.7-.686.7-1.257 0-.423-.246-.89-.683-1.256-.484-.405-1.14-.643-1.864-.643zm.662 1.21l.004.004c.12.151.095.37-.056.49l-.292.23v.446a.375.375 0 01-.376.373.375.375 0 01-.376-.373v-.46l-.271-.218a.347.347 0 01-.052-.49.353.353 0 01.494-.051l.215.172.22-.174a.353.353 0 01.49.051zm-5.04-1.919c.478 0 .867.39.867.871a.87.87 0 01-.868.871.87.87 0 01-.867-.87.87.87 0 01.867-.872zm8.706 0c.48 0 .868.39.868.871a.87.87 0 01-.868.871.87.87 0 01-.867-.87.87.87 0 01.867-.872zM7.44 2.3l-.003.002a.659.659 0 00-.285.238l-.005.006c-.138.189-.258.467-.348.832-.17.692-.216 1.631-.124 2.782.43-.128.899-.208 1.404-.237l.01-.001.019-.034c.046-.082.095-.161.148-.239.123-.771.022-1.692-.253-2.444-.134-.364-.297-.65-.453-.813a.628.628 0 00-.107-.09L7.44 2.3zm9.174.04l-.002.001a.628.628 0 00-.107.09c-.156.163-.32.45-.453.814-.29.794-.387 1.776-.23 2.572l.058.097.008.014h.03a5.184 5.184 0 011.466.212c.086-1.124.038-2.043-.128-2.722-.09-.365-.21-.643-.349-.832l-.004-.006a.659.659 0 00-.285-.239h-.004z" },
  };
  function logoSvg(key) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "dia-logo-svg"); svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", LOGOS[key].d); path.setAttribute("fill", "currentColor"); path.setAttribute("fill-rule", "evenodd");
    svg.append(path);
    return svg;
  }


  // ---------- styles (embedded so script and CSS always match) ----------
  const CSS = `
#dia-dock {
  /* Colours come from Zen's own tokens, so the sidebar follows every space (--zen-primary-color) and Zen's own
     light/dark setting (light-dark). The fallbacks keep it neutral in plain Firefox. */
  --fg: var(--toolbar-color, light-dark(#18181b, #f2f2f4));
  --panel: var(--zen-main-browser-background, var(--toolbar-bgcolor, light-dark(#f3f3f5, #1b1b1d)));
  --card: color-mix(in srgb, var(--fg) 9%, transparent);
  --fill: color-mix(in srgb, var(--fg) 12%, transparent);
  --pop: light-dark(color-mix(in srgb, var(--tint) 12%, #ffffff), color-mix(in srgb, var(--tint) 16%, #18191b));
  --tint: var(--zen-primary-color, #6b7cff);
  --accent: light-dark(color-mix(in srgb, var(--tint) 80%, black), color-mix(in srgb, var(--tint) 70%, white));
  --on-accent: light-dark(#ffffff, #101010);
  --danger: light-dark(#d93036, #ff7a7f);
  --line: color-mix(in srgb, var(--fg) 10%, transparent);
  --soft: color-mix(in srgb, var(--fg) 5%, transparent);
  --soft2: color-mix(in srgb, var(--fg) 9%, transparent);
  --mute: color-mix(in srgb, var(--fg) 52%, transparent);
  --ease: cubic-bezier(0.16, 1, 0.3, 1);
  &[data-accent="neutral"] { --tint: light-dark(#5b6b86, #b8c4d9); --panel: light-dark(#f4f4f5, #1a1a1c); }
  /* a real sidebar: an in-flow flex item next to the tab box, styled like Zen's own page card */
  /* The dock's height comes only from its row (align-self: stretch), never from its content. Without "contain: size" the
     chat's content height leaks into Zen's #zen-tabbox-wrapper (min-height: auto), the dock grows taller than the window,
     the composer is pushed off-screen and neither the chat nor the History/Skills lists can scroll. */
  position: relative; flex: 0 0 var(--dia-w, 400px); width: var(--dia-w, 400px); min-width: 0; min-height: 0; max-height: 100%; align-self: stretch; contain: size;
  margin-inline-start: var(--zen-element-separation, 8px);
  box-sizing: border-box; display: flex; flex-direction: column;
  /* No paint of its own: like Zen's tab sidebar, the sidebar is transparent over the space's own background, so it is exactly
     the colour of the space (gradient and all) and follows each space and light/dark. Only the neutral colour option, and the
     floating fallback (which overlays the page), get a solid panel. */
  color: var(--fg); background: transparent;
  font: var(--dia-fs, 14px)/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased;
  border-radius: calc(var(--zen-native-inner-radius, 12px) / var(--zen-squircle-value, 1)); corner-shape: round;
  box-shadow: none;
  &[data-accent="neutral"], &.dia-float { background: var(--panel); background-attachment: fixed; box-shadow: var(--zen-big-shadow, 0 2px 10px rgba(0, 0, 0, 0.14)); }
  &[hidden] { display: none; }
  &[data-side="left"] { margin-inline-start: 0; margin-inline-end: var(--zen-element-separation, 8px); }
  &.dia-float { position: fixed; top: 80px; right: 8px; bottom: 8px; margin: 0; z-index: 2147483000; flex: none; }
  /* Stays visible in normal fullscreen (F11 / macOS). Hidden only when a page itself goes fullscreen (a video, say). */
  :root[inDOMFullscreen="true"] & { display: none; }
  &.dia-resizing { user-select: none; }
  &.dia-resizing * { pointer-events: none; }
  &.dia-resizing .dia-grip { pointer-events: auto; }

  .dia-grip { position: absolute; left: calc(-1 * var(--zen-element-separation, 8px) - 2px); top: 10px; bottom: 10px; width: calc(var(--zen-element-separation, 8px) + 6px); cursor: col-resize; z-index: 6; }
  &[data-side="left"] .dia-grip { left: auto; right: calc(-1 * var(--zen-element-separation, 8px) - 2px); }
  .dia-grip::after { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 3px; margin-left: -1px; border-radius: 3px; background: var(--accent); opacity: 0; transition: opacity 0.15s; }
  .dia-grip:hover::after, &.dia-resizing .dia-grip::after { opacity: 0.5; }

  .dia-panels { position: absolute; inset: 0; display: flex; flex-direction: column; border-radius: inherit; overflow: hidden; }
  .dia-panel { flex: 1 1 0%; min-height: 0; display: flex; flex-direction: column; position: relative; }
  .dia-panel[hidden] { display: none; }
  button { font: inherit; color: inherit; }
  .dia-svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; flex: none; }
  .dia-svg-fill { fill: currentColor; stroke: none; }

  /* header: new chat on the left; layout menu and close on the right. No title. */
  .dia-head { display: flex; align-items: center; justify-content: space-between; flex: none; padding: 14px 14px 6px 16px; }
  .dia-head-left { display: flex; align-items: center; gap: 2px; min-width: 0; flex: 0 1 auto; }
  .dia-head-right { display: flex; align-items: center; gap: 4px; flex: none; }
  .dia-modelbtn { appearance: none; border: 0; background: transparent; color: var(--mute); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; height: 34px; min-width: 0; padding: 0 8px 0 10px; border-radius: 12px; font-size: 13px; transition: background-color 0.15s, color 0.15s; }
  .dia-modelbtn:hover, .dia-modelbtn.dia-open { background: var(--soft); color: var(--fg); }
  .dia-modelname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px; }
  .dia-modelbtn .dia-svg { width: 13px; height: 13px; flex: none; }
  .dia-icon { appearance: none; background: transparent; border: 0; cursor: pointer; width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; color: var(--mute); transition: background-color 0.15s, color 0.15s, transform 0.15s var(--ease); }
  .dia-icon:hover { background: var(--soft); color: var(--fg); }
  .dia-icon:active { transform: scale(0.92); }
  .dia-webbtn.on { background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); }
  .dia-webbtn { width: 34px; height: 34px; flex: none; border-radius: 50%; }
  .dia-webbtn .dia-svg { width: 20px; height: 20px; stroke-width: 1.8; }
  .dia-head .dia-icon { width: 34px; height: 34px; border-radius: 12px; }
  .dia-head .dia-icon .dia-svg { width: 20px; height: 20px; }
  .dia-head .dia-layout { width: auto; padding: 0 6px 0 8px; display: inline-flex; align-items: center; gap: 1px; }
  .dia-head .dia-layout .dia-svg:last-child { width: 13px; height: 13px; }

  /* conversation */
  .dia-log { flex: 1 1 0%; min-height: 0; overflow-x: hidden; overscroll-behavior-y: contain; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--soft2) transparent; display: flex; flex-direction: column; gap: 22px; padding: 10px 18px 18px; }
  .dia-log > * { flex-shrink: 0; } /* messages keep their height; the log scrolls instead of squashing them */
  .dia-msg { animation: dia-in 0.38s var(--ease) both; }
  .dia-answer { overflow-wrap: anywhere; }
  .dia-answer p, .dia-ubub p { margin: 0 0 10px; }
  .dia-answer p:last-child { margin-bottom: 0; }
  .dia-answer ul, .dia-answer ol { margin: 0 0 10px; padding-inline-start: 22px; }
  .dia-answer li { margin: 0 0 4px; padding-inline-start: 2px; }
  .dia-answer li > ul, .dia-answer li > ol { margin: 6px 0 0; }
  .dia-answer li::marker { color: var(--mute); }
  .dia-answer .dia-h { font-weight: 650; margin: 16px 0 6px; }
  .dia-answer > .dia-h:first-child { margin-top: 0; }
  .dia-answer blockquote { margin: 0 0 10px; padding: 2px 0 2px 14px; border-inline-start: 3px solid var(--soft2); color: var(--mute); }
  .dia-answer hr { border: 0; border-top: 1px solid var(--line); margin: 14px 0; }
  .dia-answer code { font: 0.88em ui-monospace, Menlo, Consolas, monospace; padding: 1px 5px; border-radius: 6px; background: var(--soft2); }
  .dia-answer del { opacity: 0.6; }
  .dia-link { color: var(--accent); cursor: pointer; text-decoration: none; word-break: break-word; }
  .dia-link:hover { text-decoration: underline; }
  .dia-fav { width: 13px; height: 13px; border-radius: 3px; vertical-align: -2px; margin-inline-end: 4px; }
  .dia-ts { color: var(--mute); cursor: pointer; text-decoration: none; font-variant-numeric: tabular-nums; font-size: 0.86em; font-weight: 550; white-space: nowrap; background: var(--soft); border-radius: 6px; padding: 1px 6px; margin-inline-end: 3px; }
  .dia-ts:hover { color: var(--fg); background: var(--soft2); }
  .dia-code { margin: 0 0 10px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--card); }
  .dia-code-head { display: flex; align-items: center; justify-content: space-between; padding: 3px 6px 3px 14px; font-size: 11.5px; color: var(--mute); background: var(--soft); }
  .dia-code pre { margin: 0; padding: 12px 14px; overflow-x: auto; scrollbar-width: thin; }
  .dia-code pre code { padding: 0; background: none; font-size: 12.5px; line-height: 1.55; white-space: pre; }
  .dia-table { margin: 0 0 10px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--card); }
  .dia-table-scroll { overflow-x: auto; scrollbar-width: thin; }
  .dia-table table { border-collapse: collapse; width: 100%; font-size: 13px; }
  .dia-table th, .dia-table td { padding: 7px 10px; text-align: start; vertical-align: top; border-bottom: 1px solid var(--line); min-width: 84px; overflow-wrap: break-word; } /* columns wrap between words and the table scrolls sideways: they used to shrink to one letter */
  .dia-table th:first-child, .dia-table td:first-child { padding-inline-start: 14px; min-width: 72px; }
  .dia-table th { font-weight: 600; border-bottom-color: var(--soft2); }
  .dia-table tr:last-child td { border-bottom: 0; }

  /* your messages */
  .dia-ug { align-self: flex-end; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; max-width: 88%; position: relative; }
  .dia-ubub { padding: 8px 14px; border-radius: 18px 18px 6px 18px; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--fill); }
  .dia-ug-tools { position: absolute; left: -30px; bottom: 0; opacity: 0; transition: opacity 0.15s; }
  .dia-ug:hover .dia-ug-tools { opacity: 1; }
  .dia-sent { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; }
  .dia-sentimg { max-width: 170px; max-height: 130px; border-radius: 12px; border: 1px solid var(--line); object-fit: cover; }
  .dia-edit { width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; align-self: stretch; }
  .dia-edit textarea { resize: vertical; width: 100%; box-sizing: border-box; font: inherit; color: inherit; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); outline: 0; min-height: 64px; max-height: 320px; }
  .dia-edit textarea:focus { border-color: color-mix(in srgb, var(--fg) 30%, transparent); }
  .dia-edit-row { display: flex; gap: 6px; justify-content: flex-end; }
  .dia-queued { align-self: flex-end; max-width: 88%; display: flex; align-items: center; gap: 2px; padding: 3px 4px 3px 12px; border: 1px dashed var(--line); border-radius: 16px; color: var(--mute); font-size: 12.5px; }
  .dia-queued > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* status, errors, streaming */
  .dia-note { font-size: 12px; color: var(--mute); margin-top: 4px; }
  .dia-cmd { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 4px; text-align: left; }
  .dia-cmd-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px 8px 12px; border-radius: 10px; background: var(--fill); }
  .dia-cmd-line code { font: 12.5px ui-monospace, Menlo, monospace; color: var(--fg); user-select: all; }
  .dia-cmd-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .dia-cmd-row .dia-note { margin: 0; }
  .dia-error { color: var(--danger); word-break: break-word; margin: 0; }
  .dia-chunk-in { animation: dia-chunk 0.42s var(--ease) both; }
  .dia-think { margin: 0 0 10px; font-size: 13px; color: var(--mute); }
  .dia-think summary { cursor: pointer; list-style: none; display: flex; align-items: center; gap: 4px; user-select: none; width: fit-content; }
  .dia-think summary::-webkit-details-marker { display: none; }
  .dia-think summary .dia-svg { width: 12px; height: 12px; transition: transform 0.2s; transform: rotate(-90deg); }
  .dia-think[open] summary .dia-svg { transform: none; }
  .dia-think-body { margin-top: 6px; padding-inline-start: 12px; border-inline-start: 2px solid var(--line); white-space: pre-wrap; max-height: 180px; overflow-y: auto; scrollbar-width: thin; }

  /* ---------- polish ---------- */
  /* opening and closing: the chat slides on the compositor (transform and opacity only). Blurs stay on throughout: switching
     them off while it moved made them visibly snap back in at the end. */
  &.dia-dock-anim { overflow: hidden; animation: none !important; }
  &.dia-dock-anim > .dia-panels { will-change: transform, opacity; }
  /* a starting screen: a few things to ask about this page */
  .dia-empty { margin-top: auto; display: flex; flex-direction: column; gap: 12px; padding: 4px 2px 2px; }
  .dia-empty-title { font-size: calc(var(--dia-fs, 14px) + 3px); font-weight: 600; letter-spacing: -0.01em; animation: dia-in 0.4s var(--ease) both; }
  .dia-suggest { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .dia-sugg { appearance: none; border: 0; display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 8px 14px 8px 11px; border-radius: 999px; background: var(--fill); color: var(--fg); font: inherit; cursor: pointer;
    animation: dia-in 0.4s var(--ease) both; transition: background-color 0.15s, transform 0.2s var(--ease); }
  .dia-sugg:hover { background: color-mix(in srgb, var(--fg) 17%, transparent); transform: translateX(2px); }
  .dia-sugg:active { transform: scale(0.97); }
  .dia-sugg .dia-svg { width: 15px; height: 15px; color: var(--accent); flex: none; }
  .dia-sugg span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* source previews */
  .dia-citecard { position: absolute; z-index: 12; width: min(280px, calc(100% - 20px)); box-sizing: border-box; padding: 10px 12px; border-radius: 14px; background: var(--pop); border: 1px solid var(--line);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28); cursor: pointer; font-size: 12.5px; line-height: 1.45; animation: dia-pop-card 0.18s var(--ease) both; }
  .dia-citecard-site { display: flex; align-items: center; gap: 6px; color: var(--mute); font-size: 12px; }
  .dia-citecard-site img { width: 14px; height: 14px; border-radius: 3px; flex: none; }
  .dia-citecard-site span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-citecard-title { margin-top: 4px; font-weight: 600; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .dia-citecard-snip { margin-top: 4px; color: var(--mute); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .dia-citecard:hover .dia-citecard-title { text-decoration: underline; text-underline-offset: 2px; }
  /* sources arrive one after another */
  .dia-sources .dia-src { animation: dia-in 0.32s var(--ease) both; }
  /* a loaded chat fades in as one piece, its messages don't each animate again */
  .dia-noanim, .dia-noanim * { animation: none !important; }
  /* offering a web search: one quiet line under the answer */
  .dia-weboffer { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px; margin-top: 10px; padding: 7px 8px 7px 11px; border-radius: 14px; background: var(--soft); font-size: 12.5px; color: var(--mute); animation: dia-in 0.32s var(--ease) both; }
  .dia-weboffer > .dia-svg { width: 14px; height: 14px; flex: none; color: var(--accent); }
  .dia-weboffer-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-weboffer > .dia-mini, .dia-weboffer-go { flex: none; white-space: nowrap; }
  .dia-weboffer-go { appearance: none; border: 0; cursor: pointer; font: inherit; font-weight: 600; padding: 5px 11px; border-radius: 999px; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--fg); transition: background-color 0.15s; }
  .dia-weboffer-go:hover { background: color-mix(in srgb, var(--accent) 32%, transparent); }
  /* memory: the switch for this chat in the header, the line under an answer when something was remembered, and the Memory sheet */
  .dia-head .dia-membtn { position: relative; }
  .dia-membtn[hidden] { display: none; }
  .dia-membtn.dia-off { opacity: 0.55; }
  .dia-membtn.dia-off::after { content: ""; position: absolute; inset: 0; margin: auto; width: 20px; height: 1.5px; border-radius: 1px; background: currentColor; transform: rotate(-45deg); pointer-events: none; }
  /* the memory notice under an answer ("Personalized with memory", "Memory updated"), and the list it opens */
  .dia-memx { margin-top: 10px; max-width: 100%; }
  .dia-memx-head { appearance: none; border: 0; background: var(--soft); color: var(--mute); cursor: pointer; display: inline-flex; align-items: center; gap: 7px; max-width: 100%; box-sizing: border-box; padding: 4px 10px 4px 4px; border-radius: 999px; font-size: 12px; transition: background-color 0.15s, color 0.15s; }
  .dia-memx-head:hover, .dia-memx.dia-open .dia-memx-head { background: var(--soft2); color: var(--fg); }
  .dia-memx-head > .dia-svg { width: 12px; height: 12px; flex: none; transition: transform 0.2s var(--ease); }
  .dia-memx.dia-open .dia-memx-head > .dia-svg { transform: rotate(180deg); }
  .dia-memx-mark { position: relative; width: 20px; height: 20px; flex: none; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); }
  .dia-memx-mark .dia-svg { width: 13px; height: 13px; stroke-width: 1.6; }
  .dia-memx-ring, .dia-memx-spark { position: absolute; pointer-events: none; opacity: 0; }
  .dia-memx-ring { inset: 0; border-radius: 50%; border: 1.5px solid var(--accent); }
  .dia-memx-spark { left: 50%; top: 50%; width: 3px; height: 3px; margin: -1.5px 0 0 -1.5px; border-radius: 50%; background: var(--accent); }
  .dia-memx-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* coming in: the pill rises, the mark pops and draws itself, two ripples and five sparks go out, and a shimmer crosses the words */
  .dia-memx.dia-memx-go .dia-memx-head { animation: dia-memx-in 0.55s var(--ease) both; }
  .dia-memx.dia-memx-go .dia-memx-mark { animation: dia-pop-soft 0.5s 0.08s var(--ease) both; }
  .dia-memx.dia-memx-go .dia-memx-mark .dia-svg path { stroke-dasharray: 64; stroke-dashoffset: 64; animation: dia-draw 0.9s 0.15s ease-out forwards; }
  .dia-memx.dia-memx-go .dia-memx-ring { animation: dia-memx-ripple 1.1s 0.4s ease-out both; }
  .dia-memx.dia-memx-go .dia-memx-ring2 { animation-delay: 0.65s; }
  .dia-memx.dia-memx-go .dia-memx-spark { animation: dia-memx-spark 0.85s 0.5s cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .dia-memx.dia-memx-go .dia-memx-label { background: linear-gradient(100deg, var(--mute) 0 40%, var(--accent) 50%, var(--mute) 60% 100%) 100% 0 / 300% 100% no-repeat; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; animation: dia-shimmer 1.3s 0.35s ease-in-out both; }
  .dia-memx-list { display: none; margin-top: 6px; padding: 4px; border-radius: 14px; background: var(--soft); font-size: 12.5px; }
  .dia-memx.dia-open .dia-memx-list { display: block; animation: dia-pop-card 0.22s var(--ease) both; }
  .dia-memx-sec { font-size: 11px; color: var(--mute); padding: 6px 8px 2px; }
  .dia-memx-row { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 8px; border-radius: 10px; }
  .dia-memx-row:hover { background: var(--soft2); }
  .dia-memx-row > .dia-svg, .dia-memx-row > img { width: 14px; height: 14px; flex: none; color: var(--mute); border-radius: 3px; }
  .dia-memx-text { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.35; color: inherit; text-decoration: none; }
  a.dia-memx-text:hover { text-decoration: underline; text-underline-offset: 2px; }
  .dia-memx-row.dia-gone .dia-memx-text { text-decoration: line-through; color: var(--mute); }
  .dia-memx-row > .dia-mini { flex: none; }
  .dia-memx-foot { display: flex; justify-content: flex-end; padding: 2px 0 0; }
  .dia-mem-intro { padding: 0 2px 2px 26px; font-size: 12px; line-height: 1.45; color: var(--mute); }
  .dia-mem .dia-form { padding: 4px 4px 6px; gap: 6px; }
  .dia-mem-sec { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .dia-mem-sec .dia-mini { margin: 6px 4px 0 0; }
  .dia-mem-day { font-size: 11px; color: var(--mute); padding: 8px 10px 1px; }
  .dia-mem .dia-mem-fact .dia-row-title { white-space: normal; overflow-wrap: anywhere; line-height: 1.4; }
  .dia-mem .dia-row-item > .dia-pk-fav, .dia-mem .dia-row-item > .dia-svg { color: var(--mute); }
  .dia-mem-foot { display: flex; justify-content: center; padding-top: 12px; }
  /* jump to latest */
  .dia-foot { position: relative; }
  .dia-jump { appearance: none; position: absolute; z-index: 3; top: -42px; left: 50%; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--line); background: var(--pop); color: var(--fg);
    display: grid; place-items: center; cursor: pointer; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22); opacity: 0; visibility: hidden; transform: translate(-50%, 8px) scale(0.9);
    transition: opacity 0.2s, transform 0.25s var(--ease), visibility 0s 0.25s, background-color 0.15s; }
  .dia-jump.dia-show { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition: opacity 0.2s, transform 0.25s var(--ease), visibility 0s, background-color 0.15s; }
  .dia-jump:hover { background: color-mix(in srgb, var(--pop) 80%, var(--fg)); }
  .dia-jump .dia-svg { width: 16px; height: 16px; }
  /* copy: the icon becomes a tick for a moment */
  .dia-copybtn.dia-copied { color: var(--accent); }
  /* the pill's words crossfade when the step changes (the shimmer keeps running) */
  .dia-pill-text.dia-swap-in { animation: dia-shimmer 1.7s linear infinite, dia-swap 0.28s var(--ease) both; }
  /* the agent's activity: ONE compact pill for whatever it is doing right now (Reading 1
     attachment, Searching the web…, or three dots while it thinks). When a step is finished it settles into a muted line
     ("Read 1 attachment"). Click either to open the full list of steps; click again to minimise it. */
  /* There is exactly ONE loading indicator: the pulsing (shimmering) text of whatever is running. No progress bar, no ring
     on the send button, no dots, no spinners, no breathing caret. */
  .dia-flow { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin: 0 0 10px; font-size: 13.5px; line-height: 18px; color: var(--mute); }
  .dia-flow[hidden] { display: none; }
  .dia-flow-sum { appearance: none; border: 0; background: transparent; display: flex; align-items: center; gap: 7px; max-width: 100%; padding: 2px 6px 2px 0; border-radius: 8px; cursor: pointer; color: inherit; font: inherit; font-weight: 500; line-height: 18px; animation: dia-step-in 0.3s var(--ease) both; }
  .dia-flow-sum[hidden] { display: none; }
  .dia-flow-sum:hover { color: var(--fg); }
  .dia-flow-sum > .dia-sum-ico { display: flex; flex: none; }
  .dia-flow-sum .dia-svg { width: 14px; height: 14px; flex: none; }
  .dia-flow-sum .dia-chev { width: 12px; height: 12px; opacity: 0.5; transform: rotate(-90deg); transition: transform 0.25s var(--ease), opacity 0.15s; }
  .dia-flow-sum:hover .dia-chev { opacity: 1; }
  .dia-flow.dia-open .dia-flow-sum .dia-chev { transform: none; opacity: 1; }
  .dia-flow-sumtext { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .dia-flow-pill { appearance: none; border: 0; display: inline-flex; align-items: center; gap: 9px; max-width: 100%; box-sizing: border-box; padding: 8px 15px 8px 11px; border-radius: 999px; background: var(--fill); color: var(--mute); cursor: pointer; font: inherit; font-size: var(--dia-fs, 14px); line-height: 20px; transition: background-color 0.15s; }
  .dia-flow-pill[hidden], .dia-flow.dia-open .dia-flow-pill { display: none; }
  .dia-flow-pill:hover { background: color-mix(in srgb, var(--fg) 17%, transparent); }
  .dia-flow-pill.dia-pill-pop { animation: dia-pill-in 0.3s var(--ease) both; }
  .dia-pill-ico { display: flex; flex: none; }
  .dia-pill-ico .dia-svg { width: 16px; height: 16px; }
  .dia-pill-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-pill-time { flex: none; font-size: 12px; font-variant-numeric: tabular-nums; opacity: 0.7; }
  .dia-pill-time:empty { display: none; }
  .dia-favs { display: flex; flex: none; padding-inline-start: 7px; }
  .dia-favs img { width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; margin-inline-start: -7px; border: 2px solid color-mix(in srgb, var(--fg) 14%, #202226); background: #fff; object-fit: contain; animation: dia-pop 0.3s var(--ease) both; }
  /* the full list of steps, opened on demand */
  .dia-flow-body { display: grid; grid-template-rows: 0fr; width: 100%; transition: grid-template-rows 0.32s var(--ease); }
  .dia-flow.dia-open .dia-flow-body { grid-template-rows: 1fr; }
  .dia-flow-list { min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 8px; }
  .dia-flow.dia-open .dia-flow-list { padding: 2px 0 2px 2px; }
  .dia-step { display: flex; align-items: flex-start; gap: 9px; animation: dia-step-in 0.34s var(--ease) both; }
  .dia-step-ico { flex: none; width: 16px; height: 18px; display: grid; place-items: center; }
  .dia-step-ico .dia-svg { width: 14px; height: 14px; stroke-width: 2.2; }
  .dia-step.dia-done .dia-step-ico { color: var(--accent); }
  .dia-step.dia-done .dia-step-ico .dia-svg path { stroke-dasharray: 22; stroke-dashoffset: 22; animation: dia-draw 0.4s var(--ease) 0.04s forwards; }
  .dia-step.dia-fail .dia-step-ico { color: var(--danger); }
  .dia-step.dia-stopped .dia-step-ico { color: var(--mute); }
  .dia-spin { display: block; width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--mute) 55%, transparent); }
  .dia-step-main { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .dia-step-label { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .dia-step-text { min-width: 0; overflow-wrap: anywhere; }
  .dia-step-time { flex: none; font-size: 12px; font-variant-numeric: tabular-nums; opacity: 0.7; }
  .dia-step.dia-done .dia-step-text, .dia-step.dia-stopped .dia-step-text { color: var(--mute); }
  .dia-step.dia-fail .dia-step-text { color: var(--danger); }
  /* whatever is running carries a light sweep across its text, so nothing ever looks frozen */
  .dia-step.dia-active .dia-step-text, .dia-pill-text, .dia-think.dia-live summary span {
    background: linear-gradient(100deg, var(--mute) 32%, var(--fg) 50%, var(--mute) 68%) 100% 0 / 260% 100% no-repeat;
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: transparent; animation: dia-shimmer 1.7s linear infinite; }
  .dia-step-chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .dia-step-chips:empty { display: none; }
  .dia-chipsrc { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 2px 8px 2px 6px; border-radius: 9px; background: var(--soft); font-size: 12px; color: var(--fg); animation: dia-step-in 0.3s var(--ease) both; transition: opacity 0.2s; }
  .dia-chipsrc img { width: 13px; height: 13px; border-radius: 3px; flex: none; }
  .dia-chipsrc > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px; }
  .dia-chipsrc > i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--mute) 45%, transparent); }
  .dia-chipsrc.dia-ok > i { border: 0; background: var(--accent); animation: dia-pop 0.3s var(--ease); }
  .dia-chipsrc.dia-halt { opacity: 0.7; }
  .dia-chipsrc.dia-halt > i { border: 0; background: color-mix(in srgb, var(--mute) 60%, transparent); animation: none; }
  .dia-chipsrc.dia-bad { opacity: 0.55; }
  .dia-chipsrc.dia-bad > span { text-decoration: line-through; }
  .dia-chipsrc.dia-bad > i { border: 0; background: var(--danger); animation: none; }

  .dia-actions { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 8px; margin-inline-start: -8px; animation: dia-fade 0.4s ease both; }
  .dia-mini { appearance: none; background: transparent; border: 0; cursor: pointer; font-size: 12px; padding: 3px 8px; border-radius: 8px; color: var(--mute); display: inline-flex; align-items: center; gap: 5px; transition: background-color 0.15s, color 0.15s; }
  .dia-mini .dia-svg { width: 13px; height: 13px; }
  .dia-mini:hover { color: var(--fg); background: var(--soft); }
  .dia-btn { appearance: none; cursor: pointer; border-radius: 10px; padding: 6px 14px; border: 1px solid var(--line); background: var(--card); font-size: 13px; transition: background-color 0.15s; }
  .dia-btn:hover { background: var(--soft); }
  .dia-btn.dia-primary { background: var(--accent); color: var(--on-accent); border-color: transparent; }
  .dia-btn.dia-primary:hover { opacity: 0.88; }
  .dia-btn[disabled] { opacity: 0.4; cursor: default; }

  /* tab-management proposal */
  .dia-act { margin-top: 12px; border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; background: var(--card); }
  .dia-act ul { margin: 0 0 10px; padding-inline-start: 18px; } .dia-act li { margin: 0 0 3px; }
  .dia-act-row { display: flex; gap: 6px; align-items: center; }

  /* composer: one big rounded card with context cards, the box, and attachment/search controls */
  .dia-foot { flex: none; padding: 6px 14px 14px; }
  .dia-composer { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 12px 12px 10px 14px; border: 1px solid var(--line); border-radius: 26px; background: var(--fill); backdrop-filter: blur(14px); transition: border-color 0.2s; }
  .dia-composer:focus-within { border-color: color-mix(in srgb, var(--fg) 28%, transparent); }
  .dia-cards { display: flex; flex-wrap: wrap; gap: 8px; max-height: min(196px, 24vh); overflow-y: auto; scrollbar-width: thin; padding: 8px 8px 0 0; margin: -8px -8px 0 0; }
  .dia-cards:empty { display: none; }
  .dia-card { position: relative; display: flex; align-items: center; gap: 12px; max-width: 100%; box-sizing: border-box; padding: 8px 36px 8px 8px; border-radius: 16px; background: var(--fill); animation: dia-in 0.25s var(--ease) both; }
  .dia-card-static { padding-right: 10px; }
  .dia-card.dia-off { opacity: 0.48; filter: grayscale(1); background: color-mix(in srgb, #858585 14%, var(--fill)); }
  .dia-card.dia-page-toggle { transition: opacity 0.15s, filter 0.15s, background-color 0.15s; }
  /* the page you are on: a small round minimise button on the chip's corner (hover), instead of an X. Minimising leaves the
     page out of the first message (the chip greys out); the button then becomes a plus that puts it back. */
  .dia-card.dia-page-toggle { padding-right: 12px; }
  .dia-page-min { position: absolute; top: -7px; right: -7px; z-index: 1; appearance: none; border: 0; padding: 0; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
    background: var(--fg); color: var(--on-accent, #fff); box-shadow: 0 1px 5px rgba(0, 0, 0, 0.35); opacity: 0; transform: scale(0.8); transition: opacity 0.15s, transform 0.15s var(--ease); }
  .dia-page-min .dia-svg { width: 11px; height: 11px; stroke-width: 2.4; }
  .dia-card:hover .dia-page-min, .dia-page-min:focus-visible, .dia-card.dia-off .dia-page-min { opacity: 1; transform: none; }
  .dia-page-min:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .dia-card-thumb { width: 38px; height: 48px; flex: none; border-radius: 9px; overflow: hidden; display: grid; place-items: center; background: var(--soft2); color: var(--mute); }
  .dia-card-thumb img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
  .dia-card-thumb img.dia-card-fav { width: 20px; height: 20px; object-fit: contain; border-radius: 4px; }
  .dia-card-text { min-width: 0; display: flex; flex-direction: column; justify-content: center; line-height: 1.3; }
  .dia-card-title { font-size: 14.5px; max-width: 230px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-card-sub { font-size: 13px; color: var(--mute); }
  .dia-card-x { position: absolute; top: 6px; right: 6px; appearance: none; border: 0; background: var(--soft2); cursor: pointer; width: 20px; height: 20px; padding: 0; border-radius: 50%; display: grid; place-items: center; opacity: 0; transition: opacity 0.15s; }
  .dia-card:hover .dia-card-x { opacity: 0.9; }
  .dia-card-x:hover { opacity: 1 !important; }
  .dia-card-x .dia-svg { width: 11px; height: 11px; }
  .dia-card.dia-locked .dia-card-x { display: none; }
  .dia-pills { display: flex; flex-wrap: wrap; gap: 5px; max-height: 74px; overflow-y: auto; scrollbar-width: thin; }
  .dia-pills:empty { display: none; }
  .dia-pill { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; box-sizing: border-box; padding: 3px 4px 3px 7px; border-radius: 9px; font-size: 12px; line-height: 1.3; background: var(--soft2); animation: dia-in 0.25s var(--ease) both; }
  .dia-pill > .dia-svg { width: 13px; height: 13px; color: var(--mute); }
  .dia-pill img.dia-pill-ico { width: 14px; height: 14px; border-radius: 3px; flex: none; }
  .dia-pill img.dia-pill-thumb { width: 20px; height: 20px; border-radius: 5px; object-fit: cover; flex: none; }
  .dia-pill-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 160px; }
  .dia-pill.dia-skillpill { background: color-mix(in srgb, var(--accent) 18%, transparent); }
  .dia-pill.dia-skillpill > .dia-svg { color: var(--accent); }
  .dia-pill-x { appearance: none; border: 0; background: transparent; cursor: pointer; width: 16px; height: 16px; padding: 0; border-radius: 50%; display: grid; place-items: center; opacity: 0.45; }
  .dia-pill-x:hover { opacity: 1; background: var(--soft2); }
  .dia-pill-x .dia-svg { width: 10px; height: 10px; }
  .dia-pill.dia-locked .dia-pill-x { display: none; }
  .dia-sent .dia-pill-x { display: none; }
  .dia-sent .dia-pill { padding-inline-end: 8px; }
  .dia-pill.dia-skipped { opacity: 0.5; }
  .dia-pill.dia-skipped .dia-pill-label { text-decoration: line-through; }
  .dia-pagenote { margin: 0 0 8px; }
  .dia-linkbtn { appearance: none; border: 0; background: none; padding: 0; font: inherit; color: var(--accent); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .dia-linkbtn:hover { color: var(--fg); }
  .dia-input, .dia-input:hover, .dia-input:focus, .dia-input:focus-visible {
    appearance: none !important; -moz-default-appearance: none !important; background: transparent !important; border: 0 !important; border-radius: 0 !important;
    outline: 0 !important; box-shadow: none !important; resize: none; width: 100%; box-sizing: border-box; color: inherit; font: inherit; font-size: calc(var(--dia-fs, 14px) + 1px);
    margin: 0; padding: 2px 0 !important; max-height: 160px; min-height: 1.7em; scrollbar-width: thin; }
  .dia-input::placeholder { color: inherit; opacity: 0.5; }
  .dia-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .dia-row-left { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
  .dia-row-right { display: flex; align-items: center; gap: 6px; flex: none; }
  .dia-add, .dia-cam, .dia-tabsbtn { width: 34px; height: 34px; flex: none; border-radius: 50%; }
  .dia-add .dia-svg, .dia-cam .dia-svg, .dia-tabsbtn .dia-svg { width: 20px; height: 20px; }
  .dia-tabsbtn .dia-svg { stroke-width: 1.7; }
  .dia-chip { appearance: none; border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; flex: none; padding: 5px 11px 5px 9px; border-radius: 999px; font-size: 13px; color: inherit; background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .dia-chip[hidden] { display: none; }
  .dia-chip .dia-svg { width: 14px; height: 14px; color: var(--accent); }
  .dia-send { appearance: none; border: 0; cursor: pointer; flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--accent) 78%, white); color: var(--on-accent); transition: transform 0.15s var(--ease), opacity 0.15s; }
  .dia-send .dia-svg { width: 18px; height: 18px; stroke-width: 2; }
  .dia-send:not([disabled]):hover { transform: scale(1.07); }
  .dia-send:active { transform: scale(0.92); }
  .dia-send[disabled] { opacity: 0.3; cursor: default; }
  .dia-send.dia-pausing { opacity: 0.55; pointer-events: none; }
  .dia-addnote { font-size: 12px; color: var(--mute); padding: 0 2px; animation: dia-fade 0.3s ease both; }
  .dia-webstatus { display: flex; align-items: center; gap: 6px; padding: 0 2px; font-size: 12px; line-height: 1.3; color: var(--accent); cursor: pointer; animation: dia-fade 0.3s ease both; }
  .dia-webstatus .dia-svg { width: 14px; height: 14px; flex: none; stroke-width: 1.8; }
  .dia-webstatus b { font-weight: 600; }
  .dia-webstatus .dia-webstatus-act { margin-left: auto; color: var(--mute); }
  .dia-webstatus:hover .dia-webstatus-act { color: var(--fg); }
  .dia-webstatus.dia-off { color: var(--mute); cursor: default; }

  /* web sources */
  .dia-sources { margin-top: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 12px; color: var(--mute); animation: dia-fade 0.4s ease both; }
  .dia-searched { display: inline-flex; align-items: center; gap: 5px; margin-inline-end: 3px; }
  .dia-searched .dia-svg { width: 13px; height: 13px; }
  .dia-src { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 3px 9px 3px 7px; border-radius: 9px; background: var(--soft); color: inherit; text-decoration: none; cursor: pointer; transition: background-color 0.15s, color 0.15s; }
  .dia-src:hover { background: var(--soft2); color: var(--fg); }
  .dia-src b { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--fg); opacity: 0.7; }
  .dia-src span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
  .dia-src .dia-fav { margin: 0; }
  .dia-cite { display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; margin-inline: 1px 2px; box-sizing: border-box; border-radius: 8px; background: var(--soft2); color: var(--mute); font-size: 10.5px; font-weight: 600; text-decoration: none; cursor: pointer; vertical-align: 1px; transition: background-color 0.15s, color 0.15s; }
  .dia-cite:hover { background: var(--accent); color: var(--on-accent); }

  /* drop zone: files and tabs dragged onto the sidebar */
  .dia-dropzone { position: absolute; inset: 8px; z-index: 9; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; pointer-events: none;
    border: 1.5px dashed color-mix(in srgb, var(--accent) 60%, transparent); border-radius: 18px; background: color-mix(in srgb, var(--pop) 92%, transparent);
    backdrop-filter: blur(3px); color: var(--accent); font-weight: 550; opacity: 0; transform: scale(0.985); transition: opacity 0.18s, transform 0.25s var(--ease); }
  .dia-dropzone .dia-svg { width: 26px; height: 26px; }
  .dia-dropzone small { color: var(--mute); font-weight: 400; font-size: 12px; }
  .dia-drop .dia-dropzone { opacity: 1; transform: none; }

  /* popup menu (slash skills, @ mentions, + menu) */
  .dia-menu { position: absolute; bottom: calc(100% + 8px); left: 0; right: 0; z-index: 10; max-height: min(300px, 45vh); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 5px; background: var(--pop); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 14px 38px rgba(0, 0, 0, 0.28); animation: dia-in 0.2s var(--ease) both; }
  .dia-menu-sep { font-size: 11px; color: var(--mute); padding: 8px 10px 3px; letter-spacing: 0.02em; }
  .dia-menu-item { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; text-align: start; appearance: none; border: 0; cursor: pointer; background: transparent; padding: 7px 10px; border-radius: 9px; font-size: 13px; }
  .dia-menu-item:hover, .dia-menu-item.dia-active { background: var(--soft); }
  .dia-menu-item > .dia-svg { color: var(--mute); }
  .dia-menu-item img.dia-menu-ico { width: 16px; height: 16px; border-radius: 4px; flex: none; }
  .dia-menu-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-menu-sub { color: var(--mute); font-size: 11.5px; white-space: nowrap; }
  .dia-hmenu { position: absolute; top: 52px; right: 12px; z-index: 11; width: min(290px, calc(100% - 24px)); box-sizing: border-box; padding: 5px; background: var(--pop); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 14px 38px rgba(0, 0, 0, 0.28); animation: dia-in 0.18s var(--ease) both; }
  .dia-menu-choice { appearance: none; flex: 0 0 auto; width: 100%; display: flex; align-items: center; gap: 12px; box-sizing: border-box; padding: 9px 10px; text-align: start; border: 0; border-radius: 10px; color: inherit; background: transparent; cursor: pointer; font: inherit; }
  .dia-menu-choice:hover { background: var(--soft); }
  .dia-menu-choice > .dia-svg { color: var(--mute); }
  .dia-menu-choice-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .dia-menu-choice-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-menu-choice.dia-active { background: var(--soft); }
  .dia-ico-gap { width: 16px; height: 16px; flex: none; }
  .dia-menu-rule { height: 1px; margin: 4px 6px; background: var(--line); }
  .dia-hmenu.dia-mmenu { right: auto; left: 12px; width: min(330px, calc(100% - 24px)); max-height: calc(100% - 70px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .dia-menu-choice-sub { color: var(--mute); font-size: 12px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* today's usage under a cloud model in the model menu */
  .dia-usage { --warn: light-dark(#a85d00, #f2b55a); display: flex; flex-direction: column; gap: 4px; margin-top: 2px; }
  .dia-usage-line { color: var(--mute); font-size: 11.5px; line-height: 1.35; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-usage-line.dia-u-warn { color: var(--warn); }
  .dia-usage-line.dia-u-full { color: var(--danger); white-space: normal; }
  .dia-usage-bar { display: block; height: 3px; border-radius: 3px; background: var(--line); overflow: hidden; }
  .dia-usage-fill { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
  .dia-usage-fill.dia-u-warn { background: var(--warn); }
  .dia-usage-fill.dia-u-full { background: var(--danger); }
  .dia-head .dia-layout.dia-open { background: var(--soft); color: var(--fg); }

  /* history / skills sheet */
  .dia-sheet { position: absolute; inset: 0; z-index: 8; display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: transparent; border-radius: inherit; animation: dia-in 0.25s var(--ease) both; }
  &[data-accent="neutral"] .dia-sheet, &.dia-float .dia-sheet { background: var(--panel); background-attachment: fixed; }
  .dia-sheet-head { display: flex; flex: 0 0 auto; align-items: center; gap: 6px; padding: 12px 10px 6px 18px; font-weight: 600; font-size: 13px; }
  .dia-sheet-head span { flex: 1; }
  /* never let the chat show through a sheet, but crossfade rather than blink: the chat fades out as the sheet fades in, and is
     only made invisible once the fade is over (and visible again at once when the sheet closes) */
  .dia-panel > :is(.dia-head, .dia-log, .dia-foot) { transition: opacity 0.16s ease-out, visibility 0s; }
  .dia-panel.dia-sheeted > :not(.dia-sheet):not(.dia-dropzone):not(.dia-hmenu) { opacity: 0; visibility: hidden; transition: opacity 0.14s ease-out, visibility 0s 0.14s; }
  .dia-sheet-body { flex: 1 1 0%; min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: thin; padding: 4px 12px 14px; display: flex; flex-direction: column; gap: 2px; }
  /* tab & link picker */
  .dia-picker { display: flex; flex-direction: column; padding: 8px 8px 6px; max-height: min(440px, 64vh); overflow: hidden; }
  .dia-pk-top { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex: none; }
  .dia-pk-seg { display: flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--soft2); flex: none; }
  .dia-pk-seg button { appearance: none; border: 0; background: transparent; cursor: pointer; padding: 4px 11px; border-radius: 8px; font-size: 12.5px; color: var(--mute); transition: background-color 0.15s, color 0.15s; }
  .dia-pk-seg button.on { background: var(--pop); color: var(--fg); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18); }
  .dia-picker .dia-search { margin: 0; padding: 5px 10px; flex: 1; min-width: 0; }
  .dia-pk-chips { display: flex; gap: 6px; margin-bottom: 6px; overflow-x: auto; scrollbar-width: none; flex: none; }
  .dia-pk-chips:empty { display: none; }
  .dia-pk-chip { appearance: none; flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px 3px 8px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: inherit; cursor: pointer; font-size: 12px; transition: background-color 0.15s, color 0.15s; }
  .dia-pk-chip .dia-svg { width: 13px; height: 13px; }
  .dia-pk-chip:hover { background: var(--soft); }
  .dia-pk-chip.on { background: color-mix(in srgb, var(--accent) 18%, transparent); border-color: transparent; color: var(--accent); }
  .dia-pk-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .dia-pk-sec { font-size: 11px; color: var(--mute); padding: 8px 8px 3px; letter-spacing: 0.02em; }
  .dia-pk-row { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; appearance: none; border: 0; background: transparent; text-align: start; padding: 6px 8px; border-radius: 10px; cursor: pointer; color: inherit; font: inherit; }
  .dia-pk-row:hover, .dia-pk-row.dia-active { background: var(--soft); }
  .dia-pk-row > .dia-svg { width: 16px; height: 16px; flex: none; color: var(--mute); }
  .dia-pk-fav { width: 18px; height: 18px; border-radius: 4px; flex: none; object-fit: contain; }
  .dia-pk-main { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .dia-pk-title { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-pk-sub { font-size: 11.5px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-pk-check { flex: none; width: 18px; height: 18px; box-sizing: border-box; display: grid; place-items: center; border-radius: 50%; border: 1.6px solid color-mix(in srgb, var(--fg) 30%, transparent); color: transparent; transition: background-color 0.15s, border-color 0.15s, transform 0.15s var(--ease); }
  .dia-pk-check .dia-svg { width: 11px; height: 11px; stroke-width: 2.8; }
  .dia-pk-row:active .dia-pk-check { transform: scale(0.85); }
  .dia-pk-row.dia-on .dia-pk-check { background: var(--accent); border-color: var(--accent); color: var(--on-accent, #fff); }
  .dia-pk-row.dia-loading .dia-pk-check { background: transparent; border-color: color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent); color: transparent; animation: dia-spin 0.8s linear infinite; }
  .dia-pk-empty { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 22px 10px; color: var(--mute); font-size: 12.5px; }
  .dia-pk-foot { display: flex; align-items: center; gap: 4px; margin-top: 6px; padding: 7px 2px 0; border-top: 1px solid var(--line); flex: none; }
  .dia-pk-count { flex: 1; font-size: 12px; color: var(--mute); padding-inline-start: 6px; }
  .dia-pk-btn { appearance: none; border: 0; background: transparent; cursor: pointer; font-size: 12.5px; color: var(--mute); padding: 4px 9px; border-radius: 8px; }
  .dia-pk-btn:hover { background: var(--soft); color: var(--fg); }
  .dia-pk-btn[hidden] { display: none; }
  .dia-pk-done, .dia-pk-done:hover { background: var(--accent); color: var(--on-accent, #fff); padding: 4px 14px; border-radius: 999px; }
  /* a card whose text is still being read */
  .dia-card-thumb { position: relative; }
  .dia-card-loading .dia-card-fav { opacity: 0.3; }
  .dia-card-spin { position: absolute; inset: 0; margin: auto; width: 18px; height: 18px; }
  .dia-card-loading .dia-card-sub { background: linear-gradient(100deg, var(--mute) 32%, var(--fg) 50%, var(--mute) 68%) 100% 0 / 260% 100% no-repeat; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: transparent; animation: dia-shimmer 1.7s linear infinite; }
  .dia-search { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; margin: 2px 12px 8px; padding: 7px 12px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); color: var(--mute); }
  .dia-search input { flex: 1; min-width: 0; border: 0 !important; outline: 0 !important; background: transparent !important; color: var(--fg); font: inherit; padding: 0 !important; }
  .dia-row-item { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 10px; border-radius: 12px; cursor: pointer; }
  .dia-row-item:hover { background: var(--soft); }
  .dia-row-main { flex: 1; min-width: 0; }
  .dia-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-row-sub { font-size: 12px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dia-row-item .dia-icon { opacity: 0; width: 26px; height: 26px; }
  .dia-row-item:hover .dia-icon { opacity: 1; }
  .dia-empty-note { color: var(--mute); text-align: center; padding: 28px 10px; }
  .dia-form { display: flex; flex-direction: column; gap: 8px; padding: 4px 2px 8px; }
  .dia-form label { font-size: 12px; color: var(--mute); }
  .dia-form input, .dia-form textarea { font: inherit; color: inherit; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); outline: 0; resize: vertical; width: 100%; box-sizing: border-box; }
  .dia-form input:focus, .dia-form textarea:focus { border-color: color-mix(in srgb, var(--fg) 30%, transparent); }
  .dia-form textarea { min-height: 100px; }
  .dia-form input[type="checkbox"] { width: 16px; height: 16px; padding: 0; margin: 0; flex: none; accent-color: var(--accent); }
  .dia-form label.dia-check { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; color: var(--fg); line-height: 1.4; }
  .dia-form label.dia-check input { margin-top: 1px; }
  .dia-found { display: flex; flex-wrap: wrap; gap: 6px; }
  .dia-found:empty, .dia-form .dia-note:empty { display: none; }
  .dia-eff { padding: 8px 10px 6px; }
  .dia-eff-top { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
  .dia-eff-val { color: var(--accent); }
  .dia-eff-range { display: block; width: 100%; margin: 0; padding: 0; accent-color: var(--accent); cursor: pointer; }
  .dia-eff-ticks { display: flex; justify-content: space-between; margin-top: 3px; font-size: 11px; color: var(--mute); }
  .dia-eff-hint { margin-top: 6px; min-height: 2.8em; font-size: 12px; line-height: 1.4; color: var(--mute); }
  /* ---- setup guide: soft colour aura, big friendly type, pill buttons, steps that slide in ---- */
  .dia-onb-sheet { isolation: isolate; }
  .dia-onb-sheet .dia-sheet-head { position: relative; z-index: 1; }
  .dia-onb-aura { position: absolute; inset: -22%; z-index: -1; pointer-events: none; opacity: 0.42;
    background:
      radial-gradient(36% 30% at 22% 20%, color-mix(in oklab, var(--tint) 70%, #ff8fb8) 0%, transparent 70%),
      radial-gradient(34% 30% at 82% 32%, color-mix(in oklab, var(--tint) 60%, #ffc27a) 0%, transparent 70%),
      radial-gradient(42% 34% at 50% 88%, color-mix(in oklab, var(--tint) 65%, #7ad7ff) 0%, transparent 70%);
    animation: dia-aura 16s ease-in-out infinite alternate; }
  .dia-onb-steps { display: flex; justify-content: center; gap: 6px; padding: 2px 0 0; position: relative; z-index: 1; }
  .dia-onb-steps i { width: 6px; height: 6px; border-radius: 999px; background: var(--soft2); transition: width 0.35s var(--ease), background-color 0.3s; }
  .dia-onb-steps i.done { background: color-mix(in srgb, var(--accent) 45%, transparent); }
  .dia-onb-steps i.on { width: 22px; background: var(--accent); }
  .dia-onb { gap: 14px; padding: 6px 22px 24px; }
  .dia-onb > :first-child { margin-top: auto; }
  .dia-onb > :last-child { margin-bottom: auto; }
  .dia-onb > * { animation: dia-onb-in 0.4s var(--ease) both; }
  .dia-onb > :nth-child(2) { animation-delay: 40ms; }
  .dia-onb > :nth-child(3) { animation-delay: 80ms; }
  .dia-onb > :nth-child(4) { animation-delay: 120ms; }
  .dia-onb > :nth-child(5) { animation-delay: 160ms; }
  .dia-onb > :nth-child(6) { animation-delay: 200ms; }
  .dia-onb > :nth-child(n+7) { animation-delay: 240ms; }
  .dia-onb[data-dir="back"] { --dx: -16px; }
  .dia-onb-hero { margin: 4px 0 0; text-align: center; text-wrap: balance; font: 780 27px/1.12 ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", system-ui, sans-serif; letter-spacing: -0.03em; }
  .dia-onb-sub { margin: 0 2px; font-size: 13px; line-height: 1.5; color: var(--mute); }
  .dia-onb .dia-onb-sub { margin: 0 auto; max-width: 36ch; text-align: center; font-size: 14px; text-wrap: pretty; }
  .dia-onb-mark { width: 44px; height: 44px; margin: 0 auto 4px; border-radius: 14px; display: grid; place-items: center; color: #fff;
    background: linear-gradient(145deg, color-mix(in oklab, var(--tint) 85%, #ff8fb8), color-mix(in oklab, var(--tint) 80%, #6bc9ff));
    box-shadow: 0 8px 22px color-mix(in srgb, var(--tint) 45%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35);
    width: 76px; height: 76px; border-radius: 24px; animation: dia-onb-in 0.4s var(--ease) both, dia-float 4.4s 0.4s ease-in-out infinite; }
  .dia-onb-mark .dia-svg { width: 38px; height: 38px; stroke-width: 1.4; }
  .dia-onb-cards, .dia-onb-rows { display: grid; gap: 10px; }
  .dia-onb-tile { flex: none; width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-weight: 750; font-size: 16px; color: #fff;
    background: linear-gradient(145deg, hsl(var(--h, 250) 78% 62%), hsl(calc(var(--h, 250) + 36) 80% 54%)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3); }
  .dia-onb-tile.dia-logo { background: color-mix(in srgb, var(--fg) 8%, transparent); color: var(--fg); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fg) 9%, transparent); }
  .dia-onb-tile .dia-logo-svg { width: 22px; height: 22px; }
  .dia-onb-tile.dia-logo .dia-svg { width: 18px; height: 18px; color: var(--mute); }
  .dia-onb > .dia-onb-tile .dia-logo-svg { width: 30px; height: 30px; }
  .dia-onb-tile .dia-svg { width: 18px; height: 18px; }
  .dia-onb > .dia-onb-tile { width: 56px; height: 56px; border-radius: 18px; font-size: 24px; margin: 0 auto 2px; }
  .dia-onb-card { appearance: none; display: flex; align-items: center; gap: 12px; width: 100%; box-sizing: border-box; padding: 12px 14px 12px 12px; text-align: start; border: 1px solid var(--line); border-radius: 18px; background: var(--card); color: inherit; font: inherit; cursor: pointer;
    transition: transform 0.18s var(--ease), background-color 0.15s, border-color 0.15s, box-shadow 0.2s; }
  .dia-onb-card:hover { transform: translateY(-1px); background: var(--soft2); border-color: color-mix(in srgb, var(--accent) 50%, var(--line)); box-shadow: 0 6px 18px color-mix(in srgb, var(--tint) 18%, transparent); }
  .dia-onb-card:active { transform: scale(0.985); }
  .dia-onb-card-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .dia-onb-card b { font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .dia-onb-card em { font-style: normal; font-size: 10.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); }
  .dia-onb-card-text > span { font-size: 12.5px; line-height: 1.4; color: var(--mute); }
  .dia-onb-card > .dia-svg { width: 14px; height: 14px; color: var(--mute); transform: rotate(-90deg); transition: transform 0.18s var(--ease), color 0.15s; }
  .dia-onb-card:hover > .dia-svg { color: var(--fg); transform: rotate(-90deg) translateY(3px); }
  .dia-onb-row { display: flex; align-items: center; gap: 12px; }
  .dia-onb-row .dia-onb-tile { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); box-shadow: none; }
  .dia-onb-row > div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .dia-onb-row b { font-size: 13.5px; font-weight: 650; }
  .dia-onb-row > div > span { font-size: 12.5px; line-height: 1.4; color: var(--mute); }
  .dia-onb kbd { font: 600 12px ui-monospace, Menlo, Consolas, monospace; padding: 1px 7px; border-radius: 7px; background: var(--soft2); border: 1px solid var(--line); border-bottom-width: 2px; }
  .dia-onb-callout { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 16px; background: var(--soft); font-size: 12.5px; line-height: 1.45; color: var(--mute); }
  .dia-onb-callout .dia-onb-tile { width: 32px; height: 32px; border-radius: 10px; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); box-shadow: none; }
  .dia-onb-center { display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .dia-onb-added { text-align: center; }
  .dia-onb-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 6px; }
  .dia-onb-nav:has(> :only-child) { justify-content: center; }
  .dia-onb .dia-btn { border-radius: 999px; padding: 9px 20px; font-size: 13.5px; font-weight: 650; transition: background-color 0.15s, transform 0.12s var(--ease), box-shadow 0.2s, opacity 0.15s; }
  .dia-onb .dia-btn.dia-primary { box-shadow: 0 6px 18px color-mix(in srgb, var(--tint) 40%, transparent); }
  .dia-onb .dia-btn:active { transform: scale(0.96); }
  .dia-onb .dia-btn[disabled] { opacity: 0.45; box-shadow: none; pointer-events: none; }
  .dia-onb-ghost { appearance: none; border: 0; background: transparent; color: var(--mute); font: inherit; font-size: 13px; padding: 8px 12px; border-radius: 999px; cursor: pointer; transition: color 0.15s, background-color 0.15s, transform 0.12s var(--ease); }
  .dia-onb-ghost:hover { color: var(--fg); background: var(--soft); }
  .dia-onb-ghost:active { transform: scale(0.96); }
  .dia-onb-check { width: 64px; height: 64px; margin: 0 auto 2px; border-radius: 50%; display: grid; place-items: center; color: #fff;
    background: linear-gradient(145deg, #4fd99b, #2fbf86); box-shadow: 0 8px 24px rgba(63, 207, 142, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.35);
    animation: dia-onb-in 0.4s var(--ease) both, dia-pop-soft 0.5s 0.1s var(--ease) both; }
  .dia-onb-check .dia-svg { width: 30px; height: 30px; stroke-width: 2; }
  .dia-onb-check .dia-svg path { stroke-dasharray: 20; stroke-dashoffset: 20; animation: dia-draw 0.45s 0.3s var(--ease) forwards; }
  .dia-onb-status { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px; font-size: 12.5px; background: var(--soft); color: var(--mute); transition: background-color 0.2s, color 0.2s; }
  .dia-onb-status i { width: 8px; height: 8px; border-radius: 50%; background: var(--mute); transition: background-color 0.2s, box-shadow 0.2s; }
  .dia-onb-status[data-kind="busy"] i { animation: dia-breathe 1s ease-in-out infinite; }
  .dia-onb-status[data-kind="ok"] { color: var(--fg); }
  .dia-onb-status[data-kind="ok"] i { background: #3fcf8e; box-shadow: 0 0 0 4px rgba(63, 207, 142, 0.25); }
  .dia-onb-status[data-kind="bad"] { color: var(--fg); }
  .dia-onb-status[data-kind="bad"] i { background: var(--danger); box-shadow: 0 0 0 4px color-mix(in srgb, var(--danger) 22%, transparent); }
  .dia-seg { display: flex; flex-wrap: wrap; gap: 6px; }
  .dia-seg .dia-chip.on { background: var(--accent); color: var(--on-accent); }
  .dia-found .dia-chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block; }

  /* ---- polish: small, quick motions (transform and opacity only; all switched off for reduced motion) ---- */
  .dia-sheet { animation: dia-sheet-in 0.26s var(--ease) both; }
  .dia-menu { transform-origin: 50% 100%; animation: dia-menu-up 0.16s var(--ease) both; }
  .dia-hmenu { transform-origin: 100% 0; animation: dia-menu-down 0.16s var(--ease) both; }
  .dia-hmenu.dia-mmenu { transform-origin: 0 0; }
  .dia-menu-item, .dia-menu-choice, .dia-row-item { transition: background-color 0.12s, transform 0.12s var(--ease); }
  .dia-menu-item:active, .dia-menu-choice:active, .dia-row-item:active { transform: scale(0.985); }
  .dia-btn { transition: background-color 0.15s, transform 0.12s var(--ease), opacity 0.15s; }
  .dia-btn:active { transform: scale(0.97); }
  .dia-chip:active { transform: scale(0.96); }
  .dia-ubub { transform-origin: 100% 100%; animation: dia-bubble-in 0.3s var(--ease) both; }
  .dia-addnote { animation: dia-in 0.25s var(--ease) both; }
  .dia-webbtn { transition: background-color 0.2s, color 0.2s, transform 0.12s var(--ease); }
  .dia-webbtn.on .dia-svg { animation: dia-globe 0.55s var(--ease); }
  .dia-modelbtn .dia-svg { transition: transform 0.2s var(--ease); }
  .dia-modelbtn.dia-open .dia-svg { transform: rotate(180deg); }
  .dia-head .dia-layout .dia-svg:last-child { transition: transform 0.2s var(--ease); }
  .dia-head .dia-layout.dia-open .dia-svg:last-child { transform: rotate(180deg); }
  .dia-composer { transition: border-color 0.2s, box-shadow 0.25s; }
  .dia-composer:focus-within { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 14%, transparent), 0 6px 22px color-mix(in srgb, var(--tint) 14%, transparent); }
}

@keyframes dia-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes dia-slide { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: none; } }
@keyframes dia-slide-l { from { opacity: 0; transform: translateX(-18px); } to { opacity: 1; transform: none; } }
@keyframes dia-chunk { from { opacity: 0; } to { opacity: 1; } }
@keyframes dia-breathe { 0%, 100% { opacity: 0.35; transform: scale(0.7); } 50% { opacity: 1; transform: scale(1); } }
@keyframes dia-spin { to { transform: rotate(1turn); } }
@keyframes dia-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes dia-step-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes dia-draw { to { stroke-dashoffset: 0; } }
@keyframes dia-pop { from { transform: scale(0.3); } 60% { transform: scale(1.35); } to { transform: scale(1); } }
@keyframes dia-pill-in { from { opacity: 0; transform: translateY(5px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes dia-fade { from { opacity: 0; } to { opacity: 1; } }
/* just after the sidebar closes: the page area's own background (what Firefox shows until the page has repainted at its new width)
   is see-through for a moment, so the window's space colour shows there rather than a black flash */
#tabbrowser-tabbox.dia-revealing, #tabbrowser-tabbox.dia-revealing :is(#tabbrowser-tabpanels, .browserSidebarContainer, .browserContainer, .browserStack, browser) { background-color: transparent !important; background-image: none !important; }
@keyframes dia-swap { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes dia-pop-card { from { opacity: 0; transform: translateY(4px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes dia-sheet-in { from { opacity: 0; transform: translateY(10px) scale(0.985); } to { opacity: 1; transform: none; } }
@keyframes dia-menu-up { from { opacity: 0; transform: translateY(6px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes dia-menu-down { from { opacity: 0; transform: translateY(-6px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes dia-bubble-in { from { opacity: 0; transform: translateY(6px) scale(0.94); } to { opacity: 1; transform: none; } }
@keyframes dia-globe { from { transform: rotate(-70deg) scale(0.8); } to { transform: none; } }
@keyframes dia-pop-soft { from { transform: scale(0.6); } 60% { transform: scale(1.08); } to { transform: scale(1); } }
@keyframes dia-memx-in { from { opacity: 0; transform: translateY(6px) scale(0.92); } 60% { opacity: 1; transform: translateY(-1px) scale(1.02); } to { opacity: 1; transform: none; } }
@keyframes dia-memx-ripple { from { opacity: 0.75; transform: scale(1); } to { opacity: 0; transform: scale(2.5); } }
@keyframes dia-memx-spark { 0% { opacity: 0; transform: rotate(var(--a)) translateX(5px) scale(0.5); } 25% { opacity: 1; } 100% { opacity: 0; transform: rotate(var(--a)) translateX(18px) scale(1); } }
@keyframes dia-float { 0%, 100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-6px) rotate(2deg); } }
@keyframes dia-aura { from { transform: translate3d(-2%, -1%, 0) rotate(0deg) scale(1); } to { transform: translate3d(3%, 2%, 0) rotate(8deg) scale(1.08); } }
@keyframes dia-onb-in { from { opacity: 0; transform: translateX(var(--dx, 16px)) scale(0.985); } to { opacity: 1; transform: none; } }
/* the chat button inside the URL bar (in Zen, the URL bar sits at the top of the left sidebar).
   Icon: Ionicons "chatbubble-ellipses" (MIT), the glyph Zen ships for its own chat icon.
   It is drawn as a mask filled with Zen's toolbar text colour (white in dark spaces), so it does not depend on
   context-fill working, and it can't pick up any other colour. Hidden until you hover the URL bar. */
#dia-sidebar-urlbar { margin-inline: 1px; }
#dia-sidebar-urlbar:not([dia-on]) { opacity: 0; transition: opacity 0.15s; }
#urlbar:hover #dia-sidebar-urlbar, #urlbar[focused] #dia-sidebar-urlbar, #dia-sidebar-urlbar:hover, #dia-sidebar-urlbar[dia-on] { opacity: 1; }
#dia-sidebar-urlbar .urlbar-icon {
  list-style-image: none !important;
  width: 16px; height: 16px; box-sizing: border-box;
  background-color: var(--toolbar-color, currentColor) !important;
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512' fill='black'%3E%3Cpath d='M 398,81.84 A 227.4,227.4 0 0 0 255.82,32 C 194.9,32 138,55.47 95.46,98.09 54.35,139.33 31.82,193.78 32,251.37 a 215.66,215.66 0 0 0 35.65,118.76 l 0.19,0.27 c 0.28,0.41 0.57,0.82 0.86,1.22 0.29,0.4 0.65,0.92 0.73,1.05 l 0.22,0.4 c 1.13,2 2,4.44 1.23,6.9 l -18.42,66.66 a 29.13,29.13 0 0 0 -1.2,7.63 25.69,25.69 0 0 0 25.57,25.74 29.44,29.44 0 0 0 10.45,-2.29 l 67.49,-24.36 0.85,-0.33 a 14.75,14.75 0 0 1 5.8,-1.15 15.12,15.12 0 0 1 5.37,1 c 1.62,0.63 16.33,6.26 31.85,10.6 12.9,3.6 39.74,9 60.77,9 59.65,0 115.35,-23.1 156.83,-65.06 C 457.36,365.77 480,310.42 480,251.49 a 213.5,213.5 0 0 0 -4.78,-45 C 464.88,157.87 437.46,113.59 398,81.84 Z M 87.48,380 Z M 160,288 a 32,32 0 1 1 32,-32 32,32 0 0 1 -32,32 z m 96,0 a 32,32 0 1 1 32,-32 32,32 0 0 1 -32,32 z m 96,0 a 32,32 0 1 1 32,-32 32,32 0 0 1 -32,32 z'/%3E%3C/svg%3E"); mask-repeat: no-repeat; mask-position: center; mask-size: 16px 16px;
  opacity: 0.9; transition: opacity 0.15s;
}
#dia-sidebar-urlbar:hover .urlbar-icon, #dia-sidebar-urlbar[dia-on] .urlbar-icon { opacity: 1; }
/* while the sidebar is open: a neutral highlight behind the (still white) icon */
#dia-sidebar-urlbar[dia-on] { background-color: color-mix(in srgb, var(--toolbar-color, currentColor) 14%, transparent); border-radius: var(--urlbar-icon-border-radius, 6px); }
#dia-sidebar-urlbar[disabled] .urlbar-icon { opacity: 0.3 !important; }
#dia-sidebar-urlbar[nudge] { animation: dia-nudge 0.35s; }
@keyframes dia-nudge { 20%, 60% { transform: translateX(-2px); } 40%, 80% { transform: translateX(2px); } }
@media (prefers-reduced-motion: reduce) {
  #dia-dock .dia-onb-aura, #dia-dock .dia-onb-mark, #dia-dock .dia-onb-status i { animation: none !important; }
  #dia-dock, #dia-dock * { animation-duration: 1ms !important; animation-delay: 0s !important; transition-duration: 1ms !important; }
  #dia-dock .dia-step.dia-active .dia-step-text, #dia-dock .dia-pill-text, #dia-dock .dia-think.dia-live summary span { animation: none !important; background: none !important; -webkit-text-fill-color: currentColor; color: var(--fg); }
  #dia-dock .dia-memx-label { animation: none !important; background: none !important; -webkit-text-fill-color: currentColor; }
  #dia-dock .dia-memx-ring, #dia-dock .dia-memx-spark { animation: none !important; opacity: 0 !important; }
  #dia-dock .dia-memx-mark .dia-svg path { animation: none !important; stroke-dashoffset: 0 !important; }
}
`;

  // A "page" is a real web page in the tab. A new tab, a blank tab or a browser-internal page isn't one, and the
  // sidebar can't be opened there.
  const tabHasPage = (t) => {
    try { return /^https?$/.test(t?.linkedBrowser?.currentURI?.scheme || "") && !t.hasAttribute?.("zen-empty-tab"); } catch { return false; }
  };
  // AppConstants is the reliable answer; navigator.platform can be spoofed by fingerprinting protection
  const IS_MAC = (() => { try { return ChromeUtils.importESModule("resource://gre/modules/AppConstants.sys.mjs").AppConstants.platform === "macosx"; } catch { return navigator.platform.startsWith("Mac"); } })();
  const HAS_APPLE = IS_MAC; // Apple Intelligence is macOS-only: on Windows and Linux it is never listed, offered or mentioned
  const THIS_DEVICE = IS_MAC ? "this Mac" : "this computer";
  // small, quick motions through the Web Animations API, skipped when the system asks for reduced motion
  const bump = (el, frames, ms = 240) => {
    try { if (el?.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) el.animate(frames, { duration: ms, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }); } catch {}
  };
  const SHORTCUT = IS_MAC ? "⌘E" : "Ctrl+E";
  const isLetterE = (e) => (/^[a-z]$/i.test(e.key || "") ? e.key.toLowerCase() === "e" : e.code === "KeyE");
  const isToggleKey = (e) =>
    isLetterE(e) && !e.altKey && !e.shiftKey &&
    (IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

  window.__diaSidebar?.destroy();
  // Each load of the script in this window gets a number; only the newest copy may act, so a copy
  // that never finished starting up can't open a second sidebar when you press the shortcut.
  const COPY = (window.__diaSidebarCopy = (window.__diaSidebarCopy || 0) + 1);
  const stale = () => window.__diaSidebarCopy !== COPY;
  for (const p of document.querySelectorAll("#dia-dock")) p.remove();

  // ---------- prefs ----------
  const pref = (k, d) => {
    const n = PREF + k, P = Services.prefs;
    try {
      const t = P.getPrefType(n);
      if (t === P.PREF_STRING) return P.getStringPref(n, d) || d;
      if (t === P.PREF_BOOL) return String(P.getBoolPref(n)); // a dropdown with true/false values may be saved as a boolean
      if (t === P.PREF_INT) return String(P.getIntPref(n));
    } catch {}
    return d;
  };
  const setPref = (k, v) => { try { Services.prefs.setStringPref(PREF + k, String(v)); } catch {} };
  // checkboxes in Sine's settings are real booleans
  const bool = (k, d) => {
    const n = PREF + k, P = Services.prefs;
    try {
      const t = P.getPrefType(n);
      if (t === P.PREF_BOOL) return P.getBoolPref(n);
      if (t === P.PREF_STRING) return P.getStringPref(n, "") === "true";
      if (t === P.PREF_INT) return P.getIntPref(n) !== 0;
    } catch {}
    return d;
  };
  // ---------- models ----------
  // Apple Intelligence is built in. It is reached through Apple's own `fm` tool (part of macOS 27) or, when that can't be used,
  // through AFM Server at the address/key in Sine's settings (see "Apple Intelligence: the local server" below). Any number of other
  // OpenAI-compatible models (Ollama, LM Studio, OpenRouter, OpenAI…) can be added from the model menu; they live in
  // the profile folder and you switch between them from the sidebar header.
  const DEFAULT_BASE = "http://127.0.0.1:11435/v1";
  const normBase = (u) => String(u || "").trim().replace(/\/+$/, "").replace(/^(https?:\/\/[^/]+)$/, "$1/v1");
  const FM_BIN = "/usr/bin/fm", FM_PORT = 11436, FM_BASE = `http://127.0.0.1:${FM_PORT}/v1`;
  // "fm" (Apple's own server) or "afm" (AFM Server). Worked out when Apple Intelligence is first used and remembered for next time.
  const appleVia = () => (pref("appleengine", "auto") === "afm" ? "afm" : pref("applevia", "afm") === "fm" ? "fm" : "afm");
  const afmModel = () => ({
    id: "apple", name: "Apple Intelligence", model: "apple.local", builtin: true, small: true, vision: false, via: "afm",
    base: normBase(pref("server", "") || pref("applebase", "") || DEFAULT_BASE),
    key: pref("apikey", "").trim(),
  });
  // macOS 27's on-device model can look at pictures, so screenshots and images go to it
  const fmModel = () => ({ id: "apple", name: "Apple Intelligence", model: "system", builtin: true, small: true, vision: true, via: "fm", base: FM_BASE, key: "" });
  const builtinModel = () => (appleVia() === "fm" ? fmModel() : afmModel());
  const allModels = () => [...(HAS_APPLE ? [builtinModel()] : []), ...store.models().map((m) => ({ ...m, base: normBase(m.base) }))];
  // With no model at all (a new Windows or Linux install) there is a placeholder; sending a message then opens the setup guide.
  const NO_MODEL = { id: "none", name: "Choose a model", model: "", type: "openai", base: "", key: "", noModel: true };
  const defaultModelId = () => (HAS_APPLE ? "apple" : store.models()[0]?.id || "");
  const activeModel = () => {
    const id = pref("activemodel", defaultModelId()), list = allModels();
    return list.find((m) => m.id === id) || list.find((m) => m.id === defaultModelId()) || list[0] || NO_MODEL;
  };
  // "apple" = the small-context prompt layout (one flattened turn, tight caps); "openai" = normal multi-turn chat
  const provider = () => {
    const m = activeModel();
    return m.type === "gemini" ? "gemini" : m.type === "anthropic" ? "anthropic" : m.small ? "apple" : "openai";
  };
  const geminiLabel = (id) => ({ flash: "Newest Flash (fast)", pro: "Newest Pro (smartest)", "flash-lite": "Newest Flash-Lite (cheapest)" })[id] || id;
  const modelSub = (m) => m.builtin ? (m.via === "fm" ? "Built into macOS · on this Mac" : "AFM Server · on this Mac") : m.type === "gemini" ? `${geminiLabel(m.model)} · Google` : `${m.model} · ${hostOf(m.base) || m.base}`;
  const apiKey = () => (activeModel().key || "").trim();
  const baseUrl = () => activeModel().base;
  const model = () => activeModel().model;
  const isNative = () => provider() === "anthropic" || provider() === "gemini"; // has its own web-search tool and reads PDFs natively
  const rawPdf = () => isNative(); // models that read PDF bytes directly
  // servers on this machine or your network: no Origin header (some local servers reject it) and no key needed
  const LOCAL_RE = /^https?:\/\/(localhost(?=[:/]|$)|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/:]+\.local(?=[:/]|$))/i;
  const isLocal = () => provider() === "apple" || LOCAL_RE.test(baseUrl());
  const llmReady = () => isNative() ? !!apiKey() : provider() === "apple" || !!apiKey() || isLocal();
  // Keep page text small for Apple's fixed 4,096-token on-device context window.
  // small on-device model: leave room inside a 4,096-token window; Gemini can take the whole page
  const chunkSize = () => (isNative() ? MAX_CHARS * 2 : provider() === "apple" ? 5600 : 16000);
  // ---------- effort ----------
  // The slider in the sidebar's model menu. Higher effort = fuller answers and more work per answer: thinking for
  // models that support it and, for the small on-device model, a multi-step read of the whole page.
  const effort = () => Math.min(4, Math.max(1, parseInt(pref("effort", "2"), 10) || 2));
  const EFFORT_NAMES = ["Low", "Medium", "High", "Max"];
  const thinkBudget = () => (isNative() ? [0, 1024, 8192, 24576][effort() - 1] : 0);
  const reasoningEffort = () => ["low", "medium", "high", "high"][effort() - 1];
  // ----- Claude: which kind of thinking each model takes (from Anthropic's docs) -----
  // Claude 4.7 and later, including every 5.x model, take only adaptive thinking and answer the old "budget_tokens" form with a 400
  // error. 4.6 takes both, 4.5 and older take only budget_tokens, and the 3.x models (except 3.7) take neither. If a model turns out
  // to differ, the request is retried the other way and what worked is remembered.
  const claudeStyleMemo = new Map();
  function claudeThinkingStyle(id) {
    const s = String(id || "").toLowerCase();
    if (/^claude-3-(?!7)/.test(s)) return "none";
    if (/^claude-3-7/.test(s)) return "budget";
    const m = s.match(/claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2}))?(?!\d)/);
    if (!m) return "adaptive"; // a name that isn't recognised is a newer model
    const major = +m[2], minor = m[3] ? +m[3] : 0;
    return m[1] === "fable" || m[1] === "mythos" || major >= 5 || (major === 4 && minor >= 6) ? "adaptive" : "budget";
  }
  // Claude 4.6 and later take the newer web search tool (it filters what it reads before answering); older models the basic one. If a
  // model refuses the newer one, it is asked again with the basic one and that is remembered.
  const claudeBasicSearch = new Set();
  const claudeFlags = (id, quick) => {
    const lvl = quick ? 1 : effort(); // helper calls (routing, notes, checks) never need to think
    const style = claudeStyleMemo.get(id) || claudeThinkingStyle(id);
    return { style, lvl, display: true, effort: ["low", "medium", "high", "max"][lvl - 1], search: claudeBasicSearch.has(id) || claudeThinkingStyle(id) !== "adaptive" ? "web_search_20250305" : "web_search_20260318" };
  };
  function claudeBody(f, id, req, system) {
    // Prompt caching: the system prompt and the conversation up to (not including) the newest message are marked for caching, so each
    // follow-up only pays in full for the newest message, which is where the page and any search results go.
    const sys = [{ type: "text", text: system, cache_control: { type: "ephemeral" } }];
    if (req.pageBlock) sys.push({ type: "text", text: req.pageBlock, cache_control: { type: "ephemeral" } });
    const messages = req.messages.map((m) => ({ ...m }));
    const prev = messages.length >= 2 ? messages[messages.length - 2] : null;
    if (prev) {
      const blocks = typeof prev.content === "string" ? [{ type: "text", text: prev.content }] : prev.content.map((c) => ({ ...c }));
      const last = blocks.at(-1);
      if (last && (last.type !== "text" || last.text)) { last.cache_control = { type: "ephemeral" }; prev.content = blocks; }
    }
    const think = [0, 1024, 8192, 24576][f.lvl - 1];
    const b = { model: id, max_tokens: 4096, stream: true, system: sys, messages };
    if (f.style === "budget" && think >= 1024) { b.max_tokens += think; b.thinking = { type: "enabled", budget_tokens: think }; }
    if (f.style === "adaptive") {
      b.max_tokens = f.lvl >= 2 ? 16000 : 8192; // thinking counts against max_tokens, so leave room for the answer
      if (f.lvl >= 2) b.thinking = f.display ? { type: "adaptive", display: "summarized" } : { type: "adaptive" };
      if (f.effort) b.output_config = { effort: f.effort };
    }
    if (req.web) b.tools = [{ type: f.search, name: "web_search", max_uses: 4 }];
    return b;
  }
  // a 400 that names a setting we sent: change that one setting and try again (returns null when it isn't such an error)
  function claudeRetry(f, e, id) {
    if (e?.status !== 400) return null;
    const msg = String(e.message || "");
    if (f.search === "web_search_20260318" && /web_search_2026/i.test(msg)) { claudeBasicSearch.add(id); return { ...f, search: "web_search_20250305" }; }
    if (f.display && /display/i.test(msg)) return { ...f, display: false };
    if (f.effort && /effort/i.test(msg)) return { ...f, effort: f.effort === "max" ? "high" : "" };
    if (/thinking|budget_tokens|adaptive/i.test(msg)) {
      const style = f.style === "adaptive" ? (f.lvl >= 2 ? "budget" : "none") : f.style === "budget" ? "adaptive" : null;
      if (!style) return null;
      claudeStyleMemo.set(id, style);
      return { ...f, style };
    }
    return null;
  }
  // OpenAI's GPT-5 and o-series models take reasoning_effort; others refuse it, so a refusal is remembered and not sent again
  const noReasoning = new Set();
  const takesReasoning = () => {
    const m = activeModel();
    if (noReasoning.has(m.model)) return false;
    return !!m.reasoning || (m.type === "openai" && /^https:\/\/api\.openai\.com\//i.test(m.base || "") && /^(gpt-5|o\d)/i.test(m.model || ""));
  };
  // The internet is only ever searched when the globe is on for that message (or @Web). Without it the assistant works from
  // the page that is already loaded and the links on that page, nothing else. (The old Automatic / Only when I ask / Off
  // setting is gone: it is always "manual" now, whatever an older version saved.)
  // "own": the assistant writes the query from the conversation, searches, reads the pages and answers from them (any model).
  // "builtin": Gemini/Claude run their own search tool, which picks its own queries.
  const ownSearch = () => pref("searchmode", "own") !== "builtin";
  // "manual" (default): the internet is only used while the globe is on.
  // "auto" (opt-in): models with their own search tool (Gemini, Claude) may search whenever they judge the web is needed.
  const autoSearch = () => pref("websearch", "manual") === "auto";
  // can the model in use search by itself right now?
  const searchesAlone = () => autoSearch() && isNative() && !searchBroken.has(provider());
  // if Anthropic/Gemini reject their built-in search tool (plan, region, model), we search from the browser instead
  const searchBroken = new Set(); // providers whose built-in search tool was refused (remembered per provider)
  // messages that are clearly about live / outside information search even if the model wouldn't have chosen to
  const ABOUT_PAGE = /\b(this|the|that) (page|article|video|post|site|text|document|paper|thread|email|tab)\b|\bsummari[sz]e\b|\bproofread\b|\btranslate\b/i;
  const WANTS_PAGE_LINKS = /\b(?:search|look through|check|follow|open|read|find|browse)\b.{0,70}\b(?:links?|hyperlinks?)\b|\b(?:links?|hyperlinks?)\b.{0,70}\b(?:embedded|on|in|from|within|inside)\b.{0,40}\b(?:page|site|website|article)\b/i;
  // A private window must leave nothing on disk, so chats are never saved from it (or listed in it), whatever the setting says.
  const IS_PRIVATE = (() => { try { return !!ChromeUtils.importESModule("resource://gre/modules/PrivateBrowsingUtils.sys.mjs").PrivateBrowsingUtils.isWindowPrivate(window); } catch { return false; } })();
  const keepHistory = () => !IS_PRIVATE && bool("history", pref("savehistory", "true") !== "false");
  // Search provider settings. Google and DuckDuckGo need no API key; configured providers are
  // tried as fallbacks when an endpoint is unavailable or rate-limited.
  const searchEngine = () => ["duckduckgo", "google", "brave", "searxng"].includes(pref("searchengine", "google")) ? pref("searchengine", "google") : "google";
  const searchSetup = (eng) => (eng === "brave" ? pref("searchkey", "") : pref("searxurl", "")).trim() || pref("searchsetup", "").trim();
  const STYLES = [
    "", // Low: the base prompt is already brief
    "Give balanced answers: clear and complete without padding (this overrides the instruction to be brief).",
    "Give thorough, well-structured answers with the relevant detail and context (this overrides the instruction to be brief).",
    "Give thorough, well-structured answers with the relevant detail and context (this overrides the instruction to be brief). Work through the question carefully and check your answer against the page and any sources before you reply.",
  ];
  // Apple Intelligence talks like a normal chatbot: friendly flowing paragraphs, no bullet lists, and more detail the higher
  // the effort. (Other models keep the concise, structured style above.)
  const APPLE_SYSTEM =
    "You are a friendly AI assistant living in a sidebar next to the web page the user is viewing. " +
    "Talk the way a good chatbot does in a normal conversation: warm, natural, plain language, in full sentences and short paragraphs, like a knowledgeable friend explaining something. " +
    "Write in flowing paragraphs: do not use bullet points, numbered lists, headings or tables unless the user clearly asks for a list, steps or a table. Bold at most a key term or two. " +
    "ACCURACY COMES FIRST. Base every factual claim on the page, the notes, the attachments or the sources you are given. " +
    "Copy names, numbers, dates, prices and quotes exactly as they appear; never round, convert, combine or guess them. " +
    "Do not add details about the page or its topic from memory, and if you do use general knowledge, say that it is general knowledge and not from the page. " +
    "If the material only partly answers the question, or doesn't answer it, say plainly what is missing instead of filling the gap, then say what you can. " +
    "Start with the answer itself. Say each thing once.";
  // Effort changes how much checking is done, not how much is written: from Medium up the length is the same and fits the question.
  const APPLE_LENGTH = "Make the answer as long as the question needs and no longer: a simple question gets a sentence or two, a bigger one gets a few short paragraphs. Don't pad, repeat yourself or add background nobody asked for.";
  const APPLE_STYLES = [
    "Keep it short: one or two friendly sentences.",
    APPLE_LENGTH,
    APPLE_LENGTH + " First find the parts of the material that answer the question, then build the answer from those parts.",
    APPLE_LENGTH + " First find the parts of the material that answer the question, then build the answer from those parts.",
  ];
  // the built-in prompts ask for bullets; on Apple Intelligence they ask for a friendly summary instead
  const chatty = (s) => s
    .replace(/Summarize this page into concise bullet points\./, "Give me a friendly summary of this page.")
    .replace(/Summarize this video in 5-7 concise bullet points\./, "Give me a friendly summary of this video.")
    .replace(/Answer in a few concise bullet(?:s| points)( with no timestamps)?\./, (m, ts) => "Talk me through them conversationally" + (ts ? ", with no timestamps." : "."))
    .replace(/\b(?:in )?(?:\d+-\d+ |a few )?concise bullet(?:ed)? points?\b/gi, "in a few friendly paragraphs");
  const todayLong = () => new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const todayQuery = () => new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }).replace(",", "").toLowerCase();
  // Which game, as exactly as possible. The address says it best: nytimes.com/crosswords/game/midi is the Midi, whatever the page's
  // menus say about the Mini, and the on-device model has never heard of the Midi (it's newer than the model), so it used to guess
  // the Mini. Each known game comes with a sentence saying what it is and which of its neighbours it isn't, and a search for a hint
  // names the game and the puzzle's day, or it finds hints for another game or another day.
  // at: its address; short: for the empty chat ("Stuck on the Midi?"); q: how a search names it; fix: a neighbour's name in a search
  // query, swapped for this one's ("nyt mini crossword hint" on the Midi)
  const NYT = String.raw`^https?://(?:[\w-]+\.)*nytimes\.com/`;
  const GAME_LIST = [
    { at: "crosswords/game/midi", name: "the NYT Midi crossword", short: "the Midi", q: "nyt midi crossword", fix: [/\bmini\b/gi, "midi"],
      about: "The Midi is the New York Times' mid-sized crossword, usually 9×9 to 11×11 with a theme, in between the Mini (5×5) and the daily crossword (15×15). This is not the Mini." },
    { at: "crosswords/game/mini", name: "the NYT Mini crossword", short: "the Mini", q: "nyt mini crossword", fix: [/\bmidi\b/gi, "mini"],
      about: "The Mini is the New York Times' small crossword, 5×5 (a little bigger on Saturdays). This is not the Midi (9×9 to 11×11) or the daily crossword (15×15)." },
    { at: "crosswords/game/daily", name: "the NYT daily crossword", short: "the crossword", q: "nyt crossword", fix: [/\b(?:mini|midi)\s+/gi, ""],
      about: "This is the New York Times' main daily crossword, 15×15 (21×21 on Sundays), not the Mini (5×5) or the Midi (9×9 to 11×11)." },
    { at: "crosswords/game/(?:variety|bonus)", name: "an NYT variety crossword", short: "the crossword", q: "nyt variety crossword",
      about: "This is one of the New York Times' occasional special crosswords, not the daily crossword, the Mini or the Midi." },
    { at: "athletic/connections-sports-edition", name: "Connections: Sports Edition", short: "Connections", q: "connections sports edition",
      about: "Connections: Sports Edition is The Athletic's sports version of NYT Connections: sort 16 sports words into four groups of four that share something." },
    { at: "games/connections", name: "NYT Connections", short: "Connections", q: "nyt connections", fix: [/\bsports?(?: edition)?\s*/gi, ""],
      about: "Connections: sort 16 words into four groups of four that share something. The groups go from yellow (most straightforward) to purple (trickiest). This is the main game, not Connections: Sports Edition." },
    { at: "games/wordle", name: "Wordle", short: "Wordle", q: "wordle", about: "Wordle: guess the five-letter word in six tries." },
    { at: "games/strands", name: "NYT Strands", short: "Strands", q: "nyt strands",
      about: "Strands: find the theme words hidden in a 6×8 grid of letters. The spangram names the theme and runs from one side of the board to the other." },
    { at: "games/pips", name: "NYT Pips", short: "Pips", q: "nyt pips", about: "Pips: place dominoes on the board so that every coloured region meets its condition." },
    { at: "puzzles/spelling-bee", name: "NYT Spelling Bee", short: "Spelling Bee", q: "nyt spelling bee",
      about: "Spelling Bee: make words of four or more letters from the seven letters. Every word uses the centre letter, letters can repeat, and a pangram uses all seven." },
    { at: "puzzles/letter-boxed", name: "NYT Letter Boxed", short: "Letter Boxed", q: "nyt letter boxed",
      about: "Letter Boxed: make words from the letters around the square until every letter is used. Letters next to each other in a word can't come from the same side, and each word starts with the last letter of the one before." },
    { at: "puzzles/tiles", name: "NYT Tiles", short: "Tiles", q: "nyt tiles", about: "Tiles: a pattern-matching game; clear the board by picking tiles that share a design." },
    { at: "puzzles/sudoku(?:/(easy|medium|hard))?", name: "NYT Sudoku", short: "the Sudoku", q: "nyt sudoku", about: "This is the New York Times' 9×9 sudoku." },
    { at: "linkedin.com/games/queens", name: "LinkedIn Queens", short: "Queens", q: "linkedin queens",
      about: "Queens: place one queen in each row, each column and each coloured region, with no two queens touching, not even diagonally." },
    { at: "linkedin.com/games/tango", name: "LinkedIn Tango", short: "Tango", q: "linkedin tango",
      about: "Tango: fill the grid with suns and moons. Each row and column has as many of one as of the other, never more than two of the same side by side; an = between two cells means they match, an × that they differ." },
    { at: "linkedin.com/games/zip", name: "LinkedIn Zip", short: "Zip", q: "linkedin zip", about: "Zip: draw one path that visits the numbered dots in order and fills every cell." },
    { at: "linkedin.com/games/pinpoint", name: "LinkedIn Pinpoint", short: "Pinpoint", q: "linkedin pinpoint", about: "Pinpoint: guess the category the clue words belong to, from as few clues as possible." },
    { at: "linkedin.com/games/crossclimb", name: "LinkedIn Crossclimb", short: "Crossclimb", q: "linkedin crossclimb",
      about: "Crossclimb: a trivia word ladder. Answer the clues, then put the words in order so each differs from the next by one letter." },
    { at: "linkedin.com/games/mini-?sudoku", name: "LinkedIn Mini Sudoku", short: "the Mini Sudoku", q: "linkedin mini sudoku", about: "This is LinkedIn's 6×6 sudoku." },
    { at: "theguardian.com/crosswords/quick-cryptic", name: "the Guardian quick cryptic crossword", short: "the crossword", q: "guardian quick cryptic", about: "This is a short, gentle cryptic crossword: each clue has a definition and wordplay." },
    { at: "theguardian.com/crosswords/quick", name: "the Guardian quick crossword", short: "the crossword", q: "guardian quick crossword", about: "Its clues are plain definitions, not cryptic ones." },
    { at: "theguardian.com/crosswords/(?:cryptic|prize)", name: "the Guardian cryptic crossword", short: "the crossword", q: "guardian cryptic crossword", about: "This is a cryptic crossword: each clue has a definition and wordplay." },
    { at: "theguardian.com/crosswords/quiptic", name: "the Guardian Quiptic crossword", short: "the crossword", q: "guardian quiptic", about: "The Quiptic is an easier cryptic crossword for beginners: each clue has a definition and wordplay." },
    { at: "theguardian.com/crosswords/everyman", name: "the Observer's Everyman crossword", short: "the crossword", q: "everyman crossword", about: "Everyman is a cryptic crossword: each clue has a definition and wordplay." },
    { at: "theguardian.com/crosswords/speedy", name: "the Observer's Speedy crossword", short: "the crossword", q: "observer speedy crossword", about: "Its clues are plain definitions, not cryptic ones." },
  ].map((g) => ({ ...g, re: new RegExp((/^[a-z]+\.com\//.test(g.at) ? String.raw`^https?://(?:[\w-]+\.)*` + g.at.replace(/\./g, "\\.") : NYT + g.at) + String.raw`(?![\w-])`, "i") }));
  // anywhere else, a name in the address or the title (the Midi before the Mini, and both before "crossword")
  const GAME_NAMES = [["wordle", "Wordle"], ["connections", "Connections"], ["spelling[- ]?bee", "Spelling Bee"], ["strands", "Strands"], ["letter[- ]?boxed", "Letter Boxed"],
    ["the[- ]?midi|midi[- ]?crossword", "the Midi crossword", "the Midi"], ["the[- ]?mini|mini[- ]?crossword", "the Mini crossword", "the Mini"], ["crossword", "a crossword", "the crossword"],
    ["sudoku", "Sudoku"], ["tiles", "Tiles"], ["quordle", "Quordle"], ["nerdle", "Nerdle"], ["worldle", "Worldle"], ["framed", "Framed"], ["pips", "Pips"]]
    .map(([re, name, short]) => ({ re: new RegExp("(?:^|[^a-z])(?:" + re + ")(?:[^a-z]|$)", "i"), name, short: short || name, q: name.replace(/^(?:the|a) /, "").toLowerCase() }));
  const NYT_XWORD = (n) => GAME_LIST.find((g) => g.at === "crosswords/game/" + n);
  const isoDay = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  // { name, short, q, about, size: "9 rows × 9 columns" | "", day: { query, long, today } } or null
  function whichGame(page) {
    const url = String(page?.url || ""), title = String(page?.title || "");
    const m = url.match(/^[^?#]*/)[0];
    let g = GAME_LIST.find((x) => x.re.test(m)), level = "";
    if (g && /sudoku/.test(g.at)) level = (m.match(/sudoku\/(easy|medium|hard)/i) || [])[1] || "";
    // the board's size, read from the squares on screen: on the NYT it also tells the Mini, the Midi and the daily crossword apart
    // when the address doesn't (a puzzle opened over the games page)
    const sz = screenOf(page?.text).match(/^A board of (\d+) rows × (\d+) columns/m);
    const size = sz ? `${sz[1]} rows × ${sz[2]} columns` : "";
    if (!g) {
      let where = "";
      try { const u = new URL(url); where = u.hostname + " " + decodeURIComponent(u.pathname); } catch {}
      g = GAME_NAMES.find((x) => x.re.test(where + " " + title)) || null;
      if (new RegExp(NYT + "crosswords").test(url) && (!g || /crossword/.test(g.q))) {
        const n = sz ? Math.max(+sz[1], +sz[2]) : 0;
        const by = n >= 13 ? NYT_XWORD("daily") : n >= 8 ? NYT_XWORD("midi") : n >= 4 ? NYT_XWORD("mini") : g && /midi/.test(g.q) ? NYT_XWORD("midi") : g && /mini/.test(g.q) ? NYT_XWORD("mini") : null;
        if (by) g = by;
      }
    }
    if (!g) return null;
    // which day's puzzle: an archive puzzle has its date in the address (…/mini/2026/03/14), a Guardian crossword its number
    let day = { query: todayQuery(), long: todayLong(), today: true, iso: isoDay(new Date()) };
    const d = m.match(/\/(20\d\d)[/-](\d\d)[/-](\d\d)(?![\d])/), num = m.match(/theguardian\.com\/crosswords\/[\w-]+\/(\d{3,6})(?![\d])/i);
    if (d) {
      const dt = new Date(+d[1], +d[2] - 1, +d[3]);
      const q = dt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }).replace(",", "").toLowerCase();
      if (q !== todayQuery() && !isNaN(dt)) day = { query: q, long: dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }), today: false, iso: isoDay(dt) };
    } else if (num) day = { query: "no. " + num[1], long: "No. " + num[1], today: false, iso: "" };
    const id = (String(g.at || "").match(/^(?:crosswords\/game|games|puzzles)\/(midi|mini|daily|wordle|connections|strands|spelling-bee|letter-boxed)$/) || [])[1] || "";
    return { id, name: g.name + (level ? ` (${level.toLowerCase()})` : ""), short: g.short, q: g.q + (level ? " " + level.toLowerCase() : ""), about: g.about || "", fix: g.fix || null, size, day };
  }
  // "The user is playing the NYT Midi crossword from March 3, 2026. The Midi is… This one's board is 9 rows × 9 columns."
  function gameLine(page) {
    const g = whichGame(page);
    if (!g) return "The user is playing a puzzle on this page.";
    return `The user is playing ${g.name}${g.day.today ? "" : (/^No\./.test(g.day.long) ? ", " : " from ") + g.day.long} on this page.` +
      (g.about ? " " + g.about : "") + (g.size ? ` This one's board is ${g.size}.` : "");
  }
  // ----- what kind of page this is, and what kind of request -----
  // The small on-device model has a 4,096-token window and reads instructions literally, so it does much better when it's told what
  // it's looking at and given the right part of the page, and when steps that don't fit the job (looking through links, reading a
  // page in parts, fact-checking a draft) are left out.

  // Puzzles. Help with a puzzle comes from its board: the page's links ("Wordle Review", "How to play") share words with any question
  // about it but don't help, and a hint is by design something the page doesn't say, so there's nothing to fact-check it against.
  // Sites that are puzzles, or the puzzle sections of bigger ones:
  const PUZZLE_SITE = /^https?:\/\/(?:[\w-]+\.)*(?:nytimes\.com\/(?:games|crosswords|puzzles)\/|linkedin\.com\/games\/|theguardian\.com\/crosswords|washingtonpost\.com\/games|latimes\.com\/games|usatoday\.com\/games|puzzles\.usatoday\.com|theatlantic\.com\/games|merriam-webster\.com\/games|newyorker\.com\/(?:crossword|puzzles-and-games)|puzzmo\.com|wafflegame\.net|framed\.wtf|squaredle\.app|contexto\.me|semantle\.com|lichess\.org|chess\.com\/(?:puzzles?|daily|play|game|analysis)|play2048\.co|jigsawexplorer\.com|jigsawplanet\.com|setgame\.com|brainbashers\.com|krazydad\.com|conceptispuzzles\.com|travle\.earth|metazooa\.com|costcodle\.com|bandle\.app|foodguessr\.com|timeguessr\.com|geoguessr\.com|chiark\.greenend\.org\.uk\/~sgtatham\/puzzles|qntm\.org\/files\/absurdle)/i;
  // a word in the site's own name that only puzzle sites use (wordleunlimited.org, sudoku.com, minesweeper.online, crosswordlabs.com)
  const PUZZLE_HOST = /^https?:\/\/(?:[\w-]+\.)*[\w-]*(?:wordle|quordle|octordle|dordle|sedecordle|nerdle|worldle|globle|heardle|contexto|semantle|squaredle|sudoku|crossword|minesweeper|nonogram|kakuro|kenken|guessr)[\w-]*\.[a-z.]+(?:[/:?#]|$)/i;
  // words that say "puzzle" in an address or a title: with a board on screen, the page is a puzzle wherever it is
  const PUZZLE_WORD = /\b(?:wordle|quordle|octordle|dordle|nerdle|worldle|globle|heardle|contexto|semantle|squaredle|sudoku|crosswords?|minesweeper|nonograms?|picross|kakuro|kenken|puzzles?|riddles?|connections|strands|spelling ?bee|letter ?boxed|the ?mini|chess|solitaire|mahjongg?|2048|jigsaw|guessr|[a-z]{3,}dle)\b/i;
  // a screen that looks like a board: letters drawn on it, a grid of boxes, or a run of tiles, cells and cards with states
  const boardish = (screen) => /^(?:Letters drawn on the board:|A grid of \d+ one-character boxes|A board of \d+ rows)/m.test(screen) ||
    (screen.match(/^.{1,40} \((?:correct|present|absent|selected|checked|pressed|filled|empty|revealed|flagged|marked|locked|solved)[^)]*\)$|^.{0,60}\b(?:tile|cell|square|card|letter|row \d+|column \d+)\b.{0,60}$/gim) || []).length >= 8;
  const isPuzzleUrl = (url) => PUZZLE_SITE.test(url || "") || PUZZLE_HOST.test(url || "");
  const isPuzzlePage = (p) => {
    if (!p || p.none || p.youtube || p.pdf) return false;
    if (isPuzzleUrl(p.url)) return true;
    const t = String(p.text || "");
    if (/\b(?:Word game board|Letter hive)\b/.test(gameHints(t))) return true; // a board worked out in code: a puzzle anywhere
    const screen = screenOf(t);
    if (!screen) return false;
    if (+((screen.match(/^A grid of (\d+) one-character boxes/m) || [])[1] || 0) >= 16) return true; // a crossword or sudoku grid
    let where = "";
    try { const u = new URL(p.url); where = (u.hostname + " " + decodeURIComponent(u.pathname)).replace(/[-_/.]+/g, " "); } catch {}
    return PUZZLE_WORD.test(where + " " + (p.title || "")) && boardish(screen);
  };
  // email: the message or thread open in a webmail app
  const MAIL_APP = /^https?:\/\/(?:mail\.google\.com|outlook\.(?:live|office|office365)\.com|outlook\.cloud\.microsoft|mail\.proton\.me|mail\.yahoo\.com|mail\.aol\.com|(?:app|www)\.fastmail\.com|app\.hey\.com|app\.tuta\.com|mail\.zoho\.(?:com|eu|in|com\.au)|(?:www\.)?icloud\.com\/(?:#)?mail)\b/i;
  // a discussion: a post and replies from different people (keep in step with THREADS in readPageDom)
  const THREAD_SITE = /^https?:\/\/(?:[\w-]+\.)*(?:reddit\.com|news\.ycombinator\.com|x\.com|twitter\.com|bsky\.app|threads\.(?:net|com)|lobste\.rs|tildes\.net|stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net)\//i;
  // video | puzzle | mail | pdf | gdoc | gsheet | pr | issue | album | recipe | product | job | event | place | notion | terms | thread | code | "" (an ordinary page)
  function pageKind(p) {
    if (!p || p.none) return "";
    if (p.youtube) return "video";
    if (isPuzzlePage(p)) return "puzzle";
    if (MAIL_APP.test(p.url || "")) return "mail";
    if (p.pdf) return "pdf";
    const kinds = dataKinds(p.text);
    if (p.gdoc || GDOC.test(p.url || "")) return /spreadsheets/i.test(p.gdoc || p.url) ? "gsheet" : "gdoc";
    const gh = String(p.url || "").match(GH);
    if (gh && gh[3] === "pull") return "pr";
    if (gh && gh[3] === "issues" && /^\d+$/.test(gh[4] || "")) return "issue";
    for (const k of ["album", "recipe", "product", "job", "event", "place"]) if (kinds.includes(k)) return k;
    if (p.notion || isNotionPage(p.url)) return "notion";
    if (isTerms(p)) return "terms";
    if (THREAD_SITE.test(p.url || "")) return "thread";
    if (/(?:^|\n)```\n/.test(p.text || "")) return "code";
    return "";
  }
  // Writing: "reply to this", "rewrite it more politely", "translate this", "make it shorter". What it writes is new text, so it isn't
  // checked against the page (a draft's "see you at 3pm" isn't on the page, and isn't wrong), and nothing needs looking up first.
  const WRITE_TASK = /^\s*(?:(?:can|could|would|will) you\s+|please\s+|pls\s+|help me\s+|i (?:need|want) (?:you )?to\s+|now\s+|ok(?:ay)?,?\s+|and\s+)?(?:write|draft|compose|reply|respond|rewrite|re-?word|rephrase|paraphrase|shorten|condense|lengthen|polish|tidy up|translate|proofread|fix (?:the |my |any )?(?:grammar|spelling|typos?)|correct (?:the |my )?(?:grammar|spelling)|turn (?:it|this|that) into|make (?:it|this|that) (?:shorter|longer|more|less|sound|friendlier|nicer|clearer|simpler))\b|\breply to (?:this|it|him|her|them)\b|\b(?:a|an) (?:reply|response) to (?:this|the|it|him|her|them)\b/i;
  const isWriting = (m) => !!m && !m.manage && (WRITE_TASK.test(m.label || "") || WRITE_TASK.test(m.content || ""));
  const isExplaining = (m) => !!m && (EXPLAIN_TASK.test(m.label || "") || EXPLAIN_TASK.test(m.content || ""));
  // Explaining and studying: "explain it simply", an analogy, flashcards, "quiz me". The fact-checker would strip the analogy and the
  // examples (they aren't in the page), so it's skipped; figures in the answer are still checked.
  const EXPLAIN_TASK = /\b(?:explain|eli5|like i'?m (?:5|five|a (?:kid|child|beginner))|in (?:plain|simple|layman'?s) (?:english|terms|words|language)|analog(?:y|ies)|metaphor|flash ?cards?|quiz me|teach me|help me understand)\b/i;
  // a request about the whole page (a summary, takeaways, key moments, a translation, a Skill): the page is shortened to cover all of it,
  // not to the passages that share words with the request ("summarize in bullet points" used to pick lines about bullets)
  const wholePageTask = (m) => !!m && (!!m.fromSkill || PAGE_JOB.test(m.content || "") || m.content === DEFAULT_PROMPT || m.content === pref("prompt", DEFAULT_PROMPT));
  // A line for the on-device model on what it's looking at and how to help with it, and on writing tasks, how to hand the text over.
  function appleKindNote(kind, page, m) {
    const notes = {
      puzzle: `${gameLine(page)} Work from the board on the page and from the facts worked out in code, which are certain. When they ask for help or a hint, give one hint that moves them forward (a letter, a position, a theme, or what a word means) without saying the answer unless they ask for it outright, and make it different from any hint you've already given.`,
      mail: "The user is in their email: the page is the message or thread they have open (the inbox list may show around it). When they ask you to reply or to write an email, write just the email in their voice, ready to paste: no subject line unless they ask for one, no placeholders like [Your Name], and leave the sign-off name to them. Keep names, dates, times and figures exactly as the email has them.",
      thread: "This page is a discussion: a post and replies from different people. Say what the post says and what the commenters think: the range of views, what most of them agree on, and where they disagree. Present opinions as the commenters' views, not as facts, and don't put a commenter's words in the original poster's mouth.",
      product: "This is a product page, and its key facts from the site's own data come first. Quote prices, ratings and specs exactly. If asked whether it's worth it or any good, begin with your own view in one sentence (who it's a good buy for, and who should look elsewhere), then back it up with what decides it: the rating and how many reviews it's based on, the specs, what reviewers like and don't like. Don't just list the facts.",
      recipe: "This is a recipe, and its ingredients and steps from the site's own data come first. Copy amounts, times and temperatures exactly. A list is fine for ingredients or steps. Any scaled amounts given below were worked out in code: use them exactly as they are.",
      job: "This is a job posting, and its key facts from the site's own data come first. You don't know the user's background unless they've told you, so if they ask whether they're a fit, say what the posting asks for and ask about their experience rather than guessing.",
      event: "This page is about an event, and its dates, place and tickets from the site's own data come first. Copy dates, times and prices exactly.",
      place: "This page is about a place (a restaurant, shop or venue), and its address, hours and rating from the site's own data come first. Copy them exactly.",
      code: "The page contains code, shown in ``` blocks exactly as it is on the page. Quote code, names and error messages exactly. A short code block in your answer is fine, even though you otherwise write in paragraphs.",
      pdf: "The page is a PDF document. [Page 3] marks where page 3 starts: say which page something is on when it helps.",
      gdoc: "This is the user's document in Google Docs or Slides. Quote it exactly when you point at something in it.",
      gsheet: "This is a spreadsheet: the first row is usually the column names, and cells are separated by |. Don't add figures up yourself: use the result worked out in code if one is given below, and otherwise only quote cells.",
      pr: "This is a pull request on GitHub: its description and discussion, then the files it changes. In the changes, lines starting with + were added and lines starting with - were removed. Say what the code does in plain words and name the files. Only call something a bug if the lines shown make it one.",
      issue: "This is an issue on GitHub: a report and its comments. Keep the reporter's account, the maintainers' answers and other people's guesses apart.",
      terms: "This is fine print (terms, a privacy policy or a contract). In it, \"we\" and \"us\" are the company: call them \"they\" or by name, never \"we\". The clauses below were found in the whole document and are word for word. Say in plain words what they mean for the user: what they give up, what it can cost, how to get out, and anything unusual. Take it topic by topic with a short bold name for each; a list is fine here. Say which topics it says nothing about. Don't give legal advice or say it's fine to sign.",
      album: "This is a page about a music album, and its facts (scores, genres, tracks) come first. Give only scores that are written below, copied exactly with whose they are and what they're out of, and never turn one scale into another. Reviews are their writers' opinions: keep what a critic wrote apart from what readers or users wrote, and say which it is.",
      notion: "This is a page in the user's Notion workspace. Lines starting [Page] or [Link to page] are its subpages and linked pages: their contents are only known if they were opened and appear below. If the answer is probably on one that wasn't opened, say which page to look at.",
    };
    let s = notes[kind] ? "\n\n" + notes[kind] : "";
    const it = kind && kind !== "puzzle" ? whatIsThis(page) : null; // by name, like the games: "It is: Creamy Lemon Pasta."
    if (it?.name && it.kind === kind && !["mail", "thread"].includes(kind)) s += ` It is: ${shortName(it.name, 90)}${it.sub ? (kind === "album" ? " by " : ", ") + it.sub : ""}.`;
    // the finished text alone, ready to paste ("Here's a reply:" had to be deleted every time). Proofreading keeps its list of changes.
    if (isWriting(m) && !/proofread|what you changed|list of|explain/i.test((m.label || "") + " " + (m.content || ""))) s += "\n\nThis is a writing task: reply with only the finished text, ready to paste. No introduction like \"Here's a reply:\" and no notes after it.";
    return s;
  }
  // makes a daily-puzzle query name the game and the day ("wordle hint" -> "wordle hint december 3 2026", "nyt mini crossword hint"
  // on the Midi -> "nyt midi crossword hint december 3 2026", an archive puzzle -> its own date)
  function datedGameQuery(q, page) {
    const g = whichGame(page);
    if (!g || !q) return q;
    let out = q;
    if (g.fix) out = out.replace(g.fix[0], g.fix[1]);
    const qWords = g.q.split(" ");
    if (!qWords.every((w) => new RegExp(w === "nyt" ? "\\bnyt\\b|new york times" : `(?:^|[^a-z])${w}(?:[^a-z]|$)`, "i").test(out)))
      out = g.q + " " + out.split(/\s+/).filter((w) => !qWords.includes(w.toLowerCase())).join(" ");
    const hasDay = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b\d{1,2}\/\d{1,2}\b|#\s?\d{3,6}\b|\bno\.?\s?\d{3,6}\b/i.test(out);
    if (!hasDay) out = out.replace(/\b(?:today'?s?|todays|today)\b/gi, "").replace(/\s+/g, " ").trim() + " " + g.day.query;
    else if (!g.day.today) out = out.replace(new RegExp(todayQuery().replace(/ /g, ",?\\s+"), "i"), g.day.query); // today's date on an archive puzzle
    return out.replace(/\s+/g, " ").trim();
  }
  const systemPrompt = () => {
    const apple = provider() === "apple";
    let s = apple ? APPLE_SYSTEM : SYSTEM;
    const style = (apple ? APPLE_STYLES : STYLES)[effort() - 1];
    if (style) s += "\n\n" + style;
    s += `\n\nToday is ${todayLong()}.`; // daily puzzles, "this week", "is it out yet": the model has no clock of its own
    const lang = pref("language", "").trim();
    if (lang) s += `\n\nAlways reply in ${lang}, whatever language the page or the question is in.`;
    const extra = pref("instructions", "").trim();
    return s + (extra ? "\n\nThe user's standing instructions for how you respond:\n" + extra : "");
  };
  const canSeeFiles = () => !!activeModel().vision; // only models marked "Can read images" get image attachments
  const textOnlyNote = () => `${activeModel().name}${activeModel().via === "afm" ? " through AFM Server" : ""} is text-only; image contents won't be analyzed.`;

  // ---------- DOM helpers ----------
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElementNS(NS, tag);
    Object.assign(el, props);
    el.append(...kids);
    return el;
  };
  const icon = (name) => {
    const s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("viewBox", "0 0 16 16");
    s.setAttribute("class", FILLED.has(name) ? "dia-svg dia-svg-fill" : "dia-svg");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", ICONS[name] || "");
    s.append(p);
    return s;
  };
  // ---------- motion ----------
  // Every animation uses the same curve as the CSS (--ease) and is skipped when the system asks for reduced motion. CSS animations
  // are already cut to nothing by the reduced-motion block in the stylesheet; script-driven ones check motionOK() first.
  const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
  const motionOK = () => { try { return !window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return true; } };
  // a <details> that opens and closes smoothly instead of snapping (the thinking section)
  function setDetails(d, open) {
    const body = d.querySelector(":scope > :not(summary)");
    d._anim?.cancel(); d._anim = null;
    d._want = open;
    if (!body || !motionOK() || !d.isConnected) { d.open = open; d._want = undefined; return; }
    const mt = getComputedStyle(body).marginTop;
    if (open) {
      d.open = true;
      const hh = body.getBoundingClientRect().height;
      d._anim = body.animate([{ height: "0px", opacity: 0, marginTop: "0px", overflow: "hidden" }, { height: hh + "px", opacity: 1, marginTop: mt, overflow: "hidden" }], { duration: 260, easing: EASE });
      d._anim.onfinish = () => { d._anim = null; d._want = undefined; };
    } else {
      const hh = body.getBoundingClientRect().height;
      d._anim = body.animate([{ height: hh + "px", opacity: 1, marginTop: mt, overflow: "hidden" }, { height: "0px", opacity: 0, marginTop: "0px", overflow: "hidden" }], { duration: 200, easing: EASE });
      d._anim.onfinish = () => { d.open = false; d._anim = null; d._want = undefined; };
    }
  }
  function smoothDetails(d) {
    d.querySelector("summary")?.addEventListener("click", (e) => { e.preventDefault(); setDetails(d, !(d._want ?? d.open)); }); // a click mid-animation reverses it
    return d;
  }
  // Makes `el`'s children look like `fresh`'s children while touching as little of the live DOM as possible: nodes that are already
  // right are kept as they are (with their listeners, images, scroll position and any text you've selected), elements of the same kind
  // are patched from the inside, and only what really changed is replaced. Streaming re-renders the answer a few times a second;
  // rebuilding it all each time made favicons blink, restarted every fade and threw away selections.
  const MORPH_INTO = new Set(["P", "UL", "OL", "LI", "BLOCKQUOTE", "STRONG", "EM", "DEL", "A", "DIV", "PRE", "CODE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"]);
  const sameAttrs = (a, b) => {
    if (a.attributes.length !== b.attributes.length) return false;
    for (const at of a.attributes) if (b.getAttribute(at.name) !== at.value) return false;
    return true;
  };
  function morph(el, fresh) {
    const was = [...el.childNodes], now = [...fresh.childNodes];
    for (let i = 0; i < now.length; i++) {
      const a = was[i], b = now[i];
      if (!a) { el.append(b); continue; }
      if (a.nodeType === 3 && b.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; continue; }
      if (a.isEqualNode(b)) continue;
      if (a.nodeType === 1 && b.nodeType === 1 && a.tagName === b.tagName && MORPH_INTO.has(a.tagName) && sameAttrs(a, b)) { morph(a, b); continue; }
      el.replaceChild(b, a);
    }
    for (let i = now.length; i < was.length; i++) was[i].remove();
  }
  // Puts the elements a list should hold into `parent`, reusing the ones whose signature hasn't changed (so their entrance animation
  // doesn't play again and their pictures don't reload). items: [{ key, sig, make }]
  function patchList(parent, items) {
    const old = new Map();
    for (const n of parent.children) if (n._key) old.set(n._key, n);
    const nodes = items.map((it) => {
      const n = old.get(it.key);
      if (n && n._sig === it.sig) return n;
      const m = it.make();
      m._key = it.key; m._sig = it.sig;
      return m;
    });
    nodes.forEach((n, i) => { if (parent.children[i] !== n) parent.insertBefore(n, parent.children[i] || null); });
    while (parent.children.length > nodes.length) parent.lastElementChild.remove();
  }
  // FLIP: run `change`, and if it moved `el` up or down, let `el` glide from where it was instead of jumping
  function glide(el, change, ms = 240) {
    if (!el?.isConnected || !motionOK()) { change(); return; }
    const y0 = el.getBoundingClientRect().top;
    change();
    if (!el.isConnected) return;
    const dy = y0 - el.getBoundingClientRect().top;
    if (Math.abs(dy) >= 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: ms, easing: EASE });
  }
  // favicons that failed once aren't asked for again (each re-render used to request them, fail, and remove them all over again)
  const badIcons = new Set();
  const favImg = (cls, url) => badIcons.has(url) ? null : h("img", { className: cls, src: url, onerror: (e) => { badIcons.add(url); e.target.remove(); } });
  // a short preview of a source when you hover its [1] or its chip under the answer: icon, site, title and a line from it
  let citeCard = null, citeTimer = null;
  function hideCite(now) {
    clearTimeout(citeTimer); citeTimer = null;
    const c = citeCard; citeCard = null;
    if (!c) return;
    if (now || !motionOK()) { c.remove(); return; }
    c.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(3px) scale(0.98)" }], { duration: 120, easing: "ease-in" }).onfinish = () => c.remove();
  }
  function citeHover(el, src) {
    el.addEventListener("mouseenter", () => {
      clearTimeout(citeTimer);
      citeTimer = setTimeout(() => {
        const panel = el.closest(".dia-panel");
        if (!panel || !el.isConnected) return;
        hideCite(true);
        const host = hostOf(src.url);
        const redirect = /vertexaisearch|googleusercontent/.test(host); // Gemini links go through Google; their title is the real domain
        const site = redirect ? src.title || host : host;
        const fav = redirect ? (/^[\w.-]+\.[a-z]{2,}$/i.test(src.title || "") ? "page-icon:https://" + src.title : "") : "page-icon:" + src.url;
        const card = h("div", { className: "dia-citecard", onclick: () => openLink(src.url) },
          h("div", { className: "dia-citecard-site" }, ...(fav ? [h("img", { src: fav, onerror: (e) => e.target.remove() })] : []), h("span", { textContent: site })),
          ...(src.title && !redirect ? [h("div", { className: "dia-citecard-title", textContent: src.title })] : []),
          ...(src.snippet ? [h("div", { className: "dia-citecard-snip", textContent: src.snippet })] : []));
        card.addEventListener("mouseenter", () => clearTimeout(citeTimer));
        card.addEventListener("mouseleave", () => { citeTimer = setTimeout(() => hideCite(), 160); });
        panel.append(card);
        const pr = panel.getBoundingClientRect(), ar = el.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight;
        const left = Math.max(10, Math.min(pr.width - cw - 10, ar.left - pr.left + ar.width / 2 - cw / 2));
        let top = ar.top - pr.top - ch - 8;
        const below = top < 56;
        if (below) top = ar.bottom - pr.top + 8;
        card.style.left = left + "px"; card.style.top = top + "px";
        card.style.transformOrigin = `${ar.left - pr.left + ar.width / 2 - left}px ${below ? "0" : "100%"}`;
        citeCard = card;
      }, 260);
    });
    el.addEventListener("mouseleave", () => { clearTimeout(citeTimer); citeTimer = setTimeout(() => hideCite(), 160); });
    return el;
  }
  const copyText = (t) => {
    try { Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(t); } catch {}
  };
  const timeAgo = (ts) => {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + "m ago";
    const hr = Math.round(m / 60);
    if (hr < 24) return hr + "h ago";
    const d = Math.round(hr / 24);
    return d < 30 ? d + "d ago" : new Date(ts).toLocaleDateString();
  };
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

  const styleEl = h("style", { id: "dia-style", textContent: CSS });
  document.documentElement.append(styleEl);

  // ---------- profile storage: chat history + your own Skills (plain JSON next to prefs.js) ----------
  const store = (() => {
    const file = (n) => PathUtils.join(PathUtils.profileDir, n);
    const FC = "dia-sidebar-chats.json", FS = "dia-sidebar-skills.json", FM = "dia-sidebar-models.json";
    const read = async (n, d) => { try { return (await IOUtils.readJSON(file(n))) || d; } catch { return d; } };
    let skills = [], models = [];
    return {
      skills: () => skills,
      models: () => models,
      async load() { skills = await read(FS, []); const m = await read(FM, []); models = Array.isArray(m) ? m.filter((x) => x && x.id && x.base && x.model) : []; },
      async saveModels(list) {
        models = list;
        try { await IOUtils.writeJSON(file(FM), list); } catch (e) { console.warn("[dia-sidebar] save models", e); }
      },
      chats: () => read(FC, []),
      async upsert(c) {
        // re-read first so two windows saving at once don't clobber each other
        const cur = await read(FC, []);
        const i = cur.findIndex((x) => x.id === c.id);
        if (i >= 0) cur[i] = c; else cur.unshift(c);
        cur.sort((a, b) => b.ts - a.ts);
        cur.length = Math.min(cur.length, 200);
        try { await IOUtils.writeJSON(file(FC), cur); } catch (e) { console.warn("[dia-sidebar] save chat", e); }
      },
      async remove(id) {
        const cur = (await read(FC, [])).filter((x) => x.id !== id);
        try { await IOUtils.writeJSON(file(FC), cur); } catch {}
      },
      async clear() { try { await IOUtils.writeJSON(file(FC), []); } catch {} },
      async saveSkills(list) {
        skills = list;
        try { await IOUtils.writeJSON(file(FS), list); } catch (e) { console.warn("[dia-sidebar] save skills", e); }
      },
    };
  })();
  store.load();
  const skillsFor = (isVid) => [...(isVid ? YT_SKILLS : SKILLS), ...store.skills().map((s) => ({ ...s, custom: true }))];

  // ---------- Memory (off until you turn it on) ----------
  // As in Dia: it remembers the pages you spend time on and what you tell it about yourself, and brings them back when they matter,
  // searching them by itself when a question is about something you saw before, or when you mention @Memory. A page is summed up
  // here from its own description and opening lines, with no model involved. What it learns about you comes only from your own
  // messages (never from an answer), through the model you are already talking to. Everything is in dia-sidebar-memory.json in the
  // profile folder, and goes to a model only along with a message you send. Never in private windows, nor on banks, health sites,
  // email and messages, sign-in and checkout pages, or sites you opt out of (which also forgets what it kept from them).
  const MEM_FILE = "dia-sidebar-memory.json";
  // A page is kept after 15 seconds of your attention (the window in front, and you at the computer). One you spend 2 minutes on or
  // come back to is kept for 30 days, a brief visit for 7.
  const MEM_DAYS = 30, MEM_BRIEF_DAYS = 7, MEM_PAGES = 3000, MEM_FACTS = 300, MEM_DWELL = 15, MEM_ENGAGED = 120;
  const memMatters = (p) => (p.secs || 0) >= MEM_ENGAGED || (p.n || 1) >= 2;
  const memoryOn = () => !IS_PRIVATE && bool("memory", false);
  const memoryPages = () => memoryOn() && bool("memorypages", true);
  // places Memory never keeps, whatever you say: money, health, passwords, dating and adult sites; mail, messages and other private
  // apps (AI chats, cloud drives, calendars); sign-in, account, checkout and payment pages; and search results (the pages you open from
  // them are kept instead)
  const MEM_SENSITIVE_HOST = /(?:^|\.)(?:[\w-]*bank[\w-]*|[\w-]*creditunion[\w-]*|paypal|venmo|cash|wise|revolut|monzo|chase|wellsfargo|citi|capitalone|americanexpress|amex|discover|schwab|fidelity|vanguard|robinhood|etrade|coinbase|kraken|binance|hsbc|barclays|natwest|lloyds|santander|halifax|nationwide|usbank|pnc|ally|sofi|chime|creditkarma|experian|equifax|transunion|turbotax|intuit|irs|hmrc|mint|ynab|mychart|myhealth[\w-]*|patient[\w-]*|healthrecords?|nhs|webmd|mayoclinic|healthline|drugs|medlineplus|zocdoc|teladoc|goodrx|23andme|1password|bitwarden|lastpass|dashlane|keepersecurity|tinder|bumble|hinge|okcupid|grindr|match|onlyfans|pornhub|xvideos|xhamster|whatsapp|messenger|telegram)\.[a-z.]{2,}$/i;
  const MEM_PRIVATE_APP = /^https?:\/\/(?:discord\.com\/channels|app\.slack\.com|[\w-]+\.slack\.com|teams\.(?:microsoft|live)\.com|messages\.google\.com|(?:chat|voice|calendar|contacts|drive|photos|myaccount|gemini)\.google\.com|(?:www\.)?facebook\.com\/messages|(?:www\.)?instagram\.com\/direct|(?:www\.)?(?:x|twitter)\.com\/(?:messages|i\/chat)|(?:www\.)?linkedin\.com\/messaging|chatgpt\.com|chat\.openai\.com|claude\.ai|(?:www\.)?perplexity\.ai|(?:www\.)?icloud\.com|(?:www\.)?dropbox\.com\/home|(?:www\.)?amazon\.[a-z.]+\/(?:gp\/(?:your-account|css|buy)|your-orders|ap\/))/i;
  const MEM_SENSITIVE_PATH = /^https?:\/\/(?:accounts?|login|signin|auth|id|sso|secure|myaccount|billing|checkout|pay|payments?)\.|\/(?:login|log-in|signin|sign-in|signup|sign-up|register|auth|oauth2?|sso|password|reset-password|checkout|cart|basket|payment|payments|billing|wallet|account\/(?:security|password|billing))(?:[/?#.]|$)/i;
  const MEM_SEARCH_PAGE = /^https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/(?:search|webhp)|bing\.com\/search|duckduckgo\.com\/(?:\?|html)|search\.brave\.com\/search|search\.yahoo\.com\/search|ecosia\.org\/search|kagi\.com\/search|startpage\.com\/)/i;
  // a site you opted out of, and its subdomains
  const memSite = (host) => { try { return Services.eTLD.getBaseDomainFromHost(host); } catch { return String(host || "").replace(/^www\./, ""); } };
  const memBlocked = (host, blocked) => !!host && blocked.some((b) => host === b || host.endsWith("." + b));
  function memWorthy(url, blocked = []) {
    if (!/^https?:\/\//i.test(url || "") || LOCAL_RE.test(url)) return false;
    const host = hostOf(url);
    if (!host || /^[\d.]+$|^\[/.test(host)) return false;
    return !(MEM_SENSITIVE_HOST.test(host) || MAIL_APP.test(url) || MEM_PRIVATE_APP.test(url) || MEM_SENSITIVE_PATH.test(url) || MEM_SEARCH_PAGE.test(url) || memBlocked(host, blocked));
  }
  // one page, one entry: no #hash and no tracking tags, and a YouTube video by its id (the time it was paused at doesn't matter)
  const memKey = (u) => {
    try {
      const v = ytId(u);
      if (v) return "https://www.youtube.com/watch?v=" + v;
      const x = new URL(u);
      x.hash = "";
      for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|fbclid$|gclid$|mc_|ref$|ref_src$|si$|feature$|pp$|_ga$)/i.test(k)) x.searchParams.delete(k);
      return x.href;
    } catch { return String(u || "").split("#")[0]; }
  };
  const memory = (() => {
    const file = () => PathUtils.join(PathUtils.profileDir, MEM_FILE);
    const tidy = (o) => {
      o = o && typeof o === "object" ? o : {};
      const now = Date.now();
      return {
        v: 1,
        facts: (Array.isArray(o.facts) ? o.facts : []).filter((f) => f && f.id && f.text).slice(-MEM_FACTS),
        // a page you spent a while on or came back to is kept for 30 days; one brief visit for a week
        pages: (Array.isArray(o.pages) ? o.pages : []).filter((p) => p && p.url && (p.last || p.ts || 0) >= now - (memMatters(p) ? MEM_DAYS : MEM_BRIEF_DAYS) * 864e5).slice(0, MEM_PAGES),
        blocked: (Array.isArray(o.blocked) ? o.blocked : []).filter((b) => typeof b === "string" && b),
      };
    };
    const read = async () => { try { return tidy(await IOUtils.readJSON(file())); } catch { return tidy(null); } };
    let chain = Promise.resolve();
    // every change reads the file again first, so two windows saving at once don't undo each other
    const change = (fn) => {
      const run = chain.then(async () => {
        const d = await read();
        const out = fn(d);
        try { await IOUtils.writeJSON(file(), tidy(d), { tmpPath: file() + ".tmp" }); } catch (e) { console.warn("[dia-sidebar] save memory", e); }
        return out;
      });
      chain = run.catch(() => {});
      return run;
    };
    return { read, change };
  })();

  // ---------- Usage: what the sidebar has sent each cloud model today (shown in the model menu) ----------
  // An API key can't ask how much of its quota is left: Gemini sends no rate-limit headers and Google has no API for it. So the sidebar
  // counts the requests it sends and the tokens each reply reports, per model and key (only a fingerprint of the key is kept). A Gemini
  // day ends at midnight Pacific time, when Google's daily limits reset; other providers use your own midnight. A limit is shown only
  // once the provider has stated it: Google's quota errors say "limit: N" for the quota that ran out, and "limit: 0" for a model the
  // key's plan doesn't include. Apple Intelligence and servers on your own computer or network aren't counted. In dia-sidebar-usage.json.
  const USAGE_FILE = "dia-sidebar-usage.json", PACIFIC = "America/Los_Angeles";
  const GEMINI_USAGE_URL = "https://aistudio.google.com/rate-limit?timeRange=last-28-days"; // Google's own figures, other apps included
  const dayOf = (type) => new Intl.DateTimeFormat("en-CA", { timeZone: type === "gemini" ? PACIFIC : undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  // how long until Google's daily limits reset (midnight Pacific time)
  const untilPacificMidnight = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: PACIFIC, hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return 864e5 - ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000;
  };
  const fnv = (s) => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193); return (x >>> 0).toString(16); };
  // the quota a request counts against: the provider, the key (for an OpenAI-compatible server, its address and key), and the model
  const usageScope = (m) => `${m.type || "openai"}:${fnv(m.type === "gemini" || m.type === "anthropic" ? String(m.key || "").trim() : `${normBase(m.base)} ${String(m.key || "").trim()}`)}`;
  const usageCounted = (m) => !!m && !m.builtin && !m.noModel && !LOCAL_RE.test(m.base || "");
  const exactModel = (m) => String(m.model || "").trim().replace(/^models\//, "");
  const usage = (() => {
    const file = () => PathUtils.join(PathUtils.profileDir, USAGE_FILE);
    const tidy = (o) => {
      o = o && typeof o === "object" ? o : {};
      const models = {}, limits = {};
      // only today's counts are kept; "no quota for this model" is forgotten after a week, or as soon as the model answers
      for (const [k, u] of Object.entries(o.models || {})) if (u && u.day === dayOf(k.split(":")[0])) models[k] = u;
      for (const [k, l] of Object.entries(o.limits || {})) {
        if (!l || typeof l !== "object") continue;
        const keep = { ...l };
        if (!(keep.zero > Date.now() - 7 * 864e5)) delete keep.zero;
        if (keep.zero || keep.rpd > 0) limits[k] = keep;
      }
      return { v: 1, models, limits };
    };
    let cache = tidy(null), chain = Promise.resolve();
    const read = async () => { try { cache = tidy(await IOUtils.readJSON(file())); } catch { cache = tidy(cache); } return cache; };
    // every change reads the file again first, so two windows counting at once don't undo each other
    const change = (fn) => {
      chain = chain.then(async () => {
        const d = await read();
        fn(d);
        cache = tidy(d);
        await IOUtils.writeJSON(file(), cache, { tmpPath: file() + ".tmp" });
      }).catch((e) => console.warn("[dia-sidebar] save usage", e));
    };
    const today = (d, k, type) => (d.models[k] ||= { day: dayOf(type), req: 0, in: 0, out: 0, via: [] });
    return {
      now: () => tidy(cache), // without reading the file again: other windows' requests show up after read()
      read,
      // one request the provider accepted, with the tokens its reply reported
      add(m, modelId, tok) {
        if (!usageCounted(m) || !modelId) return;
        const k = `${usageScope(m)}:${modelId}`;
        change((d) => {
          const u = today(d, k, m.type);
          u.req++; u.in += tok.in || 0; u.out += tok.out || 0;
          if (!u.via.includes(m.id)) u.via.push(m.id);
          if (d.limits[k]) delete d.limits[k].zero; // it answered, so the key has quota for it after all (billing turned on, say)
        });
      },
      // a quota error from Google: the limits it states. Today's requests reached the daily limit, whatever else used this key.
      limit(m, modelId, q) {
        if (!usageCounted(m) || !modelId || !q) return;
        const k = `${usageScope(m)}:${modelId}`;
        change((d) => {
          const l = (d.limits[k] ||= {});
          if (q.zero) { l.zero = Date.now(); l.free = !!q.free; }
          if (q.rpd > 0) { l.rpd = q.rpd; const u = today(d, k, m.type); u.req = Math.max(u.req, q.rpd); }
        });
      },
    };
  })();
  usage.read();
  const memNorm =(s) => String(s || "").toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  const memSame = (a, b) => {
    const x = new Set(memNorm(a).split(" ")), y = new Set(memNorm(b).split(" "));
    let n = 0;
    for (const w of x) if (y.has(w)) n++;
    return n / Math.max(x.size, y.size, 1) >= 0.8;
  };
  // never kept, even when asked: passwords, PINs, card and account numbers
  const MEM_SECRET = /\b(?:passwords?|passcodes?|pin(?: code| number)?|ssn|social security|card number|cvv|cvc|iban|sort code|account number|routing number)\b|\b(?:\d[ -]?){12,}\b/i;
  const memCap = (t) => (/^i\b/.test(t) ? "I" + t.slice(1) : t.charAt(0).toUpperCase() + t.slice(1));
  // adds facts that aren't there yet; one that updates an earlier fact replaces it. Returns what changed (for Undo).
  function memAdd(d, list, from) {
    const saved = [];
    for (const x of list) {
      const text = memCap(String(x.text || "").replace(/\s+/g, " ").trim().replace(/[.;,]+$/, ""));
      if (text.length < 3) continue;
      const old = x.replaces ? d.facts.find((f) => f.id === x.replaces) : null;
      if (old) {
        if (memSame(old.text, text)) continue;
        saved.push({ id: old.id, text, before: old.text });
        old.text = text; old.ts = Date.now();
        continue;
      }
      if (d.facts.some((f) => memSame(f.text, text))) continue;
      const f = { id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, ts: Date.now(), from };
      d.facts.push(f);
      saved.push({ id: f.id, text });
    }
    return saved;
  }
  // the facts a "forget …" means: the best matches, sharing a word with what was said
  function memMatch(facts, q) {
    const terms = [...new Set(ftokens(q))];
    if (!terms.length || !facts.length) return [];
    const sc = bm25Scores(facts.map((f) => f.text), terms, q), best = Math.max(0, ...sc);
    return best > 0 ? facts.filter((f, i) => sc[i] >= best * 0.6) : [];
  }
  // the facts for the model: all of them when they fit, else those about the question and then the newest. { text, list }
  function memFactsFor(d, q, room) {
    const facts = d.facts;
    if (!facts.length) return { text: "", list: [] };
    let list = facts;
    if (facts.reduce((a, f) => a + f.text.length + 3, 0) > room) {
      const sc = bm25Scores(facts.map((f) => f.text), [...new Set(ftokens(q))], q), keep = [];
      let len = 0;
      for (const x of facts.map((f, i) => ({ f, i, s: sc[i] })).sort((a, b) => b.s - a.s || b.i - a.i)) {
        if (len + x.f.text.length + 3 > room) continue;
        keep.push(x); len += x.f.text.length + 3;
      }
      list = keep.sort((a, b) => a.i - b.i).map((x) => x.f);
    }
    return { text: list.map((f) => "- " + f.text).join("\n"), list };
  }
  // which of the facts sent with a question the answer actually drew on: their telling words (vegetarian, Leeds, Python) are in it
  const MEM_PLAIN = new Set("like love loves prefer prefers use uses using have work works working live lives always never usually really much very things thing stuff good make made want need know name called about also just".split(" "));
  const memStem = (w) => w.replace(/(?:ies|es|s|ing|ed)$/, "");
  function memFactsUsed(list, ask, answer) {
    const said = new Set([...ftokens(answer), ...ftokens(ask)].map(memStem));
    return list.filter((f) => ftokens(f.text).filter((w) => w.length >= 4 && !MEM_PLAIN.has(w)).some((w) => said.has(memStem(w))));
  }
  // "yesterday", "this morning", "last week", "3 days ago", "on Monday": the stretch of time a question about your browsing means
  function memWhen(q) {
    const s = String(q || "").toLowerCase(), now = new Date(), D = 864e5;
    const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (/\b(?:today|this (?:morning|afternoon|evening)|tonight)\b/.test(s)) return { from: day0, to: Infinity, name: "today" };
    if (/\blast night\b/.test(s)) return { from: day0 - D + 17 * 36e5, to: day0 + 6 * 36e5, name: "last night" };
    if (/\byesterday\b/.test(s)) return { from: day0 - D, to: day0, name: "yesterday" };
    let m = s.match(/\b(\d{1,2}|two|three|four|five|six|a few|a couple of) days? ago\b/);
    if (m) {
      const n = { two: 2, three: 3, four: 4, five: 5, six: 6, "a few": 3, "a couple of": 2 }[m[1]] || +m[1];
      return { from: day0 - (n + 1) * D, to: day0 - (n - 1) * D, name: m[0] };
    }
    m = s.match(/\b(?:on |last )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (m) {
      const back = (now.getDay() - ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].indexOf(m[1]) + 7) % 7 || (/^last/.test(m[0]) ? 7 : 0);
      return { from: day0 - back * D, to: day0 - (back - 1) * D, name: "on " + m[1][0].toUpperCase() + m[1].slice(1) };
    }
    if (/\b(?:this|last|past) week\b|\bfew days\b|\bthe other day\b|\brecently\b/.test(s)) return { from: day0 - 7 * D, to: Infinity, name: "in the last week" };
    if (/\b(?:this|last|past) month\b|\bfew weeks\b/.test(s)) return { from: day0 - 31 * D, to: Infinity, name: "in the last month" };
    return null;
  }
  // a question about something you saw before: Memory is searched for it without being asked
  const MEM_PAST = /\b(?:i|we)\s+(?:(?:was|were)\s+(?:reading|looking at|watching|on)|read|saw|watched|viewed|visited|looked at|came across|found|opened|bookmarked|checked out|browsed|had (?:open|opened|read|seen|looked at))\b|\b(?:that|the|this|some)\s+(?:article|page|site|website|video|post|recipe|product|paper|thread|link|tab|story|review|listing|blog|doc|document)\s+(?:i|we)\b|\b(?:yesterday|last (?:night|week|month)|the other day|(?:a (?:few|couple of)|\d+) days ago|earlier (?:today|this week))\b.{0,60}\b(?:read|saw|seen|watched|looked|visited|browsed|found|opened|page|article|site|video|recipe|product)\b|\b(?:my|the) (?:browsing|history|memory)\b|\bwhere did i (?:see|read|find)\b|\bwhat (?:did|have) i (?:been )?(?:read|reading|watch|watching|look|looking|brows|visit|search)/i;
  const MEM_QSTOP = new Set("read reading saw seen watched watching looked looking visited visit browsed browsing found opened again remember recall remind yesterday today tonight earlier week month night ago days day before recently article page site website video post tab story thing something called name named back where when memory history".split(" "));
  // the pages that fit a question, best first; with only a time to go on ("what did I read yesterday?"), the newest from then
  function memSearch(d, q, n) {
    const when = memWhen(q);
    const pages = d.pages.filter((p) => !when || ((p.last || p.ts) >= when.from && (p.ts || p.last) < when.to));
    const terms = [...new Set(ftokens(q))].filter((w) => !MEM_QSTOP.has(w));
    if (!terms.length) return { when, pages: when ? pages.slice(0, n) : [] };
    const sc = bm25Scores(pages.map((p) => `${p.title}\n${p.site || ""} ${hostOf(p.url)}\n${p.summary || ""}`), terms, q);
    // between pages that match as well, the one you spent longer on or came back to comes first
    const weight = (p) => 1 + Math.min(0.3, Math.log10(1 + (p.secs || 0) / 60) * 0.15 + ((p.n || 1) - 1) * 0.05);
    return { when, pages: pages.map((p, i) => ({ p, s: sc[i] * weight(p) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.p.last - a.p.last).slice(0, n).map((x) => x.p) };
  }
  // pages with nothing worth remembering: a site's front page, feeds, listings and search, sign-in walls, error and robot-check pages
  const MEM_LISTING = /^https?:\/\/[^/]+\/?(?:[?#].*)?$|\/(?:feed|home|explore|trending|for-?you|following|notifications|search|results|tags?|categor(?:y|ies)|topics?|archive|page\/\d+|r\/[^/]+\/?$)(?:[/?#]|$)|[?&]page=\d/i;
  const MEM_ERROR_TITLE = /^(?:\d{3}\b|error\b)|\b(?:page not found|not found|access denied|forbidden|just a moment|attention required|are you a robot|verify you are human|captcha|sign in|log ?in|sign up|subscribe to continue|page unavailable|something went wrong)\b/i;
  const memThin = (url, title, summary, text) => !ytId(url) && (MEM_LISTING.test(url) || MEM_ERROR_TITLE.test(title || "") || !String(title || "").trim() || (String(summary || "").length < 40 && String(text || "").length < 200));
  const memDay = (ts) => {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d = new Date(ts), diff = Math.round((t0 - new Date(ts).setHours(0, 0, 0, 0)) / 864e5);
    return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
  };
  const memClock = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const memPagesBlock = (found, cap) => {
    const head = `=== FROM THE USER'S MEMORY: PAGES THEY SPENT TIME ON${found.when ? " " + found.when.name.toUpperCase() : ""} (best matches first) ===\n`;
    if (!found.pages.length) return head + "Nothing in the user's memory matches this. Say so plainly instead of guessing.";
    return head + found.pages.map((p) => `- ${memDay(p.last)}, ${memClock(p.last)} · ${p.site || hostOf(p.url)} · “${p.title}”${p.summary ? ": " + (p.summary.length > cap ? p.summary.slice(0, cap).replace(/\s+\S*$/, "") + "…" : p.summary) : ""} (${p.url})`).join("\n") +
      "\nThese are pages the user visited before, kept by Memory (only their title and a short description, not the whole page). Use them for a question about something they read, watched or looked at earlier, and link a page as [its title](its address) when you name it. If none of them is what the user means, say you couldn't find it in their memory.";
  };
  // "remember that…", "forget…", "what do you remember about me?": done in code, so they work the same with every model
  function memCommand(text) {
    const t = String(text || "").trim().replace(/\s+/g, " ");
    if (!t || t.length > 420) return null;
    if (/^(?:what|which things?) (?:do|did) you (?:remember|know|have (?:saved|stored|in (?:your )?memory)) about me\??$|^what(?:'s| is) in (?:your|my) memory\??$|^show (?:me )?(?:my|your) memor(?:y|ies)\.?$/i.test(t)) return { kind: "list" };
    let m = t.match(/^(?:(?:please|pls|hey|ok|okay)[, ]+)?(?:can you |could you |would you )?(?:please )?(?:remember|keep in mind|don'?t forget|memori[sz]e|save (?:this )?to (?:your |my )?memory|add (?:this )?to (?:your |my )?memory)(?: that|:|,)?\s+(.{3,400}?)[.!]*$/i);
    if (m && !/\?$/.test(t) && !/^(?:to |when |what |where |who |how |why |if |whether |the (?:page|article|link|site|video|post) |this (?:page|article|link|site|video|post)\b)/i.test(m[1])) return { kind: "remember", text: m[1] };
    m = t.match(/^(?:(?:please|pls|ok|okay)[, ]+)?(?:can you |could you )?(?:please )?forget (?:that |about |what i (?:said|told you) about |everything (?:you know )?about )?(.{2,300}?)[.!]*$/i);
    if (m && !/\?$/.test(t)) {
      if (/^(?:it all|all|everything|all of (?:it|that)|everything you know(?: about me)?|about me|me)$/i.test(m[1])) return { kind: "forgetall" };
      if (!/^(?:it|that|this|them|about it|it then)$/i.test(m[1])) return { kind: "forget", text: m[1] }; // "forget it" means never mind
    }
    return null;
  }
  // Worth asking the model about: you said something lasting about yourself (who you are, where you live, your work, the people and
  // pets in your life, diet, what you use, what you like, plans, how you like answers). "Summarise this for my boss" or "I want a
  // shorter version" isn't, and the model is never asked about them.
  const MEM_ABOUT_ME = new RegExp([
    String.raw`\b(?:i'?m|i am) (?:a|an) [a-z]`, // I'm a nurse, I'm an engineer
    String.raw`\b(?:i'?m|i am) (?:from|based in|living in|vegetarian|vegan|pescatarian|gluten[- ]free|lactose[- ]intolerant|allergic to|left[- ]handed|colou?r[- ]?blind|retired|studying|learning|training for|married|single|a parent|expecting)\b`,
    String.raw`\bi (?:live|work|study|teach|moved|grew up|was born|speak|use|own|drive|run|play|cook|follow|support|don'?t eat|can'?t eat|never eat|only eat|always|usually|prefer|love|hate|enjoy|have (?:a|an|two|three|\d) )\b`,
    String.raw`\bi (?:really )?(?:like|dislike)\b(?! (?:it|this|that|the (?:page|article|video|answer))\b)`,
    String.raw`\bmy (?:name|job|work|role|company|team|employer|school|university|degree|major|wife|husband|partner|girlfriend|boyfriend|son|daughter|kids?|children|baby|mum|mom|dad|parents?|brother|sister|family|dog|cat|pets?|car|bike|phone|laptop|computer|mac|setup|city|town|home|flat|apartment|house|diet|allergy|budget|goal|favou?rite|birthday|hobby|band|garden|trip|wedding)\b`,
    String.raw`\b(?:call me|my pronouns|i go by)\b`,
    String.raw`\b(?:always|never|please) (?:answer|reply|write|respond|explain|use|give me)\b`,
  ].join("|"), "i");
  // what the model suggests is still checked here: nothing passing (today, right now, this page), no feelings of the moment, no tasks,
  // nothing vague, and nothing sensitive (health conditions, money, beliefs) even if the model let it through
  const MEM_PASSING = /\b(?:today|tonight|right now|at the moment|currently (?:reading|looking|watching|on)|this (?:page|article|video|site|tab|post|email|answer|chat)|the (?:page|article|video|site|tab) i|just now|this week|tomorrow|yesterday)\b|\bi(?:'m| am) (?:tired|bored|hungry|sad|happy|confused|stuck|sick|busy|stressed|annoyed|curious|wondering|looking|trying|reading|watching|asking|thinking)\b|\b(?:want to|wants to|need to|needs to|trying to|looking for|would like|wondering|asking about|interested in this)\b/i;
  const MEM_TOUCHY = /\b(?:diagnos\w*|depress\w*|anxiety|adhd|autis\w*|bipolar|cancer|diabet\w*|hiv|pregnan\w*|miscarr\w*|medicat\w*|prescri\w*|therap(?:y|ies)|disorder|disease|surgery|salary|income|debt|loan|mortgage|credit score|bankrupt\w*|religio\w*|christian|muslim|jewish|hindu|buddhist|atheist|democrat|republican|conservative|liberal|labour|tory|gay|lesbian|bisexual|transgender|queer|sexual\w*|immigration status|criminal record|arrest\w*)\b/i;
  const memJunk = (t) => { const w = memNorm(t).split(" ").filter(Boolean); return w.length < 2 || w.length > 22 || /\?$/.test(t) || /\b(?:it|this|that|them)$/i.test(t) || MEM_PASSING.test(t) || MEM_TOUCHY.test(t) || MEM_SECRET.test(t); };
  const LEARN_SYSTEM =
    "You decide what a browser assistant should remember about its user for good. Remembering too much is worse than remembering too little. You are given what is already remembered and one message the user just wrote. " +
    "Keep a fact only if it is clearly about the user themselves, is stated plainly (not guessed), will still be true months from now, and would change how future answers are written: " +
    "their name, where they live, their job or studies, a long-running project, the people and pets in their life (by role), a diet or allergy, the devices and main tools they use, strong lasting tastes, a dated plan, or how they want answers written. " +
    "Never keep: what they are asking for or looking at right now, anything about the page or a topic, one-off tasks, moods, opinions about a page, trivia, guesses, or anything sensitive (health conditions, money, passwords or account details, religion, politics, sexuality). " +
    "Write at most two facts, each one short line in the user's own voice starting with \"- \", like \"- I'm vegetarian\" or \"- I work as a nurse in Leeds\". If a fact changes one that is already remembered, start it with that one's number, like \"- [3] I live in Paris now\". " +
    "Never repeat a fact that is already remembered. When in doubt, leave it out. If nothing is worth keeping, which is the usual case, reply with exactly NONE.";

  // ---------- Office files (.docx/.pptx/.xlsx are zips of XML) ----------
  async function unzipEntries(buf, want) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("not a zip file");
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const out = {};
    for (let i = 0; i < n && dv.getUint32(p, true) === 0x02014b50; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      if (!want(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const raw = u8.subarray(start, start + csize);
      out[name] = method === 0 ? raw
        : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    }
    return out;
  }
  const xmlText = (u8) => new TextDecoder().decode(u8);
  const unEntity = (s) => s.replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  async function officeText(buf, name) {
    const ext = name.toLowerCase().split(".").pop();
    const files = await unzipEntries(buf, (n) => /^(word\/document\.xml|ppt\/slides\/slide\d+\.xml|xl\/sharedStrings\.xml|xl\/workbook\.xml|xl\/worksheets\/sheet\d+\.xml)$/.test(n));
    if (ext === "docx") {
      const x = files["word/document.xml"];
      return x ? unEntity(xmlText(x).replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<[^>]+>/g, "")).trim() : "";
    }
    const byNum = (a, b) => parseInt(a.match(/\d+/g).pop(), 10) - parseInt(b.match(/\d+/g).pop(), 10);
    if (ext === "pptx") {
      return Object.keys(files).filter((n) => /slides\/slide/.test(n)).sort(byNum).map((n, i) =>
        `--- Slide ${i + 1} ---\n` + unEntity(xmlText(files[n]).replace(/<\/a:p>/g, "\n").replace(/<[^>]+>/g, "")).replace(/\n{2,}/g, "\n").trim()).join("\n\n");
    }
    if (ext === "xlsx") {
      const parse = (u8) => new DOMParser().parseFromString(xmlText(u8), "application/xml");
      const shared = files["xl/sharedStrings.xml"]
        ? [...parse(files["xl/sharedStrings.xml"]).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent).join(""))
        : [];
      const names = files["xl/workbook.xml"] ? [...parse(files["xl/workbook.xml"]).getElementsByTagName("sheet")].map((s) => s.getAttribute("name")) : [];
      let out = "";
      for (const [i, n] of Object.keys(files).filter((k) => /worksheets\/sheet/.test(k)).sort(byNum).entries()) {
        out += `--- Sheet: ${names[i] || i + 1} ---\n`;
        let rows = 0;
        for (const row of parse(files[n]).getElementsByTagName("row")) {
          if (++rows > 3000) { out += "…\n"; break; }
          out += [...row.getElementsByTagName("c")].map((c) => {
            const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0]?.textContent ?? "";
            return t === "s" ? shared[+v] ?? "" : t === "inlineStr" ? c.textContent : v;
          }).join("\t") + "\n";
        }
        out += "\n";
        if (out.length > PAGE_MAX) break;
      }
      return out.trim();
    }
    return "";
  }

  // ---------- page text ----------
  // Collects the links on a page WITH their meaning: anchor text, the sentence/row around the link, the heading it sits
  // under, and whether it is a reference, an outbound link, an in-site link or just navigation. Nothing is skipped just
  // because it is outside <main>, so listing pages (search results, forums, link roundups) work too.
  // IMPORTANT: this function is also stringified into a frame script, so it must not use anything outside itself.
  function extractPageLinks(doc) {
    try {
      const loc = doc.location;
      const base = loc?.href || "";
      const pageNoHash = base.replace(/#.*$/, "").replace(/\/$/, "");
      const pageHost = (loc?.hostname || "").replace(/^www\./, "");
      const main = doc.querySelector("article, main, [role=main], #mw-content-text, #content, .post, .entry-content");
      const NAV = "nav, footer, aside, [role=navigation], [role=contentinfo], [role=complementary], .navbox, .toc, #toc, .mw-editsection, .navbar, .menu, .breadcrumb, .breadcrumbs, .pagination, .sidebar";
      const REFS = ".references, .reflist, #references, .footnotes, .endnotes, .bibliography, .citation, cite, .sources, #sources, [id^=cite_note]";
      const NOISE_TEXT = /^(skip to (main )?content|sign ?in|log ?in|sign ?up|register|subscribe|share|tweet|pin it|email|print|save|reply|permalink|report|flag|hide|menu|home|top|back to top|cookies?|accept( all)?|reject( all)?|manage|privacy( policy)?|terms( of (use|service))?|contact( us)?|about( us)?|advertis\w*|more|next|previous|prev|older|newer|[«»‹›…×x])$/i;
      const NOISE_URL = /^https?:\/\/(?:[^/]+\.)?(?:facebook\.com\/(?:sharer|share|dialog)|(?:twitter|x)\.com\/(?:intent|share)|linkedin\.com\/(?:shareArticle|sharing)|pinterest\.com\/pin\/create|reddit\.com\/submit|api\.whatsapp\.com\/send|wa\.me|t\.me\/share)/i;
      const TRACK = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref_src|ref_url|cmpid|spm|yclid|_hsenc|_hsmi)$/i;
      const found = new Map();
      let order = 0, scanned = 0, section = "";
      for (const el of doc.querySelectorAll("h1, h2, h3, a[href]")) {
        if (++scanned > 5000) break;
        if (el.localName !== "a") {
          const t = (el.textContent || "").replace(/\s+/g, " ").trim();
          if (t) section = t.slice(0, 60);
          continue;
        }
        const raw = el.getAttribute("href") || "";
        if (!raw || raw[0] === "#" || /^(javascript|mailto|tel|data|blob|about|file|sms):/i.test(raw)) continue;
        let u;
        try { u = new URL(raw, base); } catch { continue; }
        if (!/^https?:$/.test(u.protocol)) continue;
        // see through the redirect wrappers sites put around outbound links
        const hn = u.hostname.replace(/^www\./, "");
        let inner = "";
        if (/^google\.[a-z.]+$/.test(hn) && u.pathname === "/url") inner = u.searchParams.get("q") || u.searchParams.get("url") || "";
        else if (/^l?m?\.facebook\.com$/.test(hn) && u.pathname.startsWith("/l.php")) inner = u.searchParams.get("u") || "";
        else if (hn === "duckduckgo.com" && u.pathname.startsWith("/l/")) inner = u.searchParams.get("uddg") || "";
        else if (hn === "out.reddit.com") inner = u.searchParams.get("url") || "";
        if (/^https?:\/\//i.test(inner)) { try { u = new URL(inner); } catch {} }
        for (const k of [...u.searchParams.keys()]) if (TRACK.test(k)) u.searchParams.delete(k);
        u.hash = "";
        const href = u.href;
        if (href.replace(/\/$/, "") === pageNoHash || NOISE_URL.test(href)) continue;

        const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
        let title = text || (el.getAttribute("aria-label") || el.getAttribute("title") || el.querySelector("img[alt]")?.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
        if (!title) {
          try { title = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_+]+/g, " ").trim(); } catch {}
          if (title.length < 3) title = u.hostname.replace(/^www\./, "");
        }
        title = title.slice(0, 120);
        if (title.length < 2 || NOISE_TEXT.test(title)) continue;

        const prev = found.get(href);
        if (prev) { prev.n++; if (prev.title.length < 8 && title.length > prev.title.length) prev.title = title; continue; }
        const inRefs = !!el.closest(REFS);
        const inMain = !!(main && main.contains(el));
        const navish = !inRefs && !!(el.closest(NAV) || (!main && el.closest("header, [role=banner]")));
        const external = u.hostname.replace(/^www\./, "") !== pageHost;
        const kind = inRefs ? "ref" : navish ? "nav" : external ? "out" : "in";
        const score = (kind === "ref" ? 2 : kind === "out" ? 1.5 : kind === "in" ? 1 : -1) + (inMain ? 1.5 : 0) + Math.min(title.length, 60) / 20;
        found.set(href, { title, url: href, kind, section, n: 1, order: order++, score, el, text });
      }
      // keep the 120 most useful links, then restore page order so "the third link" means what it looks like
      const picked = [...found.values()].sort((a, b) => b.score - a.score).slice(0, 120).sort((a, b) => a.order - b.order);
      return picked.map((l) => {
        let ctx = "";
        try {
          const block = l.el.closest("li, tr, article, p, dd, blockquote, figcaption, td, div") || l.el.parentElement;
          const bt = (block?.textContent || "").replace(/\s+/g, " ").trim();
          const at = l.text || l.title;
          const i = at ? bt.indexOf(at) : -1;
          ctx = i >= 0 ? (bt.length <= 260 ? bt : bt.slice(Math.max(0, i - 110), Math.min(bt.length, i + at.length + 110))) : bt.length <= 260 ? bt : "";
          if (ctx === l.title) ctx = "";
        } catch {}
        return { title: l.title, url: l.url, kind: l.kind, section: l.section, ctx, n: l.n };
      });
    } catch (e) { return []; }
  }
  // The page as the model gets it: what is on screen (labels and states of interactive elements, such as a game board's
  // tiles, keys and cards) followed by the page's text. Web games keep their state in attributes (aria-label="1st letter, C,
  // correct", data-state="absent"), not in text, so without the first part a hint for Wordle or Connections is impossible.
  // The text uses innerText, never textContent: textContent also returns <script> and <style> bodies, which used to fill a
  // game page's whole budget with JavaScript.
  // IMPORTANT: this function is also stringified into a frame script, so it must not use anything outside itself.
  function readPageDom(doc) {
    const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const shown = (el) => { try { return !el.getClientRects || el.getClientRects().length > 0; } catch { return true; } };
    const body = doc.body;
    if (!body) return "";
    // Some games are built inside shadow DOM (web components), which ordinary queries can't see into. Find those roots once
    // (privileged code can open closed ones too) so the board inside them is read like any other.
    const shadowRoots = [];
    try {
      let n = 0;
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (++n > 6000) return;
          const sr = el.openOrClosedShadowRoot || el.shadowRoot;
          if (sr) { shadowRoots.push(sr); walk(sr); }
        }
      };
      walk(doc);
    } catch {}
    const deepAll = (sel) => { const out = [...doc.querySelectorAll(sel)]; for (const r of shadowRoots) out.push(...r.querySelectorAll(sel)); return out; };
    // 1) the text
    // A discussion (a post and its replies) or a feed of posts is read whole: it used to stop at the first <article>, which on X is the
    // first post of the thread and on some forums the post without its replies. (Keep this list in step with THREAD_SITE.)
    const host = String((doc.location && doc.location.hostname) || "").replace(/^www\./, "");
    const THREADS = /(?:^|\.)(?:reddit\.com|news\.ycombinator\.com|x\.com|twitter\.com|bsky\.app|threads\.(?:net|com)|lobste\.rs|tildes\.net|stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net)$/i;
    const articles = [...doc.querySelectorAll("article")].filter((a) => !(a.parentElement && a.parentElement.closest("article")));
    const sizes = articles.map((a) => String(a.textContent || "").length), total = sizes.reduce((a, b) => a + b, 0);
    const feed = articles.length > 1 && Math.max(...sizes) < total * 0.6; // several posts of similar size, not one article and its teasers
    const root = ((THREADS.test(host) || feed) ? doc.querySelector("main, [role=main]") : doc.querySelector("article, main, [role=main], #mw-content-text, #content")) || body;
    const skip = "nav, footer, aside, header, form, .navbox, .reflist, .references, .toc, #toc, .mw-editsection";
    const parts = [], BLOCKS = "h1,h2,h3,h4,p,li,blockquote,pre,tr,dt,dd", onPitchfork = /(?:^|\.)pitchfork\.com$/.test(host);
    let readers = 0;
    // Also read: table rows (a Wikipedia infobox, a spec sheet, standings: they weren't read at all), definition lists (spec sheets),
    // h4 headings, and code, which keeps its line breaks (it used to be squashed onto one line).
    // Notion: every block is a <div data-block-id>, with no <p> or <li>, so the page is read block by block, in order, with its kind
    const notionBody = /(?:^|\.)notion\.(?:so|com|site)$/.test(host) ? doc.querySelector(".notion-page-content") : null;
    if (notionBody) {
      const head = doc.querySelector(".notion-frame h1, .notion-page-controls + div h1, h1[placeholder]");
      if (head && clean(head.textContent)) parts.push(clean(head.textContent));
      for (const b of notionBody.querySelectorAll("[data-block-id]")) {
        const cls = String(b.className || "");
        let depth = 0;
        for (let p = b.parentElement; p && p !== notionBody; p = p.parentElement) if (p.hasAttribute && p.hasAttribute("data-block-id")) depth++;
        const ind = "  ".repeat(depth);
        if (/notion-table-block/.test(cls)) {
          for (const tr of b.querySelectorAll("tr")) { const cells = [...tr.children].map((c) => clean(c.textContent)); if (cells.some(Boolean)) parts.push(cells.join(" | ")); }
          continue;
        }
        if (b.parentElement && b.parentElement.closest(".notion-table-block")) continue;
        const leaf = [...b.querySelectorAll("[data-content-editable-leaf], [contenteditable]")].find((x) => x.closest("[data-block-id]") === b);
        let t = leaf ? clean(leaf.innerText || leaf.textContent) : "";
        if (/notion-(?:page|alias)-block/.test(cls)) { t = clean(b.innerText || b.textContent); if (t) parts.push(ind + "[Page] " + t); continue; }
        if (/notion-code-block/.test(cls) && leaf) { parts.push("```\n" + String(leaf.innerText || leaf.textContent || "").trim().slice(0, 6000) + "\n```"); continue; }
        if (!t) continue;
        const box = b.querySelector("input[type=checkbox], [role=checkbox]");
        const done = box && (box.checked || box.hasAttribute("checked") || box.getAttribute("aria-checked") === "true");
        parts.push(/notion-header-block/.test(cls) ? "# " + t : /notion-sub_sub_header-block/.test(cls) ? "### " + t : /notion-sub_header-block/.test(cls) ? "## " + t
          : /notion-bulleted_list-block/.test(cls) ? ind + "- " + t : /notion-numbered_list-block/.test(cls) ? ind + "1. " + t
          : /notion-to_do-block/.test(cls) ? ind + (done ? "[x] " : "[ ] ") + t : /notion-toggle-block/.test(cls) ? ind + "▸ " + t
          : /notion-quote-block/.test(cls) ? ind + "> " + t : ind + t);
      }
    }
    for (const el of (notionBody ? [] : root.querySelectorAll("h1,h2,h3,h4,p,li,blockquote,pre,tr,dt,dd,.commtext,.toptext,[role=row],.review_body,.albumReviewText,.userReviewText"))) {
      if (el.closest(skip)) continue;
      const tag = el.localName;
      if (tag === "li" && el.querySelector(".tracklist_num")) continue; // Rate Your Music's track list ("1360" for track 1, 360): the page's own data has it
      if (onPitchfork && el.closest('[class*="ReviewListWrapper"]')) { // readers' reviews sit under the critic's: kept apart, each with its score, without the buttons and badges around it
        if (tag !== "li" || !/ReviewItem-/.test(String(el.className))) continue;
        const g = (s) => clean(el.querySelector(s) ? el.querySelector(s).textContent : ""), said = g('[class*="ClampContent"]'), gave = g('[class*="CircularRatingNumber"]');
        if (said.length > 8 && ++readers <= 12) parts.push(`${readers === 1 ? "READERS' REVIEWS (by members of the public, not by Pitchfork's critic)\n" : ""}A reader${gave ? ` who gave it ${gave} out of 10` : ""}: ${said.slice(0, 600)}`);
        continue;
      }
      if (onPitchfork && el.closest('[data-testid="ListenerScore"], [class*="ReviewListTitle"], [class*="ListenerScoreWrapper"]')) continue; // (the readers' score is in the page's own data)
      if (tag === "p" && el.closest(".commtext, .toptext")) continue; // read with its whole comment below
      if (el.parentElement && el.parentElement.closest(".review_body, .albumReviewText, .userReviewText")) continue; // read with its whole review below
      if (tag === "pre") {
        const code = String(el.textContent || "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");
        if (code.length > 1) parts.push("```\n" + code.slice(0, 6000) + "\n```");
        continue;
      }
      let t;
      const divRow = tag !== "tr" && el.getAttribute("role") === "row";
      if (!divRow && tag !== "tr" && /^(?:p|li|dt|dd|h[1-4])$/.test(tag) && el.closest("[role=row]") && !el.closest("tr")) continue; // read with its row
      if (tag === "tr" || divRow) {
        if (!divRow && el.querySelector("p, li, pre, table, h1, h2, h3")) continue; // its cells' own paragraphs are read on their own
        const cells = (divRow ? [...el.querySelectorAll("[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]")] : [...el.children].filter((c) => c.localName === "td" || c.localName === "th")).map((c) => clean(c.textContent).replace(/\[\d+\]/g, "").trim());
        const full = cells.filter(Boolean);
        if (full.length < 2 || full.some((c) => c.length > 300)) continue; // one cell, or long cells: a layout table, not data
        t = full.join(" | ");
      } else if (el.matches(".review_body, .albumReviewText, .userReviewText")) { // a review, with who wrote it and what they gave it
        const row = el.closest(".review, .albumReviewRow, .userReviewBlock, .userReviewRow"), g = (s) => clean(row && row.querySelector(s) ? row.querySelector(s).textContent : "");
        const im = row && row.querySelector(".review_rating img[alt]"), who = g(".review_user, .publication, .userReviewName"), rate = clean(im ? im.getAttribute("alt") : "") || g(".albumReviewRating, .rating");
        t = (who || rate ? `Review${who ? " by " + who : ""}${rate ? " (" + rate + ")" : ""}: ` : "") + clean(el.textContent);
      } else if (el.matches(".commtext, .toptext")) { // Hacker News: a comment's first paragraph isn't in a <p>; say who wrote it
        const row = el.closest("tr"), who = clean(row && row.querySelector(".hnuser") ? row.querySelector(".hnuser").textContent : "");
        t = (who ? who + ": " : "") + clean([...el.childNodes].map((n) => n.textContent).join(" "));
      } else if (/^(?:li|dt|dd|blockquote)$/.test(tag) && el.querySelector(BLOCKS)) { // a list item with paragraphs or a list inside: those are read on their own, so only its own words here (they used to come twice)
        const own = [], w = doc.createTreeWalker(el, 4);
        while (w.nextNode()) { const p = w.currentNode.parentElement; if (p && p.closest(BLOCKS) === el && !/^(?:script|style|noscript)$/.test(p.localName)) own.push(w.currentNode.data); }
        t = clean(own.join("")).replace(/\[\d+\]/g, "").trim();
      } else t = clean(el.textContent).replace(/\[\d+\]/g, "").trim();
      if (t.length > 1) parts.push(t);
    }
    // a file shown in a code viewer that keeps it in a read-only text box (GitHub's file view)
    for (const ta of doc.querySelectorAll("textarea[readonly]")) {
      const v = String(ta.value || "");
      if (v.length > 200 && shown(ta)) parts.push("```\n" + v.replace(/\r\n?/g, "\n").slice(0, 20000) + "\n```");
    }
    const inner = (el) => String((el && el.innerText) || "").replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    let text = parts.join("\n");
    if (text.length < 200) { const t = inner(root); if (t.length > text.length) text = t; }
    if (text.length < 200 && root !== body) { const t = inner(body); if (t.length > text.length) text = t; }
    if (text.length < 200 && shadowRoots.length) { // text that lives inside web components
      const t = shadowRoots.map((r) => [...r.children].filter((c) => !/^(?:script|style|template)$/i.test(c.localName)).map((c) => inner(c) || clean(c.textContent)).join("\n")).join("\n").trim();
      if (t.length > text.length) text = (text ? text + "\n" : "") + t;
    }
    // 2) what is on screen
    const NOISE = /^(?:close|menu|open menu|settings|help|share|search|back|home|more|log ?in|sign ?in|sign ?up|subscribe|account|profile|notifications?|dismiss|ok|got it|accept( all)?|reject( all)?|cookie.*|advertisement|skip to .*)$/i;
    const CHROME = "nav, footer, header, [role=navigation], [role=banner], [role=contentinfo], [role=dialog][aria-modal=true] [aria-label*=cookie i]";
    const lines = [], seen = new Set(), svgLetters = [];
    let budget = 3500, strong = 0, scanned = 0;
    const push = (s, isStrong) => {
      s = clean(s).slice(0, 160);
      if (s.length < 2 || seen.has(s) || s.length + 1 > budget) return;
      seen.add(s); lines.push(s); budget -= s.length + 1;
      if (isStrong) strong++;
    };
    const STATE_SEL = "[aria-label], [data-state], [evaluation], [aria-pressed], [aria-checked], [aria-selected], input, textarea, select, svg text";
    const sameKind = (el) => [...(el.parentElement?.children || [])].filter((c) => c.localName === el.localName);
    for (const el of deepAll(STATE_SEL)) {
      if (++scanned > 4000 || budget < 40) break;
      if (el.closest(CHROME) || !shown(el)) continue;
      const tag = (el.localName || "").toLowerCase();
      const own = clean(el.textContent).slice(0, 60);
      if (tag === "text") { // letters drawn in SVG (Spelling Bee's hive, crossword cells)
        if (own && own.length <= 30) svgLetters.push(own + (el.closest("[class*=center i]") ? " (centre)" : ""));
        continue;
      }
      if (tag === "input" || tag === "textarea" || tag === "select") {
        const type = (el.getAttribute("type") || "").toLowerCase();
        if (/^(password|hidden|submit|button|image|file)$/.test(type)) continue;
        const name = clean(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || type || tag);
        const val = type === "checkbox" || type === "radio" ? (el.checked ? "checked" : "") : clean(el.value).slice(0, 120);
        if (val) push(`${name}: ${val}`, true);
        continue;
      }
      const label = clean(el.getAttribute("aria-label"));
      const lc = label.toLowerCase();
      const ds = clean(el.getAttribute("data-state") || el.getAttribute("evaluation"));
      // a game tile that only carries its colour (no label): say where it is, so the board can be rebuilt
      if (!label && /^(?:correct|present|absent)$/i.test(ds) && tag !== "button") {
        const letter = (own || el.getAttribute("letter") || "").trim();
        if (/^[a-z]$/i.test(letter)) {
          const row = el.parentElement, rows = row ? sameKind(row) : [];
          push(`Row ${Math.max(1, rows.indexOf(row) + 1)}, tile ${sameKind(el).indexOf(el) + 1}: ${letter.toUpperCase()} (${ds.toLowerCase()})`, true);
          continue;
        }
      }
      if (/^(?:empty|none|default|idle|tbd|blank)$/i.test(ds) || /,\s*empty$/i.test(label)) continue; // an unused tile says nothing
      const states = [];
      if (ds && !lc.includes(ds.toLowerCase())) states.push(ds);
      const structured = /,/.test(label); // "1st letter, C, correct": the label itself is the state
      for (const a of ["aria-pressed", "aria-checked", "aria-selected"]) if (el.getAttribute(a) === "true") states.push(a.slice(5));
      if (!states.length && !structured) {
        // a label that only repeats the visible text ("add q" on the Q key), or a plain control, adds nothing
        if (!label || NOISE.test(label) || (own && (lc === own.toLowerCase() || lc.includes(own.toLowerCase())))) continue;
        if (!own) continue; // an icon button's name, not information
      }
      const name = label ? (own && !lc.includes(own.toLowerCase()) ? `${label}: ${own}` : label) : own || clean(el.getAttribute("role")) || tag;
      push(name + (states.length ? ` (${states.join(", ")})` : ""), states.length > 0 || structured);
    }
    if (svgLetters.length) push("Letters drawn on the board: " + svgLetters.slice(0, 60).join(" "), true);
    // a grid of one-letter boxes: a crossword or a sudoku (a sign-in code has six at most)
    try {
      const boxes = deepAll('input[maxlength="1"]').filter((el) => shown(el));
      if (boxes.length >= 16) push(`A grid of ${boxes.length} one-character boxes (${boxes.filter((b) => clean(b.value)).length} filled)`, true);
    } catch {}
    // a board of squares drawn in SVG (the NYT crosswords): its size, from where the squares sit, tells a 5×5 Mini from a 9×9 Midi or
    // a 15×15 daily crossword. Only equal squares laid out in rows and columns count (black squares included), never a chart.
    try {
      for (const svg of deepAll("svg")) {
        const rects = [...svg.querySelectorAll("rect")];
        if (rects.length < 16 || rects.length > 1200 || svg.closest(CHROME) || !shown(svg)) continue;
        const num = (r, a) => Math.round(parseFloat(r.getAttribute(a)) || 0);
        const bySize = new Map();
        for (const r of rects) { const k = num(r, "width") + "x" + num(r, "height"); bySize.set(k, (bySize.get(k) || 0) + 1); }
        const [k, n] = [...bySize].sort((a, b) => b[1] - a[1])[0];
        const [w, hgt] = k.split("x").map(Number);
        if (n < 16 || w <= 0 || Math.abs(w - hgt) > 1) continue;
        const cells = rects.filter((r) => num(r, "width") + "x" + num(r, "height") === k);
        const cols = new Set(cells.map((r) => num(r, "x"))).size, rows = new Set(cells.map((r) => num(r, "y"))).size;
        if (cols >= 3 && rows >= 3 && cols <= 30 && rows <= 30 && n <= rows * cols && n >= rows * cols * 0.7) { push(`A board of ${rows} rows × ${cols} columns of squares`, true); break; }
      }
    } catch {}
    // 3) the page's own data: the schema.org facts that shops, recipe sites, job boards and news sites embed for search engines. Exact,
    // and a few lines long, where the page itself may run to thousands of words (a recipe after a life story) or scatter them.
    const data = [], kinds = [];
    try {
      const items = [];
      const take = (o) => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) { o.forEach(take); return; } if (o["@graph"]) take(o["@graph"]); items.push(o); };
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) { try { take(JSON.parse(s.textContent)); } catch {} }
      const S = (v) => v == null ? "" : typeof v === "string" || typeof v === "number" ? clean(String(v).replace(/<[^>]+>/g, " ")) : Array.isArray(v) ? v.map(S).filter(Boolean).join(", ") : clean(v.name || v.text || v["@value"] || "");
      const types = (o) => [].concat(o["@type"] || []).map(String);
      const dur = (v) => { const m = String(v || "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i); return m && (m[1] || m[2] || m[3]) ? [m[1] && m[1] + " d", m[2] && m[2] + " h", m[3] && m[3] + " min"].filter(Boolean).join(" ") : ""; };
      const day = (v) => String(v || "").slice(0, 16).replace("T", " ");
      const moment = (v) => { const m = String(v || "").match(/T\d\d:\d\d(?::\d\d(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)$/); return day(v) + (m ? " UTC" + (m[1] === "Z" ? "" : m[1].replace(/^(...)(\d\d)$/, "$1:$2")) : ""); };
      const rating = (r) => r && r.ratingValue ? `${S(r.ratingValue)} out of ${S(r.bestRating) || 5}` + (r.reviewCount || r.ratingCount ? ` (${S(r.reviewCount || r.ratingCount)} ${r.reviewCount ? "reviews" : "ratings"})` : "") : "";
      const place = (l) => { const a = l && (l.address || l); if (!a || typeof a !== "object") return S(l); return [S(l.name), S(a.streetAddress), S(a.addressLocality), S(a.addressRegion), S(a.addressCountry)].filter(Boolean).join(", "); };
      const add = (k, lines) => { const out = lines.filter((l) => l && (!/:\s*$/.test(l) || /^(?:Ingredients|Steps):$/.test(l))); if (out.length > 1 && !kinds.includes(k)) { kinds.push(k); data.push(...out); } };
      const songs = (a) => `Tracks: ${a.length} songs, called ${a.slice(0, 40).map((x) => `“${x}”`).join(", ")}`; // (a song called “360” isn't 360 tracks)
      for (const o of items) {
        const t = types(o);
        if (t.some((x) => /^(?:Product|ProductGroup|IndividualProduct|Vehicle|Book|SoftwareApplication)$/.test(x))) {
          const offers = [].concat(o.offers || []).flatMap((x) => [].concat(x.offers || x));
          const of = offers[0] || {};
          const price = of.price != null ? `${S(of.price)} ${S(of.priceCurrency)}` : of.lowPrice != null ? `${S(of.lowPrice)}–${S(of.highPrice)} ${S(of.priceCurrency)}` : "";
          add("product", [`Product: ${S(o.name)}`, o.brand && `Brand: ${S(o.brand)}`, price && `Price: ${price.trim()}` + (of.availability ? ` (${String(of.availability).replace(/^.*\//, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()})` : ""),
            o.aggregateRating && `Rating: ${rating(o.aggregateRating)}`, o.color && `Colour: ${S(o.color)}`, o.weight && `Weight: ${S(o.weight.value != null ? `${o.weight.value} ${o.weight.unitText || o.weight.unitCode || ""}` : o.weight)}`, o.material && `Material: ${S(o.material)}`,
            // the spec sheet, when the site gives one: "Battery life: 30 hours"
            ...[].concat(o.additionalProperty || []).filter((x) => x && x.name && x.value != null).slice(0, 14).map((x) => { const n = S(x.name).replace(/[^\p{L}\p{N} '-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 24), v = S(x.value).slice(0, 80); return n.length > 1 && v && !/^(?:product|brand|price|rating|colou?r|description|weight|material)$/i.test(n) ? `${n[0].toUpperCase()}${n.slice(1)}: ${v}${x.unitText ? " " + S(x.unitText) : ""}` : /^(?:weight|material)$/i.test(n) && v && !o[n.toLowerCase()] ? `${n[0].toUpperCase()}${n.slice(1).toLowerCase()}: ${v}${x.unitText ? " " + S(x.unitText) : ""}` : ""; }),
            o.description && `Description: ${S(o.description).slice(0, 300)}`]);
        } else if (t.includes("Recipe")) {
          const steps = [].concat(o.recipeInstructions || []).flatMap((x) => x && x.itemListElement ? [].concat(x.itemListElement) : [x]).map(S).filter(Boolean);
          add("recipe", [`Recipe: ${S(o.name)}`, o.recipeYield && `Makes: ${S([].concat(o.recipeYield)[0])}`,
            [o.prepTime && "prep " + dur(o.prepTime), o.cookTime && "cook " + dur(o.cookTime), o.totalTime && "total " + dur(o.totalTime)].filter((x) => x && !/ $/.test(x)).join(", ").replace(/^./, (c) => c.toUpperCase()),
            o.aggregateRating && `Rating: ${rating(o.aggregateRating)}`, o.nutrition && o.nutrition.calories && `Calories: ${S(o.nutrition.calories)}`,
            "Ingredients:", ...[].concat(o.recipeIngredient || []).slice(0, 40).map((x) => "- " + S(x)), steps.length ? "Steps:" : "", ...steps.slice(0, 20).map((x, i) => `${i + 1}. ${x.slice(0, 400)}`)]);
        } else if (t.includes("JobPosting")) {
          const pay = o.baseSalary && o.baseSalary.value ? (() => { const v = o.baseSalary.value; const amt = v.minValue != null ? `${S(v.minValue)}–${S(v.maxValue)}` : S(v.value != null ? v.value : v); return `${amt} ${S(o.baseSalary.currency)}${v.unitText ? " per " + S(v.unitText).toLowerCase() : ""}`; })() : "";
          add("job", [`Job: ${S(o.title)}`, o.hiringOrganization && `Employer: ${S(o.hiringOrganization)}`, `Where: ${o.jobLocationType === "TELECOMMUTE" ? "remote" : [].concat(o.jobLocation || []).map(place).join("; ")}`,
            pay && `Pay: ${pay.trim()}`, o.employmentType && `Type: ${S(o.employmentType)}`, o.datePosted && `Posted: ${day(o.datePosted)}`, o.validThrough && `Apply by: ${day(o.validThrough)}`]);
        } else if (t.some((x) => /Event$/.test(x))) {
          const of = [].concat(o.offers || [])[0] || {};
          add("event", [`Event: ${S(o.name)}`, o.startDate && `Starts: ${moment(o.startDate)}`, o.endDate && `Ends: ${moment(o.endDate)}`, o.location && `Where: ${place([].concat(o.location)[0])}`,
            of.price != null && `Tickets: ${S(of.price)} ${S(of.priceCurrency)}`.trim(), o.eventStatus && `Status: ${String(o.eventStatus).replace(/^.*\//, "")}`]);
        } else if (t.some((x) => /^(?:LocalBusiness|Restaurant|CafeOrCoffeeShop|BarOrPub|Bakery|FastFoodRestaurant|FoodEstablishment|Hotel|LodgingBusiness|Store|\w+Store|Museum|TouristAttraction|MovieTheater)$/.test(x))) {
          add("place", [`Place: ${S(o.name)}`, o.address && `Address: ${place(o)}`, o.telephone && `Phone: ${S(o.telephone)}`, o.openingHours && `Hours: ${S(o.openingHours)}`, o.priceRange && `Price range: ${S(o.priceRange)}`,
            o.servesCuisine && `Cuisine: ${S(o.servesCuisine)}`, o.aggregateRating && `Rating: ${rating(o.aggregateRating)}`]);
        } else if (t.includes("MusicAlbum")) {
          const tr = [].concat((o.track && (o.track.itemListElement || o.track)) || []).map((x) => S(x && x.item ? x.item : x)).filter(Boolean);
          add("album", [`Album: ${S(o.name)}`, o.byArtist && `Artist: ${S(o.byArtist)}`, o.datePublished && `Released: ${day(o.datePublished).slice(0, 10)}`, o.genre && `Genres: ${S(o.genre)}`,
            o.aggregateRating && `Rating: ${rating(o.aggregateRating)}`, tr.length && songs(tr)]);
        } else if (t.some((x) => /(?:Article|BlogPosting)$/.test(x))) {
          add("article", [o.headline && `Headline: ${S(o.headline)}`, o.author && `By: ${S(o.author)}`, o.datePublished && `Published: ${day(o.datePublished)}`, o.dateModified && `Updated: ${day(o.dateModified)}`]);
        }
      }
      // Album pages on Rate Your Music, Album of the Year and Pitchfork: the names come from the page's title, which all three write in a
      // fixed way, and the scores from the words on the page ("Critic Score 95 Based on 28 reviews"), so a redesign doesn't break it.
      const path = String((doc.location && doc.location.pathname) || ""), ttl = clean(doc.title);
      const one = (sel) => clean(doc.querySelector(sel) ? doc.querySelector(sel).textContent : "");
      const all = (sel, n) => [...new Set([...doc.querySelectorAll(sel)].map((e) => clean(e.textContent)).filter(Boolean))].slice(0, n);
      const seenText = () => String(body.innerText || body.textContent || "").replace(/[ \t\u00a0]+/g, " ");
      if (/(?:^|\.)(?:rateyourmusic|sonemic)\.com$/.test(host) && /^\/release\//.test(path)) {
        const m = ttl.match(/^(.+) by (.+?) \(([^)]*)\)/), txt = seenText();
        const row = (k) => { for (const tr of doc.querySelectorAll(".album_info tr, table tr")) { const c = [...tr.children]; if (c.length === 2 && clean(c[0].textContent).toLowerCase() === k) return clean(c[1].textContent); } return ""; };
        const rt = txt.match(/RYM Rating\s*([\d.]+)\s*\/\s*5(?:\.0)?\s*from\s*([\d,.]+)/i), rank = row("ranked");
        kinds.splice(0); data.splice(0);
        add("album", [`Album: ${m ? m[1] : one(".album_title")}`, `Artist: ${m ? m[2] : one(".album_artist_small a.artist, .album_info a.artist")}`, row("type") && `Type: ${row("type")}`, row("released") && `Released: ${row("released")}`,
          (rt || one(".avg_rating")) && `RYM rating: ${rt ? rt[1] : one(".avg_rating")} out of 5${rt ? ` (${rt[2]} ratings)` : ""}`, rank && `Ranked: ${rank}`,
          (all(".release_pri_genres a.genre, .release_pri_genres .genre", 8).join(", ") || row("genres")) && `Genres: ${all(".release_pri_genres a.genre, .release_pri_genres .genre", 8).join(", ") || row("genres")}`,
          all(".release_sec_genres a.genre, .release_sec_genres .genre", 8).length && `Secondary genres: ${all(".release_sec_genres a.genre, .release_sec_genres .genre", 8).join(", ")}`,
          (one(".release_pri_descriptors") || row("descriptors")) && `Descriptors: ${one(".release_pri_descriptors") || row("descriptors")}`, all(".tracklist_title", 40).length && songs(all(".tracklist_title", 40))]);
      } else if (/(?:^|\.)albumoftheyear\.org$/.test(host) && /^\/album\/\d/.test(path)) {
        const m = ttl.match(/^(.+?) - (.+?)(?: - (?:Reviews|Album|Ratings).*| \| .*)?$/), txt = seenText();
        const sc = (who) => { const x = txt.match(new RegExp(who + " score\\s*(\\d{1,3}|NR)\\s*(?:based on\\s*)?([\\d,]+)?\\s*(ratings?|reviews?)?", "i")); return x && x[1] !== "NR" ? `${x[1]} out of 100${x[2] ? ` (${x[2]} ${x[3] || "reviews"})` : ""}` : ""; };
        const det = (k) => { const x = txt.match(new RegExp("^\\s*(.{2,160}?)\\s*/\\s*" + k + "\\s*$", "im")); return x ? clean(x[1]) : ""; };
        const rev = [...doc.querySelectorAll(".albumReviewRow")].slice(0, 14).map((r) => { const g = (s) => clean(r.querySelector(s) ? r.querySelector(s).textContent : ""); const p = g(".publication"); return p ? `${p} ${g(".albumReviewRating")}`.trim() : ""; }).filter(Boolean);
        kinds.splice(0); data.splice(0);
        add("album", [`Album: ${one(".albumTitle") || (m ? m[2] : "")}`, `Artist: ${one(".albumHeadline .artist, .artist") || (m ? m[1] : "")}`, det("Release Date") && `Released: ${det("Release Date")}`, sc("critic") && `Critic score: ${sc("critic")}`, sc("user") && `User score: ${sc("user")}`,
          det("Genres?") && `Genres: ${det("Genres?")}`, det("Labels?") && `Label: ${det("Labels?")}`, det("Producers?") && `Producer: ${det("Producers?")}`, rev.length && `Critics: ${rev.join("; ")}`, all(".trackTitle", 40).length && songs(all(".trackTitle", 40))]);
      } else if (/(?:^|\.)pitchfork\.com$/.test(host) && /^\/reviews\/albums\/[\w-]+/.test(path)) {
        const m = ttl.match(/^(.+?): (.+?)(?: Album Review)?(?: \| Pitchfork)?$/), info = {};
        for (const li of doc.querySelectorAll('[class*="InfoSliceListItem"]')) { const k = clean(li.querySelector('[class*="InfoSliceKey"]') ? li.querySelector('[class*="InfoSliceKey"]').textContent : "").replace(/:$/, "").toLowerCase(), v = clean(li.querySelector('[class*="InfoSliceValue"]') ? li.querySelector('[class*="InfoSliceValue"]').textContent : ""); if (k && v) info[k] = v; }
        let best = "", score = one('[class*="ScoreCircle"] [class*="Rating"], [class*="ScoreCircle"] p');
        for (const s of doc.querySelectorAll("script:not([src])")) { const j = String(s.textContent || "").match(/"musicRating":\{"isBestNewMusic":(true|false),"isBestNewReissue":(true|false),"score":([\d.]+)/); if (j) { score = score || j[3]; best = j[1] === "true" ? ", Best New Music" : j[2] === "true" ? ", Best New Reissue" : ""; break; } }
        kinds.splice(0); data.splice(0);
        add("album", [`Album: ${one('h1[data-testid="ContentHeaderHed"]') || (m ? m[2] : "")}`, `Artist: ${one('[class*="SplitScreenContentHeaderArtist-"]') || (m ? m[1] : "")}`, score && `Pitchfork score: ${score} out of 10${best}`,
          (() => { const x = one('[data-testid="ListenerScore"]'), n = (x.match(/(\d{1,2}(?:\.\d)?)\s*$/) || [])[1], of = (x.match(/([\d,]+) readers?/i) || [])[1]; return n && `Reader score: ${n} out of 10${of ? ` (${of} readers)` : ""}`; })(), info.genre && `Genres: ${info.genre}`, info.label && `Label: ${info.label}`, info["release date"] && `Released: ${info["release date"]}`, info.reviewed && `Reviewed: ${info.reviewed}`,
          (() => { const a = doc.querySelector('meta[name="author"]'), by = clean(a ? a.getAttribute("content") : ""); return by && by.length < 80 && `Pitchfork's critic: ${by}`; })()]);
      }
      // Amazon doesn't embed product data: read its product page's own fields
      if (!kinds.includes("product") && doc.getElementById("productTitle")) {
        const q = (sel) => clean(doc.querySelector(sel) ? doc.querySelector(sel).textContent : "");
        const stars = doc.querySelector("#acrPopover");
        add("product", [`Product: ${q("#productTitle")}`, q("#bylineInfo") && `Brand: ${q("#bylineInfo")}`,
          (q("#corePriceDisplay_desktop_feature_div .a-price .a-offscreen") || q("#corePrice_feature_div .a-price .a-offscreen") || q("#apex_desktop .a-price .a-offscreen")) && `Price: ${q("#corePriceDisplay_desktop_feature_div .a-price .a-offscreen") || q("#corePrice_feature_div .a-price .a-offscreen") || q("#apex_desktop .a-price .a-offscreen")}`,
          (clean(stars ? stars.getAttribute("title") : "") || q("#averageCustomerReviews .a-icon-alt")) && `Rating: ${clean(stars ? stars.getAttribute("title") : "") || q("#averageCustomerReviews .a-icon-alt")}${q("#acrCustomerReviewText") ? " (" + q("#acrCustomerReviewText") + ")" : ""}`,
          q("#availability") && `Availability: ${q("#availability")}`]);
      }
    } catch {}
    let dataBlock = data.join("\n");
    if (dataBlock.length > 3000) dataBlock = dataBlock.slice(0, dataBlock.lastIndexOf("\n", 3000));
    const head = dataBlock ? `=== THE PAGE'S OWN DATA (exact facts the site provides: ${kinds.join(", ")}) ===\n${dataBlock}` : "";
    // an ordinary page: nothing on screen that the text doesn't already say (letters drawn in SVG always count: a board)
    if (strong < 2 && svgLetters.length < 3) return head ? head + "\n\n=== PAGE TEXT ===\n" + text : text;
    return (head ? head + "\n\n" : "") + "=== WHAT'S ON SCREEN (labels and states of the page's interactive elements, e.g. a game board, its tiles and its keys) ===\n" +
      lines.join("\n") + "\n\n=== PAGE TEXT ===\n" + text;
  }
  function extractInContent(extractLinks, readDom) {
    const doc = content.document;
    sendAsyncMessage("dia-sidebar:text", { title: doc.title, url: doc.location.href, text: readDom(doc), links: extractLinks ? extractLinks(doc) : [] });
  }

  // Read the live document from browser chrome first when it's reachable (only for pages in the parent process; with Fission
  // web pages are out of process and this returns nothing, so the frame script below does the real work).
  function extractFromDocument(doc) {
    return readPageDom(doc);
  }

  // Runs inside the page: reports text the user selects (after mouse/keyboard selection)
  function selectionWatcher() {
    let last = "";
    const read = () => {
      let t = "";
      try { t = content.getSelection()?.toString() || ""; } catch {}
      try { // text selected in a box you're typing in isn't part of the page's selection
        const a = content.document.activeElement;
        if (!t.trim() && a && (a.localName === "textarea" || (a.localName === "input" && /^(?:text|search|url|)$/i.test(a.getAttribute("type") || ""))) && a.selectionEnd > a.selectionStart) t = a.value.slice(a.selectionStart, a.selectionEnd);
      } catch {}
      t = t.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+/g, (s) => (s.length > 1 && /^ +$/.test(s) ? s : " ")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!t) { last = ""; return; }
      if (t === last) return;
      last = t;
      sendAsyncMessage("dia-sidebar:selection", { text: t.slice(0, 8000) });
    };
    // The last box on the page you were typing in, for the Insert button. Only you decide when something goes in it, and nothing is sent.
    let box = null;
    const typing = (el) => {
      el = el && el.nodeType === 1 ? el : el && el.parentElement;
      if (!el) return null;
      if (el.localName === "textarea" || (el.localName === "input" && /^(?:text|search|)$/i.test(el.getAttribute("type") || ""))) return el.readOnly || el.disabled ? null : el;
      return el.isContentEditable ? el.closest("[contenteditable]:not([contenteditable=false])") || el : null;
    };
    const note = (e) => { const b = typing(e.composedTarget || e.target); if (b) box = { el: b, range: null }; };
    addEventListener("focusin", note, true);
    addEventListener("mousedown", note, true);
    addEventListener("focusout", () => { try { const s = content.getSelection(); if (box && box.el.isContentEditable && s.rangeCount && box.el.contains(s.getRangeAt(0).startContainer)) box.range = s.getRangeAt(0).cloneRange(); } catch {} }, true);
    addMessageListener("dia-sidebar:insert", (m) => {
      let ok = false;
      try {
        const doc = content.document;
        if (!box || !box.el.isConnected) { const b = typing(doc.activeElement); box = b ? { el: b, range: null } : null; }
        if (box && box.el.isConnected) {
          box.el.focus();
          if (box.range) { const s = content.getSelection(); s.removeAllRanges(); s.addRange(box.range); }
          // right after other words ("Dear Dana,") it starts on a new line, or after a space when it's one line itself
          let prev = "";
          if (box.el.isContentEditable) { const s = content.getSelection(); if (s.rangeCount && s.isCollapsed) { const r = s.getRangeAt(0).cloneRange(); r.setStart(box.el, 0); prev = r.toString(); } }
          else if (box.el.selectionStart === box.el.selectionEnd) prev = box.el.value.slice(0, box.el.selectionStart);
          const lines = /\n/.test(m.data.text), glue = !prev.trim() || /\n\s*$/.test(prev) ? "" : lines ? "\n" : /\s$/.test(prev) && !box.el.isContentEditable ? "" : " ";
          ok = doc.execCommand("insertText", false, glue + m.data.text); // one step for the page's own undo, and the page notices the change
        }
      } catch {}
      sendAsyncMessage("dia-sidebar:inserted", { ok });
    });
    addEventListener("mouseup", () => content.setTimeout(read, 40), true);
    addEventListener("keyup", () => content.setTimeout(read, 40), true);
  }

  // ---------- YouTube transcript ----------
  // On a video page the DOM text is just chrome/comments, so we read the captions instead.
  const ytId = (url) => {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^(www|m|music)\./, "");
      if (host === "youtu.be") return (u.pathname.slice(1).match(/^[\w-]{11}/) || [])[0] || null;
      if (host !== "youtube.com") return null;
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
      return m ? m[1] : null;
    } catch { return null; }
  };

  const ytTime = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0");
  };

  // Runs INSIDE the YouTube tab. Caption files are now bot-gated (pot token) and the get_transcript
  // API returns 400, but YouTube's own "Show transcript" panel still works because the page mints a
  // valid token itself. So we open that panel and read the rendered segments straight from the DOM.
  function extractYouTubeTranscript() {
    const send = (d) => sendAsyncMessage("dia-sidebar:text", d);
    const win = content.wrappedJSObject;       // the page's real window/DOM — bypasses the Xray
    const pdoc = win.document;                 //   wrapper that hides custom-element contents
    const sleep = (ms) => new Promise((r) => content.setTimeout(r, ms));
    const toArr = (nl) => { const a = []; if (nl) for (let i = 0; i < nl.length; i++) a.push(nl[i]); return a; };
    const toMs = (txt) => {
      const p = (txt || "").trim().split(":").map(Number);
      if (!p.length || p.some((n) => isNaN(n))) return 0;
      const s = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0);
      return s * 1000;
    };
    let hostCount = 0;
    let panelPeek = "";
    const readSegs = () => {
      let hosts = toArr(pdoc.querySelectorAll("ytd-transcript-segment-renderer, yt-transcript-segment-renderer"));
      if (!hosts.length) hosts = toArr(pdoc.querySelectorAll("[class*='transcript-segment-renderer'], [class*='transcript-segment']"));
      hostCount = hosts.length;
      // chapter headers render as separate elements between segments; map each to the segment after it
      const heads = toArr(pdoc.querySelectorAll("ytd-transcript-section-header-renderer, [class*='transcript-section-header']"));
      const headFor = new Map();
      for (const hd of heads) {
        const title = ((hd.innerText || hd.textContent) || "").replace(/\s+/g, " ").trim();
        if (!title) continue;
        const next = hosts.find((s) => hd.compareDocumentPosition(s) & 4); // first segment after the header
        if (next && !headFor.has(next)) headFor.set(next, title.slice(0, 120));
      }
      const out = [];
      for (const n of hosts) {
        const tsEl = n.querySelector(".segment-timestamp, [class*='timestamp']");
        const txEl = n.querySelector(".segment-text, [class*='segment-text']");
        let ts = ((tsEl && tsEl.textContent) || "").trim();
        let raw = ((txEl && txEl.textContent) || "").replace(/\s+/g, " ").trim();
        if (!raw) {
          // class names may have changed — fall back to the whole row and split off the timestamp
          raw = ((n.innerText || n.textContent) || "").replace(/\s+/g, " ").trim();
          const m = raw.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+([\s\S]+)$/);
          if (m) { ts = ts || m[1]; raw = m[2]; }
        }
        raw = raw.trim();
        if (raw) out.push(headFor.has(n) ? [toMs(ts), raw, headFor.get(n)] : [toMs(ts), raw]);
      }
      return out;
    };
    // DOM-tag-agnostic fallback: read the opened transcript panel's text and parse every line that
    // starts with an mm:ss timestamp. Survives YouTube renaming its segment elements.
    // Parse a transcript panel's visible text into [ms, text, chapter?] rows. Handles both layouts:
    // timestamp and text on one line ("0:04 hello"), AND timestamp on its own line with the text
    // following it. Chapter headings ("Intro", "Topic 2") also appear in the panel as lines with no
    // timestamp, sitting just BEFORE the chapter's first line. Each row takes exactly one text line;
    // any extra non-timestamp lines are held and given to the NEXT timestamp as its chapter. Gluing
    // them onto the previous row put every chapter under the previous chapter's timestamp.
    const DUR_RE = /^(\d+\s*(hours?|minutes?|seconds?|hodin[ay]?|minut[ay]?|sekund[ay]?)[,\s]*)+$/i; // a11y "4 seconds"
    const parsePanelText = (txt) => {
      const rows = [];
      let cur = null, pending = [];
      for (const raw of txt.split("\n")) {
        const line = raw.trim();
        if (!line || DUR_RE.test(line)) continue;
        const m = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(.*)$/);
        if (m) {
          if (cur) rows.push(cur);
          cur = [toMs(m[1]), m[2].trim()];
          if (pending.length) { cur[2] = pending.join(" ").slice(0, 120); pending = []; }
        } else if (cur && !cur[1]) cur[1] = line; // the text line right after its timestamp
        else if (cur) pending.push(line);          // extra line → heading of the next chapter
      }
      if (cur) { if (pending.length) cur[1] = (cur[1] + " " + pending.join(" ")).trim(); rows.push(cur); }
      return rows.filter((r) => r[1]); // drop stray timestamps that never got any text
    };
    const readFromPanel = () => {
      const specific = pdoc.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]');
      const list = specific ? [specific] : [];
      for (const el of toArr(pdoc.querySelectorAll('ytd-engagement-panel-section-list-renderer,[class*="engagement-panel"],[class*="transcript"]'))) {
        if (el !== specific) list.push(el);
      }
      let best = [];
      for (const p of list) {
        const txt = ((p.innerText || p.textContent) || "").trim();
        if (!txt || !/\d{1,2}:\d{2}/.test(txt)) continue;
        const rows = parsePanelText(txt);
        if (!panelPeek && rows.length) panelPeek = txt.slice(0, 300);
        if (p === specific && rows.length >= 3) return rows; // the real transcript panel wins outright
        if (rows.length > best.length) best = rows;
      }
      return best.length >= 3 ? best : [];
    };
    // find the "Show transcript" button WITHOUT relying on English text — prefer the structural
    // location (description's transcript section), then fall back to a language-independent scan
    // of button/link/menu labels (covers the ⋯ actions-menu item on newer layouts)
    const WORDS = ["transcript", "přepis", "prepis", "transkript", "stenogram", "transcripción", "transcription", "trascrizione", "transkription", "文字起こし", "トランスクリプト", "字幕", "자막", "트랜스크립트", "расшифровка", "стенограма"];
    const hasWord = (el) => {
      const t = (((el.getAttribute && el.getAttribute("aria-label")) || "") + " " + (el.textContent || "")).toLowerCase();
      return WORDS.some((w) => t.includes(w));
    };
    const findBtn = () => {
      for (const s of [
        "ytd-video-description-transcript-section-renderer button",
        "ytd-video-description-transcript-section-renderer ytd-button-renderer",
        "[class*='transcript-section'] button",
        'button[aria-label*="transcript" i]',
        'button[aria-label*="přepis" i]',
      ]) { const b = pdoc.querySelector(s); if (b) return b; }
      for (const el of toArr(pdoc.querySelectorAll("button, tp-yt-paper-button, yt-button-shape button, ytd-button-renderer, a, ytd-menu-service-item-renderer, tp-yt-paper-item, yt-list-item-view-model"))) {
        if (hasWord(el)) return el;
      }
      return null;
    };
    // open the ⋯ "More actions" menu (next to Like/Share) so its "Show transcript" item renders
    const openMoreMenu = () => {
      for (const s of [
        'ytd-watch-metadata #actions ytd-menu-renderer button[aria-label*="More actions" i]',
        'button[aria-label*="More actions" i]',
        'button[aria-label*="Další akce" i]',
        'button[aria-label*="その他の操作" i]',
        'button[aria-label*="더보기" i]',
        'ytd-watch-metadata ytd-menu-renderer yt-icon-button',
        '#actions ytd-menu-renderer #button',
      ]) {
        const mb = pdoc.querySelector(s);
        if (mb) { try { (mb.tagName === "BUTTON" ? mb : (mb.querySelector && mb.querySelector("button")) || mb).click(); } catch (e) {} return true; }
      }
      return false;
    };

    // The video's real chapter list as [[ms, title], …] — the authoritative start time of every topic.
    // Source 1: YouTube's chapter cards (ytd-macro-markers-list-item-renderer: title + time).
    // Source 2: "0:00 Intro" style lines in the description, which is where chapters come from.
    const readChapters = () => {
      const valid = (list) => {
        const seen = new Set(), out = [];
        for (const c of list) if (c[1] && !seen.has(c[0])) { seen.add(c[0]); out.push(c); }
        out.sort((a, b) => a[0] - b[0]);
        return out.length >= 2 ? out : [];
      };
      try {
        const cards = toArr(pdoc.querySelectorAll("ytd-macro-markers-list-item-renderer")).map((n) => {
          const tEl = n.querySelector("#time"), hEl = n.querySelector("h4, #title, #details");
          const ts = ((tEl && (tEl.textContent || "")) || "").trim();
          const title = ((hEl && (hEl.textContent || "")) || "").replace(/\s+/g, " ").trim();
          return /^\d{1,2}:\d{2}(:\d{2})?$/.test(ts) ? [toMs(ts), title.slice(0, 120)] : null;
        }).filter(Boolean);
        const fromCards = valid(cards);
        if (fromCards.length) return fromCards;
      } catch (e) {}
      try {
        const d = pdoc.querySelector("ytd-watch-metadata #description-inline-expander, #description-inline-expander, ytd-text-inline-expander, #description");
        const txt = (d && d.textContent) || "";
        const lines = [];
        for (const raw of txt.split("\n")) {
          const m = raw.trim().match(/^[([]?(\d{1,2}:\d{2}(?::\d{2})?)[)\]]?\s*[-–—:|.]?\s*(.{2,})$/);
          if (m) lines.push([toMs(m[1]), m[2].replace(/\s+/g, " ").trim().slice(0, 120)]);
        }
        const fromDesc = valid(lines);
        if (fromDesc.length && fromDesc[0][0] === 0) return fromDesc; // real chapter lists start at 0:00
      } catch (e) {}
      return [];
    };

    (async () => {
      const info = { youtube: true, url: pdoc.location.href, title: (pdoc.title || "").replace(/\s*[-–—]\s*YouTube\s*$/, "") };
      try {
        try {
          const vd = (win.ytInitialPlayerResponse || {}).videoDetails || {};
          if (vd.title) info.title = vd.title;
          info.author = vd.author || "";
          info.seconds = +vd.lengthSeconds || 0;
        } catch (e) {}

        let segs = readSegs();
        if (!segs.length) segs = readFromPanel();
        if (!segs.length) {
          // expand the description so its transcript section renders (scope to the description's own
          // "…more"/"…více" expander so we don't accidentally hit a comment's expander)
          for (const sel of ["ytd-watch-metadata #expand", "#description #expand", "#description-inline-expander #expand", "ytd-text-inline-expander #expand", "tp-yt-paper-button#expand"]) {
            const ex = pdoc.querySelector(sel);
            if (ex) { try { ex.click(); } catch (e) {} info.expanded = true; break; }
          }
          // wait for the transcript button to render, then click the actual <button> inside it
          let btn = null;
          for (let i = 0; i < 20 && !btn; i++) { btn = findBtn(); if (!btn) await sleep(250); }
          // newer layouts hide "Show transcript" behind the ⋯ actions menu instead of the description
          if (!btn) {
            info.triedMenu = openMoreMenu();
            for (let i = 0; i < 16 && !btn; i++) { await sleep(200); btn = findBtn(); }
          }
          info.foundButton = !!btn;
          if (btn) {
            const clickIt = () => {
              const c = btn.tagName === "BUTTON" ? btn : (btn.querySelector && btn.querySelector("button")) || btn;
              try { c.click(); } catch (e) {}
            };
            clickIt();
            // read via the segment elements first, then the panel's raw text; keep polling until the
            // transcript stops growing, so we capture the whole thing (not a half-rendered first chunk)
            let stable = 0, reclicked = false;
            for (let i = 0; i < 52; i++) {
              await sleep(250);
              let r = readSegs();
              if (!r.length) { r = readFromPanel(); if (r.length) info.viaPanel = true; }
              if (r.length > segs.length) { segs = r; stable = 0; }
              else if (segs.length && ++stable >= 3) break; // held steady ~0.75s → fully loaded
              // if, after ~2s, nothing opened at all, the first click likely didn't register — retry
              // once (but only when no transcript panel has appeared, so we never toggle an open one shut)
              if (!segs.length && !reclicked && i === 8) {
                const op = pdoc.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]');
                const hasRows = op && /\d{1,2}:\d{2}/.test((op.innerText || op.textContent || ""));
                if (!hasRows) { reclicked = true; btn = findBtn() || btn; clickIt(); }
              }
            }
            // tidy up: close the panel we opened
            try {
              const panel = pdoc.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]');
              const close = panel && panel.querySelector('button[aria-label*="Close" i], button[aria-label*="Zavřít" i], button[aria-label*="閉じる"]');
              if (close) { try { close.click(); } catch (e) {} }
            } catch (e) {}
          }
        }
        info.hostCount = hostCount;
        info.panelPeek = panelPeek;
        info.segs = segs;
        try { info.chapters = readChapters(); } catch (e) { info.chapters = []; }
        if (!segs.length) info.noPanel = true;
        send(info);
      } catch (e) {
        info.error = String((e && e.message) || e);
        send(info);
      }
    })();
  }

  async function getYouTubeTranscript(browser, pageUrl, forceStamps) {
    const mm = browser.messageManager;
    const data = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { mm.removeMessageListener(MSG, listener); reject(new Error("timeout")); }, 30000);
      const listener = (m) => { clearTimeout(timer); mm.removeMessageListener(MSG, listener); resolve(m.data); };
      mm.addMessageListener(MSG, listener);
      mm.loadFrameScript("data:application/javascript;charset=utf-8," + encodeURIComponent(`(${extractYouTubeTranscript.toString()})()`), false);
    });
    console.log("[dia-sidebar] yt transcript:", { segments: data?.segs?.length || 0, chapters: data?.chapters?.length || 0, segmentRows: data?.hostCount, foundButton: data?.foundButton, expanded: data?.expanded, triedMenu: data?.triedMenu, viaPanel: data?.viaPanel, noPanel: data?.noPanel, panelPeek: data?.panelPeek, error: data?.error });
    if (data?.error) throw new Error(data.error);
    const segs = data?.segs || [];
    if (!segs.length) {
      const e = new Error("couldn't open a transcript for this video (it may not have captions)");
      e.noCaptions = true;
      throw e;
    }
    const stamps = forceStamps || bool("ytstamps", pref("yttimestamps", "true") !== "false");
    const title = data.title || "YouTube video";
    // merge the granular ~2s caption lines into larger blocks: far less text (faster for a local
    // model) and far fewer timestamps, so a plain summary stays clean and "key moments" groups
    // naturally instead of firing a bullet every few seconds. A chapter start always opens a new
    // block (labelled with the chapter name), so each chapter keeps its own exact timestamp.
    // Real chapters (from YouTube's chapter list) win over headings guessed from the panel text.
    const chapters = (data.chapters || []).filter((c) => Array.isArray(c) && c[1]);
    // the chapter that STARTS at segment i (its first line), as [startMs, title], or undefined
    const chapterAt = (t, i) => {
      if (!chapters.length) return segs[i][2] ? [t, segs[i][2]] : undefined;
      const prev = i ? segs[i - 1][0] : -1;
      return chapters.find((c) => c[0] > prev && c[0] <= t) || (i === 0 ? chapters[0] : undefined);
    };
    const blocks = [];
    let cur = null;
    segs.forEach(([t, text], i) => {
      const ch = chapterAt(t, i);
      // a chapter block uses the chapter's exact start time, so the stamp matches YouTube's own
      if (ch) { cur = { t: Math.min(t, ch[0]), text, chapter: ch[1] }; blocks.push(cur); }
      else if (!cur || t - cur.t > 40000 || cur.text.length > 400) { cur = { t, text }; blocks.push(cur); }
      else cur.text += " " + text;
    });
    const lines = blocks.map((b) => {
      const body = (b.chapter ? `(Chapter: ${b.chapter}) ` : "") + b.text;
      return stamps ? `[${ytTime(b.t)}] ${body}` : body;
    });
    // the video's real length — used to tell the model its upper bound and to drop any
    // timestamp it invents beyond the end of the video
    const seconds = data.seconds || (blocks.length ? Math.round(blocks[blocks.length - 1].t / 1000) : 0);
    const head =
      `Video title: ${title}` +
      (data.author ? `\nChannel: ${data.author}` : "") +
      (seconds ? `\nLength: ${ytTime(seconds * 1000)} (the video ends at ${ytTime(seconds * 1000)} — no timestamp can be later than this)` : "") +
      (chapters.length && stamps
        ? `\nChapters (exact start times — a topic's timestamp is the time of ITS OWN chapter, never the one before):\n` +
          chapters.map((c) => `[${ytTime(c[0])}] ${c[1]}`).join("\n")
        : "") +
      `\n\nThis is the spoken transcript of the video` +
      (stamps ? " (each line is prefixed with its real [mm:ss] timestamp — only ever cite timestamps copied exactly from these lines)" : "") + ":\n";
    return { title, url: pageUrl, text: head + lines.join("\n"), youtube: true, seconds, chapters };
  }

  // one line in the Browser Console per page read (search for "dia-sidebar"), so a page that reads badly can be diagnosed
  function logPageRead(pg, why) {
    try {
      const t = String(pg?.text || ""), sc = screenOf(t), kinds = dataKinds(t);
      const screen = sc ? sc.split("\n").slice(1) : [];
      console.log(`[dia-sidebar] read the page (${why}): ${t.length} characters, ${pg?.links?.length || 0} links, ${screen.length} on-screen items` +
        (kinds.length ? `, the page's own data (${kinds.join(", ")})` : "") + (pageKind(pg) ? `; treated as: ${pageKind(pg)}` : "") +
        (screen.length ? "\n  " + screen.slice(0, 12).join("\n  ") + (screen.length > 12 ? "\n  …" : "") : "") + (gameHints(t) ? "\n  worked out: " + gameHints(t) : ""));
    } catch {}
  }
  const isPdfTab = (browser, url) => { try { if (browser.documentContentType === "application/pdf") return true; } catch {} return /^(?:https?|file):[^?#]*\.pdf(?:$|[?#])/i.test(url); };
  async function readPdfTab(browser, url) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(url, { credentials: "include", signal: ctrl.signal });
      if (!r.ok) return null;
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 60e6) return null;
      const text = await pdfText(buf);
      if (!text || text.length < 40) return null; // a scanned PDF has no text layer: nothing better than the viewer
      const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "PDF");
      return { title: browser.contentTitle || name, url, text: text.slice(0, PAGE_MAX), links: [], pdf: true };
    } catch (e) { console.warn("[dia-sidebar] couldn't read the PDF file, reading the viewer instead", e); return null; }
    finally { clearTimeout(timer); }
  }
  async function getPageText(browser) {
    const url = browser.currentURI.spec;
    const vid = ytId(url);
    if (vid) return getYouTubeTranscript(browser, url); // throws on no transcript (handled by caller)
    // A PDF open in Firefox's viewer: the viewer only has the text of the few pages it has drawn so far, so the file itself is read
    // (up to 40 pages). If that fails (a sign-in, a very large file), what the viewer shows is read as before.
    if (isPdfTab(browser, url)) { const pdf = await readPdfTab(browser, url); if (pdf) return pdf; }
    // a Notion page: all of it from Notion (what's on screen may be only the part drawn so far), with its subpages and linked pages as
    // links, followed by the links on screen (the sidebar's page tree); what's on screen is the fallback
    const dom = await readDomPage(browser, url).catch(() => null);
    if (isNotionPage(url)) {
      const n = await readNotion(url).catch(() => null);
      if (n?.ok) {
        const have = new Set(n.links.map((l) => l.url));
        return { title: n.title, url, text: n.text, links: [...n.links, ...(dom?.links || []).filter((l) => !have.has(l.url))].slice(0, 160), notion: true };
      }
    }
    if (GDOC.test(url)) { const g = await readGoogleDoc(url).catch(() => null); if (g?.ok) return { title: tidyTitle(browser.contentTitle) || "Google document", url, text: g.text, links: [], gdoc: g.gdoc }; }
    if (dom?.text && /\/pull\/\d+/.test(url) && GH.test(url)) { const d = await readPullDiff(url); if (d) return { ...dom, text: dom.text.slice(0, PAGE_MAX - d.length) + d, diff: true }; }
    if (dom?.text) return dom;
    throw new Error("Zen could not read this page's text. Try selecting the relevant text and attaching it to your message.");
  }
  async function readDomPage(browser, url) {
    try {
      const doc = browser.contentDocument;
      const text = doc?.body ? extractFromDocument(doc) : "";
      if (text) return { title: doc.title || browser.contentTitle || "Page", url, text, links: extractPageLinks(doc) };
    } catch (e) {
      console.warn("[dia-sidebar] direct page read failed, trying messageManager", e);
    }
    try {
      const mm = browser.messageManager;
      const data = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          mm.removeMessageListener(MSG, listener);
          reject(new Error("timeout"));
        }, 4000);
        const listener = (m) => {
          clearTimeout(timer);
          mm.removeMessageListener(MSG, listener);
          resolve(m.data);
        };
        mm.addMessageListener(MSG, listener);
        mm.loadFrameScript(
          "data:application/javascript;charset=utf-8," + encodeURIComponent(`(${extractInContent.toString()})(${extractPageLinks.toString()}, ${readPageDom.toString()})`),
          false
        );
      });
      if (data?.text) return data;
    } catch (e) {
      console.warn("[dia-sidebar] frame script page read failed", e);
    }
    return null;
  }

  // ---------- offline extractive summarizer ----------
  function extractive(text, n = 6) {
    const sents = (text.replace(/\s+/g, " ").match(/[^.!?。！？]+[.!?。！？]+/g) || [])
      .map((s) => s.trim())
      .filter((s) => s.length > 30 && s.length < 400);
    if (sents.length <= n) return sents.map((s) => "- " + s).join("\n");
    const stop = new Set(
      "the and for with that this from which who his her their has have had not but also than then into over after before are was were been its they you your".split(" ")
    );
    const words = (s) => (s.toLowerCase().match(/[\p{L}']{3,}/gu) || []).filter((w) => !stop.has(w));
    const freq = new Map();
    for (const s of sents) for (const w of words(s)) freq.set(w, (freq.get(w) || 0) + 1);
    return sents
      .map((s, i) => {
        const ws = words(s);
        const score = (ws.reduce((a, w) => a + freq.get(w), 0) / Math.sqrt(ws.length || 1)) * (i < sents.length * 0.3 ? 1.15 : 1);
        return { s, i, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, n)
      .sort((a, b) => a.i - b.i)
      .map((x) => "- " + x.s)
      .join("\n");
  }

  // ---------- networking ----------
  const httpError = (status, body) => {
    let msg = String(body);
    try { const j = JSON.parse(msg); msg = (Array.isArray(j) ? j[0] : j)?.error?.message || msg; } catch {}
    return `${status} ${msg.replace(/\s+/g, " ").slice(0, 300)}` +
      (status === 401 || status === 403 ? " (check the API key / access settings of your AI server)" : "");
  };
  // Google's 429 names the quotas that ran out (in the message, past where httpError cuts it, and in its details). "limit: 0" means
  // the key's plan has no quota for that model at all (on the free tier: a model the free tier doesn't include), so it fails from the
  // very first request and neither waiting nor retrying helps. A per-day quota resets at midnight Pacific time.
  const quotaOf = (err) => {
    if (!err || Number(err.code) !== 429) return null;
    const msg = String(err.message || ""), details = Array.isArray(err.details) ? err.details : [];
    const violations = details.flatMap((d) => (Array.isArray(d?.violations) ? d.violations : []));
    const ids = violations.map((v) => `${v.quotaId || ""} ${v.quotaMetric || ""} ${v.description || ""}`).join(" ") + " " + msg;
    const delay = parseFloat(details.find((d) => /RetryInfo$/.test(d?.["@type"] || ""))?.retryDelay);
    // "* Quota exceeded for metric: …_requests, limit: 20, model: …, description: Generate content requests per day limit exceeded…"
    const rpd = [...msg.matchAll(/metric:\s*\S*requests\S*,\s*limit:\s*(\d+),[^\n]*per day/gi)].map((m) => Number(m[1]))[0];
    return {
      zero: [...msg.matchAll(/\blimit:\s*(\d+)/g)].some((m) => Number(m[1]) === 0),
      rpd: Number.isFinite(rpd) ? rpd : null, // requests per day, when that is the quota that ran out
      daily: /PerDay|per day/i.test(ids),
      free: /free.?tier/i.test(ids),
      model: violations.find((v) => v.quotaDimensions?.model)?.quotaDimensions.model || (msg.match(/\bmodel:\s*([\w.-]+)/) || [])[1] || "",
      retryMs: Number.isFinite(delay) && delay > 0 ? delay * 1000 : 0,
    };
  };
  const httpFailure = (status, body, retryAfter) => {
    const e = new Error(httpError(status, body));
    e.status = Number(status);
    const seconds = Number(retryAfter);
    const date = Date.parse(retryAfter || "");
    if (Number.isFinite(seconds) && seconds > 0) e.retryAfterMs = seconds * 1000;
    else if (Number.isFinite(date)) e.retryAfterMs = Math.max(0, date - Date.now());
    if (e.status === 429) {
      try { const j = JSON.parse(String(body)); e.quota = quotaOf((Array.isArray(j) ? j[0] : j)?.error); } catch {}
      if (!e.retryAfterMs && e.quota?.retryMs) e.retryAfterMs = e.quota.retryMs;
    }
    return e;
  };
  const responseStatus = (e) => Number(e?.status || (String(e?.message || e).match(/^(\d{3})\b/) || [])[1]);
  const waitText = (ms) => ms >= 5400000 ? `about ${Math.round(ms / 3600000)} hours` : ms >= 3000000 ? "about an hour"
    : ms >= 90000 ? `about ${Math.round(ms / 60000)} minutes` : `${Math.max(1, Math.round(ms / 1000))} seconds`;
  const userFacingError = (e) => {
    const message = String(e?.message || e);
    if (responseStatus(e) === 429 && provider() === "gemini") {
      const q = e?.quota, m = q?.model || model() || "this model";
      if (q?.zero) return q.free
        ? `${m} isn't included in the Gemini API's free tier: Google gives this key a limit of 0 for it, so it fails every time, however little you've used. Choose a model the free tier includes, such as Newest Flash, or turn on billing for this key's project in Google AI Studio.`
        : `Google gives this key's project no quota for ${m} (a limit of 0), so it fails every time, however little you've used. Choose another model, or raise its limit in Google AI Studio.`;
      if (q?.daily) return `You've used today's Gemini quota for ${m}. It resets at midnight Pacific time${q.retryMs ? `, in ${waitText(q.retryMs)}` : ""}. Until then, choose another model (each has its own quota), or turn on billing in Google AI Studio.`;
      if (q) return `Too many requests to ${m} in the last minute for this key's Gemini plan. Try again in ${q.retryMs ? waitText(q.retryMs) : "a minute"}, or choose another model.`;
      return "Google has rate-limited this Gemini API project. Check this model's limits in Google AI Studio. If its quota is exhausted or set to zero, wait for its reset, choose a model with available quota, or enable Gemini API billing; the sidebar can't override Google's limits.";
    }
    if (responseStatus(e) === 429) return "This model is rate-limited right now. The sidebar retried automatically. Try again shortly, switch models, or check your provider's quota.";
    return message;
  };

  // Keep both key headers for compatibility with AFM Server builds that use either name.
  const authHeaders = () =>
    apiKey() ? { authorization: `Bearer ${apiKey()}`, "x-api-key": apiKey() } : {};

  async function* fetchChunks(url, headers, body, signal) {
    const res = await fetch(url, { method: "POST", signal, headers, body });
    if (!res.ok) throw httpFailure(res.status, await res.text(), res.headers?.get?.("Retry-After"));
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      yield dec.decode(value, { stream: true });
    }
  }

  // Raw browser channel: unlike fetch(), it adds no Origin / Sec-Fetch-* headers, which some
  // local servers (like afm-server) may reject with 403.
  async function* channelChunks(url, headers, body, signal) {
    const { NetUtil } = ChromeUtils.importESModule("resource://gre/modules/NetUtil.sys.mjs");
    let ch;
    try {
      ch = NetUtil.newChannel({ uri: url, loadUsingSystemPrincipal: true }).QueryInterface(Ci.nsIHttpChannel);
      const sis = Cc["@mozilla.org/io/string-input-stream;1"].createInstance(Ci.nsIStringInputStream);
      sis.setUTF8Data(body);
      ch.QueryInterface(Ci.nsIUploadChannel2).explicitSetUploadStream(sis, "application/json", -1, "POST", false);
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() !== "content-type") ch.setRequestHeader(k, v, false);
      }
    } catch (e) {
      e.channelSetup = true;
      throw e;
    }

    const queue = [];
    let wake = null, done = false, failure = null, status = 0, full = "", retryAfter = "";
    const ping = () => { wake?.(); wake = null; };
    const dec = new TextDecoder();
    const listener = {
      QueryInterface: ChromeUtils.generateQI(["nsIStreamListener", "nsIRequestObserver"]),
      onStartRequest() { try { status = ch.responseStatus; } catch {} },
      onDataAvailable(_req, stream, _offset, count) {
        const bin = NetUtil.readInputStreamToString(stream, count);
        const txt = dec.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)), { stream: true });
        full += txt;
        if (status < 400) { queue.push(txt); ping(); }
      },
      onStopRequest(_req, code) {
        try { retryAfter = ch.getResponseHeader("Retry-After"); } catch {}
        if (signal.aborted) failure = new DOMException("aborted", "AbortError");
        else if (!Components.isSuccessCode(code) && !status) failure = new TypeError("network error");
        done = true;
        ping();
      },
    };
    signal.addEventListener("abort", () => {
      try { ch.cancel(Components.results.NS_BINDING_ABORTED); } catch {}
    }, { once: true });
    try {
      ch.asyncOpen(listener);
    } catch (e) {
      e.channelSetup = true;
      throw e;
    }

    try {
      for (;;) {
        while (queue.length) yield queue.shift();
        if (done) break;
        await new Promise((r) => (wake = r));
      }
    } finally { if (!done) { try { ch.cancel(Components.results.NS_BINDING_ABORTED); } catch {} } } // whoever was reading has enough: the server can stop writing
    if (failure) throw failure;
    if (status >= 400) throw httpFailure(status, full, retryAfter);
  }

  async function* chunks(url, headers, body, signal) {
    if (isLocal()) {
      try {
        yield* channelChunks(url, headers, body, signal);
        return;
      } catch (e) {
        if (!e.channelSetup) throw e;
        console.warn("[dia-sidebar] channel transport unavailable, using fetch", e);
      }
    }
    yield* fetchChunks(url, headers, body, signal);
  }

  // Providers can return a transient 429 before streaming starts. Retry with a short bounded
  // backoff, respecting Retry-After when available, then let the UI explain any remaining quota limit.
  function waitForRetry(ms, signal) {
    if (signal?.aborted) return Promise.reject(new DOMException("aborted", "AbortError"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
      const onAbort = () => { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); reject(new DOMException("aborted", "AbortError")); };
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
  }
  async function* resilientChunks(url, headers, body, signal, maxRetries = 1) {
    for (let attempt = 0; ; attempt++) {
      try { yield* chunks(url, headers, body, signal); return; }
      catch (e) {
        if (e.status !== 429 || attempt >= maxRetries || signal?.aborted) throw e;
        // no quota for this model at all, today's quota used up, or a longer wait than is worth sitting through: a retry can't help
        if (e.quota?.zero || e.quota?.daily || e.retryAfterMs > 10000) throw e;
        const delay = Math.min(10000, Math.max(1000, e.retryAfterMs || 1000 * 2 ** attempt));
        await waitForRetry(delay, signal);
      }
    }
  }

  // GET (used to list a server's models). Local servers go through a raw channel, like the chat requests.
  async function httpGet(url, headers = {}) {
    if (!LOCAL_RE.test(url)) {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      const txt = await res.text();
      if (!res.ok) throw new Error(httpError(res.status, txt));
      return txt;
    }
    const { NetUtil } = ChromeUtils.importESModule("resource://gre/modules/NetUtil.sys.mjs");
    return new Promise((resolve, reject) => {
      let ch, full = "", status = 0;
      try {
        ch = NetUtil.newChannel({ uri: url, loadUsingSystemPrincipal: true }).QueryInterface(Ci.nsIHttpChannel);
        for (const [k, v] of Object.entries(headers)) ch.setRequestHeader(k, v, false);
      } catch (e) { reject(e); return; }
      const timer = setTimeout(() => { try { ch.cancel(Components.results.NS_BINDING_ABORTED); } catch {} reject(new Error("timed out")); }, 8000);
      const dec = new TextDecoder();
      try {
        ch.asyncOpen({
          QueryInterface: ChromeUtils.generateQI(["nsIStreamListener", "nsIRequestObserver"]),
          onStartRequest() { try { status = ch.responseStatus; } catch {} },
          onDataAvailable(_r, stream, _o, count) {
            const bin = NetUtil.readInputStreamToString(stream, count);
            full += dec.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)), { stream: true });
          },
          onStopRequest(_r, code) {
            clearTimeout(timer);
            if (status >= 400) reject(new Error(httpError(status, full)));
            else if (!Components.isSuccessCode(code) && !status) reject(new TypeError("network error"));
            else resolve(full);
          },
        });
      } catch (e) { clearTimeout(timer); reject(e); }
    });
  }

  // ---------- Apple Intelligence: the local server (Mac only) ----------
  // A mod can't call Apple's on-device model directly, so it goes through a small server on this Mac. There are two:
  //   1. `fm serve`, Apple's own, part of macOS 27. Nothing to install. Its terms have to be accepted once (sudo fm license), which only
  //      the user can do; until then, and on macOS 26, it can't be used.
  //   2. AFM Server, a separate menu bar app.
  // The first is used whenever it can be. It is started here when it's needed and stops with the browser.
  const runTool = async (command, args, ms = 6000) => { // a short command's exit code and output
    const { Subprocess } = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
    const proc = await Subprocess.call({ command, arguments: args, stderr: "stdout" });
    const timer = setTimeout(() => { try { proc.kill(); } catch {} }, ms);
    let out = "";
    try { for (let s; (s = await proc.stdout.readString()); ) out += s; } catch {}
    const { exitCode } = await proc.wait();
    clearTimeout(timer);
    return { exitCode, out };
  };
  // "ready" (its terms are accepted), "terms" (it's here, but they aren't) or "none" (not on this Mac)
  let fmStateAt = 0, fmStateWas = "";
  async function fmState(fresh) {
    if (!HAS_APPLE) return "none";
    if (!fresh && fmStateWas && Date.now() - fmStateAt < (fmStateWas === "ready" ? 36e5 : 20000)) return fmStateWas;
    let s = "none";
    try {
      if (await IOUtils.exists(FM_BIN)) {
        const r = await runTool(FM_BIN, ["license", "--status"]);
        s = r.exitCode === 0 && !/not agreed/i.test(r.out) ? "ready" : "terms";
      }
    } catch (e) { console.warn("[dia-sidebar] couldn't check for Apple's fm tool", e); }
    fmStateAt = Date.now(); fmStateWas = s;
    return s;
  }
  const setVia = (v) => { if (pref("applevia", "afm") !== v) { setPref("applevia", v); console.log("[dia-sidebar] Apple Intelligence through", v === "fm" ? "macOS's own fm server" : "AFM Server"); } };
  // Is it really Apple's server that answers on the port? (its model list has "system" in it)
  async function fmHealthy(ms = 1500) {
    try {
      const txt = await Promise.race([httpGet(FM_BASE + "/models"), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
      return /"id"\s*:\s*"system"/.test(txt);
    } catch { return false; }
  }
  // Starts `fm serve`, for this Mac only (127.0.0.1). It runs under a tiny shell script that waits for its input to close, which
  // happens when the browser quits or crashes, and then stops the server, so nothing is left running.
  // (not descriptor 3: Firefox watches that one to know whether the process is alive, and kills the script when it's taken over)
  const FM_KEEPER = 'exec 9<&0; "$1" serve --host 127.0.0.1 --port "$2" </dev/null >/dev/null 2>&1 9<&- & p=$!; (cat <&9 >/dev/null; kill "$p" 2>/dev/null) & exec 9<&-; wait "$p"';
  async function launchFm() {
    try {
      const { Subprocess } = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
      const proc = await Subprocess.call({ command: "/bin/sh", arguments: ["-c", FM_KEEPER, "sh", FM_BIN, String(FM_PORT)], stderr: "ignore" });
      let over = false;
      proc.wait().then(({ exitCode }) => { over = true; afmOkAt = 0; try { proc.stdin.close(true); } catch {} console.log("[dia-sidebar] fm serve ended", exitCode); }, () => { over = true; });
      for (let waited = 0; waited < 15000 && !over; waited += 250) {
        await new Promise((r) => setTimeout(r, 250));
        if (await fmHealthy(1000)) return true;
      }
      if (!over) { try { proc.stdin.close(true); } catch {} }
    } catch (e) { console.warn("[dia-sidebar] couldn't start fm serve", e); }
    return false;
  }
  // AFM Server is opened hidden and in the background (open -g -j: not brought to the front, no window). Only the app called afm-server
  // (or AFM Server) installed on this Mac is opened, nothing else, and only for a server on this machine. Off with the
  // "Start it when it's needed" setting.
  const afmAutostart = () => bool("afmautostart", true);
  const afmIsLocalHere = () => /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(afmModel().base);
  const afmHealthUrl = () => afmModel().base.replace(/\/v1\/?$/, "").replace(/\/+$/, "") + "/debug/health";
  let afmOkAt = 0, afmStarting = null;
  async function afmHealthy(ms = 1500) {
    try {
      const key = afmModel().key;
      const txt = await Promise.race([httpGet(afmHealthUrl(), key ? { authorization: `Bearer ${key}`, "x-api-key": key } : {}), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
      return /"status"\s*:\s*"ok"/i.test(txt) || /\bok\b/i.test(txt);
    } catch { return false; }
  }
  async function launchAfm() {
    // LaunchServices finds the app wherever it is installed; -g keeps it in the background, -j launches it hidden
    try {
      const { Subprocess } = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
      for (const name of ["afm-server", "AFM Server"]) {
        const proc = await Subprocess.call({ command: "/usr/bin/open", arguments: ["-g", "-j", "-a", name], stderr: "pipe" });
        const { exitCode } = await proc.wait();
        if (exitCode === 0) return true;
      }
    } catch (e) { console.warn("[dia-sidebar] couldn't start AFM Server with open(1)", e); }
    // fallback: open the app bundle directly from the usual places
    try {
      for (const dir of ["/Applications", PathUtils.join(Services.dirsvc.get("Home", Ci.nsIFile).path, "Applications")]) {
        for (const name of ["afm-server.app", "AFM Server.app"]) {
          const f = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
          f.initWithPath(PathUtils.join(dir, name));
          if (f.exists()) { f.launch(); return true; }
        }
      }
    } catch (e) { console.warn("[dia-sidebar] couldn't start AFM Server", e); }
    return false;
  }
  // Makes sure a server is up before Apple Intelligence is used. Resolves to "ok" (already running), "started" (it was started
  // and is now ready), "terms" (Apple's own server only needs its terms accepted, and AFM Server isn't there either), "missing" (nothing
  // to start, or it wouldn't start) or "skip" (not applicable). Calls at the same time share one start, and a recent good health check
  // is trusted for 30 seconds so ordinary messages wait for nothing.
  let afmLaunching = false;
  const afmWaiters = new Set(); // "starting" callbacks of everyone waiting on the current check
  async function ensureAfm(onStarting) {
    if (!HAS_APPLE) return "skip";
    if (Date.now() - afmOkAt < 30000) return "ok";
    if (onStarting) { if (afmLaunching) onStarting(); else afmWaiters.add(onStarting); }
    // one check-and-start at a time: everyone who asks meanwhile waits for the same answer (and nothing is launched twice)
    afmStarting ||= (async () => {
      const starting = () => { afmLaunching = true; for (const f of afmWaiters) { try { f(); } catch {} } };
      const fm = pref("appleengine", "auto") === "afm" ? "none" : await fmState();
      if (fm === "ready") {
        if (await fmHealthy()) { setVia("fm"); return "ok"; }
        if (afmAutostart()) { starting(); if (await launchFm()) { setVia("fm"); return "started"; } }
      }
      setVia("afm");
      if (!afmIsLocalHere()) return "skip";
      if (await afmHealthy()) return "ok";
      if (!afmAutostart()) return "skip";
      starting();
      if (!(await launchAfm())) return fm === "terms" ? "terms" : "missing";
      for (let waited = 0; waited < 25000; waited += 500) { // the app starts its server and loads the model: usually a few seconds
        await new Promise((r) => setTimeout(r, 500));
        if (await afmHealthy(1000)) return "started";
      }
      return "missing";
    })().then((r) => { if (r === "ok" || r === "started") afmOkAt = Date.now(); return r; }).finally(() => { afmStarting = null; afmLaunching = false; afmWaiters.clear(); });
    return afmStarting;
  }

  async function* sseEvents(chunkIter) {
    let buf = "";
    for await (const c of chunkIter) {
      buf += c;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        const d = line.slice(5).trim();
        if (!d || d === "[DONE]") continue;
        try { yield JSON.parse(d); } catch {}
      }
    }
  }

  // ---------- context building ----------
  // Reduce long text to its most informative lines/sentences with a cheap local TF ranking (no
  // LLM), so a long video/page is summarized in ONE model pass instead of many slow map-reduce
  // calls. Keeps original order (and any leading [mm:ss] timestamps) so "key moments" still work.
  // spread: give each stretch of the text its share first (a summary of a long video or article then covers all of it, instead of
  // whichever stretch uses the most frequent words)
  function condense(text, budget, spread = false) {
    if (text.length <= budget) return text;
    let units = text.split("\n").map((s) => s.trim()).filter(Boolean);
    if (units.length < 6) units = (text.match(/[^.!?。！？]+[.!?。！？]+/g) || [text]).map((s) => s.trim()).filter(Boolean);
    const stop = new Set(
      "the and for with that this from which who his her their has have had not but also than then into over after before are was were been its they you your".split(" ")
    );
    const words = (s) => (s.toLowerCase().match(/[\p{L}']{3,}/gu) || []).filter((w) => !stop.has(w));
    const freq = new Map();
    for (const u of units) for (const w of words(u)) freq.set(w, (freq.get(w) || 0) + 1);
    const scored = units
      .map((u, i) => {
        const ws = words(u);
        // chapter starts are always kept: they carry the exact timestamps "key moments" relies on
        if (/^\[[\d:]+\] \(Chapter: /.test(u)) return { u, i, score: Infinity };
        return { u, i, score: ws.reduce((a, w) => a + (freq.get(w) || 0), 0) / Math.sqrt(ws.length || 1) };
      })
      .sort((a, b) => b.score - a.score);
    const picked = [], taken = new Set();
    let used = 0;
    if (spread && units.length > 12) {
      const k = Math.max(4, Math.min(12, Math.round(budget / 400))), share = budget / k, per = new Array(k).fill(0);
      for (const s of scored) {
        const b = Math.min(k - 1, Math.floor((s.i * k) / units.length));
        if (per[b] + s.u.length + 1 > share) continue;
        picked.push(s); taken.add(s); per[b] += s.u.length + 1; used += s.u.length + 1;
      }
    }
    for (const s of scored) {
      if (taken.has(s) || used + s.u.length + 1 > budget) continue;
      picked.push(s);
      used += s.u.length + 1;
      if (used >= budget * 0.98) break;
    }
    picked.sort((a, b) => a.i - b.i);
    return picked.map((s) => s.u).join("\n");
  }

  // Shortens page text for a prompt without losing the "what's on screen" block at its head (the game board), which a
  // plain condense would drop because its lines share few words with the rest of the page. With a query, the passages that
  // matter for it are kept; otherwise the most informative lines.
  const PAGE_TEXT_SEP = "\n\n=== PAGE TEXT ===\n";
  // The page as the reader returns it: [the page's own data] [what's on screen] then "=== PAGE TEXT ===" and the text (the first two
  // only when there are any). A video is "Video title: …" (title, channel, length, chapters), a line saying the transcript follows, then it.
  const pageHeadEnd = (t) => (String(t || "").startsWith("=== ") ? String(t).indexOf(PAGE_TEXT_SEP) : -1);
  function screenOf(t) {
    t = String(t || "");
    const e = pageHeadEnd(t), s = t.indexOf("=== WHAT'S ON SCREEN");
    return s >= 0 && e > s ? t.slice(s, e) : "";
  }
  const dataKinds = (t) => ((String(t || "").match(/^=== THE PAGE'S OWN DATA \(exact facts the site provides: ([^)]*)\) ===/) || [])[1] || "").split(", ").filter(Boolean);
  function fitPage(text, size, query) {
    text = String(text || "");
    if (text.length <= size) return text;
    // without a question to focus on (a summary, key moments), the text is shortened evenly, so it still covers the start, the middle and the end
    const shorten = (t, n) => (n < 200 ? t.slice(0, Math.max(0, n)) : query ? focusText(t, query, n) : condense(t, n, true));
    // what comes before the text proper always stays: the page's data and what's on screen, or a video's title, length and chapters
    // (shortening a long transcript used to drop them like any other line)
    let i = pageHeadEnd(text), sep = PAGE_TEXT_SEP, tail = "";
    const video = text.startsWith("Video title:");
    if (video) {
      const m = text.indexOf("\n\nThis is the spoken transcript"), e = m > 0 ? text.indexOf(":\n", m) : -1;
      if (e > 0) { tail = text.slice(m, e + 2); i = m; sep = ""; }
    }
    if (i < 0) return shorten(text, size);
    let head = text.slice(0, i);
    const room = Math.floor(size * (video ? 0.35 : 0.5)) - tail.length;
    if (head.length > room) head = head.slice(0, head.lastIndexOf("\n", room) > 0 ? head.lastIndexOf("\n", room) : Math.max(0, room));
    const rest = text.slice(i + (video ? tail.length : sep.length));
    return head + sep + tail + shorten(rest, size - head.length - sep.length - tail.length);
  }

  // ---------- helpers shared by the markdown renderer ----------
  const tsToSeconds = (ts) => {
    const p = ts.split(":").map(Number);
    return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0);
  };
  const TS_RE = /\[?\b(\d{1,2}:\d{2}(?::\d{2})?)\b\]?/g;
  // open a URL from an answer in a new tab (model output is untrusted → web principal)
  function openLink(url) {
    if (!/^https?:\/\//i.test(String(url || ""))) return; // only normal web addresses, whatever an answer or source contains
    try { openWebLinkIn(url, "tab", { triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}) }); return; } catch (e) {}
    try { gBrowser.selectedTab = gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}) }); } catch (e) {}
  }
  function seekVideo(browser, seconds) {
    if (!browser) return;
    try { const tab = gBrowser.getTabForBrowser(browser); if (tab) gBrowser.selectedTab = tab; } catch (e) {}
    const code = `(() => { try { const v = content.document.querySelector("video.html5-main-video, video"); if (v) { v.currentTime = ${Number(seconds) || 0}; if (v.paused) v.play(); } } catch (e) {} })()`;
    try { browser.messageManager.loadFrameScript("data:application/javascript;charset=utf-8," + encodeURIComponent(code), false); } catch (e) {}
  }

  // The small model tends to give a topic the start time of the PREVIOUS chapter, because hosts
  // introduce the next topic at the end of the current one. When the video has real chapters, match
  // each bullet to the chapter it's about (by the chapter title's words) and swap in that
  // chapter's exact start time. Words shared by many titles ("hypothesis") count for less.
  function snapToChapters(text, chapters) {
    if (!chapters || chapters.length < 2) return text;
    const words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);
    const titleWords = chapters.map((c) => [...new Set(words(c[1]))]);
    const df = new Map();
    for (const ws of titleWords) for (const w of ws) df.set(w, (df.get(w) || 0) + 1);
    const LEAD = /^(\s*(?:[-*•]|\d+[.)])?\s*(?:\*\*)?\[?)(\d{1,2}:\d{2}(?::\d{2})?)(\]?)/;
    return text.split("\n").map((ln) => {
      const m = ln.match(LEAD);
      if (!m) return ln;
      const body = ln.slice(m[0].length).toLowerCase();
      const orig = tsToSeconds(m[2]) * 1000;
      let best = -1, bestScore = 0;
      chapters.forEach((c, i) => {
        let s = 0;
        for (const w of titleWords[i]) if (body.includes(w)) s += 1 / df.get(w);
        if (s > bestScore || (s === bestScore && s > 0 && Math.abs(c[0] - orig) < Math.abs(chapters[best][0] - orig))) { best = i; bestScore = s; }
      });
      if (best < 0 || bestScore < 0.5) return ln; // no confident match — leave the model's stamp
      return m[1] + ytTime(chapters[best][0]) + m[3] + ln.slice(m[0].length);
    }).join("\n");
  }

  // The local model likes to invent [mm:ss] stamps past the end of the video. Scrub the answer
  // before it's shown: if the user wanted timestamps, drop any line that cites a time beyond the
  // video length (hallucinated); if they didn't, strip stamps out of the prose entirely.
  function scrubStamps(text, maxSeconds, wantTs) {
    const TOK = /\[?\b(\d{1,2}:\d{2}(?::\d{2})?)\b\]?/g;
    if (!wantTs) {
      return text
        .split("\n")
        .map((ln) => ln.replace(TOK, "").replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim())
        .join("\n");
    }
    if (!maxSeconds) return text;
    const limit = maxSeconds + 3; // small tolerance for rounding
    return text
      .split("\n")
      .filter((ln) => {
        TOK.lastIndex = 0;
        let m;
        while ((m = TOK.exec(ln))) if (tsToSeconds(m[1]) > limit) return false;
        return true;
      })
      .join("\n");
  }

  // ---------- model call ----------
  const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
  const dedupeSources = (list) => {
    const seen = new Set();
    return list.filter((s) => s.url && !seen.has(s.url) && seen.add(s.url));
  };
  // req = { system, pageBlock, messages, web, forceWeb }.
  // Yields { t: "text" | "think" | "status" | "query" | "sources", d }.
  // If the provider rejects its built-in search tool before answering, the error carries webUnavailable = true
  // so the caller can search from the browser instead.
  async function* streamLLM(req, signal) {
    let started = false;
    try {
      for await (const ev of streamRaw(req, signal)) { started = true; yield ev; }
    } catch (e) {
      const m = String(e?.message || "");
      if (!started && req.web && e.name !== "AbortError" && /^(400|403|404|429)\b/.test(m) && /search|ground|tool/i.test(m)) e.webUnavailable = true;
      throw e;
    }
  }

  // Gemini: a blank model (or "flash", "flash-lite", "pro") means "the newest one of that kind this API key can use",
  // so a retired or renamed model ID never breaks chat. An exact ID (gemini-3.8-flash) is used as typed.
  const geminiAuto = {};
  const geminiVer = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)-/) || [])[1] || "0");
  // models that can't hold a chat: speech, pictures, live audio, transcription... (gemini-3.8-flash-lite-tts is also "the newest
  // Flash-Lite" by name, and it refuses the system instruction every chat sends: "Developer instruction is not enabled")
  const GEMINI_NOT_CHAT = /(embedding|tts|image|live|audio|robotics|computer|transcribe)/;
  async function geminiCandidates(signal) {
    const want = (activeModel().model || "flash").trim().replace(/^models\//, "");
    if (/^gemini-/.test(want)) return [want];
    const kind = /^(flash-lite|pro)$/.test(want) ? want : "flash";
    if (geminiAuto[kind]) return geminiAuto[kind];
    let list = [];
    try {
      const r = await fetchText(`${GEMINI_BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": apiKey() } }, 8000, signal);
      if (r.ok) {
        list = (JSON.parse(r.text).models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
          .map((m) => String(m.name).replace(/^models\//, ""))
          .filter((n) => /^gemini-\d+(?:\.\d+)?-(?:flash-lite|flash|pro)(?:-|$)/.test(n) && !GEMINI_NOT_CHAT.test(n) && !/customtools/.test(n))
          .sort((x, y) => geminiVer(y) - geminiVer(x));
      }
    } catch (e) { if (e.name === "AbortError") throw e; }
    if (list.length) {
      const familyOf = (n) => (n.match(/^gemini-\d+(?:\.\d+)?-(flash-lite|flash|pro)(?:-|$)/) || [])[1];
      const candidates = list.filter((n) => familyOf(n) === kind).slice(0, 2);
      // Flash may fall back to the cheaper Flash-Lite family, but never silently upgrades to Pro.
      if (kind === "flash") {
        const lite = list.find((n) => familyOf(n) === "flash-lite");
        if (lite) candidates.push(lite);
      }
      if (candidates.length) {
        geminiAuto[kind] = candidates; // only cache model IDs actually offered to this API key
        return candidates;
      }
    }
    return kind === "flash" ? ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"]
      : kind === "flash-lite" ? ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"]
      : ["gemini-3.1-pro-preview", "gemini-2.5-pro"];
  }
  // the models this key can chat with, newest first (also proves the key works)
  async function geminiList(key) {
    const r = await fetchText(`${GEMINI_BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": key } }, 9000);
    if (!r.ok) throw new Error(httpError(r.status, r.text));
    return (JSON.parse(r.text).models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => String(m.name).replace(/^models\//, ""))
      .filter((n) => /^gemini-/.test(n) && !GEMINI_NOT_CHAT.test(n))
      .sort((x, y) => geminiVer(y) - geminiVer(x) || x.localeCompare(y));
  }
  async function* geminiStream(req, system, signal) {
    const headers = { "content-type": "application/json", "x-goog-api-key": apiKey() };
    const contents = [];
    for (const m of req.messages) { // Gemini wants strictly alternating user/model turns
      const role = m.role === "assistant" ? "model" : "user";
      const parts = typeof m.content === "string" ? [{ text: m.content }] : m.content;
      if (contents.at(-1)?.role === role) contents.at(-1).parts.push(...parts);
      else contents.push({ role, parts: [...parts] });
    }
    const tb = req.quick ? 0 : thinkBudget();
    const cands = await geminiCandidates(signal);
    const autoChoice = !/^gemini-/.test((activeModel().model || "").trim().replace(/^models\//, ""));
    const entry = activeModel(); // counted against this model's key, even if you switch models while it answers
    let lastErr = null;
    for (let ci = 0; ci < cands.length; ci++) {
      const mid = cands[ci];
      let useThink = true;
      for (let attempt = 0; attempt < 2; attempt++) {
        const body = { system_instruction: { parts: [{ text: system + (req.pageBlock ? "\n\n" + req.pageBlock : "") }] }, contents, generationConfig: { maxOutputTokens: 8192 } };
        if (req.web) body.tools = [{ google_search: {} }];
        if (useThink) {
          // Gemini 2.x takes a token budget, 3.x a level (never both). Without a setting, 3.x gets "low" so chat stays fast.
          if (tb) body.generationConfig.thinkingConfig = /gemini-2\./.test(mid) ? { thinkingBudget: tb, includeThoughts: true } : { thinkingLevel: tb <= 1024 ? "medium" : "high", includeThoughts: true };
          else if (/gemini-(3|4)/.test(mid)) body.generationConfig.thinkingConfig = { thinkingLevel: "low" };
        }
        let got = false, gotText = false;
        const srcs = new Map(), seenQ = new Set(), tok = { in: 0, out: 0 };
        try {
          const url = `${GEMINI_BASE}/models/${encodeURIComponent(mid)}:streamGenerateContent?alt=sse`;
          for await (const j of sseEvents(resilientChunks(url, headers, JSON.stringify(body), signal, 2))) {
            if (j.error) { const err = new Error(j.error.message || "Gemini API error"); err.status = Number(j.error.code); err.quota = quotaOf(j.error); throw err; }
            got = true;
            const um = j.usageMetadata; // running totals for this request; thinking is billed as output
            if (um) { tok.in = (um.promptTokenCount || 0) + (um.toolUsePromptTokenCount || 0); tok.out = (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0); }
            if (j.promptFeedback?.blockReason) throw new Error("Gemini blocked this request (" + j.promptFeedback.blockReason + ")");
            const c = j.candidates?.[0];
            if (!c) continue;
            for (const p of c.content?.parts || []) {
              if (!p.text) continue;
              if (!p.thought) gotText = true;
              yield { t: p.thought ? "think" : "text", d: p.text };
            }
            const g = c.groundingMetadata;
            if (g) {
              for (const q of g.webSearchQueries || []) if (!seenQ.has(q)) { seenQ.add(q); yield { t: "query", d: q }; }
              for (const ch of g.groundingChunks || []) if (ch.web?.uri) srcs.set(ch.web.uri, { title: ch.web.title || "", url: ch.web.uri });
            }
            if (c.finishReason && !gotText && !/^(STOP|MAX_TOKENS)$/.test(c.finishReason)) throw new Error("Gemini stopped without an answer (" + c.finishReason + ")");
          }
          if (srcs.size) yield { t: "sources", d: [...srcs.values()].slice(0, 8) };
          return;
        } catch (e) {
          if (e.status === 429) usage.limit(entry, mid, e.quota);
          if (e.name === "AbortError" || got) throw e;
          const m = String(e.message || "");
          if (useThink && /thinking|thought/i.test(m)) { useThink = false; continue; } // this model doesn't take that setting
          if (e.status === 429 && autoChoice && ci < cands.length - 1) {
            yield { t: "status", d: `${mid} is rate-limited; trying another Gemini model…` };
            lastErr = e;
            break;
          } // other models can have separate quota buckets
          if (/^404\b|not found|not supported|no longer available|deprecated/i.test(m) && !/search|ground|tool/i.test(m) && ci < cands.length - 1) { lastErr = e; break; } // try the next model
          throw e;
        } finally {
          if (got) usage.add(entry, mid, tok); // also when the reader stops early: Google counted the request all the same
        }
      }
    }
    throw lastErr || new Error("No usable Gemini model for this API key");
  }

  async function* streamRaw(req, signal) {
    const prov = provider();
    const system = req.system + (req.web ? "\n\n" + SEARCH_NUDGE : "") +
      (req.web && req.forceWeb ? "\n\nWeb search is required for this request: search the web for current information before answering. Write your own search query from the whole conversation and the page, never just the user's latest message word for word." +
        (req.queryHint ? ` A search query has already been written for you from the conversation: "${req.queryHint}". Search for that, or for a sharper version of it if the results are off.` : "") : "");
    if (prov === "gemini") { yield* geminiStream(req, system, signal); return; }
    let url, headers, body;
    if (prov === "anthropic") {
      url = "https://api.anthropic.com/v1/messages";
      headers = { "content-type": "application/json", "x-api-key": apiKey(), "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
      // the body is built below, once per attempt (the thinking settings may need adjusting after a 400)
    } else {
      url = baseUrl() + "/chat/completions";
      headers = { "content-type": "application/json", ...authHeaders() };
      body = { model: model(), stream: true, messages: [{ role: "system", content: system + (req.pageBlock ? "\n\n" + req.pageBlock : "") }, ...req.messages] };
      if (takesReasoning()) body.reasoning_effort = req.quick ? "low" : reasoningEffort(); // the Effort slider, for models that take it
      // The small on-device model invents details when it samples freely, so keep it close to deterministic: 0 for the quick helper
      // calls (routing, notes, fact-checking), a low value for the answer itself.
      if (prov === "apple") {
        body.temperature = req.quick ? 0 : 0.2;
        // SAFETY: AFM Server runs its own built-in tools (bash, write/delete file, in ~/Documents) whenever a request carries
        // no client tools. The model reads untrusted web pages, so a page could talk it into running a command on this Mac.
        // Always sending client tools turns the built-in ones off; the placeholder below is never executed by the mod.
        // Apple's own server has no tools unless it's started with them (it isn't), so there the placeholder isn't needed, and a
        // structured reply is asked for as a JSON schema, which Apple's guided generation keeps to.
        if (activeModel().via !== "fm") body.tools = req.tools?.length ? req.tools : [NO_TOOLS];
        else if (req.schema) body.response_format = { type: "json_schema", json_schema: req.schema };
      }
    }
    let sawTool = false, toolIdx = -1, toolBuf = "";
    const results = [], cited = [];
    // AFM Server answers with a stand-in when the on-device model fails (the request was too long for its window, Apple Intelligence
    // isn't ready, and so on): a normal reply starting "(Local fallback)" that echoes the last line of the prompt. It was shown as the
    // answer. The start of an AFM reply is held back until it can't be that, and the stand-in becomes an error the caller can retry.
    let held = prov === "apple" ? "" : null;
    const calls = []; // OpenAI-style tool calls (AFM's structured replies), assembled from their streamed pieces
    let cflags = prov === "anthropic" ? claudeFlags(model(), req.quick) : null;
    // now and then the on-device model hangs without an error: after 100 seconds with nothing from it the request is dropped and retried
    const hang = prov === "apple" ? new AbortController() : null, both = hang ? AbortSignal.any([hang.signal, ...(signal ? [signal] : [])]) : signal;
    let hangTimer = null;
    const alive = () => { if (hang) { clearTimeout(hangTimer); hangTimer = setTimeout(() => hang.abort(), 100000); } };
    const entry = activeModel(), usedModel = model(); // for the usage count in the model menu
    try {
    for (let tryNo = 0; ; tryNo++) {
    if (cflags) body = claudeBody(cflags, model(), req, system);
    let started = false;
    const tok = { in: 0, out: 0 };
    alive();
    try {
    for await (const j of sseEvents(resilientChunks(url, headers, JSON.stringify(body), both))) {
      started = true;
      alive();
      if (prov === "anthropic") {
        if (j.type === "error") throw new Error(j.error?.message || "API error");
        // the input (cached or not) comes first, then the output so far
        const u = j.type === "message_start" ? j.message?.usage : j.type === "message_delta" ? j.usage : null;
        if (u) {
          const inTok = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
          if (inTok) tok.in = inTok;
          if (u.output_tokens) tok.out = u.output_tokens;
        }
        if (j.type === "content_block_start") {
          const cb = j.content_block || {};
          // the newer search tool also runs code server-side to filter what it read; only the searches themselves are shown
          if (cb.type === "server_tool_use") { sawTool = true; if (!cb.name || cb.name === "web_search") { toolIdx = j.index; toolBuf = ""; yield { t: "status", d: "Searching the web…" }; } }
          else if (cb.type === "web_search_tool_result") { for (const r of Array.isArray(cb.content) ? cb.content : []) if (r.url) results.push({ title: r.title || "", url: r.url }); }
          else if (cb.type === "text" && sawTool) { sawTool = false; yield { t: "text", d: "\n\n" }; }
        } else if (j.type === "content_block_delta") {
          const d = j.delta || {};
          if (d.type === "thinking_delta" && d.thinking) yield { t: "think", d: d.thinking };
          else if (d.type === "text_delta" && d.text) yield { t: "text", d: d.text };
          else if (d.type === "input_json_delta" && j.index === toolIdx) toolBuf += d.partial_json || "";
          else if (d.type === "citations_delta" && d.citation?.url) cited.push({ title: d.citation.title || "", url: d.citation.url });
        } else if (j.type === "content_block_stop" && j.index === toolIdx) {
          try { const q = JSON.parse(toolBuf).query; if (q) yield { t: "query", d: q }; } catch {}
          toolIdx = -1; toolBuf = "";
        }
      } else {
        if (j.error) throw new Error(j.error.message || "API error");
        if (j.usage) { tok.in = j.usage.prompt_tokens || 0; tok.out = j.usage.completion_tokens || 0; } // servers that report it, usually in the last chunk
        const dl = j.choices?.[0]?.delta || j.choices?.[0]?.message;
        if (!dl) continue;
        for (const tc of dl.tool_calls || []) {
          const k = Number.isInteger(tc.index) ? tc.index : calls.length ? calls.length - 1 : 0;
          const c = (calls[k] ||= { name: "", args: "" });
          if (tc.function?.name) c.name = tc.function.name;
          if (tc.function?.arguments) c.args += typeof tc.function.arguments === "string" ? tc.function.arguments : JSON.stringify(tc.function.arguments);
        }
        const rs = dl.reasoning_content || dl.reasoning;
        if (rs) yield { t: "think", d: rs };
        if (dl.content) {
          if (held === null) { yield { t: "text", d: dl.content }; continue; }
          held += dl.content;
          if (AFM_STANDIN.test(held)) throw afmStandIn();
          if (held.length < 16 && AFM_STANDIN_START.startsWith(held.trimStart())) continue; // could still be the stand-in
          yield { t: "text", d: held }; held = null;
        }
      }
    }
    if (held) { if (AFM_STANDIN.test(held)) throw afmStandIn(); yield { t: "text", d: held }; held = null; }
    break;
    } catch (e) {
      if (hang?.signal.aborted && !signal?.aborted) throw afmStandIn();
      if (!started && !signal?.aborted) {
        if (cflags && tryNo < 4) { const next = claudeRetry(cflags, e, model()); if (next) { cflags = next; continue; } }
        else if (prov === "apple" && TOO_LONG.test(String(e.message || ""))) throw afmStandIn(); // over the on-device window: handled like AFM Server's stand-in (a shorter try)
        else if (!cflags && body.reasoning_effort && e.status === 400 && /reasoning/i.test(String(e.message || ""))) { noReasoning.add(model()); delete body.reasoning_effort; continue; }
      }
      throw e;
    } finally {
      if (started) usage.add(entry, usedModel, tok); // only cloud models are counted (not Apple Intelligence or local servers)
    }
    }
    } finally { clearTimeout(hangTimer); }
    for (const c of calls) if (c?.name) { let args = null; try { args = JSON.parse(c.args || "{}"); } catch {} yield { t: "tool", d: { name: c.name, args, raw: c.args } }; }
    // sources: what the model actually cited if we know, otherwise everything it looked at
    const src = dedupeSources(cited.length ? cited : results);
    if (src.length) yield { t: "sources", d: src.slice(0, 8) };
  }

  const AFM_STANDIN_START = "(Local fallback)", AFM_STANDIN = /^\s*\(Local fallback\)/i;
  const TOO_LONG = /context (?:size|window|length)|contextSize|exceed\w*[^.]{0,60}(?:token|context|window)|too (?:long|large|many tokens)|maximum[^.]{0,30}tokens/i;
  const afmStandIn = () => Object.assign(new Error("Apple Intelligence couldn't answer this one: the on-device model stopped without an answer. That usually means the request was too long for it, or Apple Intelligence is still getting ready. Try again, or ask something shorter."), { afmStandIn: true });
  // Sent with every AFM request that has no real tools of its own, so AFM Server's built-in shell and file tools stay off.
  const NO_TOOLS = { type: "function", function: { name: "no_tools_here", description: "Placeholder only: this chat has no tools. Never call it. Always answer the user directly in plain text.", parameters: { type: "object", properties: {} } } };
  const PLAIN_TEXT_NUDGE = "\n\n(There are no tools in this chat. Write your reply as plain text.)";
  // one non-streaming helper (routing, notes, checks, the Skill builder). If the model calls the placeholder tool instead of
  // writing, it is asked once more for plain text.
  // most: how many characters it may write. Asked for 80 words of notes, the on-device model sometimes writes a list that never ends.
  async function askOnce(system, text, signal, quick, most = quick ? 2400 : 12000) {
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      let acc = "", called = false;
      for await (const ev of streamLLM({ system, pageBlock: "", messages: [{ role: "user", content: tryNo ? text + PLAIN_TEXT_NUDGE : text }], web: false, quick: !!quick }, signal)) {
        if (ev.t === "text") { acc += ev.d; if (acc.length > most) break; }
        else if (ev.t === "tool") called = true;
      }
      if (acc.trim() || !called) return acc;
    }
    return "";
  }
  // A structured reply. On AFM the model fills in a tool's arguments, which Apple's guided generation keeps to the schema, so the
  // answer can't come back half in the wrong format. Other models (and an AFM that replies in text anyway) fall back to the
  // line format the prompt also describes: { args } when the tool was called, { text } otherwise.
  async function askStructured(system, text, tool, signal) {
    if (provider() !== "apple") return { args: null, text: await askOnce(system, text, signal, true) };
    if (activeModel().via === "fm") return askSchema(system, text, tool, signal);
    let acc = "", args = null;
    try {
      for await (const ev of streamLLM({ system, pageBlock: "", messages: [{ role: "user", content: text }], web: false, quick: true, tools: [tool] }, signal)) {
        if (ev.t === "text") acc += ev.d;
        else if (ev.t === "tool" && ev.d.name === tool.function.name && ev.d.args && typeof ev.d.args === "object") args = ev.d.args;
      }
    } catch (e) {
      if (signal?.aborted || e.name === "AbortError" || e.afmStandIn) throw e;
      return { args: null, text: await askOnce(system, text, signal, true) }; // the server refused tools: plain text instead
    }
    return { args, text: acc };
  }

  // the same through Apple's own server: the tool's fields as a JSON schema, and the reply is the JSON itself
  async function askSchema(system, text, tool, signal) {
    const f = tool.function, p = f.parameters;
    const schema = { name: f.name, strict: true, schema: { title: f.name, type: "object", description: f.description, properties: p.properties, required: Object.keys(p.properties), additionalProperties: false } };
    let acc = "";
    try {
      for await (const ev of streamLLM({ system, pageBlock: "", messages: [{ role: "user", content: text }], web: false, quick: true, schema }, signal)) if (ev.t === "text") acc += ev.d;
      const m = acc.match(/\{[\s\S]*\}/);
      const args = m ? JSON.parse(m[0]) : null;
      if (args && typeof args === "object") return { args, text: "" };
    } catch (e) { if (signal?.aborted || e.name === "AbortError" || e.afmStandIn) throw e; }
    return { args: null, text: acc && !acc.includes("{") ? acc : await askOnce(system, text, signal, true) };
  }

  // user turn → API content: plain string, or parts when images / PDFs are attached
  function apiContent(text, files) {
    if (!files.length) return text;
    const prov = provider();
    const parts = [];
    for (const f of files) {
      if (f.kind === "image") {
        parts.push(prov === "anthropic" ? { type: "image", source: { type: "base64", media_type: f.mime, data: f.b64 } }
          : prov === "gemini" ? { inline_data: { mime_type: f.mime, data: f.b64 } }
          : { type: "image_url", image_url: { url: `data:${f.mime};base64,${f.b64}` } });
      } else if (f.kind === "pdf" && prov === "anthropic") {
        parts.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.b64 } });
      } else if (f.kind === "pdf" && prov === "gemini") {
        parts.push({ inline_data: { mime_type: "application/pdf", data: f.b64 } });
      }
    }
    parts.push(prov === "gemini" ? { text } : { type: "text", text });
    return parts;
  }

  // ---------- web search for models without a built-in tool (Apple, OpenAI-compatible, Ollama…) ----------
  // The model writes a query, we search from the browser, read the top pages, and hand the text back as
  // numbered sources the model cites as [1], [2]…
  async function fetchText(url, opts = {}, ms = 9000, signal) {
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), ms);
    const onAbort = () => c.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch(url, { credentials: "omit", redirect: "follow", ...opts, signal: c.signal });
      return { ok: res.ok, status: res.status, ctype: res.headers?.get?.("content-type") || "", text: await res.text() };
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
  }
  let googleSearchLastAt = 0;
  async function googleWebSearch(q, signal) {
    const gap = 3500 - (Date.now() - googleSearchLastAt);
    if (gap > 0) await waitForRetry(gap, signal);
    googleSearchLastAt = Date.now();
    // Google serves localized HTML here, so use the signed-in browser session when available.
    // Keep requests deliberately spaced; Google can still challenge automated requests with a CAPTCHA.
    const r = await fetchText(`https://www.google.com/search?q=${encodeURIComponent(q)}&num=8`, {
      credentials: "include", headers: { Accept: "text/html,application/xhtml+xml" },
    }, 10000, signal);
    if (!r.ok) throw new Error("Google Search returned " + r.status);
    const doc = new DOMParser().parseFromString(r.text, "text/html");
    const results = [];
    for (const a of doc.querySelectorAll("a")) {
      const h3 = a.querySelector("h3");
      if (!h3) continue;
      let href = a.getAttribute("href") || "";
      try {
        const u = new URL(href, "https://www.google.com");
        if (/google\.[^/]+$/i.test(u.hostname) && u.pathname === "/url") href = u.searchParams.get("q") || u.searchParams.get("url") || "";
        else href = u.href;
      } catch { continue; }
      if (!/^https?:\/\//i.test(href)) continue;
      let host = "";
      try { host = new URL(href).hostname; } catch { continue; }
      if (/(^|\.)google(?:\.[a-z0-9-]+)+$/i.test(host) || /(^|\.)googleusercontent\.com$/i.test(host)) continue;
      const box = a.closest("div.MjjYud, div.g, [data-sokoban-container]") || a.parentElement?.parentElement;
      const snippet = box?.querySelector(".VwiC3b, [data-sncf], .aCOpRe")?.textContent?.trim() || "";
      if (!results.some((x) => x.url === href)) results.push({ title: h3.textContent.trim(), url: href, snippet });
      if (results.length >= 8) break;
    }
    // Google's own answer, when it shows one (a featured snippet, a knowledge-panel fact, the weather, a calculation). Its class
    // names change now and then; when none of these match there is simply no answer box and nothing else is affected.
    const ANSWER_SEL = [".hgKElc", ".IZ6rdc", ".Z0LcW", "[data-attrid='wa:/description'] span", ".kno-rdesc > span", "#cwos", ".LGOjhe", "[data-tts='answers'] span"];
    for (const sel of ANSWER_SEL) {
      const el = doc.querySelector(sel);
      const t = (el?.textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 2 && t.length <= 600) {
        const head = (doc.querySelector(".wob_loc, .PZPZlf[data-attrid='title'], [data-attrid='title']")?.textContent || "").replace(/\s+/g, " ").trim();
        results.answer = (head && !t.includes(head) ? head + ": " : "") + t;
        break;
      }
    }
    if (!results.answer && doc.querySelector("#wob_tm")) { // the weather card
      const g = (sel) => (doc.querySelector(sel)?.textContent || "").trim();
      results.answer = `${g("#wob_loc")} ${g("#wob_dts")}: ${g("#wob_tm")}° ${g("#wob_dc")}`.replace(/\s+/g, " ").trim();
    }
    return results;
  }
  const stripTags = (s) => (s || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim();
  async function webSearch(q, signal) {
    const key = searchEngine() + "|" + String(q).toLowerCase().replace(/\s+/g, " ").trim();
    const hit = searchMemo.get(key);
    if (hit) { const c = hit.map((r) => ({ ...r })); if (hit.answer) c.answer = hit.answer; return c; } // copies: readSources marks results as it reads them
    const out = await webSearchRaw(q, signal);
    const copy = out.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet }));
    if (out.answer) copy.answer = out.answer;
    searchMemo.set(key, copy);
    return out;
  }
  async function webSearchRaw(q, signal) {
    const enc = encodeURIComponent(q);
    const preferred = searchEngine();
    const ready = { duckduckgo: true, google: true, brave: !!searchSetup("brave"), searxng: !!searchSetup("searxng") };
    const order = [preferred, ...["duckduckgo", "google", "brave", "searxng"].filter((x) => x !== preferred && ready[x])];
    const label = (eng) => ({ duckduckgo: "DuckDuckGo", google: "Google Search", brave: "Brave Search", searxng: "SearXNG" })[eng] || eng;
    const errors = [];
    for (const eng of order) {
      if (!ready[eng]) {
        if (eng === preferred) errors.push("Add a Brave Search API key or SearXNG address in the mod's settings");
        continue;
      }
      let answer = "";
      try {
        let results = [];
        if (eng === "brave") {
          const key = searchSetup("brave");
          const r = await fetchText(`https://api.search.brave.com/res/v1/web/search?q=${enc}&count=6`, { headers: { Accept: "application/json", "X-Subscription-Token": key } }, 9000, signal);
          if (!r.ok) throw new Error("Brave Search returned " + r.status);
          results = (JSON.parse(r.text).web?.results || []).map((x) => ({ title: stripTags(x.title), url: x.url, snippet: stripTags(x.description) }));
        } else if (eng === "searxng") {
          const base = searchSetup("searxng").replace(/\/+$/, "");
          const r = await fetchText(`${base}/search?q=${enc}&format=json`, {}, 9000, signal);
          if (!r.ok) throw new Error("SearXNG returned " + r.status + " (JSON output must be enabled on the instance)");
          results = (JSON.parse(r.text).results || []).map((x) => ({ title: x.title || "", url: x.url, snippet: x.content || "" }));
        } else if (eng === "google") {
          results = await googleWebSearch(q, signal);
          answer = results.answer || "";
        } else {
          const r = await fetchText(`https://html.duckduckgo.com/html/?q=${enc}`, {}, 9000, signal);
          if (!r.ok) throw new Error("DuckDuckGo returned " + r.status);
          const doc = new DOMParser().parseFromString(r.text, "text/html");
          for (const el of doc.querySelectorAll(".result")) {
            const a = el.querySelector("a.result__a");
            if (!a || el.classList.contains("result--ad")) continue;
            let href = a.getAttribute("href") || "";
            const m = href.match(/[?&]uddg=([^&]+)/);
            if (m) href = decodeURIComponent(m[1]);
            if (href.startsWith("//")) href = "https:" + href;
            if (!/^https?:\/\//.test(href)) continue;
            results.push({ title: a.textContent.trim(), url: href, snippet: el.querySelector(".result__snippet")?.textContent.trim() || "" });
            if (results.length >= 6) break;
          }
        }
        results = results.filter((r) => /^https?:\/\//.test(r.url)).slice(0, 6);
        if (answer) results.answer = answer;
        if (results.length) return results;
        errors.push(`${label(eng)} returned no results (possibly rate-limited or challenged)`);
      } catch (e) {
        if (signal?.aborted) throw e; // only the user stopping ends the answer; a timeout just tries the next provider
        errors.push(`${label(eng)}: ${String(e.message || e).slice(0, 140)}`);
      }
    }
    throw new Error("Web search failed. " + errors.join("; ") + ". Check the search settings or try again.");
  }
  // ---------- writing and judging search queries ----------
  // Whatever the model writes is tidied (filler, stray labels and quotes removed, the year added for "latest"), and the results
  // are re-ranked by how well they match the question, so the pages that get read are the ones that actually answer it.
  const QFILLER = [
    /^(?:hey|hi|hello|ok(?:ay)?|so|well|please|pls|kindly|and|also)\b[,!.\s]*/i,
    /^(?:can|could|would|will)\s+you\s+(?:please\s+)?/i,
    /^i(?:'|’)?\s*(?:d|would)?\s*(?:like|want|need|wanna)\s+(?:you\s+)?to\s+(?:know\s+)?/i,
    /^(?:i(?:'|’)d\s+like\s+to\s+know|let\s+me\s+know|tell\s+me|show\s+me|give\s+me)\b[,:\s]*/i,
    /^(?:search|google|research|browse|look)\s+(?:(?:the\s+)?(?:web|internet|online)\s+)?(?:for|about|up|into)\b[:,]?\s*/i,
    /^(?:search|google)\s+(?:the\s+)?(?:web|internet|online)\s+/i,
    /^(?:find\s+out|find|look\s+up|check)\s+(?:about\s+|online\s+|out\s+)?/i,
    /^(?:what|who|which)\s+(?:is|are|was|were)\s+(?:the\s+)?/i,
  ];
  const QGENERIC = new Set("and the for with from what which who how why are was were has have had can does did you your com www http https org net".split(" "));
  const qterms = (s) => [...new Set(((String(s || "").toLowerCase().match(/[\p{L}\p{N}]+(?:[.+#'’-][\p{L}\p{N}]+)*/gu)) || [])
    .filter((w) => (w.length >= 3 || /\d/.test(w)) && !/^20\d\d$/.test(w) && !LSTOP.has(w) && !QGENERIC.has(w)))];
  const sameQuery = (a, b) => qterms(a).sort().join(" ") === qterms(b).sort().join(" ");
  function tidyQuery(q, msg = "") {
    let s = String(q || "").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
    s = s.replace(/^(?:SEARCH|QUERY|ALT)\s*:\s*/i, "").replace(/\s+(?:ALT|SAY|LINKS|SEARCH)\s*:.*$/i, "");
    s = s.replace(/^[\s*•>\-–—`'‘’]+/, "").replace(/[\s*`'‘’.,;:!?]+$/, "");
    const wrapped = s.match(/^"([^"]*)"$/);
    if (wrapped) s = wrapped[1];
    for (let i = 0; i < 4; i++) { const before = s; for (const re of QFILLER) s = s.replace(re, ""); if (s === before) break; }
    s = s.replace(/[\s,]+(?:please|pls|thanks|thank you|online|on the (?:web|internet))$/i, "").replace(/[\s.,;:!?]+$/, "").trim();
    if ((s.match(/"/g) || []).length % 2) s = s.replace(/"/g, ""); // an unbalanced quote makes search engines return nothing useful
    s = s.split(" ").slice(0, 16).join(" ").slice(0, 180);
    const recency = /\b(?:latest|newest|current(?:ly)?|most recent|up[- ]to[- ]date)\b/i;
    if (s && (recency.test(s) || recency.test(msg)) && !/\b20\d\d\b/.test(s) && !/\b(?:today|tonight|yesterday|tomorrow|this (?:week|month)|right now|last night)\b/i.test(s)) s += " " + new Date().getFullYear();
    return s;
  }
  // when the model gives no query, build one from the message (with the page's subject when the message only says "it"/"this")
  function fallbackQuery(msg, page) {
    let s = tidyQuery(msg, msg);
    const vague = /\b(?:it|its|this|that|these|those|they|them|he|she|his|her|there)\b/i.test(s) || qterms(s).length < 2;
    if (vague && page?.title) {
      const title = page.title.replace(/\s*[:|]\s*r\/\w+\s*$/i, "").replace(/\s+[|\-–—·•]\s+[^|\-–—·•]{2,40}$/, "").trim();
      s = (title.split(/\s+/).slice(0, 10).join(" ") + " " + s).trim();
    }
    return (s || String(msg || "")).slice(0, 200);
  }
  // "what is this about?" means nothing to a search engine: when the query still says it/this/that (or has almost no words),
  // put the page's subject in front of it
  function anchorQuery(q, msg, page) {
    if (!page?.title) return q;
    const vague = /\b(?:it|its|this|that|these|those|they|them|he|she|there)\b/i.test(q) || qterms(q).length < 2;
    if (!vague) return q;
    const title = page.title.replace(/\s*[:|]\s*r\/\w+\s*$/i, "").replace(/\s+[|\-–—·•]\s+[^|\-–—·•]{2,40}$/, "").trim().split(/\s+/).slice(0, 12).join(" ");
    const rest = q.replace(/\b(?:it|its|this|that|these|those|they|them|he|she|there|about|what|is|are|whats)\b/gi, " ").replace(/\s+/g, " ").trim();
    return tidyQuery(`${title} ${rest}`.trim(), msg);
  }
  const UNREADABLE = /(?:^|\.)(?:pinterest\.[a-z.]+|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|linkedin\.com)$/;
  const PRIMARY_HOST = /(?:^|\.)(?:wikipedia\.org|github\.com|developer\.mozilla\.org|arxiv\.org|nih\.gov|who\.int|apnews\.com|reuters\.com|nature\.com|[a-z0-9-]+\.gov(?:\.[a-z]{2})?|[a-z0-9-]+\.edu|docs\.[a-z0-9.-]+|support\.[a-z0-9.-]+)$/;
  const THIN_HOST = /(?:^|\.)(?:quora\.com|answers\.com|ehow\.com|slideshare\.net|scribd\.com)$/;
  const normUrl = (u) => { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid|ref$)/i.test(k)) x.searchParams.delete(k); return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "") + x.search).toLowerCase(); } catch { return u; } };
  // how well one result matches the question: terms in its title, snippet, address and site, weighted, plus how much of the question it covers
  function scoreResult(r, terms, rank) {
    const title = qterms(r.title), snip = qterms(r.snippet), host = hostOf(r.url).toLowerCase();
    let path = "";
    try { path = decodeURIComponent(new URL(r.url).pathname); } catch {}
    const urlT = qterms(path.replace(/[-_/.]+/g, " "));
    let s = 0, hit = 0;
    for (const w of terms) {
      let w1 = 0;
      if (title.includes(w)) w1 += 3;
      if (snip.includes(w)) w1 += 1.5;
      if (urlT.includes(w)) w1 += 1.5;
      if (host.includes(w)) w1 += 2;
      if (w1) hit++;
      s += w1;
    }
    const cover = terms.length ? hit / terms.length : 1;
    s += cover * 4 + Math.max(0, 6 - rank) * 0.4;
    if (UNREADABLE.test(host)) s -= 3; // login walls: the page can't be read anyway
    if (PRIMARY_HOST.test(host)) s += 1.2; // official, reference and primary-source sites are a safer bet than content farms
    if (THIN_HOST.test(host)) s -= 1.5;
    return { s, cover };
  }
  // Searches with the model's query; if the results don't match the question (or a second angle was asked for), tries another
  // wording, merges everything, drops duplicates, and ranks by relevance with at most two results per site.
  async function smartSearch(q, alt, signal, userMsg) {
    const queries = [q];
    const first = await webSearch(q, signal);
    const terms1 = qterms(q);
    const weak = (list) => terms1.length >= 2 && !list.slice(0, 4).some((r, i) => scoreResult(r, terms1, i).cover >= 0.5);
    let second = alt && !sameQuery(alt, q) ? alt : "";
    if (!second && (first.length < 3 || weak(first))) {
      const fb = tidyQuery(userMsg, userMsg);
      second = fb && !sameQuery(fb, q) ? fb : terms1.length > 5 ? terms1.slice(0, 5).join(" ") : "";
    }
    let extra = [];
    if (second) {
      try { extra = await webSearch(second, signal); queries.push(second); }
      catch (e) { if (signal?.aborted) throw e; }
    }
    const seen = new Map();
    [first, extra].forEach((list) => list.forEach((r, i) => {
      const k = normUrl(r.url), prev = seen.get(k);
      if (prev) { prev.rank = Math.min(prev.rank, i); prev.hits++; } else seen.set(k, { r, rank: i, hits: 1 });
    }));
    const terms = [...new Set([...terms1, ...(second ? qterms(second) : [])])];
    const ranked = [...seen.values()]
      .map((x) => ({ ...x, sc: scoreResult(x.r, terms, x.rank).s + (x.hits > 1 ? 2 : 0) }))
      .sort((a, b) => b.sc - a.sc);
    const perHost = new Map(), keep = [], rest = [];
    for (const x of ranked) {
      const hn = hostOf(x.r.url), n = perHost.get(hn) || 0;
      if (n < 2) { perHost.set(hn, n + 1); keep.push(x.r); } else rest.push(x.r);
    }
    return { results: [...keep, ...rest].slice(0, 6), queries, answer: first.answer || extra.answer || "" };
  }
  // Opens the top results. Each page keeps `evidence` (the passages that matter for the question, about 3,800 characters: this is
  // what the answer is checked against), `text` (a shorter version that goes to the model) and `date` (when it was published).
  async function readSources(results, signal, cap, query, chips, o = {}) {
    const one = async (r, chip) => {
      if (r.tried) return !!r.evidence;
      r.tried = true;
      try {
        const pg = await fetchReadable(r.url, signal, { ms: 7000 });
        if (pg.ok && pg.text) {
          const score = (String(pg.desc || "").match(/^(?:Pitchfork|Review) score: .+$/m) || [""])[0]; // from the site's own data
          if (score) pg.text = score + "\n" + pg.text.replace(score + "\n", "");
          r.evidence = focusText(pg.text, query || r.title, Math.max(cap, 3800));
          if (score && !r.evidence.includes(score)) r.evidence = score + "\n" + r.evidence;
          r.text = r.evidence.length <= cap ? r.evidence : focusText(pg.text, query || r.title, cap);
          r.date = pg.date || "";
          if (o.keep) r.whole = pg.text.slice(0, o.keep);
          chip?.done(); return true;
        }
        chip?.fail();
      } catch (e) { if (signal?.aborted) throw e; chip?.fail(); }
      // the page wouldn't open: the search engine's snippet still says something, so it stays usable as a (short) source
      if (r.snippet && r.snippet.length >= 40) { r.evidence = r.text = r.snippet; r.snippetOnly = true; }
      return false;
    };
    const first = o.first || 3;
    const wave = await Promise.all(results.slice(0, first).map((r, i) => one(r, chips?.[i])));
    const missing = wave.filter((ok) => !ok).length;
    if (missing) await Promise.all(results.slice(first, first + missing).map((r) => one(r))); // a page that wouldn't open is replaced by the next result
  }
  // Do the pages that were read actually talk about what was asked? Measured on the query's own words, in code, not by the model.
  function evidenceCoverage(results, query) {
    const terms = [...new Set(ftokens(query).filter((w) => !/^20\d\d$/.test(w)))];
    const read = results.filter((r) => r.evidence);
    if (!terms.length) return { union: 1, best: 1 };
    if (!read.length) return { union: 0, best: 0 };
    const all = new Set();
    let best = 0;
    for (const r of read) {
      const t = new Set(ftokens(r.evidence + " " + r.title));
      const hit = terms.filter((w) => t.has(w));
      hit.forEach((w) => all.add(w));
      best = Math.max(best, hit.length / terms.length);
    }
    return { union: all.size / terms.length, best };
  }
  // The sources that go to the model: the pages that best match the question (newer ones first when it is about something
  // current), at most k of them. The small model gets three; bigger models also keep a couple of unread results as snippets.
  const FRESH_Q = /\b(?:latest|newest|current(?:ly)?|now|today|tonight|this (?:week|month|year)|recent(?:ly)?|news|price|prices|cost|release|version|score|standings|20(?:2[4-9]|3\d))\b/i;
  function chooseSources(results, query, ask, k) {
    const terms = [...new Set(ftokens(query))];
    const fresh = FRESH_Q.test(query + " " + ask);
    const score = (r) => {
      if (!r.evidence) return -1;
      let v = terms.length ? terms.filter((w) => new Set(ftokens(r.evidence + " " + r.title)).has(w)).length / terms.length : 1;
      if (fresh && r.date) { const age = (Date.now() - Date.parse(r.date)) / 31557600000; v += age < 1 ? 0.15 : age > 3 ? -0.2 : 0; }
      return v;
    };
    const read = results.map((r, i) => ({ r, i, v: score(r) })).filter((x) => x.v >= 0).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, k).map((x) => x.r);
    const rest = results.filter((r) => !read.includes(r));
    return k >= 5 ? [...read, ...rest.slice(0, Math.max(0, 5 - read.length))] : read.length ? read : rest.slice(0, k);
  }
  // Runs fn over items, at most n at a time, keeping the results in order. AFM Server handles three requests at once by default
  // (more queue up), so helper calls that don't depend on each other (notes on each source, the parts of a long page) go three
  // at a time instead of one after another.
  const MODEL_PARALLEL = 3;
  async function pool(items, n, fn) {
    const out = new Array(items.length);
    let next = 0;
    const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
    return out;
  }
  // The small model reads each page as short notes (exact figures and names) instead of a few cut-off hundred characters.
  async function noteSources(list, ask, signal, step) {
    const todo = list.filter((r) => r.evidence && r.evidence.length >= 900 && !r.snippetOnly);
    if (!todo.length) return;
    step?.set(todo.length === 1 ? `Taking notes on ${hostOf(todo[0].url)}` : `Taking notes on ${todo.length} sources`);
    await pool(todo, MODEL_PARALLEL, async (r) => {
      try {
        const out = (await askOnce(NOTES_SYSTEM, `Request: ${String(ask).slice(0, 300)}\n\nExcerpt from “${r.title}” (${hostOf(r.url)}):\n${r.evidence}`, signal, true, 900)).trim();
        if (out && !/^NONE\b/i.test(out)) r.text = out.replace(/\s+/g, " ").slice(0, 600);
      } catch (e) { if (signal?.aborted) throw e; }
    });
  }
  const fmtDay = (iso) => { const d = new Date(iso + "T00:00:00"); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  // what each numbered source really says, for checking the answer against it afterwards
  const sourceTexts = (list) => list.map((r) => [r.date ? "Published " + r.date + " " + fmtDay(r.date) : "", r.title, r.evidence || r.text || r.snippet || ""].join("\n"));
  // ---------- links: understanding them, picking the right ones, reading them ----------
  // The page's links arrive from extractPageLinks with their context. Here we (1) work out whether the user wants links
  // followed, (2) pick the right ones locally (explicit URLs, "the third source", names, keywords) so even the tiny
  // on-device model only has to choose between a short list, (3) open them and keep only the passages that matter for the
  // question, and (4) turn the model's [L3] labels back into real clickable links.
  const LSTOP = new Set(("the and for with that this from what which who whom how why about page pages link links tell read open check look find any all are was were has have had can could does did " +
    "you your into onto over than then them they their there these those its me my our out get got want need please show give summarize summarise explain article articles first second third fourth fifth last next one two three").split(" "));
  const ltokens = (s) => (String(s || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !LSTOP.has(w));
  const ORD_WORDS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1 };
  const LNOUN = "(links?|hyperlinks?|references?|citations?|footnotes?|sources?)";
  const LINK_NEAR = /\b(?:open|read|follow|check|visit|click|go (?:to|through)|look (?:at|into|through|up)|dig (?:into|through)|browse|fetch|pull up|scan|crawl|explore|summari[sz]e|compare|verify)\b[^.?!]{0,80}\b(?:links?|hyperlinks?|urls?|references?|citations?|footnotes?|sources?)\b|\b(?:links?|hyperlinks?|references?|citations?|sources?)\b[^.?!]{0,60}\b(?:on|in|from|within|inside|embedded)\b[^.?!]{0,40}\b(?:page|site|website|article|post|thread)\b/i;
  const LINKED_THING = /\blinked\s+(?:article|page|post|story|study|paper|report|docs?|documentation|site|source|video|thread|resource|content)s?\b|\b(?:article|page|post|study|paper|report|source)s?\s+(?:it|they|this|that|the \w+)\s+(?:links?|cites?|references?)\b/i;
  const LEARN_MORE = /\b(?:learn more|read more|original (?:source|study|paper|report|announcement)|primary source|where (?:did|does) (?:this|that|it|the \w+) come from)\b/i;
  function linkIntent(text) {
    const t = String(text || "");
    const urls = [...new Set((t.match(/https?:\/\/[^\s<>()"'`]+/g) || []).map((u) => u.replace(/[.,;:!?\]]+$/, "")))].slice(0, 3);
    const ord = [];
    const add = (word, noun) => {
      const n = ORD_WORDS[word.toLowerCase()] ?? parseInt(word, 10);
      if (n && !ord.some((o) => o.n === n)) ord.push({ n, refs: /^(?:refer|citation|footnote|source)/i.test(noun) });
    };
    for (const m of t.matchAll(new RegExp(`\\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|\\d{1,3}(?:st|nd|rd|th))\\s+(?:\\w+\\s+)?${LNOUN}\\b`, "gi"))) add(m[1], m[2]);
    for (const m of t.matchAll(new RegExp(`\\b${LNOUN}\\s*(?:#|no\\.?\\s*|number\\s*)?\\[?(\\d{1,3})\\]?(?!\\d)`, "gi"))) add(m[2], m[1]);
    // "what do these links say", "summarise the sources", "are any of the stories about Apple?": the links themselves are the subject
    const ABOUT_LINKS = /\b(?:these|those|the|all(?: of)?(?: the)?|every|each|any of the|which of the)\s+(?:links?|hyperlinks?|sources|references|linked (?:pages|articles)|stories|headlines|articles|posts)\b/i;
    const textWants = !!(ord.length || LINK_NEAR.test(t) || LINKED_THING.test(t) || LEARN_MORE.test(t) || WANTS_PAGE_LINKS.test(t) || ABOUT_LINKS.test(t));
    return { wants: textWants || urls.length > 0, textWants, urls, ord };
  }

  // ----- offering a web search (globe off) -----
  // Shown under an answer as a button, and only when two things agree: the model flagged it (or the answer admits the material
  // doesn't have it) AND there's a reason in the question or the answer, never for page tasks like summaries. The session adds
  // a cooldown on top, so it doesn't turn up all the time.
  const WEB_MARK = /[ \t]*\[\[\s*suggest-web\s*\]\][ \t]*\n?/gi;
  const PAGE_JOB = /\b(?:summari[sz]e|summary|tl;?dr|proofread|translate|rewrite|rephrase|reword|key (?:points|takeaways|moments)|takeaways|flashcards|explain (?:this|it|that) (?:simply|to me)|action items|outline)\b/i;
  const ADMITS_GAP = /\b(?:doesn'?t|does not|didn'?t|did not) (?:say|mention|cover|include|specify|state|give|list|show)\b|\bnot (?:mentioned|covered|stated|included|specified|listed|given|on (?:the|this) page|in (?:the|this) (?:page|article))\b|\bno (?:information|details?|mention|data)\b|\bcan'?t (?:find|see|tell|confirm)\b|\bisn'?t (?:on|in|covered|mentioned|stated|listed)\b|\b(?:i|we) don'?t (?:know|have)\b|\bbeyond (?:what|the) (?:the )?page\b/i;
  const NEEDS_NOW = /\b(?:latest|newest|current(?:ly)?|right now|today|tonight|this (?:week|month|year)|recent(?:ly)?|news|price|prices|cost|how much|release date|releas(?:e|ed|ing)|launch(?:es|ed|ing)?|coming out|come out|ship(?:s|ping)?|available|in stock|score|scores|result|results|standings|weather|who (?:won|is the current)|when (?:will|is|does|did)|still (?:open|available|on)|reviews?|compare|vs\.?|alternatives?)\b/i;
  function webWouldHelp(ask, answer, flagged) {
    const q = String(ask || ""), a = String(answer || "");
    if (!q.trim() || PAGE_JOB.test(q)) return false;
    const admits = ADMITS_GAP.test(a), now = NEEDS_NOW.test(q);
    return flagged ? (admits || now) : (admits && now);
  }
  // ----- is this message about the page? -----
  // The page you're on stays attached after you send, and is re-read for each follow-up. A message that is plainly about something
  // else ("what's the capital of France?") is answered without it, so it doesn't crowd the small model's window or steer the
  // answer. It errs hard towards keeping the page: it is left out only when nothing in the message points at it (no "this"/"it",
  // no page words like "the article", no page task like summarise or hint) AND none of the message's real words appear anywhere
  // on the page. A follow-up to a message that already left the page out ("and Germany?") stays off the page too.
  // Returns { about: boolean, why: string }.
  const PAGE_NOUN = /\b(?:the|this|that|these|those) (?:album|record|band|artist|tracks?|sheet|spreadsheet|columns?|rows?|cells?|pull request|pr|diff|changes?|files?|issue|bug|terms|policy|agreement|contract|clauses?|event|show|job|role|position|company|employer|restaurant|place|dish|menu|slides?|repo|repository|project|page|article|post|video|site|website|author|writer|story|piece|thread|comments?|tweet|game|puzzle|board|chart|graph|table|list|recipe|product|review|paper|study|report|doc(?:ument)?|email|section|paragraph|link|image|picture|photo|tab|text|transcript|episode|podcast|track|song|listing|item|deal|offer|thing)s?\b|\b(?:on|in|from) (?:here|the screen|screen)\b/i;
  const PAGE_TASK = /\b(?:summari[sz]e|summary|tl;?dr|translate|proofread|fact-?check|key (?:points|takeaways|moments)|main points|takeaways|hint|clue|solve|spoiler|what does (?:it|this|that) (?:mean|say))\b/i;
  // a message about the answer just given, rather than about the page
  const ABOUT_ANSWER = /\b(?:your (?:last |previous )?(?:answer|reply|summary|list|table|draft|point)|you (?:just )?(?:said|wrote|mentioned|listed)|(?:the|that|this) (?:answer|summary|list|draft|version)|(?:the|that|this|your) (?:first|second|third|fourth|fifth|last|next) (?:point|one|item|part|bit|step|paragraph|sentence)|(?:make|keep|put|turn|rewrite|rephrase|reword|translate|say|shorten|expand|simplify|format) (?:it|that|this|them|those)|shorter|longer|simpler|again|instead|more detail|in (?:bullets?|bullet points|a table|plain (?:english|words))|go on|carry on|continue|elaborate|tell me more|explain (?:that|this|it|more|further))\b|^(?:more|why|how so|really)\b.{0,20}$/i;
  // "which one is lightest?", "which is better?", "the cheaper one"
  const CHOOSING = /\bwhich (?:one|ones|two|of (?:them|these|those|the))\b|\bwhich (?:is|are|has|have|was|were) (?:the )?(?:better|best|worse|worst|more|most|less|least|\p{L}{3,}(?:er|est))\b|\bthe \p{L}+ ones?\b/iu;
  const PRONOUN = /\b(?:this|that|these|those|it|its|it's|here|they|them|their|theirs|he|she|his|her|him|hers)\b/i;
  const EVERYDAY = new Set(("make made making good best better time times year years people person thing things work works working way ways know like want write tell give help using use used does done mean means more much many some other really very just also well even still back after before first last long great little own same right look looking need new old big high different small large next early young important few public bad able " +
    "today tomorrow yesterday week month day night morning evening world life lot please thanks thank question answer idea example sure kind sort type part place point case fact number group problem " +
    "another again else similar instead okay yes yeah yep nope cool nice awesome perfect maybe actually basically something anything everything nothing someone anyone go going try trying show say said see").split(" "));
  function aboutPage(msg, page, prevSkipped) {
    const t = String(msg || "").replace(/[’‘]/g, "'");
    if (!page || page.none || !page.text) return { about: true, why: "no page" };
    // pages that every message is about: a puzzle you're playing (its board), a video (a transcript is speech, so questions rarely use
    // its words: "what's his main argument?"), and the email you have open ("make it more formal")
    const kind = pageKind(page);
    if (kind === "puzzle") return { about: true, why: "a puzzle you're playing: every message is about its board" };
    if (kind === "video") return { about: true, why: "a video: every message is about it" };
    if (kind === "mail") return { about: true, why: "the email you have open" };
    if (tableAsk(t) && pageTables(page.text).length) return { about: true, why: "asks about figures, and the page has a table" };
    if (!prevSkipped && CHOOSING.test(t)) return { about: true, why: "chooses between things already being talked about" };
    if (PAGE_NOUN.test(t) || PAGE_TASK.test(t) || ABOUT_PAGE.test(t)) return { about: true, why: "points at the page" };
    if (linkIntent(t).wants) return { about: true, why: "asks about links" };
    const terms = [...new Set(ftokens(t))].filter((w) => !QGENERIC.has(w) && !EVERYDAY.has(w) && !/^\d{1,2}$/.test(w));
    const hay = " " + String(page.title || "").toLowerCase() + " " + String(page.text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
    const stem = (w) => w.replace(/(?:ing|ed|es|s)$/, "");
    const hit = terms.find((w) => hay.includes(" " + w) || (stem(w).length >= 4 && hay.includes(" " + stem(w))));
    if (hit) return { about: true, why: `mentions “${hit}”, which is on the page` }; // a word from the page wins, whatever came before
    const words = (t.match(/[\p{L}\p{N}']+/gu) || []).length;
    const tooShort = !terms.length || (terms.length === 1 && words < 3);
    if (prevSkipped && (PRONOUN.test(t) || tooShort)) return { about: false, why: "carries on from a message that wasn't about the page" };
    if (PRONOUN.test(t)) return { about: true, why: "says this/it" };
    if (tooShort) return { about: true, why: "too short to tell" };
    return { about: false, why: "none of its words are on the page" };
  }

  // relevance of every link to a request, from its text, the words around it, its heading and its address
  function rankLinks(links, query) {
    const q = new Set(ltokens(query));
    const wantsRefs = /\b(?:sources?|references?|cite[sd]?|citations?|footnotes?|stud(?:y|ies)|papers?|research|original|evidence|proof)\b/i.test(query || "");
    const ranked = (links || []).map((l, i) => {
      let s = 0;
      if (q.size) {
        const tt = ltokens(l.title), ct = ltokens(l.ctx), st = ltokens(l.section);
        let path = "";
        try { path = decodeURIComponent(new URL(l.url).pathname); } catch {}
        const ut = ltokens(path.replace(/[-_/.]+/g, " ")), host = hostOf(l.url).toLowerCase();
        for (const w of q) {
          if (tt.includes(w)) s += 3;
          if (ct.includes(w)) s += 1.2;
          if (st.includes(w)) s += 1;
          if (ut.includes(w)) s += 1.5;
          if (host.includes(w)) s += 2.5; // "the nature link", "check the arxiv paper"
        }
        if (s && tt.length && tt.every((w) => q.has(w))) s += 2; // the whole title is in the request
      }
      if (l.kind === "nav") s -= 1.5;
      else if (l.kind === "ref" || l.kind === "out") s += wantsRefs ? 1.5 : 0.3;
      return { ...l, i, s };
    });
    return ranked.sort((a, b) => b.s - a.s || a.i - b.i);
  }

  // How many of a page's links get opened, by effort. High and Max read most of them, if not all: on Apple Intelligence each is
  // first boiled down to short notes (three at a time), so its small window can still hold them all.
  const linkBudget = () => (provider() === "apple" ? [3, 3, 10, 16] : [4, 5, 15, 25])[effort() - 1];
  // A page that is mostly links (a news front page, Hacker News, a link roundup): little text for each link it has.
  function isLinkHub(page) {
    const content = (page?.links || []).filter((l) => l.kind !== "nav").length;
    const pt = String(page?.text || ""), e = pageHeadEnd(pt);
    const body = (e >= 0 ? pt.slice(e + PAGE_TEXT_SEP.length) : pt).length;
    return content >= 8 && body / content < 150;
  }
  // the links to open for a request that's about the page's links in general: the most relevant first, taking from each site in
  // turn so one site doesn't crowd out the rest, then every other content link until the budget is used
  function widePicks(links, query, max) {
    const ranked = rankLinks(links, query).filter((l) => l.kind !== "nav" && /^https?:/.test(l.url));
    const byHost = new Map();
    for (const l of ranked) { const hn = hostOf(l.url); if (!byHost.has(hn)) byHost.set(hn, []); byHost.get(hn).push(l); }
    const queues = [...byHost.values()], out = [];
    while (out.length < max && queues.some((q) => q.length)) for (const q of queues) { if (q.length && out.length < max) out.push({ ...q.shift(), why: "wide" }); }
    return out.sort((a, b) => a.i - b.i); // back in page order, so "the third story" still means what it looks like
  }
  // which links should be opened for this request? explicit URLs and "the third link" are certain; names and keywords are
  // ranked locally; anything still unclear comes back as a short candidate list for the model to choose from
  function pickLinks(links, query, intent, max = 3) {
    const picks = [];
    const add = (l, why) => { if (l && /^https?:/.test(l.url) && !picks.some((p) => p.url === l.url)) picks.push({ ...l, why }); };
    for (const u of intent.urls) add({ title: hostOf(u) || u, url: u, kind: "out", ctx: "" }, "url");
    const content = links.filter((l) => l.kind !== "nav");
    const refs = links.filter((l) => l.kind === "ref");
    for (const o of intent.ord) {
      const pool = o.refs && refs.length ? refs : content.length ? content : links;
      add(o.n === -1 ? pool[pool.length - 1] : pool[o.n - 1], "ordinal");
    }
    if (picks.length) return { picks: picks.slice(0, max), candidates: [], confident: true };
    const ranked = rankLinks(links, query);
    let cands = ranked.filter((l) => l.s >= 2.5).slice(0, 12);
    if (!cands.length && intent.wants) { // "read the sources": no names to match, so go by structure and spread across sites
      cands = widePicks([...links.filter((l) => l.kind === "ref"), ...links.filter((l) => l.kind === "out"), ...links.filter((l) => l.kind === "in")], query, Math.max(10, max));
      return { picks: cands.slice(0, max), candidates: cands, confident: cands.length <= max };
    }
    const [a, b] = cands;
    if (a && a.s >= 5 && (!b || a.s >= b.s * 1.5)) return { picks: [a], candidates: cands, confident: true };
    if (cands.length && cands.length <= max) return { picks: cands, candidates: cands, confident: true };
    return { picks: cands.slice(0, max), candidates: cands, confident: false };
  }

  // the numbered link list that goes into a prompt: the links most relevant to the request first (kept in page order),
  // trimmed to a character budget. The model refers to a link by its label, e.g. [L3].
  function linksPrompt(links, query, budget, n, compact) {
    if (!links?.length || budget < 120) return "";
    const chosen = rankLinks(links, query).slice(0, n).sort((a, b) => a.i - b.i);
    const lines = [];
    let used = 0;
    for (const l of chosen) {
      let path = "";
      try { const u = new URL(l.url); path = (u.pathname + u.search).replace(/\/$/, ""); } catch {}
      const line = compact
        ? `L${l.i + 1} ${l.title.slice(0, 70)} (${hostOf(l.url)})`
        : `L${l.i + 1}${l.kind === "ref" ? " [reference]" : l.kind === "nav" ? " [site menu]" : ""} ${l.title} — ${hostOf(l.url)}${path.slice(0, 60)}` +
          (l.ctx && l.ctx !== l.title ? `\n    around it: “${l.ctx.slice(0, 150)}”` : "");
      if (used + line.length + 1 > budget) break;
      lines.push(line);
      used += line.length + 1;
    }
    if (!lines.length) return "";
    return `\n\n=== LINKS ON THIS PAGE (to point the user to one, write its label in square brackets like [L3]; never type a URL yourself) ===\n${lines.join("\n")}`;
  }
  // [L3] in an answer becomes a real link to the page's third link
  const expandLinkRefs = (text, links) => !links?.length || !text.includes("[L") ? text
    : text.replace(/\[L(\d{1,3})\]/g, (m, n) => {
      const l = links[+n - 1];
      return l ? `[${l.title.replace(/[\[\]()]/g, "").slice(0, 70)}](${l.url.replace(/\)/g, "%29")})` : m;
    });

  // a linked page, reduced to what a reader needs: title, description and body lines (PDFs are read too)
  function readableFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const meta = (sel) => (doc.querySelector(sel)?.getAttribute("content") || "").trim();
    const title = meta('meta[property="og:title"]') || (doc.title || "").trim();
    const desc = meta('meta[name="description"]') || meta('meta[property="og:description"]');
    // when the page was published, so "latest" questions can tell a fresh source from a stale one
    const date = (() => {
      const found = [];
      for (const sc of doc.querySelectorAll('script[type="application/ld+json"]')) { const t = sc.textContent || ""; const m = t.match(/"datePublished"\s*:\s*"([^"]+)"/) || t.match(/"dateCreated"\s*:\s*"([^"]+)"/); if (m) found.push(m[1]); }
      found.push(meta('meta[property="article:published_time"]'), meta('meta[itemprop="datePublished"]'), meta('meta[name="date"]'), meta('meta[name="dc.date"]'), meta('meta[name="DC.date.issued"]'), meta('meta[name="publish-date"]'),
        doc.querySelector("time[datetime]")?.getAttribute("datetime") || "", meta('meta[property="article:modified_time"]'), meta('meta[property="og:updated_time"]'));
      for (const raw of found) { const t = Date.parse(raw); if (raw && !isNaN(t) && t > Date.parse("1995-01-01") && t < Date.now() + 864e5) return new Date(t).toISOString().slice(0, 10); }
      return "";
    })();
    // a review's score sits in a badge, not in the text
    const score = (() => {
      for (const sc of doc.querySelectorAll("script")) {
        const s = sc.textContent || "", pf = s.match(/"musicRating":\{"isBestNewMusic":(true|false),"isBestNewReissue":(true|false),"score":([\d.]+)/);
        if (pf) return `Pitchfork score: ${pf[3]} out of 10${pf[1] === "true" ? ", Best New Music" : pf[2] === "true" ? ", Best New Reissue" : ""}`;
        const r = /ld\+json/.test(sc.type || "") && s.match(/"reviewRating"\s*:\s*\{[^}]*\}/);
        if (r) { const v = r[0].match(/"ratingValue"\s*:\s*"?([\d.]+)/), b = r[0].match(/"bestRating"\s*:\s*"?([\d.]+)/); if (v) return `Review score: ${v[1]}${b ? " out of " + b[1] : ""}`; }
      }
      return "";
    })();
    doc.querySelectorAll("script,style,noscript,nav,header,footer,aside,form,svg,iframe,template,[aria-hidden=true],.sidebar,#comments,.comments,.cookie-banner").forEach((n) => n.remove());
    const root = doc.querySelector("article, main, [role=main], #mw-content-text, #content, .post-content, .entry-content") || doc.body;
    const lines = [], seen = new Set();
    for (const el of root?.querySelectorAll("h1,h2,h3,p,li,blockquote,dd,pre") || []) {
      const t = (el.textContent || "").replace(/\s+/g, " ").replace(/\[\d+\]/g, "").trim();
      if ((t.length < (/^H/.test(el.tagName) ? 2 : 25) && !/\d(?:\.\d+)?\s*(?:\/|out of)\s*(?:5|10|100)\b/.test(t)) || seen.has(t)) continue; // (a rating, "4 out of 5", is short too)
      seen.add(t);
      lines.push(t);
    }
    let text = lines.join("\n");
    if (text.length < 300) text = (root?.textContent || "").replace(/\s+/g, " ").trim();
    return { title, desc: [score, desc].filter(Boolean).join("\n"), text, date };
  }
  // Pages and searches are remembered for a while, so a follow-up that needs the same source (or the same search) doesn't fetch it
  // again. Only successful results are kept; a small cap keeps memory flat.
  const memo = (max, ttl) => {
    const m = new Map();
    return {
      get(k) { const e = m.get(k); if (!e) return undefined; if (Date.now() - e.t > ttl) { m.delete(k); return undefined; } m.delete(k); m.set(k, e); return e.v; },
      set(k, v) { m.set(k, { v, t: Date.now() }); while (m.size > max) m.delete(m.keys().next().value); },
    };
  };
  const pageMemo = memo(60, 20 * 60000), searchMemo = memo(40, 10 * 60000);
  // ----- Notion -----
  // Notion draws its pages in its app, so fetching one returns an empty shell and following a link to another Notion page read nothing.
  // Pages are read instead through the API Notion's own app uses, with your signed-in session (a private workspace page reads like a
  // public one), block by block: headings, lists, to-dos, toggles, quotes, callouts, code, simple tables, a database row's properties,
  // and the page's subpages and linked pages, which come back as links the sidebar can open in turn.
  const NOTION_HOST = /^https?:\/\/(?:(?:www|app)\.)?notion\.(?:so|com)\/|^https?:\/\/[\w-]+\.notion\.site\//i;
  function notionPageId(url) {
    if (!NOTION_HOST.test(url || "")) return "";
    let u;
    try { u = new URL(url); } catch { return ""; }
    const find = (str) => {
      str = String(str || "");
      const d = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      const h = d ? d[0].replace(/-/g, "") : (str.match(/(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/i) || [])[0] || "";
      return h.toLowerCase();
    };
    let path = u.pathname;
    try { path = decodeURIComponent(path); } catch {}
    const id = find(u.searchParams.get("p")) || find(path.split("/").pop()) || find(path); // ?p= is a page open in the side peek
    return id ? `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}` : "";
  }
  const isNotionPage = (url) => !!notionPageId(url);
  function notionUserId(host) { // with several Notion accounts signed in, the API needs to know which one is browsing
    try { for (const c of Services.cookies.getCookiesFromHost(host.replace(/^www\./, ""), {})) if (c.name === "notion_user_id" && c.value) return c.value; } catch {}
    return "";
  }
  // The page as text, from Notion's record map (the blocks, the databases they belong to and the people they mention).
  // Exported separately so it can be tested without the network.
  function notionText(id, rm, origin) {
    const rec = (table, key) => { const r = rm?.[table]?.[key]; return r?.value?.value || r?.value || null; }; // two response shapes
    const links = new Map(), missing = new Set(), out = [], seen = new Set();
    const pageUrl = (pid) => origin + "/" + String(pid).replace(/-/g, "");
    const abs = (href) => { try { return new URL(href, origin + "/").href; } catch { return href; } };
    const addLink = (url, title, kind = "in") => { if (url && !links.has(url)) links.set(url, { title: String(title || "Notion page").slice(0, 120), url, kind, section: "", ctx: "", n: 1 }); };
    const rich = (prop, depth = 0) => (Array.isArray(prop) ? prop : []).map((seg) => {
      const [t, ann] = Array.isArray(seg) ? seg : [seg];
      const a = Array.isArray(ann) ? ann : [];
      const mark = (k) => a.find((x) => Array.isArray(x) && x[0] === k);
      const p = mark("p"); // a page mentioned in the text
      if (p && p[1]) { const tb = depth < 2 ? rec("block", p[1]) : null, nm = tb ? rich(tb.properties?.title, depth + 1).trim() : ""; addLink(pageUrl(p[1]), nm || "linked page"); return nm || "a linked page"; }
      const d = mark("d");
      if (d) { const x = d[1] || {}; return [x.start_date, x.start_time].filter(Boolean).join(" ") + (x.end_date ? " to " + [x.end_date, x.end_time].filter(Boolean).join(" ") : ""); }
      const u = mark("u");
      if (u) { const who = rec("notion_user", u[1]); return "@" + (who?.name || [who?.given_name, who?.family_name].filter(Boolean).join(" ") || "someone"); }
      const text = String(t ?? "");
      const l = mark("a");
      if (l && l[1]) { const href = abs(l[1]); if (isNotionPage(href)) addLink(href, text); else addLink(href, text, "out"); return href === text ? text : `${text} (${href})`; }
      return text;
    }).join("");
    const LISTISH = new Set(["bulleted_list", "numbered_list", "to_do", "toggle", "quote", "callout"]);
    const walk = (bid, depth) => {
      if (seen.has(bid) || out.length > 4000) return;
      seen.add(bid);
      const b = rec("block", bid);
      if (!b) { missing.add(bid); return; }
      if (b.alive === false) return;
      const t = b.type, text = rich(b.properties?.title).trim(), ind = "  ".repeat(depth);
      let kids = true;
      switch (t) {
        case "header": if (text) out.push("# " + text); break;
        case "sub_header": if (text) out.push("## " + text); break;
        case "sub_sub_header": if (text) out.push("### " + text); break;
        case "bulleted_list": out.push(ind + "- " + text); break;
        case "numbered_list": out.push(ind + "1. " + text); break;
        case "to_do": out.push(ind + (/^yes$/i.test(String(b.properties?.checked?.[0]?.[0] || "")) ? "[x] " : "[ ] ") + text); break;
        case "toggle": out.push(ind + "▸ " + text); break;
        case "quote": out.push(ind + "> " + text); break;
        case "callout": out.push(ind + ((b.format?.page_icon || "") + " " + text).trim()); break;
        case "code": out.push("```\n" + (b.properties?.title || []).map((x) => (Array.isArray(x) ? x[0] : x)).join("") + "\n```"); kids = false; break;
        case "equation": if (text) out.push(ind + text); break;
        case "page": case "collection_view_page": out.push(ind + "[Page] " + (text || "Untitled")); addLink(pageUrl(bid), text || "Untitled"); kids = false; break;
        case "alias": {
          const to = b.format?.alias_pointer?.id, tb = to ? rec("block", to) : null, nm = tb ? rich(tb.properties?.title).trim() : "";
          if (to) { out.push(ind + "[Link to page] " + (nm || "a page")); addLink(pageUrl(to), nm || "linked page"); }
          kids = false; break;
        }
        case "bookmark": { const href = String(b.properties?.link?.[0]?.[0] || ""); out.push(ind + "[Bookmark] " + (text || href) + (href && text ? " (" + href + ")" : "")); if (href) addLink(href, text || href, "out"); break; }
        case "image": case "video": case "file": case "pdf": case "audio": case "embed": { const cap = rich(b.properties?.caption).trim(); if (cap) out.push(ind + `[${t}] ` + cap); kids = false; break; }
        case "divider": out.push("---"); break;
        case "table": {
          const cols = b.format?.table_block_column_order || [];
          for (const rid of b.content || []) {
            const r = rec("block", rid);
            if (!r) { missing.add(rid); continue; }
            const cells = cols.map((cid) => rich(r.properties?.[cid]).replace(/\s+/g, " ").trim());
            if (cells.some(Boolean)) out.push(cells.join(" | "));
          }
          kids = false; break;
        }
        case "collection_view": { const col = rec("collection", b.collection_id), nm = col ? rich(col.name).trim() : ""; out.push(ind + "[Database] " + (nm || "a database")); kids = false; break; }
        case "transclusion_reference": { const to = b.format?.transclusion_reference_pointer?.id; if (to) walk(to, depth); kids = false; break; }
        case "column_list": case "column": case "transclusion_container": break;
        default: if (text) out.push(ind + text);
      }
      if (kids && Array.isArray(b.content)) for (const c of b.content) walk(c, LISTISH.has(t) ? depth + 1 : depth);
    };
    const root = rec("block", id);
    if (!root) return null;
    seen.add(id);
    const title = rich(root.properties?.title).trim();
    // a database row: its properties (status, owner, dates…) by their names
    if (root.parent_table === "collection") {
      const schema = rec("collection", root.parent_id)?.schema || {};
      for (const [pid, def] of Object.entries(schema)) {
        if (pid === "title" || !def?.name) continue;
        const val = rich(root.properties?.[pid]).replace(/\s+/g, " ").trim();
        if (val) out.push(`${def.name}: ${val}`);
      }
    }
    for (const c of root.content || []) walk(c, 0);
    return { title, text: out.join("\n").replace(/\n{3,}/g, "\n\n").slice(0, 60000), links: [...links.values()], missing: [...missing] };
  }
  async function readNotion(url, signal) {
    const id = notionPageId(url);
    if (!id) return { ok: false, status: 0 };
    const u = new URL(url), origin = u.origin;
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 12000), onAbort = () => c.abort();
    signal?.addEventListener("abort", onAbort);
    const api = async (path, body) => {
      const headers = { "content-type": "application/json", accept: "application/json" };
      const uid = notionUserId(u.hostname);
      if (uid) headers["x-notion-active-user-header"] = uid;
      const res = await fetch(origin + "/api/v3/" + path, { method: "POST", credentials: "include", headers, body: JSON.stringify(body), signal: c.signal });
      if (!res.ok) throw Object.assign(new Error("Notion " + res.status), { status: res.status });
      return res.json();
    };
    try {
      const rm = { block: {}, collection: {}, notion_user: {} };
      const take = (m) => { for (const k of Object.keys(rm)) Object.assign(rm[k], m?.[k] || {}); };
      let cursor = { stack: [] };
      for (let n = 0; n < 5; n++) { // a long page comes in chunks
        const j = await api("loadPageChunk", { pageId: id, limit: 100, cursor, chunkNumber: n, verticalColumns: false });
        take(j?.recordMap);
        if (!j?.cursor?.stack?.length) break;
        cursor = j.cursor;
      }
      let page = notionText(id, rm, origin);
      if (!page) return { ok: false, status: 404 }; // no access, or not a page
      if (page.missing.length) { // blocks the chunks left out (deep inside toggles, synced blocks): once more for those
        try { take((await api("syncRecordValues", { requests: page.missing.slice(0, 100).map((bid) => ({ pointer: { table: "block", id: bid }, version: -1 })) }))?.recordMap); page = notionText(id, rm, origin) || page; } catch (e) { if (signal?.aborted) throw e; }
      }
      const text = (page.title ? page.title + "\n\n" : "") + page.text;
      return text.trim() ? { ok: true, title: page.title || "Notion page", desc: "", text, links: page.links, notion: true } : { ok: false, status: 0 };
    } catch (e) {
      if (signal?.aborted) throw e;
      return { ok: false, status: e.status || 0 };
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
  }
  // ----- Google Docs, Sheets and Slides -----
  // They draw their text as a picture, so there's nothing to read on the page. The document itself is fetched the way File > Download
  // does it, with your signed-in session: a Doc as text with its headings, a Sheet as its open tab's rows, Slides as their text.
  async function readGoogleDoc(url, signal) {
    const m = String(url).match(GDOC);
    if (!m) return { ok: false, status: 0 };
    const base = m[0], kind = m[1].toLowerCase(), gid = (String(url).match(/[#&?]gid=(\d+)/) || [])[1] || "0";
    const tries = kind === "document" ? ["/export?format=md", "/export?format=txt"] : kind === "spreadsheets" ? [`/export?format=csv&gid=${gid}`] : ["/export/txt"];
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 15000), onAbort = () => c.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      for (const t of tries) {
        const res = await fetch(base + t, { credentials: "include", redirect: "follow", signal: c.signal });
        const type = res.headers.get("content-type") || "";
        if (!res.ok || /text\/html/i.test(type)) continue; // no access, downloads turned off, or a sign-in page
        let text = (await res.text()).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
        if (kind === "spreadsheets") text = csvRows(text).map((r) => r.join(" | ")).join("\n");
        else text = text.replace(/^\[image\d+\]: <data:[^>]*>$/gm, "").replace(/!\[\]\[image\d+\]/g, "").replace(/\\([-.#*_()[\]!+>~])/g, "$1").replace(/\n{3,}/g, "\n\n");
        if (text.trim()) return { ok: true, title: "", desc: "", text: text.trim().slice(0, PAGE_MAX), gdoc: kind };
      }
      return { ok: false, status: 0 };
    } catch (e) { if (signal?.aborted) throw e; return { ok: false, status: 0 }; }
    finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
  }
  function csvRows(s) {
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch === "\n" ? " " : ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n") { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    // empty columns at the end of a sheet say nothing
    const w = Math.max(0, ...rows.map((r) => r.reduce((a, c, i) => (c ? i + 1 : a), 0)));
    return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] || ""));
  }
  // A pull request's changes aren't on its main page: they're added from its .diff, without lock files and other generated text.
  async function readPullDiff(url) {
    const m = String(url).match(GH);
    if (!m || m[3] !== "pull" || !/^\d+$/.test(m[4] || "")) return "";
    try {
      const res = await fetch(`https://github.com/${m[1]}/${m[2]}/pull/${m[4]}.diff`, { credentials: "include", signal: AbortSignal.timeout(12000) });
      if (!res.ok || /text\/html/i.test(res.headers.get("content-type") || "")) return "";
      const files = (await res.text()).split(/^(?=diff --git )/m).filter((f) => f.startsWith("diff --git "));
      const name = (f) => (f.match(/^diff --git a\/(\S+)/) || [])[1] || "file";
      const dull = /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|composer\.lock|Gemfile\.lock|go\.sum)$|\.(?:min\.(?:js|css)|map|snap|svg|png|lock)$|(?:^|\/)(?:dist|vendor|node_modules)\//;
      const n = (f, c) => (f.match(new RegExp("^\\" + c + "(?!\\" + c + "\\" + c + ")", "gm")) || []).length;
      const list = files.map((f) => `${name(f)} (+${n(f, "+")} −${n(f, "-")})${dull.test(name(f)) ? " [generated, left out below]" : ""}`);
      const body = files.filter((f) => !dull.test(name(f))).map((f) => `File: ${name(f)}\n` + f.replace(/^(?:diff --git|index|---|\+\+\+|new file mode|deleted file mode|similarity index|rename (?:from|to)).*\n?/gm, "")).join("\n");
      return files.length ? `\n\n## Files changed (${files.length})\n${list.slice(0, 60).join("\n")}\n\n## The changes (lines starting + were added, - removed)\n${body.slice(0, 90000)}` : "";
    } catch { return ""; }
  }
  async function fetchReadable(url, signal, opts = {}) {
    const key = normUrl(url) + "|" + (opts.credentials || "omit");
    const hit = pageMemo.get(key);
    if (hit) return hit;
    const res = await fetchReadableRaw(url, signal, opts);
    if (res?.ok && res.text) pageMemo.set(key, res);
    return res;
  }
  async function fetchReadableRaw(url, signal, { ms = 8500, credentials = "omit" } = {}) {
    if (OPEN_TAB_ONLY.test(url)) return { ok: false, status: 0, blocked: true };
    if (isNotionPage(url)) { const n = await readNotion(url, signal); if (n.ok) return n; } // otherwise its empty shell, as before
    if (GDOC.test(url)) { const g = await readGoogleDoc(url, signal); if (g.ok) return g; }
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), ms);
    const onAbort = () => c.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch(url, { credentials, redirect: "follow", signal: c.signal, headers: { Accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,text/plain;q=0.8,*/*;q=0.5" } });
      if (!res.ok) return { ok: false, status: res.status };
      const ctype = res.headers?.get?.("content-type") || "";
      if (/pdf/i.test(ctype) || /\.pdf(?:$|[?#])/i.test(url)) {
        const text = await pdfText(await res.arrayBuffer());
        return text ? { ok: true, title: "", desc: "", text } : { ok: false, status: 0 };
      }
      if (ctype && !/html|xml|text\/plain|json/i.test(ctype)) return { ok: false, status: 0 };
      const body = await res.text();
      if (/json|text\/plain/i.test(ctype)) return { ok: true, title: "", desc: "", text: body.slice(0, 60000) };
      return { ok: true, ...readableFromHtml(body) };
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
  }
  // the passages of a long text that matter for a request (plus its opening), in their original order
  // Words used for matching a question to passages: like ltokens, but short numbers count too (\"Laptop 13\", \"iPhone 16\")
  const ftokens = (s) => (String(s || "").toLowerCase().match(/[\p{L}\p{N}]{3,}|\b\d{1,2}\b/gu) || []).filter((w) => !LSTOP.has(w));
  const MONTH_WORD = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
  // lines of the page, with very long paragraphs cut into sentence groups so the answer in the middle of one is not lost
  function splitUnits(text, maxLen = 450) {
    const out = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line.length <= maxLen + 100) { out.push(line); continue; }
      let cur = "";
      for (const sent of line.split(/(?<=[.!?。！？])\s+/)) {
        if (cur && cur.length + sent.length + 1 > maxLen) { out.push(cur); cur = ""; }
        if (sent.length > maxLen) { for (let i = 0; i < sent.length; i += maxLen) out.push(sent.slice(i, i + maxLen)); continue; }
        cur += (cur ? " " : "") + sent;
      }
      if (cur) out.push(cur);
    }
    return out;
  }
  // BM25 relevance of each passage to the question: rare words count for more than common ones, words that sit together as in the
  // question count extra, and when the question asks "how much" or "when" a passage that holds a figure or a date ranks higher.
  function bm25Scores(docs, qtokens, query) {
    const N = docs.length;
    if (!N || !qtokens.length) return docs.map(() => 0);
    const toks = docs.map((d) => ftokens(d));
    const df = new Map(qtokens.map((w) => [w, 0]));
    for (const t of toks) { const set = new Set(t); for (const w of qtokens) if (set.has(w)) df.set(w, df.get(w) + 1); }
    const avg = toks.reduce((a, t) => a + t.length, 0) / N || 1;
    const wantsNum = /\b(?:how (?:much|many)|price|prices|cost|costs|worth|fee|fees|rate|percent|percentage|number of|population|size|salary|revenue|score)\b|[$€£]/i.test(query);
    const wantsDate = /\b(?:when|what (?:year|day|date)|release[sd]?|launch(?:ed)?|date|deadline|founded|born|died|announced|schedule)\b/i.test(query);
    return toks.map((t, i) => {
      const tf = new Map();
      for (const w of t) tf.set(w, (tf.get(w) || 0) + 1);
      let sc = 0;
      for (const w of qtokens) {
        const f = tf.get(w);
        if (!f) continue;
        const idf = Math.log(1 + (N - df.get(w) + 0.5) / (df.get(w) + 0.5));
        sc += (idf * f * 2.2) / (f + 1.2 * (0.4 + (0.6 * t.length) / avg));
      }
      if (sc > 0) {
        const low = docs[i].toLowerCase();
        for (let k = 0; k < qtokens.length - 1; k++) if (low.includes(qtokens[k] + " " + qtokens[k + 1])) sc += 1.2;
        if (wantsNum && /[$€£]\s?\d|\d[\d,.]*\s?(?:%|percent|million|billion|usd|eur|gbp)|\b\d{2,}\b/i.test(docs[i])) sc *= 1.35;
        if (wantsDate && (MONTH_WORD.test(docs[i]) || /\b(?:19|20)\d\d\b/.test(docs[i]))) sc *= 1.35;
      }
      return sc;
    });
  }
  function focusText(text, query, cap) {
    if (text.length <= cap) return text;
    const q = [...new Set(ftokens(query))];
    if (!q.length) return condense(text, cap);
    const units = splitUnits(text);
    const sc = bm25Scores(units, q, query);
    if (!sc.some((v, i) => v > 0 && i !== 0)) return condense(text, cap);
    const order = sc.map((v, i) => ({ i, v: i === 0 ? v + 0.5 : v })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const chosen = new Set();
    let used = 0;
    const take = (i) => {
      if (i < 0 || i >= units.length || chosen.has(i)) return true;
      const len = units[i].length + 1;
      if (used + len > cap) return false;
      chosen.add(i); used += len;
      return true;
    };
    for (const x of order) {
      if (x.i > 0 && units[x.i - 1].length < 90 && !chosen.has(x.i - 1) && used + units[x.i - 1].length + units[x.i].length + 2 <= cap) take(x.i - 1); // a short line just before is its heading
      take(x.i);
    }
    for (const x of order.slice(0, 6)) take(x.i + 1); // spare room goes to what follows the best passages
    const out = [];
    let prev = -2;
    for (const i of [...chosen].sort((a, b) => a - b)) { if (prev >= 0 && i > prev + 1) out.push("…"); out.push(units[i]); prev = i; }
    return out.join("\n");
  }
  // Opens the chosen links in parallel and keeps what matters for the request. A page that is slow or refuses is marked
  // as failed instead of ending the whole answer. On the small on-device model each page is first distilled into notes
  // (its window cannot hold a page), rather than being cut off after a few hundred characters.
  async function readLinkPages(picks, signal, o) {
    const results = picks.map((l) => ({ title: l.title, url: l.url, snippet: l.ctx || "" }));
    await Promise.all(results.map(async (r, i) => {
      const chip = o.chips?.[i];
      try {
        const pg = await fetchReadable(r.url, signal);
        if (!pg.ok || !pg.text) throw new Error("unreadable");
        if (pg.title && (!r.title || r.title === hostOf(r.url) || r.title.length < 12)) r.title = pg.title.slice(0, 120);
        r.full = pg.text; r.desc = pg.desc; r.date = pg.date || "";
        if (pg.links?.length) r.links = pg.links; // a Notion page's subpages and linked pages, to go on from
        chip?.done();
      } catch (e) {
        if (signal?.aborted) throw e; // only the user stopping ends the answer, never one slow page
        r.failed = true;
        chip?.fail();
      }
    }));
    const noting = results.filter((r) => r.full && o.notes && r.full.length > o.cap);
    if (noting.length) o.step?.set(noting.length === 1 ? `Taking notes on ${hostOf(noting[0].url)}` : `Taking notes on ${noting.length} pages`);
    await pool(results, MODEL_PARALLEL, async (r) => {
      if (!r.full) return;
      if (o.notes && r.full.length > o.cap) {
        try {
          const words = o.many ? Math.max(30, Math.min(80, Math.round(o.cap / 6.5))) : 80;
          const out = (await askOnce(NOTES_SYSTEM, `Request: ${String(o.query).slice(0, 300)}\n(Keep these notes under ${words} words.)\n\nExcerpt from “${r.title}” (${hostOf(r.url)}):\n${focusText(r.full, o.query, 3800)}`, signal, true)).trim();
          if (out && !/^NONE\b/i.test(out)) r.text = out.replace(/\s+/g, " ").slice(0, o.many ? o.cap : Math.max(o.cap, 560));
        } catch (e) { if (signal?.aborted) throw e; }
      }
      if (!r.text) r.text = ((r.desc ? r.desc + "\n" : "") + focusText(r.full, o.query, o.cap)).slice(0, o.cap + (r.desc || "").length);
      r.evidence = focusText(r.full, o.query, 3800);
      delete r.full;
    });
    return results;
  }
  const webBlock = (q, results, cap, linked) =>
    (linked ? `=== PAGES OPENED FROM LINKS (${q}) ===\n` : `=== WEB SEARCH RESULTS for "${q}" (today is ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}) ===\n`) +
    results.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n` + (r.date && fmtDay(r.date) ? `Published: ${fmtDay(r.date)}\n` : "") + (r.snippetOnly ? "(Only the search result's summary: the page itself couldn't be opened.)\n" : "") + (r.failed
      ? `(This page could not be opened. All that is known is the text around the link on the source page: ${(r.snippet || "none").slice(0, 200)})`
      : (r.text || r.snippet || "").slice(0, cap))).join("\n\n") +
    "\n\nUse these results for facts beyond the page. Cite sources inline as [1], [2] right after the claims they support, and never cite a source that isn't listed. Copy numbers, names and dates exactly as written. " +
    "If the sources disagree, say so and say which source says what; for anything latest or current, go with the most recent date and mention when it was published. " +
    "When asked when something will happen (a release, a launch, an update shipping) and the sources only give a related date (a beta, an announcement, a rumour), say what that date is and say plainly that the actual date isn't given. " +
    "If a page could not be opened, say so instead of guessing what it contains. If these results don't actually answer the question, say what is missing and suggest a more specific follow-up instead of guessing.";
  // ----- higher effort on the small on-device model -----
  // Its 4,096-token window can't hold a long page, so High reads the whole page in parts and keeps notes that matter
  // for the question; Max also drafts an answer and then refines it.
  const NOTES_SYSTEM =
    "You are reading one excerpt of a longer web page for a reader who has a specific request. Write short plain-text notes (at most 80 words) " +
    "with the facts, figures, names, dates, claims and quotes in this excerpt that matter for the request. Copy numbers, names and dates exactly as written, and never add or infer anything the excerpt doesn't say. No preamble. If the excerpt has nothing relevant, reply exactly NONE.";
  function splitForReading(text, size) {
    const out = [];
    let cur = "";
    for (const para of String(text).split(/\n+/)) {
      if (cur && cur.length + para.length + 1 > size) { out.push(cur); cur = ""; }
      if (para.length > size) { // cut after a sentence, or at least between words
        for (let rest = para; rest; ) {
          if (rest.length <= size) { out.push(rest); break; }
          const win = rest.slice(0, size), ends = [...win.matchAll(/[.!?。！？]["”’)]?\s/g)].at(-1), at = ends && ends.index > size * 0.4 ? ends.index + ends[0].length : win.lastIndexOf(" ") > size * 0.4 ? win.lastIndexOf(" ") + 1 : size;
          out.push(rest.slice(0, at).trimEnd()); rest = rest.slice(at);
        }
        continue;
      }
      cur += (cur ? "\n" : "") + para;
    }
    if (cur) out.push(cur);
    return out;
  }
  // the notes from many parts can be more than the answer has room for: merged in one more pass, so nothing is simply cut off
  const MERGE_SYSTEM =
    "You combine notes taken from consecutive parts of one web page into one shorter set of notes for a reader with a specific request. " +
    "Keep every fact, figure, name, date and quote that matters for the request, copied exactly, in page order; drop repeats and anything irrelevant. " +
    "Plain text, at most 150 words, no preamble.";
  async function deepRead(question, text, signal, tick, most) {
    const size = 6000, cap = most || (effort() >= 4 ? 12 : effort() >= 3 ? 7 : 4); // 6,000 characters of prose is about 1,500 tokens
    let parts = splitForReading(text, size);
    if (parts.length > cap) {
      const q = [...new Set(ftokens(question))];
      const general = /\b(?:summari[sz]e|summary|key takeaways?|key moments|tl;?dr|overview|main points|gist)\b/i.test(question);
      const sc = q.length && !general ? bm25Scores(parts, q, question) : [];
      if (sc.some((v) => v > 0)) { // the question names something specific: read the parts that talk about it, plus the opening
        const keep = new Set([0, ...sc.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, cap - 1).map((x) => x.i)]);
        parts = [...keep].sort((a, b) => a - b).map((i) => parts[i]);
      } else parts = Array.from({ length: cap }, (_, i) => parts[Math.round((i * (parts.length - 1)) / (cap - 1))]); // a general request: keep the start and end, sample the middle evenly
    }
    let finished = 0;
    tick?.(0, parts.length);
    const notes = await pool(parts, MODEL_PARALLEL, async (part, i) => {
      try {
        const out = (await askOnce(NOTES_SYSTEM, `Request: ${String(question).slice(0, 300)}\n\nExcerpt ${i + 1} of ${parts.length}:\n${part}`, signal, true, 800)).trim();
        return out && !/^NONE\b/i.test(out) ? out.replace(/\s+/g, " ").slice(0, 520) : "";
      } catch (e) { if (e.name === "AbortError" || signal?.aborted) throw e; return ""; }
      finally { tick?.(++finished, parts.length); }
    });
    let all = notes.filter(Boolean);
    if (all.join("\n").length > 3600) {
      const groups = [];
      for (const n of all) { const g = groups[groups.length - 1]; if (g && g.join("\n").length + n.length < 3200) g.push(n); else groups.push([n]); }
      all = (await pool(groups, MODEL_PARALLEL, async (g) => {
        const raw = g.join(" ").slice(0, 1400);
        try {
          const out = (await askOnce(MERGE_SYSTEM, `Request: ${String(question).slice(0, 300)}\n\nNotes, in page order:\n${g.map((n) => "• " + n).join("\n")}`, signal, true)).trim();
          return out && !/^NONE\b/i.test(out) ? out.replace(/\s+/g, " ").slice(0, 1400) : raw;
        } catch (e) { if (e.name === "AbortError" || signal?.aborted) throw e; return raw; }
      })).filter(Boolean);
    }
    return all.map((n) => "• " + n).join("\n"); // still in page order
  }
  // High and Max on the small on-device model: draft an answer, have a strict checker compare it with the sources claim by claim,
  // and only if it finds problems rewrite the answer to fix them. The rewrite may not add anything or get longer, so effort buys
  // accuracy and not extra words. Max checks twice. Returns the final text, or null to fall back to a normal single pass.
  const CHECK_SYSTEM =
    "You are a strict fact-checker. You get SOURCE material, the user's REQUEST and a DRAFT answer. Go through the draft claim by claim. " +
    "A claim is a problem if the source does not state it, if the source contradicts it, or if a name, number, date, price or quote differs from the source. " +
    "Plain connecting language is fine. Also flag it if the draft ignores what the request asked, or says the source covers something it doesn't. " +
    "If there are no problems, reply exactly OK. Otherwise reply with one problem per line: what the draft says, and what the source actually says (or that the source never says it). Nothing else.";
  // High and Max: the draft is the answer you already see streaming; this then checks it and, only if it finds problems, returns
  // the corrected text to put in its place (null = the draft stands). Max checks twice.
  // judging ("is it worth it?"): the verdict is the answer's own and isn't in the source, so only its figures, dates and quotes are checked.
  const JUDGING = /\b(?:worth (?:it|the|buying|getting|reading|watching|going|seeing|applying|a)|should (?:i|we)|would you|recommend|good (?:deal|buy|choice|fit|idea)|any good|who (?:is|would|should) (?:it|this|they|that)|better (?:for|than|choice)|(?:your|you) (?:opinion|take|view|think)|verdict|pros and cons)\b/i;
  async function checkAndFix(req, draft, signal, setStatus, rounds, judging) {
    const cut = (t, n) => (t.length <= n ? t : t.slice(0, n - 1) + "…");
    const c = req.messages[0].content, i = c.lastIndexOf("=== REQUEST ===");
    const src = i > 0 ? c.slice(0, i).trim() : "", ask = i >= 0 ? c.slice(i + 15).trim() : c;
    const codeFound = (t) => groundAnswer(t, req.evidence).unsupported.map((f) => `The draft says ${f.shown}, but that does not appear anywhere in the source.`).join("\n");
    let text = draft, changed = false;
    try {
      for (let r = 0; r < rounds; r++) {
        setStatus(r ? "Checking it again…" : "Checking the facts…");
        const fromCode = codeFound(text); // figures, dates and quotes matched against the full sources, in code
        const raw = judging ? "" : (await askOnce(CHECK_SYSTEM, `=== SOURCE ===\n${cut(src, 5000)}\n\n=== REQUEST ===\n${cut(ask, 300)}\n\n=== DRAFT ===\n${cut(text, 1500)}`, signal, true)).trim();
        // (it tends to copy the draft out first: only its own lines are problems)
        const said = /^OK\b/i.test(raw) ? "" : raw.split("\n").filter((l) => l.trim().length > 12 && !text.includes(l.trim()) && !/^(?:\W*)(?:OK|no problems?)\b/i.test(l)).join("\n");
        const verdict = [fromCode, said].filter(Boolean).join("\n");
        if (!verdict) break;
        setStatus("Correcting the answer…");
        const fixed = (await askOnce(req.system, `${cut(src, 4800)}\n\n=== DRAFT ANSWER ===\n${cut(text, 1500)}\n\n=== PROBLEMS FOUND IN THE DRAFT ===\n${cut(verdict, 600)}\n\n=== REQUEST ===\n${cut(ask, 400)}\n\n` +
          "Rewrite the draft as the final answer. Fix or remove every problem listed, using only the source; if a figure, date or quote can't be found in the source, leave it out instead of guessing. Keep everything that was correct, keep the same friendly flowing paragraphs with no lists, and do not make it longer. Reply with only the answer.", signal)).trim();
        if (fixed && !isRefusal(fixed)) { text = fixed; changed = true; }
      }
      return changed ? text : null;
    } catch (e) { if (e.name === "AbortError" || signal?.aborted) throw e; return null; }
  }
  // Apple's safety filter sometimes refuses harmless requests (usually because of something on the page, like a news story).
  // A refusal comes back either as a thrown guardrail error or as a short "I'm sorry, but I can't help with that" reply.
  const REFUSAL_RE = /^(?:(?:i'm |i am )?(?:so |very )?sorry|i apologi[sz]e|apologies|unfortunately)?[\s,.!]*(?:but\s+)?(?:as an ai[^,.]*,\s*)?(?:i|i'm|i am)\s+(?:can(?:no|')t|cannot|am unable to|'m unable to|unable to|won't|will not|am not able to|'m not able to|not able to)\s+(?:help|assist|provide|answer|respond|comply|do that|engage|support|discuss|fulfil|create|generate|continue)/i;
  const isRefusal = (t) => { const x = String(t || "").replace(/[’‘]/g, "'").trim(); return x.length > 0 && x.length < 400 && REFUSAL_RE.test(x); };
  const isGuardrailError = (e) => /guardrail|unsafe|safety|content policy|sensitive content/i.test(String(e?.message || e));
  // ----- scaling a recipe, done exactly in code -----
  // "Double it", "half the recipe", "for 6 people": small models get fractions wrong (1 1/2 cups doubled is not 2 1/2 cups), so when the
  // page has a recipe (from the site's own data) and the question scales it, every amount is worked out here and handed over as a fact.
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  const VULGAR = { "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8, "⅕": 1 / 5 };
  const QTY = "\\d+\\s+\\d+\\/\\d+|\\d+\\s*[½⅓⅔¼¾⅛⅜⅝⅞⅕]|\\d+\\/\\d+|[½⅓⅔¼¾⅛⅜⅝⅞⅕]|\\d+(?:\\.\\d+)?";
  const QTY_RE = new RegExp(`^(${QTY})(?:\\s*(?:-|–|to)\\s*(${QTY}))?(?=\\s|[a-zA-Z(]|$)\\s*(.*)$`);
  const METRIC = /^(?:g|gr|grams?|kg|kilos?|kilograms?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|cl|dl)\b/i;
  function parseQty(s) {
    s = String(s).trim();
    let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (m) return +m[1] + m[2] / m[3];
    if ((m = s.match(/^(\d+)\s*([½⅓⅔¼¾⅛⅜⅝⅞⅕])$/))) return +m[1] + VULGAR[m[2]];
    if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
    if (VULGAR[s] != null) return VULGAR[s];
    return /^\d+(?:\.\d+)?$/.test(s) ? +s : NaN;
  }
  // cups and spoons in kitchen fractions (1 1/2, 3/4, 2/3); grams and millilitres as plain numbers
  function fmtQty(n, metric) {
    if (metric) return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
    const whole = Math.floor(n + 1e-9), f = n - whole;
    const FR = [[0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"], [1, ""]];
    let best = FR[0];
    for (const x of FR) if (Math.abs(f - x[0]) < Math.abs(f - best[0])) best = x;
    const w = best[0] === 1 ? whole + 1 : whole;
    return w && best[1] ? `${w} ${best[1]}` : best[1] || String(w);
  }
  const recipeHints = (ask, text) => recipeWork(ask, text)?.fact || "";
  // the same as a finished answer, for when converting or scaling is all that was asked ("double it", "in grams", "for 6 people")
  const RECIPE_WORDS = new Set("convert converted conversion double doubled twice triple tripled quadruple half halve halved scale scaled make makes made recipe batch ingredients ingredient amounts amount quantities everything serve serves serving servings feed people persons person guests adults kids portions units unit metric imperial american grams gram kilos millilitres milliliters litres liters celsius fahrenheit centigrade degrees cups cup ounces pounds use using instead change put turn change only just also now would times".split(" "));
  function recipeDone(ask, text) {
    if (ftokens(ask).some((w) => !RECIPE_WORDS.has(w) && !/^\d+$/.test(w) && !(w in NUM_WORDS))) return "";
    const r = recipeWork(ask, text);
    if (!r) return "";
    const name = dataLine(text, "Recipe");
    return `Here's ${name ? `**${name}**` : "the recipe"} ${r.how}:\n\n${r.items.map((x) => "- " + x).join("\n")}` +
      (r.heat.length ? `\n\n${r.heat.map((x) => x.replace(" = ", " is ")).join(", ").replace(/^./, (c) => c.toUpperCase())}.` : "") + (r.scaled ? "\n\nA bigger or smaller batch can need a different pan and a few minutes more or less, so go by how it looks." : "");
  }
  function recipeWork(ask, text) {
    const m = String(text || "").match(/^=== THE PAGE'S OWN DATA \(exact facts the site provides: [^)]*\brecipe\b[^)]*\) ===\n([\s\S]*?)(?:\n\n=== |$)/);
    if (!m) return null;
    const words = (s) => String(s || "").toLowerCase().replace(new RegExp(`\\b(${Object.keys(NUM_WORDS).join("|")})\\b`, "g"), (w) => NUM_WORDS[w]);
    const q = words(ask).replace(/double[- ]?check|half (?:an? )?(?:hour|minute|day|way)|halfway/g, " ");
    const makes = parseFloat((m[1].match(/^Makes: (\d+(?:\.\d+)?)/m) || [])[1]) || 0;
    const aboutAmounts = /\b(?:recipe|batch|it|this|amounts?|ingredients?|quantit(?:y|ies)|portions?|servings?|scale|make|cook|bake)\b/.test(q);
    let f = 0;
    if (/\b(?:double|doubled|twice)\b|\b2x\b|\bx2\b/.test(q) && aboutAmounts) f = 2;
    else if (/\b(?:triple|tripled)\b|\b3x\b|\bx3\b/.test(q) && aboutAmounts) f = 3;
    else if (/\b(?:quadruple|quadrupled)\b|\b4x\b|\bx4\b/.test(q) && aboutAmounts) f = 4;
    else if (/\b(?:half|halve|halved)\b/.test(q) && aboutAmounts) f = 0.5;
    else {
      const n = q.match(/\b(?:for|feed|feeds|serve|serves|serving)\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:people|persons?|servings?|portions?|guests?|adults|kids|of us)\b/);
      const want = n ? +(n[1] || n[2]) : 0;
      if (want && makes) f = want / makes;
      else { const x = q.match(/\b(\d+(?:\.\d+)?)\s?x\b|\bx\s?(\d+(?:\.\d+)?)\b|\btimes\s+(\d+(?:\.\d+)?)\b/); if (x && aboutAmounts) f = +(x[1] || x[2] || x[3]); }
    }
    const to = unitTarget(ask); // "in grams", "use Celsius"
    if (f > 50) f = 0;
    if ((!f || f === 1) && !to) return null;
    const scaling = !!f && f !== 1;
    if (!scaling) f = 1;
    const items = m[1].split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    if (!items.length) return null;
    const makesNow = scaling && makes ? `, making ${fmtQty(makes * f, true)} instead of ${makes}` : "";
    const how = f === 2 ? "doubled" : f === 3 ? "tripled" : f === 0.5 ? "halved" : `scaled by ${Math.round(f * 100) / 100}`;
    const out = items.map((l) => {
      if (!scaling) return l;
      const p = words(l).match(QTY_RE);
      if (!p) return `${l} (no amount to scale)`;
      const a = parseQty(p[1]), b = p[2] ? parseQty(p[2]) : NaN, rest = l.slice(l.length - p[3].length);
      if (!isFinite(a)) return l;
      const metric = METRIC.test(rest);
      return `${fmtQty(a * f, metric)}${isFinite(b) ? "–" + fmtQty(b * f, metric) : ""} ${rest}`.trim();
    });
    if (to) {
      const done = out.map((l) => convertText(words(l).length === l.length ? l : words(l), to, true));
      const temps = [];
      for (const l of m[1].split("\n")) if (/^\d+\. /.test(l)) convertText(l, to, true, temps);
      const heat = [...new Set(temps.filter((x) => /°/.test(x)))];
      if (done.some((l, i) => l !== out[i]) || heat.length) return { items: done, heat, scaled: scaling, how: `${scaling ? how + " and " : ""}in ${to === "metric" ? "metric" : "US"} units${makesNow}`,
        fact: `The recipe in ${to === "metric" ? "metric" : "US"} units${scaling ? `, scaled by ${Math.round(f * 100) / 100}` : ""}, worked out in code, so use these amounts exactly (spoons are kept where a recipe would): ${done.join("; ")}.` + (heat.length ? ` Temperatures: ${heat.join("; ")}.` : "") };
      if (!scaling) return null;
    }
    return { items: out, heat: [], scaled: true, how: how + makesNow, fact: `The recipe ${how}${makes ? ` (makes ${fmtQty(makes * f, true)} instead of ${makes})` : ""}, worked out in code, so use these amounts exactly: ${out.join("; ")}.` };
  }
  // ----- arithmetic and date maths, done exactly in code -----
  // Small models get sums, percentages and "how many days until" wrong with total confidence, so when the question contains one the
  // result is worked out here and handed over as a fact (it also counts as a source for the answer check).
  // numbers, + - * / and brackets only, evaluated by hand so that nothing a user types is ever run as code
  function evalArithmetic(src) {
    const t = src.match(/\d+(?:\.\d+)?|[()+\-*/]/g) || [];
    let i = 0;
    const peek = () => t[i], next = () => t[i++];
    const expr = () => { let v = term(); while (peek() === "+" || peek() === "-") v = next() === "+" ? v + term() : v - term(); return v; };
    const term = () => { let v = unary(); while (peek() === "*" || peek() === "/") v = next() === "*" ? v * unary() : v / unary(); return v; };
    const unary = () => { if (peek() === "-") { next(); return -unary(); } if (peek() === "+") { next(); return unary(); } return atom(); };
    const atom = () => {
      const x = next();
      if (x === "(") { const v = expr(); if (next() !== ")") throw new Error("bracket"); return v; }
      if (x === undefined || !/^\d/.test(x)) throw new Error("number");
      return parseFloat(x);
    };
    const v = expr();
    if (i !== t.length) throw new Error("trailing");
    return v;
  }
  function calcHints(text) {
    const t = String(text || "");
    const num = (x) => parseFloat(String(x).replace(/,/g, ""));
    const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
    const N = "\\d[\\d,]*(?:\\.\\d+)?", out = [];
    for (const m of t.matchAll(new RegExp(`(${N})\\s*%\\s*of\\s*[$€£]?\\s*(${N})`, "gi"))) out.push(`${m[1]}% of ${m[2]} = ${fmt((num(m[1]) * num(m[2])) / 100)}`);
    const pc = t.match(new RegExp(`(?:percent(?:age)?|%)\\s*(?:change|increase|decrease|difference|growth)\\s*(?:from|between)\\s*[$€£]?\\s*(${N})\\s*(?:to|and)\\s*[$€£]?\\s*(${N})`, "i"));
    if (pc && num(pc[1])) { const a = num(pc[1]), b = num(pc[2]); out.push(`the change from ${pc[1]} to ${pc[2]} is ${fmt(((b - a) / a) * 100)}% (${b >= a ? "an increase" : "a decrease"} of ${fmt(Math.abs(b - a))})`); }
    const operand = `[$€£]?\\(?${N}\\)?`, op = "(?:\\s*[+×÷*]\\s*|\\s+[-x/]\\s+)";
    for (const m of t.matchAll(new RegExp(`(?<![\\w./-])${operand}(?:${op}${operand})+(?![\\w/-])`, "g"))) {
      const expr = m[0].replace(/[$€£,]/g, "").replace(/×|\sx\s/g, " * ").replace(/÷/g, " / ");
      if (!/^[\d\s.+\-*/()]+$/.test(expr)) continue;
      if (/\b(?:pages?|pp?|sections?|chapters?|ch|figures?|fig|tables?|steps?|parts?|items?|lines?|vol|no)\.?\s*$/i.test(t.slice(Math.max(0, m.index - 12), m.index))) continue; // "page 3 - 4" is a range, not a sum
      try {
        const v = evalArithmetic(expr);
        if (Number.isFinite(v) && !(v < 0 && !/\b(?:calculate|subtract|minus|what is|what's|how much|equals?)\b|=/i.test(t))) out.push(`${m[0].trim()} = ${fmt(v)}`);
      } catch {}
    }
    if (/\b(?:how many|how long|number of)\s+(?:days|weeks)\b|\bdays?\s+(?:until|till|since|between|from)\b/i.test(t)) {
      const found = [];
      for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) found.push({ at: m.index, y: +m[1], mo: +m[2] - 1, d: +m[3] });
      for (const m of t.matchAll(new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "gi"))) found.push({ at: m.index, y: m[3] ? +m[3] : 0, mo: MON_N(m[1]) - 1, d: +m[2] });
      for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON})\\.?(?:,?\\s+(\\d{4}))?\\b`, "gi"))) found.push({ at: m.index, y: m[3] ? +m[3] : 0, mo: MON_N(m[2]) - 1, d: +m[1] });
      const dates = found.sort((a, b) => a.at - b.at).slice(0, 2);
      const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const show = (d) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      const days = (a, b) => Math.round((b - a) / 864e5);
      const mk = (x, ref) => { let d = new Date(x.y || today.getFullYear(), x.mo, x.d); if (!x.y && /\b(?:until|till|to)\b/i.test(t) && d < today) d = new Date(today.getFullYear() + 1, x.mo, x.d); return d; };
      if (dates.length) {
        const a = dates.length === 2 ? mk(dates[0]) : today, b = dates.length === 2 ? mk(dates[1]) : mk(dates[0]);
        const n = days(a, b), wk = (Math.abs(n) / 7).toLocaleString("en-US", { maximumFractionDigits: 1 });
        out.push(dates.length === 2 ? `from ${show(a)} to ${show(b)} is ${Math.abs(n)} days (${wk} weeks)`
          : `today is ${show(today)}; ${show(b)} ${n === 0 ? "is today" : n > 0 ? `is ${n} days away (${wk} weeks)` : `was ${-n} days ago (${wk} weeks)`}`);
      }
    }
    return out.slice(0, 3).join("; ");
  }
  // ----- word games, worked out in code -----
  // Small models can't see the letters inside words (they read word pieces), so reasoning about a Wordle board goes wrong. From
  // the board the page reader saw, the facts are worked out here and handed over as given, like the arithmetic above; the model
  // only has to turn them into a hint. Returns "" when the page isn't a board this knows.
  function gameHints(text) {
    const t = String(text || "");
    const out = [];
    // which puzzle: "No. 1630" / "#1630" and a date, wherever the page shows them (the welcome screen, a header)
    const num = t.match(/\b(?:No\.|Puzzle|Game)\s?#?\s?(\d{3,5})\b|#(\d{3,5})\b/i);
    const day = t.match(/\b(?:Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)?[a-z]*,?\s*(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d\d)\b/);
    const puzzle = [num ? `No. ${num[1] || num[2]}` : "", day ? `${day[1]} ${day[2]}, ${day[3]}` : ""].filter(Boolean).join(", ");
    const block = screenOf(t);
    if (!block) return puzzle ? `The page shows puzzle ${puzzle}.` : "";
    if (puzzle) out.push(`The page shows puzzle ${puzzle}.`);
    const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th"];
    // Wordle-style tiles: "1st letter, C, correct"
    const tiles = [...block.matchAll(/^(\d)(?:st|nd|rd|th) letter, ([a-z]), (correct|present|absent)\b/gim)].map((m) => ({ pos: +m[1] - 1, l: m[2].toUpperCase(), st: m[3].toLowerCase() }))
      .concat([...block.matchAll(/^Row (\d+), tile (\d): ([a-z]) \((correct|present|absent)\)$/gim)].map((m) => ({ pos: +m[2] - 1, l: m[3].toUpperCase(), st: m[4].toLowerCase(), row: +m[1] })));
    const keys = [...block.matchAll(/^(?:add )?([a-z])(?: \[[a-z]\])? \((correct|present|absent)\)$/gim)].map((m) => ({ l: m[1].toUpperCase(), st: m[2].toLowerCase() }));
    if (tiles.length || keys.length >= 3) {
      const len = tiles.length ? Math.max(5, ...tiles.map((x) => x.pos + 1)) : 5;
      const green = Array(len).fill(""), notAt = new Map(), inWord = new Set(), out1 = new Set();
      for (const x of tiles) {
        if (x.st === "correct") { green[x.pos] = x.l; inWord.add(x.l); }
        else if (x.st === "present") { inWord.add(x.l); if (!notAt.has(x.l)) notAt.set(x.l, new Set()); notAt.get(x.l).add(x.pos); }
        else out1.add(x.l);
      }
      for (const k of keys) { if (k.st === "absent") out1.add(k.l); else inWord.add(k.l); }
      const absent = [...out1].filter((l) => !inWord.has(l)).sort();
      let rows = [...block.matchAll(/^Row \d+: ([A-Za-z]{4,8})$/gm)].map((m) => m[1].toUpperCase());
      if (!rows.length) { // unlabelled rows: rebuild the guesses from the positioned tiles
        const byRow = new Map();
        for (const x of tiles) if (x.row) { const r = byRow.get(x.row) || []; r[x.pos] = x.l; byRow.set(x.row, r); }
        rows = [...byRow.keys()].sort((a, b) => a - b).map((k) => byRow.get(k).join("")).filter((w) => w.length >= 4 && !w.includes(","));
      }
      const solved = green.every(Boolean);
      out.push("Word game board (worked out in code from the tiles, so treat these as certain):");
      if (rows.length) out.push(`Guesses so far: ${rows.join(", ")}${rows.length < 6 ? ` (${6 - rows.length} left)` : ""}.`);
      if (solved) out.push(`It's solved: the word is ${green.join("")}.`);
      else {
        if (green.some(Boolean)) out.push(`Letters in the right spot: ${green.map((l) => l || "_").join(" ")}.`);
        const yel = [...notAt].filter(([l]) => !green.includes(l) || notAt.get(l).size).map(([l, ps]) => `${l} (not ${[...ps].sort().map((p) => ORD[p]).join(" or ")})`);
        if (yel.length) out.push(`In the word but not in those spots: ${yel.join(", ")}.`);
        if (absent.length) out.push(`Not in the word: ${absent.join(", ")}.`);
        const unused = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((l) => !absent.includes(l) && !inWord.has(l));
        if (absent.length || inWord.size) out.push(`Letters not tried yet: ${unused.join(" ")}.`);
        out.push("For a hint, give a clue that narrows it down (a letter, its position, or what the word means) without saying the word, unless they ask for the answer.");
      }
    }
    // Spelling Bee-style hive: seven letters, one in the centre
    const hive = block.match(/^Letters drawn on the board: (.+)$/m);
    if (hive) {
      const cells = hive[1].trim().split(/\s+(?=[A-Za-z](?:\s|$))/).map((c) => c.trim());
      const letters = cells.map((c) => c[0].toUpperCase());
      const centre = cells.find((c) => /\(cent(?:re|er)\)/i.test(c));
      if (letters.length === 7 && centre && letters.every((l) => /[A-Z]/.test(l))) {
        out.push(`Letter hive (worked out in code): every word uses only ${letters.join(", ")}, must include the centre letter ${centre[0].toUpperCase()}, and is at least 4 letters long; letters can repeat. A word that uses all seven is a pangram.`);
      }
    }
    // anything selected on the board (Connections cards and the like)
    const picked = [...block.matchAll(/^(.{1,40}?) \((?:checked|selected|pressed)\)$/gm)].map((m) => m[1]);
    if (picked.length && picked.length <= 8) out.push(`Selected on the board right now: ${picked.join(", ")}.`);
    return out.join(" ");
  }
  // Once a Wordle-style board has been worked out in code, its raw tiles and keys (dozens of lines like "1st letter, C, absent" and
  // "add q (absent)") only repeat those facts at length: on the on-device model they took a good part of its window, and it read them
  // less reliably than the facts. They're left out of its prompt; the guesses and everything else on screen stay.
  const TILE_LINE = /^(?:\d(?:st|nd|rd|th) letter, [a-z], |Row \d+, tile \d: |(?:add )?[a-z](?: \[[a-z]\])? \((?:correct|present|absent)\)$)/i;
  function leanBoard(text) {
    const t = String(text || ""), i = pageHeadEnd(t);
    if (i < 0 || !screenOf(t) || !/\bWord game board\b/.test(gameHints(t))) return t;
    return t.slice(0, i).split("\n").filter((l) => !TILE_LINE.test(l)).join("\n") + t.slice(i);
  }
  // ----- the NYT's own puzzle data -----
  // Asked for an answer, the model guessed from the clues, or took it from whichever answer page a search turned up (another day's, or
  // garbled on the way), and was often plainly wrong. The puzzle the game loads comes with its solution, and it's read here the same way
  // the game loads it, with your own NYT sign-in (a puzzle your account can't open stays closed). Answers and checks are then written in
  // code, exactly. For a hint, one safe fact is worked out in code and the model is never told the answer, so it can't give it away.
  const nytCache = new Map();
  async function nytFetch(path, signal, html) {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 9000), onAbort = () => c.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch("https://www.nytimes.com" + path, { credentials: "include", headers: { Accept: html ? "text/html" : "application/json" }, signal: c.signal });
      if (!res.ok) return null;
      return html ? await res.text() : await res.json();
    } catch (e) { if (signal?.aborted) throw e; return null; }
    finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
  }
  // Spelling Bee and Letter Boxed keep theirs in the page: window.gameData = {…}
  const gameDataOf = (html) => { const m = String(html || "").match(/window\.gameData\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };
  const upper = (x) => String(x || "").toUpperCase().trim();
  function parseCrossword(j) {
    const b = Array.isArray(j?.body) ? j.body[0] : j?.body;
    if (!Array.isArray(b?.clues) || !Array.isArray(b?.cells)) return null;
    const clues = b.clues.map((c) => {
      const cells = (c?.cells || []).map((i) => upper(b.cells[i]?.answer));
      const text = [].concat(c?.text || []).map((t) => (typeof t === "string" ? t : t?.plain || "")).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      return { label: String(c?.label ?? ""), dir: /^d/i.test(c?.direction || "") ? "Down" : "Across", text, cells, answer: cells.join("") };
    }).filter((c) => c.label && c.cells.length);
    if (clues.length < 4 || clues.filter((c) => c.cells.every(Boolean)).length < clues.length * 0.9) return null; // no solution in it
    return { kind: "crossword", clues, date: String(j?.publicationDate || "").slice(0, 10) };
  }
  // The crosswords change over at 10pm New York time, so late in the evening "today's" on the page can be tomorrow's: the page's own
  // date decides, when it shows one close to today.
  function shownDay(page) {
    const t = String(page?.text || ""), i = t.indexOf(PAGE_TEXT_SEP);
    const m = t.slice(i >= 0 ? i : 0).slice(0, 2500).match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d\d)\b/);
    if (!m) return "";
    const d = new Date(+m[3], ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(m[1]), +m[2]);
    return Math.abs(d - new Date()) < 2.5 * 86400000 ? isoDay(d) : "";
  }
  async function nytPuzzle(page, signal) {
    const g = whichGame(page);
    if (!g?.id) return null;
    const shown = g.day.today && /^(?:mini|midi|daily)$/.test(g.id) ? shownDay(page) : "";
    const iso = g.day.iso, key = g.id + "|" + iso + "|" + shown;
    if (nytCache.has(key)) return nytCache.get(key);
    let d = null;
    if (g.id === "wordle") {
      const j = await nytFetch(`/svc/wordle/v2/${iso}.json`, signal);
      if (/^[a-z]{5}$/i.test(j?.solution || "")) d = { kind: "wordle", answer: upper(j.solution) };
    } else if (g.id === "connections") {
      const j = await nytFetch(`/svc/connections/v2/${iso}.json`, signal);
      const groups = (j?.categories || []).map((c) => ({ title: String(c?.title || "").trim(), words: (c?.cards || []).map((x) => upper(x?.content || x?.image_alt_text)).filter(Boolean) })).filter((c) => c.words.length === 4);
      if (groups.length === 4) d = { kind: "connections", groups };
    } else if (g.id === "strands") {
      const j = await nytFetch(`/svc/strands/v2/${iso}.json`, signal);
      const words = (j?.themeWords || j?.theme_words || []).map(upper).filter(Boolean);
      if (j?.spangram && words.length) d = { kind: "strands", clue: String(j.clue || "").trim(), spangram: upper(j.spangram), words };
    } else if (g.id === "spelling-bee" && g.day.today) {
      const t = gameDataOf(await nytFetch("/puzzles/spelling-bee", signal, true))?.today;
      if (t?.answers?.length && t?.pangrams?.length) d = { kind: "bee", pangrams: t.pangrams.map(upper), answers: t.answers.map(upper) };
    } else if (g.id === "letter-boxed" && g.day.today) {
      const t = gameDataOf(await nytFetch("/puzzles/letter-boxed", signal, true));
      const sol = (t?.ourSolution || []).map(upper).filter(Boolean);
      if (sol.length) d = { kind: "boxed", solution: sol };
    } else if (/^(?:mini|midi|daily)$/.test(g.id)) {
      const p = `/svc/crosswords/v6/puzzle/${g.id}`;
      for (const path of g.day.today ? [shown && `${p}/${shown}.json`, `${p}.json`, `${p}/${iso}.json`] : [`${p}/${iso}.json`]) {
        if (path && (d = parseCrossword(await nytFetch(path, signal)))) break;
      }
    }
    if (!d) return null; // (not remembered: you may be signed in next time)
    d.name = g.name; d.short = g.short; d.day = g.day;
    if (d.date && d.date !== iso && /^20\d\d-\d\d-\d\d$/.test(d.date)) {
      const [y, mo, dd] = d.date.split("-").map(Number);
      d.day = { ...g.day, today: false, iso: d.date, long: new Date(y, mo - 1, dd).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) };
    }
    nytCache.set(key, d);
    return d;
  }
  // what a message about the puzzle wants: { mode: "answer" | "check" | "hint" | "", ref: { label, dir } | null, guess }
  const NO_SPOIL = /\b(?:hints?|nudge|clue me in|without (?:telling|giving|revealing|spoil\w*|showing)|(?:don'?t|do not) (?:tell|give|reveal|spoil|show)|no spoilers?)\b/i;
  const ANSWER_ASK = /\b(?:answers?|solutions?|solve[ds]?|reveal|give up|spoil it|just tell me|fill (?:it|this|the (?:grid|rest)) in|what(?:'?s| is| are| was) (?:the |today'?s )?(?:word|wordle|spangram|pangrams?|theme words|categories|groups))\b/i;
  const CLUE_REF = /\b(\d{1,3})\s*-?\s*(across|down)\b|\b(\d{1,3})-?([ad])\b|\b(across|down)\s+(\d{1,3})\b/i;
  const NOT_GUESS = /^(?:right|correct|wrong|means?|it|that|this|hints?|clues?|answers?|about|for|the|an?|long|letters?|across|down|solved|done|today|tomorrow|yesterday|please|now|here|puzzle|game|then|again|hard|easy|good|possible)$/i;
  const GROUPS = ["Yellow", "Green", "Blue", "Purple"];
  function gameAsk(text) {
    const t = String(text || "");
    const r = t.match(CLUE_REF);
    const ref = r ? { label: r[1] || r[3] || r[6], dir: /^d/i.test(r[2] || r[4] || r[5]) ? "Down" : "Across" } : null;
    if (/\bhow am i doing\b/i.test(t)) return { mode: "", ref };
    // a guess to check: "is it CRANE?", "what about CRANE?", "is CRANE right?", "is 4 down OREO?", "4 down is OREO", "OREO for 4 down?"
    const W = "[\"“'‘]?([a-z]{2,21})[\"”'’]?", END = "\\s*[?.!]*\\s*$";
    const said = /^\s*what(?:'?s| is| are| was| does)\b/i.test(t) ? null
      : t.match(new RegExp("\\b(?:is|could|can) (?:it|the (?:word|answer)|today'?s (?:word|wordle|answer))(?: be)?\\s+" + W + END, "i"))
      || t.match(new RegExp("\\b(?:what|how) about\\s+" + W + END, "i"))
      || t.match(new RegExp("\\bis\\s+" + W + "\\s+(?:right|correct|it|the (?:word|answer))" + END, "i"))
      || t.match(new RegExp("^\\s*(?:it'?s|i (?:think|guess|bet)(?: it'?s)?)\\s+" + W + END, "i"))
      || (ref && (t.match(new RegExp("(?:^|\\s)(?:is\\b.*(?:across|down|\\d-?[ad])|(?:across|down|\\d-?[ad])\\s+(?:is|=|be))\\s+" + W + END, "i")) || t.match(new RegExp("^\\s*" + W + "\\s+(?:for|at|in)\\s+(?:\\d|across|down)", "i"))));
    const guess = said && !NOT_GUESS.test(said[1]) ? said[1].toUpperCase() : "";
    if (guess && !NO_SPOIL.test(t)) return { mode: "check", ref, guess };
    if (!NO_SPOIL.test(t) && /\b(?:are|is|do|does|could)\b.*\b(?:a group|together|belong|a category|connected)\b/i.test(t)) return { mode: "check", ref, guess: "" }; // Connections
    if (NO_SPOIL.test(t) || (ref && /\bmeans?\b/i.test(t))) return { mode: "hint", ref };
    if (ref && /\b(?:what(?:'?s| is)|answers?|solve|tell me|give me|reveal|solution)\b/i.test(t)) return { mode: "answer", ref };
    if (ANSWER_ASK.test(t)) return { mode: "answer", ref };
    if (/\b(?:help|stuck|next (?:word|step|move)|where (?:do|should) i|what (?:does|do) the clues?)\b/i.test(t)) return { mode: "hint", ref };
    return { mode: "", ref };
  }
  const clueText = (c) => (c.text || "").replace(/\*/g, "∗").replace(/\[/g, "(").replace(/\]/g, ")"); // nothing the markdown would take as bold or a citation
  const dayNote = (d) => (d.day.today ? "today's" : "the") + (d.day.today ? "" : " " + d.day.long);
  // An answer written in code: the whole solution, one clue, one Connections group.
  function gameAnswer(d, ask, text) {
    const day = d.day.today ? "Today's" : `The ${d.day.long}`;
    if (d.kind === "wordle") return `${d.day.today ? "Today's Wordle" : `The Wordle for ${d.day.long}`} is **${d.answer}**.`;
    if (d.kind === "connections") {
      const i = GROUPS.findIndex((c) => new RegExp("\\b" + c + "\\b", "i").test(text || ""));
      if (i >= 0 && d.groups[i]) return `${GROUPS[i]} is **${d.groups[i].title}**: ${d.groups[i].words.join(", ")}.`;
      return `${day} Connections groups:\n\n` + d.groups.map((g, k) => `- **${GROUPS[k]}: ${g.title}**: ${g.words.join(", ")}`).join("\n");
    }
    if (d.kind === "strands") return `The spangram is **${d.spangram}**${d.clue ? ` (the theme is “${d.clue}”)` : ""}. The theme words are ${d.words.join(", ")}.`;
    if (d.kind === "bee") return `${day} pangram${d.pangrams.length > 1 ? "s are" : " is"} **${d.pangrams.join(", ")}**.\n\nAll ${d.answers.length} words: ${d.answers.map((w) => (d.pangrams.includes(w) ? `**${w}**` : w)).join(", ")}.`;
    if (d.kind === "boxed") return `The NYT's own solution is **${d.solution.join(" – ")}**. There are often other ways to solve it.`;
    if (d.kind === "crossword") {
      if (ask?.ref) {
        const c = d.clues.find((x) => x.label === ask.ref.label && x.dir === ask.ref.dir);
        return c ? `**${c.label} ${c.dir}** (${clueText(c)}) is **${c.answer}**.` : `There's no ${ask.ref.label} ${ask.ref.dir} in this puzzle.`;
      }
      const part = (dir) => `**${dir}**\n\n` + d.clues.filter((c) => c.dir === dir).map((c) => `- **${c.label}** ${clueText(c)}: **${c.answer}**`).join("\n");
      return `Here are the answers to ${dayNote(d)} ${d.short === "the crossword" ? "crossword" : d.short.replace(/^the /, "")}, from the NYT's own puzzle:\n\n${part("Across")}\n\n${part("Down")}`;
    }
    return "";
  }
  // "is it CRANE?", "is 4 down OREO?", "are APPLE, PEAR, … a group?": answered yes or no, without giving anything else away
  function gameCheck(d, ask, text) {
    if (d.kind === "wordle" && ask.guess.length === 5) return ask.guess === d.answer ? `Yes, it's **${d.answer}**!` : `No, it isn't ${ask.guess}. Want a hint?`;
    if (d.kind === "crossword" && ask.ref && ask.guess) {
      const c = d.clues.find((x) => x.label === ask.ref.label && x.dir === ask.ref.dir);
      if (c) return ask.guess === c.answer ? `Yes, ${c.label} ${c.dir} is **${c.answer}**.` : `No, ${c.label} ${c.dir} isn't ${ask.guess}${ask.guess.length !== c.answer.length ? ` (it needs ${c.answer.length} letters, not ${ask.guess.length})` : ""}. Want a hint?`;
    }
    if (d.kind === "connections") {
      const up = " " + upper(text).replace(/[^A-Z0-9]+/g, " ") + " ";
      const picked = d.groups.flatMap((g, i) => g.words.filter((w) => up.includes(" " + w.replace(/[^A-Z0-9]+/g, " ") + " ")).map((w) => ({ w, i })));
      if (picked.length === 4) {
        const n = Math.max(...GROUPS.map((_, i) => picked.filter((p) => p.i === i).length));
        return n === 4 ? "Yes, those four are a group!" : n === 3 ? "Close: three of those belong together, but one doesn't." : n === 2 ? "Not quite: only two of those belong together." : "No, those are all from different groups.";
      }
    }
    return "";
  }
  // One safe fact for a hint; each further hint in the chat gives a little more. The model puts it into words.
  function gameHint(d, ask, n, page) {
    const letters = (w) => `${w.length} letter${w.length === 1 ? "" : "s"}`;
    let fact = "";
    if (d.kind === "wordle") {
      const vowels = [...d.answer].filter((c) => "AEIOU".includes(c)).length, twice = new Set(d.answer).size < 5;
      const green = (gameHints(page?.text || "").match(/Letters in the right spot: ([A-Z_](?: [A-Z_]){4})/) || [])[1]?.split(" ") || [];
      const open = [0, 1, 2, 3, 4].filter((i) => green[i] !== d.answer[i]);
      const ORD = ["first", "second", "third", "fourth", "fifth"];
      fact = n === 0 ? `the word has ${vowels} vowel${vowels === 1 ? "" : "s"} and ${twice ? "a letter that appears twice" : "no repeated letters"}`
        : open.length ? `the ${ORD[open[(n - 1) % open.length]]} letter is ${d.answer[open[(n - 1) % open.length]]}` : "every letter they have is already in the right place";
    } else if (d.kind === "connections") {
      const g = d.groups;
      fact = n === 0 ? `${g[0].words[0]} and ${g[0].words[2]} belong together` : n <= 4 ? `the ${GROUPS[n - 1].toLowerCase()} group is "${g[n - 1].title}"` : `${g[3].words[(n - 5) % 4]} is in the purple group`;
    } else if (d.kind === "strands") {
      const w = d.words[Math.max(0, n - 2) % d.words.length];
      fact = n === 0 ? `the spangram has ${letters(d.spangram)} and starts with ${d.spangram[0]}` : n === 1 ? `the spangram starts with ${d.spangram.slice(0, Math.ceil(d.spangram.length / 2))}` : `a theme word has ${letters(w)} and starts with ${w.slice(0, 2)}`;
    } else if (d.kind === "bee") {
      const w = d.answers[(n * 7) % d.answers.length], p = d.pangrams[0];
      fact = n === 0 ? `there are ${d.answers.length} words in all and ${d.pangrams.length} pangram${d.pangrams.length === 1 ? "" : "s"}; a pangram starts with ${p.slice(0, 2)} and has ${letters(p)}` : `a word starting with ${w.slice(0, Math.min(3, w.length - 1))} has ${letters(w)}`;
    } else if (d.kind === "boxed") {
      const w = d.solution[Math.max(0, n - 1) % d.solution.length];
      fact = n === 0 ? `the NYT's own solution takes ${d.solution.length} word${d.solution.length === 1 ? "" : "s"}` : `word ${1 + (Math.max(0, n - 1) % d.solution.length)} of the NYT's solution starts with ${w[0]} and has ${letters(w)}`;
    } else if (d.kind === "crossword") {
      const c = ask?.ref ? d.clues.find((x) => x.label === ask.ref.label && x.dir === ask.ref.dir) : d.clues[n % d.clues.length];
      if (!c) return "";
      const k = ask?.ref ? n : Math.floor(n / d.clues.length), L = c.cells.length;
      const show = new Set(k === 0 ? [0] : k === 1 ? [0, L - 1] : k === 2 ? [0, L - 1, Math.floor(L / 2)] : c.cells.map((_, i) => i).filter((i) => i !== 1));
      fact = `${c.label} ${c.dir} ("${clueText(c)}") is ${letters(c.answer)} and fits ${c.cells.map((x, i) => (show.has(i) ? x : "_")).join(" ")}`;
    }
    return fact ? `The hint to give now, worked out from the NYT's own solution: ${fact}. Say it in a friendly sentence; you can add what the clue is getting at. You haven't been told the answer, so don't guess it or say you know it.` : "";
  }
  // ----- checking an answer against its sources in plain code (no model involved) -----
  // Figures, dates and long quotes in the answer must really appear in the page or the sources. Citations like [2] are checked too:
  // a sentence whose figures are only in source 3 gets [3], and a citation to a source that doesn't exist is dropped.
  const MON = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const MON_N = (w) => ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(w.slice(0, 3).toLowerCase()) + 1;
  const NUM_RE = /(?<![\w.,])([$€£¥]\s?)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s?(%|percent|per cent|thousand|million|billion|trillion|bn|mm|k|m|b)?(?:st|nd|rd|th)?(?![\w])/gi;
  const DATE_A = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON})\\b\\.?`, "gi");
  const DATE_B = new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi");
  const UNIT_X = { "%": 1, percent: 1, "per cent": 1, k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, trillion: 1e12 };
  const numKey = (m) => String(Number((parseFloat(m[2].replace(/,/g, "") + (m[3] || "")) * (UNIT_X[(m[4] || "").toLowerCase()] || 1)).toPrecision(9)));
  const normText = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function indexSource(t) {
    const nums = new Set(), dates = new Set();
    for (const m of String(t).matchAll(NUM_RE)) nums.add(numKey(m));
    for (const m of String(t).matchAll(DATE_A)) dates.add(MON_N(m[2]) + "-" + +m[1]);
    for (const m of String(t).matchAll(DATE_B)) dates.add(MON_N(m[1]) + "-" + +m[2]);
    for (const m of String(t).matchAll(/\b(?:19|20)\d\d-(\d\d)-(\d\d)\b/g)) dates.add(+m[1] + "-" + +m[2]);
    return { nums, dates, norm: " " + normText(t) + " " };
  }
  const sourceHas = (ix, f) => (f.kind === "num" ? ix.nums.has(f.key) : f.kind === "date" ? ix.dates.has(f.key) : ix.norm.includes(" " + f.key + " "));
  function factsOf(sentence) {
    let t = sentence.replace(/\[\d{1,2}(?:\s*,\s*\d{1,2})*\]/g, " ").replace(/\[L\d+\]/g, " ");
    const facts = [];
    // A straight quote mark only opens a quote when a word starts right after it and none ends right before it. Paired in the order they
    // come, the words between two quotes were taken for a quote themselves.
    const QUOTE = /“([^”\n]{12,240})”|(?<![\p{L}\p{N}.,!?;:%)…])"(?=\S)([^"\n]{12,240}?)"/gu;
    for (const m of t.matchAll(QUOTE)) {
      // (words put in [brackets] were added by whoever is quoting)
      for (const piece of (m[1] || m[2]).split(/…|\.\.\.|\[[^\]]*\]/)) { const n = normText(piece); if (n.split(" ").length >= 3) facts.push({ kind: "quote", key: n, shown: "“" + piece.trim().slice(0, 60).replace(/\*/g, "") + "”" }); }
    }
    t = t.replace(QUOTE, " "); // a quote is checked as a whole, not again figure by figure
    for (const re of [DATE_B, DATE_A].reverse()) {
      t = t.replace(re, (all, a, b) => { const mon = re === DATE_A ? b : a, day = re === DATE_A ? a : b; facts.push({ kind: "date", key: MON_N(mon) + "-" + +day, shown: all.trim() }); return " "; });
    }
    for (const m of t.matchAll(NUM_RE)) {
      const plain = !m[1] && !m[3] && !m[4] && m[2].replace(/,/g, "").length < 2; // a lone digit ("3 reasons") is not a figure
      if (!plain) facts.push({ kind: "num", key: numKey(m), shown: m[0].trim() });
    }
    return facts;
  }
  function groundAnswer(text, ev) {
    if (!ev) return { text, unsupported: [] };
    const base = indexSource(ev.base + "\n" + new Date().getFullYear());
    const per = (ev.sources || []).map(indexSource);
    const anywhere = (f) => sourceHas(base, f) || per.some((p) => sourceHas(p, f));
    const unsupported = [];
    const parts = text.split(/(?<=[.!?])(\s+)/);
    for (let k = 0; k < parts.length; k += 2) {
      let sent = parts[k];
      if (!sent) continue;
      if (/\[\d{1,2}\]/.test(sent)) { // a citation to a source that doesn't exist is dropped
        const fixed = sent.replace(/\s?\[(\d{1,2})\]/g, (m, n) => (+n >= 1 && +n <= per.length ? m : "")).replace(/\s+([.,;:!?])/g, "$1");
        if (fixed !== sent) sent = fixed;
      }
      const facts = factsOf(sent);
      if (facts.length) {
        const cited = [...new Set([...sent.matchAll(/\[(\d{1,2})\]/g)].map((m) => +m[1]))];
        const miss = cited.length ? facts.filter((f) => !cited.some((n) => sourceHas(per[n - 1], f))) : facts.filter((f) => !anywhere(f));
        if (cited.length && miss.length) {
          const alt = per.findIndex((p, i) => !cited.includes(i + 1) && miss.every((f) => sourceHas(p, f)));
          if (alt >= 0 && cited.length === 1) sent = sent.replace(`[${cited[0]}]`, `[${alt + 1}]`); // right fact, wrong source number
          else unsupported.push(...miss.filter((f) => !anywhere(f)));
        } else unsupported.push(...miss);
      }
      parts[k] = sent;
    }
    let out = parts.join("");
    const shown = [...new Set(unsupported.map((f) => f.shown))].slice(0, 3);
    if (shown.length && !/Heads-up: I couldn't find/.test(out)) {
      const list = shown.length > 1 ? shown.slice(0, -1).join(", ") + " or " + shown.at(-1) : shown[0];
      out += `\n\n*Heads-up: I couldn't find ${list} in the page or the sources I read, so treat ${shown.length > 1 ? "those" : "that"} as unverified.*`;
    }
    return { text: out, unsupported };
  }
  // The two structured replies the small model gives. Guided generation fills the fields, so nothing has to be fished out of prose.
  const tool = (name, description, properties, required) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
  const QUERY_TOOL = tool("submit_search_query", "Hand over the web search query you wrote.", {
    say: { type: "string", description: "One short, casual first-person sentence (max 25 words), spoken to the user as \"you\" (e.g. \"The tweet doesn't say when it ships, so let me look that up.\"); never describe the user, or the page's author, in the third person, about what the page already tells them, if anything, and that you're looking further." },
    query: { type: "string", description: "The web search query: 3 to 9 specific words, real names instead of it/this/that." },
    alt: { type: "string", description: "Optional second query for another part of the question or another angle. Empty if not needed." },
  }, ["say", "query"]);
  const ROUTE_TOOL = tool("choose_next_step", "Say what to do next to answer the user's latest message.", {
    action: { type: "string", description: "Exactly one of: none (the page is enough), search (search the web), links (open links from the numbered list)." },
    say: { type: "string", description: "One short, casual first-person sentence (max 25 words), spoken to the user as \"you\" (e.g. \"The tweet doesn't say when it ships, so let me look that up.\"); never describe the user, or the page's author, in the third person, about what the page does or doesn't tell them and that you're looking further. Empty when action is none." },
    query: { type: "string", description: "The web search query when action is search, otherwise empty." },
    alt: { type: "string", description: "Optional second search query, otherwise empty." },
    links: { type: "string", description: "Comma-separated numbers from the link list when action is links (as many as allowed when the request is about the links in general), otherwise empty." },
  }, ["action"]);
  const TOOL_HINT = (name) => ` If you can call tools, give your reply by calling ${name} with these fields instead of writing the lines.`;
  // the sentence said before looking something up. The small model sometimes narrates instead ("ldt is talking about macOS and
  // wants the release date"): a sentence that never says I/me/let me/you is dropped, and the plain default is used instead.
  const cleanSay = (t) => {
    const s = String(t || "").trim().replace(/^["“]+|["”]+$/g, "").replace(/\s+(?:SEARCH|LINKS|ALT):.*$/i, "").slice(0, 220);
    return /\b(?:i|i'm|i'll|i've|me|my|let me|let's|you|your|you're)\b/i.test(s.replace(/[’‘]/g, "'")) && !/\b(?:the user|user wants|user is asking|wants to know)\b/i.test(s) ? s : "";
  };
  // Writes the web search query from the whole conversation (earlier questions, the answers given, the page), not from the last
  // message alone. Returns { query, alt, say } or null when the model gave nothing usable. With the globe on this is the only
  // routing call (the old separate "should I search?" call was always answered yes there, so it only added a round trip).
  async function composeQuery(convo, page, signal) {
    const last = [...convo].reverse().find((m) => m.role === "user");
    const msg = (last?.label || last?.content || "").replace(/\s+/g, " ").slice(0, 500);
    const small = provider() === "apple";
    const line = (m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${(m.label || m.content || "").replace(/\s+/g, " ").slice(0, m.role === "assistant" ? (small ? 220 : 500) : (small ? 160 : 320))}`;
    const history = convo.slice(small ? -5 : -9, -1).map(line).join("\n");
    const excerpt = page?.text ? focusText(page.text, msg, small ? 700 : 1800) : "";
    const game = whichGame(page);
    const ctx = `Today is ${todayLong()}.\n` +
      (page?.title ? `Page the user is on: ${page.title}${page.url ? " (" + hostOf(page.url) + ")" : ""}\n` : "") +
      (game ? `This is ${game.day.today ? "today's " : ""}${game.name}${game.day.today ? "" : ", " + game.day.long}, a daily puzzle.${game.about ? " " + game.about : ""} The query must name exactly this game and ${game.day.today ? "today's date" : "this puzzle's date"} (e.g. "${game.q} hint ${game.day.query}"), or it will find hints for another game or another day.\n` : "") +
      (excerpt ? `Page excerpt:\n${excerpt}\n` : "") +
      (history ? `Conversation so far:\n${history}\n` : "") + `Latest user message: ${msg}`;
    let r;
    try { r = await askStructured(QUERY_WRITER_SYSTEM + TOOL_HINT(QUERY_TOOL.function.name), ctx, QUERY_TOOL, signal); } catch (e) { if (signal?.aborted) throw e; return null; }
    const out = r.text || "";
    let q = tidyQuery(r.args?.query || out.match(/SEARCH:\s*(.+)/i)?.[1], msg);
    if (!q) return null;
    q = datedGameQuery(anchorQuery(q, msg, page), page);
    let alt = tidyQuery(r.args?.alt || out.match(/ALT:\s*(.+)/i)?.[1], msg);
    if (alt) alt = datedGameQuery(alt, page);
    if (alt && sameQuery(alt, q)) alt = "";
    if (!alt && game) alt = `${game.q} answer ${game.day.query}`; // a second angle: hint pages usually also give the answer
    return { query: q, alt, say: cleanSay(r.args?.say || out.match(/SAY:\s*(.+)/i)?.[1]) };
  }
  // Asks the model whether to search the web or open some of the page's links; returns { query } or { links }.
  // Only a short, locally ranked candidate list is shown (never all of the page's links), which is what lets a 4,096-token
  // model choose well.
  async function planSearch(convo, page, forced, signal, candidates = [], allowSearch = true) {
    const last = [...convo].reverse().find((m) => m.role === "user");
    const msg = (last?.label || last?.content || "").slice(0, 400);
    const options = candidates.slice(0, Math.max(12, linkBudget()));
    // the globe is on and there are no links to choose between: it is going to search, so write the query straight away (one call)
    if (forced && allowSearch && !options.length) {
      const c = await composeQuery(convo, page, signal);
      return c ? { query: c.query, alt: c.alt, links: [], say: c.say } : { query: datedGameQuery(fallbackQuery(msg, page), page), alt: "", links: [], say: "" };
    }
    const small = provider() === "apple";
    const recent = convo.slice(small ? -4 : -7, -1).map((m) => `${m.role}: ${(m.label || m.content || "").replace(/\s+/g, " ").slice(0, m.role === "assistant" ? (small ? 160 : 320) : (small ? 140 : 240))}`).join("\n");
    const linkList = options.length
      ? `Links embedded in the current page (choose by number):\n${options.map((x, i) => `${i + 1}. ${x.title.slice(0, 80)} (${hostOf(x.url)})${x.ctx && x.ctx !== x.title ? " — " + x.ctx.slice(0, 90) : ""}`).join("\n")}\n`
      : "";
    const excerpt = page?.text ? focusText(page.text, msg, small ? 900 : 2500) : "";
    const ctx = `Today is ${todayLong()}.\n` + (page?.title ? `Page: ${page.title}${page.url ? " (" + hostOf(page.url) + ")" : ""}\n` : "") + (excerpt ? `Page excerpt:\n${excerpt}\n` : "") + linkList +
      (options.length ? `You may choose up to ${Math.min(options.length, linkBudget())} links; when the request is about the links in general, choose that many.\n` : "") + (recent ? `Recent chat:\n${recent}\n` : "") + `User message: ${msg}`;
    let out = "", args = null;
    try {
      const r = await askStructured((!allowSearch ? ROUTER_LINKS : forced ? ROUTER_FORCED : ROUTER_SYSTEM) + TOOL_HINT(ROUTE_TOOL.function.name), ctx, ROUTE_TOOL, signal);
      out = r.text || ""; args = r.args;
    } catch (e) { if (signal?.aborted) throw e; }
    const action = String(args?.action || "").toLowerCase();
    const say = cleanSay(args?.say || out.match(/SAY:\s*(.+)/i)?.[1]);
    const linkNums = args ? (action === "links" ? String(args.links || "") : "") : options.length ? (out.match(/LINKS:\s*([\d,\s]+)/i)?.[1] || "") : "";
    const links = options.length ? [...new Set((linkNums.match(/\d+/g) || []).map(Number))].filter((n) => n > 0 && n <= options.length).slice(0, linkBudget()).map((n) => options[n - 1]) : [];
    if (links.length) return { query: "", links, say };
    if (!allowSearch) return { query: "", links: [], say: "" }; // no globe: never a web query
    const rawQ = args ? (action === "search" || forced ? args.query : "") : out.match(/SEARCH:\s*(.+)/i)?.[1];
    const q = rawQ ? datedGameQuery(anchorQuery(tidyQuery(rawQ, msg), msg, page), page) : "";
    let alt = tidyQuery(args ? args.alt : out.match(/ALT:\s*(.+)/i)?.[1], msg);
    if (alt && sameQuery(alt, q)) alt = "";
    if (q) return { query: q, alt, links: [], say }; // the router already saw the recent chat, so its query stands (no second call)
    if (forced) {
      const composed = await composeQuery(convo, page, signal);
      if (composed) return { query: composed.query, alt: composed.alt, links: [], say: say || composed.say };
    }
    // no usable query from the model: build one from the message (and the page's subject) rather than sending the raw message
    return { query: forced ? fallbackQuery(msg, page) : "", alt: "", links: [], say: forced ? say : "" };
  }

  // ----- how much of the on-device window a text takes -----
  // Fitted against Apple's own tokenizer (within about 10% on prose, code, tables, web addresses, German, Japanese and Korean). It used
  // to be characters divided by 3.2, which counted prose 25% too high and a table of figures 40% too low: digits are a token each.
  function estTokens(str) {
    let n = 0;
    for (const m of String(str || "").matchAll(/([A-Z]{3,})|([A-Za-zÀ-ɏ]+)|( ?\d)|([぀-ヿ㐀-鿿가-힯])|\n|\S/g))
      n += m[1] ? m[1].length / 2.6 : m[2] ? (m[2].length <= 8 ? 1 : m[2].length / 6) : m[3] ? m[3].length : m[4] ? 0.58 : 1;
    return Math.ceil(n);
  }
  // the text of a page without its data and on-screen blocks
  const bodyText = (t) => { t = String(t || ""); const i = pageHeadEnd(t); return i >= 0 ? t.slice(i + PAGE_TEXT_SEP.length) : t; };
  const dataBlock = (t) => (String(t || "").match(/^=== THE PAGE'S OWN DATA [^\n]*\n([\s\S]*?)(?:\n\n=== |$)/) || [])[1] || "";
  const dataLine = (t, label) => (dataBlock(t).match(new RegExp(`^${label}: (.+)$`, "m")) || [])[1] || "";

  // ----- units, converted in code -----
  // "How much is that in grams?", "use Celsius", "how far is that in km": the on-device model is told never to convert anything (it gets
  // it wrong), so it's done here, for the amounts in the question, a recipe's ingredients and temperatures, or the figures on the page.
  const UNIT_DEFS = [ // [pattern, kind, size in g / ml / m / km/h / m², "us" or "metric"]
    ["°\\s?F|degrees? F(?:ahrenheit)?|F(?:ahrenheit)?(?![\\w'])", "temp", 1, "us"], ["°\\s?C|degrees? C(?:elsius)?|C(?:elsius)?(?![\\w'])", "temp", 1, "metric"],
    ["fl\\.? ?oz\\.?|fluid ounces?", "ml", 29.5735, "us"], ["oz\\.?|ounces?", "g", 28.3495, "us"], ["lbs?\\.?|pounds?", "g", 453.592, "us"],
    ["cups?", "ml", 236.588, "us"], ["pints?", "ml", 473.176, "us"], ["quarts?", "ml", 946.353, "us"], ["gallons?", "ml", 3785.41, "us"], ["sticks?", "g", 113.4, "us"],
    ["sq\\.? ?ft\\.?|square (?:feet|foot)", "m2", 0.092903, "us"], ["acres?", "m2", 4046.86, "us"], ["mph|miles per hour", "kmh", 1.609344, "us"],
    ["miles?|mi", "m", 1609.344, "us"], ["yards?|yds?", "m", 0.9144, "us"], ["feet|foot|ft\\.?", "m", 0.3048, "us"], ["inch(?:es)?|in\\.(?!\\w)|″", "m", 0.0254, "us"],
    ["km\\/h|kph|kilomet(?:er|re)s per hour", "kmh", 1, "metric"], ["m²|sq\\.? ?m|sqm|square met(?:er|re)s?", "m2", 1, "metric"], ["hectares?|ha", "m2", 10000, "metric"],
    ["kg|kilos?|kilograms?", "g", 1000, "metric"], ["mg|milligrams?", "g", 0.001, "metric"], ["g|gr|grams?", "g", 1, "metric"],
    ["ml|millilit(?:er|re)s?", "ml", 1, "metric"], ["cl", "ml", 10, "metric"], ["dl", "ml", 100, "metric"], ["l|lit(?:er|re)s?", "ml", 1000, "metric"],
    ["km|kilomet(?:er|re)s?", "m", 1000, "metric"], ["cm|centimet(?:er|re)s?", "m", 0.01, "metric"], ["mm|millimet(?:er|re)s?", "m", 0.001, "metric"], ["m|met(?:er|re)s?", "m", 1, "metric"],
  ].map(([p, kind, k, sys]) => ({ re: new RegExp(`^(?:${p})$`, "i"), p, kind, k, sys }));
  const AMOUNT = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+\\s+\\d+\\/\\d+|\\d+\\s?[½⅓⅔¼¾⅛⅜⅝⅞⅕]|\\d+\\/\\d+|[½⅓⅔¼¾⅛⅜⅝⅞⅕]|\\d+(?:\\.\\d+)?";
  const MEASURE_RE = new RegExp(`(?<![\\w.,$€£/])(-?(?:${AMOUNT}))(?:\\s?(?:-|–|to)\\s?(${AMOUNT}))?(\\s?-?\\s?)(${UNIT_DEFS.map((u) => u.p).join("|")})(?![\\w²/])`, "gi");
  const unitOf = (s) => UNIT_DEFS.find((u) => u.re.test(String(s).trim()));
  const sig = (n, d = 3) => { if (!n) return "0"; const p = Math.max(0, d - 1 - Math.floor(Math.log10(Math.abs(n)))); return Number(n.toFixed(Math.min(p, 4))).toLocaleString("en-US", { maximumFractionDigits: 4 }); };
  // grams in a cup, for what is weighed rather than poured
  const CUP_G = [[/almond (?:flour|meal)/, 96], [/(?:powdered|icing|confectioners'?) sugar/, 120], [/brown sugar/, 213], [/corn ?starch|cornflour/, 120], [/flour/, 120], [/sugar/, 200], [/peanut butter/, 260], [/butter(?!milk)/, 227], [/cocoa/, 85],
    [/\brice\b/, 185], [/\boats?\b|oatmeal/, 90], [/honey|syrup|molasses/, 340], [/parmesan|pecorino/, 100], [/cheddar|mozzarella|gruy|cheese/, 113], [/chocolate chips?/, 170], [/walnut|pecan|almond|cashew|hazelnut|\bnuts\b/, 120],
    [/yog(?:h)?urt|sour cream|cr[eè]me fra/, 240], [/panko/, 60], [/bread ?crumbs/, 110], [/raisins/, 150]];
  function convertMeasure(v, u, to, what, cooking) {
    if (u.kind === "temp") { const c = to === "metric" ? ((v - 32) * 5) / 9 : (v * 9) / 5 + 32; return { n: cooking ? Math.round(c / 5) * 5 : Math.round(c * 10) / 10, unit: to === "metric" ? "°C" : "°F" }; }
    let x = v * u.k;
    const kind = u.kind;
    if (to === "metric") {
      if (cooking && kind === "ml" && u.re.test("cups")) { const d = CUP_G.find(([re]) => re.test(String(what).toLowerCase())); if (d) { const g = v * d[1]; return { n: g >= 50 ? Math.round(g / 5) * 5 : Math.round(g), unit: "g" }; } }
      if (cooking && (kind === "ml" || kind === "g") && x < 1000) return { n: x >= 50 ? Math.round(x / 5) * 5 : Math.round(x), unit: kind };
      if (kind === "g") return x >= 1000 ? { n: x / 1000, unit: "kg" } : { n: x, unit: "g" };
      if (kind === "ml") return x >= 1000 ? { n: x / 1000, unit: "litres" } : { n: x, unit: "ml" };
      if (kind === "m") return x >= 1000 ? { n: x / 1000, unit: "km" } : x >= 1 ? { n: x, unit: "m" } : { n: x * 100, unit: "cm" };
      if (kind === "kmh") return { n: x, unit: "km/h" };
      return x >= 10000 ? { n: x / 10000, unit: "hectares" } : { n: x, unit: "m²" };
    }
    if (kind === "g") return x >= 453.592 ? { n: x / 453.592, unit: "lb" } : { n: x / 28.3495, unit: "oz" };
    if (kind === "ml") return x < 14 ? { n: x / 4.92892, unit: "tsp" } : x < 59 ? { n: x / 14.7868, unit: "tbsp" } : x >= 3785 ? { n: x / 3785.41, unit: "gallons" } : { n: x / 236.588, unit: "cups" };
    if (kind === "m") return x >= 800 ? { n: x / 1609.344, unit: "miles" } : x >= 0.9 ? { n: x / 0.3048, unit: "ft" } : { n: x / 0.0254, unit: "inches" };
    if (kind === "kmh") return { n: x / 1.609344, unit: "mph" };
    return x >= 4046 ? { n: x / 4046.86, unit: "acres" } : { n: x / 0.092903, unit: "sq ft" };
  }
  // the text with every amount that isn't in the wanted system converted; found: "350°F = 175°C" pairs
  function convertText(text, to, cooking, found) {
    return String(text).replace(MEASURE_RE, (all, a, b, gap, unit, at, str) => {
      const u = unitOf(unit);
      if (!u || u.sys === to) return all;
      if (/^(?:F|C|m|l|g|mi|ha)$/.test(unit) && gap === "" && !/^\d/.test(all)) return all;
      const num = (s) => (/,\d{3}/.test(s) ? parseFloat(s.replace(/,/g, "")) : String(s).startsWith("-") ? -parseQty(s.slice(1)) : parseQty(s));
      const v = num(a), w = b ? num(b) : NaN;
      if (!isFinite(v)) return all;
      const what = str.slice(at + all.length, at + all.length + 40), r = convertMeasure(v, u, to, what, cooking);
      // a range keeps the unit of its larger end: 1–2 lb is 0.454–0.907 kg, not "454 g–907 g"
      const r2 = isFinite(w) ? convertMeasure(w, u, to, what, cooking) : null;
      const out = (r2 && r2.unit === r.unit ? `${sig(r.n)}–${sig(r2.n)}` : r2 ? `${sig(r.n)} ${r.unit}–${sig(r2.n)}` : sig(r.n)) + (/^°/.test((r2 || r).unit) ? "" : " ") + (r2 || r).unit;
      if (found && !found.some((x) => x.startsWith(all.trim() + " = "))) found.push(`${all.trim()} = ${out}`);
      return out;
    });
  }
  const METRIC_WORD = /^(?:metric|si|grams?|g|kg|kilos?|kilograms?|mg|celsius|centigrade|c|°c|ml|millilit\w+|lit(?:er|re)s?|l|cm|centimet\w+|mm|millimet\w+|met(?:er|re)s?|m|km|kilomet\w+|kph|km\/h|hectares?)$/i;
  const US_WORD = /^(?:imperial|us|american|fahrenheit|f|°f|cups?|ounces?|oz|pounds?|lbs?|miles?|mph|feet|foot|ft|inch(?:es)?|yards?|gallons?|acres?)$/i;
  // which system the question wants, or "" when it isn't asking for a conversion
  function unitTarget(ask) {
    const q = String(ask || "").replace(/[’‘]/g, "'");
    const sysOf = (w) => (METRIC_WORD.test(w) ? "metric" : US_WORD.test(w) ? "us" : "");
    const many = q.match(/\bhow many\s+([\w/°]+)/i); // "how many grams is 2 cups"
    if (many && sysOf(many[1]) && /\b(?:is|are|in|does|equals?)\b/i.test(q.slice(many.index + many[0].length))) return sysOf(many[1]);
    for (const m of [...q.matchAll(/\b(?:in|into|to|as|use|using|convert(?: (?:it|this|that|them|everything|the \w+))?(?: to)?)\s+(?:degrees\s+|the\s+)?(°?[a-z][\w/]*)/gi)].reverse()) if (sysOf(m[1])) return sysOf(m[1]);
    return /\bconvert\b|\bunits\b/i.test(q) ? (/\b(?:metric|celsius|grams)\b/i.test(q) ? "metric" : /\b(?:imperial|fahrenheit|cups)\b/i.test(q) ? "us" : "") : "";
  }
  function unitHints(ask, pageText) {
    const to = unitTarget(ask);
    if (!to) return "";
    let found = [];
    convertText(ask, to, false, found);
    if (!found.length && pageText && !/\brecipe\b/.test(dataKinds(pageText).join(" "))) {
      const body = bodyText(pageText);
      convertText(focusText(body, ask, 3000), to, false, found);
      if (!found.length) convertText(body.slice(0, 40000), to, false, found);
    }
    found = found.slice(0, 12);
    return found.length ? `Converted exactly in code: ${found.join("; ")}` : "";
  }

  // ----- tables on the page, added up in code -----
  // "What did I spend on food?" on a bank statement, "which is the cheapest?", "what's the average?". A small model can't add a column up,
  // and the big ones slip too. Code finds the table, the column and the rows (the model only says which rows are "food") and does the sum.
  const cellNum = (c) => {
    let s = String(c || "").trim().replace(/[−–]/g, "-");
    const neg = /^\(.*\)$/.test(s) || /^[$€£¥]?\s?-|^-|-$|\bDR$/i.test(s);
    if (!/^[-+(]?\s?(?:[$€£¥]|[A-Z]{3})?\s?-?\d[\d.,\s]*\)?\s?(?:%|[$€£¥]|[A-Z]{2,3})?-?$/.test(s) || /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(s)) return NaN;
    s = s.replace(/[^\d.,]/g, "");
    if (/,\d{1,2}$/.test(s) && !/\.\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); // 1.234,56 and 1,234.56
    const n = parseFloat(s);
    return isFinite(n) ? (neg ? -n : n) : NaN;
  };
  function pageTables(text) {
    const out = [];
    let cur = [];
    const close = () => {
      if (cur.length >= 3) {
        const first = cur[0], hasHead = first.every((c) => isNaN(cellNum(c)) || /^(?:19|20)\d\d$/.test(c)) && cur.slice(1).some((r) => r.some((c) => !isNaN(cellNum(c)))); // a header may be years: 2023 | 2024 | 2025
        const head = hasHead ? first : [], rows = (hasHead ? cur.slice(1) : cur).filter((r) => !/^(?:sub-?\s?)?totals?\b|^(?:opening|closing|running) balance\b/i.test(r[0] || ""));
        const w = Math.max(...rows.map((r) => r.length), 0);
        const nums = Array.from({ length: w }, (_, i) => i).filter((i) => rows.filter((r) => !isNaN(cellNum(r[i]))).length >= rows.length * 0.6);
        // the same table carried on (a long one is often split up, with its header repeated)
        const last = out[out.length - 1], same = last && last.nums.join() === nums.join() && (hasHead ? last.head.join("|") === head.join("|") : !last.head.length);
        if (nums.length && rows.length >= 2) { if (same) last.rows.push(...rows); else out.push({ head, rows, nums }); }
      }
      cur = [];
    };
    for (const line of bodyText(text).split("\n")) {
      const cells = line.includes(" | ") ? line.split(" | ").map((c) => c.trim()) : /\S\t/.test(line) ? line.split("\t").map((c) => c.trim()) : null;
      if (cells && (!cur.length || Math.abs(cells.length - cur[0].length) <= 1)) cur.push(cells);
      else { close(); if (cells) cur.push(cells); }
    }
    close();
    return out;
  }
  const MONEY_HEAD = /\b(?:amount|price|total|cost|spent|spend|charges?|debit|paid|value|sum|fee|salary|revenue)\b/i, NOT_FIGURE = /^(?:#|no\.?|id|rank|year|date|day|month|zip|phone|ref\w*|order)$/i;
  function tableAsk(ask) {
    const q = String(ask || "").toLowerCase().replace(/[’‘]/g, "'");
    const op = /\b(?:average|mean)\b/.test(q) ? "average" : /\b(?:highest|most expensive|priciest|largest|biggest|maximum)\b/.test(q) ? "highest" : /\b(?:lowest|cheapest|least expensive|smallest|minimum)\b/.test(q) ? "lowest"
      : /\b(?:total|sum|add(?:ed)? (?:it |them |these |this |all )?up|altogether|in all)\b|\bhow much\b.{0,60}\b(?:spend|spent|paid|earn|earned|made|charged)\b|\bspen[dt]\b/.test(q) ? "total"
      : /\bhow many\b/.test(q) ? "count" : "";
    return op ? { op, spend: /\b(?:spen[dt]|pay|paid|charged|expenses?|purchases?|payments?)\b/.test(q), q } : null;
  }
  const TABLE_STOP = new Set("about altogether expense expenses purchase purchases payment payments what what's whats how much many did does was were are the and for with all any this that these those them there here page table list column row rows total sum add added average mean highest lowest cheapest expensive most least largest biggest smallest priciest maximum minimum spend spent pay paid cost costs owe charged altogether have has had from out your you give tell show which who when where can could please just each every month week year last one ones thing things statement account price amount value worked work money figure figures number numbers item items".split(" "));
  // Which entries are "food"? Asked for a list of numbers, the on-device model missed Chipotle and added Netflix. Made to say what each one
  // is first, it gets them right, a few at a time.
  const ROWS_SYSTEM = "For every numbered line of a table, say in two or three words what it is, then whether it fits what the user asks about. One line each, in this form: number. name: what it is: yes or no.";
  async function matchEntries(names, topic, signal) {
    const groups = [];
    for (let i = 0; i < names.length; i += 14) groups.push(names.slice(i, i + 14));
    const picked = new Set();
    await pool(groups, MODEL_PARALLEL, async (g) => {
      const out = await askOnce(ROWS_SYSTEM, `The user asks about: ${topic}\n\n${g.map((n, i) => `${i + 1}. ${n}`).join("\n")}`, signal, true);
      for (const l of out.split("\n")) { const m = l.match(/^\s*\**(\d+)[.):].*\b(yes|no)\b\W*$/i); if (m && /yes/i.test(m[2]) && g[m[1] - 1]) picked.add(g[m[1] - 1]); }
    });
    return picked.size > names.length * 0.8 && names.length > 4 ? null : picked; // yes to nearly everything: it didn't understand, so it isn't used
  }
  // before: the question before this one, for "and on transport?" and "what was the biggest one?"
  // Returns { fact: for the model, say: the same as an answer, for showing as it is } or null.
  async function tableFacts(ask, text, signal, before = "") {
    const prev = tableAsk(before), want = tableAsk(ask) || (prev && /^\s*(?:and|what about|how about)\b/i.test(ask) && ask.length < 60 ? { ...prev, q: String(ask).toLowerCase() } : null);
    if (!want) return null;
    const tables = pageTables(text);
    if (!tables.length) return null;
    const words = [...new Set((want.q.match(/[\p{L}\p{N}']{3,}/gu) || []))].filter((w) => !TABLE_STOP.has(w));
    // the table and column the question means: one it names, else the one that holds money, else the only figures there are
    let best = null;
    for (const t of tables) for (const c of t.nums) {
      const hd = t.head[c] || "";
      if (NOT_FIGURE.test(hd.trim())) continue;
      const named = hd && want.q.includes(hd.toLowerCase()) ? 6 : words.some((w) => hd.toLowerCase().includes(w)) ? 4 : 0;
      const money = (t.rows.some((r) => /[$€£¥]/.test(r[c] || "")) ? 3 : 0) + (MONEY_HEAD.test(hd) ? 2 : 0) - (/balance/i.test(hd) ? 3 : 0);
      const s = named + money + Math.min(2, t.rows.length / 10) + (t.rows.some((r) => words.some((w) => r.join(" ").toLowerCase().includes(w))) ? 2 : 0);
      if (!best || s > best.s) best = { s, t, c };
    }
    if (!best) return null;
    const { t, c } = best, hd = (t.head[c] || "").toLowerCase();
    const textCols = Array.from({ length: Math.max(...t.rows.map((r) => r.length)) }, (_, i) => i).filter((i) => !t.nums.includes(i));
    const label = (r) => textCols.map((i) => r[i]).filter((x) => x && !/^\d{1,4}[-/.]\d{1,2}([-/.]\d{1,4})?$/.test(x)).join(", ").slice(0, 70) || r[0];
    const named = words.some((w) => hd.includes(w)); // "the average gas bill", with a column called Gas: "bill" isn't something to look for in the rows
    const topic = words.filter((w) => !hd.includes(w) && !(named && /^(?:bills?|readings?|usage|levels?|rates?|scores?|results?|column)$/.test(w)));
    let rows = t.rows.filter((r) => !isNaN(cellNum(r[c]))), about = "", judged = false;
    if (!topic.length && prev?.spend) want.spend = true;
    if (topic.length) {
      const stem = (w) => w.replace(/(?:ies|es|s)$/, "");
      const lit = rows.filter((r) => topic.some((w) => label(r).toLowerCase().includes(stem(w))));
      const exact = lit.length && topic.some((w) => lit.every((r) => r.some((x) => stem(String(x).toLowerCase()) === stem(w)))); // a category column says so itself
      let picked = lit;
      if (!exact) { // which merchants are "food": the one thing here that needs a model
        const names = [...new Set(rows.map(label))].slice(0, 126);
        let ok = null;
        try { ok = await matchEntries(names, topic.join(" "), signal); } catch (e) { if (signal?.aborted) throw e; }
        if (!ok && !lit.length) return null; // can't tell which rows are meant: left to the answer itself
        if (ok) { picked = rows.filter((x) => lit.includes(x) || ok.has(label(x))); judged = true; }
      }
      if (!picked.length) return null;
      rows = picked; about = ` about “${topic.join(" ")}”`;
    }
    let vals = rows.map((r) => cellNum(r[c]));
    if (want.spend && vals.some((v) => v < 0) && vals.some((v) => v > 0)) { // money out and money in share a column: keep the side that is spending
      const out = t.rows.filter((r) => cellNum(r[c]) < 0).length >= t.rows.length / 2 ? -1 : 1;
      rows = rows.filter((_, i) => Math.sign(vals[i]) === out); vals = rows.map((r) => cellNum(r[c]));
    }
    if (!rows.length) return null;
    const sample = String(rows[0][c]), cur = (sample.match(/[$€£¥]/) || [""])[0], pct = /%/.test(sample);
    // as many decimals as the column has; money always has two or none (Excel keeps 88.40 as 88.4)
    const places = Math.max(...t.rows.map((r) => { const n = cellNum(r[c]); return isNaN(n) ? 0 : (String(n).split(".")[1] || "").length; }));
    const dec = !places ? 0 : cur || MONEY_HEAD.test(hd) ? 2 : Math.min(4, places);
    const show = (n) => { const a = want.spend ? Math.abs(n) : n; return (a < 0 ? "-" : "") + cur + Math.abs(a).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: Math.max(dec, want.op === "average" ? 2 : dec) }) + (pct ? "%" : ""); };
    const sum = Math.round(vals.reduce((a, b) => a + b, 0) * 1e4) / 1e4;
    const list = rows.slice(0, 14).map((r) => `${label(r)} ${show(cellNum(r[c]))}`).join("; ") + (rows.length > 14 ? `; and ${rows.length - 14} more` : "");
    const col = t.head[c] ? `, “${t.head[c]}” column` : "";
    const size = (r) => (want.spend ? Math.abs(cellNum(r[c])) : cellNum(r[c])), by = [...rows].sort((a, b) => size(a) - size(b)); // the biggest expense is the most negative figure
    if (want.op === "highest") by.reverse();
    const res = want.op === "total" ? `the total${about} is ${show(sum)} (${rows.length} rows: ${list})`
      : want.op === "average" ? `the average${about} is ${show(sum / rows.length)} over ${rows.length} rows`
      : want.op === "count" ? `${rows.length} rows${about}: ${list}`
      : `the ${want.op}${about} is ${show(cellNum(by[0][c]))}: ${label(by[0])}`;
    const which = named ? ` ${hd}` : "";
    const on = topic.length ? (want.spend ? ` on ${topic.join(" ")}` : ` for ${topic.join(" ")}`) : "", n = rows.length, items = rows.slice(0, 20).map((r) => `- ${label(r)}: ${show(cellNum(r[c]))}`).join("\n") + (n > 20 ? `\n- and ${n - 20} more` : "");
    const say = (want.op === "total" ? (want.spend ? `You spent **${show(sum)}**${on}` : `The total${which}${on} is **${show(sum)}**`) + `, added up from ${n} row${n === 1 ? "" : "s"}:\n\n${items}`
      : want.op === "average" ? `The average${which}${on} is **${show(sum / n)}**, over ${n} rows that add up to ${show(sum)}.`
      : want.op === "count" ? `**${n}**${on}:\n\n${items}`
      : `The ${want.op}${which}${on} is **${label(by[0])}**, at **${show(cellNum(by[0][c]))}**.` + (by.length > 2 ? ` After that come ${label(by[1])} (${show(cellNum(by[1][c]))}) and ${label(by[2])} (${show(cellNum(by[2][c]))}).` : "")) +
      (judged ? `\n\nI went by the names to decide which rows are ${topic.join(" ")}, so give ${want.op === "total" || want.op === "count" ? "the list" : "that"} a quick look.` : "");
    // a plain question about the figures is answered with exactly this on the on-device model; anything more goes to the model with the fact
    const plain = want.q.length < 110 && !/\b(?:why|explain|compare|should|advice|trends?|how (?:can|do|could)|tips?|save|chart|graph|percent\w*|per (?:day|week|month))\b|%/.test(want.q);
    return { fact: `Worked out exactly in code from the table${col}: ${res}`, say: plain ? say : "" };
  }

  // ----- a page translated in full, in parts -----
  // The on-device model can't hold a long page and its translation at once, so the page is translated a few paragraphs at a time, in order.
  const LANGS = "English|Spanish|French|German|Italian|Portuguese|Dutch|Danish|Swedish|Norwegian|Japanese|Korean|Chinese|Vietnamese|Turkish|Polish|Russian|Ukrainian|Arabic|Hebrew|Hindi|Greek|Czech|Romanian|Hungarian|Finnish|Indonesian|Thai";
  const CARRY_ON = /^\s*(?:please\s+)?(?:carry on|continue|keep going|go on|(?:and |translate )?the rest|next(?: part)?)\b/i;
  // Proofreading goes the same way, and what was changed is then worked out by comparing the two texts word by word.
  // Returns null, or { kind, lang, text, store (what remembers how far it got), page: true for the page itself, more: true to carry on }.
  const PROOF_TASK = /^\s*(?:(?:please|can you|could you|would you|now|and)\s+)*(?:proofread|(?:fix|correct|check) (?:the |my |any |its )?(?:grammar|spelling|typos?))\b/i;
  function partsJob(m, page, convo, ongoing) {
    const q = String(m?.content || ""), unfinished = (s) => !!s?.partly && s.partly.next < s.partly.of;
    if (CARRY_ON.test(q)) {
      const it = unfinished(ongoing?.store) ? ongoing : unfinished(page) ? { text: bodyText(page.text), store: page, page: true } : null;
      if (it) return { ...it, kind: it.store.partly.kind, lang: it.store.partly.lang, more: true };
      if (ongoing?.store.partly && ongoing.of === convo?.filter((x) => x.role === "user").at(-2)) return { ...ongoing, kind: ongoing.store.partly.kind, lang: ongoing.store.partly.lang, over: true };
    }
    const named = q.match(new RegExp(`\\b(?:in)?to\\s+(${LANGS})\\b`, "i")), said = named ? named[1][0].toUpperCase() + named[1].slice(1).toLowerCase() : "", own = pref("language", "").trim();
    const lang = (m?.fromSkill && own && (!said || said === "English") ? own : said || own) || "English";
    const kind = /^\s*(?:(?:please|can you|could you|would you|now|and)\s+)*translate\b/i.test(q) ? "translate" : PROOF_TASK.test(q) ? "proofread" : "";
    if (!kind) return null;
    const piece = textToWorkOn(m, convo);
    if (piece) return { kind, lang, text: bodyText(piece.text), store: piece.store };
    if (!page || page.none || page.youtube || (m?.refs || []).some((r) => !r.pageSource)) return null;
    if (kind === "proofread") return pageKind(page) === "gdoc" || (!m.fromSkill && pageKind(page) !== "mail" && /\b(?:this|the|my) (?:page|article|post|document|doc|text|story|essay)\b/i.test(q)) ? { kind, lang: "", text: bodyText(page.text), store: page, page: true } : null;
    if (!(m.fromSkill || /\btranslate\s+(?:this|it|that|all|everything|(?:the |this )?(?:whole|entire|full)|(?:the |this )?(?:page|article|post|text|story|document|email|thread))\b/i.test(q))) return null;
    if (/\b(?:title|headline|heading|word|phrase|sentence|quote|caption|first|last|main points)\b/i.test(q) || bodyText(page.text).length < 2600) return null;
    return { kind, lang, text: bodyText(page.text), store: page, page: true };
  }
  // What changed between a text and its corrected version: [[was, is], …], "" for nothing. Straight and curly quotes count as the same.
  function wordChanges(a, b) {
    const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean), same = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\*\*/g, ""), x = A.map(same), y = B.map(same);
    if (x.length * y.length > 4e6) return [];
    const L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = [];
    let i = 0, j = 0, was = [], is = [];
    const bare = (s, t) => { const p = (s.match(/[.,;:!?]+$/) || [""])[0]; return p && t.endsWith(p) && s.length > p.length ? [s.slice(0, -p.length), t.slice(0, -p.length)] : [s, t]; };
    const flush = () => {
      if (was.length && was.length === is.length) was.forEach((w, k) => { if (same(w) !== same(is[k])) out.push(bare(w, is[k])); }); // word for word
      else if (was.length || is.length) { // a word added or taken out: shown with the word before it
        const lead = was.length && is.length ? "" : i > 0 ? A[i - was.length - 1] || "" : "";
        out.push(bare([lead, ...was].filter(Boolean).join(" "), [lead, ...is].filter(Boolean).join(" ")));
      }
      was = []; is = [];
    };
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { flush(); i++; j++; }
      else if (j >= y.length || (i < x.length && L[i + 1][j] >= L[i][j + 1])) was.push(A[i++]);
      else is.push(B[j++]);
    }
    flush();
    return out;
  }
  const PROOF_SYSTEM = "You are a proofreader. Correct the spelling, grammar and punctuation of the user's text, and change nothing else: keep the wording, the tone, the line breaks and everything that is already right. Reply with only the corrected text.";
  // ----- work on one piece of text -----
  // "Translate this", "make it shorter", "proofread it": about what you selected, pasted or attached, or else the draft just written. The
  // on-device model gets that text and nothing else: with the page and the chat around it, it gave back a different text or the same one.
  const RESHAPE = /^\s*(?:(?:can|could|would|will) you\s+|please\s+|pls\s+|now\s+|ok(?:ay)?,?\s+|and\s+)*(?:(?:rewrite|re-?word|rephrase|paraphrase|shorten|condense|lengthen|polish|tidy up|translate|proofread|simplify|turn (?:it|this|that) into|(?:make|put|say) (?:it|this|that))\b|(?:fix|correct) (?:the |my |any |its )?(?:grammar|spelling|typos?)\b)/i;
  function textToWorkOn(m, convo) {
    if (!m || m.manage || !(RESHAPE.test(m.label || "") || RESHAPE.test(m.content || ""))) return null;
    const own = (m.refs || []).filter((r) => !r.pageSource);
    if (own.length) return own.length === 1 && own[0].kind !== "image" && !own[0].loading && String(own[0].text || "").trim() ? { text: own[0].text, store: own[0] } : null;
    if (m.fromSkill || /\b(?:the|this|that|my|whole|entire) (?:page|article|post|e-?mail|message|document|doc|story|thread|web ?site|site)\b/i.test(m.content || "")) return null;
    const i = (convo || []).indexOf(m), prev = (convo || []).slice(0, i < 0 ? undefined : i).reverse().find((x) => x.role === "assistant");
    return prev?.writing && prev.content ? { text: sansChanges(prev.content), store: prev } : null;
  }
  // a proofread text without the list of changes under it
  const sansChanges = (t) => String(t || "").replace(/\n+[#*_\s-]*(?:(?:list|summary) of )?(?:changes|corrections|what (?:i |was |has been )?changed)\b[^\n]*\n[\s\S]*$/i, "");
  const EDIT_SYSTEM = "You work on a piece of text for the user. Do what they ask to that text, and nothing else. Keep its meaning, its names, numbers and dates, its line breaks, and who is speaking to whom. Keep its language unless they ask for another. Add no new facts. ";
  const EDIT_PLAIN = "Reply with only the finished text, ready to paste: no introduction, no quotation marks around it and no notes.";
  const translateSystem = (lang) => `You are a translator. Translate the user's text into ${lang}. Translate all of it, from the first line to the last, and add nothing. Keep the paragraphs, names, numbers and web addresses as they are. Reply with only the translation.`;

  // ----- tidying tabs, on the small model -----
  // It can't be trusted with the whole job (a list of 40 tabs and a JSON format to keep to), so it only does the part that needs judgement,
  // one short line for each tab: what it's about, or whether it's one you mean. Code finds the duplicates, makes the groups out of those
  // lines, and writes the proposal you then approve.
  const TAB_TOPICS = "You sort browser tabs by subject. For every tab in the list write one line: its number, a colon, and its subject in one or two words, like 4: Gardening. Tabs that belong to the same trip, project, purchase, hobby or kind of work get exactly the same subject. Use broad subjects. For a sign-in page, or a tab that belongs with no other, write Other. Write one line for every tab and nothing else.";
  const NO_TOPIC = /^(?:other|others|misc\w*|general|none|unknown|various|n\/a|new tab|browser|web ?page|page|account|login|sign in)$/i;

  // ----- several pages side by side -----
  // Products, albums, jobs, events or places open in several tabs: a table built from each site's own data, so nothing is mixed up.
  const COMPARE_ASK = /\b(?:compare|comparison|versus|vs\.?|side by side|differences? between|which (?:one|is|of|should|has)|better|best|cheaper|cheapest|lightest|heaviest|(?:highest|lowest|top|best|worst)[- ](?:rated|price|rating|score)|most expensive|longest battery)\b/i;
  const NAME_LABEL = { product: "Product", recipe: "Recipe", job: "Job", event: "Event", place: "Place", album: "Album" };
  // Returns null, or { table: markdown, best: who wins on each row a machine can judge ("Lightest: Bose… (8.8 oz)"), names }.
  const ROW_BEST = [[/^price/i, "Cheapest", -1], [/rating$|score$|^rating/i, null, 1], [/^weight/i, "Lightest", -1], [/battery/i, "Longest battery life", 1], [/^salary|^pay/i, "Best paid", 1]];
  // "Which one is lightest?" has an exact answer on one of those rows. [the question, the row, 1 for the highest, how to put it]
  const ROW_ASK = [[/\b(?:cheap(?:er|est)|least expensive|lowest[- ]pric(?:e|ed)|costs? (?:the )?least)\b/i, /^price/i, -1, "The cheapest"], [/\b(?:most expensive|priciest|dearest|highest[- ]pric(?:e|ed)|costs? (?:the )?most)\b/i, /^price/i, 1, "The most expensive"],
    [/\blight(?:er|est)\b|\bweighs? (?:the )?least\b/i, /^weight/i, -1, "The lightest"], [/\bheav(?:ier|iest)\b|\bweighs? (?:the )?most\b/i, /^weight/i, 1, "The heaviest"],
    [/\b(?:highest|best|top|better)[- ](?:rated|ratings?|scores?|scoring|reviewed|reviews)\b|\brated (?:the )?(?:highest|higher|best|better)\b/i, /rating$|score$|^rating/i, 1, "The highest rated"], [/\b(?:lowest|worst)[- ](?:rated|ratings?|scores?|reviewed|reviews)\b/i, /rating$|score$|^rating/i, -1, "The lowest rated"],
    [/\b(?:longest|best|better|longer) battery\b|\blasts? (?:the )?long(?:er|est)\b/i, /battery/i, 1, "The one with the longest battery life"], [/\bpays? (?:the )?(?:most|more|best|better)\b|\b(?:best|highest|better)[- ]paid\b/i, /^salary|^pay/i, 1, "The best paid"]];
  // The whole answer, or "" when the question asks for anything more than that one measure.
  function pickOne(ask, cmp) {
    const t = String(ask || "").trim();
    if (!cmp || t.split(/\s+/).length > 10 || /\b(?:why|and|but|with|for|if|under|over|than|how|should|or|without|while|except|not|table|compare)\b/i.test(t)) return "";
    const asks = ROW_ASK.filter(([re]) => re.test(t));
    if (asks.length !== 1) return "";
    const [, row, dir, say] = asks[0], rows = cmp.ranks.filter((r) => row.test(r.label));
    if (rows.length !== 1) return "";
    const list = [...rows[0].list].sort((a, b) => (b.n - a.n) * dir), top = list.filter((x) => x.n === list[0].n), rest = list.slice(top.length);
    if (!rest.length) return `They're the same: ${list[0].v}.`;
    const tell = (x) => `${x.name} (${x.v})`;
    return `${say} ${top.length > 1 ? "are" : "is"} ${top.map((x) => `**${x.name}** (${x.v})`).join(" and ")}${rest.length === 1 ? `, against ${tell(rest[0])}` : `, then ${rest.slice(0, -1).map(tell).join(", ")} and ${tell(rest.at(-1))}`}.`;
  }
  function compareTable(pages) {
    const read = pages.map((p) => ({ kinds: dataKinds(p.text), lines: dataBlock(p.text).split("\n").map((l) => l.match(/^([A-Z][\w' ]{1,24}): (.+)$/)).filter(Boolean).map((m) => [m[1], m[2]]), title: p.title }));
    const kind = Object.keys(NAME_LABEL).find((k) => read.filter((r) => r.kinds.includes(k)).length >= 2);
    if (!kind) return null;
    const cols = read.filter((r) => r.kinds.includes(kind)).slice(0, 5);
    const skip = new Set([NAME_LABEL[kind], "Description", "Tracks", "Ingredients", "Steps", "Headline", "By", "Published", "Updated"]);
    const labels = [...new Set(cols.flatMap((c) => c.lines.map(([l]) => l)))].filter((l) => !skip.has(l)).filter((l) => cols.filter((c) => c.lines.some((x) => x[0] === l)).length >= Math.min(2, cols.length));
    if (!labels.length) return null;
    const get = (c, l) => (c.lines.find((x) => x[0] === l) || [])[1] || "";
    const cell = (s) => String(s || "not given").replace(/\|/g, "/").slice(0, 90);
    const names = cols.map((c) => cell(shortName(get(c, NAME_LABEL[kind]) || c.title, 40))), rows = labels.slice(0, 12), best = [], ranks = [];
    const bare = (s) => s.replace(/ \((?:in stock|[\d,]+ (?:reviews?|ratings?))\)$/, "");
    for (const l of rows) {
      const rule = ROW_BEST.find(([re]) => re.test(l));
      if (!rule) continue;
      const v = cols.map((c) => get(c, l)), n = v.map((x) => parseFloat((x.match(/\d[\d,]*(?:\.\d+)?/) || [""])[0].replace(/,/g, ""))), unit = v.map((x) => (x.replace(/[\d.,]+/, "").match(/[A-Za-z$€£"]+/) || [""])[0].toLowerCase());
      if (n.some((x) => isNaN(x)) || new Set(unit).size > 1) continue; // one has no figure, or they're in different units or currencies: not comparable
      const top = rule[2] > 0 ? Math.max(...n) : Math.min(...n), who = names.filter((_, i) => n[i] === top);
      ranks.push({ label: l, list: names.map((name, i) => ({ name, n: n[i], v: bare(v[i]) })) });
      if (who.length < names.length) best.push(`${rule[1] || "Highest " + l.toLowerCase().replace(/^rym/, "RYM").replace(/^pitchfork/, "Pitchfork")}: ${who.join(" and ")} (${bare(v[n.indexOf(top)])})`);
    }
    return { names, best, kind, ranks, table: `| | ${names.join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|\n` + rows.map((l) => `| **${l}** | ${cols.map((c) => cell(get(c, l))).join(" | ")} |`).join("\n") };
  }
  // The verdict under the table on the on-device model. In the usual prompt it only read the table out again; asked for one line each, it judges.
  const VERDICT_SYSTEM = "You help someone choose between a few things they have open in their browser. They can already see a table of the facts. " +
    "Write one line for each thing, in exactly this form: - **Name**: pick it if … (the kind of person or need it suits, and the fact that decides it, in under 25 words). " +
    "Give each a different reason. Use only the facts given, copied exactly, and never say something the facts contradict. Then stop: no introduction and no closing words.";

  // ----- fine print -----
  // Terms, privacy policies and contracts run to tens of thousands of words. What matters in them is always the same handful of things, so
  // code finds the clauses about each one, in the whole document, and the model only has to say what they mean.
  const TERMS_TITLE = /\b(?:terms (?:of (?:use|service|sale)|and conditions|& conditions)|privacy (?:policy|notice|statement)|(?:user|customer|service|licen[cs]e|subscription|rental|membership) agreement|eula|cookie policy|conditions of (?:use|sale)|terms)\b/i;
  const FINE_ASK = /\b(?:agree(?:ing)?|catch(?:es)?|fine print|sign(?:ing)? up|should i (?:worry|accept|sign)|red flags?|gotchas?|cancel\w*|refund\w*|my (?:data|rights|information)|summari[sz]e|summary|key (?:points|takeaways)|what does (?:it|this) say)\b/i;
  const CLAUSES = [
    ["Renewing by itself", /\b(?:auto(?:matic(?:ally)?)?[- ]?renew\w*|renew\w* automatically|recurring (?:charge|billing|payment|subscription)\w*|until (?:you )?cancel\w*)\b/gi],
    ["Free trials", /\b(?:free trial|trial period|end of (?:the|your) trial)\b/gi],
    ["Fees and price changes", /\b(?:late fees?|additional (?:fees|charges)|(?:change|increase|adjust|raise)\w* (?:the |our |its |your )?(?:price|pricing|fee|rate)s?|penalt(?:y|ies)|surcharge|non-?payment)\b/gi],
    ["Cancelling and refunds", /\b(?:cancel\w*|refund\w*|non-?refundable|money[- ]back)\b/gi],
    ["Your data and who gets it", /\b(?:sell|share|disclose|transfer)\w* (?:your |the |any )?(?:personal|information|data)\b|\bthird[- ]part(?:y|ies)\b|\badvertis\w+ partners?\b|\btrain\w* (?:our )?(?:models?|ai)\b/gi],
    ["What you upload", /\b(?:royalty-free|irrevocable|perpetual|sublicens\w+|worldwide licen[cs]e|grant (?:us|\w+) a[\w, -]{0,60}licen[cs]e)\b/gi],
    ["Disputes and suing", /\b(?:binding arbitration|arbitrat\w+|class[- ]action|jury trial|waive\w*|governing law|exclusive jurisdiction)\b/gi],
    ["Changing the terms", /\b(?:modify|change|update|amend|revise)\w* (?:or \w+ )?(?:these|this|the|our) (?:terms|agreement|policy|notice|conditions)\b|\bcontinued use\b/gi],
    ["Closing your account", /\b(?:suspend|terminate|close|disable|deactivate)\w* (?:or \w+ )?(?:your|the|any) (?:account|access|service|use)\b/gi],
    ["What they aren't responsible for", /\b(?:limitation of liability|not (?:be )?(?:liable|responsible)|"?as is"?|disclaim\w*|indemnif\w+|maximum liability)\b/gi],
  ];
  function finePrint(text, room = 5200) {
    const units = splitUnits(bodyText(text), 420), found = [], none = [];
    const used = new Set();
    for (const [name, re] of CLAUSES) {
      const hits = units.map((u, i) => ({ i, n: new Set((u.match(re) || []).map((x) => x.toLowerCase())).size })).filter((x) => x.n && !used.has(x.i) && units[x.i].length > 45);
      if (!hits.length) { none.push(name.toLowerCase()); continue; }
      hits.sort((a, b) => b.n - a.n || a.i - b.i);
      hits.slice(0, 2).forEach((x) => used.add(x.i));
      found.push({ name, quotes: hits.slice(0, 2).map((x) => units[x.i]) });
    }
    if (found.length < 2) return "";
    const each = Math.max(140, Math.floor(room / found.reduce((a, f) => a + f.quotes.length, 0)) - 30);
    return "The clauses that matter most, found in the whole document and copied word for word:\n" + found.map((f) => `${f.name}:\n` + f.quotes.map((q) => `- “${q.length > each ? q.slice(0, each).replace(/\s+\S*$/, "") + "…" : q}”`).join("\n")).join("\n") +
      (none.length ? `\nNothing was found about: ${none.join(", ")}.` : "");
  }

  // ----- an event, as a calendar file -----
  // "2026-12-20 19:30 UTC-05:00" / "2026-12-20" from the page's own data
  function eventOf(text) {
    const name = dataLine(text, "Event"), when = dataLine(text, "Starts");
    const parse = (s) => {
      const m = String(s || "").match(/^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?(?:\s*UTC([+-]\d\d):?(\d\d)|\s*(UTC))?/);
      if (!m) return null;
      if (!m[4]) return { day: m[1] + m[2] + m[3] };
      if (m[6] || m[8]) { const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - (m[6] ? Math.sign(parseInt(m[6], 10) || 1) * (Math.abs(parseInt(m[6], 10)) * 60 + +m[7]) * 6e4 : 0)); return { at: d.toISOString().replace(/[-:]|\.\d+/g, ""), ms: +d }; }
      return { at: `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}00` }; // no time zone given: the time as it's written
    };
    const start = parse(when);
    return name && start ? { name, start, end: parse(dataLine(text, "Ends")), where: dataLine(text, "Where") } : null;
  }
  function eventIcs(ev, url) {
    const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
    const fold = (l) => l.replace(/(.{70})(?=.)/gu, "$1\r\n ");
    const next = (d) => { const x = new Date(Date.UTC(+d.slice(0, 4), d.slice(4, 6) - 1, +d.slice(6, 8) + 1)); return x.toISOString().slice(0, 10).replace(/-/g, ""); };
    const s = ev.start, e = ev.end && !!ev.end.day === !!s.day ? ev.end : null;
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zen AI Sidebar//EN", "BEGIN:VEVENT", `UID:${Date.now().toString(36)}${Math.random().toString(36).slice(2)}@zen-ai-sidebar`,
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d+/g, ""), s.day ? `DTSTART;VALUE=DATE:${s.day}` : `DTSTART:${s.at}`,
      s.day ? `DTEND;VALUE=DATE:${next(e?.day || s.day)}` : e ? `DTEND:${e.at}` : "DURATION:PT2H",
      "SUMMARY:" + esc(ev.name), ev.where ? "LOCATION:" + esc(ev.where) : "", url ? "URL:" + url : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).map(fold).join("\r\n") + "\r\n";
  }

  // ----- music -----
  // Rate Your Music, Album of the Year, Pitchfork (and any page that says it's about an album). The album's own facts come from the page you
  // have open. RYM and AOTY turn away automated visits, and RYM blocks people's addresses for them, so the sidebar never fetches pages
  // from either on its own: they're read from your open tabs, or quoted from what the search engine shows.
  const OPEN_TAB_ONLY = /^https?:\/\/(?:[\w-]+\.)*(?:rateyourmusic\.com|sonemic\.com|albumoftheyear\.org)\//i;
  const ALBUM_URL = /^https?:\/\/(?:[\w-]+\.)*(?:rateyourmusic\.com\/release\/|albumoftheyear\.org\/album\/\d|pitchfork\.com\/reviews\/albums\/[\w-]+)/i;
  const albumOf = (page) => { const album = dataLine(page?.text, "Album"), artist = dataLine(page?.text, "Artist"); return album ? { album, artist, year: (dataLine(page.text, "Released").match(/\b(?:19|20)\d\d\b/) || [])[0] || "" } : null; };
  const RESEARCH_ASK = /\b(?:research|dig (?:into|deeper)|look into|deep dive|find out more|background|story behind|reception|critics?|reviews?|reviewers|acclaim\w*|what (?:do|did) (?:people|critics|everyone)|consensus|interviews?|making of|influences?)\b/i;
  // Pitchfork prints readers' reviews under its critic's. Asked about one of them, the small model gets only that one: reading both, it
  // put a reader's words in the critic's mouth.
  function voiceOf(text, ask) {
    const i = text.indexOf("\nREADERS' REVIEWS (");
    if (i < 0) return text;
    const by = dataLine(text, "Pitchfork's critic").split(/\s+/).at(-1).toLowerCase(), q = String(ask || "").toLowerCase();
    const readers = /\b(?:readers?|users?|fans|listeners?|people|public|comment(?:er)?s|everyone)\b/.test(q), critic = /\b(?:critics?|reviewer|pitchfork|the review)\b/.test(q) || (by.length > 2 && q.includes(by));
    if (readers === critic) return text;
    const at = text.indexOf("=== PAGE TEXT ===");
    return critic ? text.slice(0, i) : (at > 0 ? text.slice(0, at) + "=== PAGE TEXT ===" : "") + text.slice(i);
  }
  const MUSIC_PRESS = ["pitchfork.com", "albumoftheyear.org", "rateyourmusic.com", "metacritic.com", "wikipedia.org", "theguardian.com", "nme.com", "rollingstone.com", "stereogum.com", "thelineofbestfit.com", "thequietus.com", "ra.co", "residentadvisor.net",
    "popmatters.com", "pastemagazine.com", "consequence.net", "sputnikmusic.com", "allmusic.com", "exclaim.ca", "clashmusic.com", "undertheradarmag.com", "npr.org", "nytimes.com", "theneedledrop.com", "slantmagazine.com", "diymag.com", "loudersound.com", "bandcamp.com", "complex.com", "thefader.com", "xxlmag.com", "hiphopdx.com", "beatsperminute.com"];
  // Searches in several directions at once (the reviews, the scores, the background), then one page per publication, the press first.
  async function albumSearch(a, signal) {
    const who = `${a.artist} ${a.album}`.trim();
    const queries = [`${who} album review`, `${who} pitchfork review`, `${who} album of the year metacritic score`, `${who} album ${a.year} interview recording background`.replace(/\s+/g, " ")];
    let failed = "";
    const sets = await pool(queries, 2, (q) => (failed ? [] : webSearch(q, signal).catch((e) => { if (signal?.aborted) throw e; failed = e.message; return []; }))); // two at a time, so the search engine isn't hit all at once; none after one that failed
    const toks = ltokens(who), seen = new Set(), out = [];
    const rank = (r) => { const h2 = hostOf(r.url), k = MUSIC_PRESS.findIndex((x) => h2 === x || h2.endsWith("." + x)); return k < 0 ? 50 : k; };
    const all = sets.flatMap((s, i) => (Array.isArray(s) ? s : s?.results || []).map((r, j) => ({ ...r, i, j })));
    for (const r of all.sort((x, y) => rank(x) - rank(y) || x.j - y.j)) {
      const host = hostOf(r.url).split(".").slice(-2).join("."), text = `${r.title} ${r.snippet || ""} ${decodeURIComponent(r.url.replace(/%(?![\da-f]{2})/gi, ""))}`.toLowerCase();
      if (seen.has(host) || (toks.length && toks.filter((w) => text.includes(w)).length < toks.length * 0.6)) continue;
      seen.add(host); out.push(r);
    }
    return { results: out.slice(0, 9), queries, failed: out.length ? "" : failed };
  }

  // The report on an album, on the on-device model. Given five reviews at once it mixed up who said what, so each source is asked about on
  // its own, and code puts the name, the score and the source number on each answer. Scores and quotes that aren't in the source are dropped.
  const REPORT_ASK = /\b(?:research|dig (?:in|into|deeper)|look into|deep dive|find out more|reception|consensus|acclaim\w*)\b|\bwhat (?:do|did) (?:people|critics|everyone|reviewers) (?:think|say|make)\b/i;
  const PRESS_NAME = { "theguardian.com": "The Guardian", "nme.com": "NME", "npr.org": "NPR", "nytimes.com": "The New York Times", "rollingstone.com": "Rolling Stone", "stereogum.com": "Stereogum", "thelineofbestfit.com": "The Line of Best Fit", "thequietus.com": "The Quietus", "ra.co": "Resident Advisor", "residentadvisor.net": "Resident Advisor",
    "popmatters.com": "PopMatters", "pastemagazine.com": "Paste", "consequence.net": "Consequence", "sputnikmusic.com": "Sputnikmusic", "allmusic.com": "AllMusic", "exclaim.ca": "Exclaim!", "clashmusic.com": "Clash", "undertheradarmag.com": "Under the Radar", "theneedledrop.com": "The Needle Drop", "slantmagazine.com": "Slant", "diymag.com": "DIY", "loudersound.com": "Louder",
    "bandcamp.com": "Bandcamp", "complex.com": "Complex", "thefader.com": "The Fader", "xxlmag.com": "XXL", "hiphopdx.com": "HipHopDX", "beatsperminute.com": "Beats Per Minute", "pitchfork.com": "Pitchfork", "wikipedia.org": "Wikipedia", "metacritic.com": "Metacritic", "albumoftheyear.org": "Album of the Year", "rateyourmusic.com": "RYM" };
  const pressName = (url) => { const h2 = hostOf(url), k = Object.keys(PRESS_NAME).find((x) => h2 === x || h2.endsWith("." + x)); return k ? PRESS_NAME[k] : h2.replace(/^(?:www|en|m)\./, ""); };
  async function albumReport(a, used, page, signal) {
    const ask = `You read one web page about the album “${a.album}” by ${a.artist} and report what it says. Write at most three lines, each starting with its label:\nScore: the score or star rating the page gives the album, copied exactly\nView: what the writer thinks of the album and why, in one or two plain sentences\nStory: how the album was made, what it's about or what influenced it, in one or two plain sentences\nLeave out a line if the page has nothing for it. Use only what the page says, and don't mention the page.`;
    const num = (s, re) => (String(s || "").match(re) || [])[1];
    const list = [{ here: true, name: pressName(page.url), text: fitPage(voiceOf(page.text, "critic"), 5200, "review sound songs best weak production lyrics") }, ...used.map((r, i) => ({ n: i + 1, name: pressName(r.url), url: r.url, text: r.evidence || r.text || r.snippet || "", whole: r.whole || r.evidence || "", brief: `${r.title} ${r.snippet || ""}` }))];
    // "Rating: 5 out of 5", "★★★★☆ 4/5", "8.6 / 10" near the top or the end of a review
    const scoreIn = (t) => { const m = (t.slice(0, 1500) + "\n" + t.slice(-600)).match(/(?:rating|score|verdict|stars?)\b\W{0,4}(?:is |of )?(\d{1,3}(?:\.\d{1,2})?)\s*(?:\/|out of)\s*(5|10|100)\b|\b(\d(?:\.\d)?)\s*(?:\/|out of)\s*(5|10)\s*stars?\b/i); return m ? `${m[1] || m[3]} out of ${m[2] || m[4]}` : ""; };
    const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    await pool(list, MODEL_PARALLEL, async (s) => {
      if (/^(?:Album of the Year|RYM|Metacritic)$/.test(s.name) && !s.here) return; // averages: their numbers are read below, in code
      if (s.text.length < 120) return;
      const out = await askOnce(ask, s.text.slice(0, 6000), signal, true, 1100).catch((e) => { if (signal.aborted) throw e; return ""; });
      for (const l of out.split("\n")) {
        const m = l.match(/^\W*(score|view|story)\W*:\W*(.{4,})$/i);
        if (!m || /\b(?:not (?:mentioned|given|stated|provided|specified|available)|no (?:score|rating|information|mention)|doesn't (?:say|mention|give)|does not (?:say|mention|give)|none|n\/a)\b/i.test(m[2].slice(0, 90))) continue;
        const k = m[1].toLowerCase(), ok = m[2].replace(/\*\*/g, "").split(/(?<=[.!?][”"’)]?)\s+/).filter((x) => !groundAnswer(x, { base: s.text, sources: [] }).unsupported.length).join(" ").trim();
        if (ok && !s[k]) s[k] = cap1(ok);
      }
      if (!s.here && s.name !== "Wikipedia") s.score = scoreIn(s.whole) || s.score;
    });
    const scores = dataBlock(page.text).split("\n").map((l) => l.match(/^((?:RYM|Pitchfork|Critic|User|Reader)[^:]*): (.+)$/)).filter((m) => m && /\d/.test(m[2]) && /rating|score/i.test(m[1])).map((m) => `**${/^(?:critic|user)/i.test(m[1]) ? "Album of the Year " + (/^c/i.test(m[1]) ? "critics" : "users") : /^reader/i.test(m[1]) ? "Pitchfork readers" : m[1].replace(/ (?:rating|score)$/i, "")}** ${m[2]}`);
    for (const s of list.filter((x) => !x.here)) {
      const of = `${s.brief} ${s.name === "Metacritic" ? s.text.slice(0, 3000) : ""}`;
      if (s.name === "Album of the Year") {
        // (from the search result: this site is never opened in the background)
        const c = num(of, /critic score:?\s*(\d{1,3})\b/i), n = num(of, /critic score:?\s*\d{1,3}\D{0,20}?based on ([\d,]+)/i), u = num(of, /user score:?\s*(\d{1,3})\b/i);
        if (c) scores.push(`**Album of the Year critics** ${c} out of 100${n ? ` (${n} reviews)` : ""} [${s.n}]`);
        if (u) scores.push(`**Album of the Year users** ${u} out of 100 [${s.n}]`);
      } else if (s.name === "RYM") { const r = num(of, /\b([0-4]\.\d{1,2})\s*(?:out of|\/)\s*5/i); if (r) scores.push(`**RYM** ${r} out of 5 [${s.n}]`); }
      else if (s.name === "Metacritic") { const r = num(of, /metascore\D{0,24}(\d{2,3})\b/i); if (r) scores.push(`**Metacritic** ${r} out of 100 [${s.n}]`); }
      else if (s.score && s.name !== "Wikipedia" && /\d/.test(s.score) && s.score.length < 40) scores.push(`**${s.name}** ${s.score.replace(/[.]$/, "")} [${s.n}]`);
    }
    const tag = (s) => (s.n ? ` [${s.n}]` : ""), views = list.filter((s) => s.view && s.name !== "Wikipedia"), stories = list.filter((s) => s.story && s.story !== s.view && !(s.here && s.name !== "Pitchfork") && !/\b\d+ (?:songs|tracks)\b/i.test(s.story) && /\b(?:record(?:ed|ing)|wr(?:ote|itten|iting)|produc\w+|studio|inspir\w+|influenc\w+|concept|about|titled?|named|began|started|during|tour\w*|home|collaborat\w+|sampl\w+|listen\w+|draws?|drew|based)\b/i.test(s.story)).sort((x, y) => (y.name === "Wikipedia") - (x.name === "Wikipedia")).slice(0, 3);
    if (views.length + stories.length < 2) return "";
    return [`Here's what I found about **${a.album}**${a.artist ? ` by ${a.artist}` : ""}.`, scores.length && `**Scores**\n\n${scores.map((s) => "- " + s).join("\n")}`,
      views.length && `**What ${views.some((s) => s.here && s.name === "RYM") ? "reviewers" : "critics"} say**\n\n${views.map((s) => `- **${s.name === "RYM" ? "RYM users" : s.name === "Album of the Year" ? "Critics on Album of the Year" : s.name}${s.here ? " (this page)" : ""}:** ${s.view}${tag(s)}`).join("\n")}`,
      stories.length && `**The story behind it**\n\n${stories.map((s) => s.story + tag(s)).join(stories.length > 1 ? "\n\n" : " ")}`].filter(Boolean).join("\n\n");
  }

  // ----- what exactly is this page? -----
  // "Stuck on the Midi?" works because the sidebar knows which game it is. This does the same for everything else: what kind of page it
  // is and what it's called, from its address, its title and the site's own data. No model is involved, and a page it isn't sure about
  // gets the plain "Ask about this page".
  const shortName = (s, max = 44) => {
    s = String(s || "").replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    const cut = s.match(/^(.{8,}?)(?:, | \| | [-–—] | \(|: )/); // a shop's title runs on: "Sony WH-1000XM6, Wireless Noise Cancelling…"
    if (cut && cut[1].length <= max) return cut[1];
    return s.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "") + "…";
  };
  const tidyTitle = (title) => {
    let t = String(title || "").replace(/^\(\d+\+?\)\s*/, "").replace(/\s+/g, " ").trim();
    t = t.replace(/\s+[-–—|·•:]\s+(?:Wikipedia|YouTube|Google (?:Docs|Sheets|Slides)|Notion|GitHub|Reddit|Stack Overflow|Hacker News|X|Bluesky|Medium|Substack)$/i, "");
    const parts = t.split(/\s+[|·•–—-]\s+/);
    return parts.length > 1 && parts[0].length >= 8 ? parts[0] : t; // "Headline | The Site"
  };
  const GH = /^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)(?:\/(pull|issues|blob|discussions)\/([^/?#]+)(?:\/([^?#]*))?)?\/?(?:[?#].*)?$/i;
  const GH_NOT_REPO = /^(?:orgs|settings|marketplace|topics|sponsors|features|about|login|notifications|explore|search|apps|users|collections|trending)$/i;
  const GDOC = /^https?:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{20,})/i;
  const THREAD_OPEN = /reddit\.com\/r\/[^/]+\/comments\/|news\.ycombinator\.com\/item\?|(?:x|twitter)\.com\/[^/]+\/status\/|bsky\.app\/profile\/[^/]+\/post\/|threads\.(?:net|com)\/@[^/]+\/post\/|\/questions\/\d+|lobste\.rs\/s\/|tildes\.net\/~[^/]+\/\w+/i;
  // is the open thing the whole page, or one of many on it (a shop's category page lists products too)?
  const isMainThing = (name, p) => {
    const toks = [...new Set(ltokens(name))].slice(0, 6);
    let where = String(p.title || "");
    try { where += " " + decodeURIComponent(new URL(p.url).pathname).replace(/[-_/.+]+/g, " "); } catch {}
    where = where.toLowerCase();
    return !toks.length ? where.includes(String(name).toLowerCase()) : toks.filter((w) => where.includes(w)).length >= Math.max(1, toks.length * 0.5);
  };
  // { kind, name, sub }: pageKind's kinds, plus gdoc, gsheet, gslides, pr, issue, repo, ghfile, wiki, article and inbox
  function whatIsThis(p) {
    const url = String(p?.url || ""), none = { kind: "", name: "", sub: "" };
    const title = /^(?:https?:|www\.|(?:loading|connecting)\b|new tab$|youtube$|google (?:docs|sheets|slides)$|notion$)/i.test(String(p?.title || "").trim()) ? "" : tidyTitle(p?.title); // still loading: no name yet
    if (!url) return none;
    if (ytId(url)) return { kind: "video", name: title, sub: "" };
    const game = isPuzzleUrl(url) || pageKind(p) === "puzzle";
    if (game) return { kind: "puzzle", name: whichGame(p)?.short || "the puzzle", sub: "" };
    if (MAIL_APP.test(url)) {
      // an opened message has its own long id in the address; the inbox doesn't
      const open = /mail\.google\.com/.test(url) ? /#[^?]*\/[A-Za-z]{16,}/.test(url) : /\/(?:id|message|thread|read|topics?|messages?|all-mail\/[^/]+)\/[\w%=-]{8,}|\/[\w-]+\/[\w=-]{40,}/.test(url);
      return { kind: open ? "mail" : "inbox", name: "", sub: "" };
    }
    const gd = url.match(GDOC);
    if (gd) return { kind: { document: "gdoc", spreadsheets: "gsheet", presentation: "gslides" }[gd[1].toLowerCase()], name: title, sub: "" };
    const gh = url.match(GH);
    if (gh && !GH_NOT_REPO.test(gh[1])) {
      const repo = `${gh[1]}/${gh[2]}`, n = gh[4] || "";
      if (gh[3] === "pull") return { kind: "pr", name: "pull request #" + n, sub: repo };
      if (gh[3] === "issues" && /^\d+$/.test(n)) return { kind: "issue", name: "issue #" + n, sub: repo };
      if (gh[3] === "blob") return { kind: "ghfile", name: decodeURIComponent(url.split(/[?#]/)[0].split("/").pop()), sub: repo };
      if (!gh[3]) return { kind: "repo", name: repo, sub: "" };
    }
    if (p.pdf || /^[^?#]*\.pdf(?:$|[?#])/i.test(url)) return { kind: "pdf", name: title.replace(/\.pdf$/i, "").replace(/_+/g, " "), sub: "" };
    const kinds = dataKinds(p.text);
    for (const k of ["album", "recipe", "product", "job", "event", "place"]) {
      const name = kinds.includes(k) ? dataLine(p.text, NAME_LABEL[k]) : "";
      if (name && isMainThing(name, p)) return { kind: k, name, sub: k === "album" ? dataLine(p.text, "Artist") : k === "job" ? dataLine(p.text, "Employer") : "" };
    }
    if (isNotionPage(url)) return { kind: "notion", name: title, sub: "" };
    if (isTerms(p)) return { kind: "terms", name: "", sub: "" };
    if (THREAD_SITE.test(url) && THREAD_OPEN.test(url)) return { kind: "thread", name: /\/questions\/\d+/.test(url) ? "question" : "", sub: "" };
    if (/^https?:\/\/[\w-]+\.(?:m\.)?wikipedia\.org\/wiki\/(?!(?:Main_Page|Special:|Portal:))/i.test(url)) return { kind: "wiki", name: title, sub: "" };
    const head = kinds.includes("article") ? dataLine(p.text, "Headline") : "";
    if (head && isMainThing(head, p)) return { kind: "article", name: head, sub: "" };
    if (pageKind(p) === "code") return { kind: "code", name: title, sub: "" };
    return none;
  }
  // the same kind of page, by its address alone, for "Compare with my other tabs"
  const SAME_KIND = { album: ALBUM_URL, product: /\/(?:dp|gp\/product|itm|ip|p|prd|products?|product-page|item)\/[\w%.-]{3,}|\/[\w-]+\.p(?:$|\?)|-p-?\d{4,}/i };
  // a recipe that is already in grams and °C gets "Convert to cups" instead
  const inMetric = (text) => { const d = dataBlock(text), n = (re) => (d.match(re) || []).length; return n(/\b\d+\s?(?:g|kg|ml|cl|dl|l)\b|°\s?C\b/g) > n(/\b(?:cups?|ounces?|oz|pounds?|lbs?|sticks?)\b|°\s?F\b/gi); };
  // a draft without its markdown, for a box on a page that would show the asterisks
  const plainOf = (md) => String(md || "").replace(/^\s*(?:here(?:'|’)?s|here is|sure|of course|certainly)\b[^\n]*:\s*\n+/i, "").replace(/```[^\n]*\n?([\s\S]*?)```/g, "$1").replace(/^#{1,6}\s+/gm, "").replace(/^\s*(?:---+|\*\*\*+)\s*$/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/gm, "$1$2").replace(/`([^`\n]+)`/g, "$1").replace(/\[([^\]]+)\]\(https?:[^)]+\)/g, "$1").replace(/ ?\[\d{1,2}\]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  // how much of the room each attachment gets: short ones are kept whole, and the long ones share what's left equally
  const shareOut = (lens, room) => {
    const out = lens.map(() => 0);
    let left = Math.max(0, room);
    lens.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n).forEach((x, k, all) => { const s = Math.min(x.n, Math.floor(left / (all.length - k))); out[x.i] = s; left -= s; });
    return out;
  };
  const isTerms = (p) => TERMS_TITLE.test(String(p?.title || "").slice(0, 120)) && (!p.text || p.text.length > 3000) && !THREAD_SITE.test(p.url || "");
  // The greeting and the buttons under it. ask: a question (the page is searched for it); text alone: a job about the whole page.
  // web: searches the web for that one message, whatever the globe says (the button says so). act: done in code, no model.
  function greetingFor(it, o = {}) {
    const q = (label, text, x = {}) => ({ label, text, ask: true, ...x }), job = (label, text) => ({ label, text });
    const n = shortName(it.name), quoted = n ? `“${n}”` : "this";
    const S = (id) => ({ skill: id });
    switch (it.kind) {
      case "recipe": return { title: `Making ${n}?`, items: [
        o.metric ? q("Convert to cups and °F", "Convert this recipe to cups, ounces and Fahrenheit.") : q("Convert to grams and °C", "Convert this recipe to grams and Celsius."),
        job("Shopping list", "Write a shopping list for this recipe: every ingredient with its amount, grouped by where it is in the shop."), q("What can I swap?", "Which ingredients in this recipe are easiest to swap, and for what?")] };
      case "product": return { title: `Thinking about ${/^the /i.test(n) ? n : "the " + n}?`, items: [
        ...(o.similar ? [{ label: o.similar > 1 ? `Compare with my ${o.similar} other tabs` : "Compare with my other tab", act: "compare" }] : []),
        q("Is it worth it?", "Is this product worth it, going by its price, rating, specs and what reviewers say?"), q("What are the downsides?", "What are this product's downsides or weak points, from the specs and the reviews?"),
        q("Check reviews on the web", `What do independent reviews say about the ${n}?`, { web: true })] };
      case "album": return { title: `Listening to ${n}?`, items: [
        q("Research this album", `Research the album ${it.name}${it.sub ? " by " + it.sub : ""}: what critics made of it, its scores, and the story behind it.`, { web: true }),
        q("Sum up this page", "What does this page say about the album: how it's rated, what it sounds like, and what reviewers like and don't like?"),
        q("Where do I start?", o.critic ? "Which songs does the reviewer single out, and what do they say about each one?" : "Which songs do reviewers on this page single out, and what do they say about each one? If none are singled out, say so and name the first three tracks."),
        ...(o.similar ? [{ label: "Compare with my other tabs", act: "compare" }] : [])] };
      case "job": return { title: it.sub ? `Applying to ${shortName(it.sub, 30)}?` : `Applying for ${n}?`, items: [
        q("What do they want?", "What are the must-haves for this job, what's nice to have, and what would I be doing?"), q("Pay, place and hours", "What does the posting say about pay, location, remote work, hours and contract type?"),
        job("Draft a cover note", "Write a short cover note for this job, in the first person. Leave a gap marked ___ wherever it needs something about me.")] };
      case "event": return { title: `Going to ${n}?`, items: [
        ...(o.event ? [{ label: "Add to my calendar", act: "calendar" }] : []), q("When and where?", "When and where is this, and what do tickets cost?"), q("What should I know?", "What should I know before going?")] };
      case "place": return { title: `Heading to ${n}?`, items: [
        q("Hours and address", "What are the opening hours and the address?"), q("What's it like?", "What's this place like, going by what the page and its reviews say?"), q("What should I try?", "What should I order or see here, according to the page?")] };
      case "mail": return { title: "Replying to this email?", items: [
        job("Draft a reply", "Write a reply to this email."), q("What do they need from me?", "What does this email ask me to do, and by when?"), job("Sum up the thread", "Summarize this email thread: what's been said, what's decided and what's still open.")] };
      case "inbox": return { title: "Catching up on email?", items: [
        q("What needs a reply?", "Going by the senders and subjects on screen, which of these emails probably need a reply from me?"), job("Sum up my inbox", "Give me a quick summary of the emails on screen.")] };
      case "thread": return it.name === "question"
        ? { title: "Looking for the answer?", items: [q("Best answer", "What's the best answer here, and why?"), q("Any catches?", "What caveats, corrections or better alternatives do the other answers and comments bring up?"), job("Explain it simply", "Explain the problem and its solution in plain language.")] }
        : { title: "Catching up on this thread?", items: [q("What does everyone think?", "What do the commenters think overall?"), q("Where do they disagree?", "What are the main disagreements in the comments?"), q("Most useful comments", "Which comments add something useful: facts, experience or corrections?")] };
      case "pr": return { title: `Reviewing ${it.name}?`, items: [
        q("What does it change?", "What does this pull request change, and why?"), q("Anything risky?", "Is there anything risky, missing or unclear in this pull request's changes?"), q("Where does it stand?", "What's been raised in the discussion and the reviews, and what's still open?")] };
      case "issue": return { title: `Looking into ${it.name}?`, items: [
        q("What's the problem?", "What's the problem, and how is it reproduced?"), q("Is there a fix?", "Is there a fix or a workaround in this thread?"), q("Where does it stand?", "What's the current state of this issue and what happens next?")] };
      case "repo": return { title: `Checking out ${shortName(it.name, 40)}?`, items: [q("What does it do?", "What does this project do, and who is it for?"), q("How do I install it?", "How do I install it and get started?"), q("Is it maintained?", "Does this project look active and well maintained, going by what's on the page?")] };
      case "ghfile": case "code": return { title: it.kind === "ghfile" ? `Reading ${n}?` : "Stuck on this code?", items: [job("Explain the code", "Explain what the code on this page does, step by step."), q("Any problems in it?", "Do you see any bugs or risky parts in the code on this page?"), q("Show me an example", "Show me a short example of how to use this.")] };
      case "gdoc": return { title: `Working on ${quoted}?`, items: [S("summarize"), job("Proofread it", "Proofread this document. List each mistake with its correction."), q("What's missing?", "What's unclear, missing or unfinished in this document?")] };
      case "gsheet": return { title: `Working on ${quoted}?`, items: [q("What stands out?", "What stands out in this sheet?"), q("Highest and lowest", "Which is the highest, and which is the lowest?"), q("Add it up", "What's the total?")] };
      case "gslides": return { title: `Presenting ${quoted}?`, items: [S("summarize"), q("What will people ask?", "What questions is the audience likely to ask?"), job("Speaker notes", "Write short speaker notes for each slide.")] };
      case "notion": return { title: `Working on ${quoted}?`, items: [S("summarize"), S("actions"), q("What's still open?", "Which questions or decisions are still open on this page?")] };
      case "pdf": return { title: `Reading ${quoted}?`, items: [S("summarize"), S("takeaways"), S("simple")] };
      case "terms": return { title: "About to agree to this?", items: [q("What am I agreeing to?", "What am I agreeing to here? Tell me what matters in plain words."), q("Any catches?", "Are there any catches or unusual terms here?"), q("How do I get out?", "How do I cancel, get a refund or close my account?")] };
      case "wiki": return { title: `Reading up on ${n}?`, items: [S("summarize"), S("simple"), job("Quiz me", "Quiz me on this page: five short questions, with the answers at the end.")] };
      case "article": return { title: `Reading ${quoted}?`, items: [S("summarize"), S("takeaways"), S("simple")] };
      case "video": return { title: n ? `Watching ${quoted}?` : "Ask about this video", items: null };
      case "puzzle": return { title: `Stuck on ${it.name}?`, items: null };
      default: return { title: "Ask about this page", items: [S("summarize"), S("takeaways"), S("simple")] };
    }
  }

  // ---------- markdown -> DOM ----------
  const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|~~[^~]+~~|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\)|\[\d{1,2}\]|https?:\/\/[^\s<>()]+)/;
  const linkEl = (url, text) => {
    const u = url.replace(/[.,;:]+$/, "");
    const a = h("a", {
      className: "dia-link", href: "#", title: u,
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); openLink(u); },
    });
    const fav = /^https?:/.test(u) ? favImg("dia-fav", "page-icon:" + u) : null;
    if (fav) a.append(fav);
    a.append(text);
    return a;
  };

  // seek is an optional (seconds) => void; when given, [mm:ss] / mm:ss become clickable jump links
  const citeEl = (src, n) => citeHover(h("a", { className: "dia-cite", href: "#", textContent: String(n),
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); hideCite(true); openLink(src.url); } }), src);
  // cites: numbered web sources so a bare [1] becomes a clickable chip
  const inline = (s, seek, cites) =>
    s.split(INLINE_RE).filter(Boolean).flatMap((t) => {
      if (t.startsWith("**") && t.endsWith("**") && t.length > 4) return [h("strong", {}, ...inline(t.slice(2, -2), seek, cites))];
      if (t.startsWith("`") && t.endsWith("`") && t.length > 2) return [h("code", { textContent: t.slice(1, -1) })];
      if (t.startsWith("~~") && t.endsWith("~~") && t.length > 4) return [h("del", { textContent: t.slice(2, -2) })];
      if (t.length > 2 && t[0] === "*" && t.endsWith("*") && t[1] !== "*") return [h("em", {}, ...inline(t.slice(1, -1), seek, cites))];
      const cm = t.match(/^\[(\d{1,2})\]$/);
      if (cm) { const src = cites?.[+cm[1] - 1]; return [src ? citeEl(src, cm[1]) : document.createTextNode(t)]; }
      const md = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (md) return [linkEl(md[2], md[1])];
      if (/^https?:\/\//.test(t)) return [linkEl(t, t.replace(/^https?:\/\/(www\.)?/, "").slice(0, 48))];
      if (!seek) return [document.createTextNode(t)];
      const out = [];
      let last = 0, m;
      TS_RE.lastIndex = 0;
      while ((m = TS_RE.exec(t))) {
        if (m.index > last) out.push(document.createTextNode(t.slice(last, m.index)));
        const secs = tsToSeconds(m[1]);
        out.push(h("a", {
          className: "dia-ts", textContent: m[1], href: "#", title: `Jump to ${m[1]}`,
          onclick: (e) => { e.preventDefault(); e.stopPropagation(); seek(secs); },
        }));
        last = m.index + m[0].length;
      }
      if (!out.length) return [document.createTextNode(t)];
      if (last < t.length) out.push(document.createTextNode(t.slice(last)));
      return out;
    });

  // the icon turns into a tick for a moment, so you can see it worked
  const copyBtn = (getText, label = "Copy") => {
    const txt = h("span", { textContent: label });
    const b = h("button", {
      className: "dia-mini dia-copybtn", title: "Copy",
      onclick: () => {
        copyText(getText());
        clearTimeout(b._t);
        b.classList.add("dia-copied");
        b.replaceChildren(icon("check"), h("span", { textContent: "Copied" }));
        if (motionOK()) b.firstChild.animate([{ transform: "scale(0.4)", opacity: 0 }, { transform: "scale(1.2)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: 320, easing: EASE });
        b._t = setTimeout(() => { b.classList.remove("dia-copied"); b.replaceChildren(icon("copy"), txt); }, 1400);
      },
    }, icon("copy"), txt);
    return b;
  };

  const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const splitRow = (ln) => ln.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

  // How long a freshly streamed slice takes to fade in. Must match .dia-chunk-in in the stylesheet.
  const CHUNK_MS = 420;
  // fades: the slices of `text` still fading in, as [{ from, to, t }] (character offsets, and when that slice first appeared). Each is
  // drawn already part-way through its fade (a negative animation-delay), so re-rendering never restarts a fade or snaps a half-faded
  // slice to full strength: that restart, ten times a second, was the flicker at the end of the text while an answer streamed.
  function renderMd(el, text, seek, fades = null, cites = null) {
    const out = document.createElementNS(NS, "div");
    const now = performance.now();
    const live = Array.isArray(fades) ? fades.filter((f) => now - f.t < CHUNK_MS && f.to > f.from) : [];
    const lines = text.split("\n");
    const starts = [];
    let off = 0;
    for (const l of lines) { starts.push(off); off += l.length + 1; }
    // split a line's content at the edges of the slices still fading, and wrap those pieces so they carry on easing in
    const frag = (content, cStart) => {
      if (!live.length) return inline(content, seek, cites);
      const cuts = new Set([0, content.length]);
      for (const f of live) for (const x of [f.from - cStart, f.to - cStart]) if (x > 0 && x < content.length) cuts.add(x);
      const pts = [...cuts].sort((a, b) => a - b);
      const outNodes = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1], piece = content.slice(a, b);
        const f = live.find((x) => x.from <= cStart + a && cStart + b <= x.to);
        if (!f) { outNodes.push(...inline(piece, seek, cites)); continue; }
        const span = h("span", { className: "dia-chunk-in" }, ...inline(piece, seek, cites));
        span.setAttribute("style", `animation-delay: -${Math.round(now - f.t)}ms`);
        outNodes.push(span);
      }
      return outNodes;
    };
    renderBlocks(out, lines, starts, frag, seek, cites);
    morph(el, out);
  }
  function renderBlocks(el, lines, starts, frag, seek, cites) {
    const stack = []; // open (possibly nested) lists: { indent, tag, el, lastLi }
    let i = 0;
    while (i < lines.length) {
      const raw = lines[i];
      const line = raw.trim();
      const fence = line.match(/^```\s*([\w+#.-]*)/);
      if (fence) {
        stack.length = 0;
        const code = [];
        let j = i + 1;
        while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) code.push(lines[j++]);
        const src = code.join("\n");
        el.append(h("div", { className: "dia-code" },
          h("div", { className: "dia-code-head" }, h("span", { textContent: fence[1] || "code" }), copyBtn(() => src)),
          h("pre", {}, h("code", { textContent: src }))));
        i = j + 1;
        continue;
      }
      if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
        stack.length = 0;
        const head = splitRow(line);
        const rows = [];
        let j = i + 2;
        while (j < lines.length && lines[j].includes("|") && lines[j].trim()) rows.push(splitRow(lines[j++]));
        const tsv = [head, ...rows].map((r) => r.join("\t")).join("\n");
        const table = h("table", {},
          h("thead", {}, h("tr", {}, ...head.map((c) => h("th", {}, ...inline(c, seek, cites))))),
          h("tbody", {}, ...rows.map((r) => h("tr", {}, ...head.map((_, k) => h("td", {}, ...inline(r[k] || "", seek, cites)))))));
        el.append(h("div", { className: "dia-table" }, h("div", { className: "dia-code-head" }, h("span", { textContent: "table" }), copyBtn(() => tsv)), h("div", { className: "dia-table-scroll" }, table)));
        i = j;
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) { stack.length = 0; el.append(h("hr")); i++; continue; }
      const hd = line.match(/^#{1,4}\s+(.*)/);
      if (hd) { stack.length = 0; el.append(h("p", { className: "dia-h" }, ...frag(hd[1], starts[i] + raw.indexOf(hd[1])))); i++; continue; }
      if (/^>/.test(line)) {
        stack.length = 0;
        const q = h("blockquote");
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          const c = lines[i].replace(/^\s*>\s?/, "");
          if (c.trim()) q.append(h("p", {}, ...frag(c, starts[i] + lines[i].indexOf(c))));
          i++;
        }
        el.append(q);
        continue;
      }
      const m = raw.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/);
      if (m) {
        const indent = m[1].replace(/\t/g, "  ").length;
        const tag = /\d/.test(m[2]) ? "ol" : "ul";
        while (stack.length && stack.at(-1).indent > indent) stack.pop();
        let top = stack.at(-1);
        if (top && top.indent === indent && top.tag !== tag) { stack.pop(); top = stack.at(-1); }
        if (!top || top.indent < indent) {
          const lst = tag === "ol" ? h("ol", { start: parseInt(m[2], 10) || 1 }) : h("ul");
          (top?.lastLi || el).append(lst);
          top = { indent, tag, el: lst, lastLi: null };
          stack.push(top);
        }
        const li = h("li", {}, ...frag(m[3], starts[i] + raw.indexOf(m[3])));
        top.el.append(li);
        top.lastLi = li;
        i++;
        continue;
      }
      if (line) { stack.length = 0; el.append(h("p", {}, ...frag(line, starts[i] + raw.indexOf(line)))); }
      i++; // a blank line keeps an open list open, so numbered lists survive paragraph gaps
    }
  }

  // pull the ```tabs {json}``` proposal out of an answer (shown as a confirm card instead)
  function extractActions(text) {
    const m = text.match(/```tabs\s*([\s\S]*?)```/);
    if (!m) return { text, actions: null };
    let actions = null;
    try { actions = JSON.parse(m[1]).actions; } catch {}
    return { text: text.replace(m[0], "").trim(), actions: Array.isArray(actions) ? actions : null };
  }

  // ---------- activity flow: what the agent is doing, in a compact style ----------
  // By default you only see ONE small pill for the step that is running right now ("Reading 1 attachment", "Searching the
  // web" with the favicons of the pages it opens, or three dots while it thinks). A finished step settles into a muted
  // line ("Read 1 attachment"). Click the pill or the line to maximise the whole process (every step, every page it
  // opened, how long it took); click again to minimise it.
  function makeFlow(block, before, atEnd) {
    const t0 = Date.now();
    const root = h("div", { className: "dia-flow dia-live", hidden: true });
    const sumIco = h("span", { className: "dia-sum-ico" });
    const sumText = h("span", { className: "dia-flow-sumtext" });
    const chev = icon("chev");
    chev.setAttribute("class", "dia-svg dia-chev");
    const sum = h("button", { className: "dia-flow-sum", type: "button", hidden: true }, sumIco, sumText, chev);
    const list = h("div", { className: "dia-flow-list" });
    const pill = h("button", { className: "dia-flow-pill", type: "button", hidden: true });
    const pillTime = h("span", { className: "dia-pill-time" });
    root.append(sum, h("div", { className: "dia-flow-body" }, list), pill);
    if (atEnd) block.append(root);
    else if (before && before.parentNode === block) block.insertBefore(root, before);
    else block.prepend(root);
    const toggle = () => {
      const open = root.classList.toggle("dia-open");
      sum.setAttribute("aria-expanded", String(open));
      pill.setAttribute("aria-expanded", String(open));
      repaint();
    };
    sum.addEventListener("click", toggle);
    pill.addEventListener("click", toggle);
    const steps = [];
    let active = null, timer = null, ended = false, mode = "done", total = 0, pillKey = "", sumKey = "";
    const fmt = (ms) => (ms < 9950 ? (ms / 1000).toFixed(1) : Math.round(ms / 1000)) + "s";
    // after a few seconds the running step shows how long it has been going, so a slow model never looks hung
    const tick = () => {
      if (active?.state !== "active") return;
      const ms = Date.now() - active.start;
      active.time.textContent = ms >= 3000 ? fmt(ms) : "";
      pillTime.textContent = ms >= 4000 ? fmt(ms) : "";
    };
    const paintPill = () => {
      const s = active;
      if (!s || s.state !== "active") { pill.hidden = true; pillKey = ""; pillTime.textContent = ""; return; }
      pill.hidden = false;
      const dots = s.quiet || s.dots;
      const favs = s.favs.slice(0, 3);
      const key = dots ? "dots" : (s.pillText || s.label) + "|" + favs.join("|") + "|" + (s.ico || "");
      if (key === pillKey) return;
      const first = !pillKey; // the pill just appeared: it pops in; after that only its words change, with a crossfade
      pillKey = key;
      if (first) { pill.classList.remove("dia-pill-pop"); void pill.offsetWidth; pill.classList.add("dia-pill-pop"); }
      const words = h("span", { className: "dia-pill-text" + (first ? "" : " dia-swap-in"), textContent: dots ? "Thinking" : s.pillText || s.label }); // the one indicator: pulsing text
      if (dots) pill.replaceChildren(words, pillTime);
      else pill.replaceChildren(
        favs.length ? h("span", { className: "dia-favs" }, ...favs.map((u) => h("img", { src: u, onerror: (e) => e.target.remove() })))
          : h("span", { className: "dia-pill-ico" }, icon(s.ico || "search")),
        words, pillTime);

    };
    // the muted line: what has been done so far
    const refresh = () => {
      const done = steps.filter((s) => !s.quiet && s.state !== "dropped" && s.state !== "active" && s.kind !== "links" && s.kind !== "plan");
      const open = root.classList.contains("dia-open");
      if (!done.length && !open) sum.hidden = true;
      else if (!done.length) { // opened while the first step is still running: keep a line to click to minimise it again
        sum.hidden = false;
        sumText.textContent = "Hide steps";
        if (sumKey !== "hide") { sumKey = "hide"; sumIco.replaceChildren(icon("spark")); }
      } else {
        sum.hidden = false;
        const parts = done.map((s) => s.doneLabel || s.label);
        const lead = parts.length > 2 ? `${parts[0]} · ${parts[1]} · +${parts.length - 2}` : parts.join(" · ");
        sumText.textContent = (mode === "stopped" ? "Paused · " : "") + lead + (ended && total >= 3000 ? " · " + fmt(total) : "");
        const ico = done[0].ico || "check";
        if (ico !== sumKey) { sumKey = ico; sumIco.replaceChildren(icon(ico)); }
      }
      root.hidden = !open && sum.hidden && pill.hidden && !steps.some((s) => s.state !== "dropped" && s.state !== "active" && !s.quiet && s.kind !== "plan");
    };
    const repaint = () => { paintPill(); refresh(); };
    function mk(label, o) {
      const ico = h("span", { className: "dia-step-ico" }, h("i", { className: "dia-spin" }));
      const text = h("span", { className: "dia-step-text", textContent: label });
      const time = h("span", { className: "dia-step-time" });
      const chips = h("div", { className: "dia-step-chips" });
      const el = h("div", { className: "dia-step dia-active" }, ico, h("div", { className: "dia-step-main" }, h("div", { className: "dia-step-label" }, text, time), chips));
      const s = {
        el, time, label, kind: o.kind || "", ico: o.ico || "", pillText: o.pill || "", dots: !!o.dots, favs: [],
        quiet: !!o.quiet, doneText: o.done || "", doneLabel: "", state: "active", start: Date.now(),
        set(t) { s.label = t; text.textContent = t; if (active === s) paintPill(); return s; },
        chip(d) {
          const src = d.icon || "page-icon:" + d.url;
          const c = h("span", { className: "dia-chipsrc", title: d.url || d.label },
            h("img", { src, onerror: (e) => e.target.remove() }), h("span", { textContent: d.label }), h("i"));
          chips.append(c);
          s.favs.push(src);
          if (active === s) paintPill();
          return { done() { c.classList.add("dia-ok"); }, fail() { c.classList.add("dia-bad"); } };
        },
        finish(state, glyph, t) {
          if (s.state !== "active") return s;
          s.state = state;
          // a page that was still loading when the step ended (paused, failed, or finished early) must not keep spinning
          chips.querySelectorAll(".dia-chipsrc:not(.dia-ok):not(.dia-bad)").forEach((c) => c.classList.add(state === "done" ? "dia-ok" : "dia-halt"));
          el.classList.remove("dia-active");
          el.classList.add("dia-" + state);
          ico.replaceChildren(icon(glyph));
          if (t || s.doneText) s.set(t || s.doneText);
          s.doneLabel = s.label;
          time.textContent = "";
          repaint();
          return s;
        },
        done(t) { return s.finish("done", "check", t); },
        fail(t) { return s.finish("fail", "close", t); },
        halt() { return s.finish("stopped", "close"); },
        drop() { if (s.state === "dropped") return s; s.state = "dropped"; el.remove(); repaint(); return s; },
      };
      return s;
    }
    const api = {
      root,
      get active() { return active; },
      get steps() { return steps; },
      begin(label, o = {}) {
        ended = false;
        root.classList.add("dia-live");
        if (active) { if (active.quiet) active.drop(); else active.done(); }
        const s = mk(label, o);
        steps.push(s); active = s; list.append(s.el);
        clearInterval(timer); timer = setInterval(tick, 1000);
        pillTime.textContent = "";
        repaint();
        return s;
      },
      // the three dots: shown whenever nothing else is running, so something is always alive on screen
      wait() { if (!active || active.state !== "active") api.begin("Thinking", { quiet: true }); },
      dropQuiet() { if (active?.quiet) { active.drop(); active = null; repaint(); } },
      note(label, o = {}) { const s = mk(label, o); s.done(); steps.push(s); list.append(s.el); repaint(); return s; },
      end(how = "done") {
        if (ended) return;
        ended = true; mode = how;
        clearInterval(timer); timer = null;
        if (active) { if (active.quiet) active.drop(); else if (how === "done") active.done(); else if (how === "failed") active.fail(); else active.halt(); active = null; }
        total = Date.now() - t0;
        root.classList.remove("dia-live");
        repaint();
      },
    };
    return api;
  }

  // ---------- the docked sidebar (one per window) ----------
  // A real sidebar: the dock is a flex item placed right next to Zen's #tabbrowser-tabbox inside
  // #zen-tabbox-wrapper (plain Firefox has the same tabbox/parent shape), so the page genuinely gets narrower.
  const sessions = new Map(); // tab -> session
  let dock = null, panelsEl = null, dragW = null;
  const hostW = () => document.getElementById("tabbrowser-tabbox")?.parentNode?.getBoundingClientRect().width || window.innerWidth;
  const clampW = (w) => Math.max(320, Math.min(w, 800, Math.floor(hostW() * 0.6)));
  const dockWidth = () => dragW ?? clampW(parseInt(pref("width", "400"), 10) || 400);
  // The chat always sits on the opposite side of Zen's tab sidebar (no setting). With horizontal tabs there is no
  // sidebar, so it goes on the right.
  const tabsOnRight = () => {
    try { return Services.prefs.getBoolPref("zen.tabs.vertical", true) && Services.prefs.getBoolPref("zen.tabs.vertical.right-side", false); }
    catch { return document.documentElement.hasAttribute("zen-right-side"); }
  };
  const dockSide = () => (tabsOnRight() ? "left" : "right");

  function mountDock() {
    const tabbox = document.getElementById("tabbrowser-tabbox");
    const parent = tabbox?.parentNode;
    if (!parent) { // can't find the tab box: float over the page as a last resort
      dock.classList.add("dia-float");
      if (dock.parentNode !== document.documentElement) document.documentElement.append(dock);
      return;
    }
    dock.classList.remove("dia-float");
    const left = dockSide() === "left";
    const placed = dock.parentNode === parent && (left ? tabbox.previousElementSibling === dock : tabbox.nextElementSibling === dock);
    if (!placed) { if (left) tabbox.before(dock); else tabbox.after(dock); }
  }

  function ensureDock() {
    if (dock) return dock;
    const grip = h("div", { className: "dia-grip", title: "Drag to resize · double-click to reset" });
    panelsEl = h("div", { className: "dia-panels" });
    dock = h("div", { id: "dia-dock", hidden: true }, grip, panelsEl);
    mountDock();
    grip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      dock.classList.add("dia-resizing");
      const x0 = e.clientX, w0 = dockWidth(), sign = dockSide() === "left" ? -1 : 1;
      const move = (ev) => { dragW = clampW(w0 + sign * (x0 - ev.clientX)); updateDock(); };
      const up = (ev) => {
        try { grip.releasePointerCapture(ev.pointerId); } catch {}
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        dock.classList.remove("dia-resizing");
        if (dragW) setPref("width", dragW);
        dragW = null;
        updateDock();
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("dblclick", () => { setPref("width", "400"); updateDock(); });
    return dock;
  }

  // Opening and closing (the shortcut, the button, the close button) slide the chat in and out. Only transform and opacity are animated,
  // so it runs on the compositor and nothing is laid out again while it moves. The page itself changes width once: at the very start of
  // opening (so it answers your keypress at once) and at the very end of closing. Switching tabs never animates or resizes anything:
  // the chat simply stays where it is.
  let animateDock = false, dockAnim = null;
  function endDockAnim() {
    if (!dockAnim) return;
    const a = dockAnim; dockAnim = null;
    a.anim.onfinish = null;
    try { a.anim.cancel(); } catch {}
    dock.classList.remove("dia-dock-anim");
  }
  // Starts on the very next frame. (Gecko holds a new animation at its first keyframe until it is first painted, so building the chat
  // can't make it skip ahead, and there's no blank frame before it begins.)
  function animateDockIn() {
    endDockAnim();
    const dir = dock.dataset.side === "left" ? -1 : 1;
    dock.classList.add("dia-dock-anim");
    const anim = panelsEl.animate([{ transform: `translateX(${dir * 44}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: EASE });
    dockAnim = { anim, out: false };
    anim.onfinish = () => { if (dockAnim?.anim === anim) endDockAnim(); };
  }
  // The real chat slides out (no copy of it is made), then `hide` hides it. Reopening the same chat half-way turns the slide around;
  // switching to a tab whose own chat is open finishes it at once. wanted: whether the chat sliding out should be showing again.
  function animateDockOut(hide, wanted) {
    endDockAnim();
    const dir = dock.dataset.side === "left" ? -1 : 1;
    dock.classList.add("dia-dock-anim");
    const anim = panelsEl.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${dir * 36}px)`, opacity: 0 }], { duration: 180, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" });
    dockAnim = { anim, out: true, hide, wanted };
    const finish = () => {
      if (dockAnim?.anim !== anim || !dockAnim.out) return; // gone, or turned around because the chat was reopened
      dockAnim = null;
      hide(); // hides first, so the frame after the animation is let go of never shows the chat again
      try { anim.cancel(); } catch {}
      dock.classList.remove("dia-dock-anim");
      updateDock();
    };
    anim.onfinish = finish;
    setTimeout(finish, 500); // never left half-closed, whatever happens
  }
  // When the dock goes, the page grows back into the space. Firefox needs a frame or two to paint the page there, and fills that gap with
  // the content area's own background (black in a dark theme); for a moment that background is made see-through, so the gap shows the
  // window's own space colour, the same thing the sidebar was showing, instead of a black or grey flash.
  function revealPageArea() {
    const box = document.getElementById("tabbrowser-tabbox");
    if (!box) return;
    box.classList.add("dia-revealing");
    clearTimeout(revealPageArea.t);
    revealPageArea.t = setTimeout(() => box.classList.remove("dia-revealing"), 280);
  }
  const closingDock = () => !!dockAnim?.out;
  // shows/hides the dock and applies the look settings (side, text size, colours, width)
  function updateDock() {
    if (!dock) return;
    syncButton();
    const animate = animateDock && motionOK() && !dock.classList.contains("dia-float");
    animateDock = false;
    if (![...sessions.values()].some((s) => s.visible)) {
      if (closingDock()) return; // already sliding out; it hides itself when it's done
      endDockAnim();
      if (!dock.hidden) { revealPageArea(); dock.hidden = true; }
      return;
    }
    if (closingDock()) {
      const a = dockAnim;
      if (a.wanted?.()) {
        // the same chat was reopened while it was sliding out: turn the slide around from where it is, so it never jumps
        a.out = false;
        a.anim.onfinish = () => { if (dockAnim === a) endDockAnim(); };
        try { a.anim.reverse(); } catch { endDockAnim(); }
      } else { endDockAnim(); a.hide?.(); } // another tab's chat is showing now: the one leaving goes at once
    }
    mountDock();
    dock.dataset.side = dockSide();
    dock.dataset.accent = pref("accent", "space") === "neutral" ? "neutral" : "space";
    dock.style.setProperty("--dia-w", dockWidth() + "px");
    dock.style.setProperty("--dia-fs", { small: "13px", large: "15.5px" }[pref("textsize", "medium")] || "14px");
    const wasHidden = dock.hidden;
    dock.hidden = false;
    if (wasHidden && animate) animateDockIn();
  }

  // ---------- attachment pills ----------
  const refMeta = (r) => {
    switch (r.kind) {
      case "tab": return { label: r.label || hostOf(r.url) || "Tab", sub: r.loading ? "Reading…" : hostOf(r.url) || "Tab", image: r.image, ico: "page", tip: r.url, locked: r.locked, loading: r.loading };
      case "clip": return { label: "Pasted text", sub: "Clipboard", ico: "copy", tip: (r.text || "").slice(0, 300) };
      case "file": return { label: r.label, sub: "File", ico: "clip", tip: r.label };
      case "pdf": return { label: r.label, sub: "PDF", ico: "page", tip: r.label };
      case "image": return { label: r.label, sub: r.capture ? "Capture" : "Image", thumb: r.dataUrl, ico: "page", tip: r.label };
      default: {
        const t = (r.text || "").trim();
        return { label: "“" + t.slice(0, 40) + (t.length > 40 ? "…" : "") + "”", sub: "Selection", ico: "chat", tip: t.slice(0, 400) };
      }
    }
  };
  function pill(d, onRemove, cls = "") {
    const el = h("span", { className: "dia-pill " + cls + (d.locked ? " dia-locked" : ""), title: d.tip || d.label || "" });
    if (d.thumb) el.append(h("img", { className: "dia-pill-thumb", src: d.thumb }));
    else if (d.image) el.append(h("img", { className: "dia-pill-ico", src: d.image, onerror: (e) => e.target.replaceWith(icon(d.ico || "page")) }));
    else el.append(icon(d.ico || "page"));
    el.append(h("span", { className: "dia-pill-label", textContent: d.label }));
    if (onRemove) el.append(h("button", { className: "dia-pill-x", title: "Remove", onclick: (e) => { e.stopPropagation(); onRemove(); } }, icon("close")));
    return el;
  }

  // a context card: picture (or icon) + title + a small subtitle (Capture, File, the site…)
  function card(d, onRemove) {
    const el = h("div", { className: "dia-card" + (d.locked ? " dia-locked" : "") + (!onRemove ? " dia-card-static" : "") + (d.loading ? " dia-card-loading" : ""), title: d.tip || d.label || "" });
    const thumb = h("div", { className: "dia-card-thumb" });
    if (d.thumb) thumb.append(h("img", { src: d.thumb }));
    else if (d.image) thumb.append(h("img", { className: "dia-card-fav", src: d.image, onerror: (e) => e.target.replaceWith(icon(d.ico || "page")) }));
    else thumb.append(icon(d.ico || "page"));
    if (d.loading) thumb.append(h("i", { className: "dia-spin dia-card-spin" }));
    el.append(thumb, h("div", { className: "dia-card-text" },
      h("div", { className: "dia-card-title", textContent: d.label }),
      h("div", { className: "dia-card-sub", textContent: d.sub || "" })));
    if (onRemove) el.append(h("button", { className: "dia-card-x", title: "Remove", onclick: (e) => { e.stopPropagation(); onRemove(); } }, icon("close")));
    return el;
  }
  // screenshot of a tab: the full image (sent to the model) plus a small thumbnail for the card
  async function captureBrowser(b) {
    try {
      const r = b.getBoundingClientRect();
      if (r.width < 50 || r.height < 50) return null;
      const bmp = await b.drawSnapshot(0, 0, r.width, r.height, Math.min(1, 1280 / r.width), "white");
      const draw = (w, hh, q) => {
        const c = document.createElementNS(NS, "canvas");
        c.width = w; c.height = hh;
        c.getContext("2d").drawImage(bmp, 0, 0, w, hh);
        return c.toDataURL("image/jpeg", q);
      };
      const full = draw(bmp.width, bmp.height, 0.8);
      const thumb = draw(120, Math.max(1, Math.round((bmp.height * 120) / bmp.width)), 0.7);
      bmp.close?.();
      return { b64: full.split(",")[1], thumb };
    } catch (e) { return null; }
  }

  // ---------- helpers for files ----------
  const readDataUrl = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|toml|ini|log|xml|html?|css|scss|jsx?|tsx?|mjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|zsh|sql|r|lua|tex|srt|vtt)$/i;
  const isTextFile = (f) => /^text\//.test(f.type) || /json|xml|javascript|yaml/.test(f.type) || TEXT_EXT.test(f.name || "");
  // A PDF has lines, not paragraphs: lines that carry on (the next one starts in lower case, or this one is cut with a hyphen or ends
  // mid-sentence at full width) are joined again, so a passage found for a question is a whole one.
  function pdfLines(items) {
    const lines = [];
    let cur = "";
    for (const it of items) {
      if (typeof it.str !== "string") continue;
      cur += (cur && !/\s$/.test(cur) && it.str && !/^\s/.test(it.str) && it.gap ? " " : "") + it.str;
      if (it.hasEOL) { lines.push(cur); cur = ""; }
    }
    if (cur) lines.push(cur);
    const clean = lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const wide = Math.max(...clean.map((l) => l.length), 0) * 0.7;
    let out = "";
    for (const l of clean) {
      if (!out) { out = l; continue; }
      const last = out.slice(out.lastIndexOf("\n") + 1);
      if (/[a-z]-$/.test(last) && /^[a-z]/.test(l)) out = out.slice(0, -1) + l;
      else if (/^[a-z(,;]/.test(l) || (last.length >= wide && !/[.!?:]["”’)]?$/.test(last))) out += " " + l;
      else out += "\n" + l;
    }
    return out;
  }
  // best effort: Firefox ships pdf.js, so borrow it to read a PDF's text for non-Anthropic providers
  async function pdfText(buf) {
    try {
      const pdfjs = await import("resource://pdf.js/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "resource://pdf.js/build/pdf.worker.mjs";
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
      const pages = [];
      let size = 0;
      const n = Math.min(doc.numPages, 120);
      for (let p = 1; p <= n && size < PAGE_MAX; p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        const text = pdfLines(tc.items);
        if (text) { pages.push(doc.numPages > 1 ? `[Page ${p}]\n${text}` : text); size += text.length; }
      }
      return pages.join("\n\n").trim();
    } catch (e) { console.warn("[dia-sidebar] pdf.js text extraction failed", e); return ""; }
  }

  // What was dragged onto the sidebar? Tabs from the tab strip / vertical sidebar (Firefox & Zen set
  // application/x-moz-tab), whole tab groups, or a bare URL that matches an open tab.
  function tabsFromDrop(dt) {
    const tabs = new Set(), groups = [];
    const types = [...(dt.types || [])];
    try {
      if (types.includes("application/x-moz-tab")) {
        for (let i = 0; i < (dt.mozItemCount || 1); i++) {
          const t = dt.mozGetDataAt("application/x-moz-tab", i);
          if (t?.linkedBrowser) tabs.add(t);
        }
      }
      for (const ty of types) {
        if (!/tab-?group|zen-folder/i.test(ty)) continue;
        const g = dt.mozGetDataAt(ty, 0);
        if (g?.tabs) groups.push(g);
      }
    } catch (e) {}
    if (!tabs.size && !groups.length) {
      let u = "";
      try { u = (dt.getData("text/x-moz-url") || dt.getData("text/uri-list") || "").split("\n")[0].trim(); } catch (e) {}
      const t = u && gBrowser.tabs.find((x) => x.linkedBrowser?.currentURI?.spec === u);
      if (t) tabs.add(t);
    }
    return { tabs: [...tabs], groups };
  }
  const isDroppable = (e) => {
    const t = [...(e.dataTransfer?.types || [])];
    return t.includes("Files") || t.includes("application/x-moz-tab") || t.some((x) => /tab-?group|zen-folder/i.test(x)) || t.includes("text/x-moz-url") || t.includes("text/uri-list");
  };

  // ---------- per-tab session ----------
  function makeSession(src) {
    let panel, logEl, input, sendBtn, pillsEl, cardsEl, webBtnEl, composerEl, titleEl, modelBtnEl, sheetEl = null, hmenuEl = null, hmenuKind = "";
    let started = false, busy = false, generating = false, stopped = false, closed = false, userHidden = false, wantFocus = false;
    let page = null, convo = [], refs = [], ctrl = null, gen = 0, refSeq = 0, chatId = null, chatTitle = "", pageRefPromoted = false;
    // links found on Notion pages opened during this chat ("open the Hiring plan page" works after a page that lists it was read)
    let trail = [];
    // NYT games: what code worked out for this answer (a safe hint, or the answers already given, for a question about them)
    let puzzleFacts = "", toldAnswers = "";
    let translating = null; // the last thing translated in parts, for "carry on"
    let webDown = false; // this answer was meant to use the web, and the search didn't work
    let tableNote = "", compareNote = ""; // for this answer: a sum worked out from a table, and the comparison already shown above it
    const pagePills = new WeakMap(); // user message -> its page pill in the log (dimmed when the page was left out)
    let usePage = true, skill = null, formats = [], manage = false, webOn = false; // webOn: the globe button
    // Memory: memChat is the switch in the header (off: this chat neither uses nor adds to it), memAsk is @Memory for the next message,
    // and memFacts / memPages are what goes with the answer being written
    let memChat = true, memAsk = false, memFacts = "", memPages = "", memBtnEl = null;
    let memSent = [], memFound = [], memJustSaved = null; // for this answer: the facts sent, the pages found, what "remember…" saved
    const useMemory = () => memoryOn() && memChat;
    let lastAutoKey = ""; // the page that was last summarized automatically
    let queue = [], drainAfter = false, tabSnap = [], lastKey = "";
    const reading = new Set(); // tab / link reads still in flight
    let picker = null, linkCache = { key: "", links: [], pending: false }; // the tab & link picker, and the page's links read ahead of time
    let members = [src]; // all tabs this chat spans — >1 when opened over a split view
    let self = null, noteEl = null, noteTimer = null, pop = null, webStatusEl = null, webOffTimer = null;
    const isMember = (t) => t === src || members.includes(t);

    const srcUrl = () => {
      const uri = src.linkedBrowser?.currentURI;
      return uri && /^https?$/.test(uri.scheme) ? uri.spec : null;
    };
    // identity of the current page: the YouTube video id when on YouTube, else the URL minus its
    // #hash. Changes only when you actually move to a different page/video (not on seeks or #jumps).
    const srcKey = () => { const u = srcUrl(); return u ? (ytId(u) || u.split("#")[0]) : ""; };
    const isVid = () => !!ytId(srcUrl() || "");
    const hasContent = () => !!(input?.value.trim() || refs.some((r) => !r.pageSource) || skill); // the page card alone (it stays attached) isn't a message
    // The page card that the chat adds by itself after your first message, and the panes of a split view, are not something you are
    // about to send. Counting them made the button show "send" (and queue an empty message) instead of pause while an answer was being written.
    const hasNewContent = () => !!(input?.value.trim() || refs.some((r) => !r.pageSource && !r.locked) || skill);
    const nearBottom = () => logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 80;
    const scrollDown = (smooth) => logEl?.scrollTo({ top: logEl.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    // Like most chat apps now: when you send, your message moves to the top of the chat and the answer is written below it in
    // space kept free for it, so the view doesn't jerk down a line at a time while it streams. A long answer simply carries on below
    // the fold (the arrow brings you down), and you can read from its start.
    function placeTurn(block) {
      const ub = block.previousElementSibling;
      if (!logEl || !ub?.classList.contains("dia-ug")) { scrollDown(true); return; }
      const cs = getComputedStyle(logEl);
      const padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0, gap = parseFloat(cs.rowGap) || 0;
      block._room = Math.max(0, Math.floor(logEl.clientHeight - padT - padB - ub.getBoundingClientRect().height - gap));
      fitRoom();
      const top = logEl.scrollTop + ub.getBoundingClientRect().top - logEl.getBoundingClientRect().top - padT;
      logEl.scrollTo({ top: Math.max(0, top), behavior: motionOK() ? "smooth" : "auto" });
    }
    // the room kept for the newest answer leaves space for messages queued underneath it, so they stay in view
    function fitRoom() {
      const b = [...(logEl?.querySelectorAll(".dia-ai") || [])].pop();
      if (!b || b._room == null) return;
      const gap = parseFloat(getComputedStyle(logEl).rowGap) || 0;
      let queued = 0;
      for (const q of logEl.querySelectorAll(".dia-queued")) queued += q.getBoundingClientRect().height + gap;
      b.style.minHeight = Math.max(0, b._room - queued) + "px";
    }
    // an answer block joins the chat (after its question)
    function appendTurn(block) {
      logEl.querySelectorAll(".dia-ai").forEach((b) => { if (b !== block) { b.style.minHeight = ""; b._room = null; } }); // only the newest answer keeps room
      logEl.append(block);
      placeTurn(block);
    }
    // grows and shrinks with what you type, easing between heights instead of jumping a line at a time
    const autosize = () => {
      if (!input) return;
      const h0 = input.getBoundingClientRect().height;
      input.style.transition = "none";
      input.style.height = "auto";
      const sh = input.scrollHeight;
      if (!(sh > 0)) { input.style.height = ""; return; }
      const target = Math.min(sh, 140);
      if (!h0 || Math.abs(target - h0) < 1 || !motionOK()) { input.style.height = target + "px"; return; }
      input.style.height = h0 + "px";
      void input.offsetHeight;
      input.style.transition = `height 0.2s ${EASE}`;
      input.style.height = target + "px";
      input._settleAt = performance.now() + 220;
    };
    let lastSendMode = "";
    function updateSend() {
      if (!sendBtn) return;
      const pauseMode = busy && !hasNewContent();
      const mode = pauseMode ? "pause" : "send";
      sendBtn.replaceChildren(icon(mode));
      if (mode !== lastSendMode) { lastSendMode = mode; bump(sendBtn.firstChild, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], 200); }
      const pausing = busy && stopped; // clicked, waiting for the answer to wind down
      sendBtn.classList.toggle("dia-pausing", pausing);
      sendBtn.title = pausing ? "Pausing…" : pauseMode ? "Pause. You can resume it afterwards" : busy ? "Queue this message" : "Send";
      sendBtn.disabled = !busy && !hasContent();
    }
    const setBusy = (b) => { busy = b; panel?.classList.toggle("dia-working", b); updateSend(); };
    const updateTitle = () => { if (titleEl) titleEl.textContent = chatTitle || (isVid() ? "Video chat" : "Chat"); };
    // Focus the textarea reliably: when the sidebar opens from a shortcut, keyboard focus is still in
    // the web content (a separate focus scope), so also blur the content browser and raise the window.
    function focusInput() {
      if (!input) return;
      wantFocus = true;
      const go = () => {
        if (closed || !panel || panel.hidden) return;
        try { gBrowser.selectedBrowser?.blur?.(); } catch (e) {}
        try { window.focus(); } catch (e) {}
        try { input.focus({ preventScroll: true }); } catch (e) {}
      };
      go();
      requestAnimationFrame(go);
      for (const ms of [60, 200, 400]) setTimeout(go, ms);
    }

    // ----- text selected on the page becomes a pill in the composer -----
    const mm = src.linkedBrowser?.messageManager;
    const onSelection = (m) => { if (panel && !panel.hidden && !closed && bool("attachselection", true)) addRef(m.data?.text); };
    if (mm) {
      try {
        mm.loadFrameScript(
          "data:application/javascript;charset=utf-8," + encodeURIComponent(
            `if (typeof __diaSel === "undefined") { var __diaSel = true; (${selectionWatcher.toString()})(); }`
          ),
          true
        );
        mm.addMessageListener(SEL_MSG, onSelection);
      } catch (e) { console.warn("[dia-sidebar] selection watcher failed", e); }
    }

    const pageData = () => {
      const url = srcUrl();
      if (!url) return null;
      let label = src.label || url;
      if (/youtube\.com$|youtu\.be$/.test(hostOf(url))) label = label.replace(/\s*[-–—]\s*YouTube\s*$/, "");
      return { url, label, image: src.image };
    };

    // The current page starts as a toggle card. Once the first send has captured the page,
    // it becomes an ordinary removable tab attachment for the next message.
    function currentPageCard(pd) {
      const el = card({ label: pd.label, sub: hostOf(pd.url) || "Current page", image: pd.image, ico: "page", tip: pd.url }, null);
      el.classList.add("dia-page-toggle");
      el.classList.toggle("dia-off", !usePage);
      const toggle = () => { if (!started) { usePage = !usePage; renderPills(); } };
      const minBtn = h("button", {
        className: "dia-page-min", type: "button",
        title: usePage ? "Minimise: leave this page out of the first message" : "Add this page back to the first message",
        onclick: (e) => { e.stopPropagation(); toggle(); },
      }, icon(usePage ? "minus" : "plus"));
      minBtn.setAttribute("aria-label", usePage ? "Page included. Click to leave it out." : "Page left out. Click to include it.");
      minBtn.setAttribute("aria-pressed", String(!usePage));
      el.append(minBtn);
      return el;
    }
    // Cards and pills are patched, not rebuilt: tabs report changes (title, icon, loading) many times a second while a page loads, and
    // rebuilding replayed every card's entrance animation and reloaded its picture each time.
    function renderPills() {
      if (!pillsEl) return;
      const pd = pageData();
      const cardItems = [];
      // before the first message, the page is a switch card (a new page is a new card; a title or icon that changes while the same
      // page loads is updated in place). After it, the page is one of the refs below, removable like any other tab.
      if (!started && pd) cardItems.push({ key: "page", sig: JSON.stringify([pd.url.split("#")[0], usePage]), make: () => currentPageCard(pd) });
      for (const r of refs) {
        const meta = refMeta(r);
        cardItems.push({ key: "r" + r.id, sig: JSON.stringify(meta), make: () => card(meta, r.locked ? null : () => { refs = refs.filter((x) => x.id !== r.id); renderPills(); }) });
      }
      patchList(cardsEl, cardItems);
      const pc = pd && cardsEl.querySelector(".dia-page-toggle");
      if (pc) {
        pc.title = pd.url;
        const t = pc.querySelector(".dia-card-title"), sub = pc.querySelector(".dia-card-sub");
        if (t && t.textContent !== pd.label) t.textContent = pd.label;
        if (sub) sub.textContent = hostOf(pd.url) || "Current page";
        const th = pc.querySelector(".dia-card-thumb");
        if (th && pd.image && th.firstElementChild?.getAttribute?.("src") !== pd.image) th.replaceChildren(h("img", { className: "dia-card-fav", src: pd.image, onerror: (e) => e.target.replaceWith(icon("page")) }));
      }
      const pillItems = [];
      if (skill) { const sk = skill; pillItems.push({ key: "skill", sig: sk.id + "|" + sk.name, make: () => pill({ label: sk.name, ico: "spark" }, () => { skill = null; renderPills(); }, "dia-skillpill") }); }
      for (const f of formats) pillItems.push({ key: "fmt-" + f.id, sig: f.id, make: () => pill({ label: "@" + f.name, ico: "edit", tip: f.hint }, () => { formats = formats.filter((x) => x !== f); renderPills(); }) });
      if (manage) pillItems.push({ key: "manage", sig: "manage", make: () => pill({ label: "Manage tabs", ico: "folder" }, () => { manage = false; renderPills(); }) });
      if (memAsk) pillItems.push({ key: "mem", sig: "mem", make: () => pill({ label: "Memory", ico: "memory", tip: "Searches your memory for this message" }, () => { memAsk = false; renderPills(); }) });
      patchList(pillsEl, pillItems);
      const hasPageContext = started ? refs.some((r) => r.pageSource) : usePage;
      if (input) input.placeholder = isVid() && hasPageContext ? "Ask a question about this video..." : hasPageContext && pd ? "Ask a question about this page..." : "Ask anything...";
      updateSend();
      updateWebBtn();
      syncPicker();
    }

    function addRef(text) {
      if (!text || text.length < 2) return;
      // growing/shrinking the same selection replaces its pill instead of stacking
      const i = refs.findIndex((r) => (r.kind || "text") === "text" && (r.text.includes(text) || text.includes(r.text)));
      if (i >= 0) refs[i] = { id: refs[i].id, kind: "text", text };
      else refs.push({ id: ++refSeq, kind: "text", text });
      while (refs.length > MAX_REFS) { const k = refs.findIndex((r) => !r.locked); if (k < 0) break; refs.splice(k, 1); }
      renderPills();
    }
    function addContext(item) {
      if (!item || !item.text || !item.text.trim()) return;
      refs.push({ id: ++refSeq, ...item });
      while (refs.length > MAX_REFS) { const i = refs.findIndex((r) => !r.locked); if (i < 0) break; refs.splice(i, 1); }
      renderPills();
    }

    // small transient line under the pills for add-context status
    function clearNote() { clearTimeout(noteTimer); if (noteEl) { noteEl.remove(); noteEl = null; } }
    function flashNote(msg, sticky) {
      clearNote();
      if (!pillsEl) return;
      noteEl = h("div", { className: "dia-addnote", textContent: msg });
      pillsEl.after(noteEl);
      if (!sticky) noteTimer = setTimeout(clearNote, 3200);
    }

    // ----- extra context sources: clipboard, other tabs, tab groups, files -----
    function readClipboard() {
      try {
        const xfer = Cc["@mozilla.org/widget/transferable;1"].createInstance(Ci.nsITransferable);
        xfer.init(null);
        for (const flavor of ["text/plain", "text/unicode"]) {
          try {
            xfer.addDataFlavor(flavor);
            Services.clipboard.getData(xfer, Services.clipboard.kGlobalClipboard);
            const o = {};
            xfer.getTransferData(flavor, o);
            const s = o.value?.QueryInterface?.(Ci.nsISupportsString)?.data;
            if (s) return s;
          } catch (e) {}
        }
      } catch (e) {}
      return "";
    }
    function pasteCard() {
      const t = tidyText(readClipboard());
      if (!t) { flashNote("Clipboard is empty (or not text)."); return; }
      addContext({ kind: "clip", label: "Pasted", text: t.slice(0, MAX_CHARS) });
    }

    // the camera button: attach a screenshot of the page (for models that can see images)
    async function addCapture() {
      if (!srcUrl() && !src.linkedBrowser) return;
      if (!canSeeFiles()) flashNote(textOnlyNote());
      else flashNote("Capturing…", true);
      const cap = await captureBrowser(src.linkedBrowser);
      if (!cap) { flashNote("Couldn't capture this page."); return; }
      if (canSeeFiles()) clearNote();
      addContext({ kind: "image", capture: true, label: src.label || hostOf(srcUrl()) || "Page", url: srcUrl() || "", mime: "image/jpeg", b64: cap.b64, dataUrl: cap.thumb, text: "[capture of " + (src.label || "the page") + "]" });
    }

    // a PDF's bytes: Anthropic reads them natively (text + figures); other providers get extracted text
    async function addPdfBuffer(buf, name, url) {
      if (rawPdf()) {
        const dataUrl = await readDataUrl(new Blob([buf], { type: "application/pdf" }));
        clearNote();
        addContext({ kind: "pdf", label: name, url, key: url, mime: "application/pdf", b64: dataUrl.split(",")[1], text: "[PDF: " + name + "]" });
        return true;
      }
      flashNote("Reading PDF…", true);
      const text = await pdfText(buf);
      if (!text) { flashNote(activeModel().builtin ? "Couldn't read that PDF's text, and the on-device model needs text. Try copying the relevant passage into chat." : "Couldn't read that PDF's text. Try copying the relevant passage into chat."); return false; }
      clearNote();
      addContext({ kind: "file", label: name, url, key: url, text: text.slice(0, PAGE_MAX) });
      return true;
    }
    async function addFile(f) {
      const name = f.name || "attachment";
      if (/^image\/(png|jpe?g|gif|webp)$/.test(f.type)) {
        if (f.size > 8e6) { flashNote("That image is over 8 MB."); return; }
        const dataUrl = await readDataUrl(f);
        if (!canSeeFiles()) flashNote(textOnlyNote());
        addContext({ kind: "image", label: name, mime: f.type, b64: dataUrl.split(",")[1], dataUrl, text: "[image: " + name + "]" });
      } else if (f.type === "application/pdf" || /\.pdf$/i.test(name)) {
        if (f.size > 25e6) { flashNote("That PDF is over 25 MB."); return; }
        await addPdfBuffer(await f.arrayBuffer(), name);
      } else if (/\.(docx|pptx|xlsx)$/i.test(name)) {
        if (f.size > 30e6) { flashNote("That file is over 30 MB."); return; }
        const text = await officeText(await f.arrayBuffer(), name);
        if (!text) { flashNote("Couldn't find any text in " + name + "."); return; }
        addContext({ kind: "file", label: name, text: text.slice(0, PAGE_MAX) });
      } else if (isTextFile(f)) {
        const text = await f.text();
        // a table keeps its columns, so figures in it can be added up in code
        addContext({ kind: "file", label: name, text: (/\.csv$/i.test(name) ? csvRows(text).map((r) => r.join(" | ")).join("\n") : text).slice(0, PAGE_MAX) });
      } else {
        flashNote("Unsupported file. Images, PDFs, Word/Excel/PowerPoint and text/code files work.");
      }
    }
    async function addFiles(list) {
      for (const f of [...list]) {
        if (refs.length >= MAX_REFS) { flashNote(`Up to ${MAX_REFS} attachments at a time.`); break; }
        try { await addFile(f); } catch (e) { flashNote("Couldn't read " + (f.name || "that file") + "."); }
      }
    }
    function pickFile() {
      const inp = h("input", { type: "file", multiple: true });
      inp.addEventListener("change", () => addFiles(inp.files));
      inp.click();
    }

    // Find the OTHER tab(s) in the same split view as the active tab. Preferred path: ask Zen's
    // split-view manager for the group that contains the active tab (deterministic). Fallback: a
    // geometric test — a real split sibling is laid out BESIDE the active pane, so it barely overlaps
    // the active pane's rect. Never returns unrelated background tabs.
    function splitSiblings() {
      try {
        const zs = window.gZenViewSplitter;
        const groups = zs && (zs._data || zs.splitViewGroups || zs.groups);
        if (Array.isArray(groups)) {
          for (const g of groups) {
            const gt = (g?.tabs || g?.tabIds || []).map((x) => (x && x.linkedBrowser ? x : x?.tab)).filter(Boolean);
            if (gt.some((t) => t === src || t === gBrowser.selectedTab)) {
              return gt.filter((t) => t !== src && t.linkedBrowser && !t.pending);
            }
          }
        }
      } catch (e) {}
      try {
        const selR = gBrowser.selectedBrowser.getBoundingClientRect();
        const selArea = selR.width * selR.height;
        if (selArea < 2500) return [];
        return gBrowser.tabs.filter((t) => {
          if (t === src || t.pending || !t.linkedPanel || !t.linkedBrowser) return false;
          if (!/^https?$/.test(t.linkedBrowser.currentURI?.scheme || "")) return false;
          if (!paneVisible(t)) return false;
          const r = t.linkedBrowser.getBoundingClientRect();
          if (r.width * r.height < 2500) return false;
          const ox = Math.max(0, Math.min(r.right, selR.right) - Math.max(r.left, selR.left));
          const oy = Math.max(0, Math.min(r.bottom, selR.bottom) - Math.max(r.top, selR.top));
          return ox * oy < selArea * 0.35;
        });
      } catch (e) { return []; }
    }
    // Opened on top of a split view → the whole split is ONE environment: every pane becomes a locked
    // pill (no ✕), and the sidebar stays put whichever half you click.
    function attachSplitTabs() {
      const others = splitSiblings().slice(0, 3);
      for (const t of others) for (const o of [...sessions.values()]) if (o !== self && o.has(t)) o.close(true);
      members = [src, ...others];
      return Promise.all(others.map((t) => addTab(t, true)));
    }

    // ----- tabs & links: one picker that stays open -----
    // Every open web tab (sleeping ones too, they are fetched instead of read live) and every link on the page can be
    // ticked in one panel. Cards appear the instant you tap, with a spinner until the text is in, and sending waits for
    // any that are still reading.
    const tabUrl = (t) => { try { return t.linkedBrowser?.currentURI?.spec || ""; } catch { return ""; } };
    const isWebTab = (t) => { try { return !!t.linkedBrowser && !t.hasAttribute?.("zen-empty-tab") && /^https?$/.test(t.linkedBrowser.currentURI?.scheme || ""); } catch { return false; } };
    const wsOf = (t) => { try { return t.getAttribute?.("zen-workspace-id") || ""; } catch { return ""; } };
    const webTabs = () => gBrowser.tabs.filter((t) => t !== src && isWebTab(t)).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "now" : m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; };
    const keyOf = (r) => r.key || r.url;
    const isOn = (key) => !!key && refs.some((r) => keyOf(r) === key);
    const isLoading = (key) => refs.some((r) => keyOf(r) === key && r.loading);
    const tabRefs = () => refs.filter((r) => r.kind === "tab" && !r.pageSource);

    // runs a read for a card that is already on screen; if it fails the card goes away with a note
    const tidyText = (t) => String(t || "").replace(/[ \t\u00a0]{3,}/g, "  ").replace(/\n{3,}/g, "\n\n").trim();
    function readInto(ref, work) {
      renderPills();
      const job = (async () => {
        try { await work(ref); }
        catch (e) { if (refs.includes(ref)) { refs = refs.filter((x) => x !== ref); flashNote(`Couldn't read “${(ref.label || "that page").slice(0, 40)}”.`); } }
        ref.loading = false;
      })();
      reading.add(job);
      job.finally(() => { reading.delete(job); renderPills(); });
      return job;
    }
    function addTab(tab, locked = false) {
      if (!tab || tab === src) return Promise.resolve();
      const key = tabUrl(tab);
      if (!key || isOn(key)) return Promise.resolve();
      if (refs.length >= MAX_REFS) { flashNote(`Up to ${MAX_REFS} attachments at a time.`); return Promise.resolve(); }
      const ref = { id: ++refSeq, kind: "tab", key, label: tab.label || hostOf(key) || "Tab", image: tab.image || "", url: key, text: "", loading: true, locked };
      refs.push(ref);
      return readInto(ref, async () => {
        if (tab.linkedBrowser?.documentContentType === "application/pdf" || /\.pdf(?:$|[?#])/i.test(key)) { // a PDF in a tab: fetch the file itself
          const res = await fetch(key, { credentials: "include" });
          if (!res.ok) throw new Error("HTTP " + res.status);
          if (!(await addPdfBuffer(await res.arrayBuffer(), (tab.label || "PDF").replace(/\.pdf$/i, "") + ".pdf", key))) throw new Error("no text");
          refs = refs.filter((x) => x !== ref);
          return;
        }
        let text = "", url = key;
        if (!tab.pending) { // a live tab: read what is on screen
          try { const d = await getPageText(tab.linkedBrowser); text = tidyText(d?.text); url = d?.url || key; } catch {}
        }
        if (!text) { // a sleeping tab (or one that wouldn't answer): fetch the page itself
          const pg = await fetchReadable(key, null, { credentials: "include", ms: 10000 });
          if (pg.blocked) { refs = refs.filter((x) => x !== ref); flashNote(`Open “${(ref.label || "that tab").slice(0, 40)}” once first: ${hostOf(key)} can only be read from an open tab.`); return; }
          if (pg.ok) text = tidyText((pg.desc ? pg.desc + "\n" : "") + pg.text);
        }
        if (!text) throw new Error("empty");
        if (!refs.includes(ref)) return; // removed while reading
        if (refs.some((r) => r !== ref && r.kind === "tab" && r.url === url)) { refs = refs.filter((x) => x !== ref); return; }
        ref.text = text.slice(0, PAGE_MAX / 2); ref.url = url;
      });
    }
    // a link from the page, opened and read like a tab
    function addLink(l) {
      const key = l.url;
      if (!key || isOn(key)) return Promise.resolve();
      if (refs.length >= MAX_REFS) { flashNote(`Up to ${MAX_REFS} attachments at a time.`); return Promise.resolve(); }
      const ref = { id: ++refSeq, kind: "tab", key, fromLink: true, label: l.title || hostOf(key), image: "page-icon:" + key, url: key, text: "", loading: true };
      refs.push(ref);
      return readInto(ref, async () => {
        const pg = await fetchReadable(key, null, { ms: 10000 });
        if (!pg.ok || !pg.text) throw new Error("unreadable");
        if (!refs.includes(ref)) return;
        ref.text = tidyText((pg.desc ? pg.desc + "\n" : "") + pg.text).slice(0, PAGE_MAX / 2);
        if (pg.title && (ref.label || "").length < 12) ref.label = pg.title.slice(0, 120);
      });
    }
    function addGroup(group) {
      const tabs = (group.tabs || []).filter((t) => t !== src && isWebTab(t));
      if (!tabs.length) { flashNote("That group has no web tabs to read."); return; }
      const room = Math.max(0, MAX_REFS - refs.length);
      const fresh = tabs.filter((t) => !isOn(tabUrl(t)));
      fresh.slice(0, room).forEach((t) => addTab(t));
      if (fresh.length > room) flashNote(`Added ${room} of ${tabs.length} tabs in “${group.label || "group"}”.`);
    }
    const tabGroupsList = () => { try { return [...(gBrowser.tabGroups || [])].filter((g) => (g.tabs || []).length); } catch { return []; } };
    // the links on the page you are looking at (read once, kept until you navigate)
    async function linksNow() {
      if (page && !page.none && page.links) return page.links;
      const key = srcUrl() || "";
      if (!key || ytId(key)) return [];
      if (linkCache.key === key) return linkCache.links;
      try { const d = await getPageText(src.linkedBrowser); linkCache = { key, links: d.links || [], pending: false }; return linkCache.links; } catch { return []; }
    }
    const cachedLinks = () => (page && !page.none && page.links) || (linkCache.key === srcUrl() ? linkCache.links : null);

    function closePicker() {
      if (!picker) return;
      picker.el.remove(); picker = null;
      document.removeEventListener("pointerdown", onPickerDown, true);
    }
    const onPickerDown = (e) => { if (picker && !picker.el.contains(e.target) && !e.target.closest(".dia-add, .dia-tabsbtn")) closePicker(); };
    function syncPicker() {
      if (!picker) return;
      for (const r of picker.rows) {
        const on = isOn(r.item.key);
        r.el.classList.toggle("dia-on", on);
        r.el.classList.toggle("dia-loading", on && isLoading(r.item.key));
        r.el.setAttribute("aria-pressed", String(on));
      }
      for (const c of picker.chips) c.el.classList.toggle("on", c.keys.length > 0 && c.keys.every(isOn));
      const n = tabRefs().length;
      picker.count.textContent = n ? `${n} added` : "Tap to add";
      picker.clear.hidden = !n;
      picker.segTabs.textContent = "Tabs";
      picker.segLinks.textContent = picker.links ? `Links · ${picker.links.length}` : "Links";
    }
    function pickerItems() {
      const term = picker.search.value.trim().toLowerCase();
      const match = (...s) => !term || s.some((x) => (x || "").toLowerCase().includes(term));
      if (picker.mode === "links") {
        const links = (picker.links || []).filter((l) => match(l.title, l.url, l.ctx, l.section));
        const mk = (l) => ({ key: l.url, label: l.title, sub: hostOf(l.url) + (l.ctx && l.ctx !== l.title ? "  ·  " + l.ctx.replace(l.title, "…").slice(0, 80) : ""), image: "page-icon:" + l.url, add: () => addLink(l) });
        const refsL = links.filter((l) => l.kind === "ref"), body = links.filter((l) => l.kind === "in" || l.kind === "out"), nav = links.filter((l) => l.kind === "nav");
        const groups = [["In the page", body], ["References", refsL], ["Site menu", nav]].filter(([, a]) => a.length);
        return groups.flatMap(([name, a]) => (groups.length > 1 ? [{ sep: name }] : []).concat(a.map(mk)));
      }
      const mk = (t) => ({
        key: tabUrl(t), label: t.label || hostOf(tabUrl(t)) || "Tab",
        sub: [hostOf(tabUrl(t)), t.group?.label, t.pending ? "sleeping" : "", t.lastAccessed ? ago(t.lastAccessed) : ""].filter(Boolean).join("  ·  "),
        image: t.image, add: () => addTab(t),
      });
      const all = webTabs().filter((t) => match(t.label, tabUrl(t)));
      if (term) return all.map(mk);
      const ws = wsOf(src);
      const inGroup = src.group ? all.filter((t) => t.group === src.group) : [];
      const here = all.filter((t) => !inGroup.includes(t) && (!ws || !wsOf(t) || wsOf(t) === ws));
      const other = all.filter((t) => !inGroup.includes(t) && !here.includes(t));
      const secs = [["In this group", inGroup], ["This space", here], ["Other spaces", other]].filter(([, a]) => a.length);
      return secs.flatMap(([name, a]) => (secs.length > 1 ? [{ sep: name }] : []).concat(a.map(mk)));
    }
    function paintPicker() {
      if (!picker) return;
      const items = pickerItems();
      picker.rows = []; picker.items = items.filter((it) => !it.sep);
      const els = [];
      if (picker.mode === "links" && !picker.links) els.push(h("div", { className: "dia-pk-empty" }, h("i", { className: "dia-spin dia-pk-spin" }), "Looking through the page…"));
      else if (!items.length) els.push(h("div", { className: "dia-pk-empty", textContent: picker.search.value.trim() ? "Nothing matches." : picker.mode === "links" ? "No links found on this page." : "No other web tabs are open." }));
      for (const it of items) {
        if (it.sep) { els.push(h("div", { className: "dia-pk-sec", textContent: it.sep })); continue; }
        const row = h("button", { className: "dia-pk-row", type: "button", title: it.label });
        row.append(
          it.image ? h("img", { className: "dia-pk-fav", src: it.image, onerror: (e) => e.target.replaceWith(icon("page")) }) : icon("page"),
          h("span", { className: "dia-pk-main" }, h("span", { className: "dia-pk-title", textContent: it.label }), h("span", { className: "dia-pk-sub", textContent: it.sub || "" })),
          h("span", { className: "dia-pk-check" }, icon("check")));
        row.addEventListener("mousedown", (e) => e.preventDefault()); // keep typing in the search box
        row.addEventListener("click", () => { picker.active = picker.rows.findIndex((r) => r.el === row); togglePicked(it); });
        els.push(row);
        picker.rows.push({ el: row, item: it });
      }
      picker.list.replaceChildren(...els);
      picker.active = Math.min(picker.active, Math.max(0, picker.rows.length - 1));
      markActive(false);
      // quick chips: add a whole tab group in one tap
      const chips = [];
      picker.chips = [];
      if (picker.mode === "tabs" && !picker.search.value.trim()) {
        for (const g of tabGroupsList()) {
          const tabs = (g.tabs || []).filter((t) => t !== src && isWebTab(t));
          if (tabs.length < 2) continue;
          const keys = tabs.map(tabUrl);
          const el = h("button", { className: "dia-pk-chip", type: "button", title: `Add all ${tabs.length} tabs in this group` }, icon("folder"), h("span", { textContent: `${g.label || "Group"} · ${tabs.length}` }));
          el.addEventListener("mousedown", (e) => e.preventDefault());
          el.addEventListener("click", () => { if (keys.every(isOn)) { refs = refs.filter((r) => !keys.includes(keyOf(r)) || r.locked); renderPills(); } else addGroup(g); });
          chips.push(el); picker.chips.push({ el, keys });
        }
      }
      picker.chipRow.replaceChildren(...chips);
      syncPicker();
    }
    function markActive(scroll = true) {
      picker.rows.forEach((r, i) => r.el.classList.toggle("dia-active", i === picker.active));
      if (scroll) picker.rows[picker.active]?.el.scrollIntoView({ block: "nearest" });
    }
    function togglePicked(it) {
      if (isOn(it.key)) { refs = refs.filter((r) => keyOf(r) !== it.key || r.locked); renderPills(); }
      else it.add();
    }
    function setPickerMode(mode) {
      if (!picker) return;
      picker.mode = mode;
      picker.segTabs.classList.toggle("on", mode === "tabs");
      picker.segLinks.classList.toggle("on", mode === "links");
      picker.search.placeholder = mode === "links" ? "Search links on this page" : "Search open tabs";
      picker.active = 0;
      if (mode === "links" && !picker.links) {
        const me = picker;
        linksNow().then((l) => { if (picker === me) { picker.links = l; paintPicker(); } });
      }
      paintPicker();
    }
    function openPicker(mode = "tabs", q = "") {
      closePop(); closePicker();
      const search = h("input", { type: "text", value: q, placeholder: "Search open tabs", spellcheck: false });
      const segTabs = h("button", { className: "on", type: "button", textContent: "Tabs", onclick: () => setPickerMode("tabs") });
      const segLinks = h("button", { type: "button", textContent: "Links", onclick: () => setPickerMode("links") });
      const chipRow = h("div", { className: "dia-pk-chips" });
      const list = h("div", { className: "dia-pk-list", role: "listbox" });
      const count = h("span", { className: "dia-pk-count" });
      const addAll = h("button", { className: "dia-pk-btn", type: "button", textContent: "Add all", onclick: () => {
        const room = Math.max(0, MAX_REFS - refs.length);
        const todo = picker.items.filter((it) => !isOn(it.key));
        todo.slice(0, room).forEach((it) => it.add());
        if (todo.length > room) flashNote(`Added ${room}. Up to ${MAX_REFS} attachments at a time.`);
      } });
      const clear = h("button", { className: "dia-pk-btn", type: "button", textContent: "Clear", onclick: () => { refs = refs.filter((r) => r.kind !== "tab" || r.pageSource || r.locked); renderPills(); } });
      const done = h("button", { className: "dia-pk-btn dia-pk-done", type: "button", textContent: "Done", onclick: () => { closePicker(); focusInput(); } });
      for (const b of [segTabs, segLinks, addAll, clear, done]) b.addEventListener("mousedown", (e) => e.preventDefault());
      const el = h("div", { className: "dia-menu dia-picker" },
        h("div", { className: "dia-pk-top" }, h("div", { className: "dia-pk-seg" }, segTabs, segLinks), h("div", { className: "dia-search" }, icon("search"), search)),
        chipRow, list, h("div", { className: "dia-pk-foot" }, count, clear, addAll, done));
      composerEl.append(el);
      picker = { el, search, list, chipRow, count, clear, segTabs, segLinks, mode: "tabs", rows: [], items: [], chips: [], active: 0, links: cachedLinks() };
      search.addEventListener("input", () => { picker.active = 0; paintPicker(); });
      search.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (picker.rows.length) { picker.active = (picker.active + (e.key === "ArrowDown" ? 1 : -1) + picker.rows.length) % picker.rows.length; markActive(); } }
        else if (e.key === "Enter" || (e.key === " " && !search.value)) { e.preventDefault(); const r = picker.rows[picker.active]; if (r) togglePicked(r.item); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePicker(); focusInput(); }
      });
      setTimeout(() => { if (picker) document.addEventListener("pointerdown", onPickerDown, true); }, 0);
      setPickerMode(mode);
      setTimeout(() => search.focus(), 0);
    }

    const snapshotTabs = () => gBrowser.tabs.filter((t) => !t.hidden && !t.hasAttribute?.("zen-empty-tab")).slice(0, provider() === "apple" ? 80 : 200);
    // the same page open twice: { id of the extra tab: id of the one to keep }. A pinned tab, or the one you're looking at, is the one kept.
    function duplicateTabs(tabs) {
      const seen = new Map(), dup = new Map(), keep = (t) => (t === src || t === gBrowser.selectedTab ? 2 : t.pinned ? 1 : 0);
      tabs.forEach((t, i) => {
        const u = tabUrl(t);
        if (!/^https?:/.test(u)) return;
        const key = normUrl(/#.*\//.test(u) ? u : u.split("#")[0]), first = seen.get(key); // (#/inbox is a place in an app, #top isn't)
        if (first === undefined) { seen.set(key, i); return; }
        if (keep(t) > keep(tabs[first])) { if (!tabs[first].pinned) dup.set(first + 1, i + 1); seen.set(key, i); }
        else if (!t.pinned && t !== src) dup.set(i + 1, first + 1);
      });
      return dup;
    }
    const tabListText = (tabs) => {
      const dup = duplicateTabs(tabs);
      return tabs.map((t, i) =>
        `${i + 1}. ${(t.label || "Untitled").slice(0, 80)} — ${(t.linkedBrowser?.currentURI?.spec || "").slice(0, 160)}` +
        (t.pinned ? " [pinned]" : "") + (t.group?.label ? ` [group: ${t.group.label}]` : "") + (t === gBrowser.selectedTab ? " [current]" : "") + (dup.has(i + 1) ? ` [same page as ${dup.get(i + 1)}]` : "")
      ).join("\n");
    };
    // "@Tabs" on the on-device model: the model only says what each tab is about, the rest is code (see TAB_TOPICS)
    // Returns { actions, say }: the same proposal the larger models write themselves.
    async function tidyTabs(ask, signal) {
      const tabs = tabSnap, dup = duplicateTabs(tabs), q = String(ask || "").trim();
      const wantsClose = /\b(?:close|remove|get rid|shut|kill)\b/i.test(q), wantsGo = !wantsClose && /\b(?:switch|go to|jump|find|where|which tab|what tab)\b/i.test(q), onlyDup = /\bduplicates?\b/i.test(q) && !/\b(?:group|organi[sz]e|sort)\b/i.test(q);
      const wantsGroup = !onlyDup && !wantsGo && (/\b(?:tidy|clean|declutter|organi[sz]e|sort|group|arrange|put)\b/i.test(q) || !wantsClose);
      // "the tabs about React", "my recipe tabs": only those
      const about = ((q.match(/\btabs? (?:that are |which are )?(?:about|on|for|from|with|related to|to do with) (.{2,60}?)[.?!]*$/i) || q.match(/\b(?:group|close|put|collect|gather|remove)\b (?:up |together |all |of |the |my |those |these )*(.{2,40}?) tabs?\b/i) || [])[1] || "").replace(/^(?:the|my|all)\s+/i, "").trim();
      const topic = /^(?:duplicate|open|other|all|everything|old|unused|extra|them|these|those|up)?s?$/i.test(about) ? "" : about;
      const name = (t) => `${(t.label || "Untitled").slice(0, 80)} (${hostOf(tabUrl(t)) || "browser page"})`;
      const num = (t) => tabs.indexOf(t) + 1, real = tabs.filter((t) => !dup.has(num(t)) && /^https?:/i.test(tabUrl(t) || ""));
      const mean = async (what, among) => { // which tabs someone means: one yes or no for each
        const ok = new Set(), words = ftokens(what).filter((w) => w.length > 2 && !QGENERIC.has(w)), parts = [];
        for (let i = 0; i < among.length; i += 14) parts.push(among.slice(i, i + 14));
        for (const t of among) if (words.length && words.every((w) => name(t).toLowerCase().includes(w.replace(/(?:es|s)$/, "")))) ok.add(t); // its title says so
        // (a few made-up tabs go in too: if it says yes to those, it didn't understand, and its answers aren't used)
        const decoys = ["Tomorrow's weather forecast (weather.example)", "Printer paper, 500 sheets (office.example)", "Funny cat videos (clips.example)"];
        await pool(parts, MODEL_PARALLEL, async (g) => {
          const out = await askOnce(`For every numbered browser tab, write one line in this form: number. what the tab is about, in two or three words: yes or no. Write yes only when the tab is about ${what.slice(0, 80)}. Most tabs are not.`, [...g.map(name), ...decoys].map((s, i) => `${i + 1}. ${s}`).join("\n"), signal, true);
          const yes = new Set();
          let n = 0, fooled = 0;
          for (const l of out.split("\n")) { const a = l.match(/^\W*(\d+)\s*[.):-]/), b = l.match(/\b(yes|no)\b\W*$/i); if (a) n = +a[1]; if (b && /yes/i.test(b[1])) { if (g[n - 1]) yes.add(g[n - 1]); else fooled++; } }
          if (fooled < 2) yes.forEach((t) => ok.add(t));
        });
        return among.filter((t) => ok.has(t));
      };
      const closing = new Set((wantsClose || wantsGroup || onlyDup) && !topic && !wantsGo ? dup.keys() : []);
      const free = real.filter((t) => !t.pinned && !t.group), groups = [];
      let go = null, picked = [];
      if (wantsGo) {
        const words = ftokens(q).filter((w) => !QGENERIC.has(w) && !/^(?:tabs?|switch|find|open|jump|where|page)$/.test(w)), hits = (t) => { const s = name(t).toLowerCase(); return words.filter((w) => s.includes(w.replace(/(?:es|s)$/, ""))).length; };
        const best = [...real].sort((a, b) => hits(b) - hits(a)); // the words of the request in a tab's title settle it; otherwise the model is asked
        go = best.length && hits(best[0]) > (best[1] ? hits(best[1]) : 0) ? best[0] : (await mean(`what this describes: ${q}`, real)).sort((a, b) => hits(b) - hits(a))[0] || null;
      } else if (topic) {
        picked = await mean(topic, wantsClose ? real.filter((t) => !t.pinned && t !== src) : free);
        if (wantsClose) picked.forEach((t) => closing.add(num(t)));
        else if (picked.length > 1) groups.push({ type: "group", ids: picked.map(num), name: shortName(topic[0].toUpperCase() + topic.slice(1), 30) });
      } else if (wantsGroup && free.length > 1) {
        let lines = "";
        for (const n of [70, 45, 28, 18]) { lines = free.map((t, i) => `${i + 1}. ${(t.label || "Untitled").slice(0, n)} (${hostOf(tabUrl(t))})`).join("\n"); if (estTokens(lines) < 2300) break; }
        const out = await askOnce(TAB_TOPICS, lines, signal, true, 400 + free.length * 40), by = new Map();
        for (const l of out.split("\n")) {
          const m = l.match(/^\W*(\d+)\s*[:.)-]+\s*(.+)$/), t = m && free[m[1] - 1], s = m ? m[2].split(/[:(–]| - /)[0].replace(/[*_."]/g, "").trim() : "";
          if (!t || !s || s.length > 32 || NO_TOPIC.test(s)) continue;
          const k = s.toLowerCase().replace(/s$/, ""), g = by.get(k) || { name: s, ts: [] };
          if (![...by.values()].some((x) => x.ts.includes(t))) g.ts.push(t);
          by.set(k, g);
        }
        for (const g of by.values()) if (g.ts.length > 1 && !(g.ts.length === free.length && free.length > 5)) groups.push({ type: "group", ids: g.ts.map(num), name: g.name[0].toUpperCase() + g.name.slice(1) });
      }
      const actions = [...(closing.size ? [{ type: "close", ids: [...closing] }] : []), ...groups, ...(go ? [{ type: "switch", id: num(go) }] : [])];
      const extra = topic && wantsClose ? closing.size : 0, d = closing.size - extra, used = groups.reduce((a, g) => a + g.ids.length, 0);
      const bits = [d ? `close ${d} duplicate${d > 1 ? "s" : ""}` : "", extra ? `close ${extra} tab${extra > 1 ? "s" : ""}` : "", groups.length ? `sort ${used} tabs into ${groups.length} group${groups.length > 1 ? "s" : ""}` : "", go ? `switch to “${shortName(go.label, 60)}”` : ""].filter(Boolean);
      const n = `You have ${tabs.length} tab${tabs.length === 1 ? "" : "s"} open here.`;
      const none = wantsGo ? "I couldn't tell which one you mean." : onlyDup ? "None of them are duplicates." : topic ? `${picked.length === 1 ? "Only one is" : wantsGroup && free.length < real.length ? "None of the tabs that aren't in a group yet seem to be" : "None of them seem to be"} about “${topic}”.` : "I don't see anything worth changing: no duplicates, and nothing that clearly belongs together.";
      return { actions, say: actions.length ? `${n} I can ${bits.length > 1 ? bits.slice(0, -1).join(", ") + " and " + bits.at(-1) : bits[0]}. Nothing changes until you press Apply.` : `${n} ${none}` };
    }

    // ----- popup menu: / skills, @ mentions, + add -----
    const onDocDown = (e) => { if (pop && !pop.el.contains(e.target) && !e.target.closest(".dia-add")) closePop(); };
    function closePop() {
      if (!pop) return;
      pop.el.remove(); pop = null;
      document.removeEventListener("pointerdown", onDocDown, true);
    }
    function showPop(trigger, start, items) {
      const keep = pop && pop.trigger === trigger ? pop.idx : 0;
      const sel = items.map((it, k) => (it.sep ? -1 : k)).filter((k) => k >= 0);
      if (!sel.length) { closePop(); return; }
      const hadListener = !!pop;
      pop?.el.remove();
      const idx = Math.min(keep, sel.length - 1);
      const el = h("div", { className: "dia-menu" });
      const rows = [];
      items.forEach((it, k) => {
        if (it.sep) { el.append(h("div", { className: "dia-menu-sep", textContent: it.sep })); return; }
        const row = h("button", { className: "dia-menu-item" + (k === sel[idx] ? " dia-active" : ""), title: it.title || "" });
        row.append(
          it.image ? h("img", { className: "dia-menu-ico", src: it.image, onerror: (e) => e.target.replaceWith(icon(it.ico || "page")) }) : icon(it.ico || "page"),
          h("span", { className: "dia-menu-label", textContent: it.label })
        );
        if (it.sub) row.append(h("span", { className: "dia-menu-sub", textContent: it.sub }));
        row.addEventListener("mousedown", (e) => { e.preventDefault(); pickPop(k); });
        el.append(row);
        rows[k] = row;
      });
      composerEl.append(el);
      pop = { el, items, rows, sel, idx, trigger, start };
      if (!hadListener) setTimeout(() => document.addEventListener("pointerdown", onDocDown, true), 0);
    }
    function movePop(d) {
      if (!pop) return;
      pop.idx = (pop.idx + d + pop.sel.length) % pop.sel.length;
      pop.sel.forEach((k, i) => pop.rows[k].classList.toggle("dia-active", i === pop.idx));
      pop.rows[pop.sel[pop.idx]]?.scrollIntoView({ block: "nearest" });
    }
    function pickPop(k) {
      if (!pop) return;
      const it = pop.items[k], { start, trigger } = pop;
      closePop();
      if (trigger !== "plus" && start >= 0 && input) { // remove the "/query" or "@query" the user typed
        const v = input.value, caret = input.selectionStart ?? v.length;
        input.value = v.slice(0, start) + v.slice(caret);
        input.selectionStart = input.selectionEnd = start;
        autosize();
      }
      input?.focus();
      it.run?.();
    }
    const tabItems = (tabs) => tabs.map((t) => ({ label: t.label || "Tab", image: t.image, ico: "page", sub: isOn(tabUrl(t)) ? "Added" : hostOf(tabUrl(t)), title: t.label || "", run: () => addTab(t) }));
    const toolItems = (q) => {
      const out = [];
      if (!q || "tabs".startsWith(q) || "manage".startsWith(q)) out.push({ label: "@Tabs", ico: "folder", sub: "Manage open tabs", run: () => { manage = true; renderPills(); } });
      if (!q || "web".startsWith(q) || "search".startsWith(q)) out.push({ label: "@Web", ico: "globe", sub: "Let it search the internet", run: () => { setWeb(true); } });
      if (!IS_PRIVATE && (!q || "memory".startsWith(q) || "remember".startsWith(q) || "history".startsWith(q))) out.push({
        label: "@Memory", ico: "memory", sub: !memoryOn() ? "Off. Click to turn it on" : memChat ? "Search pages you've read and what you've told it" : "Paused in this chat",
        run: () => { if (!memoryOn()) openMemory(); else { memChat = true; memAsk = true; refreshMemory(); renderPills(); } },
      });
      return out;
    };
    function slashMenu(start, q) {
      const skills = skillsFor(isVid()).filter((s) => !q || s.name.toLowerCase().includes(q));
      const items = [];
      if (skills.length) items.push({ sep: "Skills" }, ...skills.map((s) => ({ label: s.name, ico: "spark", sub: s.custom ? "yours" : "", run: () => pickSkill(s) })));
      items.push({ sep: "Manage" }, { label: "New skill…", ico: "plus", run: () => openSkills(true) }, { label: "Browse skills…", ico: "spark", run: () => openSkills() });
      showPop("slash", start, items);
    }
    function atMenu(start, q) {
      const match = (s) => !q || (s || "").toLowerCase().includes(q);
      const matchingTabs = webTabs().filter((t) => match(t.label) || match(tabUrl(t)));
      const tabs = matchingTabs.slice(0, 8);
      const groups = tabGroupsList().filter((g) => match(g.label)).slice(0, 4);
      const fm = FORMATS.filter((f) => !q || f.name.startsWith(q));
      const tools = toolItems(q);
      // links on the page: matches show up as you type (the page's links are read in the background the first time)
      const lk = cachedLinks();
      if (!lk && !linkCache.pending && srcUrl() && !ytId(srcUrl())) { linkCache.pending = true; linksNow().then(() => { linkCache.pending = false; }); }
      const linkHits = lk && q.length >= 2 ? rankLinks(lk, q).filter((l) => l.s >= 2.5 && l.kind !== "nav").slice(0, 3) : [];
      const items = [];
      if (tabs.length) items.push({ sep: "Tabs" }, ...tabItems(tabs));
      if (linkHits.length) items.push({ sep: "Links on this page" }, ...linkHits.map((l) => ({ label: l.title, image: "page-icon:" + l.url, ico: "globe", sub: hostOf(l.url), title: l.url, run: () => addLink(l) })));
      if (matchingTabs.length > 8 || lk?.length) items.push({ label: "Browse tabs & links…", ico: "folder", sub: matchingTabs.length > 8 ? `${matchingTabs.length} tabs` : "", run: () => openPicker("tabs", q) });
      if (groups.length) items.push({ sep: "Tab groups" }, ...groups.map((g) => ({ label: g.label || "Unnamed group", ico: "folder", sub: (g.tabs || []).length + " tabs", run: () => addGroup(g) })));
      if (fm.length) items.push({ sep: "Formats" }, ...fm.map((f) => ({ label: "@" + f.name, ico: "edit", sub: f.hint, run: () => { formats = formats.includes(f) ? formats : [...formats, f]; renderPills(); } })));
      if (tools.length) items.push({ sep: "Tools" }, ...tools);
      showPop("at", start, items);
    }
    function plusMenu() {
      if (pop?.trigger === "plus") { closePop(); return; }
      closePop(); closePicker();
      const count = webTabs().length;
      const items = [
        { label: "Add tabs & links…", ico: "folder", sub: count ? `${count} open` : "", run: () => openPicker("tabs") },
        { label: "Attach file or image…", ico: "clip", run: pickFile },
        { label: "Paste clipboard text", ico: "copy", run: pasteCard },
      ];
      if (!usePage && !started && srcUrl()) items.push({ label: "Add this page", ico: "page", run: () => { usePage = true; renderPills(); } });
      items.push({ label: webOn ? "Turn off web search" : "Search the web", ico: "globe", run: () => setWeb(!webOn) });
      items.push({ sep: "Skills  ·  or type /" }, { label: "Browse skills…", ico: "spark", run: () => openSkills() }, { label: "New skill…", ico: "plus", run: () => openSkills(true) });
      items.push({ sep: "Tools" }, ...toolItems(""));
      showPop("plus", -1, items);
    }
    function updatePop() {
      if (!input) return;
      const v = input.value, caret = input.selectionStart ?? v.length, before = v.slice(0, caret);
      let m = before.match(/(?:^|\s)\/([^\s/]*)$/);
      if (m) return slashMenu(caret - m[1].length - 1, m[1].toLowerCase());
      m = before.match(/(?:^|\s)@([^\s@]*)$/);
      if (m) return atMenu(caret - m[1].length - 1, m[1].toLowerCase());
      if (pop && pop.trigger !== "plus") closePop();
    }
    // The persistent globe forces a search for each message in this chat, including when global
    // search is Off. Browser-side search works for AFM and other models without a native search tool.
    // The line above the text box: always there while web search is on, and shown for a few seconds after it is turned off
    function clearWebStatus() { clearTimeout(webOffTimer); webOffTimer = null; if (webStatusEl) { webStatusEl.remove(); webStatusEl = null; } }
    function syncWebStatus(offFlash) {
      if (!input || !input.parentNode) return;
      if (!webOn && !offFlash) { if (!webOffTimer) clearWebStatus(); return; } // keep a "turned off" message until its timer ends
      if (!webStatusEl) {
        webStatusEl = h("div", { className: "dia-webstatus", onclick: () => { if (webOn) setWeb(false); } });
        webStatusEl.setAttribute("role", "status");
        webStatusEl.addEventListener("mousedown", (e) => e.preventDefault()); // keep typing focus in the box
      }
      if (webOn) {
        clearTimeout(webOffTimer); webOffTimer = null;
        webStatusEl.className = "dia-webstatus";
        webStatusEl.title = "Click to turn web search off";
        webStatusEl.replaceChildren(icon("globe"), h("span", {}, h("b", { textContent: "Web search is on" })), h("span", { className: "dia-webstatus-act", textContent: "Turn off" }));
      } else {
        clearTimeout(webOffTimer);
        webStatusEl.className = "dia-webstatus dia-off";
        webStatusEl.title = "";
        webStatusEl.replaceChildren(icon("globe"), h("span", { textContent: searchesAlone() ? "Back to automatic: it searches the web when it needs to." : "Web search is off: it will only use links on this page." }));
        webOffTimer = setTimeout(clearWebStatus, 4500);
      }
      if (webStatusEl.nextSibling !== input) input.before(webStatusEl);
    }
    function updateWebBtn(offFlash) {
      if (!webBtnEl) return;
      webBtnEl.classList.toggle("on", webOn);
      webBtnEl.setAttribute("aria-pressed", String(webOn));
      webBtnEl.title = webOn ? "Searching the web for every message in this chat. Click to turn it off."
        : searchesAlone() ? "Searches the web by itself when it needs to. Click to make it search for every message."
        : "Let the assistant search the internet. Without it, it only uses links on the page you're on.";
      syncWebStatus(offFlash === true);
    }
    function setWeb(on) {
      const was = webOn;
      webOn = !!on;
      if (was && !webOn) webTurnedOff = true;
      updateWebBtn(was && !webOn);
    }
    function pickSkill(s) { skill = s; renderPills(); focusInput(); }
    // ----- offering a web search, sparingly -----
    // At most once every 4 messages; "Not now" backs off for 8 more, and twice ends it for this chat; never once you've turned
    // the globe off yourself in this chat, and never for skills.
    let webOfferAt = -99, webNoThanks = 0, webTurnedOff = false;
    function offerWeb(u, answer, flagged) {
      if (u.fromSkill || webTurnedOff || webNoThanks >= 2) return false;
      const turn = convo.filter((m) => m.role === "user").length;
      if (turn - webOfferAt < (webNoThanks ? 8 : 4)) return false;
      if (!webWouldHelp(u.label || u.content, answer, flagged)) return false;
      webOfferAt = turn;
      return true;
    }
    function webOffer(block, u) {
      const row = h("div", { className: "dia-weboffer" },
        icon("globe"), h("span", { className: "dia-weboffer-text", textContent: "Might need the web" }),
        h("button", { className: "dia-weboffer-go", type: "button", textContent: "Search the web", title: "Answer this again with a web search (just for this message)", onclick: () => {
          if (busy) return;
          u.web = true; // this message only: the globe stays as it was
          regenerate();
        } }),
        h("button", { className: "dia-mini", type: "button", textContent: "Not now", onclick: () => { webNoThanks++; row.remove(); } }));
      return row;
    }

    // ----- request building -----
    // what to look for in a long page or attachment: the request, and for a short follow-up ("and for kids?") the question before it too
    const focusOf = (m) => {
      const q = m?.content || "";
      if (m?.fromSkill || ftokens(q).length >= 4) return q;
      const i = convo.indexOf(m), prev = i > 0 ? [...convo.slice(0, i)].reverse().find((x) => x.role === "user" && !x.fromSkill) : null;
      return prev ? q + " " + prev.content.slice(0, 300) : q;
    };
    // the page text fitted to the model in use, around what was asked (cached per size and question)
    function pageCtx(query = "") {
      const size = chunkSize(), key = size + "|" + query;
      if (page.text.length <= size) return page.text;
      page.ctx = page.ctx || {};
      try { return (page.ctx[key] ??= fitPage(page.text, size, query)); } catch { return page.text.slice(0, size); }
    }
    const hasText = (r) => r.kind !== "image" && !sendsRaw(r) && !r.loading && !r.pageSource && !!(r.text || "").trim();
    // What's attached to this message. Apple's model only gets the newest message (the rest as a short transcript), so a follow-up about
    // tabs or files sent a message or two ago ("which one is lighter?") has to bring them along again.
    function attachedTo(m) {
      const own = (m?.refs || []).filter((r) => hasText(r) || (r.kind === "image" && canSeeFiles()));
      if (own.length || provider() !== "apple" || !m || m.manage) return own;
      const i = convo.indexOf(m), before = convo.slice(Math.max(0, (i < 0 ? convo.length : i) - 4), i < 0 ? undefined : i).reverse().filter((x) => x.role === "user");
      for (const [k, u] of before.entries()) {
        const had = (u.refs || []).filter((r) => hasText(r) || (k === 0 && r.kind === "image" && canSeeFiles()));
        if (!had.length) continue;
        const texts = had.filter(hasText);
        if (!texts.length || aboutPage(m.label || m.content, { url: "", title: texts.map((r) => r.label || "").join(" "), text: texts.map((r) => r.text).join("\n") }, false).about) return had;
        return [];
      }
      return [];
    }
    const refHead = (r) =>
      r.kind === "tab" ? `ANOTHER TAB THE USER ATTACHED (${r.label || "tab"})`
      : r.kind === "clip" ? "TEXT THE USER PASTED IN"
      : r.kind === "file" || r.kind === "pdf" ? `FILE THE USER ATTACHED (${r.label})`
      : "TEXT THE USER SELECTED ON THE PAGE";
    const sendsRaw = (r) => (r.kind === "image" && canSeeFiles()) || (r.kind === "pdf" && rawPdf()); // sent as image/document blocks
    // the text a user turn carries: the request, @format hints, attached tabs/files/selections, tab list
    // newest: this is the message being answered (earlier ones are history)
    function userText(m, newest, fitCap = 3600) {
      const apple = provider() === "apple";
      let t = apple && (m.fromSkill || m.content === DEFAULT_PROMPT || m.content === pref("prompt", DEFAULT_PROMPT)) ? chatty(m.content) : m.content;
      const fm = (m.formats || []).map((id) => FORMATS.find((f) => f.id === id)?.prompt).filter(Boolean);
      if (fm.length) t += "\n\n" + fm.join(" ");
      // The page you're on (re-read just before this message) goes with the newest message only, and on Apple in a block of its own.
      // Tabs and files share the room, and one that's longer than its share is cut to the passages about the question: each used to be
      // cut to its first 2,000 characters on Apple (8,000 elsewhere), and with three attached the last one could vanish.
      const whole = wholePageTask(m), rewrite = isWriting(m), look = focusOf(m) + (newest ? "" : " " + ([...convo].reverse().find((x) => x.role === "user")?.content || "").slice(0, 300));
      const fitDoc = (r, cap) => {
        const text = r.text || "";
        if (text.length <= cap) return text;
        if (rewrite && !r.pageSource) return text.slice(0, cap) + "\n[…the rest was too long to include]"; // text to translate or rewrite stays in one piece
        const notes = newest && r.notes?.q === m.content ? `Notes from reading all of it: ${r.notes.text}\n\nPassages from it:\n` : "";
        return notes + fitPage(text, Math.max(200, cap - notes.length), whole ? "" : look);
      };
      if (!apple && newest && !m.pageSkipped) for (const r of (m.refs || []).filter((x) => x.pageSource && !x.loading)) t += `\n\n=== THE PAGE THE USER IS VIEWING, AS IT IS RIGHT NOW (${r.label || "page"}) ===\n${fitDoc(r, chunkSize())}`;
      const docs = newest ? attachedTo(m).filter(hasText) : (m.refs || []).filter(hasText);
      const room = apple ? fitCap - t.length - docs.length * 90 : isNative() ? 160000 : 28000, share = shareOut(docs.map((r) => r.text.length), room);
      docs.forEach((r, i) => { t += `\n\n=== ${refHead(r)} ===\n${fitDoc(r, share[i])}`; });
      if (m.manage && newest) t += `\n\n=== OPEN TABS ===\n${tabListText(tabSnap)}\n\n${TABS_PROTOCOL}`;
      // Keep a pile of attachments from overwhelming the small on-device context window.
      return apple && t.length > fitCap ? t.slice(0, fitCap - 40) + "\n[…additional request or attachment text omitted]" : t;
    }
    // What Memory knows about you goes with the instructions: used when it matters to the request, never brought up for its own sake.
    // (The on-device model gets the short version: its window is small.)
    const memNote = (apple) => !memFacts ? "" : apple
      ? `\n\nAbout the user, from Memory (in their own words, so "I" is the user):\n${memFacts}\nUse this only when it matters to the request, and don't mention it.`
      : `\n\nWHAT YOU REMEMBER ABOUT THE USER (Memory is on; these are in the user's own words, so "I" means the user):\n${memFacts}\n` +
        "Use them only when they matter to the request, to fit the answer to the user (a vegetarian recipe, their own city, the tools they use). Don't list them or say that you remember things unless they ask. If the request says otherwise, follow the request.";
    const memWork = () => (memPages ? " The pages from the user's memory listed above are material you can use too." : "");
    // Every request is rebuilt from scratch. Cloud/large models get real multi-turn history, with the page (as it is right now) in the
    // newest message. Apple's tiny on-device model ignores history, so it gets one flattened turn.
    // soft: a second try after Apple's safety filter refused a harmless request. The same request goes out with less around it
    // (no earlier chat, only the passages of the page that matter, a neutral framing), since what trips the filter is usually
    // something on the page (a news story, a crime novel) rather than the question.
    function buildRequest(resuming, webCtx, deep, lead, queryHint = "", soft = false, tight = false) {
      const lastU = [...convo].reverse().find((m) => m.role === "user");
      const firstU = convo.find((m) => m.role === "user");
      const firstTurn = lastU === firstU;
      const apple = provider() === "apple";
      // (on Apple the page has its own block with every message: follow-ups used to get a quarter of the room the first one had)
      const includePage = !!(page && !page.none && !lastU?.pageSkipped && (firstTurn ? lastU?.pageContext !== false : !pageRefPromoted || (apple && (lastU?.refs || []).some((r) => r.pageSource))));
      const whole = wholePageTask(lastU || { content: "" }), look = focusOf(lastU);
      const req = lastU?.content || pref("prompt", DEFAULT_PROMPT);
      const noWebNote = "\n\nYou cannot search or browse the internet in this chat. Work only from the page, what the user attached, and the page's own links listed above (if any). If the answer isn't there, say so plainly in one short sentence and answer what you can. Never claim to have looked anything up online. " +
        "Only when a good answer really depends on information from the web (current events, prices, dates or facts that aren't in the material above), add [[suggest-web]] on its own line at the very end; the user will be offered a web search. Don't add it when the page, the attachments or general knowledge answer the question, or for summaries, rewrites, translations or explanations of the page.";
      const webDownNote = "\n\nThe web search didn't work this time, so you have nothing from the web. The user has been told. Answer from the page and what's attached, and say which part of the question you couldn't look up. Never give a score, a quote or anything else as if you had found it.";
      // when a sentence was already said before researching, the answer carries on from it
      const leadNote = lead ? `\n\nYou have already started this reply by telling the user: “${lead}” Carry straight on from there with what you found. Don't repeat that sentence or greet them again.` : "";
      // On YouTube every transcript line is prefixed with its [mm:ss] stamp (so "Key moments" can cite
      // times). For anything not about timing, strip them so the model doesn't echo them.
      const unstamp = (t) => (includePage && page?.youtube && !/\btimestamp|\bmoment|\bchapter|time ?code|mm:ss|\bjump to\b/i.test(req)
        ? t.replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/gm, "").replace(/ \(each line is prefixed with its \[mm:ss\] timestamp\)/, "") : t);
      const ctx = includePage && !apple ? unstamp(pageCtx(whole ? "" : look)) : "";
      const pageOn = !!(page && !page.none && !lastU?.pageSkipped && (includePage || (lastU?.refs || []).some((r) => r.pageSource)));
      const kind = pageOn ? pageKind(page) : "", puzzle = kind === "puzzle";
      const writing = isWriting(lastU);
      // a game board on the page, worked out in code (letters placed, ruled out, still possible)
      const game = !resuming && pageOn ? gameHints(page.text) : "";
      // and which game it is (the Midi, not the Mini), said next to the page: the on-device model has it in its instructions instead
      const which = !resuming && puzzle && !apple ? gameLine(page) : "";
      const gameNote = game || which || puzzleFacts ? `(${[which, game, puzzleFacts].filter(Boolean).join(" ")})` : "";
      // the page's links, most relevant to this request first. On the small model the links get their own share of the
      // window: they used to sit after the page text and were cut off by its limit, so the model never saw them.
      // (follow-up turns carry the page as its removable card instead, so the links stay for as long as the page does)
      // (on the small model, the links of a puzzle, an inbox, a shop, a recipe or a job board are menus and other listings: noise in a
      // small window; and a writing task doesn't need them)
      const linksOn = !!(pageOn && page.links?.length && !(apple && (writing || ["puzzle", "mail", "product", "recipe", "job", "pdf", "album", "terms", "pr", "gdoc", "gsheet"].includes(kind))));
      const linkTxt = linksOn ? linksPrompt(page.links, req, apple ? (webCtx ? 420 : 760) : 7000, apple ? 8 : 40, apple) : "";
      // sums from a table, a table of the pages being compared, the clauses of a long document: worked out or found in code (see generate)
      const workedOut = resuming ? "" : [tableNote && `(${tableNote}. Use this result exactly as it is.)`, compareNote && `(This comparison was made from each site's own data, and the user can already see it:\n${compareNote}\nDon't repeat it or make another table. Answer the question from it in a few sentences: how they differ in ways that matter, and who each one suits.)`].filter(Boolean).join("\n\n");
      const pageBlock = (includePage ? `=== PAGE THE USER IS VIEWING ===\nTitle: ${page.title}\nURL: ${page.url}\n\n${ctx}${linkTxt}` : linkTxt.trim()) + (gameNote ? "\n\n" + gameNote : "") +
        (!apple && kind === "terms" && page.text.length > chunkSize() ? "\n\n" + finePrint(page.text, 9000) : "") + (!apple && workedOut ? "\n\n" + workedOut : "");
      if (apple) {
        const piece = resuming || webCtx || deep ? null : textToWorkOn(lastU, convo);
        if (piece && piece.text.length <= 6000) {
          const how = (lastU.formats || []).map((id) => FORMATS.find((f) => f.id === id)?.prompt).filter(Boolean).join(" ");
          return { system: EDIT_SYSTEM + EDIT_PLAIN, pageBlock: "", web: false, evidence: null,
            messages: [{ role: "user", content: `What to do: ${req}${how ? " " + how : ""}\n\nThe text:\n${piece.text}` }] };
        }
        const upto = resuming ? convo : convo.slice(0, convo.lastIndexOf(lastU));
        const system = systemPrompt() + memNote(true) + leadNote + (webDown && !webCtx ? webDownNote : lastU?.web ? "" : noWebNote + memWork()) +
          appleKindNote(kind, page, lastU) +
          (soft ? "\n\nThis is an ordinary, harmless request about a web page the user is reading. If the page touches on sensitive subjects, stay factual and neutral and simply help with what was asked." : "");
        const calc = resuming ? "" : calcHints(req);
        const attached = attachedTo(lastU), docs = attached.filter(hasText), images = attached.filter((r) => r.kind === "image");
        const units = resuming ? "" : unitHints(req, [pageOn ? page.text : "", ...docs.map((r) => r.text)].filter(Boolean)[0] || ""); // "in grams", "in km"
        const scaled = resuming || !pageOn ? "" : recipeHints(req, page.text); // a recipe doubled, halved or made for N people
        const fit = (text, limit) => text.length <= limit ? text : text.slice(0, Math.max(0, limit - 44)) + "\n[…context shortened for the on-device model]";
        // A long earlier answer in the prompt gets said all over again before the new one. Only a request about that answer ("make it shorter",
        // "what was the second point?") needs all of it; for anything else its opening is enough to know what was talked about.
        const reworks = resuming || writing || ABOUT_ANSWER.test(req), keep = (m, i, all) => (m.role === "user" ? 300 : reworks && i === all.length - 1 ? 900 : reworks ? 500 : 220);
        const tfull = soft ? "" : upto.slice(-4).map((m, i, all) => { const t = m.label || m.content, n = keep(m, i, all); return `${m.role === "user" ? "User" : "Assistant"}: ${t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + " […]" : t}`; }).join("\n");
        // ONE budget for the whole prompt. Each part used to have its own character cap, and together they could fill most of
        // the 4,096-token window and leave the answer no room. Now the parts start at their usual size and, if the total is
        // still too big, the earlier chat shrinks first, then the search results, then the page, then the attachments.
        // Tokens are counted with estTokens, which is fitted to Apple's own tokenizer. After a request turned out too long after all
        // (tight), the retry is given a lot more room. A picture takes about 140 tokens, whatever its size.
        const LIMIT = (tight ? 2100 : 2950) - images.length * 140;
        // many linked pages: they are the material now, so they get most of the room and the page (mostly a list of links) less
        let cap = webCtx?.many ? { chat: 800, web: 5600, page: 1000, ask: 3600 } : { chat: webCtx ? 1000 : 1600, web: 3400, page: (webCtx ? 2600 : 5600) * (soft ? 0.6 : 1), ask: 3600 };
        const FLOOR = { chat: 300, web: webCtx?.many ? 3000 : 1200, page: webCtx?.many ? 600 : 900, ask: 1500 };
        const docLen = docs.reduce((a, r) => a + r.text.length, 0);
        if (docLen > 2000 && !webCtx?.many) { // attached tabs and files: they and the page are equals, and share the room
          const room = (webCtx ? 4200 : 8000) * (soft ? 0.6 : 1), n = docs.length + (includePage ? 1 : 0), each = room / n;
          cap.page = includePage ? Math.max(1000, Math.round(each)) : 0;
          cap.ask = Math.round(room - cap.page) + Math.min(1200, req.length);
          FLOOR.ask = Math.min(cap.ask, 2400);
        }
        // what was found on the web for the last answer is still there for a question about it ("how did they record it?")
        const lastSaid = upto.filter((m) => m.role === "assistant").at(-1), earlierWeb = webCtx || resuming || soft || writing || !lastSaid?.webText ? "" : lastSaid.content + "\n" + lastSaid.webText;
        const pageText = !includePage ? "" : unstamp(puzzle ? leanBoard(page.text) : kind === "album" ? voiceOf(page.text, req) : page.text);
        const head = (what) => `=== PAGE THE USER IS VIEWING${what} ===\nTitle: ${page.title}\nURL: ${page.url}\n\n`;
        const make = () => {
          const transcript = tfull.length <= cap.chat ? tfull : "…" + tfull.slice(-cap.chat);
          const limit = Math.max(FLOOR.page, cap.page - linkTxt.length);
          let body = "";
          if (includePage && deep) {
            body = head(kind === "terms" ? "" : " (notes from reading all of it)") + deep;
            const left = limit - body.length - 40; // room to spare: the passages about the question as well, word for word
            if (!whole && kind !== "terms" && left > 700) body += "\n\nFrom the page itself:\n" + fitPage(pageText, left, look);
          } else if (includePage) {
            // a follow-up on a page that was read in full for an earlier question: those notes still help
            const notes = !soft && page.notes && page.notes.q !== req && pageText.length > limit ? "\n\nNotes from reading the whole page for an earlier question:\n" + page.notes.text.slice(0, Math.round(limit * 0.22)) : "";
            const room = Math.max(600, limit - 140 - notes.length);
            body = head("") + fitPage(pageText, room, whole ? "" : look) + (pageText.length > room && !whole && !puzzle ? "\n(It's a long page: these are the parts that match the question.)" : "") + notes;
          }
          const pageContext = includePage ? fit(body, limit + 120) + linkTxt : linkTxt.trim();
          const webContext = webCtx ? fit(webCtx.text, cap.web) : earlierWeb ? "=== FOUND ON THE WEB FOR THE QUESTION BEFORE ===\n" + fitPage(earlierWeb, Math.min(2200, cap.web), look) : "";
          const ask = resuming ? "Continue your previous answer exactly where it stopped, without repeating it." : userText(lastU || { content: req }, true, cap.ask);
          const content =
            (pageContext ? (includePage ? "Use the web page below to respond to the user's request." + (effort() <= 1 ? " Be concise." : "") + "\n\n" : "") + pageContext + "\n\n" : "") +
            (memPages ? memPages + "\n\n" : "") +
            (webContext ? webContext + "\n\n" : "") +
            (transcript ? `=== CONVERSATION SO FAR ===\n${transcript}\n\n` : "") + `=== REQUEST ===\n${ask}` +
            (calc ? `\n\n(Worked out exactly in code, so use these results as they are: ${calc})` : "") +
            (units ? `\n\n(${units}. Use these results as they are.)` : "") +
            (workedOut ? "\n\n" + workedOut : "") +
            (scaled ? `\n\n(${scaled})` : "") +
            (gameNote ? "\n\n" + gameNote : "") +
            (transcript && !reworks ? "\n\n(Answer only this newest request, and start with the answer itself. The user has already read the conversation above: don't repeat or sum up any of it.)" : "") +
            (!resuming && effort() >= 2 && (pageContext || webContext) ? JUDGING.test(req) ? "\n\n(Give your own view and the reasons for it. Take the facts only from the material above, and copy names and numbers exactly.)" : "\n\n(Any facts you state about the page or sources must come only from the material above: copy names and numbers exactly. If the answer isn't in it, say just that; if it is, don't add what else it leaves out.)" : "");
          return { content, transcript, ask };
        };
        let built = make();
        const sysTokens = estTokens(system);
        for (let i = 0; i < 8; i++) {
          const n = estTokens(built.content), over = Math.ceil((sysTokens + n - LIMIT) * (built.content.length / Math.max(1, n))); // characters to lose
          if (over <= 0) break;
          const part = ["chat", "web", "page", "ask"].find((k) => cap[k] > FLOOR[k] && (k !== "web" || webCtx) && (k !== "chat" || built.transcript) && (k !== "page" || includePage));
          if (!part) break; // everything is at its floor: send it as it is
          if (docs.length && includePage && (part === "page" || part === "ask")) { // the page and the attachments give up room in step
            const sum = cap.page + cap.ask;
            for (const k of ["page", "ask"]) cap[k] = Math.max(FLOOR[k], Math.floor(cap[k] - ((over + 40) * cap[k]) / sum));
          } else cap[part] = Math.max(FLOOR[part], cap[part] - over - 40);
          built = make();
        }
        return {
          system, pageBlock: "", web: false,
          // everything the answer may legitimately draw on, kept whole (not cut to the window) so the answer can be checked against it
          // (nothing to check a puzzle hint or a draft against: neither is meant to be in the page)
          // (nor with a picture attached: what it shows isn't in any text)
          evidence: (puzzle && !webCtx) || writing || images.length ? null : ((pageOn && page.text) || deep || docs.length || webCtx?.sources?.length || memPages) ? { base: [pageOn ? (page.title || "") + "\n" + page.text : "", deep || "", linkTxt, built.ask, ...docs.map((r) => r.text), built.transcript, calc, units, workedOut, scaled, game, earlierWeb, memPages, memFacts].join("\n"), sources: webCtx?.sources || [] } : null,
          messages: [{ role: "user", content: apiContent(built.content, images) }],
        };
      }
      // Only the newest message carries the page and what was found on the web. Each message used to carry its own copy of the page,
      // so a long page went out again with every message of a chat. Keeping it out of the history also keeps the history the same from
      // one message to the next, so Claude's prompt cache can reuse it.
      const context = [pageBlock, memPages, webCtx?.text].filter(Boolean).join("\n\n");
      const msgs = convo.slice(-24).map((m) => {
        if (m.role === "assistant") return { role: "assistant", content: m.content };
        const own = userText(m, m === lastU);
        const text = m === lastU && context ? `${context}\n\n=== THE USER'S MESSAGE ===\n${own}` : own;
        return { role: "user", content: apiContent(text, (m.refs || []).filter(sendsRaw)) };
      });
      while (msgs[0]?.role === "assistant") msgs.shift();
      if (resuming) msgs.push({ role: "user", content: "Continue exactly where you stopped. Do not repeat what you already wrote." });
      const linkSearch = WANTS_PAGE_LINKS.test(lastU?.label || lastU?.content || "");
      const forced = !!lastU?.web; // the globe: search for this message whatever happens
      // Without the globe the internet is off, unless automatic search is turned on in the settings: then Gemini and Claude get their
      // own search tool with every message and decide for themselves when the web is needed. (Page-link requests use the page's own links.)
      const nativeWeb = isNative() && !searchBroken.has(provider()) && !linkSearch && !webCtx && (forced ? !ownSearch() : autoSearch());
      return { system: systemPrompt() + memNote(false) + leadNote + (forced || nativeWeb ? "" : noWebNote + memWork()), pageBlock: "", messages: msgs, web: nativeWeb, forceWeb: forced, queryHint: nativeWeb ? queryHint : "" };
    }

    // ----- messages in the log -----
    function userMsg(entry, pageAtt) {
      const chips = [];
      if (pageAtt) chips.push(pill({ label: pageAtt.label, image: pageAtt.image, ico: "page", tip: pageAtt.url }));
      for (const r of entry.refs || []) {
        const skipped = r.pageSource && entry.pageSkipped;
        const el = pill(skipped ? { ...refMeta(r), tip: "Left out of this message: it doesn't look like it's about this page" } : refMeta(r), null, skipped ? "dia-skipped" : "");
        if (r.pageSource) pagePills.set(entry, el);
        chips.push(el);
      }
      const imgs = (entry.refs || []).filter((r) => r.kind === "image" && r.dataUrl).map((r) => h("img", { className: "dia-sentimg", src: r.dataUrl, title: r.label }));
      const bubble = h("div", { className: "dia-ubub", textContent: entry.label || entry.content });
      const block = h("div", { className: "dia-msg dia-ug" },
        ...(imgs.length ? [h("div", { className: "dia-sent" }, ...imgs)] : []),
        ...(chips.length ? [h("div", { className: "dia-sent" }, ...chips)] : []),
        bubble,
        h("div", { className: "dia-ug-tools" }, h("button", { className: "dia-icon", title: "Edit message", onclick: () => editMsg(block, entry) }, icon("edit"))));
      return block;
    }
    // edit a message you sent: everything after it is dropped and the answer is regenerated
    function editMsg(block, entry) {
      if (busy || block.querySelector(".dia-edit")) return;
      const bubble = block.querySelector(".dia-ubub");
      const ta = h("textarea", { value: entry.label || entry.content, rows: 3 });
      const done = () => { editor.remove(); bubble.hidden = false; };
      const save = () => {
        const v = ta.value.trim();
        if (!v) return;
        const i = convo.indexOf(entry);
        if (i < 0) return done();
        convo.length = i + 1; // drop the old answer and everything after
        entry.content = v; entry.label = v;
        bubble.textContent = v;
        while (block.nextSibling) block.nextSibling.remove();
        done();
        generate();
      };
      ta.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
        if (e.key === "Escape") { e.stopPropagation(); done(); }
      });
      const editor = h("div", { className: "dia-edit" }, ta,
        h("div", { className: "dia-edit-row" },
          h("button", { className: "dia-btn", textContent: "Cancel", onclick: done }),
          h("button", { className: "dia-btn dia-primary", textContent: "Save & resend", onclick: save })));
      bubble.hidden = true;
      bubble.after(editor);
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }

    const blockEntry = new WeakMap(); // answer block -> its message in `convo`
    const citesOf = (m) => (m?.numbered ? m.sources : null); // numbered sources behind [1], [2]… citations
    // "Searched “…”" plus a chip per source (numbered when the answer cites them as [n])
    function sourcesRow(m) {
      const src = m?.sources || [], qs = m?.queries || [];
      if (!src.length && !qs.length) return null;
      const row = h("div", { className: "dia-sources" });
      if (qs.length) row.append(h("span", { className: "dia-searched" }, icon("search"), `Searched “${qs[0]}”` + (qs.length > 1 ? ` +${qs.length - 1}` : "")));
      src.slice(0, 6).forEach((s, i) => {
        const host = hostOf(s.url);
        const redirect = /vertexaisearch|googleusercontent/.test(host); // Gemini links go through Google; its title is the real domain
        const label = redirect ? s.title || host : host || s.title;
        const fav = redirect ? (/^[\w.-]+\.[a-z]{2,}$/i.test(s.title || "") ? "page-icon:https://" + s.title : "") : "page-icon:" + s.url;
        row.append(citeHover(h("a", { className: "dia-src", href: "#", style: `animation-delay: ${60 + i * 45}ms`, onclick: (e) => { e.preventDefault(); hideCite(true); openLink(s.url); } },
          ...(m.numbered ? [h("b", { textContent: String(i + 1) })] : []),
          ...(fav ? [h("img", { className: "dia-fav", src: fav, onerror: (e) => e.target.remove() })] : []),
          h("span", { textContent: label })), s));
      });
      if (src.length > 6) row.append(h("span", { className: "dia-searched", textContent: `+${src.length - 6}` }));
      return row;
    }
    const previewLine = (r) => String(r.snippet || r.desc || (r.failed ? "" : r.text) || "").replace(/\s+/g, " ").trim().slice(0, 170);
    const seekFn = () => (page?.youtube && ytId(page.url) === ytId(srcUrl() || "") ? (s) => seekVideo(src.linkedBrowser, s) : null);
    function actionsRow(block, partial) {
      const mini = (ico, label, fn) => h("button", { className: "dia-mini", title: label, onclick: fn }, icon(ico), label);
      const row = h("div", { className: "dia-actions" });
      row.append(copyBtn(() => blockEntry.get(block)?.content || ""));
      row.append(mini("edit", "Edit", () => editAnswer(block)));
      if (partial) row.append(mini("play", "Resume", () => resume(block)));
      row.append(mini("refresh", "Regenerate", regenerate));
      // a reply, a draft or a rewrite goes straight into the box you're writing in. It's only typed there: sending it stays up to you.
      if (blockEntry.get(block)?.writing && srcUrl()) {
        const b = mini("insert", "Insert", async () => {
          const ok = await insertText(plainOf(sansChanges(blockEntry.get(block)?.content)));
          flashNote(ok ? "Put it in the box on the page. Check it before you send it." : "Click into the box on the page where it should go, then press Insert again.");
        });
        b.title = "Insert this where you were typing on the page";
        row.append(b);
      }
      return row;
    }
    function insertText(text) {
      return new Promise((resolve) => {
        if (!mm || !text) { resolve(false); return; }
        const done = (m) => { clearTimeout(timer); mm.removeMessageListener("dia-sidebar:inserted", done); resolve(!!m?.data?.ok); };
        const timer = setTimeout(done, 1500);
        mm.addMessageListener("dia-sidebar:inserted", done);
        mm.sendAsyncMessage("dia-sidebar:insert", { text });
      });
    }
    // ----- the event on this page, in your calendar app -----
    // A calendar file made from the site's own data and opened with whatever app you use for those. The app asks before it adds anything.
    async function addToCalendar(text) {
      const ev = eventOf(text || (peeked?.key === srcKey() ? peeked.text : (await getPageText(src.linkedBrowser).catch(() => null))?.text));
      if (!ev) { flashNote("Couldn't find this event's date on the page."); return null; }
      try {
        const path = PathUtils.join(PathUtils.tempDir, `event-${Date.now()}.ics`), f = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
        await IOUtils.writeUTF8(path, eventIcs(ev, srcUrl()));
        f.initWithPath(path);
        f.launch();
        setTimeout(() => IOUtils.remove(path, { ignoreAbsent: true }).catch(() => {}), 120000);
        flashNote("Opened in your calendar app. Check it there, then add it.");
        return ev;
      } catch (e) { console.warn("[dia-sidebar] couldn't open the calendar file", e); flashNote("Couldn't open your calendar app."); return null; }
    }
    // ----- "Compare with my other tabs" -----
    function similarTabs(it) {
      const re = SAME_KIND[it?.kind];
      if (!re) return [];
      const mine = new Set(ltokens(it.name)), here = (srcUrl() || "").split(/[?#]/)[0];
      return webTabs().filter((t) => wsOf(t) === wsOf(src) && re.test(tabUrl(t)) && tabUrl(t).split(/[?#]/)[0] !== here)
        .filter((t) => it.kind === "album" || ltokens(t.label).some((w) => w.length > 3 && mine.has(w))).slice(0, 4); // two products only when their names share a word ("headphones")
    }
    function compareSimilar(it) {
      const tabs = similarTabs(it);
      if (!tabs.length) { flashNote("Those tabs are closed now."); return; }
      tabs.forEach((t) => addTab(t));
      submit({ text: it.kind === "album" ? "Compare this album with the ones in my other tabs: how they're rated and how they differ." : "Compare this product with the ones in my other tabs. Which is better for whom?" });
    }
    // Apple's own server is on this Mac but its terms haven't been accepted. That has to be done by hand, once, in Terminal.
    function fmSetup(onReady) {
      const said = h("span", { className: "dia-note" });
      const check = h("button", { className: "dia-btn", textContent: "Check again", onclick: async () => {
        check.disabled = true; said.textContent = "Checking…";
        const s = await fmState(true);
        check.disabled = false;
        if (s !== "ready") { said.textContent = "Not yet: Apple's terms still aren't accepted."; return; }
        afmOkAt = 0; said.textContent = "Ready.";
        onReady?.();
      } });
      return h("div", { className: "dia-cmd" },
        h("div", { className: "dia-cmd-line" }, h("code", { textContent: "sudo fm license" }), copyBtn(() => "sudo fm license")),
        h("div", { className: "dia-cmd-row" },
          h("button", { className: "dia-btn", textContent: "Open Terminal", onclick: () => runTool("/usr/bin/open", ["-a", "Terminal"]).catch(() => {}) }), check, said));
    }
    const fmTermsNote = () => h("div", { className: "dia-note dia-fmterms" },
      h("div", { textContent: "Apple Intelligence is built into your version of macOS, but Apple asks you to accept its terms once before other apps can use it. Run this in Terminal (it asks for your Mac's password), read the terms, and agree if you're happy with them:" }),
      fmSetup(() => { if (!busy) regenerate(); }));
    // edit an answer in place: your edit becomes what the model sees on the next turn
    function editAnswer(block) {
      const entry = blockEntry.get(block);
      if (busy || !entry || block.querySelector(".dia-edit")) return;
      const answerEl = block.querySelector(".dia-answer");
      const ta = h("textarea", { value: entry.content, rows: 8 });
      const actions = block.querySelector(".dia-actions");
      const done = () => { editor.remove(); answerEl.hidden = false; if (actions) actions.hidden = false; };
      const save = () => {
        const v = ta.value.trim();
        if (!v) return;
        entry.content = v; entry.partial = false;
        const { text } = extractActions(v);
        renderMd(answerEl, text, seekFn(), Infinity, citesOf(entry));
        block.querySelector(".dia-mini[title=Resume]")?.remove();
        done();
        saveChat();
      };
      ta.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); done(); } });
      const editor = h("div", { className: "dia-edit" }, ta, h("div", { className: "dia-edit-row" },
        h("button", { className: "dia-btn", textContent: "Cancel", onclick: done }),
        h("button", { className: "dia-btn dia-primary", textContent: "Save", onclick: save })));
      answerEl.hidden = true;
      if (actions) actions.hidden = true;
      answerEl.after(editor);
      ta.focus();
    }

    // a proposal from "@Tabs": nothing happens until you press Apply
    function actionCard(actions) {
      const lines = [], runs = [];
      const byId = (id) => tabSnap[Number(id) - 1];
      for (const a of actions) {
        if (a.type === "close") {
          const ts = (a.ids || []).map(byId).filter((t) => t && !t.pinned && t !== src);
          if (ts.length) { lines.push(`Close ${ts.length} tab${ts.length > 1 ? "s" : ""}: ${ts.slice(0, 4).map((t) => t.label).join(", ")}${ts.length > 4 ? "…" : ""}`); runs.push(() => ts.forEach((t) => gBrowser.removeTab(t))); }
        } else if (a.type === "group") {
          const ts = (a.ids || []).map(byId).filter(Boolean);
          if (ts.length) { lines.push(`Group ${ts.length} tab${ts.length > 1 ? "s" : ""} as “${String(a.name || "Group").slice(0, 40)}”: ${ts.slice(0, 6).map((t) => shortName(t.label, 40)).join(", ")}${ts.length > 6 ? "…" : ""}`); runs.push(() => { const on = ts.filter((t) => t.isConnected); if (on.length) gBrowser.addTabGroup(on, { label: String(a.name || "Group").slice(0, 40), insertBefore: on[0] }); }); } // (Zen needs to be told where the group goes)
        } else if (a.type === "open") {
          const us = (a.urls || []).filter((u) => /^https?:\/\//.test(u)).slice(0, 10);
          if (us.length) { lines.push(`Open ${us.length} link${us.length > 1 ? "s" : ""}: ${us.slice(0, 3).map(hostOf).join(", ")}${us.length > 3 ? "…" : ""}`); runs.push(() => us.forEach(openLink)); }
        } else if (a.type === "switch") {
          const t = byId(a.id);
          if (t) { lines.push(`Switch to “${t.label}”`); runs.push(() => { gBrowser.selectedTab = t; }); }
        }
      }
      if (!runs.length) return null;
      const apply = h("button", { className: "dia-btn dia-primary", textContent: "Apply", onclick: () => {
        apply.disabled = true;
        let ok = true;
        for (const r of runs) { try { r(); } catch (e) { ok = false; console.warn("[dia-sidebar] tab action failed", e); } }
        apply.textContent = ok ? "Done" : "Some actions failed";
      } });
      return h("div", { className: "dia-act" }, h("ul", {}, ...lines.map((l) => h("li", { textContent: l }))), h("div", { className: "dia-act-row" }, apply));
    }

    // ----- queued messages (typed while an answer is still streaming) -----
    function renderQueue() {
      logEl?.querySelectorAll(".dia-queued").forEach((n) => n.remove());
      for (const q of queue) {
        logEl.append(h("div", { className: "dia-queued" },
          h("span", { textContent: q.label }),
          h("button", { className: "dia-mini", textContent: "Edit", title: "Pull this back into the message box", onclick: () => {
            queue = queue.filter((x) => x !== q); renderQueue();
            refs = [...q.refs.filter((r) => !(r.pageSource && refs.some((x) => x.pageSource))), ...refs]; skill = q.skill || null; formats = q.formats; manage = q.manage;
            input.value = q.raw || ""; autosize(); renderPills(); focusInput();
          } }),
          h("button", { className: "dia-mini", textContent: "Send now", title: "Stop the current answer and send this now", onclick: () => { queue = [q, ...queue.filter((x) => x !== q)]; renderQueue(); stop(true); } }),
          h("button", { className: "dia-mini", title: "Remove", onclick: () => { queue = queue.filter((x) => x !== q); renderQueue(); } }, icon("close"))));
      }
      fitRoom(); // queued messages sit inside the room kept for the answer, so they're in view
    }
    function drainQueue() {
      if (busy || closed || !queue.length) return;
      const next = queue.shift();
      renderQueue();
      dispatch(next);
    }

    // ----- generation -----
    async function generate(opts = {}) {
      ctrl?.abort();
      ctrl = new AbortController();
      const signal = ctrl.signal;
      const my = ++gen;
      memFacts = memPages = ""; memSent = []; memFound = []; memJustSaved = null; // nothing from the last answer's memory carries over
      stopped = false; generating = true;
      setBusy(true);
      const prior = opts.resume ? convo.at(-1) : null; // the partial assistant message being continued
      const block = opts.block || h("div", { className: "dia-msg dia-ai" });
      block.classList.add("dia-streaming");
      block.classList.remove("dia-pending");
      block.querySelector(".dia-actions")?.remove();
      block.querySelector(".dia-sources")?.remove();
      if (opts.resume) { // a continued answer is shown as one piece again
        block.querySelectorAll(".dia-flow").forEach((n) => n.remove());
        [...block.querySelectorAll(".dia-answer")].slice(1).forEach((n) => n.remove());
        block._flow = null;
      }
      let answerEl = block.querySelector(".dia-answer");
      if (!answerEl) { answerEl = h("div", { className: "dia-answer" }); block.append(answerEl); }
      answerEl.classList.remove("dia-seg-done");
      let flow = block._flow || (block._flow = makeFlow(block, answerEl));
      let segStart = 0, lead = ""; // the text so far is split into pieces around each research pill; `lead` is the sentence said before researching
      flow.wait(); // from the first moment something is alive on screen
      if (!block.isConnected) appendTurn(block);
      renderQueue();
      let acc = prior ? prior.content : "";
      let failed = false, thinkEl = null, thinkBody = null, thinkAcc = "", thinkT0 = 0, answerStarted = false, paintTimer = null;
      let webCtx = prior?.webText ? { text: prior.webText } : null, searchInfo = null; // fallback web search (models without a built-in tool)
      let cites = citesOf(prior);
      const qset = new Set(), srcMap = new Map();
      const seek = isVid() ? seekFn() : null;
      const wantTs = /\btimestamp|\bmoment|\bchapter|time ?code|mm:ss|\bjump to\b/i.test([...convo].reverse().find((m) => m.role === "user")?.content || "");
      const clean = (t) => (page?.youtube && seek ? scrubStamps(wantTs ? snapToChapters(t, page.chapters) : t, page.seconds, wantTs) : t);
      // [L3] -> a real link; the model's [[suggest-web]] flag (or the start of it, mid-stream) is never shown
      const view = (t) => expandLinkRefs(String(t).replace(WEB_MARK, "").replace(/\n?\s*\[\[[a-z-]{0,12}\]?$/i, ""), page?.links);
      let flaggedWeb = false;
      const onThink = (d) => {
        thinkAcc += d;
        if (!thinkEl) {
          thinkT0 = Date.now();
          thinkBody = h("div", { className: "dia-think-body" });
          thinkEl = smoothDetails(h("details", { className: "dia-think dia-live", open: true }, h("summary", {}, icon("chev"), h("span", { textContent: "Thinking…" })), thinkBody));
          block.insertBefore(thinkEl, answerEl);
        }
        flow.dropQuiet();
        thinkBody.textContent = thinkAcc;
        thinkBody.scrollTop = thinkBody.scrollHeight;
      };
      const endThink = () => {
        if (!thinkEl || !thinkEl.classList.contains("dia-live")) return;
        thinkEl.classList.remove("dia-live");
        setDetails(thinkEl, false);
        thinkEl.querySelector("summary span").textContent = `Thought for ${Math.max(1, Math.round((Date.now() - thinkT0) / 1000))}s`;
      };
      // Text appears as it arrives, a few words at a time, each new slice easing in. A slice never ends inside a word or
      // inside **bold**, `code`, a [link](…) or a [L3] label, so nothing flashes half-formed, and a timer makes sure
      // the last words show up even when the stream pauses.
      let shown = acc.length, lastPaint = 0;
      let fades = []; // the slices still easing in, in the rendered text's own offsets: { from, to, t }
      // the activity pill settles into its one-line summary as the answer starts; the answer glides up into place instead of jumping
      const settle = () => { if (answerStarted) return; answerStarted = true; glide(answerEl, () => { endThink(); flow.end("done"); }); };
      const paint = (end = acc.length) => {
        if (end <= shown) return;
        settle();
        const before = view(acc.slice(segStart, shown)).length, text = view(acc.slice(segStart, end));
        const now = performance.now();
        fades = fades.filter((f) => now - f.t < CHUNK_MS && f.to <= before);
        if (text.length > before) fades.push({ from: before, to: text.length, t: now });
        renderMd(answerEl, text, seek, fades, cites);
        shown = end;
        lastPaint = Date.now();
      };
      const revealEnd = (force) => {
        let end = acc.length;
        if (!force && !/\s$/.test(acc)) end = acc.search(/\S*$/); // only whole words
        const ls = acc.lastIndexOf("\n", end - 1) + 1, cur = acc.slice(ls, end);
        let cut = -1;
        const lim = (i) => { if (i >= 0 && (cut < 0 || i < cut)) cut = i; };
        if ((cur.match(/`/g) || []).length % 2) lim(cur.lastIndexOf("`"));
        if ((cur.match(/\*\*/g) || []).length % 2) lim(cur.lastIndexOf("**"));
        if ((cur.match(/~~/g) || []).length % 2) lim(cur.lastIndexOf("~~"));
        const ob = cur.lastIndexOf("[");
        if (ob >= 0 && cur.indexOf("]", ob) < 0) lim(ob);
        const lk = cur.search(/\[[^\[\]]*\]\([^)\s]*$/);
        if (lk >= 0) lim(lk);
        if (cut >= 0) end = ls + cut;
        return end > shown ? end : -1;
      };
      const flush = () => {
        paintTimer = null;
        let e = revealEnd(false);
        if (e < 0 && Date.now() - lastPaint > 2500) e = revealEnd(true); // never sit on text for long
        if (e > 0) paint(e);
      };
      const schedule = () => { if (!paintTimer) paintTimer = setTimeout(flush, Math.max(0, 110 - (Date.now() - lastPaint))); };
      // The assistant has said something and is about to look further (a search, a link): park the text where it is, give
      // the research its own pill below it, and let the rest of the answer continue underneath, like a chat would.
      const newPhase = () => {
        clearTimeout(paintTimer); paintTimer = null;
        if (acc.length > shown) paint();
        if (!answerStarted) return; // nothing said yet: the pill simply goes at the top
        const seg = view(clean(acc.slice(segStart)));
        renderMd(answerEl, seg, seek, Infinity, cites);
        answerEl.classList.add("dia-seg-done");
        acc = acc.slice(0, segStart) + seg + "\n\n";
        segStart = shown = acc.length;
        flow = makeFlow(block, null, true);
        block._flow = flow;
        answerEl = h("div", { className: "dia-answer" });
        block.append(answerEl);
        answerStarted = false;
        fades = [];
      };
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      // a sentence that is already known is revealed a couple of words at a time, as if it were being typed
      const typeOut = async (text) => {
        const words = text.match(/\S+\s*/g) || [text];
        for (let i = 0; i < words.length; i += 2) {
          if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
          acc += words.slice(i, i + 2).join("");
          schedule();
          await sleep(55);
        }
        await sleep(160);
      };
      const finalRender = (text) => {
        const { text: body, actions } = extractActions(text);
        renderMd(answerEl, body, seek, Infinity, cites); // final solid pass, no fade boundary
        block.querySelector(".dia-act")?.remove();
        if (actions) { const card = actionCard(actions); if (card) block.append(card); }
      };
      if (prior) renderMd(answerEl, view(acc), seek, Infinity, cites);
      const askedNow = [...convo].reverse().find((m) => m.role === "user");
      if (!prior && askedNow?.pageSkipped && !block.querySelector(".dia-pagenote")) {
        block.insertBefore(h("div", { className: "dia-note dia-pagenote" },
          h("span", { textContent: "Answered without the page, since this doesn't look like it's about it. " }),
          h("button", { className: "dia-linkbtn", textContent: "Use the page", title: "Answer this again with the page included", onclick: () => {
            if (busy) return;
            askedNow.pageSkipped = false; askedNow.pageWhy = "";
            pagePills.get(askedNow)?.classList.remove("dia-skipped");
            regenerate();
          } })), answerEl);
      }
      try {
        if (provider() === "apple") {
          let st = null;
          const r = await ensureAfm(() => { st = flow.begin("Starting Apple Intelligence", { kind: "misc", done: "Started Apple Intelligence" }); });
          if (r === "started") st?.done(); else st?.drop();
          if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
          if (r === "terms") { block.querySelector(".dia-fmterms")?.remove(); block.insertBefore(fmTermsNote(), answerEl); throw Object.assign(new Error("Apple's terms aren't accepted yet"), { setup: true }); } // nothing to send it to yet
          if (r === "missing") block.insertBefore(h("div", { className: "dia-note", textContent: "Apple Intelligence couldn't be started. On macOS 27 it's built in: run “sudo fm license” in Terminal once. On macOS 26, install AFM Server from github.com/Techopolis/afm-server/releases." }), answerEl);
          if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
        }
        if (!llmReady()) {
          flow.dropQuiet();
          acc = extractive(page?.text || "") || "Couldn't find enough text on this page to summarize.";
          renderMd(answerEl, acc, seek);
          answerEl.append(h("div", { className: "dia-note", textContent: "Offline summary. This model needs an API key: open the model menu at the top of the sidebar and edit it." }));
        } else {
          const lastU = [...convo].reverse().find((m) => m.role === "user");
          // Search from the browser (for models without a built-in tool, or when that tool was rejected):
          // the model writes a query, we search, read the top pages and hand them back as numbered sources.
          // questions that are plainly about the page itself never need a search, so skip the extra routing call
          const askText = lastU?.label || lastU?.content || "";
          const canWeb = !!lastU?.web; // the globe is on for this message
          const firstU = convo.find((m) => m.role === "user");
          const searchPage = (lastU === firstU && lastU?.pageContext === false) || lastU?.pageSkipped ? null : page;
          const sameUrl = (a, b) => a.replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase() === b.replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase();
          // Pages change while you use them (a game board, a form, a live score), so a follow-up re-reads the tab first instead of
          // answering from what it looked like at the first message.
          if (!prior && page && !page.none && !page.youtube && !page.pdf && lastU !== firstU && !lastU?.pageSkipped && (lastU?.refs || []).some((r) => r.pageSource) && page.url && srcUrl() && sameUrl(srcUrl(), page.url)) {
            const rs = flow.begin("Reading the page again", { kind: "read", ico: "clip", done: "Read the page again" });
            try {
              const fresh = await getPageText(src.linkedBrowser);
              if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
              if (fresh?.text) {
                page.text = fresh.text.slice(0, PAGE_MAX);
                page.ctx = {};
                logPageRead({ ...page }, "follow-up");
                if (fresh.links) page.links = fresh.links;
                for (const r of [...(lastU.refs || []), ...refs]) if (r.pageSource) r.text = page.text;
              }
              rs.done();
            } catch (e) { if (signal.aborted) throw e; rs.drop(); }
          }
          const rawIntent = linkIntent(askText);
          // without the globe, only links that are on the page that is already loaded may be opened
          const offPage = canWeb ? [] : rawIntent.urls.filter((u) => !(searchPage?.links || []).some((l) => sameUrl(l.url, u)));
          const intent = canWeb ? rawIntent : { ...rawIntent, urls: rawIntent.urls.filter((u) => !offPage.includes(u)) };
          intent.wants = !!(intent.textWants || intent.urls.length);
          if (offPage.length) block.insertBefore(h("div", { className: "dia-note", textContent: "That address isn't a link on this page, so I haven't opened it. Press the globe if you'd like me to go online." }), answerEl);
          // High and Max read most of a page's links, not just two or three: when the request is about the links in general ("what do
          // these links say", "read the sources"), or it asks about a page that is mostly links (a front page, a roundup)
          const kind = pageKind(searchPage), puzzle = kind === "puzzle", writing = isWriting(lastU), noCheck = writing || isExplaining(lastU);
          // Pages where an ordinary question is answered from the page itself, and its links (menus, other products, other emails, the
          // puzzle's own articles) don't help: no extra model call to look through them. Links are still opened when you ask for them.
          const fromPage = puzzle || writing || ["mail", "video", "pdf", "recipe", "product", "job", "album", "terms", "pr", "gdoc", "gsheet"].includes(kind);
          const onApple = provider() === "apple", pageOn = !!(page && !page.none && searchPage && (lastU === firstU || (lastU?.refs || []).some((r) => r.pageSource)));
          // An NYT game: answers and checks come from the NYT's own puzzle data, written in code (direct), and a hint is one safe fact
          // from it for the model to put into words. Without that data, a puzzle answer with the globe off would only be a guess.
          let preface = "", verdict = null; // comparing: the table shown above the answer, and the request for the verdict under it
          let direct = "", handled = false; // handled: this answer is already written (a translation in parts, a tab proposal)
          puzzleFacts = tableNote = compareNote = ""; webDown = false;
          // "Add this to my calendar" on an event's page
          if (!prior && kind === "event" && /\b(?:add|put|save)\b.{0,30}\bcalendar\b/i.test(askText)) {
            const ev = await addToCalendar(page.text);
            direct = ev ? `I've opened **${ev.name}** in your calendar app${dataLine(page.text, "Starts") ? ` (${dataLine(page.text, "Starts")}${ev.where ? ", " + shortName(ev.where, 60) : ""})` : ""}. Check it there and add it if it looks right.` : "I couldn't open this event in a calendar app.";
          }
          // "@Tabs" on the on-device model: it says which tabs belong together, and code writes the proposal
          if (!prior && lastU?.manage && onApple) {
            const ts = flow.begin("Looking through your tabs", { kind: "plan", dots: true, done: `Looked through ${tabSnap.length} tabs` });
            const r = await tidyTabs(lastU.content, signal);
            ts.done();
            direct = r.say;
            if (r.actions.length) direct += "\n\n```tabs\n" + JSON.stringify({ actions: r.actions }) + "\n```";
          }
          // Translating and proofreading on the on-device model: in parts, in order, as they're written
          const job = onApple && !lastU?.manage ? partsJob(lastU, pageOn ? page : null, convo, translating) : null;
          if (job?.over) direct = job.kind === "translate" ? "That was all of it: the whole text is translated." : "That was all of it: the whole text is checked.";
          else if (job) {
            const proof = job.kind === "proofread", listOnly = proof && job.page; // (a whole document: only its mistakes, not the document over again)
            const parts = job.text.length <= 1900 ? [job.text] : splitForReading(job.text, 1900), most = [6, 12, 20, 40][effort() - 1], what = job.page ? "the page" : "it";
            const from = (job.more || prior) && job.store.partly?.kind === job.kind && job.store.partly.lang === job.lang ? job.store.partly.next : 0, todo = parts.slice(from, from + most), changes = [];
            const ts = flow.begin(proof ? `Proofreading ${what}` : `Translating ${what} into ${job.lang}`, { kind: "refine", done: proof ? "Proofread it" : job.page ? `Translated the page into ${job.lang}` : "Translated it" });
            handled = true;
            translating = { ...job, of: lastU };
            if (acc && !/\n\s*$/.test(acc)) acc += "\n\n";
            for (const [i, part] of todo.entries()) {
              if (listOnly && todo.length > 1) ts.set(`Proofreading the page (${i + 1}/${todo.length})`);
              let out = "", seen = false;
              const at = acc.length, req = { system: proof ? PROOF_SYSTEM : translateSystem(job.lang), pageBlock: "", messages: [{ role: "user", content: part }], web: false, quick: true };
              try {
                for await (const ev of streamLLM(req, signal)) {
                  if (ev.t !== "text") continue;
                  out += ev.d;
                  if (out.length > Math.max(1200, part.length * 3)) break;
                  if (!listOnly && (seen ||= out.length > 160)) { acc = acc.slice(0, at) + out.trimStart(); schedule(); } // (a refusal is short: it's looked at before anything is shown)
                }
                if (!out.trim()) out = await askOnce(req.system, part, signal, true, Math.max(1200, part.length * 3));
              } catch (e) { if (signal.aborted) throw e; if (e instanceof TypeError) { afmOkAt = 0; if (!i || !/^(?:ok|started)$/.test(await ensureAfm())) throw e; } } // (the model server has gone: the parts done so far stay, and "carry on" picks up from there)
              out = out.trim();
              const ok = out && !isRefusal(out);
              if (proof && ok) changes.push(...wordChanges(part, out));
              if (!listOnly) { acc = acc.slice(0, at) + (ok ? out : `*(This part couldn't be ${proof ? "checked" : "translated"}, so here it is as it was.)*\n\n${part}`) + "\n\n"; schedule(); }
              job.store.partly = { kind: job.kind, lang: job.lang, next: from + i + 1, of: parts.length };
            }
            ts.done();
            if (proof) {
              const real = changes.filter(([a, b]) => !listOnly || (a.split(" ").length <= 8 && b.split(" ").length <= 10)), line = ([a, b]) => `- ${a ? "“" + a + "”" : "(nothing)"} → ${b ? "“" + b + "”" : "(left out)"}`;
              acc += real.length ? `${listOnly ? `I found ${real.length} thing${real.length === 1 ? "" : "s"} to correct:` : "**Changes**"}\n\n${real.slice(0, 40).map(line).join("\n")}${real.length > 40 ? `\n- and ${real.length - 40} more` : ""}\n\n` : "I didn't find anything to correct.\n\n";
              schedule();
            }
            if (from + todo.length < parts.length) acc += `---\n\nThat's the first ${Math.round(((from + todo.length) / parts.length) * 100)}%${job.page ? " of the page" : ""}. Say “carry on” for the next part.`;
          }
          if (puzzle && !prior && !writing && whichGame(searchPage)?.id) {
            const askAll = [...new Set([lastU?.label, lastU?.content].filter(Boolean))].join(" ");
            const want = gameAsk(askAll);
            if (want.mode) {
              const st = flow.begin("Checking the NYT's puzzle data", { kind: "read", done: "Read the NYT's puzzle data" });
              const d = await nytPuzzle(searchPage, signal);
              if (d) st.done(); else st.drop();
              if (d && want.mode === "answer") direct = gameAnswer(d, want, askAll);
              if (d && want.mode === "check") direct = gameCheck(d, want, askAll);
              if (d && direct && want.mode === "answer") toldAnswers = direct.replace(/\*\*/g, "").replace(/\n+/g, " ").slice(0, 700);
              if (d && want.mode === "hint") {
                const earlier = convo.filter((m) => m.role === "user" && m !== lastU && gameAsk([m.label, m.content].filter(Boolean).join(" ")).mode === "hint" && (!want.ref || (gameAsk(m.content || "").ref?.label === want.ref.label && gameAsk(m.content || "").ref?.dir === want.ref.dir))).length;
                puzzleFacts = gameHint(d, want, earlier, searchPage);
              }
              if (!d && want.mode === "answer" && !canWeb && !(isNative() && autoSearch())) {
                direct = `I couldn't read the NYT's puzzle data just now${/^(?:mini|midi|daily)$/.test(whichGame(searchPage).id) ? " (crosswords need you to be signed in to NYT Games in this browser)" : ""}, and answers I work out myself are often wrong. Press the globe and ask again, and I'll look them up.`;
              }
            } else if (toldAnswers) puzzleFacts = `The answers given earlier came from the NYT's own puzzle data and are certain: ${toldAnswers}`;
          }
          // Memory: "remember…", "forget…" and "what do you remember about me?" are done in code; otherwise what it knows about you goes
          // with the answer, and the pages you spent time on are searched when the question is about something you saw before (or @Memory)
          memFacts = memPages = ""; memSent = []; memFound = []; memJustSaved = null;
          let memHit = false;
          const memCmd = !prior && !direct && !handled && !lastU?.fromSkill && !lastU?.manage ? memCommand(askText) : null;
          if (memCmd) { lastU.memCmd = true; direct = await memDo(memCmd); }
          else if (!direct && !handled && useMemory()) {
            const mem = await memory.read(), sent = memFactsFor(mem, askText, onApple ? 420 : 2400);
            memFacts = sent.text; memSent = sent.list;
            if (!prior && (lastU?.memory || MEM_PAST.test(askText))) {
              const found = memSearch(mem, askText, onApple ? 4 : 8);
              memFound = found.pages;
              if (found.pages.length || lastU?.memory) { // (a question that only sounded like it was about the past, with nothing found: no step to show)
                const st = flow.begin("Searching your memory", { kind: "read", ico: "memory", pill: "Searching your memory" });
                for (const p of found.pages.slice(0, 3)) st.chip({ url: p.url, label: shortName(p.title, 28) || hostOf(p.url) }).done();
                st.done(found.pages.length ? `Found ${found.pages.length} page${found.pages.length === 1 ? "" : "s"} in your memory` : "Nothing in your memory matched");
                memPages = memPagesBlock(found, onApple ? 110 : 260);
                memHit = found.pages.length > 0;
              }
            }
          } else if (!prior && lastU?.memory && !memoryOn()) block.insertBefore(h("div", { className: "dia-note" }, h("span", { textContent: "Memory is off, so there was nothing to search. " }), h("button", { className: "dia-linkbtn", textContent: "Turn it on", onclick: () => openMemory() })), answerEl);
          const wideLinks = !fromPage && effort() >= 3 && !rawIntent.urls.length && !rawIntent.ord.length && !!searchPage?.links?.length &&
            (intent.textWants || (isLinkHub(searchPage) && (ABOUT_PAGE.test(askText) || /\b(?:what'?s|anything|stories|articles|posts|headlines|news)\b/i.test(askText))));
          if (wideLinks) intent.wants = intent.textWants = true;
          const linkSearch = intent.wants;
          // (on a puzzle without the globe, the page's links are only opened when you ask for them outright)
          const skipRouter = !linkSearch && !canWeb && (fromPage || askText.trim().length < 6 || ABOUT_PAGE.test(askText));
          // "Research this album" with the web on: several searches at once (the reviews, the scores, the story behind it), then one page
          // per publication, so the answer weighs Pitchfork against the others instead of resting on whatever one search turned up.
          const album = !prior && canWeb && !direct && !handled && RESEARCH_ASK.test(askText) ? albumOf(searchPage) : null;
          const researchAlbum = async () => {
            const who = `${album.artist} ${album.album}`.trim(), cap = onApple ? 900 : 4500, n = onApple ? 5 : 8;
            const s1 = flow.begin(`Looking for what's been written about “${album.album}”`, { kind: "search", ico: "globe", pill: "Searching the web", done: `Searched for “${album.album}” in four ways` });
            const found = await albumSearch(album, signal).catch((e) => { if (signal.aborted) throw e; return { results: [], failed: e.message }; });
            const results = found.results.filter((r) => hostOf(r.url) !== hostOf(searchPage.url)); // the page you're on is already here
            if (found.failed) { // the search engines didn't answer: say so once, and answer from the page instead of trying the same thing again
              s1.drop(); webDown = true;
              block.insertBefore(h("div", { className: "dia-note", textContent: "Couldn't search the web: " + found.failed }), answerEl);
              return true;
            }
            if (results.length < 2) { s1.drop(); return false; }
            s1.done();
            const s2 = flow.begin("Reading the reviews", { kind: "read", ico: "globe", pill: "Reading the reviews" });
            const chips = results.slice(0, n).map((r) => s2.chip({ url: r.url, label: hostOf(r.url) || r.title }));
            await readSources(results, signal, cap, `${who} album review score rating critics recorded produced influences`, chips, { first: n, keep: 40000 });
            const used = results.filter((r) => r.evidence).slice(0, n);
            if (!used.length) { s2.drop(); return false; }
            let report = "";
            if (onApple && REPORT_ASK.test(askText)) { s2.set(`Comparing ${used.length} sources`); report = await albumReport(album, used, searchPage, signal).catch((e) => { if (signal.aborted) throw e; console.warn("[dia-sidebar] album report", e); return ""; }); }
            if (onApple && !report && effort() >= 2) await noteSources(used, `What this says about the album ${who}: the verdict and score, what it sounds like, what's good or bad about it, and how it was made`, signal, s2);
            s2.done(`Read ${used.length} sources`);
            const found4 = webBlock(`reviews and background of ${who}`, used, cap);
            webCtx = { bare: found4, text: found4 + "\n\nSay what critics agree on and where they differ, naming the publication for each view, then what is known about how the album was made. Give each score with its own scale and never average or convert them." , sources: sourceTexts(used), many: onApple, album: true };
            searchInfo = { query: found.queries.slice(0, 2).join(" · "), sources: used.map((r) => ({ title: r.title, url: r.url, snippet: previewLine(r) })) };
            cites = searchInfo.sources;
            if (report) { direct = report; webCtx.full = used.map((r, i) => `From ${pressName(r.url)} (${r.title}):\n${(r.whole || r.evidence || r.text || "").slice(0, 5000)}`).join("\n\n"); }
            return true;
          };
          const runFallback = async () => {
            if (skipRouter) return;
            const apple = provider() === "apple";
            const cap = apple ? (effort() >= 2 ? 1100 : 780) : 3500;
            const pageLinks = [...(searchPage?.links || []), ...trail.filter((l) => !(searchPage?.links || []).some((x) => sameUrl(x.url, l.url)))];
            // a Notion page is named by its title (they're all on notion.so)
            const nameOf = (l) => (isNotionPage(l.url) ? (l.title || "Notion page").slice(0, 40) : hostOf(l.url) || l.title);
            try {
              let picks = [], query = "", alt = "", say = "";
              // 1) cheap local pass: explicit URLs, "the third source", a link named in the question, keyword overlap
              const budget = linkBudget();
              const local = pageLinks.length || intent.urls.length ? pickLinks(pageLinks, askText, intent, wideLinks ? budget : Math.min(budget, apple ? 3 : 4)) : { picks: [], candidates: [], confident: false };
              // no globe and nothing on the page to follow: nothing to do (no extra model call either)
              if (!canWeb && !(intent.wants && local.picks.length && local.confident) && !local.candidates.length) {
                if (intent.textWants) block.insertBefore(h("div", { className: "dia-note", textContent: "I couldn't find a matching link on this page. Press the globe to let me search the web." }), answerEl);
                return;
              }
              if (wideLinks) { // no need for the model to choose: open most of them, the most relevant first
                picks = widePicks(pageLinks, askText, budget);
                const total = pageLinks.filter((l) => l.kind !== "nav").length;
                say = `Let me read ${picks.length === total ? "all " + total : picks.length + " of the " + total} links on this page.`;
                flow.note(`Chose ${picks.length} of ${total} links on this page`, { kind: "links" });
              } else if (intent.wants && local.picks.length && local.confident) {
                picks = local.picks;
                const why = local.picks[0].why;
                say = picks.length > 1 ? "Let me open those links and see what they say." : why === "url" ? "Let me open that page and see what it says." : "Let me open that link and see what it says.";
                flow.note(why === "url" ? "Using the link you gave" : why === "ordinal" ? "Found the link you meant" : `Matched ${picks.length === 1 ? "a link" : picks.length + " links"} on this page`, { kind: "links" });
              } else {
                // 2) the model chooses from a short candidate list (or decides to search the web, or to do nothing).
                // With the globe on and no ask to follow links, the page's own links aren't offered: a link that merely shares a
                // word with the question (the "Wordle" link on the Wordle page) used to win over the search the user asked for.
                const offer = canWeb && !intent.wants ? [] : local.candidates;
                const step = flow.begin(offer.length ? `Looking through ${pageLinks.length} links on this page` : intent.wants ? "Deciding what to open" : "Deciding whether to look anything up", { kind: "plan", dots: true, done: "Chose what to look at" });
                const route = await planSearch(convo, searchPage, canWeb || intent.wants, signal, offer, canWeb);
                say = route.say;
                if (route.links.length) { picks = route.links; step.done(`Picked ${picks.length} link${picks.length > 1 ? "s" : ""}`); }
                else if (intent.wants && local.picks.length) { picks = local.picks; step.done(`Picked ${picks.length} link${picks.length > 1 ? "s" : ""}`); }
                else if (route.query && canWeb) { query = route.query; alt = route.alt || ""; step.done("Decided to search the web"); } // only with the globe on
                else step.drop();
              }
              // like a chat: say what the page does (or doesn't) tell them, and that you're looking further, BEFORE going off to look
              if (picks.length || query) {
                lead = (say || (picks.length ? "Let me look into that link." : "Let me look that up.")).trim();
                await typeOut(lead);
                newPhase();
              }
              if (picks.length) {
                const step = flow.begin(picks.length === 1 ? `Opening ${nameOf(picks[0])}` : `Opening ${picks.length} linked pages`, { kind: "read", ico: "globe", pill: picks.length === 1 ? "Reading a link" : "Reading links" });
                const chips = picks.map((l) => step.chip({ url: l.url, label: nameOf(l) }));
                // with many pages, each gets its share of the window, so the last ones aren't simply cut off
                const many = picks.length > 4, perLink = many ? (apple ? Math.max(160, Math.floor(4800 / picks.length) - 100) : Math.max(900, Math.floor(30000 / picks.length))) : cap;
                const results = await readLinkPages(picks, signal, { cap: perLink, many, query: askText, chips, step, notes: apple && effort() >= 2 });
                // Notion: a page opened here may list the subpage that has the answer (a project page and its "Hiring plan"). When one of
                // its links clearly matches the request, that one is opened too, up to two more hops, with no extra model call.
                const isRead = (u) => results.some((x) => sameUrl(x.url, u)) || (searchPage?.url && sameUrl(searchPage.url, u));
                for (let hop = 0; hop < 2 && !wideLinks; hop++) {
                  const onward = results.filter((r) => r.links && !r.hopped).flatMap((r) => { r.hopped = true; return r.links.filter((l) => isNotionPage(l.url)).map((l) => ({ ...l, section: r.title })); });
                  const next = rankLinks(onward.filter((l) => !isRead(l.url)), askText).filter((l) => l.s >= 5).slice(0, 2);
                  if (!next.length) break;
                  step.set(next.length === 1 ? `Going on to ${nameOf(next[0])}` : `Going on to ${next.length} more pages`);
                  results.push(...await readLinkPages(next, signal, { cap: perLink, many, query: askText, chips: next.map((l) => step.chip({ url: l.url, label: nameOf(l) })), step, notes: apple && effort() >= 2 }));
                }
                for (const r of results) for (const l of r.links || []) if (isNotionPage(l.url) && !trail.some((x) => sameUrl(x.url, l.url))) trail.push({ ...l, section: r.title });
                trail = trail.slice(-200);
                const ok = results.filter((r) => !r.failed).length;
                step.done(ok === results.length ? (ok === 1 ? `Read ${nameOf(results[0]) || "the page"}` : `Read ${ok} linked pages`) : `Read ${ok} of ${results.length} linked pages`);
                const from = searchPage?.title || "the current page";
                if (ok || !canWeb) {
                  webCtx = { text: webBlock("from " + from, results, perLink, true), sources: sourceTexts(results), many };
                  searchInfo = { query: "Links from " + from, sources: results.map((r) => ({ title: r.title, url: r.url, snippet: previewLine(r) })) };
                  cites = searchInfo.sources;
                } else { // none of the links would open (paywall, sign-in, app-only page) and the globe is on: search instead
                  const c = await composeQuery(convo, searchPage, signal).catch((e) => { if (signal.aborted) throw e; return null; });
                  query = c?.query || fallbackQuery(askText, searchPage);
                  alt = c?.alt || "";
                }
              }
              if (query) {
                const s1 = flow.begin(`Searching the web for “${query}”`, { kind: "search", ico: "globe", pill: "Searching the web", done: `Searched for “${query}”` });
                const found = await smartSearch(query, alt, signal, askText);
                const results = found.results;
                if (found.queries.length > 1) s1.set(`Searching the web for “${found.queries[0]}” and “${found.queries[1]}”`);
                s1.done(found.queries.length > 1 ? `Searched for “${found.queries[0]}” and “${found.queries[1]}”` : undefined);
                const s2 = flow.begin("Reading the top results", { kind: "read", ico: "globe", pill: "Searching the web" });
                const chips = results.slice(0, 3).map((r) => s2.chip({ url: r.url, label: hostOf(r.url) || r.title }));
                await readSources(results, signal, cap, query, chips);
                // do the pages read actually talk about what was asked? if not, read the next results, then try one more wording
                // Google's own answer box goes first as a source: for a quick fact it is often the whole answer
                const box = found.answer ? { title: "Google's answer box", url: `https://www.google.com/search?q=${encodeURIComponent(found.queries[0])}`, snippet: found.answer, evidence: found.answer, text: found.answer, tried: true, answerBox: true } : null;
                if (box) results.unshift(box);
                const thin = (c) => c.union < 0.7 || c.best < 0.5;
                let cov = evidenceCoverage(results, query);
                if (box && evidenceCoverage([box], query).union >= 0.6) cov = { union: 1, best: 1 }; // the box covers it: no need to read more
                if (thin(cov)) {
                  s2.set("Those pages don't cover it, reading more");
                  const more = results.filter((r) => !r.tried).slice(0, 3);
                  if (more.length) await readSources(more, signal, cap, query);
                  cov = evidenceCoverage(results, query);
                  if (thin(cov)) {
                    const q3 = fallbackQuery(askText, searchPage);
                    if (q3 && !found.queries.some((x) => sameQuery(x, q3))) {
                      try {
                        s2.set(`Trying another search: “${q3}”`);
                        const again = await smartSearch(q3, "", signal, askText);
                        const have = new Set(results.map((r) => normUrl(r.url)));
                        const fresh = again.results.filter((r) => !have.has(normUrl(r.url))).slice(0, 3);
                        if (fresh.length) { await readSources(fresh, signal, cap, q3 + " " + query); results.push(...fresh); found.queries.push(q3); }
                      } catch (e) { if (signal.aborted) throw e; }
                    }
                  }
                }
                let used = chooseSources(results, query, askText, apple ? 3 : 5);
                if (box && !used.includes(box)) used = [box, ...used].slice(0, apple ? 3 : 5);
                if (apple && effort() >= 2) await noteSources(used, askText, signal, s2);
                s2.done(`Read ${used.filter((r) => r.evidence).length} results`);
                webCtx = { text: webBlock(found.queries.join('" and "'), used, cap), sources: sourceTexts(used) };
                searchInfo = { query: found.queries.join(" · "), sources: used.map((r) => ({ title: r.title, url: r.url, snippet: previewLine(r) })) };
                cites = searchInfo.sources;
              }
            } catch (e) {
              if (signal.aborted) throw e;
              flow.active?.fail?.();
              webDown = true;
              block.insertBefore(h("div", { className: "dia-note", textContent: "Couldn't search the web: " + e.message }), answerEl);
            }
          };
          // (working out the figures below may settle the answer by itself: then direct is set there)
          const working = !direct && !handled && !prior, question = lastU?.content || pref("prompt", DEFAULT_PROMPT);
          const others = working ? attachedTo(lastU).filter(hasText) : [];
          if (working && !puzzle) {
            // sums and averages from a table on the page or in an attached sheet, done in code
            const before = [...convo].slice(0, convo.lastIndexOf(lastU)).reverse().find((m) => m.role === "user");
            let sums = null;
            if (!writing) for (const t of [pageOn ? page.text : "", ...others.map((r) => r.text)]) if (t && (sums = await tableFacts(askText, t, signal, before?.label || before?.content || ""))) break;
            if (sums) { tableNote = sums.fact; if (onApple && !canWeb && sums.say) direct = sums.say; }
            // a recipe converted or scaled, when that's all that was asked
            if (onApple && pageOn && kind === "recipe" && !direct) direct = recipeDone(question, page.text);
            // products, albums, jobs… side by side: a table from each site's own data comes first, then what to make of it
            if (others.length && COMPARE_ASK.test(askText)) {
              const all = [...(pageOn ? [page] : []), ...others.map((r) => ({ title: r.label, text: r.text }))], cmp = compareTable(all);
              if (cmp && onApple && !canWeb && !direct) direct = pickOne(askText, cmp); // "which one is lightest?"
              if (cmp && !direct) {
                // shown once; after that ("which one is lightest?") the facts are enough
                const again = convo.some((m) => m.role === "assistant" && m.content.includes(cmp.table)) && !/\b(?:compare|comparison|table|side by side)\b/i.test(askText);
                const wins = cmp.best.length ? "\n\n" + cmp.best.map((b) => b.replace(/^([^:]+): /, "**$1:** ")).join(" · ") : "";
                compareNote = cmp.table + (cmp.best.length ? `\n${cmp.best.join(". ")}.` : "");
                if (!again) preface = cmp.table + wins + "\n\n";
                if (!again && onApple && /\bcompare|comparison|\bvs\.?\b|versus|which (?:one |is |of )|better|best\b/i.test(askText)) verdict = { system: VERDICT_SYSTEM + (pref("language", "").trim() ? ` Write in ${pref("language", "").trim()}.` : ""), pageBlock: "", web: false,
                  messages: [{ role: "user", content: `The table:\n${cmp.table}\n\n${cmp.best.length ? "Worked out exactly: " + cmp.best.join(". ") + ".\n\n" : ""}${all.slice(0, 5).map((p, i) => `From the page about ${cmp.names[i] || p.title}:\n${fitPage(bodyText(p.text), Math.floor(4200 / Math.min(5, all.length)), "reviews reviewers say good bad comfortable sound quality best weak strong")}`).join("\n\n")}\n\nThe user asks: ${question.slice(0, 300)}` }],
                  evidence: { base: all.map((p) => p.text).join("\n"), sources: [] } };
              }
            }
          }
          // the globe (web + links) or, without it, the links on the loaded page; the built-in search tool of Gemini/Claude only ever runs with the globe
          // (found in your memory, and the globe is off: the page's own links aren't what you meant)
          const wantsSearch = !prior && !direct && !handled && !(album && await researchAlbum()) && !/^The hint to give/.test(puzzleFacts) && (canWeb || linkSearch || (!lastU?.fromSkill && !memHit && !!searchPage?.links?.length));
          // (on a Notion page every model may go on to its subpages: Gemini and Claude can't open a Notion page themselves)
          if (wantsSearch && (linkSearch || !isNative() || (kind === "notion" && !canWeb) || (canWeb && (ownSearch() || searchBroken.has(provider()))))) await runFallback();
          // Gemini/Claude run their own search tool, so first write the query from the whole conversation and hand it over
          let queryHint = "";
          if (wantsSearch && canWeb && !linkSearch && isNative() && !ownSearch() && !searchBroken.has(provider()) && (convo.length > 1 || searchPage?.title)) {
            const qs = flow.begin("Writing a search query from the conversation", { kind: "plan", dots: true, done: "Wrote a search query" });
            try {
              const c = await composeQuery(convo, searchPage, signal);
              if (c) { queryHint = c.query; qs.done(`Search query: “${c.query}”`); } else qs.drop();
            } catch (e) { if (signal.aborted) throw e; qs.drop(); }
          }
          // On the small on-device model, a page too long for its window is read in parts: each part gets its own short request for
          // notes that matter to the question (three at a time), and the answer is written from the notes, instead of from whichever
          // passages fit. High and Max always do it for a long page; Medium when the page is well over what fits (four parts at most);
          // and any effort does it after AFM Server gave up on a request that held the page itself.
          // A follow-up gets the passages about it plus the notes kept from the first read; High and Max also read the parts about it again.
          let deep = null;
          const toRead = pageOn && page.text ? (kind === "album" ? voiceOf(page.text, question) : page.text) : "";
          const canDeep = () => onApple && working && !direct && pageOn && lastU?.pageContext !== false && !puzzle && !writing && toRead.length > chunkSize() * 1.3;
          const readInParts = async (most) => {
            const ds = flow.begin("Reading the whole page in parts", { kind: "read", done: most ? "Read the parts about it" : "Read the whole page" });
            try { deep = (await deepRead(most ? focusOf(lastU) : question, toRead, signal, (i, n) => ds.set(`Reading the page in parts (${i}/${n})`), most)) || null; }
            catch (e) { if (signal.aborted) throw e; deep = null; }
            if (deep && !most) page.notes = { q: question, text: deep };
            ds.done();
          };
          // fine print: the clauses that matter, found in the whole document by code
          if (canDeep() && kind === "terms" && (wholePageTask(lastU) || FINE_ASK.test(askText))) deep = finePrint(page.text) || null;
          if (canDeep() && !deep && !others.length) {
            if (lastU === firstU) { if (effort() >= 3 || (effort() === 2 && toRead.length > chunkSize() * 2.2)) await readInParts(); }
            else if (effort() >= 3) await readInParts(4);
          }
          // Tabs and files too long for their share of the room are read in full first (Medium and up), so nothing depends on a lucky cut
          if (onApple && !direct && effort() >= 2 && others.length && !writing && !(compareNote && effort() < 3)) {
            const fair = 8000 / (others.length + (pageOn ? 1 : 0)), long = others.filter((r) => r.text.length > Math.max(2600, fair * 1.5) && r.notes?.q !== question);
            if (long.length) {
              const ns = flow.begin(long.length === 1 ? `Reading “${shortName(long[0].label, 36)}”` : `Reading ${long.length} attachments`, { kind: "read", ico: "clip", done: long.length === 1 ? "Read the attachment" : `Read ${long.length} attachments` });
              for (const r of long) {
                const text = effort() >= 3 ? await deepRead(question, r.text, signal, null, effort() >= 4 ? 5 : 3)
                  : await askOnce(NOTES_SYSTEM, `Request: ${question.slice(0, 300)}\n\nExcerpt from “${r.label}”:\n${fitPage(r.text, 6000, wholePageTask(lastU) ? "" : focusOf(lastU))}`, signal, true, 1000).catch((e) => { if (signal.aborted) throw e; return ""; });
                if (text.trim() && !/^\s*NONE\b/i.test(text)) r.notes = { q: question, text: text.replace(/\s+/g, " ").trim().slice(0, 900) };
              }
              ns.done();
            }
          }
          if (preface) { acc += preface; schedule(); } // the table first, then what the model makes of it
          const setStatus = (t) => flow.begin(t, { kind: "refine", done: /^Draft/.test(t) ? "Drafted an answer" : /^Correct/.test(t) ? "Corrected the answer" : "Checked the facts" });
          let evidenceNow = null; // what this answer can be checked against (small model only)
          let soft = false, plain = false, tight = false; // retries: after a safety refusal (leaner request), after a tool call instead of text, after AFM Server gave up (shorter request)
          // take back text that was already shown (a refusal that is about to be retried)
          const unsay = (at) => {
            clearTimeout(paintTimer); paintTimer = null;
            acc = acc.slice(0, at);
            if (acc.length > segStart) renderMd(answerEl, view(acc.slice(segStart)), seek, Infinity, cites);
            else { answerEl.replaceChildren(); answerStarted = false; }
            shown = acc.length;
          };
          if (direct) { // known exactly: revealed a line at a time, with no model involved
            for (const line of direct.split(/(?<=\n)/)) {
              if (line.startsWith("```tabs")) { acc += direct.slice(direct.indexOf("```tabs")); break; } // becomes the Apply card, never shown as text
              if (signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
              acc += line; schedule(); await sleep(22);
            }
          }
          let revived = false;
          for (let attempt = 0; !direct && !handled; attempt++) {
            const at = acc.length; // where this attempt's text starts
            try {
              let reqNow = verdict && !soft && !tight && !webCtx ? verdict : buildRequest(!!prior, webCtx, deep, lead, queryHint, soft, tight);
              if (plain) reqNow = { ...reqNow, messages: reqNow.messages.map((m, i, all) => i === all.length - 1 && typeof m.content === "string" ? { ...m, content: m.content + PLAIN_TEXT_NUDGE } : m) };
              evidenceNow = reqNow.evidence || null;
              if (reqNow.web && reqNow.forceWeb) flow.begin("Searching the web", { kind: "search", ico: "globe", done: "Searched the web" });
              else if (soft || tight) flow.begin("Trying again", { kind: "misc", quiet: true });
              else flow.wait();
              let calledTool = false;
              for await (const ev of streamLLM(reqNow, signal)) {
                if (ev.t === "tool") { calledTool = true; continue; } // the placeholder tool: never run, never shown
                if (ev.t === "think") { onThink(ev.d); continue; }
                if (ev.t === "status") {
                  const isSearch = /search/i.test(ev.d);
                  if (answerStarted && isSearch) newPhase(); // the model already said something, then went to search
                  if (answerStarted) flow.note(ev.d, { kind: "misc" });
                  else flow.begin(ev.d, isSearch ? { kind: "search", ico: "globe", pill: "Searching the web", done: "Searched the web" } : { kind: "misc" });
                  continue;
                }
                if (ev.t === "query") {
                  qset.add(ev.d);
                  const a = flow.active;
                  if (a && a.kind === "search" && a.state === "active" && !answerStarted) { a.set(`Searching “${ev.d}”`); a.doneText = `Searched “${ev.d}”`; }
                  else flow.note(`Searched “${ev.d}”`, { kind: "search" });
                  continue;
                }
                if (ev.t === "sources") {
                  for (const s of ev.d) srcMap.set(s.url, s);
                  const st = [...flow.steps].reverse().find((s) => s.kind === "search");
                  if (st && !st.chipped) {
                    st.chipped = true;
                    for (const s of ev.d.slice(0, 4)) {
                      const redirect = /vertexaisearch|googleusercontent/.test(hostOf(s.url));
                      st.chip({ url: s.url, label: (redirect ? s.title : hostOf(s.url)) || hostOf(s.url) || "source", icon: redirect ? (/^[\w.-]+\.[a-z]{2,}$/i.test(s.title || "") ? "page-icon:https://" + s.title : "") : "" }).done();
                    }
                  }
                  continue;
                }
                endThink();
                acc = acc.length > 20 && ev.d.startsWith(acc) ? ev.d : acc + ev.d; // tolerate cumulative streams
                if (!flaggedWeb && acc.includes("[[")) { flaggedWeb = /\[\[\s*suggest-web\s*\]\]/i.test(acc); }
                schedule();
              }
              const said = acc.slice(at).trim();
              if (provider() === "apple" && !prior) {
                // it called the placeholder tool instead of writing: ask once more, for plain text
                if (!said && calledTool && !plain) { plain = true; continue; }
                // Apple's safety filter refused: try once more with a leaner, neutral request
                if (!soft && isRefusal(said)) { unsay(at); soft = true; continue; }
                // High and Max: what you just watched stream is the draft; check it, and replace it only if something was wrong
                // (not when there's nothing to check against, nor for writing and explaining: a draft, an analogy or a flashcard isn't
                // meant to be in the page, and the checker used to strip them out)
                if (effort() >= 3 && said && !isRefusal(said) && reqNow.evidence && reqNow !== verdict && !noCheck) {
                  clearTimeout(paintTimer); paintTimer = null;
                  if (acc.length > shown) paint();
                  const fixed = await checkAndFix(reqNow, said, signal, setStatus, effort() >= 4 ? 2 : 1, JUDGING.test(askText));
                  if (flow.active?.state === "active") flow.active.done();
                  if (fixed && fixed !== said) { acc = acc.slice(0, at) + fixed; renderMd(answerEl, view(acc.slice(segStart)), seek, Infinity, cites); shown = acc.length; }
                }
              }
              break;
            } catch (e) {
              // the built-in search tool was refused before any answer: remember it and search from the browser instead
              if (e.webUnavailable && attempt === 0 && !acc && !prior && canWeb) { searchBroken.add(provider()); await runFallback(); continue; }
              // automatic search was refused (plan, region, model): answer without it, and don't offer that tool again
              if (e.webUnavailable && attempt === 0 && !acc && !prior) { searchBroken.add(provider()); continue; }
              if (provider() === "apple" && !soft && !signal.aborted && e.name !== "AbortError" && isGuardrailError(e)) { unsay(at); soft = true; continue; }
              // the local server went away since it was last checked (it was quit, or the Mac slept): start it again and ask once more
              if (provider() === "apple" && e instanceof TypeError && !revived && !signal.aborted) { revived = true; afmOkAt = 0; unsay(at); if (/^(?:ok|started)$/.test(await ensureAfm())) continue; }
              if (e.afmStandIn && !tight && !signal.aborted) { // AFM Server gave up: once more, shorter, and from notes on the page if it's long
                unsay(at); tight = true;
                if (!deep && canDeep()) await readInParts(lastU === firstU ? undefined : 4);
                continue;
              }
              throw e;
            }
          }
          clearTimeout(paintTimer); paintTimer = null;
          endThink();
          acc = acc.replace(WEB_MARK, "").replace(/\s+$/, ""); // the model's search flag has been noted; it's not part of the answer
          if (evidenceNow && effort() >= 2 && !prior && acc.length > segStart) { // figures, dates and quotes must be in the sources; citations are checked
            const seg = acc.slice(segStart), g = groundAnswer(seg, evidenceNow);
            if (g.text !== seg) acc = acc.slice(0, segStart) + g.text;
          }
          paint();
          const lastSeg = view(clean(acc.slice(segStart)));
          acc = acc.slice(0, segStart) + lastSeg;
          finalRender(lastSeg);
          if (segStart && !lastSeg.trim()) answerEl.remove();
        }
      } catch (e) {
        clearTimeout(paintTimer); paintTimer = null;
        endThink();
        if (e.name === "AbortError") {
          if (stopped) { if (acc) { const seg = view(acc.slice(segStart)); acc = acc.slice(0, segStart) + seg; finalRender(seg); } }
          else if (my === gen) { failed = true; block.append(h("p", { className: "dia-error", textContent: "That took too long and was cancelled. Try again." })); }
        } else {
          failed = true;
          const unreachable = e instanceof TypeError;
          if (unreachable && provider() === "apple") afmOkAt = 0; // check it again next time instead of trusting the last check
          if (!e.setup) block.append(h("p", { className: "dia-error", textContent: unreachable ? `Couldn't reach ${activeModel().name} at ${baseUrl()}. Is it running?` : `Couldn't answer: ${userFacingError(e)}` }));
          const lastU = [...convo].reverse().find((m) => m.role === "user");
          const errRow = h("div", { className: "dia-actions" },
            h("button", { className: "dia-mini", textContent: "Retry", onclick: () => { if (busy) return; block.remove(); generate(); } }));
          if (responseStatus(e) === 429 && provider() === "gemini") {
            errRow.append(
              h("button", { className: "dia-mini", textContent: "Choose another model", onclick: () => openModels() }),
              h("button", { className: "dia-mini", textContent: "Check Gemini limits", onclick: () => openLink(GEMINI_USAGE_URL) }));
          }
          if (lastU?.refs?.length && !e.setup) errRow.append(h("button", { className: "dia-mini", textContent: "Retry without attachments", onclick: () => {
            if (busy) return; lastU.refs = []; block.remove(); generate(); } }));
          block.append(errRow);
          if (unreachable && !acc && page?.text && convo.length === 1) {
            const fb = h("div");
            renderMd(fb, extractive(page.text), seek);
            block.append(fb);
          }
        }
      }
      flow.end(failed ? "failed" : stopped ? "stopped" : "done");
      generating = false;
      if (closed || my !== gen) return;
      if (acc && !failed) {
        let entry = prior;
        if (prior) { prior.content = acc; prior.partial = stopped; }
        else {
          entry = { role: "assistant", content: acc, partial: stopped };
          const u = [...convo].reverse().find((m) => m.role === "user");
          if ((isWriting(u) || u?.formats?.includes("email")) && !partsJob(u, page, convo)?.page) entry.writing = true; // gets an Insert button
          convo.push(entry);
        }
        const sources = searchInfo ? searchInfo.sources : [...srcMap.values()];
        const queries = searchInfo ? [searchInfo.query] : [...qset];
        if (sources.length) { entry.sources = sources; entry.numbered = !!searchInfo; }
        if (queries.length) entry.queries = queries;
        if (webCtx) entry.webText = (webCtx.full || webCtx.bare || webCtx.text).slice(0, 24000); // kept in memory so Resume doesn't search again, and for questions about what was found
        // what Memory brought to this answer: the facts it drew on and the pages it found (kept with the chat, so the notice stays)
        if (!prior) {
          const askedNow = [...convo].reverse().find((m) => m.role === "user");
          const facts = memFactsUsed(memSent, askedNow?.label || askedNow?.content || "", acc).map((f) => ({ id: f.id, text: f.text }));
          const pages = memFound.slice(0, 6).map((p) => ({ url: p.url, title: p.title }));
          if (facts.length || pages.length || memJustSaved?.length) entry.memUsed = { facts, pages, saved: memJustSaved || [] };
        }
        blockEntry.set(block, entry);
      }
      block.classList.remove("dia-streaming");
      if (acc && !failed) {
        const srow = sourcesRow(blockEntry.get(block));
        if (srow) block.append(srow);
        const mu = blockEntry.get(block)?.memUsed;
        if (mu) block.append(memNotice(block, mu));
        block.append(actionsRow(block, stopped));
        const askedU = [...convo].reverse().find((m) => m.role === "user");
        if (!stopped && !prior && askedU && !askedU.web && !searchesAlone() && offerWeb(askedU, acc, flaggedWeb)) block.append(webOffer(block, askedU));
      }
      setBusy(false);
      fitRoom();
      saveChat();
      if (acc && !failed && !stopped && !prior) learnFrom([...convo].reverse().find((m) => m.role === "user"), block); // in the background
      if ((!stopped && !failed) || drainAfter) { drainAfter = false; drainQueue(); }
    }

    // ----- Memory -----
    async function memDo(cmd) {
      const where = "under **Memory** in the sidebar's menu (the button next to ✕)";
      if (!memoryOn()) return IS_PRIVATE ? "Memory isn't used in private windows, so nothing is saved here." : cmd.kind === "remember"
        ? `Memory is off, so I'll only keep that in mind for this chat. To have me remember things from one chat to the next, turn on Memory ${where}.`
        : `Memory is off, so I haven't saved anything about you. You can turn it on ${where}.`;
      if (!memChat) return "Memory is paused in this chat, so I haven't changed anything. Turn it back on with the memory button at the top of the sidebar.";
      if (cmd.kind === "remember") {
        const t = memCap(cmd.text.trim().replace(/[.!]+$/, ""));
        if (MEM_SECRET.test(t)) return "I don't keep passwords, PINs, or card and account numbers in memory.";
        const saved = await memory.change((d) => memAdd(d, [{ text: t }], "you"));
        memJustSaved = saved; // the notice under the answer says so, with Undo
        return saved.length ? `Got it. I'll remember: **${t}**` : `I already remember that: **${t}**`;
      }
      if (cmd.kind === "forget") {
        const gone = await memory.change((d) => { const hits = memMatch(d.facts, cmd.text), ids = new Set(hits.map((f) => f.id)); d.facts = d.facts.filter((f) => !ids.has(f.id)); return hits; });
        return gone.length ? `Done. I've forgotten:\n\n${gone.map((f) => "- " + f.text).join("\n")}` : `I couldn't find anything about “${cmd.text}” in what I remember about you. Everything I remember is ${where}.`;
      }
      if (cmd.kind === "forgetall") return `To forget everything, open Memory ${where} and press **Clear all memory**. I don't wipe it from a chat message.`;
      if (cmd.kind === "list") {
        const d = await memory.read(), n = d.pages.length;
        return (d.facts.length ? `Here's what I remember about you:\n\n${d.facts.map((f) => "- " + f.text).join("\n")}` : "I don't remember anything about you yet. Tell me about yourself, or say “remember that…”.") +
          (memoryPages() ? `\n\nI also remember ${n} page${n === 1 ? "" : "s"} you've spent time on in the last ${MEM_DAYS} days.` : "") + ` You can see and change all of it ${where}.`;
      }
      return "";
    }
    // After an answer: lasting facts about you in what you just wrote (never in the answer). Only a message that says something lasting
    // about you is looked at, the model is asked for at most two facts and told that less is better, and what it suggests is checked
    // again here (nothing passing, vague or sensitive) before it's kept.
    async function learnFrom(u, block) {
      if (!u || u.memCmd || u.fromSkill || u.manage || !useMemory() || activeModel().noModel || !llmReady()) return;
      const text = String(u.label || u.content || "").trim(), plain = text.replace(/[’‘]/g, "'");
      if (text.length < 15 || !MEM_ABOUT_ME.test(plain)) return;
      const c = new AbortController(), timer = setTimeout(() => c.abort(), 30000);
      try {
        const known = (await memory.read()).facts.slice(-40);
        const out = await askOnce(LEARN_SYSTEM, `Already remembered:\n${known.length ? known.map((f, i) => `[${i + 1}] ${f.text}`).join("\n") : "(nothing yet)"}\n\nThe user's message:\n${text.slice(0, 1500)}`, c.signal, true, 500);
        if (!out.trim() || /^\s*NONE\b/i.test(out) || isRefusal(out) || closed || !useMemory()) return;
        const found = [];
        for (const line of out.split("\n")) {
          const m = line.match(/^\s*[-*•]\s*(?:\[(\d+)\]\s*)?(.+?)\s*$/);
          if (!m) continue;
          const t = m[2].replace(/^["“']+|["”']+$/g, "").replace(/[’‘]/g, "'").trim();
          if (t.length < 8 || t.length > 140 || /^none\b/i.test(t) || memJunk(t)) continue;
          found.push({ text: t, replaces: m[1] ? known[+m[1] - 1]?.id : null });
        }
        if (!found.length) return;
        const saved = await memory.change((d) => memAdd(d, found.slice(0, 2), "chat"));
        if (!saved.length || !block?.isConnected) return;
        const entry = blockEntry.get(block);
        const notice = block.querySelector(".dia-memx");
        if (notice) notice._saved(saved);
        else {
          if (entry) entry.memUsed = { facts: [], pages: [], saved };
          block.insertBefore(memNotice(block, entry?.memUsed || { facts: [], pages: [], saved }), block.querySelector(".dia-actions"));
        }
        saveChat();
      } catch (e) { if (e.name !== "AbortError") console.warn("[dia-sidebar] memory: learning", e); }
      finally { clearTimeout(timer); }
    }
    // The memory notice under an answer, as in Dia: "Personalized with memory" when what it remembers shaped the answer, and "Memory
    // updated" when something was just saved. It opens to show each memory, with Forget (and Undo for what was just saved). It comes in
    // with a little life: the pill rises, the mark draws itself, two ripples and a few sparks go out from it, and a shimmer crosses the
    // words. It does so again when something is saved while it's showing. (None of this moves with reduced motion.)
    function memNotice(block, mu) {
      const used = () => (mu.facts || []).length + (mu.pages || []).length > 0;
      const sparks = [0, 1, 2, 3, 4].map((k) => h("i", { className: "dia-memx-spark", style: `--a: ${k * 72 - 90}deg` }));
      const mark = h("span", { className: "dia-memx-mark" }, icon("memory"), h("i", { className: "dia-memx-ring" }), h("i", { className: "dia-memx-ring dia-memx-ring2" }), ...sparks);
      const label = h("span", { className: "dia-memx-label" });
      const head = h("button", { className: "dia-memx-head", type: "button" }, mark, label, icon("chev"));
      const list = h("div", { className: "dia-memx-list" });
      const el = h("div", { className: "dia-memx" }, head, list);
      let playTimer = 0;
      const play = () => {
        el.classList.remove("dia-memx-go"); void el.offsetWidth; el.classList.add("dia-memx-go");
        clearTimeout(playTimer); playTimer = setTimeout(() => el.classList.remove("dia-memx-go"), 2400); // settled: back to plain colours
      };
      const paintLabel = () => {
        const saved = (mu.saved || []).length > 0, upd = (mu.saved || []).some((s) => s.before != null);
        label.textContent = saved && used() ? "Personalized · Memory updated" : saved ? (upd ? "Memory updated" : "Saved to memory") : "Personalized with memory";
        head.title = saved ? "See what was saved" : "See what it remembered for this answer";
      };
      const row = (lead, text, btnLabel, act, goneLabel, href) => {
        const t = href ? h("a", { className: "dia-memx-text", textContent: text, title: href, href: "#", onclick: (e) => { e.preventDefault(); openLink(href); } }) : h("span", { className: "dia-memx-text", textContent: text });
        const r = h("div", { className: "dia-memx-row" }, lead, t);
        const b = h("button", { className: "dia-mini", type: "button", textContent: btnLabel, onclick: async () => {
          b.disabled = true;
          try { await act(); r.classList.add("dia-gone"); b.textContent = goneLabel; } catch { b.disabled = false; }
        } });
        r.append(b);
        return r;
      };
      const paintList = () => {
        const out = [];
        if ((mu.saved || []).length) {
          out.push(h("div", { className: "dia-memx-sec", textContent: "Saved just now" }));
          for (const s of mu.saved) out.push(row(icon("memory"), s.text, "Undo", () => memory.change((d) => {
            if (s.before == null) { d.facts = d.facts.filter((f) => f.id !== s.id); return; }
            const f = d.facts.find((x) => x.id === s.id);
            if (f) f.text = s.before;
          }), "Undone"));
        }
        if ((mu.facts || []).length || (mu.pages || []).length) out.push(h("div", { className: "dia-memx-sec", textContent: "Used for this answer" }));
        for (const f of mu.facts || []) out.push(row(icon("memory"), f.text, "Forget", () => memory.change((d) => { d.facts = d.facts.filter((x) => x.id !== f.id); }), "Forgotten"));
        for (const p of mu.pages || []) out.push(row(h("img", { src: "page-icon:" + p.url, onerror: (e) => e.target.replaceWith(icon("page")) }), p.title || hostOf(p.url), "Forget",
          () => memory.change((d) => { d.pages = d.pages.filter((x) => x.url !== p.url); }), "Forgotten", p.url));
        out.push(h("div", { className: "dia-memx-foot" }, h("button", { className: "dia-mini", type: "button", textContent: "Manage memory", onclick: () => openMemory() })));
        list.replaceChildren(...out);
      };
      head.addEventListener("click", () => {
        const open = el.classList.toggle("dia-open");
        head.setAttribute("aria-expanded", String(open));
        if (open) paintList();
      });
      head.setAttribute("aria-expanded", "false");
      // something saved after the answer (what it learned from your message): the notice says so, and comes alive again
      el._saved = (saved) => {
        mu.saved = [...(mu.saved || []), ...saved];
        paintLabel();
        if (el.classList.contains("dia-open")) paintList();
        play();
      };
      paintLabel();
      if (!block.classList.contains("dia-noanim")) play(); // (a chat reopened from history shows it as it was, without the show)
      return el;
    }
    // the switch in the header: shown while Memory is on; off means this chat neither uses nor adds to it
    function refreshMemory() {
      if (!memBtnEl) return;
      memBtnEl.hidden = !memoryOn();
      memBtnEl.classList.toggle("dia-off", !memChat);
      memBtnEl.title = memChat ? "Memory is on: answers can use what it remembers about you. Click to leave it out of this chat" : "This chat doesn't use or add to memory. Click to turn it back on";
      memBtnEl.setAttribute("aria-pressed", String(memChat));
    }
    function toggleMemChat() {
      memChat = !memChat;
      if (!memChat) memAsk = false;
      refreshMemory(); renderPills();
      flashNote(memChat ? "Memory is back on for this chat." : "This chat won't use or add to memory.");
    }
    // Memory, as a sheet: the switch, what it remembers about you, the pages you spent time on, and the sites it never keeps
    async function openMemory() {
      const q = h("input", { type: "text", placeholder: "Search memory" });
      const body = h("div", { className: "dia-sheet-body dia-mem" });
      openSheet("Memory", h("div", { className: "dia-search" }, icon("search"), q), body);
      let d = await memory.read(), shown = 60, form = null;
      const sheet = sheetEl;
      const redo = async (fn) => { await memory.change(fn); d = await memory.read(); if (sheetEl === sheet) paint(); };
      const btn = (ico, title, fn) => h("button", { className: "dia-icon", title, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(ico));
      const sec = (label, ...extra) => h("div", { className: "dia-mem-sec" }, h("div", { className: "dia-menu-sep", textContent: label }), ...extra);
      const check = (label, on, change, disabled) => {
        const box = h("input", { type: "checkbox", checked: on, disabled: !!disabled });
        box.addEventListener("change", () => change(box.checked));
        return h("label", { className: "dia-check" }, box, h("span", { textContent: label }));
      };
      const setBool = (k, v) => { // a checkbox in Sine's settings is a real boolean (one saved as text is replaced)
        try { Services.prefs.setBoolPref(PREF + k, v); } catch { try { Services.prefs.clearUserPref(PREF + k); Services.prefs.setBoolPref(PREF + k, v); } catch {} }
      };
      const blockSite = (host) => {
        const site = memSite(host), n = d.pages.filter((p) => memBlocked(hostOf(p.url), [site])).length;
        const at = Services.wm.getMostRecentWindow("navigator:browser") || window;
        if (!Services.prompt.confirm(at, `Never remember ${site}?`, n ? `This also forgets the ${n} page${n === 1 ? "" : "s"} it remembers from ${site}.` : `Pages on ${site} won't be kept from now on.`)) return;
        redo((m) => { if (!m.blocked.includes(site)) m.blocked.push(site); m.pages = m.pages.filter((p) => !memBlocked(hostOf(p.url), [site])); });
      };
      const factForm = (f) => {
        const ta = h("textarea", { value: f?.text || "", placeholder: f ? "" : "One per line, like “I'm vegetarian” or “I prefer short answers”. You can paste a list from another assistant." });
        ta.style.minHeight = f ? "60px" : "90px";
        const save = h("button", { className: "dia-btn dia-primary", textContent: "Save", onclick: async () => {
          const lines = ta.value.split("\n").map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter((s) => s.length >= 3 && !MEM_SECRET.test(s));
          form = null;
          if (f) await redo((m) => { const x = m.facts.find((y) => y.id === f.id); if (!x) return; if (lines[0]) { x.text = memCap(lines[0]); x.ts = Date.now(); } else m.facts = m.facts.filter((y) => y.id !== f.id); });
          else if (lines.length) await redo((m) => memAdd(m, lines.slice(0, 100).map((text) => ({ text })), "you"));
          else paint();
        } });
        const el = h("div", { className: "dia-form" }, ta, h("div", { className: "dia-edit-row" }, h("button", { className: "dia-btn", textContent: "Cancel", onclick: () => { form = null; paint(); } }), save));
        setTimeout(() => ta.focus(), 0);
        return el;
      };
      const paint = () => {
        const t = q.value.trim().toLowerCase(), has = (...s) => !t || s.some((x) => String(x || "").toLowerCase().includes(t));
        const on = memoryOn(), out = [];
        const top = h("div", { className: "dia-form" },
          check("Remember things about me", on, (v) => { setBool("memory", v); setTimeout(paint, 0); }, IS_PRIVATE),
          h("div", { className: "dia-mem-intro", textContent: IS_PRIVATE ? "Memory isn't used in private windows." :
            "What you tell it about yourself and the pages you spend time on, so answers can fit you. It's kept on this computer, and goes to your model only with a message you send." }));
        if (on) top.append(check("Remember pages I spend time on", bool("memorypages", true), (v) => setBool("memorypages", v)),
          h("div", { className: "dia-mem-intro", textContent: "Only pages that hold your attention, and only their title and a short description. Never front pages, feeds or search results, banking, health, email, messages, sign-in or checkout pages, or private windows." }));
        if (IS_PRIVATE) { body.replaceChildren(top); return; } // nothing from Memory is shown or changed in a private window
        if (!t) out.push(top);
        if (!on && (d.facts.length || d.pages.length) && !t) out.push(h("div", { className: "dia-note", textContent: "Memory is off: what's saved below isn't used, and stays until you clear it." }));
        // what it remembers about you
        const facts = d.facts.filter((f) => has(f.text)).reverse();
        out.push(sec("About you", ...(form === "new" ? [] : [h("button", { className: "dia-mini", textContent: "＋ Add", onclick: () => { form = "new"; paint(); } })])));
        if (form === "new") out.push(factForm(null));
        for (const f of facts) {
          if (form === f.id) { out.push(factForm(f)); continue; }
          out.push(h("div", { className: "dia-row-item dia-mem-fact", title: "Click to edit", onclick: () => { form = f.id; paint(); } },
            h("div", { className: "dia-row-main" }, h("div", { className: "dia-row-title", textContent: f.text }), h("div", { className: "dia-row-sub", textContent: `${f.from === "you" ? "Added by you" : "From a chat"} · ${timeAgo(f.ts)}` })),
            btn("trash", "Forget this", () => redo((m) => { m.facts = m.facts.filter((x) => x.id !== f.id); }))));
        }
        if (!facts.length && form !== "new") out.push(h("div", { className: "dia-note", textContent: t ? "Nothing matches." : on ? "Nothing yet. Tell it about yourself in a chat, say “remember that…”, or add something here." : "Nothing saved." }));
        // the pages you spent time on, by day
        const pages = d.pages.filter((p) => has(p.title, p.url, p.summary, p.site));
        if (pages.length || bool("memorypages", true)) {
          out.push(sec(`Pages you spent time on${pages.length ? ` (${pages.length})` : ""}`));
          let day = "";
          for (const p of pages.slice(0, shown)) {
            const dd = memDay(p.last);
            if (dd !== day) { day = dd; out.push(h("div", { className: "dia-mem-day", textContent: dd })); }
            out.push(h("div", { className: "dia-row-item", title: p.summary || p.url, onclick: () => openLink(p.url) },
              h("img", { className: "dia-pk-fav", src: "page-icon:" + p.url, onerror: (e) => e.target.replaceWith(icon("page")) }),
              h("div", { className: "dia-row-main" }, h("div", { className: "dia-row-title", textContent: p.title }), h("div", { className: "dia-row-sub", textContent: `${p.site || hostOf(p.url)} · ${memClock(p.last)}${p.secs >= 60 ? ` · ${Math.round(p.secs / 60)} min` : ""}${p.n > 1 ? ` · ${p.n} visits` : ""}` })),
              btn("block", `Never remember ${memSite(hostOf(p.url))}`, () => blockSite(hostOf(p.url))),
              btn("trash", "Forget this page", () => redo((m) => { m.pages = m.pages.filter((x) => x.url !== p.url); }))));
          }
          if (pages.length > shown) out.push(h("button", { className: "dia-mini", textContent: `Show more (${pages.length - shown})`, onclick: () => { shown += 120; paint(); } }));
          if (!pages.length) out.push(h("div", { className: "dia-note", textContent: t ? "No pages match." : on && bool("memorypages", true) ? `Pages that hold your attention for ${MEM_DWELL} seconds show up here. A brief visit is kept for ${MEM_BRIEF_DAYS} days, a page you spend a while on or come back to for ${MEM_DAYS}.` : "No pages saved." }));
        }
        // sites it never keeps
        if (!t) {
          const here = srcUrl() ? hostOf(srcUrl()) : "", hereSite = here && memWorthy(srcUrl(), d.blocked) ? memSite(here) : "";
          if (d.blocked.length || (on && hereSite)) out.push(sec("Sites it never remembers"));
          for (const b of d.blocked) out.push(h("div", { className: "dia-row-item", onclick: () => {} },
            icon("block"), h("div", { className: "dia-row-main" }, h("div", { className: "dia-row-title", textContent: b })),
            btn("close", "Allow again", () => redo((m) => { m.blocked = m.blocked.filter((x) => x !== b); }))));
          if (on && hereSite) out.push(h("button", { className: "dia-mini", textContent: `Never remember ${hereSite}`, onclick: () => blockSite(here) }));
          if (d.facts.length || d.pages.length) out.push(h("div", { className: "dia-mem-foot" }, h("button", { className: "dia-mini", textContent: "Clear all memory", onclick: () => {
            const at = Services.wm.getMostRecentWindow("navigator:browser") || window;
            if (Services.prompt.confirm(at, "Clear all memory?", "This forgets everything it remembers about you and every page it kept. Sites you opted out of stay opted out.")) redo((m) => { m.facts = []; m.pages = []; });
          } })));
        }
        body.replaceChildren(...out);
      };
      q.addEventListener("input", () => { shown = 60; paint(); });
      q.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeSheet(); focusInput(); } });
      paint();
    }

    // ■ stops generating and keeps what was already written (Resume continues it). With sendNext, the
    // next queued message goes out right after ("steer").
    function stop(sendNext = false) {
      stopped = true;
      drainAfter = sendNext;
      ctrl?.abort();
      panel?.classList.remove("dia-working");
      logEl?.querySelectorAll(".dia-ai").forEach((b) => b._flow?.end("stopped")); // the running step, its pill and its spinners settle at once
      updateSend(); // shows "Pausing…" right away
      if (!generating) { // still reading the page
        gen++;
        setBusy(false);
        logEl?.querySelectorAll(".dia-pending").forEach((n) => { n._flow?.end("stopped"); n.remove(); });
        if (sendNext) { drainAfter = false; drainQueue(); }
      }
    }
    function resume(block) { if (busy || convo.at(-1)?.role !== "assistant") return; generate({ resume: true, block }); }
    function regenerate() {
      if (busy || !page) return;
      const blocks = logEl.querySelectorAll(".dia-ai");
      blocks[blocks.length - 1]?.remove();
      if (convo.at(-1)?.role === "assistant") convo.pop();
      generate();
    }

    // The first message loads the page text; later ones reuse it
    async function startFirst(entry) {
      const url = srcUrl();
      if (!url) {
        logEl.append(h("p", { className: "dia-msg dia-error", textContent: "Open a regular web page first, or remove the page from the message to chat without it." }));
        return;
      }
      ctrl?.abort();
      const my = ++gen;
      setBusy(true);
      // the answer's block exists from the first moment, so "Reading this page" is already visible and the same
      // activity list simply carries on into searching / thinking / writing
      const block = h("div", { className: "dia-msg dia-ai dia-pending" });
      const flow = (block._flow = makeFlow(block, null));
      const video = !!ytId(url);
      const rd = flow.begin(video ? "Fetching the video captions" : "Reading 1 attachment", { kind: "read", ico: video ? "play" : "clip", done: video ? "Read the captions" : "Read 1 attachment" });
      const pd0 = pageData();
      const chip = rd.chip({ url, label: (pd0?.label || hostOf(url) || "this page").slice(0, 40), icon: pd0?.image });
      appendTurn(block); // your message moves to the top, with room below it for the answer
      try {
        page = await getPageText(src.linkedBrowser);
      } catch (e) {
        if (closed || my !== gen) { flow.end("stopped"); return; }
        if (entry.pageContext === false) {
          page = { none: true, title: "", url: "", text: "" };
          pageRefPromoted = true;
          flow.end("stopped");
          block.remove();
          convo.push(entry);
          renderPills();
          generate();
          return;
        }
        const msg = e.noCaptions
          ? "This video has no captions, so there's no transcript to read. Answering without it."
          : `Couldn't read this ${video ? "video" : "page"}, so I'm answering without it.` + (entry.web ? "" : " Press the globe if you'd like me to search the web.");
        chip.fail();
        rd.fail(video ? "Couldn't read the captions" : "Couldn't read the page");
        console.warn("[dia-sidebar] page read failed", e);
        page = { none: true, title: "", url: "", text: "" };
        pageRefPromoted = true;
        block.append(h("div", { className: "dia-note", textContent: msg }));
        convo.push(entry);
        renderPills();
        generate({ block });
        return;
      }
      if (closed || my !== gen) { flow.end("stopped"); if (!closed) page = null; return; }
      page.text = page.text.slice(0, PAGE_MAX);
      logPageRead(page, "first message");
      ctrl = new AbortController();
      try { page.context = pageCtx(); } catch (e) { page.context = page.text.slice(0, chunkSize()); }
      chip.done();
      rd.done();
      if (page.links?.length) flow.note(`Found ${page.links.length} link${page.links.length === 1 ? "" : "s"} on the page`, { kind: "links" });
      pageRefPromoted = true;
      if (!refs.some((r) => r.pageSource)) {
        const pd = pageData() || { label: page.title || page.url, image: src.image };
        refs.push({ id: ++refSeq, kind: "tab", pageSource: true, label: page.title || pd.label, url: page.url || url, image: pd.image, text: page.text });
      }
      renderPills();
      convo.push(entry);
      generate({ block });
    }

    // ----- sending -----
    function snapshot(opts) {
      let q = opts.text !== undefined ? opts.text.trim() : input.value.trim();
      const sk = opts.text !== undefined ? null : skill;
      let label = opts.label || "";
      if (!q && !sk && !refs.some((r) => !r.pageSource)) return null;
      if (sk) {
        const base = sk.prompt || pref("prompt", DEFAULT_PROMPT);
        label = label || (q ? `${sk.name}: ${q}` : sk.name);
        q = q ? `${base}\n\nUser's additional input: ${q}` : base;
      } else if (!q) q = "Explain this.";
      return { q, label: label || q, raw: opts.text !== undefined ? "" : input.value.trim(), skill: sk, fromSkill: !!sk || !!opts.label, refs, formats, manage, memory: memAsk, web: webOn || !!opts.web, usePage: usePage && !!srcUrl() };
    }
    function submit(opts = {}) {
      if (activeModel().noModel) { if (!sheetEl) openOnboarding("pick"); return; } // nothing to chat with yet: set one up first
      if (reading.size) { // a tab or link card is still reading: send as soon as it is in
        flashNote("Finishing reading your tabs…", true);
        Promise.allSettled([...reading]).then(() => { clearNote(); if (!closed) submit(opts); });
        return;
      }
      if (opts.text === undefined && !skill) { // typing a skill's name and pressing Return runs it, no slash needed
        const t = input.value.trim().toLowerCase();
        const m = t && skillsFor(isVid()).find((s) => s.name.toLowerCase() === t);
        if (m) { skill = m; input.value = ""; }
      }
      // "compare this with my other tabs": the ones that are the same kind of page come along
      if (opts.text === undefined && !opts.near && !tabRefs().length && /\b(?:my|the) other (?:open )?tabs?\b/i.test(input.value)) {
        const near = similarTabs(whatIsThis(page && !page.none ? { url: page.url, title: page.title, text: page.text } : pageNow()));
        if (near.length) { near.forEach((t) => addTab(t)); submit({ ...opts, near: true }); return; }
      }
      const snap = snapshot(opts);
      if (!snap) return;
      bump(sendBtn, [{ transform: "scale(0.82)" }, { transform: "scale(1.12)", offset: 0.55 }, { transform: "none" }], 280);
      if (opts.text === undefined) { input.value = ""; autosize(); }
      // the composer empties (snapshot keeps the old ones), except the page you're on: it stays attached until you remove it,
      // so a third or fourth question about the page (or a game you're playing) still sees it, re-read fresh each time
      refs = refs.filter((r) => r.pageSource); skill = null; formats = []; manage = false; memAsk = false;
      closePop(); closePicker();
      if (busy) { queue.push(snap); renderQueue(); renderPills(); return; }
      dispatch(snap);
    }
    function dispatch(snap) {
      logEl.querySelector(".dia-empty")?.remove();
      const firstMessage = !started;
      const pageAtt = firstMessage && snap.usePage ? pageData() : null;
      started = true;
      const entry = { role: "user", content: snap.q, label: snap.label, refs: snap.refs, formats: snap.formats.map((f) => f.id), manage: snap.manage, memory: snap.memory, web: snap.web, fromSkill: snap.fromSkill, pageContext: firstMessage ? !!snap.usePage : undefined };
      // a follow-up that plainly isn't about the attached page is answered without it (the card stays attached for the next one).
      // Skills, selected text and the first message (which has its own page switch) always keep the page.
      if (!firstMessage && page && !page.none && snap.refs.some((r) => r.pageSource) && !snap.fromSkill && !snap.refs.some((r) => r.kind === "text")) {
        const prevU = [...convo].reverse().find((m) => m.role === "user");
        const d = aboutPage(snap.label || snap.q, page, !!prevU?.pageSkipped);
        if (!d.about) { entry.pageSkipped = true; entry.pageWhy = d.why; }
        console.log("[dia-sidebar] page relevance:", d.about ? "kept" : "left out", "—", d.why);
      }
      logEl.append(userMsg(entry, pageAtt));
      if (!chatTitle) { chatTitle = snap.label.slice(0, 60); updateTitle(); }
      if (snap.manage) tabSnap = snapshotTabs();
      renderPills(); // (the answer's block scrolls your message into place when it joins the chat)
      if (firstMessage && !page) {
        if (srcUrl() && snap.usePage) { startFirst(entry); return; } // the page is included: read it first
        // The page was left out on purpose (or there is none): don't read it, and don't slip it in later as an attachment
        // (it used to be read anyway and added as a card, so the next message carried the page you had excluded).
        page = { none: true, title: "", url: "", text: "" };
        pageRefPromoted = true;
        renderPills();
      }
      convo.push(entry);
      generate();
    }
    const runSkill = (s) => submit({ text: s.prompt || pref("prompt", DEFAULT_PROMPT), label: s.name });

    // ----- history -----
    function saveChat() {
      if (!keepHistory() || !convo.length) return;
      if (!chatId) chatId = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const strip = (r) => ({ kind: r.kind, label: r.label, url: r.url, text: r.kind === "image" || r.kind === "pdf" ? "" : (r.text || "").slice(0, 2500) });
      store.upsert({
        id: chatId, ts: Date.now(), title: chatTitle || "Chat", url: page?.url || srcUrl() || "",
        page: page && !page.none ? { title: page.title, url: page.url, text: page.text.slice(0, 20000), links: (page.links || []).slice(0, 60).map((l) => ({ ...l, ctx: (l.ctx || "").slice(0, 140) })), youtube: !!page.youtube, seconds: page.seconds, chapters: page.chapters } : null,
        msgs: convo.map((m) => m.role === "user"
          ? { role: "user", content: m.content, label: m.label, formats: m.formats, refs: (m.refs || []).map(strip), pageContext: m.pageContext }
          : { role: "assistant", content: m.content, sources: m.sources, queries: m.queries, numbered: m.numbered, memUsed: m.memUsed }),
      });
    }
    // the old conversation fades out and the new one fades in, as one piece (its messages don't each animate in again)
    function swapLog(fill) {
      hideCite(true);
      if (!motionOK() || !logEl?.isConnected) { fill(); return; }
      logEl.getAnimations?.().forEach((a) => a.cancel());
      logEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: "ease-out", fill: "forwards" }).onfinish = () => {
        fill();
        const fade = logEl.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EASE });
        fade.onfinish = () => logEl.getAnimations?.().forEach((a) => a.cancel());
      };
    }
    function loadChat(c) { swapLog(() => loadChatNow(c)); }
    function loadChatNow(c) {
      newChat(false);
      logEl.replaceChildren();
      chatId = c.id; chatTitle = c.title || "Chat"; updateTitle();
      page = c.page ? { ...c.page } : { none: true, title: "", url: "", text: "" };
      if (page.text) page.context = condense(page.text, chunkSize());
      convo = c.msgs.map((m) => ({ ...m }));
      pageRefPromoted = convo.some((m) => m.role === "user" && m.pageContext !== undefined);
      if (pageRefPromoted && !page.none && convo.find((m) => m.role === "user")?.pageContext !== false) {
        refs.push({ id: ++refSeq, kind: "tab", pageSource: true, label: page.title || hostOf(page.url), url: page.url, image: src.image, text: page.text });
      }
      started = true;
      const seek = page.youtube && ytId(page.url) === ytId(srcUrl() || "") ? (s) => seekVideo(src.linkedBrowser, s) : null;
      for (const m of convo) {
        if (m.role === "user") { const u = userMsg(m, null); u.classList.add("dia-noanim"); logEl.append(u); continue; }
        const block = h("div", { className: "dia-msg dia-ai dia-noanim" }, h("div", { className: "dia-answer" }));
        renderMd(block.firstChild, extractActions(m.content).text, seek, Infinity, citesOf(m));
        blockEntry.set(block, m);
        const srow = sourcesRow(m);
        if (srow) block.append(srow);
        if (m.memUsed) block.append(memNotice(block, m.memUsed));
        block.append(actionsRow(block, !!m.partial));
        logEl.append(block);
      }
      lastKey = srcKey();
      renderPills();
      scrollDown(false);
      focusInput();
    }

    // ----- sheets (history, skills) laid over the conversation -----
    function closeSheet() {
      const wasSetup = sheetEl?.dataset.onb; // leaving the setup guide any way counts as done
      sheetEl?.remove(); sheetEl = null; panel?.classList.remove("dia-sheeted");
      if (wasSetup) { try { Services.prefs.setBoolPref(PREF + "setupdone", true); } catch {} }
    }
    function openSheet(title, ...body) {
      closeSheet(); closeHMenu(); closePicker();
      sheetEl = h("div", { className: "dia-sheet" },
        h("div", { className: "dia-sheet-head" }, h("span", { textContent: title }), h("button", { className: "dia-icon", title: "Close", onclick: closeSheet }, icon("close"))),
        ...body);
      panel.classList.add("dia-sheeted");
      panel.append(sheetEl);
      return sheetEl;
    }
    async function openHistory() {
      const q = h("input", { type: "text", placeholder: "Search chats" });
      const listEl = h("div", { className: "dia-sheet-body" });
      openSheet("Chat history", h("div", { className: "dia-search" }, icon("search"), q), listEl);
      let chats = IS_PRIVATE ? [] : await store.chats();
      const row = (c) => h("div", { className: "dia-row-item", onclick: () => { closeSheet(); loadChat(c); } },
        h("div", { className: "dia-row-main" },
          h("div", { className: "dia-row-title", textContent: c.title || "Chat" }),
          h("div", { className: "dia-row-sub", textContent: `${hostOf(c.url) || "no page"} · ${timeAgo(c.ts)}` })),
        h("button", { className: "dia-icon", title: "Delete chat", onclick: (e) => { e.stopPropagation(); chats = chats.filter((x) => x.id !== c.id); store.remove(c.id); paint(); } }, icon("trash")));
      const paint = () => {
        const t = q.value.trim().toLowerCase();
        const rows = chats.filter((c) => !t || (c.title || "").toLowerCase().includes(t) || (c.url || "").toLowerCase().includes(t) || c.msgs.some((m) => (m.content || "").toLowerCase().includes(t)));
        listEl.replaceChildren(...(rows.length ? rows.map(row) : [h("div", { className: "dia-empty-note", textContent: t ? "No chats match." : IS_PRIVATE ? "Chats aren't saved in private windows." : keepHistory() ? "No saved chats yet." : "Chat history is turned off in the mod's settings." })]));
        if (chats.length && !t) listEl.append(h("button", { className: "dia-mini", textContent: "Clear all history", onclick: () => { chats = []; store.clear(); paint(); } }));
      };
      q.addEventListener("input", paint);
      q.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeSheet(); focusInput(); } });
      paint();
      q.focus();
    }
    function openSkills(startNew) {
      const body = h("div", { className: "dia-sheet-body" });
      openSheet("Skills", body);
      const skillRow = (s, mine) => h("div", { className: "dia-row-item", onclick: () => { closeSheet(); pickSkill(s); } },
        h("div", { className: "dia-row-main" },
          h("div", { className: "dia-row-title", textContent: s.name }),
          h("div", { className: "dia-row-sub", textContent: (s.prompt || pref("prompt", DEFAULT_PROMPT)).slice(0, 90) })),
        ...(mine ? [
          h("button", { className: "dia-icon", title: "Edit", onclick: (e) => { e.stopPropagation(); form(s); } }, icon("edit")),
          h("button", { className: "dia-icon", title: "Delete", onclick: (e) => { e.stopPropagation(); store.saveSkills(store.skills().filter((x) => x.id !== s.id)).then(paint); } }, icon("trash")),
        ] : []));
      const paint = () => {
        const mine = store.skills();
        body.replaceChildren(
          h("button", { className: "dia-btn", textContent: "＋ New skill", onclick: () => form(null) }),
          h("div", { className: "dia-menu-sep", textContent: "Your skills" }),
          ...(mine.length ? mine.map((s) => skillRow(s, true)) : [h("div", { className: "dia-note", textContent: "Nothing yet. A skill is a saved prompt you can run on any page with /." })]),
          h("div", { className: "dia-menu-sep", textContent: "Built in" }),
          ...(isVid() ? YT_SKILLS : SKILLS).map((s) => skillRow(s, false)));
      };
      const form = (s) => {
        const name = h("input", { type: "text", value: s?.name || "", placeholder: "e.g. Draft a reply" });
        const prompt = h("textarea", { value: s?.prompt || "", placeholder: "What should it do? e.g. Write a friendly, concise reply to this email in my voice." });
        const draft = h("button", { className: "dia-btn", textContent: "✦ Write it for me", title: "Describe what you want in a sentence, then let the model write the skill", onclick: async () => {
          const d = prompt.value.trim() || name.value.trim();
          if (!d) { prompt.focus(); return; }
          if (!llmReady()) { prompt.placeholder = "Check that the AI server is running, then try again."; return; }
          draft.disabled = true; draft.textContent = "Writing…";
          try {
            const out = await askOnce("You turn a user's one-line idea into a reusable AI skill for a browser sidebar that can see the current page. Reply with ONLY JSON: {\"name\": \"2-3 word title\", \"prompt\": \"clear instructions for the assistant, second person, under 80 words\"}.", d);
            const j = JSON.parse(out.replace(/```json|```/g, "").trim());
            if (j.name) name.value = String(j.name).slice(0, 40);
            if (j.prompt) prompt.value = String(j.prompt);
          } catch (e) { prompt.placeholder = "Couldn't draft that. Write the instructions yourself."; }
          draft.disabled = false; draft.textContent = "✦ Write it for me";
        } });
        const save = h("button", { className: "dia-btn dia-primary", textContent: "Save skill", onclick: async () => {
          const n = name.value.trim(), p = prompt.value.trim();
          if (!n || !p) { name.focus(); return; }
          const list = store.skills().filter((x) => x.id !== s?.id);
          list.push({ id: s?.id || "u" + Date.now().toString(36), name: n.slice(0, 40), prompt: p });
          await store.saveSkills(list);
          paint();
        } });
        body.replaceChildren(h("div", { className: "dia-form" },
          h("label", { textContent: "Name" }), name, h("label", { textContent: "Instructions" }), prompt,
          h("div", { className: "dia-edit-row" }, draft, h("button", { className: "dia-btn", textContent: "Cancel", onclick: paint }), save)));
        name.focus();
      };
      if (startNew === true) form(null); else paint();
    }

    // ----- conversation lifecycle -----
    // An empty chat greets you by what's on the page ("Stuck on the Midi?", "Making Creamy Lemon Pasta?", "Reviewing pull request #42?")
    // with a few things to ask about it. What the page is comes from its address and title at once, and from the site's own data once the
    // page has been looked at (peekPage): that happens on this computer, with no model and nothing sent anywhere.
    let peeked = null, peekFor = "", emptyLabel = "";
    const pageNow = () => {
      const url = srcUrl();
      return url ? { url, title: src.label || "", text: peeked?.key === srcKey() ? peeked.text : "", pdf: isPdfTab(src.linkedBrowser, url) } : null;
    };
    function peekPage(kind) {
      const key = srcKey();
      // only where the page itself has to be read to know more than its address says
      if (!key || peekFor === key || started || userHidden || /^(?:video|puzzle|mail|inbox|gdoc|gsheet|gslides|pr|issue|repo|ghfile|notion|wiki|pdf|thread)$/.test(kind)) return;
      peekFor = key;
      let waits = 0, looks = 0;
      const here = () => !closed && !started && srcKey() === key;
      const look = async () => {
        if (!here()) return;
        let loading = false;
        try { loading = !!src.linkedBrowser?.webProgress?.isLoadingDocument; } catch {}
        if (loading && ++waits < 30) { setTimeout(look, 350); return; }
        const url = srcUrl(), d = await readDomPage(src.linkedBrowser, url).catch(() => null);
        if (!here()) return;
        if (d?.text) {
          peeked = { key, text: d.text };
          if (linkCache.key !== url) linkCache = { key: url, links: d.links || [], pending: false };
          renderEmpty();
        }
        if (++looks < 2 && !whatIsThis(pageNow()).kind) setTimeout(look, 2500); // some sites fill in their facts late
      };
      setTimeout(look, 120);
    }
    function renderEmpty() {
      if (!logEl || started || logEl.querySelector(".dia-msg")) return;
      const old = logEl.querySelector(".dia-empty"), now = pageNow();
      if (!now) { old?.remove(); return; }
      emptyLabel = now.title;
      const it = whatIsThis(now), vid = it.kind === "video", game = it.kind === "puzzle";
      const ev = it.kind === "event" ? eventOf(now.text) : null, evDay = ev && (ev.start.day || ev.start.at.slice(0, 8));
      const g = greetingFor(it, { metric: it.kind === "recipe" && inMetric(now.text), critic: it.kind === "album" && !!dataLine(now.text || "", "Pitchfork's critic"), similar: similarTabs(it).length, event: !!ev && evDay >= isoDay(new Date()).replace(/-/g, "") }); // (no calendar button for something that's over)
      const sk = (id, list = SKILLS) => list.find((x) => x.id === id);
      const runItem = (x) => {
        usePage = true; // it's a question about the page, so the page goes with it even if you don't attach pages by default
        if (x.skill) runSkill(sk(x.skill));
        else if (x.act === "calendar") addToCalendar();
        else if (x.act === "compare") compareSimilar(it);
        else submit(x.ask ? { text: x.text, web: x.web } : { text: x.text, label: x.label });
      };
      const items = g.items ? g.items.map((x) => ({ label: x.skill ? sk(x.skill).name : x.label, ico: x.web ? "globe" : x.act === "calendar" ? "calendar" : x.act === "compare" ? "tabs" : "spark", tip: x.web ? "Searches the web for this question" : x.text || "", run: () => runItem(x) }))
        : vid ? [sk("yt-summarize", YT_SKILLS), sk("yt-moments", YT_SKILLS), sk("yt-tldr", YT_SKILLS)].map((x) => ({ label: x.name, run: () => runSkill(x) }))
        : game ? [
          { label: "Give me a hint", run: () => submit({ text: "Give me a hint for this puzzle, without telling me the answer.", label: "Give me a hint" }) },
          { label: "How am I doing?", run: () => submit({ text: "Look at the board and tell me how I'm doing on this puzzle so far, without giving away the answer.", label: "How am I doing?" }) },
          { label: "Explain the rules", run: () => submit({ text: "Explain the rules of this game briefly.", label: "Explain the rules" }) },
        ] : [];
      for (const c of store.skills().slice(0, 2)) items.push({ label: c.name, run: () => runSkill({ ...c, custom: true }) });
      const sig = JSON.stringify([g.title, items.map((x) => x.label)]);
      if (old?._sig !== sig) { // the same greeting isn't drawn (and animated) again
        const el = h("div", { className: "dia-empty" },
          h("div", { className: "dia-empty-title", textContent: g.title }),
          h("div", { className: "dia-suggest" }, ...items.map((x, i) =>
            h("button", { className: "dia-sugg", type: "button", title: x.tip || "", style: `animation-delay: ${90 + i * 55}ms`, onclick: () => { if (!busy) x.run(); } }, icon(x.ico || "spark"), h("span", { textContent: x.label })))));
        el._sig = sig;
        if (old) old.replaceWith(el); else logEl.append(el);
      }
      peekPage(it.kind);
    }

    // The header buttons open small dropdowns: the layout button (History, Skills) and the model picker (models + the
    // effort slider). History, Skills, the model manager and the setup guide open as full-size sheets (they have lists to scroll).
    const onHMenuDown = (e) => { if (hmenuEl && !hmenuEl.contains(e.target) && !e.target.closest?.(".dia-layout, .dia-modelbtn")) closeHMenu(); };
    function closeHMenu() {
      if (!hmenuEl) return;
      hmenuEl.remove(); hmenuEl = null; hmenuKind = "";
      panel?.querySelectorAll(".dia-layout, .dia-modelbtn").forEach((b) => b.classList.remove("dia-open"));
      document.removeEventListener("pointerdown", onHMenuDown, true);
    }
    function showHMenu(kind, btnSel, cls, ...items) {
      closePop(); closeSheet();
      hmenuEl = h("div", { className: "dia-hmenu " + cls }, ...items);
      hmenuKind = kind;
      panel.append(hmenuEl);
      panel.querySelector(btnSel)?.classList.add("dia-open");
      setTimeout(() => { if (hmenuEl) document.addEventListener("pointerdown", onHMenuDown, true); }, 0);
    }
    const menuChoice = (ico, label, detail, fn, active) => h("button", { className: "dia-menu-choice" + (active ? " dia-active" : ""), onclick: () => { closeHMenu(); fn(); } },
      ico ? icon(ico) : h("span", { className: "dia-ico-gap" }),
      h("span", { className: "dia-menu-choice-main" },
        h("span", { className: "dia-menu-choice-title", textContent: label }),
        ...(detail ? [h("span", { className: "dia-menu-choice-sub", textContent: detail })] : [])));
    function openHeaderMenu() {
      if (hmenuKind === "layout") { closeHMenu(); return; }
      closeHMenu();
      showHMenu("layout", ".dia-layout", "dia-lmenu",
        menuChoice("history", "Chat history", "Search, reopen, or delete saved chats", () => openHistory()),
        menuChoice("spark", "Skills", "Choose or edit saved prompts", () => openSkills()),
        menuChoice("memory", "Memory", IS_PRIVATE ? "Not used in private windows" : memoryOn() ? "What it remembers about you and pages you've read" : "Off. Have it remember you and what you've read", () => openMemory()));
    }

    // ----- effort slider: how much work the model puts into an answer -----
    const effortHint = (v) => {
      if (provider() === "apple") return ["Quick, short answers.", "One careful pass. The answer is as long as the question needs.", "Reads long pages in full, drafts an answer, then fact-checks it against the page. Slower.", "The same, with a second fact-check. Slowest."][v - 1];
      const base = ["Quick, short answers.", "Balanced answers.", "Thorough answers.", "The most careful answers."][v - 1];
      const p = provider();
      const extra = p === "apple" ? ["", "", " Reads the whole page in parts first, so it takes longer.", " Reads the whole page, drafts an answer, then refines it. Slowest."][v - 1]
        : p === "gemini" || (p === "anthropic" && claudeThinkingStyle(model()) !== "none") || takesReasoning() ? ["", " Thinks a little.", " Thinks harder.", " Thinks the longest."][v - 1] : "";
      return base + extra;
    };
    function effortControl() {
      const val = h("span", { className: "dia-eff-val" });
      const hint = h("div", { className: "dia-eff-hint" });
      const slider = h("input", { className: "dia-eff-range", type: "range", min: "1", max: "4", step: "1", value: String(effort()) });
      const paint = () => { const v = +slider.value; val.textContent = EFFORT_NAMES[v - 1]; hint.textContent = effortHint(v); };
      slider.addEventListener("input", paint); // the label follows the thumb…
      slider.addEventListener("change", () => setPref("effort", slider.value)); // …and the setting is saved when you let go
      paint();
      return h("div", { className: "dia-eff" },
        h("div", { className: "dia-eff-top" }, h("span", { textContent: "Effort" }), val),
        slider,
        h("div", { className: "dia-eff-ticks" }, ...EFFORT_NAMES.map((n) => h("span", { textContent: n }))),
        hint);
    }

    // ----- model picker -----
    // Under each cloud model: what the sidebar has sent it today, out of the daily limit once Google has stated one (see "Usage").
    const fmtTok = (n) => n < 1000 ? String(n) : n < 1e6 ? `${+(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}K` : `${+(n / 1e6).toFixed(1)}M`;
    function usageLines(m, d) {
      const scope = usageScope(m) + ":", gem = m.type === "gemini", id = gem ? exactModel(m) : m.model;
      // "Newest Flash" and the like: the models it used today, and the others of its kind (another entry may have used the same quota)
      const exact = !gem || /^gemini-/.test(id), kind = /^(flash-lite|pro)$/.test(id) ? id : "flash";
      const ofKind = (k) => (k.slice(scope.length).match(/^gemini-\d+(?:\.\d+)?-(flash-lite|flash|pro)(?:-|$)/) || [])[1] === kind;
      const keys = exact ? [scope + id] : [...new Set([...Object.keys(d.models), ...Object.keys(d.limits)])]
        .filter((k) => k.startsWith(scope) && (d.models[k]?.via?.includes(m.id) || ofKind(k)));
      const line = (text, cls) => h("span", { className: "dia-usage-line" + (cls ? " " + cls : ""), textContent: text });
      const bar = (f, cls) => {
        const fill = h("span", { className: "dia-usage-fill" + (cls ? " " + cls : "") });
        fill.style.width = `${Math.min(100, Math.max(3, f * 100))}%`;
        return h("span", { className: "dia-usage-bar" }, fill);
      };
      const out = [];
      for (const k of keys.sort((a, b) => (d.models[b]?.req || 0) - (d.models[a]?.req || 0)).slice(0, 2)) {
        const u = d.models[k], l = d.limits[k] || {}, name = exact ? "" : k.slice(scope.length) + ": ";
        if (l.zero) { out.push(line(name + (l.free ? "Not in your free tier: Google gives this key no quota for it" : "Google gives this key no quota for it"), "dia-u-full")); continue; }
        const req = u?.req || 0, tokens = (u?.in || 0) + (u?.out || 0), lim = l.rpd > 0 ? l.rpd : 0;
        const cls = lim && req >= lim ? "dia-u-full" : lim && req >= lim * 0.8 ? "dia-u-warn" : "";
        let text = !req && !lim ? "No requests today" : `${req}${lim ? ` of ${lim}` : ""} request${lim || req !== 1 ? "s" : ""} today`;
        if (lim && req >= lim) text = `Daily limit reached (${lim} requests)${gem ? ` · resets in ${waitText(untilPacificMidnight())}` : ""}`;
        else if (tokens) text += ` · ${fmtTok(tokens)} tokens`;
        out.push(line(name + text, cls));
        if (lim) out.push(bar(req / lim, cls));
      }
      return out.length ? out : [line("No requests today")];
    }
    function openModelMenu() {
      if (hmenuKind === "models") { closeHMenu(); return; }
      closeHMenu();
      const cur = activeModel(), models = allModels(), slots = [];
      const choices = models.map((m) => {
        const el = menuChoice(m.id === cur.id ? "check" : null, m.name, modelSub(m), () => pickModel(m), m.id === cur.id);
        if (usageCounted(m)) {
          const slot = h("span", { className: "dia-usage", title: m.type === "gemini"
            ? "What this sidebar has sent since midnight Pacific time, when Google's daily limits reset. Other apps using the same key aren't counted."
            : "What this sidebar has sent since midnight. Other apps using the same key aren't counted." });
          el.querySelector(".dia-menu-choice-main").append(slot);
          slots.push([m, slot]);
        }
        return el;
      });
      const fill = (d) => { for (const [m, slot] of slots) slot.replaceChildren(...usageLines(m, d)); };
      fill(usage.now());
      if (slots.length) usage.read().then(fill); // and what other windows have sent
      showHMenu("models", ".dia-modelbtn", "dia-mmenu",
        ...choices,
        // macOS 27 has its own server, and only its terms stand between you and using it
        ...(cur.builtin && fmStateWas === "terms" ? [menuChoice("spark", "Use it without AFM Server…", "One command in Terminal, once", () => openOnboarding("apple"))] : []),
        h("div", { className: "dia-menu-rule" }),
        effortControl(),
        h("div", { className: "dia-menu-rule" }),
        ...(models.some((m) => m.type === "gemini") ? [menuChoice("gauge", "Gemini usage and limits", "Google's own figures in AI Studio, other apps included", () => openLink(GEMINI_USAGE_URL))] : []),
        menuChoice("plus", "Add or manage models…", "Gemini, Ollama, LM Studio, OpenRouter…", () => openModels()));
    }
    // the model applies to the next message; it is shared by every chat and window
    function pickModel(m) { setPref("activemodel", m.id); refreshModel(); focusInput(); if (provider() === "apple") ensureAfm(); }
    function refreshModel() {
      if (!modelBtnEl) return;
      const m = activeModel();
      const nameEl = modelBtnEl.querySelector(".dia-modelname");
      if (nameEl.textContent !== m.name) { nameEl.textContent = m.name; bump(nameEl, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], 220); }
      modelBtnEl.title = m.noModel ? "Choose a model to start chatting." : `Model: ${m.name} (${m.model}). Click to switch.`;
    }
    async function saveModel(entry) {
      const cur = store.models();
      const isNew = !cur.some((x) => x.id === entry.id);
      await store.saveModels(isNew ? [...cur, entry] : cur.map((x) => (x.id === entry.id ? entry : x)));
      if (isNew) setPref("activemodel", entry.id); // a model you just added is the one you want to try
      refreshModel();
    }

    // ----- model forms (used by the model manager and the setup guide) -----
    // Gemini: just a key. The newest Flash/Pro is picked for you (or choose an exact model after checking the key).
    function renderGeminiForm(body, m, done, cancel) {
      const key = h("input", { type: "password", value: m?.key || "", placeholder: "Paste your Gemini API key" });
      const status = h("div", { className: "dia-note" });
      const found = h("div", { className: "dia-found" });
      const seg = h("div", { className: "dia-seg" });
      let variant = m?.model || "flash";
      const paintSeg = () => seg.replaceChildren(...[["flash", "Flash · fast"], ["pro", "Pro · smartest"], ["flash-lite", "Flash-Lite · cheapest"]].map(([v, l]) =>
        h("button", { className: "dia-chip" + (variant === v ? " on" : ""), textContent: l, onclick: () => { variant = v; status.textContent = ""; paintSeg(); } })));
      paintSeg();
      const check = h("button", { className: "dia-btn", textContent: "Check key", onclick: async () => {
        const k = key.value.trim();
        if (!k) { key.focus(); status.textContent = "Paste your API key first."; return; }
        check.disabled = true; status.textContent = "Checking…"; found.replaceChildren();
        try {
          const ids = await geminiList(k);
          status.textContent = ids.length ? `Key works. ${ids.length} models available. Or tap an exact model:` : "Key works, but no chat models were listed.";
          found.replaceChildren(...ids.slice(0, 40).map((id) => h("button", { className: "dia-chip", textContent: id, title: id, onclick: () => { variant = id; status.textContent = "Using " + id; paintSeg(); } })));
        } catch (e) { status.textContent = "That key didn't work (" + String(e.message || e).slice(0, 120) + ")."; }
        check.disabled = false;
      } });
      const save = h("button", { className: "dia-btn dia-primary", textContent: "Save", onclick: async () => {
        const k = key.value.trim();
        if (!k) { key.focus(); status.textContent = "Paste your API key first."; return; }
        const nice = { flash: "Gemini Flash", pro: "Gemini Pro", "flash-lite": "Gemini Flash-Lite" }[variant] || variant;
        const entry = { id: m?.id || "m" + Date.now().toString(36), type: "gemini", name: m?.name || nice, base: GEMINI_BASE, model: variant, key: k, small: false, vision: true };
        await saveModel(entry);
        done(entry);
      } });
      body.replaceChildren(h("div", { className: "dia-form" },
        h("div", { className: "dia-onb-sub", textContent: "Sign in to Google AI Studio with your existing Google account, create a Gemini API key, and paste it here. The newest model of the kind you pick is used automatically." }),
        h("div", { className: "dia-edit-row" }, h("button", { className: "dia-btn", textContent: "Get a free key", onclick: () => openLink("https://aistudio.google.com/apikey") })),
        h("label", { textContent: "API key" }), key,
        h("label", { textContent: "Which kind" }), seg,
        h("div", { className: "dia-edit-row" }, check), status, found,
        h("div", { className: "dia-note", textContent: "Saved in your Firefox profile folder, not sent anywhere except to Google." }),
        h("div", { className: "dia-edit-row" }, h("button", { className: "dia-btn", textContent: "Cancel", onclick: cancel }), save)));
      key.focus();
    }
    // Common model form for direct provider APIs and OpenAI-compatible servers.
    function renderCustomForm(body, m, done, cancel, preset = {}) {
      const type = m?.type || preset.type || "openai";
      const name = h("input", { type: "text", value: m?.name || preset.name || "", placeholder: "e.g. Llama 3.1 (Ollama)" });
      const base = h("input", { type: "text", value: m?.base || preset.base || "", placeholder: "http://localhost:11434/v1", disabled: type === "anthropic" });
      const mid = h("input", { type: "text", value: m?.model || preset.model || "", placeholder: preset.model ? `Default: ${preset.model}` : "Choose from the model list" });
      const key = h("input", { type: "password", value: m?.key || preset.key || "", placeholder: type === "anthropic" || preset.requiresKey ? "Paste your API key" : "Only if the server needs one" });
      const small = h("input", { type: "checkbox", checked: m ? !!m.small : !!preset.small });
      const vision = h("input", { type: "checkbox", checked: m ? !!m.vision : !!preset.vision });
      const reasoning = h("input", { type: "checkbox", checked: m ? !!m.reasoning : !!preset.reasoning });
      const status = h("div", { className: "dia-note" });
      const found = h("div", { className: "dia-found" });
      const find = h("button", { className: "dia-btn", textContent: "Find models", title: "List models available to this API key or server", onclick: async () => {
        const b = normBase(base.value);
        if (!/^https?:\/\//i.test(b)) { base.focus(); status.textContent = "Enter the server address first (starting with http:// or https://)."; return; }
        if ((type === "anthropic" || preset.requiresKey) && !key.value.trim()) { key.focus(); status.textContent = "Paste your API key first."; return; }
        find.disabled = true; status.textContent = "Looking…"; found.replaceChildren();
        try {
          const k = key.value.trim();
          const headers = type === "anthropic"
            ? { "x-api-key": k, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }
            : k ? { authorization: `Bearer ${k}`, "x-api-key": k } : {};
          const url = type === "anthropic" ? b + "/models?limit=1000" : b + "/models";
          const j = JSON.parse(await httpGet(url, headers));
          const ids = (Array.isArray(j) ? j : j.data || j.models || []).map((x) => (typeof x === "string" ? x : x.id || x.name || x.model)).filter(Boolean).slice(0, 80);
          status.textContent = ids.length ? "Tap a model to use it:" : "No models were listed. Type a model ID yourself.";
          found.replaceChildren(...ids.map((id) => h("button", { className: "dia-chip", textContent: id, title: id, onclick: () => { mid.value = id; if (!name.value.trim()) name.value = preset.name || id; } })));
        } catch (e) { status.textContent = "Couldn't list models (" + String(e.message || e).slice(0, 120) + "). You can still type a model ID yourself."; }
        find.disabled = false;
      } });
      const save = h("button", { className: "dia-btn dia-primary", textContent: "Save model", onclick: async () => {
        const b = normBase(base.value), mi = mid.value.trim(), k = key.value.trim();
        if (!/^https?:\/\//i.test(b)) { base.focus(); status.textContent = "The server address must start with http:// or https://."; return; }
        if (!mi) { mid.focus(); status.textContent = "Choose a model or enter its model ID."; return; }
        if ((type === "anthropic" || preset.requiresKey) && !k) { key.focus(); status.textContent = "Paste your API key first."; return; }
        const entry = { id: m?.id || "m" + Date.now().toString(36), type, name: (name.value.trim() || mi).slice(0, 40), base: b, model: mi, key: k, small: small.checked, vision: vision.checked, reasoning: reasoning.checked };
        await saveModel(entry);
        done(entry);
      } });
      const notes = [];
      if (preset.description) notes.push(h("div", { className: "dia-onb-sub", textContent: preset.description }));
      if (preset.keyUrl) notes.push(h("div", { className: "dia-edit-row" }, h("button", { className: "dia-btn", textContent: preset.keyLabel || "Get an API key", onclick: () => openLink(preset.keyUrl) })));
      body.replaceChildren(h("div", { className: "dia-form" },
        ...notes,
        h("label", { textContent: "Name" }), name,
        h("label", { textContent: type === "anthropic" ? "Anthropic API" : "Server address (OpenAI-compatible)" }), base,
        h("label", { textContent: "Model" }), mid,
        h("div", { className: "dia-edit-row" }, find), status, found,
        h("label", { textContent: "API key" }), key,
        h("label", { className: "dia-check" }, small, h("span", { textContent: "Small context window (for on-device or local models limited to about 4K tokens)" })),
        h("label", { className: "dia-check" }, vision, h("span", { textContent: "Can read images" })),
        ...(type === "anthropic" ? [] : [h("label", { className: "dia-check" }, reasoning, h("span", { textContent: "Reasoning model (sends the Effort setting to it)" }))]),
        h("div", { className: "dia-note", textContent: "The key is saved in your Firefox profile and sent only to this provider." }),
        h("div", { className: "dia-edit-row" }, h("button", { className: "dia-btn", textContent: "Cancel", onclick: cancel }), save)));
      name.focus();
    }
    const CLAUDE_PRESET = {
      type: "anthropic", name: "Claude", base: "https://api.anthropic.com", vision: true, requiresKey: true,
      keyUrl: "https://console.anthropic.com/settings/keys", keyLabel: "Get a Claude API key",
      description: "Connect with an Anthropic API key, then list the Claude models available to your account.",
    };
    const OPENAI_PRESET = {
      type: "openai", name: "OpenAI / ChatGPT API", base: "https://api.openai.com/v1", requiresKey: true,
      keyUrl: "https://platform.openai.com/api-keys", keyLabel: "Get an OpenAI API key",
      description: "Use the OpenAI API with a platform API key. A ChatGPT subscription by itself is not an API key.",
    };
    const DEEPSEEK_PRESET = {
      type: "openai", name: "DeepSeek", base: "https://api.deepseek.com/v1", model: "deepseek-flash", requiresKey: true,
      keyUrl: "https://platform.deepseek.com/api_keys", keyLabel: "Get a DeepSeek API key",
      description: "The current DeepSeek Flash model is prefilled; use Find models to see the models enabled for your key.",
    };
    const OLLAMA_PRESET = {
      type: "openai", name: "Ollama", base: "http://localhost:11434/v1",
      keyUrl: "https://ollama.com/download", keyLabel: "Get Ollama",
      description: `Start Ollama on ${THIS_DEVICE}, then use Find models to select a model you have pulled locally.`,
    };

    // ----- model manager sheet -----
    function openModels() {
      const body = h("div", { className: "dia-sheet-body" });
      openSheet("Models", body);
      const row = (m) => h("div", { className: "dia-row-item", onclick: () => { closeSheet(); pickModel(m); } },
        h("div", { className: "dia-row-main" },
          h("div", { className: "dia-row-title", textContent: m.name + (m.id === activeModel().id ? "  ·  in use" : "") }),
          h("div", { className: "dia-row-sub", textContent: m.builtin ? `${m.model} · address and key are under Apple Intelligence in the mod's settings` : modelSub(m) })),
        ...(m.builtin ? [] : [
          h("button", { className: "dia-icon", title: "Edit", onclick: (e) => { e.stopPropagation(); edit(m); } }, icon("edit")),
          h("button", { className: "dia-icon", title: "Delete", onclick: (e) => {
            e.stopPropagation();
            if (pref("activemodel", defaultModelId()) === m.id) setPref("activemodel", HAS_APPLE ? "apple" : "");
            store.saveModels(store.models().filter((x) => x.id !== m.id)).then(() => { refreshModel(); paint(); });
          } }, icon("trash")),
        ]));
      const paint = () => {
        const mine = allModels().filter((m) => !m.builtin);
        body.replaceChildren(
          h("div", { className: "dia-seg" },
            h("button", { className: "dia-btn", textContent: "＋ Gemini", onclick: () => renderGeminiForm(body, null, paint, paint) }),
            h("button", { className: "dia-btn", textContent: "＋ Claude", onclick: () => renderCustomForm(body, null, paint, paint, CLAUDE_PRESET) }),
            h("button", { className: "dia-btn", textContent: "＋ OpenAI / ChatGPT", onclick: () => renderCustomForm(body, null, paint, paint, OPENAI_PRESET) }),
            h("button", { className: "dia-btn", textContent: "＋ DeepSeek", onclick: () => renderCustomForm(body, null, paint, paint, DEEPSEEK_PRESET) }),
            h("button", { className: "dia-btn", textContent: "＋ Ollama", onclick: () => renderCustomForm(body, null, paint, paint, OLLAMA_PRESET) }),
            h("button", { className: "dia-btn", textContent: "＋ Other", onclick: () => renderCustomForm(body, null, paint, paint) })),
          h("div", { className: "dia-menu-sep", textContent: "Your models" }),
          ...(mine.length ? mine.map(row) : [h("div", { className: "dia-note", textContent: "Nothing yet. Choose a provider above, or connect any OpenAI-compatible server. Then switch models from the top of the sidebar." })]),
          ...(HAS_APPLE ? [h("div", { className: "dia-menu-sep", textContent: "Built in" }), row(builtinModel())] : []));
      };
      const edit = (m) => m.type === "gemini" ? renderGeminiForm(body, m, paint, paint) : renderCustomForm(body, m, paint, paint, m.type === "anthropic" ? CLAUDE_PRESET : {});
      paint();
    }

    // ----- setup guide (first run, and "Run setup again" in the mod's settings) -----
    // A short, friendly walk-through: welcome, pick an AI, how hard it should think, done. Apple Intelligence is offered on a Mac only.
    function openOnboarding(start) {
      const body = h("div", { className: "dia-sheet-body dia-onb" });
      openSheet("", body);
      sheetEl.dataset.onb = "1";
      sheetEl.classList.add("dia-onb-sheet");
      sheetEl.prepend(h("div", { className: "dia-onb-aura" }));
      const dotsEl = h("div", { className: "dia-onb-steps" }, ...[0, 1, 2, 3].map(() => h("i")));
      body.before(dotsEl); // outside the body, so the active dot can stretch smoothly from step to step
      let stage = 0;
      const show = (n, ...kids) => {
        body.dataset.dir = n < stage ? "back" : "fwd"; stage = n;
        [...dotsEl.children].forEach((d, i) => { d.className = i === n ? "on" : i < n ? "done" : ""; });
        body.replaceChildren(...kids);
        body.scrollTop = 0;
      };
      const hero = (t) => h("h1", { className: "dia-onb-hero", textContent: t });
      const sub = (t) => h("p", { className: "dia-onb-sub", textContent: t });
      const btn = (label, fn, primary) => h("button", { className: "dia-btn" + (primary ? " dia-primary" : ""), textContent: label, onclick: fn });
      const ghost = (label, fn) => h("button", { className: "dia-onb-ghost", textContent: label, onclick: fn });
      const nav = (...b) => h("div", { className: "dia-onb-nav" }, ...b);
      const mark = () => h("div", { className: "dia-onb-mark" }, icon("chat"));
      const tile = (ico) => h("span", { className: "dia-onb-tile" }, icon(ico));
      const ptile = (key) => { const t = h("span", { className: "dia-onb-tile dia-logo" }, key === "+" ? icon("plus") : logoSvg(key)); if (LOGOS[key]?.c) t.style.color = LOGOS[key].c; return t; };
      const row = (ico, title, text) => h("div", { className: "dia-onb-row" }, tile(ico), h("div", {}, h("b", { textContent: title }), h("span", { textContent: text })));
      const card = (key, title, text, fn, badge) => h("button", { className: "dia-onb-card", onclick: fn },
        ptile(key),
        h("span", { className: "dia-onb-card-text" }, h("b", {}, title, ...(badge ? [h("em", { textContent: badge })] : [])), h("span", { textContent: text })),
        icon("chev"));
      const added = () => (store.models().length ? [h("div", { className: "dia-note dia-onb-added", textContent: "Added: " + store.models().map((m) => m.name).join(", ") })] : []);
      let pickStep, afmStep, prefsStep, doneStep, modelAddedStep;

      const welcome = () => show(0, mark(),
        hero("Meet your new sidebar"),
        sub("Chat with any page, right next to it. Summarize, fact-check or dig deeper without leaving the tab."),
        h("div", { className: "dia-onb-rows" },
          row("page", "Knows the page you're on", "Drag in tabs, files or selected text for more context."),
          row("globe", "Searches only when you ask", "Press the globe and it looks things up, with sources."),
          row("spark", "Your AI, your choice", HAS_APPLE ? "Private on your Mac, or Gemini, Claude and GPT." : "Gemini, Claude, GPT or a model on this computer. Switch any time.")),
        nav(ghost("Skip for now", () => closeSheet()), btn("Let's go", () => pickStep(), true)));

      pickStep = () => {
        const again = () => pickStep();
        const preset = (pr) => () => renderCustomForm(body, null, (entry) => modelAddedStep(entry), again, pr);
        const haveOne = HAS_APPLE || store.models().length > 0;
        show(1, hero("Who do you want to chat with?"), sub("Pick one to start. You can add more and switch any time."),
          h("div", { className: "dia-onb-cards" },
            ...(HAS_APPLE ? [card("apple", "Apple Intelligence", "Private and free. Runs on this Mac and nothing leaves it.", () => afmStep(), "On your Mac")] : []),
            card("gemini", "Google Gemini", "Fast and capable. Needs a free API key from Google AI Studio.", () => renderGeminiForm(body, null, (entry) => modelAddedStep(entry), again), HAS_APPLE ? "" : "Easiest start"),
            card("claude", "Claude", "Connect with an Anthropic API key and pick from your Claude models.", preset(CLAUDE_PRESET)),
            card("openai", "OpenAI · ChatGPT API", "Use an OpenAI platform API key and list the models it can use.", preset(OPENAI_PRESET)),
            card("deepseek", "DeepSeek", "A ready-to-go DeepSeek API setup with model discovery.", preset(DEEPSEEK_PRESET)),
            card("ollama", "Ollama", `Run models locally on ${THIS_DEVICE}. No cloud API key needed.`, preset(OLLAMA_PRESET), "Private"),
            card("+", "Something else", "LM Studio, OpenRouter, or any OpenAI-compatible server.", preset(undefined))),
          ...added(),
          nav(ghost("Back", welcome), haveOne ? btn("Continue", () => prefsStep(), true) : ghost("Skip for now", () => closeSheet())));
      };

      modelAddedStep = (entry) => show(1, h("div", { className: "dia-onb-check" }, icon("check")),
        hero(`${entry.name} is ready`),
        sub("Add another if you like. You can switch models any time from the top of the sidebar."),
        ...added(),
        nav(ghost("Add another", () => pickStep()), btn("Continue", () => prefsStep(), true)));

      afmStep = async () => { // only reachable on a Mac
        const fm = pref("appleengine", "auto") === "afm" ? "none" : await fmState(true);
        const use = nav(ghost("Back", () => pickStep()), btn("Use Apple Intelligence", () => { setPref("activemodel", "apple"); refreshModel(); afmOkAt = 0; ensureAfm(); prefsStep(); }, true));
        if (fm === "ready") { // macOS 27 with Apple's terms accepted: nothing to set up
          show(1, ptile("apple"), hero("Apple Intelligence"),
            sub("It's built into this Mac and ready to use. There's nothing to install, and nothing leaves your computer."), use);
          return;
        }
        if (fm === "terms") {
          show(1, ptile("apple"), hero("One step for Apple Intelligence"),
            sub("It's built into this Mac, with nothing to install. Apple asks you to accept its terms once first: run this in Terminal (it asks for your Mac's password), read them, and agree if you're happy with them."),
            fmSetup(() => afmStep()),
            h("div", { className: "dia-note dia-onb-added", textContent: "Already using AFM Server? That keeps working until then." }), use);
          return;
        }
        const st = h("div", { className: "dia-onb-status" }, h("i"), h("span", { textContent: "Not checked yet" }));
        st.dataset.kind = "idle";
        const setSt = (kind, text) => { st.dataset.kind = kind; st.lastChild.textContent = text; };
        const test = btn("Test connection", async () => {
          test.disabled = true; setSt("busy", "Checking…");
          const b = afmModel();
          try { await httpGet(b.base + "/models", b.key ? { authorization: `Bearer ${b.key}`, "x-api-key": b.key } : {}); setSt("ok", "Connected. AFM Server is running."); }
          catch (e) { if (e instanceof TypeError || /timed out/i.test(String(e.message))) setSt("bad", "Couldn't reach AFM Server. Open it, then test again."); else setSt("ok", "AFM Server answered, so it's running."); }
          test.disabled = false;
        });
        show(1, ptile("apple"), hero("Apple Intelligence"),
          sub("It runs on your Mac, so nothing leaves your computer. From macOS 27 it's built in. On macOS 26 it goes through a free app, AFM Server: open it (the lightning bolt in your menu bar), then test the connection."),
          h("div", { className: "dia-onb-center" }, test, st),
          h("div", { className: "dia-note dia-onb-added", textContent: "Needs a Mac with Apple Silicon and Apple Intelligence turned on. If you changed AFM Server's address or key, set them under Apple Intelligence in the mod's settings." }), use);
      };

      prefsStep = () => show(2, hero("How hard should it think?"),
        sub("Quick answers, or slower and more careful ones. You can change this any time from the model menu."),
        effortControl(),
        h("div", { className: "dia-onb-callout" }, tile("globe"), h("span", { textContent: "Web search stays off until you press the globe. It never goes online on its own." })),
        nav(ghost("Back", () => pickStep()), btn("Finish", () => doneStep(), true)));

      doneStep = () => show(3, h("div", { className: "dia-onb-check" }, icon("check")),
        hero("You're all set"),
        sub("Here's the short version."),
        h("div", { className: "dia-onb-rows" },
          h("div", { className: "dia-onb-row" }, tile("sidebar"), h("div", {}, h("b", {}, "Press ", h("kbd", { textContent: SHORTCUT }), " any time"), h("span", { textContent: "Shows or hides the sidebar." }))),
          row("chat", "Switch models or effort", "Use the pill at the top left."),
          row("drop", "Add context", "Drag in tabs, files or selected text.")),
        nav(btn("Start chatting", () => { closeSheet(); focusInput(); }, true)));

      if (start === "pick") pickStep(); else if (start === "apple") afmStep(); else welcome();
    }

    // keepSplit: re-attach the other split pane(s) as locked pills. open() passes false because it
    // re-detects the split itself right after.
    function newChat(keepSplit = true) {
      ctrl?.abort();
      gen++;
      page = null; convo = []; refs = []; queue = []; started = false; generating = false; trail = []; puzzleFacts = toldAnswers = "";
      webOfferAt = -99; webNoThanks = 0; webTurnedOff = false;
      chatId = null; chatTitle = ""; pageRefPromoted = false; usePage = !!srcUrl() && bool("attachpage", true); skill = null; formats = []; manage = false; webOn = false;
      memChat = true; memAsk = false; memFacts = memPages = ""; refreshMemory(); // memory paused for one chat comes back with the next
      closePop(); closePicker(); closeHMenu(); closeSheet(); clearNote(); clearWebStatus();
      if (input) { input.value = ""; autosize(); }
      logEl.replaceChildren();
      setBusy(false);
      renderEmpty();
      updateTitle();
      renderPills();
      if (keepSplit) {
        const others = members.filter((t) => t !== src && t.linkedBrowser && gBrowser.tabs.includes(t));
        members = [src, ...others];
        others.forEach((t) => addTab(t, true));
      }
      focusInput();
    }

    // Called on any top-level navigation in the source tab (including YouTube's in-page video
    // switches). A different page/video starts a fresh chat (the old one stays in History);
    // otherwise just refresh the page attachment card.
    function refreshAttach() { if (closed) return; if (!started) { renderPills(); if ((src.label || "") !== emptyLabel) renderEmpty(); } else updateWebBtn(); }
    // "Attach the current page automatically" changed in settings: applies right away to a chat that hasn't started
    function applyAttachPref() { if (closed || started) return; usePage = !!srcUrl() && bool("attachpage", true); renderPills(); }
    // "Summarize automatically" also applies when you move to another page (or video) with the sidebar open, once it has loaded
    function autoSummarizeNav() {
      const mode = pref("autosummarize", "youtube");
      if (mode === "false" || closed || !panel || panel.hidden || userHidden || !bool("setupdone", false) || activeModel().noModel) return;
      const key = srcKey();
      if (!srcUrl() || key === lastAutoKey || !(mode === "true" || (mode === "youtube" && isVid()))) return;
      lastAutoKey = key;
      let tries = 0;
      const tick = () => {
        if (closed || srcKey() !== key || started || busy) return;
        let loading = false;
        try { loading = !!src.linkedBrowser?.webProgress?.isLoadingDocument; } catch {}
        if (loading && ++tries < 25) { setTimeout(tick, 400); return; }
        runSkill(skillsFor(isVid())[0]);
      };
      setTimeout(tick, 600);
    }
    function onNav() {
      if (closed) return;
      const key = srcKey();
      if (key === lastKey) { refreshAttach(); return; }
      lastKey = key;
      setTimeout(autoSummarizeNav, 0);
      if (started || convo.length || page) newChat();
      else { usePage = !!srcUrl() && bool("attachpage", true); logEl?.querySelector(".dia-empty") && (logEl.replaceChildren(), renderEmpty()); renderPills(); }
    }

    function build() {
      ensureDock();
      modelBtnEl = h("button", { className: "dia-modelbtn", onclick: (e) => { e.stopPropagation(); openModelMenu(); } }, h("span", { className: "dia-modelname" }), icon("chev"));
      const head = h("div", { className: "dia-head" },
        h("div", { className: "dia-head-left" },
          h("button", { className: "dia-icon dia-new", title: "New chat", onclick: () => swapLog(() => newChat()) }, icon("new")),
          modelBtnEl),
        h("div", { className: "dia-head-right" },
          memBtnEl = h("button", { className: "dia-icon dia-membtn", onclick: () => toggleMemChat() }, icon("memory")),
          h("button", { className: "dia-icon dia-layout", title: "Chat history, Skills and Memory", onclick: (e) => { e.stopPropagation(); openHeaderMenu(); } }, icon("sidebar"), icon("chevs")),
          h("button", { className: "dia-icon dia-close", title: `Hide (${SHORTCUT}), your chat is kept for this tab`, onclick: () => dismiss() }, icon("close"))));
      refreshModel();
      logEl = h("div", { className: "dia-log" });
      cardsEl = h("div", { className: "dia-cards" });
      pillsEl = h("div", { className: "dia-pills" });
      input = h("textarea", { className: "dia-input", rows: 1, placeholder: "Ask a question about this page..." });
      input.addEventListener("input", () => { autosize(); updatePop(); updateSend(); });
      input.addEventListener("focus", () => { wantFocus = false; });
      input.addEventListener("blur", () => setTimeout(() => { if (pop && pop.trigger !== "plus") closePop(); }, 150));
      input.addEventListener("keydown", (e) => {
        if (pop) {
          if (e.key === "ArrowDown") { e.preventDefault(); movePop(1); return; }
          if (e.key === "ArrowUp") { e.preventDefault(); movePop(-1); return; }
          if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); pickPop(pop.sel[pop.idx]); return; }
          if (e.key === "Escape") { e.preventDefault(); closePop(); return; }
        }
        if (e.key === "Escape" && (sheetEl || hmenuEl)) { e.preventDefault(); closeSheet(); closeHMenu(); return; }
        if (e.key === "Enter" && !e.isComposing) {
          // default: Enter sends, Shift+Enter adds a line. With "Enter sends" off it is ⌘/Ctrl+Enter that sends.
          const send = bool("entersends", true) ? !e.shiftKey : e.metaKey || e.ctrlKey;
          if (send) { e.preventDefault(); e.stopPropagation(); submit(); }
        }
      });
      input.addEventListener("paste", (e) => {
        const fs = [...(e.clipboardData?.files || [])];
        if (fs.length) { e.preventDefault(); addFiles(fs); }
      });
      sendBtn = h("button", { className: "dia-send", onclick: () => (busy && !hasNewContent() ? stop() : submit()) });
      sendBtn.addEventListener("mousedown", (e) => e.preventDefault()); // keep typing focus in the box after sending
      const addBtn = h("button", { className: "dia-icon dia-add", title: "Attach files, add tabs, Skills", onclick: (e) => { e.stopPropagation(); plusMenu(); } }, icon("plus"));
      webBtnEl = h("button", { className: "dia-icon dia-webbtn", title: "Let the assistant search the internet. Without it, it only uses links on the page you're on.", onclick: () => setWeb(!webOn) }, icon("globe"));
      webBtnEl.setAttribute("aria-label", "Toggle web search");
      webBtnEl.setAttribute("aria-pressed", "false");
      const tabsBtn = h("button", { className: "dia-icon dia-tabsbtn", title: "Add tabs and page links as context", onclick: (e) => { e.stopPropagation(); if (picker) closePicker(); else openPicker("tabs"); } }, icon("tabs"));
      const camBtn = h("button", { className: "dia-icon dia-cam", title: "Capture this page", onclick: () => addCapture() }, icon("camera"));
      for (const b of [addBtn, tabsBtn, webBtnEl, camBtn]) b.addEventListener("mousedown", (e) => e.preventDefault()); // keep typing focus in the box
      composerEl = h("div", { className: "dia-composer" }, cardsEl, pillsEl, input,
        h("div", { className: "dia-row" }, h("div", { className: "dia-row-left" }, addBtn, tabsBtn, webBtnEl), h("div", { className: "dia-row-right" }, camBtn, sendBtn)));
      const dropzone = h("div", { className: "dia-dropzone" }, icon("drop"), h("span", { textContent: "Drop to add as context" }), h("small", { textContent: "Files, tabs or tab groups" }));
      // scrolled up while there's more below (an answer still being written, say): a small arrow brings you back down
      const jumpBtn = h("button", { className: "dia-jump", type: "button", title: "Jump to latest", onclick: () => scrollDown(true) }, icon("chev"));
      let jumpRaf = 0;
      const updateJump = () => { jumpRaf = 0; jumpBtn.classList.toggle("dia-show", logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight > 160); };
      const queueJump = () => { if (!jumpRaf) jumpRaf = requestAnimationFrame(updateJump); };
      logEl.addEventListener("scroll", () => { queueJump(); hideCite(true); }, { passive: true });
      try { new MutationObserver(queueJump).observe(logEl, { childList: true, subtree: true, characterData: true }); } catch {}
      const footEl = h("div", { className: "dia-foot" }, jumpBtn, composerEl);
      panel = h("div", { className: "dia-panel", hidden: true }, head, logEl, footEl, dropzone);
      // when the message box grows (a long message, attachments), the chat it pushes up stays pinned to the newest message
      let measureTimer = 0, footH = -1;
      const measure = () => {
        measureTimer = 0;
        const wait = (input?._settleAt || 0) - performance.now();
        if (wait > 0) { measureTimer = setTimeout(measure, wait + 16); return; } // still growing: once, when it has settled
        const fh = Math.ceil(footEl.getBoundingClientRect().height);
        if (fh === footH) return;
        const grew = footH < 0 ? 0 : Math.max(0, fh - footH);
        footH = fh;
        // the chat has already lost that much height, so it was at the bottom if it is within that much more of it now
        if (logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 80 + grew) scrollDown(false);
      };
      try { new ResizeObserver(() => { if (!measureTimer) measureTimer = setTimeout(measure, 0); }).observe(footEl); } catch {}
      // drag files, tabs (from the tab strip or Zen's sidebar) or whole tab groups onto the sidebar
      const over = (e) => {
        if (!isDroppable(e)) return;
        e.preventDefault();
        // "copy" matters: a tab drag that ends with dropEffect "none" makes the browser tear the tab out into a new window
        try { e.dataTransfer.dropEffect = "copy"; } catch (err) {}
        panel.classList.add("dia-drop");
      };
      panel.addEventListener("dragenter", over);
      panel.addEventListener("dragover", over);
      panel.addEventListener("dragleave", (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove("dia-drop"); });
      panel.addEventListener("drop", async (e) => {
        panel.classList.remove("dia-drop");
        if (!isDroppable(e)) return;
        e.preventDefault();
        e.stopPropagation();
        const dt = e.dataTransfer;
        const { tabs, groups } = tabsFromDrop(dt);
        const files = [...(dt.files || [])];
        for (const g of groups) addGroup(g);
        tabs.forEach((t) => addTab(t)); // cards appear at once and read in parallel
        if (files.length) await addFiles(files);
        if (!tabs.length && !groups.length && !files.length) flashNote("Drop a file, or drag a tab onto the sidebar.");
        focusInput();
      });
      panelsEl.append(panel);
      setBusy(false);
    }

    // open an empty chat; the page is attached as a pill, nothing is read or sent until you ask
    function open() {
      if (!panel) build();
      if (provider() === "apple") ensureAfm(); // start its server in the background now, so it's ready by the time you've typed
      newChat(false);
      lastKey = srcKey();
      lastAutoKey = lastKey; // this page is handled just below (open), so the navigation hook leaves it alone
      userHidden = false;
      sync();
      focusInput();
      const splitDone = attachSplitTabs(); // grab the other split pane(s), if any
      const mode = pref("autosummarize", "youtube"); // "true" = always, "youtube" = only on videos
      const needSetup = !bool("setupdone", false);
      if (needSetup) setTimeout(() => { if (!closed && panel && !panel.hidden && !sheetEl) openOnboarding(); }, 300); // first run: the setup guide
      if (!needSetup && !activeModel().noModel && srcUrl() && (mode === "true" || (mode === "youtube" && isVid()))) {
        const first = skillsFor(isVid())[0];
        splitDone.then(() => { if (!closed && !started && !busy) runSkill(first); });
      }
    }

    // ----- visibility: the sidebar shows only while its tab (or a split sibling) is on screen -----
    function sync() {
      if (!panel || closed) return;
      const want = !userHidden && isMember(gBrowser.selectedTab) && tabHasPage(gBrowser.selectedTab);
      if (!want && userHidden && closingDock()) { updateDock(); return; } // sliding out: it's hidden when the slide ends
      const was = panel.hidden;
      panel.hidden = !want;
      if (want && was) { autosize(); if (wantFocus) focusInput(); }
      updateDock();
    }
    // hiding on purpose (the shortcut, the button, the close button) slides the chat out
    function dismiss() {
      userHidden = true; hideCite(true); closePop(); closePicker(); closeHMenu();
      animateDock = false;
      if (!(motionOK() && dock && !dock.hidden && !dock.classList.contains("dia-float"))) { sync(); return; }
      animateDockOut(() => { if (userHidden && panel) panel.hidden = true; }, () => !closed && !userHidden && isMember(gBrowser.selectedTab));
      syncButton();
    }
    function restore() { userHidden = false; animateDock = true; sync(); animateDock = false; focusInput(); renderEmpty(); }

    function close(immediate) {
      if (closed) return;
      closed = true;
      if (!immediate) animateDock = true;
      hideCite(true);
      gen++;
      ctrl?.abort();
      closePop(); closePicker();
      closeHMenu();
      try { mm?.removeMessageListener(SEL_MSG, onSelection); } catch {}
      sessions.delete(src);
      panel?.remove();
      updateDock();
      animateDock = false;
    }

    self = {
      open, sync, dismiss, restore, close, onNav, refreshAttach, applyAttachPref, refreshModel, refreshMemory, addRef, startOnboarding: () => openOnboarding(),
      has: (t) => isMember(t),
      get src() { return src; },
      get visible() { return !!panel && !panel.hidden && !userHidden; }, // (still on screen while sliding out, but not "open")
    };
    return self;
  }

  // ---------- window-level wiring ----------
  const paneVisible = (t) => {
    const b = t?.linkedBrowser;
    if (!b) return false;
    if (t === gBrowser.selectedTab) return true;
    const box = b.closest(".browserSidebarContainer") || b;
    const cs = getComputedStyle(box);
    const r = box.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 100 && r.height > 100;
  };
  const current = () => [...sessions.values()].find((x) => x.has(gBrowser.selectedTab));

  // open (or reveal) the sidebar on the current tab; returns its session
  function ensureSession() {
    const tab = gBrowser.selectedTab;
    if (!tabHasPage(tab)) return null; // no page, no sidebar
    let s = sessions.get(tab) || current();
    if (s) { if (!s.visible) s.restore(); return s; }
    s = makeSession(tab);
    sessions.set(tab, s);
    s.open();
    return s;
  }
  function toggle() {
    if (stale()) return; // an older copy — the newest one handles the shortcut
    animateDock = true; // opening or closing on purpose: the page eases instead of snapping
    try {
      const tab = gBrowser.selectedTab;
      const s = sessions.get(tab) || current();
      if (s && s.visible) return s.dismiss();
      if (!tabHasPage(tab)) { nudgeButton(); return; } // new tab, blank or internal page: nothing to chat about
      if (s) return s.restore(); // hidden chats come back as they were
      ensureSession();
    } catch (e) { console.error("[dia-sidebar] couldn't open the sidebar:", e); }
    finally { animateDock = false; } // only this open/close animates, never a later tab switch
  }
  // "Ask Chat about selection" from the page's context menu
  function askAbout(text) {
    if (stale() || !text) return;
    const s = ensureSession();
    s?.addRef(text.slice(0, 8000));
  }

  const onKey = (e) => {
    if (stale()) return;
    if (isToggleKey(e)) {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) toggle(); // holding the shortcut auto-repeats — only act on the first press
    }
  };
  const syncAll = () => { sessions.forEach((x) => x.sync()); syncButton(); updateDock(); }; // the button reflects "is there a page?" even before any sidebar exists
  // "Run the setup guide again" in the settings. It deletes the models you added and their keys, so it asks first. Sine ticks the box
  // itself and never looks at the pref again, so the box is cleared here: left ticked, the next click would do nothing.
  function askResetSetup() {
    for (const win of Services.wm.getEnumerator("navigator:browser")) for (const t of win.gBrowser?.tabs || []) {
      try {
        const b = t.linkedBrowser;
        if (!b.currentURI?.spec.startsWith("about:preferences")) continue;
        const row = b.contentDocument?.getElementById((PREF + "rerunsetup").replaceAll(".", "-"));
        if (row) { row.removeAttribute("checked"); const box = row.querySelector("checkbox"); if (box) box.checked = false; }
      } catch {}
    }
    const at = Services.wm.getMostRecentWindow("navigator:browser") || window;
    if (Services.prompt.confirm(at, "Run the setup guide again?", "This removes the models you added, along with their API keys. Your chats and Skills stay.")) resetSetup();
  }
  // forget the models you added and show the setup guide again
  async function resetSetup() {
    if (stale()) return;
    try {
      await store.saveModels([]);
      setPref("activemodel", HAS_APPLE ? "apple" : "");
      Services.prefs.setBoolPref(PREF + "setupdone", false);
      sessions.forEach((x) => x.refreshModel());
      if (window === Services.wm.getMostRecentWindow("navigator:browser")) ensureSession()?.startOnboarding(); // shows at once when a page is open, else on the next open
    } catch (e) { console.warn("[dia-sidebar] run setup again", e); }
  }
  const onSelect = () => { syncAll(); setTimeout(syncAll, 120); setTimeout(syncAll, 450); memWatch(); };
  const onTabClose = (e) => sessions.get(e.target)?.close(true);
  const onResize = () => syncAll();

  window.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", onResize);
  window.addEventListener("fullscreen", onResize);
  gBrowser.tabContainer.addEventListener("TabSelect", onSelect);
  gBrowser.tabContainer.addEventListener("TabClose", onTabClose);
  // settings take effect immediately (side, text size, colours, search mode, URL bar button…)
  const prefObserver = { observe(_s, _t, data) {
    try {
      if (data === PREF + "rerunsetup") { // only when the box is ticked, not when it is cleared again (that used to run the reset a second time)
        if (bool("rerunsetup", false)) { try { Services.prefs.setBoolPref(PREF + "rerunsetup", false); } catch {} setTimeout(askResetSetup, 0); } // after Sine has finished with the click
        return;
      }
      if (/\.(?:appleengine|afmautostart|server|apikey)$/.test(data)) afmOkAt = 0; // how Apple Intelligence is reached has changed: look again
      syncAll(); sessions.forEach((s) => { s.refreshAttach(); s.refreshModel(); s.refreshMemory(); }); applyUrlbarPref();
      if (data === PREF + "attachpage") sessions.forEach((s) => s.applyAttachPref());
      if (data === PREF + "memory" || data === PREF + "memorypages") memWatch();
    } catch (e) { console.warn("[dia-sidebar] settings", e); }
  } };
  try { Services.prefs.addObserver(PREF, prefObserver); } catch (e) { console.warn("[dia-sidebar] settings observer", e); }
  try { Services.prefs.addObserver("zen.tabs.vertical", prefObserver); } catch (e) { console.warn("[dia-sidebar] tab sidebar observer", e); } // follow the tab sidebar when it switches sides

  const progressListener = {
    onLocationChange(browser, webProgress) {
      try {
        if (!webProgress.isTopLevel) return;
        const tab = gBrowser.getTabForBrowser(browser);
        sessions.get(tab)?.onNav(); // includes YouTube's in-page (same-document) video switches
        if (tab === gBrowser.selectedTab) { syncAll(); memWatch(); } // leaving for a new tab / internal page hides the sidebar
      } catch (e) { console.warn("[dia-sidebar] location listener", e); }
    },
  };
  gBrowser.addTabsProgressListener(progressListener);

  // ---------- Memory: the pages you spend time on ----------
  // A page counts once it has been the tab in front for a few seconds, not on the way past it. Its title, its own description and its
  // opening lines are read here, and nothing is sent anywhere. Pages with a password box are left out, like sign-in pages.
  const MEMO_MSG = "dia-sidebar:memo";
  function memoInContent() {
    const d = content.document, meta = (s) => d.querySelector(s)?.getAttribute("content")?.replace(/\s+/g, " ").trim() || "";
    let text = "", pw = false;
    try {
      const root = d.querySelector("article") || d.querySelector("main, [role=main]") || d.body;
      text = [...(root?.querySelectorAll("p") || [])].slice(0, 60).map((p) => p.textContent.replace(/\s+/g, " ").trim()).filter((t) => t.length > 60).slice(0, 4).join("\n").slice(0, 1500);
    } catch {}
    try { pw = !!d.querySelector("input[type=password]"); } catch {}
    sendAsyncMessage("dia-sidebar:memo", {
      url: d.location.href, title: d.title, pw, text,
      desc: meta('meta[name="description"]') || meta('meta[property="og:description"]') || meta('meta[name="twitter:description"]'),
      site: meta('meta[property="og:site_name"]'),
    });
  }
  function memRead(b) {
    return new Promise((resolve) => {
      let mm = null, timer = 0;
      try { mm = b.messageManager; } catch {}
      if (!mm) { resolve(null); return; }
      const done = (v) => { clearTimeout(timer); try { mm.removeMessageListener(MEMO_MSG, on); } catch {} resolve(v); };
      const on = (m) => done(m.data);
      timer = setTimeout(() => done(null), 3000);
      try {
        mm.addMessageListener(MEMO_MSG, on);
        mm.loadFrameScript("data:application/javascript;charset=utf-8," + encodeURIComponent(`(${memoInContent.toString()})()`), false);
      } catch { done(null); }
    });
  }
  const memSummary = (d) => {
    const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
    let s = clean(d.desc);
    if (s.length < 50) { const t = clean(d.text), sents = t.match(/[^.!?]+[.!?]+/g) || (t ? [t] : []); s = sents.slice(0, 2).join(" ").trim() || s; }
    return s.length > 280 ? s.slice(0, 280).replace(/\s+\S*$/, "") + "…" : s;
  };
  // The page in front and how long it has had your attention. A second only counts while this window is the active one and you've
  // used the keyboard or mouse in the last minute, so a tab left open while you're away earns nothing.
  let memCur = null; // { b, key, secs, done, savedAt, busy, timer }
  const memSeen = new Map(); // page -> when this window last kept it (coming back within 10 minutes isn't another visit)
  const memIdle = (() => { try { return Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService); } catch { return null; } })();
  const memAttending = () => { try { return Services.focus.activeWindow === window && (!memIdle || memIdle.idleTime < 60000); } catch { return true; } };
  function memWatch() {
    try {
      const b = gBrowser.selectedBrowser, url = b?.currentURI?.spec || "", key = !stale() && memoryPages() && memWorthy(url) ? memKey(url) : "";
      if (memCur && memCur.b === b && memCur.key === key) return; // the same page (a #hash that changed): keep counting
      memLeave();
      if (!key) return;
      memCur = { b, key, secs: 0, done: false, savedAt: -1, busy: false, timer: setInterval(memTick, 1000) };
    } catch (e) { console.warn("[dia-sidebar] memory", e); }
  }
  function memTick() {
    const c = memCur;
    if (!c) return;
    if (stale() || !memoryPages() || gBrowser.selectedBrowser !== c.b) { memLeave(); return; }
    if (!memAttending()) return;
    c.secs++;
    if (!c.done && !c.busy && c.secs >= MEM_DWELL) memKeep(c);
  }
  // leaving a page that was kept: the time spent on it since is added (it decides how long the page is kept, and ranks it in searches)
  function memLeave() {
    const c = memCur;
    memCur = null;
    if (!c) return;
    clearInterval(c.timer);
    const extra = c.savedAt >= 0 ? c.secs - c.savedAt : 0;
    if (extra >= 5) memory.change((m) => { const p = m.pages.find((x) => x.url === c.key); if (p) p.secs = Math.min(36000, (p.secs || 0) + extra); }).catch(() => {});
  }
  async function memKeep(c) {
    c.busy = true;
    try {
      const b = c.b;
      if (memKey(b.currentURI?.spec || "") !== c.key) { c.done = true; return; }
      if (b.webProgress?.isLoadingDocument && c.secs < MEM_DWELL + 20) return; // still loading: looked at again next second
      const d = await memRead(b);
      c.done = true; // one look per visit, whatever it finds
      if (!d || d.pw || memKey(d.url || "") !== c.key) return;
      const title = shortName(tidyTitle(d.title || b.contentTitle || ""), 140), summary = memSummary(d);
      if (memThin(c.key, title, summary, d.text)) return; // a front page, a feed, an error page, or next to no text
      const now = Date.now(), again = now - (memSeen.get(c.key) || 0) < 10 * 60000, secs = c.secs;
      memSeen.set(c.key, now);
      await memory.change((m) => {
        if (!memWorthy(c.key, m.blocked)) return;
        const i = m.pages.findIndex((p) => p.url === c.key), old = i >= 0 ? m.pages.splice(i, 1)[0] : null;
        m.pages.unshift(old ? { ...old, title, summary: summary || old.summary, site: d.site || old.site || "", last: now, n: (old.n || 1) + (again ? 0 : 1), secs: (old.secs || 0) + secs }
          : { url: c.key, title, site: d.site || "", summary, ts: now, last: now, n: 1, secs });
      });
      c.savedAt = secs;
    } catch (e) { console.warn("[dia-sidebar] memory: keeping a page", e); }
    finally { c.busy = false; }
  }
  memWatch(); // the page that is already open when the window starts
  const onTabAttr = (e) => sessions.get(e.target)?.refreshAttach();
  gBrowser.tabContainer.addEventListener("TabAttrModified", onTabAttr);

  // right-click selected text → "Ask Chat about selection"
  let ctxSel = "";
  const ctxMenu = document.getElementById("contentAreaContextMenu");
  let ctxItem = null;
  const onCtxShowing = (e) => {
    if (e.target !== ctxMenu || !ctxItem) return;
    try { ctxSel = (window.gContextMenu?.selectionInfo?.fullText || window.gContextMenu?.selectionInfo?.text || "").trim(); } catch { ctxSel = ""; }
    ctxItem.hidden = !ctxSel;
  };
  try {
    if (ctxMenu) {
      ctxItem = document.createXULElement("menuitem");
      ctxItem.id = "dia-sidebar-ask";
      ctxItem.setAttribute("label", "Ask Chat about selection");
      ctxItem.hidden = true;
      ctxItem.addEventListener("command", () => askAbout(ctxSel));
      const after = document.getElementById("context-searchselect") || document.getElementById("context-selectall");
      ctxMenu.insertBefore(ctxItem, after ? after.nextSibling : null);
      ctxMenu.addEventListener("popupshowing", onCtxShowing);
    }
  } catch (e) { console.warn("[dia-sidebar] context menu item", e); }

  // Chat button inside the URL bar (Zen puts the URL bar at the top of the left sidebar). It also lights up
  // while the sidebar is open on this tab. If the URL bar can't be found, fall back to a toolbar button.
  let urlBtn = null, btnTimer = null;
  function syncButton() {
    try {
      // not "open": in compact mode Zen shows the tab sidebar while anything in it has an open attribute, and with the single toolbar
      // the URL bar (and this button) is in the tab sidebar, so opening the chat used to slide the tabs out too
      urlBtn?.toggleAttribute("dia-on", !!current()?.visible);
      const ok = tabHasPage(gBrowser.selectedTab);
      urlBtn?.toggleAttribute("disabled", !ok);
      urlBtn?.setAttribute("tooltiptext", ok ? `Chat with this page (${SHORTCUT})` : "Open a web page to chat with it");
    } catch (e) {}
  }
  function nudgeButton() { try { urlBtn?.setAttribute("nudge", ""); setTimeout(() => urlBtn?.removeAttribute("nudge"), 400); } catch {} }
  function mountUrlbarButton() {
    if (urlBtn?.isConnected) return true;
    const host = document.getElementById("page-action-buttons") || document.getElementById("urlbar-input-container");
    if (!host) return false;
    urlBtn = document.createXULElement("hbox");
    urlBtn.id = "dia-sidebar-urlbar";
    urlBtn.className = "urlbar-page-action urlbar-icon-wrapper";
    urlBtn.setAttribute("role", "button");
    urlBtn.setAttribute("tooltiptext", `Chat with this page (${SHORTCUT})`);
    const img = document.createXULElement("image");
    img.className = "urlbar-icon";
    urlBtn.append(img);
    urlBtn.addEventListener("click", (e) => { if (e.button === 0) { e.preventDefault(); e.stopPropagation(); toggle(); } });
    const star = document.getElementById("star-button-box");
    if (star && star.parentNode === host) host.insertBefore(urlBtn, star); else host.append(urlBtn);
    syncButton();
    return true;
  }
  function toolbarFallback() {
    try {
      const { CustomizableUI } = ChromeUtils.importESModule("resource:///modules/CustomizableUI.sys.mjs");
      if (!CustomizableUI.getWidget(ID)?.provider) {
        CustomizableUI.createWidget({
          id: ID, type: "button", label: "Chat sidebar", tooltiptext: `Chat with this page (${SHORTCUT})`,
          defaultArea: CustomizableUI.AREA_NAVBAR, onCommand(e) { e.target.ownerGlobal.__diaSidebar?.toggle(); },
        });
      }
    } catch (e) { console.warn("[dia-sidebar] toolbar button", e); }
  }
  function applyUrlbarPref() {
    if (!bool("urlbarbutton", true)) { urlBtn?.remove(); urlBtn = null; return; }
    if (!urlBtn?.isConnected) { try { mountUrlbarButton(); } catch (e) {} }
  }
  try {
    if (bool("urlbarbutton", true) && !mountUrlbarButton()) { // the URL bar may not be built yet this early in startup
      let tries = 0;
      btnTimer = setInterval(() => {
        let done = false;
        try { done = mountUrlbarButton(); } catch (e) { console.warn("[dia-sidebar] url bar button", e); }
        if (done || ++tries >= 20) { clearInterval(btnTimer); btnTimer = null; if (!done) toolbarFallback(); }
      }, 500);
    }
  } catch (e) { console.warn("[dia-sidebar] url bar button", e); toolbarFallback(); }

  window.__diaSidebar = {
    toggle,
    destroy() {
      for (const s of [...sessions.values()]) s.close(true);
      try { Services.prefs.removeObserver(PREF, prefObserver); } catch {}
      try { Services.prefs.removeObserver("zen.tabs.vertical", prefObserver); } catch {}
      if (btnTimer) clearInterval(btnTimer);
      memLeave();
      urlBtn?.remove();
      styleEl.remove();
      dock?.remove();
      ctxMenu?.removeEventListener("popupshowing", onCtxShowing);
      ctxItem?.remove();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("fullscreen", onResize);
      gBrowser.tabContainer.removeEventListener("TabSelect", onSelect);
      gBrowser.tabContainer.removeEventListener("TabClose", onTabClose);
      gBrowser.tabContainer.removeEventListener("TabAttrModified", onTabAttr);
      gBrowser.removeTabsProgressListener(progressListener);
      delete window.__diaSidebar;
    },
  };
  console.log(`[dia-sidebar] loaded v${VERSION} · ${ownSearch() ? "writes its own search queries" : "built-in model search"} (copy #${COPY} in this window${COPY > 1 ? " — older copies disabled" : ""})`);
  };

  // Sine runs scripts at the window's "load" event, which can be before the browser UI is built. Wait for it.
  (function boot(n) {
    let ready = false;
    try { ready = typeof gBrowser !== "undefined" && !!gBrowser?.tabContainer && !!document.getElementById("tabbrowser-tabpanels"); } catch (e) {}
    if (ready) {
      try { diaMain(); } catch (e) { console.error("[dia-sidebar] failed to start:", e); }
    } else if (n < 160) {
      setTimeout(() => boot(n + 1), 250);
    } else {
      console.error("[dia-sidebar] gave up waiting for the browser window to finish loading");
    }
  })(0);
})();
