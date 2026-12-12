// The URL hash stores a deflated, base64url-encoded stack.

import { isMonth } from "./stack.js";

const utf8 = new TextEncoder();
const text = new TextDecoder();
// NUL cannot begin a JSON document, so existing links need no version prefix.
const PACKED = 0;
const HEADER_BYTES = 3;
const TOOL_BYTES = 3;
const USAGES = [undefined, "t", "b", "r", "d"];
const FIRST_MONTH = 2000 * 12;
const MONTH_MASK = 0x1ff;

function monthCode(month) {
  const [year, part] = month.split("-").map(Number);
  return year * 12 + part - FIRST_MONTH;
}

function monthFromCode(code) {
  const month = FIRST_MONTH + code - 1;
  return `${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, "0")}`;
}

function pack(stack) {
  if (!Array.isArray(stack?.t) || !stack.t.length || stack.t.length > 300) return null;
  const { t: tools, ...metadata } = stack;
  const rows = new Uint8Array(HEADER_BYTES + TOOL_BYTES * tools.length);
  rows[0] = PACKED;
  new DataView(rows.buffer).setUint16(1, tools.length);
  const details = [];
  let packed = false;

  for (const [index, tool] of tools.entries()) {
    const id = TOOL_CODES.get(tool?.i);
    const usage = USAGES.indexOf(tool?.u);
    if (!id || !Number.isInteger(tool.r) || tool.r < 0 || tool.r > 5 || usage < 0) {
      details[index] = tool;
      continue;
    }

    const { i, r, u, f, m, ...extra } = tool;
    const month = isMonth(f) ? monthCode(f) : 0;
    const fits = month > 0 && month <= MONTH_MASK;
    if (f !== undefined && !fits) extra.f = f;
    if (Object.keys(extra).length) details[index] = { ...extra, m };
    else if (m !== undefined) details[index] = typeof m === "string" ? m : { m };

    // Store each byte in its own column so deflate sees repeated ratings and months together.
    const since = fits ? month : 0;
    const offset = HEADER_BYTES + index;
    rows[offset] = id;
    rows[offset + tools.length] = since;
    rows[offset + 2 * tools.length] = ((id >> 8) << 7) | ((since >> 8) << 6) | (r << 3) | usage;
    packed = true;
  }
  if (!packed) return null;
  if (details.length) metadata.t = details;
  if (!Object.keys(metadata).length) return rows;
  const tail = utf8.encode(JSON.stringify(metadata));
  const bytes = new Uint8Array(rows.length + tail.length);
  bytes.set(rows);
  bytes.set(tail, rows.length);
  return bytes;
}

function unpack(bytes) {
  if (bytes.length < HEADER_BYTES) throw new Error("Incomplete packed link");
  const count = new DataView(bytes.buffer).getUint16(1);
  const end = HEADER_BYTES + count * TOOL_BYTES;
  if (count > 300 || end > bytes.length) throw new Error("Invalid packed tool count");
  const { t: details = [], ...metadata } = end < bytes.length ? JSON.parse(text.decode(bytes.subarray(end))) : {};
  const t = Array.from({ length: count }, (_, index) => {
    const offset = HEADER_BYTES + index;
    const flags = bytes[offset + 2 * count];
    const id = ((flags & 0x80) << 1) | bytes[offset];
    const extra = details[index];
    if (!id) return extra;

    const i = TOOL_IDS[id - 1];
    const r = (flags >> 3) & 7;
    const usage = flags & 7;
    const month = ((flags & 0x40) << 2) | bytes[offset + count];
    if (!i || r > 5 || usage >= USAGES.length) throw new Error("Invalid packed tool");
    const tool = { ...(typeof extra === "string" ? { m: extra } : extra), i, r };
    if (usage) tool.u = USAGES[usage];
    if (month) tool.f = monthFromCode(month);
    return tool;
  });
  return { ...metadata, t };
}

