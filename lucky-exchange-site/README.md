# Lucky Exchange website

Responsive website starter for the Lucky Exchange crypto exchange bot. It carries over the bot's three exchange directions, the English, German, French and Russian languages, and its operator-led AML review.

## Start locally

Use Node.js 20 or newer. Copy .env.example to .env and set a private ADMIN_PASSWORD of at least 16 characters. The admin area stays locked until a password is configured:

    export ADMIN_PASSWORD='replace-this-with-a-long-random-secret'
    npm start

Open http://localhost:4173. Select Operator to sign in to the admin area.

## Operator workflow

- Set the one-time AML screening fee and payment instructions in the admin area.
- Review incoming public wallet addresses and customer emails.
- Confirm payment manually, move a request into review, then enter the provider result and mark the report ready.
- Set the status and operator note for exchange requests.
- Customers can look up a screening request with its report ID and email address.

The server stores requests in data/store.json, with restrictive local file permissions. Back up and protect this file. Customer addresses and email addresses are stored there.

## Before accepting live payments

This starter does not connect to a payment processor, a blockchain AML API, the Telegram bot's existing database, or customer email delivery. The configured payment instructions and report workflow are manual. Add a real privacy notice and terms, connect and verify those services, use a production database with retention controls, and test deployment security before going live. The site does not generate a risk score or promise that another exchange will accept a wallet.

The fee is a configurable starting value, not an advertised live tariff. Replace it and the sample instructions from the Operator console.
