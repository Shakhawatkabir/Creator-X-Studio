# Workflow: Production Release

1. Execute `/verify-studio` (`npx.cmd tsc -b --force`, `npm.cmd test`, `npm.cmd run build`, plus browser/Electron verification).
2. Validate `.env.example` documents all server/bridge environment variables (`PORT`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `HUGGINGFACE_TOKEN`, `BRIDGE_SESSION_TOKEN`, `ALLOWED_ORIGINS`, `COMFYUI_DIR`, `OLLAMA_BASE_URL`, `COMFYUI_BASE_URL`) without exposing secrets.
3. Confirm `vercel.json` (`dist/` SPA + `/api/ai/*` serverless functions) and Electron (`electron/main.cjs`, `package.json` NSIS target) remain intact.
4. Generate/update `docs/FINAL_IMPLEMENTATION_REPORT.md` separating verified features, provider-dependent integrations, limitations, and remaining work.
5. Obtain explicit user approval before committing release changes, pushing to `origin/main`, or running `desktop:publish:win`.
