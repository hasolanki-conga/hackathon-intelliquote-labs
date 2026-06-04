# Recommendation Engine# Recommendation Engine# Recommendation Engine



Express API that recommends products for Conga CPQ cart items using a CSV knowledge base and Azure AI Foundry (GPT-4o).



## Local SetupExpress API that reads a CSV-based knowledge base and recommends products for items in a Conga CPQ cart using Azure AI Foundry (GPT-4o).Fetches Conga object metadata (Product, Account, AssetLineItem, LineItemAttribute), builds a knowledge base, and queries a Foundry model for intelligent recommendations.



```bash

npm install

cp .env.example .env## Local Setup## Setup

# Fill in FOUNDRY_ENDPOINT, FOUNDRY_API_KEY, FOUNDRY_MODEL

npm start

```

```bash```bash

## API Endpoints

npm installnpm install

| Method | Endpoint | Description |

|--------|----------|-------------|cp .env.example .envcp .env.example .env

| `GET` | `/api/health` | Health check + KB status |

| `GET` | `/api/recommend/:cartId?token=Bearer+eyJ...` | Get recommendations for cart items |# Fill in CONGA_AUTH_TOKEN, FOUNDRY_ENDPOINT, FOUNDRY_API_KEY, FOUNDRY_MODEL# Fill in CONGA_AUTH_TOKEN, FOUNDRY_ENDPOINT, FOUNDRY_API_KEY in .env

| `POST` | `/api/config/token` | Update Conga auth token at runtime |

| `POST` | `/api/config/reload-kb` | Reload knowledge base from CSV |``````



### CLI



```bash## Run Locally## Run

node src/index.js <cartId> "Bearer eyJ..."

```



---```bash```bash



## Deploy to Azure App Service# Start API server (port 3000)# Default question



### Prerequisitesnpm startnpm start

- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) installed

- An Azure subscription



### Step 1 — Login# Or CLI mode# Custom question



```bashnode src/index.js <cartId>node src/index.js "Which product bundles fit account Acme Corp?"

az login

`````````



### Step 2 — Create App Service Plan



```bash## API Endpoints## Test

az appservice plan create \

  --name plan-intelliquote \

  --resource-group rg-hackathon-IntelliQuote-Labs \

  --sku B1 \| Method | Endpoint | Description |```bash

  --is-linux

```|--------|----------|-------------|npm test



### Step 3 — Create Web App| `GET` | `/api/health` | Health check + KB status |```



```bash| `GET` | `/api/recommend/:cartId` | Get recommendations for cart items |

az webapp create \

  --name intelliquote-recommendation \| `POST` | `/api/config/token` | Update Conga auth token at runtime |## Architecture

  --resource-group rg-hackathon-IntelliQuote-Labs \

  --plan plan-intelliquote \| `POST` | `/api/config/reload-kb` | Reload knowledge base from CSV |

  --runtime "NODE:20-lts"

``````



### Step 4 — Configure Environment Variables### Example Callssrc/



```bash  config.js          – loads env vars

az webapp config appsettings set \

  --name intelliquote-recommendation \```bash  congaClient.js     – fetches Conga /objects/{name} endpoints

  --resource-group rg-hackathon-IntelliQuote-Labs \

  --settings \# Get recommendations  knowledgeBase.js   – transforms raw data into textual KB

    FOUNDRY_ENDPOINT="https://recommendation-proj-resource.services.ai.azure.com/api/projects/recommendation-proj" \

    FOUNDRY_API_KEY="your-foundry-api-key" \curl https://<your-app>.azurewebsites.net/api/recommend/c0e19467-4fa6-46ff-8c86-b20ec619a519  foundryClient.js   – sends KB + query to Foundry chat model

    FOUNDRY_MODEL="GPT-4o" \

    MODEL_TEMPERATURE="0.2" \  index.js           – CLI entrypoint

    MODEL_MAX_TOKENS="700" \

    WEBSITES_PORT="3000"# Update token (no redeployment needed)```

```

curl -X POST https://<your-app>.azurewebsites.net/api/config/token \

### Step 5 — Deploy Code

  -H "Content-Type: application/json" \## Environment Variables

```bash

# From project root  -d '{"token": "Bearer eyJ..."}'

zip -r deploy.zip . -x "node_modules/*" ".env" ".git/*" "test/*"

```| Variable | Required | Description |

az webapp deploy \

  --name intelliquote-recommendation \|----------|----------|-------------|

  --resource-group rg-hackathon-IntelliQuote-Labs \

  --src-path deploy.zip \---| `CONGA_AUTH_TOKEN` | Yes | Bearer token for Conga API |

  --type zip

```| `FOUNDRY_ENDPOINT` | Yes | Chat completions URL |



### Step 6 — Verify## Deploy to Azure App Service| `FOUNDRY_API_KEY` | Yes | API key for Foundry model |



```bash| `FOUNDRY_MODEL` | No | Model name (default: gpt-4o) |

curl https://intelliquote-recommendation.azurewebsites.net/api/health

```### Prerequisites

- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) installed

