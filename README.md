# Lucky Exchange

Telegram bot and responsive mini app for currency estimates and requests to a manager. The interface and bot support English, German, French and Russian. Customers can request crypto-to-cash, crypto-to-crypto, and crypto-to-card exchanges. Every request is sent to the manager and waits for a manual wallet AML review before payment details can be sent.

## Run

Node.js 22 or newer is required.

```bash
cp .env.example .env
npm start
npm test
```

The app listens on the configured HOST and PORT. For Telegram, set BOT_TOKEN, MANAGER_CHAT_ID and the HTTPS MINI_APP_URL. A private manager must start the bot first. A group manager must be a group administrator to change request and AML statuses.

```bash
npm run configure
```

The configuration script updates Telegram descriptions, commands and the menu button in English, German, French and Russian. Run it before starting the bot when those settings need to be refreshed. The bot offers /help and /support, request status via /orders, document links via /offer and /privacy, and language selection via /language. Long legal documents are sent in numbered parts. Set WELCOME_VARIANT to 1–12 to select a welcome message. All variants are in [creative/welcome-messages.md](creative/welcome-messages.md).

## Requests and AML

A user selects a pair, reviews the estimate, network and wallet address, and accepts the terms and acknowledges the privacy policy. The manager receives a request. The initial AML state is pending. In the manager chat use /aml ID review, followed by /aml ID approved or /aml ID rejected after the actual review. The payment status requires AML approval. Once payment opens, the user has the configured PAYMENT_WINDOW_MINUTES (30 by default) to complete it. Expired requests are cancelled automatically. The audit history records the actor and time.

The wallet page links to the third-party AML Rescan site for an optional preliminary check. This is a normal external link, not an API integration. Lucky Exchange does not automatically send request data to that provider. A user who chooses to use it enters a public wallet address on the provider's site and is subject to that site's terms and privacy policy. AML Rescan currently lists three free checks for new users and paid packages. Its report is informational and does not approve an exchange request.

The required AML step in this app remains a manual operator decision. Payment details stay blocked until the manager approves the wallet with `/aml ID approved`; a rejected review closes the request. After approval, use `/status ID 2`, then reply to the original request notification with the payment instructions. The mini app displays them and lets the customer tell the manager they followed the instructions. This confirmation is not an automatic payment check. No automated identity/KYC, transaction or blockchain screening is connected to this app. Do not collect identity documents, seed phrases or card details in Telegram chat. Establish a secure review process, access controls, retention rules and an appropriate legal basis before operating an exchange.

## Rates and payments

PRICE_MODE=static uses fixed reference rates and model charts. PRICE_MODE=coingecko requests market data; COINGECKO_API_KEY may be set if required by the provider. Rates are indicative and require manager confirmation. Payments and transfers are handled by the operator outside the app.

## Documents and deployment

The translated terms and privacy texts are templates. Set OPERATOR_NAME, OPERATOR_EMAIL and OPERATOR_JURISDICTION and have qualified counsel review them for the countries served. Update DOC_VERSION when changing the documents.

Use a persistent volume and set DATA_DIR to its absolute mount path. Keep secrets in the hosting platform's secure environment variables. JSON storage supports one process only. Production operation needs a transactional database, backups, monitoring, security review and an appropriate compliance programme.

## Files

- public — interface and translations
- server.mjs — API and Telegram bot
- domain.mjs — estimates, request transitions and AML review state
- locale.mjs — bot localization
- legal — translated documents
- creative — avatar, visual assets and welcome messages
- scripts/build-preview.mjs — offline preview generator


## Campaign artwork

The exchange desk uses the Orbit hero artwork. Twelve original campaign scenes and editable copy are in creative/art and creative/poster-copy.json. Render 36 localized 1080 × 1350 JPEGs with Pillow:

```bash
python3 scripts/render-posters.py /path/to/exports
```

The Inter fonts and their OFL license are included in creative/fonts. The posters use indicative-rate language and describe manual review.
