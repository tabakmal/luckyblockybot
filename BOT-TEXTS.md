# Lucky Exchange bot

The bot supports Russian, English, German and French. Exchange requests cover crypto to cash, crypto to crypto, and crypto to card. Wallet addresses are manually checked for AML before payment details are sent. It uses the Telegram language on first contact and remembers the user's choice from /language.

12 ready-to-use welcome messages in all four languages are in [creative/welcome-messages.md](creative/welcome-messages.md). Set WELCOME_VARIANT to 1–12 to choose the /start message. The mini-app and manager buttons are localized. Submitting an exchange request sends the request to the configured manager chat and a receipt to the user. The manager receives each request immediately. Payment details stay blocked until the wallet passes manual AML review.

## Manager workflow

In the configured manager chat use /aml ID review to start a manual review, then /aml ID approved or /aml ID rejected. A reviewed request can be returned to pending. /status ID 2 requires an approved AML status. Use /status ID 0 for review, 1 for more information, 2 to open payment after AML approval, 3 for processed and 4 for cancelled. A rejected AML review closes the request. When payment opens, the user has 30 minutes by default (configurable with `PAYMENT_WINDOW_MINUTES`) before automatic cancellation. Cancellation alerts the user and the manager.

Only the configured private manager or administrators of the configured group can change statuses. Changes record the actor and timestamp. AML approval is manual. The mini app has an optional link to the external AML Rescan website, but no API integration or automatic approval. Do not share identity documents, seed phrases or card details in chat. Use an approved secure channel for any required documents.
