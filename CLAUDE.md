# CRITICAL DIRECTIVES

1. Use the most advanced and performant programming strategies to implement everything — reusability, SRP, Object-Oriented, Test-Driven, etc.
2. Keep code clean, add comments to make sure you can understand why we are doing this or that.
3. We need to have a "prove your code" approach where you prove to me that the code is working, running fine, being performant. Never claim something is done without running the game, checking for errors, and visually verifying with screenshots if the change is visual.

# LUDO ASSET GENERATION RULES

- Call Ludo proactively whenever visual assets are needed — no special trigger phrase required.
- Always use curl via Bash to call the Ludo API — NEVER use `mcp__ludo__*` tools.
- API endpoint: `https://mcp.ludo.ai/mcp`
- Store the API key only in the local `LUDO_API_KEY` environment variable. Copy `.env.example` to `.env` for local setup; `.env` must never be committed.
- Before calling Ludo from Bash, load the local value into the process environment, for example: `set -a; source .env; set +a`.

## Curl pattern — createImage

```bash
test -n "$LUDO_API_KEY" || { echo "LUDO_API_KEY is required" >&2; exit 1; }

curl -s -X POST https://mcp.ludo.ai/mcp \
  -H "Authentication: ApiKey ${LUDO_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"createImage","arguments":{"requestBody":{"image_type":"sprite-vfx","prompt":"...","art_style":"Any style","aspect_ratio":"ar_1_1","n":1}}}}'
```

## Curl pattern — animateSprite

```bash
test -n "$LUDO_API_KEY" || { echo "LUDO_API_KEY is required" >&2; exit 1; }

curl -s -X POST https://mcp.ludo.ai/mcp \
  -H "Authentication: ApiKey ${LUDO_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"animateSprite","arguments":{"requestBody":{"image":"data:image/png;base64,BASE64HERE","prompt":"...","num_frames":16}}}}'
```

## Image format rules

- Images passed to `animateSprite` MUST be: `data:image/png;base64,` prefix + base64 string — no spaces, no line breaks.
- Download images with curl, convert to base64 with `base64 -w 0` before passing.
- Never retry a failed call more than once without checking the format first.

## Animation rules

- Always verify animated sprites stay within spritesheet frame boundaries (no content cut off).
- Use `num_frames: 16` (4×4 grid) for smooth loops — NOT 36 frames (too large, load issues).
- After animating, download the spritesheet and verify frame dimensions are correct.
