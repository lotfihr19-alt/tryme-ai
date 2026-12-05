# TRYON AI for Shopify

A theme app extension (app embed) that adds the TRYON AI widget to product pages.

* No Admin API scopes. The app does not read or write products, orders, customers or inventory.
* The embed passes the product and the selected variant from Liquid to the widget
  (`TryOnAI.setProduct`), so detection works on any theme.
* Products, variants, prices, cart and checkout stay in Shopify.

## Merchant setup

1. Install the app, then open **Online Store → Themes → Customize → App embeds**.
2. Turn on **TRYON AI Try-On** and paste the site key from the TRYON AI dashboard.
3. Save. The first product page view verifies the shop's domain automatically.

Without the app, merchants can paste the snippet into `layout/theme.liquid` instead.

## Development

```bash
npm i -g @shopify/cli
cd integrations/shopify
shopify app dev      # link to a development store
shopify app deploy   # publish a version
```
