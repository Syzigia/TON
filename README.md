<div align="center">

# TON

**The operating system for creative minds.**

A multi-agent AI workspace where creatives drop their files into a project and ask in plain language:
*"remove the background of hero.png and boost the contrast"*, *"merge these PDFs"*, *"transcribe this interview"*, *"build me a brand manual"*.
A coordinator agent plans the job, hands each step to a specialist agent, and writes the results back into the project workspace.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![Mastra](https://img.shields.io/badge/Mastra-agents-6d28d9)
![Convex](https://img.shields.io/badge/Convex-backend-ee342f)
![Clerk](https://img.shields.io/badge/Clerk-auth-6c47ff?logo=clerk)
![Azure OpenAI](https://img.shields.io/badge/Azure-OpenAI-0078d4)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

![TON landing page](docs/screenshots/hero.jpg)

</div>

> [!NOTE]
> TON was built as a commissioned project for **Syzygy**. They agreed to release it as open source. You can self-host it with your own accounts and API keys by following [Self-hosting](#self-hosting).

---

## Table of contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Self-hosting](#self-hosting)
  - [Prerequisites](#1-prerequisites)
  - [Clone & install](#2-clone--install)
  - [Convex](#3-convex)
  - [Clerk](#4-clerk)
  - [Azure OpenAI](#5-azure-openai)
  - [S3 / Cloudflare R2](#6-s3--cloudflare-r2)
  - [Optional services](#7-optional-services)
  - [Run it](#8-run-it)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [The media microservice](#the-media-microservice)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Features

### 🧠 Coordinator + specialist agents

You chat with one **Coordinator Agent**. It works out what you want, makes a short plan, and sends each step to the right specialist. Chained edits on the same file reuse each step's output, so you get **one final file** rather than a pile of intermediate copies. You only get multiple versions if you ask for variants.

| Agent | What it does |
| --- | --- |
| **Production** | Background removal, format conversion (WebP etc.), resizing / batch resizing, vectorization (SVG), AI upscaling, watermark proofs, print preflight checks, audio conversion |
| **Photos** | Brightness, contrast, temperature, tint, saturation, gamma, highlight/shadow recovery, sharpen, blur, vignette, grain, LUTs, B&W / sepia / negative / threshold, edge detection, blurry-photo detection, multi-step `photo-pipeline` |
| **PDF** | Merge, split, compress, PDF ↔ images, metadata editing, text extraction |
| **Audio / Video** | Transcription, highlight extraction, loudness normalization, silence removal, multi-step `audio-pipeline` |
| **Creative** | Trend research reports (PDF), programmatic visual moodboards, social-media copy packs, color-palette extraction & conversion, typography identification from images |
| **Brand Manual** | Generates full brand manuals (cover, essence, logo, color, typography, composition, applications, do's & don'ts) in several style packs (Swiss editorial, brutalist, …) |

### 🔁 Workflows (Mastra)

- `background-remove-enhance`: removes the background, then runs photo enhancement, as one fixed pipeline
- `brand-manual`: picks reference styles, generates the manual spec, and renders it as a Photo Studio document
- `search-trending` / `trending-research-report`: parallel research agents (projects, visual, industry, creative directions), then a writer, then a PDF
- `visual-moodboard`: researches inspiration, designs the board iteratively, and exports it to PDF with Puppeteer in a sandbox

### 🗂️ Project workspace

- Each project has a file workspace stored in S3 or R2, and uploads go straight from the browser with presigned URLs
- A live grid shows images, video, audio, PDFs and text, with previews, a lightbox and a full-screen player
- Realtime workspace events update the grid when an agent writes a file
- Chat history and memory are saved per project and chat, and you can resume a chat after a reload

### ✅ Human-in-the-loop approvals

Each tool has a risk level and policy. Destructive or expensive tool calls pause the run and show an **approval panel**. The run continues only after you approve or reject the call, and approvals expire automatically.

### 🎨 Photo Studio

A canvas editor built on Fabric.js that lives inside each project. It has layers, text, shapes, a pen tool, drawing, image adjustments, smart guides, undo/redo, keyboard shortcuts, Unsplash photo search, Iconify icon search, presets, and export. AI-generated brand manuals open here as editable documents.

### 📊 Observability & evals

- Token usage, file operations and session metrics are logged to Convex
- Mastra observability supports an optional cloud exporter and filters sensitive data out of traces
- `bun run eval:coordinator` runs a routing eval that checks whether the coordinator picks the right agent for a fixed set of prompts (in English and Spanish)

---

## Screenshots

| | |
| --- | --- |
| ![Hero](docs/screenshots/hero.jpg) | ![Production agent](docs/screenshots/production-agent.jpg) |
| ![Domain agents](docs/screenshots/domain-agents.jpg) | ![Photo agent](docs/screenshots/photo-agent.jpg) |

> The landing page also mentions *Finance* and *Growth* agents. They are roadmap ideas and are not built yet.

<!-- TODO: add screenshots of /dashboard, the project workspace + chat, and Photo Studio -->

---

## Architecture

```mermaid
flowchart LR
    U[User] -->|chat + uploads| UI[Next.js App Router<br/>dashboard · workspace · Photo Studio]
    UI -->|presigned PUT| S3[(S3 / R2<br/>project files)]
    UI -->|/api/chat stream| CO[Coordinator Agent]

    subgraph Mastra
      CO --> PR[Production]
      CO --> PH[Photos]
      CO --> PDF[PDF]
      CO --> AV[Audio/Video]
      CO --> CR[Creative]
      CO --> BM[Brand Manual]
      CO --> WF[[Workflows]]
    end

    PR & PH & PDF & CR & BM -->|read/write| S3
    PR & AV -->|HTTP + shared secret| MS[Media microservice<br/>bg removal · upscale · vectorize · audio]
    PDF & WF -->|code execution| VS[Vercel Sandbox]
    CR -->|search| EXA[Exa]
    Mastra -->|LLM calls| AZ[Azure OpenAI]
    Mastra -->|memory · threads · snapshots| CX[(Convex)]
    UI -->|projects · chats · approvals · events| CX
    UI -.auth.- CL[Clerk]
```

---

## Tech stack

- **Framework:** Next.js 16 (App Router, Turbopack, React Compiler), React 19, TypeScript
- **Agents:** [Mastra](https://mastra.ai) (agents, tools, workflows, memory, observability) and the Vercel AI SDK v6
- **LLMs:** Azure OpenAI (GPT‑5.x chat/mini/nano, o4‑mini), set up per deployment
- **Backend / DB:** [Convex](https://convex.dev), which stores app data and Mastra storage through `@mastra/convex`
- **Auth:** [Clerk](https://clerk.com)
- **Storage:** any S3-compatible bucket (Cloudflare R2 recommended)
- **Media:** sharp, @napi-rs/canvas, pdf-lib, pdfjs, pdfkit, Fabric.js, glfx
- **UI:** Tailwind CSS v4, shadcn/ui + Radix, GSAP, Three.js (the black hole on the landing page)
- **Search:** Exa (web research), Unsplash (photos), Iconify (icons)

---

## Self-hosting

### 1. Prerequisites

- **Node.js 22.x** (set in `package.json` `engines`)
- **[Bun](https://bun.sh)** (recommended, since the repo ships `bun.lock`). npm works too.
- Accounts for: **Convex**, **Clerk**, **Azure OpenAI**, and an **S3-compatible** bucket (Cloudflare R2's free tier works fine)
- Optional: Exa, Unsplash, Vercel (Sandbox), and the [media microservice](#the-media-microservice)

### 2. Clone & install

```bash
git clone https://github.com/Syzigia/TON.git
cd TON
bun install
cp .env.example .env.local
```

Fill in `.env.local` using the steps below.

### 3. Convex

```bash
npx convex dev
```

On the first run this asks you to log in and create a project. It then pushes the schema in `convex/schema.ts` and writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` into `.env.local`. Keep it running while you develop.

The server also needs admin access for Mastra storage:

1. Open the Convex dashboard, go to your project, then **Settings → Deploy Keys**, and generate a **development** deploy key.
2. In `.env.local`, set:
   ```env
   CONVEX_URL=<same value as NEXT_PUBLIC_CONVEX_URL>
   CONVEX_DEPLOY_KEY=dev:your-deployment|xxxxxxxx
   ```

### 4. Clerk

1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Copy the keys into `.env.local`:
   ```env
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...
   ```

> Without these keys, Clerk starts in *keyless mode* with temporary dev keys. That's enough to browse the landing page, and you can claim the generated app later.

### 5. Azure OpenAI

Every agent runs on Azure OpenAI deployments. In [Azure AI Foundry](https://ai.azure.com), create a resource and deploy these models. The names below are the defaults the code expects:

| Deployment name | Used by | Override variable |
| --- | --- | --- |
| `gpt-5.3-chat` | Coordinator, Brand Manual | `AZURE_GPT_5_3_CHAT_DEPLOYMENT` |
| `gpt-5.4-mini` | Photos, Creative, Audio/Video | `AZURE_GPT_5_4_MINI_DEPLOYMENT` |
| `gpt-5.4-nano` | Production, PDF | `AZURE_GPT_5_4_NANO_DEPLOYMENT` |
| `gpt-5-mini` | Memory / helpers | `AZURE_GPT_5_MINI_DEPLOYMENT` |
| `o4-mini` | Reasoning helpers | `AZURE_O4_MINI_DEPLOYMENT` |

```env
AZURE_API_KEY=...
AZURE_RESOURCE_NAME=my-resource   # the "my-resource" in https://my-resource.openai.azure.com
```

If your deployments have different names, set the override variables. Don't add inline `#` comments on those lines. If some models live in a second Azure resource, use `AZURE_DIRECT_BASE_URL` and `AZURE_DIRECT_API_KEY`.

### 6. S3 / Cloudflare R2

1. Create a bucket and an API token with read/write access to it.
2. Fill in:
   ```env
   S3_BUCKET=ton-workspaces
   S3_REGION=auto
   S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   S3_PREFIX=dev
   ```
3. **Set CORS on the bucket.** Browser uploads use presigned `PUT` URLs, so they fail without it. Copy the policy from [`R2_CORS_POLICY.txt`](R2_CORS_POLICY.txt) and add your own origins (`http://localhost:3000`, your production domain).
4. Optional: upload the reference library the Brand Manual agent uses:
   ```bash
   node scripts/upload-brand-manual-references.mjs
   ```

### 7. Optional services

| Feature | What to set |
| --- | --- |
| Trend research, moodboards (Creative agent) | `EXA_API_KEY` from [exa.ai](https://exa.ai) |
| Photo Studio photo search, report imagery | `UNSPLASH_API_KEY` (an Unsplash *Access Key*) |
| PDF sandbox, moodboard PDF export | [Vercel Sandbox](https://vercel.com/docs/vercel-sandbox). Run `vercel link && vercel env pull` to get a `VERCEL_OIDC_TOKEN` |
| Background removal, upscaling, vectorizing, all audio/video tools | `AUDIO_VIDEO_SERVICE_URL` + `INTERNAL_SECRET` (see [the media microservice](#the-media-microservice)) |
| Mastra cloud tracing | `MASTRA_OBSERVABILITY_TOKEN` |

### 8. Run it

```bash
# terminal 1: keep Convex functions and schema in sync
bun run convex:dev

# terminal 2: the app
bun run dev
```

Open **http://localhost:3000**, sign in, create a project, upload a few files, and start chatting.

#### Mastra Studio (optional)

To test agents and workflows on their own, without the web UI:

```bash
cp .env.mastra.local.example .env.mastra.local
bun run mastra:dev:local      # loads .env, .env.local and .env.mastra.local
```

Then open **http://localhost:4111**. With `MASTRA_STUDIO_LOCAL_FS=1`, agents read and write a local folder instead of S3.

---

## Environment variables

[`.env.example`](.env.example) documents every variable. Here's a summary:

| Variable | Required | Purpose |
| --- | :-: | --- |
| `AZURE_API_KEY`, `AZURE_RESOURCE_NAME` | ✅ | LLM access for all agents |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | ✅ | Authentication |
| `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_URL`, `CONVEX_DEPLOY_KEY` | ✅ | Database + Mastra storage |
| `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_PREFIX` | ✅ | Project file workspaces |
| `AUDIO_VIDEO_SERVICE_URL`, `INTERNAL_SECRET` | ◻️ | Media microservice |
| `EXA_API_KEY` | ◻️ | Web research |
| `UNSPLASH_API_KEY` | ◻️ | Stock photos |
| `VERCEL_OIDC_TOKEN` | ◻️ | Vercel Sandbox |
| `MASTRA_OBSERVABILITY_TOKEN` | ◻️ | Cloud tracing |
| `ENABLE_WORKING_MEMORY`, `ENABLE_OBSERVATIONAL_MEMORY`, `OBSERVATIONAL_MEMORY_MODEL` | ◻️ | Experimental memory features |
| `PHOTOS_AGENT_MODEL`, `AUDIO_VIDEO_AGENT_MODEL`, `COORDINATOR_GUARDRAIL_MODEL`, … | ◻️ | Per-agent model overrides (`azure-openai/<deployment>`) |

---

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Next.js dev server (Turbopack) on :3000 |
| `bun run build` / `bun run start` | Production build / serve |
| `bun run convex:dev` | Convex dev sync (schema + functions) |
| `bun run convex:deploy` | Deploy Convex to production |
| `bun run mastra:dev` | Mastra Studio on :4111 |
| `bun run mastra:dev:local` | Mastra Studio with local env files + local filesystem workspace |
| `bun run eval:coordinator` | Coordinator routing eval |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` / `bun run format` | ESLint / Prettier |

The unit tests are written with `node:test`. Run them with Bun, which resolves the extensionless TypeScript imports:

```bash
bun test ./src
```

---

## Project structure

```
.
├── app/                      # Next.js App Router
│   ├── api/                  # chat (stream, approve, abort, recover), projects, files, uploads, Photo Studio
│   ├── dashboard/            # projects list, project workspace, studio, Photo Studio
│   ├── waitlist/             # waitlist page
│   └── page.tsx              # landing page
├── components/
│   ├── chat/                 # chat controller + approval panel
│   ├── workspace/            # file grid, cards, previews, toolbar, chat dock
│   ├── photo-studio/         # canvas editor UI and panels
│   ├── landing/              # landing page (GSAP + Three.js black hole)
│   └── ui/                   # shadcn/ui primitives
├── convex/                   # Convex schema + functions (projects, chats, approvals, logs, Mastra storage)
├── hooks/                    # React hooks (chat, uploads, realtime, Photo Studio editor)
├── lib/                      # client/server utils (auth, media-service client, Fabric adapter, …)
├── src/
│   ├── mastra/
│   │   ├── agents/           # coordinator + specialist agents and their tools
│   │   ├── workflows/        # brand-manual, trending research/report, moodboard, bg-remove-enhance
│   │   ├── chat/             # streaming runtime, approvals, execution state, resume
│   │   ├── memory/           # Convex-backed Mastra memory
│   │   ├── models/           # Azure OpenAI multi-resource gateway
│   │   ├── workspace/        # S3 workspace filesystem + realtime events
│   │   └── evals/            # coordinator routing dataset
│   └── server/               # server-side data access (Convex repositories, file listings, previews)
├── public/                   # static assets + brand-manual reference library
├── scripts/                  # dev helpers, evals, reference-library upload
└── R2_CORS_POLICY.txt        # bucket CORS policy for browser uploads
```

---

## The media microservice

Several tools send heavy media work to a separate HTTP service: ML background removal, Real‑ESRGAN upscaling, vectorization, and ffmpeg/Whisper-style audio and video processing.

> [!IMPORTANT]
> **That service is private and is not open source.** It was built specifically for the original designers and runs on their own hardware, so it isn't published on GitHub. Without it, the rest of TON still works (chat, Photos, PDF, Creative, Brand Manual, Photo Studio, the workspace), but these tools return an error:
> background removal, upscaling, vectorizing, audio conversion, transcription, highlights, normalization and silence removal.

If you want those tools, you need to run your own service that follows the same contract. `lib/audio-service.ts` sends a JSON `POST` to `${AUDIO_VIDEO_SERVICE_URL}/users/{userId}/{projectId}/<operation>` with an `x-internal-secret: ${INTERNAL_SECRET}` header. The service reads and writes files in the same S3 bucket. The operations are:

`remove-background` · `upscale` · `vectorize` · `convert-audio` · `transcribe` · `highlights` · `normalize` · `remove-silence`

The tool files in `src/mastra/agents/production/tools/` and `src/mastra/agents/audio-video/tools/` define the exact request and response shapes.

---

## Deployment

The app is designed for **Vercel**:

1. Run `bun run convex:deploy` to deploy Convex. Then create a **production** deploy key and use the production URL.
2. Import the repo into Vercel and add every variable from `.env.local`, using the production Clerk, Convex and S3 values.
3. Add your production domain to the bucket's CORS policy and to Clerk's allowed origins.

`next.config.mjs` already marks Mastra, sharp, canvas and the PDF libraries as `serverExternalPackages`, so they bundle correctly in production.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Azure API key is not set` on boot | Set `AZURE_API_KEY` and `AZURE_RESOURCE_NAME`. The Mastra instance checks them when it loads. |
| `CONVEX_DEPLOY_KEY environment variable is required` | Generate a deploy key in the Convex dashboard (step 3). |
| Uploads fail with a CORS error | Apply the policy in `R2_CORS_POLICY.txt` to the bucket, including your exact origin with no trailing slash, then wait about 30 seconds. |
| Clerk "keyless mode" banner | Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. The `NEXT_PUBLIC_` prefix is required. |
| `AUDIO_VIDEO_SERVICE_URL is not set` | The tool you called needs the [media microservice](#the-media-microservice). |
| `DeploymentNotFound` from Azure | The deployment name doesn't match. Set the `AZURE_*_DEPLOYMENT` overrides. |

---

## License

TON is released under the [MIT License](LICENSE).

---

<div align="center">

Built by <a href="https://github.com/Syzigia">Syzygy</a> · Powered by Mastra, Convex & Next.js

</div>
