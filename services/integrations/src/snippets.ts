import { DEFAULT_WIDGET_URL } from "@tryme/config";

/** The installation contract shown to merchants. */
export function htmlSnippet(siteKey: string, widgetUrl = DEFAULT_WIDGET_URL): string {
  return `<script src="${widgetUrl}" data-site-key="${siteKey}" async></script>`;
}

export function metaTagSnippet(token: string): string {
  return `<meta name="tryon-site-verification" content="${token}">`;
}

export function dnsTxtValue(token: string): string {
  return `tryon-site-verification=${token}`;
}