const b64url = (bytes) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const unb64url = (s) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function encode(stack) {
  const compact = pack(stack);
  const json = utf8.encode(JSON.stringify(stack));
  const compress = (bytes) => pipe(bytes, new CompressionStream("deflate-raw"));
  const [legacy, packed] = await Promise.all([compress(json), compact && compress(compact)]);
  return b64url(packed && packed.length < legacy.length ? packed : legacy);
}

const MAX_LINK = 200_000;
const MAX_INFLATED = 1_000_000;

// A crafted link could inflate to gigabytes and freeze the tab, so stop early.
export async function decode(s) {
  if (s.length > MAX_LINK) throw new Error("Link too large");
  const reader = new Blob([unb64url(s)]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let size = 0;
  for (let r; !(r = await reader.read()).done; ) {
    size += r.value.length;
    if (size > MAX_INFLATED) { await reader.cancel(); throw new Error("Link too large"); }
    chunks.push(r.value);
  }
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  return bytes[0] === PACKED ? unpack(bytes) : JSON.parse(text.decode(bytes));
}

// Catalog numbers are part of published links. Append new IDs here without reordering or reusing slots.
const TOOL_IDS = `
  activepieces agent-tars agentmemory agentscope agno ai-sdk aider amp anthropic-api
  anthropic-skills antigravity anythingllm aqua-voice assemblyai augment-code autogen autogpt
  azure-ai-foundry baml base44 baseten beautiful-ai bedrock bmad bolt braintrust browser-use
  browserbase canva capcut captions cartesia cerebras character-ai chatbox chatgpt chatgpt-agent
  cherry-studio chroma chrome-devtools-mcp claude claude-agent-sdk claude-code claude-cowork
  claude-duet claude-mem cline cloudflare-ai coderabbit codex cognee comet comfyui composio
  conductor consensus context7 continue copilot copilotkit crawl4ai crewai crush cursor daytona
  deepagents deepeval deepgram deepinfra deepseek deerflow descript devin dia dify dots dspy
  duck-ai elevenlabs elicit exa fabric factory fal fastgpt fathom figma-make firebase-studio
  firecrawl fireflies firefly fireworks fish-audio flowise flux freepik gamma gemini gemini-api
  gemini-cli genspark get-shit-done github-copilot google-adk google-ai-studio goose gpt-image
  gpt-researcher gpt4all gradio grammarly granola greptile grok grok-bot grok-build grok-imagine
  groq gstack gumloop hailuo handy haystack hedra helicone hermes-agent heygen higgsfield hindsight
  huggingface hume ideogram instructor invokeai jan jasper jetbrains-air jules junie kagi-assistant
  khoj kilo-code kimi kiro kling krea krisp laminar langchain langflow langfuse langgraph langsmith
  le-chat leonardo letta librechat lindy litellm llama-cpp llamaindex lm-studio lobehub localai
  logfire lovable ltx-studio luma macwhisper magnific make manus mastra matt-pocock-skills meetily
  mem0 mempalace meta-ai meta-muse midjourney milvus mistral-api modal motion ms-agent-framework
  multica n8n nano-banana nanobot nanoclaw napkin nextchat notebooklm notion-ai ollama onyx
  open-interpreter open-notebook open-webui openai-agents-sdk openai-api openbot openclaw opencode
  openhands openrouter openspec openviking opik opusclip orca otter paperclip perplexity phoenix
  photoroom pi-agent pika pinecone pipedream playwright-mcp poe ponytail promptfoo pydantic-ai
  qdrant qodo qwen qwen-code ragas ragflow raycast read-ai reclaim recraft replicate replit repomix
  reve rtk runpod runway scispace seedance seedream sglang shortwave sillytavern sim smolagents
  sora spec-kit speechify stability strands strix suno superhuman supermemory superpowers
  superwhisper synthesia t3-code tabby tavily tldv together trae udio unsloth upscayl v0 veo
  vercel-skills vertex-ai vibe-kanban vibevoice vllm voicebox voiceink wan wandb warp weaviate
  whisper windsurf wispr-flow xai-api z-ai zapier zed zep
`.trim().split(/\s+/);
const TOOL_CODES = new Map(TOOL_IDS.slice(0, 511).map((id, index) => [id, index + 1]));
