# AI Video Ads Generator

> A platform that turns a text description into a complete professional video advertisement — AI-generated script, avatar selection, voice-over synthesis, and final video rendering — without requiring any editing skills or software.

---

## Architecture Overview

```mermaid
graph TD
    A[User: Enter Product Description] --> B[Next.js API - Script Generation]
    B --> C[OpenAI GPT-4 via OpenRouter - Generate Script Variants]
    C --> D[User Selects Script + Avatar + Voice]
    D --> E[Convex DB - Store Video Job]
    E --> F[Inngest Event: video.render.triggered]
    F --> G[Inngest Worker - Orchestrate Pipeline]
    G --> H[Voice Synthesis API]
    G --> I[Avatar Video Generation API]
    H --> J[Remotion Composition Engine]
    I --> J
    J --> K[Rendered Video File]
    K --> L[ImageKit - Store Final Video]
    L --> M[Convex DB - Update Status to Ready]
    M --> N[User Downloads Video from Workspace]
```

**Key components:**
- **Next.js 15 App Router** — frontend + API routes in a single deployment
- **OpenRouter → OpenAI** — script generation with model-agnostic API layer for flexibility
- **Inngest** — event-driven worker that orchestrates the multi-step render pipeline asynchronously
- **Remotion** — programmatic video composition; video structure is defined as React components
- **Convex** — stores video jobs and syncs status (pending → rendering → ready) to the workspace dashboard in real-time

**Why this architecture over alternatives:**

- **Inngest over direct async API calls** — video generation is multi-step (voice → avatar → compose → render) and can take 30–120 seconds. Inngest's durable execution handles retries, timeouts, and step-level failure recovery without custom queue infrastructure
- **Remotion over FFmpeg scripting** — video composition logic is expressed as React components; this makes it easy to change layouts, add overlays, or adjust timing without low-level video editing code
- **OpenRouter over direct OpenAI SDK** — decouples the app from a specific model provider; switching between GPT-4, Claude, or Gemini for script generation requires only a config change

---

## Tech Stack & Why

| Technology | Role | Rationale |
|---|---|---|
| **Next.js 15 (App Router)** | Full-stack framework | API routes co-located with UI; single Vercel deployment |
| **JavaScript / React 18** | Frontend language | Remotion video components are standard React |
| **Convex** | Real-time database | Reactive video status syncs to dashboard without polling |
| **Clerk** | Authentication | Managed auth with zero backend session code |
| **OpenRouter → OpenAI GPT-4** | Script generation | Model-agnostic API layer; swap providers without code changes |
| **Inngest** | Async workflow orchestration | Durable, retryable multi-step pipeline for long-running renders |
| **Remotion 4** | Programmatic video rendering | Video = React components; composable, code-driven layouts |
| **ImageKit** | Media storage + CDN | Stores uploaded assets and final rendered videos |
| **PayPal** | Payment processing | Credit purchase flow for video generation |
| **Radix UI + Tailwind CSS 4** | UI components + styling | Accessible primitives; utility-first design |

---

## Performance Considerations

**Asynchronous render pipeline**
Video rendering is intentionally decoupled from the HTTP request cycle. The user submits a generation request, receives an immediate acknowledgment, and the Inngest worker handles the pipeline asynchronously. The workspace dashboard reflects live status via Convex reactive queries — no polling required.

**Step-level fault isolation**
Inngest's step functions mean that if the voice synthesis step succeeds but the avatar generation step fails, the pipeline retries from the failed step — not from the beginning. This prevents redundant API calls and cost waste on re-renders.

**Script generation variants**
The app generates multiple script variants in a single OpenAI call and presents them for user selection before any video rendering begins. This prevents the expensive rendering pipeline from running on a rejected script, reducing both latency and API costs.

**Credit-based access control**
Each video generation costs 10 credits. Credit checks happen server-side before any Inngest event is fired — preventing queue pollution from unauthorized or insufficient-credit requests.

---

## Security Design

**Authentication**
Clerk handles session management. Credit balance and video ownership are validated in Convex functions against the authenticated user ID — client-supplied user IDs are never trusted.

**Credit validation**
Credit deduction and generation triggering happen within the same Convex transaction. There is no window between "check credits" and "spend credits" where a race condition could allow free generations.

**File uploads**
User-uploaded assets (product images, brand videos) go directly to ImageKit via pre-signed URLs. The application server is never a file upload proxy.

**Secret management**
OpenRouter API key, Inngest signing key, PayPal client secret, and Clerk secret key are server-side environment variables only. The OpenRouter key is never exposed to the browser.

**Payment security**
PayPal handles all payment processing. The app only stores PayPal transaction IDs — no card data, no PCI scope.

---

## Key Engineering Decisions

**1. Inngest over a simple async queue (Bull/Redis)**
Video generation involves 4–5 dependent API calls with different failure modes and retry needs. Bull/Redis would require custom retry logic, dead-letter queues, and visibility into step-level failures. Inngest provides this out of the box with a visual run history dashboard — valuable during development and debugging of a new integration.

*At 10x scale:* Inngest would scale well horizontally. The Remotion rendering step would move to dedicated render farm workers (e.g., AWS Lambda with `@remotion/lambda`) for parallel rendering at scale.

**2. Remotion over server-side FFmpeg**
FFmpeg-based video composition requires maintaining frame timing, overlay positioning, and audio sync imperatively. Remotion expresses all of this as React components with a timeline — the same mental model engineers already use for UI. Adding a new video template is writing a new React component, not debugging FFmpeg filter chains.

*At 10x scale:* `@remotion/lambda` distributes rendering across Lambda functions, reducing render time from minutes to seconds by parallelizing frame rendering.

**3. OpenRouter as model abstraction layer**
Binding directly to the OpenAI SDK creates a vendor dependency for script generation. OpenRouter's unified API means the GPT-4 script generation can be A/B tested against Claude or Gemini variants, or cost-optimized by routing to cheaper models for simpler product descriptions — all without touching application code.

---

## Data Model

```javascript
// convex/schema.js (simplified)

users: {
  name: string,
  email: string,
  credits: number,          // Decremented per generation
  subscriptionId?: string
}

videoData: {
  userId: string,            // Convex-validated owner
  topic: string,             // Original user input
  script: string,            // Selected script variant
  avatarId: string,
  voiceId: string,
  uploadedFiles: string[],   // ImageKit URLs
  renderedVideoUrl?: string, // Final output
  status: "pending" | "rendering" | "completed" | "failed",
  createdAt: number
}
```

---

## Video Generation Pipeline (Step Detail)

```
1. User submits topic
2. GPT-4 generates 3 script variants (single API call)
3. User selects script + avatar + voice
4. Inngest event fired: { videoId, script, avatarId, voiceId }
5. Step 1 — Voice synthesis: text-to-speech API → audio file → ImageKit
6. Step 2 — Avatar generation: avatar API with script → video clip → ImageKit
7. Step 3 — Remotion composition: combine avatar video + audio + overlays → render
8. Step 4 — Upload rendered video → ImageKit
9. Convex mutation: update videoData.status = "completed", set renderedVideoUrl
10. Workspace dashboard reflects completed status via reactive query
```

---

## Status

**Proof of concept** — end-to-end video generation pipeline functional: script generation, avatar selection, voice synthesis, Remotion rendering, and credit-based access control.

> The event-driven pipeline architecture (Inngest + Convex reactive status) reflects the production pattern for any long-running AI generation workflow — applicable beyond video ads to image generation, document processing, or batch AI jobs.

---

## Author

Built by **Gowtham** · [vdev.gowtham@gmail.com](mailto:vdev.gowtham@gmail.com)
