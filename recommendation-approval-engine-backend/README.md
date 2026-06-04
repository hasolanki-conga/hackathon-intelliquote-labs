# Recommendation Engine

Fetches Conga object metadata (Product, Account, AssetLineItem, LineItemAttribute), builds a knowledge base, and queries a Foundry model for intelligent recommendations.

## Setup

```bash
npm install
cp .env.example .env
# Fill in CONGA_AUTH_TOKEN, FOUNDRY_ENDPOINT, FOUNDRY_API_KEY in .env
```

## Run

```bash
# Default question
npm start

# Custom question
node src/index.js "Which product bundles fit account Acme Corp?"
```

## Test

```bash
npm test
```

## Architecture

```
src/
  config.js          – loads env vars
  congaClient.js     – fetches Conga /objects/{name} endpoints
  knowledgeBase.js   – transforms raw data into textual KB
  foundryClient.js   – sends KB + query to Foundry chat model
  index.js           – CLI entrypoint
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `CONGA_AUTH_TOKEN` | Yes | Bearer token for Conga API |
| `FOUNDRY_ENDPOINT` | Yes | Chat completions URL |
| `FOUNDRY_API_KEY` | Yes | API key for Foundry model |
| `FOUNDRY_MODEL` | No | Model name (default: gpt-4o) |
