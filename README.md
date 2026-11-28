# 妈妈的工作 App

Two small web apps for Margaret, hosted on Netlify:

- **Monthly Claim** (`public/claim.html`): tap outlets per day, photograph receipts (AI reads them), share the company-format Excel.
- **Billion Scan PPT** (`public/ppt.html`): photograph Billion debit notes (AI reads them), add shelf photos, share the PowerPoint.

Server parts live in `netlify/functions/` (login PIN, data + photo storage on Netlify Blobs, AI reading through OpenRouter).

## Netlify environment variables
- `APP_PIN` – the family PIN for logging in
- `OPENROUTER_API_KEY` – OpenRouter key (kept on the server, never sent to the browser)
- `AI_MODEL` – optional, default `~anthropic/claude-haiku-latest`
