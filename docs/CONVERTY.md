# Testing TRYON AI on a Converty shop

Converty product pages (`https://<shop>.converty.shop/product/<slug>` or your own domain) publish
Open Graph product tags: `og:type=product`, `og:title`, `og:image` (on `cdn.converty.shop`),
`product:price:amount` and `product:price:currency` (TND). The widget reads these with its
Open Graph detector, so no Converty-specific code is needed. The shop name that Converty adds to
some titles ("FitPatch | Patch Minceur") is removed.

What the widget cannot read from those tags is the product's category. It guesses it from the name
(English and French keywords). For names in Arabic or without a clothing word, set
**Product Categories > "When a product page doesn't say what the item is"** to the category you sell
most (for example Tops).

## 1. Put the backend online (once, about 20 minutes)

Nothing can run on your shop until the app is reachable on the internet. Follow `docs/SETUP.md`:

1. **Supabase** (free tier): create a project, run `npx supabase@2 db push`, then run
   `supabase/seed.sql` in the SQL editor. In Auth > URL configuration set the Site URL to your
   Vercel URL and add `<vercel-url>/auth/callback`.
2. **FASHN**: create an API key at fashn.ai (paid per try-on; without it the widget opens but says
   the AI is not connected).
3. **Vercel** (free tier): import the GitHub repo, root directory `apps/web`, and add the env vars:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `NEXT_PUBLIC_APP_URL=<vercel-url>`, `NEXT_PUBLIC_WIDGET_URL=<vercel-url>/widget.js`,
   `WIDGET_SESSION_SECRET` (`openssl rand -hex 32`), `CRON_SECRET` (`openssl rand -hex 24`),
   `FASHN_API_KEY`.
4. Open `<vercel-url>/api/health` to check that Supabase, FASHN and the widget secret are configured.

No CDN is needed for testing: the widget is served by the app itself at `<vercel-url>/widget.js`.

## 2. Register the shop

1. Sign up at `<vercel-url>`, open **Website Integrations**, add a website with platform
   **Generic HTML** and your shop's domain (for example `myshop.converty.shop`, or your own domain).
2. Copy the public site key (`pk_live_…`).

## 3a. If Converty lets you add custom code to your shop

Look in the Converty dashboard for a field such as "Code personnalisé", "Scripts", "Header code" or
"Tracking / pixels (custom)". If there is one, paste:

```html
<script src="<vercel-url>/widget.js" data-site-key="pk_live_…" async></script>
```

Then open a product page. The domain is verified automatically the first time the widget loads
(it finds the snippet in the page), and the **Try it on** button appears. If Converty adds the code
only after the page loads, the check cannot see it and the domain stays unverified: use step 1 of 3b.

## 3b. If Converty has no custom code field: test from your own browser

This shows you the full flow on your real product pages, but only in your browser; shoppers will not
see the button until Converty lets you add the script (ask their support for "header custom code").

1. Mark the domain verified by hand in the Supabase SQL editor (replace the hostname):

   ```sql
   update public.integration_domains
   set verified_at = now(), verification_method = 'manual'
   where hostname = 'myshop.converty.shop';
   ```

2. Create a bookmark whose URL is this single line (replace the two values):

   ```
   javascript:(()=>{const s=document.createElement('script');s.src='<vercel-url>/widget.js';s.dataset.siteKey='pk_live_…';s.async=true;document.head.appendChild(s);})()
   ```

3. Open a product page on your shop, then click the bookmark. The button appears next to the
   product. Add `?tryon_debug=1` to the page URL to see in the browser console what was detected.

## Known limits on Converty

- Colour and size choices are read from standard form inputs. If your theme uses custom buttons the
  widget may not see the selected colour; the try-on still uses the main product image.
- Ownership by DNS record works only with your own domain, not a `converty.shop` subdomain.
