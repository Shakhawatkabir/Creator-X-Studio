# Creator X Studio

An AI-first, **DaVinci Resolve-style** creative production studio with a **9-page left-to-right workflow** that runs both in the **browser (Web Free Mode)** and **locally on your PC (Local Bridge Mode)** using open-source GitHub AI tools.

## 9-Page Left-to-Right Workflow
1. **01 · Idea** — Write a casual premise in any language → AI fixes mistakes, refines it, and auto-builds the full Production Blueprint (scene/cut count, cast count, camera angles, shot types, locations, runtime & audio cues)
2. **02 · Cast** — Receives the Idea requirements → character bible, seeds, 4-angle turnarounds, scene-based wardrobe, and scene environment/angle reference plates
3. **03 · Board** — Scene-by-scene storyboard generated from the approved story, cast portraits, and environment plates
4. **04 · Image** — Scene-by-Scene Start/End Frame Generation + **Upscayl 4x**
5. **05 · Video** — Scene Video Generation + Voiceover / Music / SFX (Wan 2.2 / LTX-Video / HunyuanVideo)
6. **Edit** — Multi-Track NLE Timeline
7. **Color** — Resolve-style Color Grading & LUT Presets
8. **Audio** — Fairlight-style Voiceover, Music, SFX Library & Mixer
9. **Deliver** — Final Video Render + 1-Click Individual Asset Exports

> **AI-Driven Flow:** The Idea page is the single planning brain. Type a rough idea (typos and mixed language are fine) → click **AI Fix & Refine** → review the corrected version → click **Approve & Auto-Build Production**. Everything downstream (cuts, scene count, camera angles, cast, environments, wardrobe, board frames) is derived from that one confirmed plan. Each stage stays gated until the previous one is approved.

## Quick Start

```bash
# 1. Start the Studio Web UI
npm run dev

# 2. (Optional) Start the Local Bridge to connect Ollama, ComfyUI, Upscayl-NCNN, Audio & FFmpeg
npm run bridge
```