---- An Azure subscription



## Updating Conga Auth Token After Deployment### Step 1 — Login & Set Defaults



### Option A — Runtime API Call (No Downtime)```bash

az login

```bashaz account set --subscription "<your-subscription-id>"

curl -X POST https://intelliquote-recommendation.azurewebsites.net/api/config/token \```

  -H "Content-Type: application/json" \

  -d '{"token": "Bearer eyJ..."}'### Step 2 — Create Resource Group

```

```bash

> Updates in memory. Resets on app restart. Use Option B for persistence.az group create --name rg-intelliquote --location centralindia

```

### Option B — Update App Settings (Persistent)

### Step 3 — Create App Service Plan

```bash

az webapp config appsettings set \```bash

  --name intelliquote-recommendation \az appservice plan create \

  --resource-group rg-hackathon-IntelliQuote-Labs \  --name plan-intelliquote \

  --settings CONGA_AUTH_TOKEN="Bearer eyJ..."  --resource-group rg-intelliquote \

```  --sku B1 \

  --is-linux

---```



## Alternative: Deploy with Docker### Step 4 — Create Web App



```bash```bash

docker build -t intelliquote-recommendation .az webapp create \

docker run -p 3000:3000 --env-file .env intelliquote-recommendation  --name intelliquote-recommendation \

```  --resource-group rg-intelliquote \

  --plan plan-intelliquote \

## Architecture  --runtime "NODE:20-lts"

```

```

src/### Step 5 — Configure Environment Variables

  server.js          – Express API server (main entry)

  index.js           – CLI entrypoint```bash

  config.js          – loads env varsaz webapp config appsettings set \

  congaClient.js     – Conga cart API client  --name intelliquote-recommendation \

  knowledgeBase.js   – builds KB from CSV dataset  --resource-group rg-intelliquote \

  foundryClient.js   – Azure AI Foundry model client  --settings \

data/    CONGA_AUTH_TOKEN="Bearer eyJ..." \

  LineItems_With_MarketSegment 1.csv  – historical dataset    FOUNDRY_ENDPOINT="https://recommendation-proj-resource.services.ai.azure.com/api/projects/recommendation-proj" \

```    FOUNDRY_API_KEY="your-foundry-api-key" \

    FOUNDRY_MODEL="GPT-4o" \
    MODEL_TEMPERATURE="0.2" \
    MODEL_MAX_TOKENS="700" \
    WEBSITES_PORT="3000"
```

### Step 6 — Deploy Code

```bash
# From project root
zip -r deploy.zip . -x "node_modules/*" ".env" ".git/*" "test/*"

az webapp deploy \
  --name intelliquote-recommendation \
  --resource-group rg-intelliquote \
  --src-path deploy.zip \
  --type zip
```

### Step 7 — Verify

```bash
curl https://intelliquote-recommendation.azurewebsites.net/api/health
```

---

## Updating Conga Auth Token After Deployment

The Conga token expires periodically. You have **two options** to refresh it without redeploying:

### Option A — Runtime API Call (No Downtime)

```bash
curl -X POST https://intelliquote-recommendation.azurewebsites.net/api/config/token \
  -H "Content-Type: application/json" \
  -d '{"token": "Bearer eyJnew-token-here..."}'
```

> ⚠️ This updates the token in memory. It will reset if the app restarts. Use Option B for persistence.

### Option B — Update App Settings (Persistent)

```bash
az webapp config appsettings set \
  --name intelliquote-recommendation \
  --resource-group rg-intelliquote \
  --settings CONGA_AUTH_TOKEN="Bearer eyJnew-token..."
```

> This restarts the app but the new token persists across restarts.

### Option C — Automate Token Refresh (Recommended for Production)

Set up an **Azure Function** on a timer trigger that:
1. Calls the Conga OAuth endpoint to get a fresh token
2. Updates the App Service setting via Azure SDK
3. Calls `POST /api/config/token` to update the running instance

---

## Alternative: Deploy with Docker

```bash
# Build
docker build -t intelliquote-recommendation .

# Run locally
docker run -p 3000:3000 --env-file .env intelliquote-recommendation

# Push to Azure Container Registry
az acr create --name intelliquotecr --resource-group rg-intelliquote --sku Basic
az acr login --name intelliquotecr
docker tag intelliquote-recommendation intelliquotecr.azurecr.io/recommendation:latest
docker push intelliquotecr.azurecr.io/recommendation:latest

# Deploy container to App Service
az webapp create \
  --name intelliquote-recommendation \
  --resource-group rg-intelliquote \
  --plan plan-intelliquote \
  --deployment-container-image-name intelliquotecr.azurecr.io/recommendation:latest
```

## Architecture

```
src/
  server.js          – Express API server (main entry)
  index.js           – CLI entrypoint
  config.js          – loads env vars
  congaClient.js     – Conga cart API client
  knowledgeBase.js   – builds KB from CSV dataset
  foundryClient.js   – Azure AI Foundry model client
data/
  LineItems_With_MarketSegment 1.csv  – historical dataset
```
