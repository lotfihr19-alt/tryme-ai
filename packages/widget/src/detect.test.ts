// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { detectProduct, matchesProductUrl, parsePrice, toHttpsUrl, stripSiteName } from "./detect";

function page(html: string) {
  document.documentElement.innerHTML = html;
  return document;
}

describe("helpers", () => {
  it("parses prices in common formats", () => {
    expect(parsePrice("$50.00")).toBe(50);
    expect(parsePrice("1.299,95 €")).toBe(1299.95);
    expect(parsePrice("1,299.95")).toBe(1299.95);
    expect(parsePrice(5000, true)).toBe(50);
    expect(parsePrice("Sold out")).toBeUndefined();
  });
  it("only returns https image URLs", () => {
    expect(toHttpsUrl("//cdn.shopify.com/a.jpg", "https://shop.test/p")).toBe("https://cdn.shopify.com/a.jpg");
    expect(toHttpsUrl("/img/a.jpg", "https://shop.test/p")).toBe("https://shop.test/img/a.jpg");
    expect(toHttpsUrl("http://cdn.test/a.jpg", "https://shop.test/")).toBe("https://cdn.test/a.jpg");
    expect(toHttpsUrl("javascript:alert(1)", "https://shop.test/")).toBeUndefined();
    expect(toHttpsUrl("data:image/png;base64,xx", "https://shop.test/")).toBeUndefined();
  });
  it("matches merchant product URL patterns", () => {
    expect(matchesProductUrl("/products/blue-shirt", ["/products/"])).toBe(true);
    expect(matchesProductUrl("/collections/all", ["/products/"])).toBe(false);
    expect(matchesProductUrl("/fr/p/123/detail", ["/*/p/*/detail"])).toBe(true);
    expect(matchesProductUrl("/anything", [])).toBe(true);
  });
});

describe("schema.org JSON-LD", () => {
  it("reads Product with offers, inside @graph", () => {
    const doc = page(`<head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
      {"@type":"BreadcrumbList"},
      {"@type":["Product"],"name":"Blue Classic Shirt","image":["https://shop.test/blue.jpg"],"sku":"SKU-1","category":"Men > Shirts",
       "offers":{"@type":"Offer","price":"50.00","priceCurrency":"usd","availability":"https://schema.org/InStock"}}]}</script></head><body></body>`);
    expect(detectProduct(doc, "https://shop.test/p/blue")).toMatchObject({
      source: "json_ld", name: "Blue Classic Shirt", imageUrl: "https://shop.test/blue.jpg", price: 50, currency: "USD",
      externalProductId: "SKU-1", categoryHint: "Men > Shirts", pageUrl: "https://shop.test/p/blue",
    });
  });
  it("reads ProductGroup variants and uses the selected colour's image", () => {
    const doc = page(`<head><script type="application/ld+json">{"@type":"ProductGroup","name":"Marathon hoodie","productGroupID":"G1",
      "image":{"@type":"ImageObject","url":"https://shop.test/beige.jpg"},
      "hasVariant":[{"@type":"Product","sku":"H-B-M","color":"Beige","size":"M","image":"https://shop.test/beige.jpg","offers":{"price":299,"priceCurrency":"EUR"}},
                    {"@type":"Product","sku":"H-G-M","color":"Green","size":"M","image":"https://shop.test/green.jpg","offers":{"price":299,"priceCurrency":"EUR"}}]}</script></head>
      <body><fieldset><legend>Color</legend><input type="radio" name="color" value="Green" checked></fieldset>
      <select name="size"><option value="S">S</option><option value="M" selected>M</option></select></body>`);
    const p = detectProduct(doc, "https://shop.test/p/hoodie")!;
    expect(p).toMatchObject({ name: "Marathon hoodie", color: "Green", size: "M", imageUrl: "https://shop.test/green.jpg", price: 299, externalProductId: "G1" });
    expect(p.variants).toHaveLength(2);
  });
  it("ignores malformed JSON-LD and non-product pages", () => {
    const doc = page(`<head><script type="application/ld+json">{oops</script><script type="application/ld+json">{"@type":"WebPage","name":"Home"}</script></head>`);
    expect(detectProduct(doc, "https://shop.test/")).toBeNull();
  });
});

describe("Open Graph", () => {
  it("reads og:product metadata", () => {
    const doc = page(`<head><meta property="og:type" content="product"><meta property="og:title" content="Linen dress">
      <meta property="og:image" content="http://shop.test/dress.jpg"><meta property="product:price:amount" content="89.90">
      <meta property="product:price:currency" content="EUR"></head>`);
    expect(detectProduct(doc, "https://shop.test/dress")).toMatchObject({ source: "open_graph", name: "Linen dress", imageUrl: "https://shop.test/dress.jpg", price: 89.9, currency: "EUR" });
  });
  it("reads a Converty product page and drops the shop name from the title", () => {
    const doc = page(`<head><meta property="og:type" content="product"><meta property="og:site_name" content="FitPatch">
      <meta property="og:title" content="FitPatch | Robe en lin"><meta property="og:url" content="https://fitpatch.converty.shop/product/robe-en-lin">
      <meta property="og:image" content="https://cdn.converty.shop/images/abc_lg.webp"><meta property="product:price:amount" content="49">
      <meta property="product:price:currency" content="TND"></head>`);
    expect(detectProduct(doc, "https://fitpatch.converty.shop/product/robe-en-lin")).toMatchObject({
      source: "open_graph", name: "Robe en lin", imageUrl: "https://cdn.converty.shop/images/abc_lg.webp", price: 49, currency: "TND",
      productUrl: "https://fitpatch.converty.shop/product/robe-en-lin",
    });
  });
  it("keeps a title that is only the shop name or does not contain it", () => {
    expect(stripSiteName("YESIN", "YESIN")).toBe("YESIN");
    expect(stripSiteName("Linen dress – Maison A.B", "Maison A.B")).toBe("Linen dress");
    expect(stripSiteName("Blue | white shirt", "Store")).toBe("Blue | white shirt");
  });
  it("does not treat a blog article as a product", () => {
    const doc = page(`<head><meta property="og:type" content="article"><meta property="og:title" content="Blog"><meta property="og:image" content="https://shop.test/b.jpg"></head>`);
    expect(detectProduct(doc, "https://shop.test/blog")).toBeNull();
  });
});

describe("Shopify", () => {
  const theme = {
    id: 777, title: "Blue Classic Shirt", type: "Shirts", featured_image: "//cdn.shopify.com/s/files/blue.jpg",
    options: ["Color", "Size"],
    variants: [
      { id: 1, title: "Blue / S", option1: "Blue", option2: "S", price: 5000, available: false, featured_image: { src: "//cdn.shopify.com/s/files/blue.jpg" } },
      { id: 2, title: "White / M", option1: "White", option2: "M", price: 5500, available: true, featured_image: { src: "//cdn.shopify.com/s/files/white.jpg" } },
    ],
  };
  it("reads the theme product JSON and the variant selected in the cart form", () => {
    const doc = page(`<head><link href="https://cdn.shopify.com/s/x.css"></head><body>
      <script type="application/json" data-product-json>${JSON.stringify(theme)}</script>
      <form action="/cart/add"><input type="hidden" name="id" value="2"><button name="add">Add to cart</button></form></body>`);
    const p = detectProduct(doc, "https://look-ai-demo.myshopify.com/products/blue-classic-shirt", { globals: { Shopify: { currency: { active: "USD" } } } })!;
    expect(p).toMatchObject({
      source: "shopify", name: "Blue Classic Shirt", externalProductId: "777", externalVariantId: "2",
      color: "White", size: "M", price: 55, currency: "USD", imageUrl: "https://cdn.shopify.com/s/files/white.jpg", categoryHint: "Shirts",
    });
    expect(p.variants).toHaveLength(2);
  });
  it("falls back to ShopifyAnalytics + JSON-LD when the theme has no product JSON", () => {
    const doc = page(`<head><script type="application/ld+json">{"@type":"Product","name":"Tee","image":"https://cdn.shopify.com/tee.jpg","offers":{"price":"20.00","priceCurrency":"EUR"}}</script></head>
      <body><form action="/cart/add"><input name="id" value="11"></form></body>`);
    const p = detectProduct(doc, "https://shop.test/products/tee", { globals: { ShopifyAnalytics: { meta: { product: { id: 5, type: "T-Shirts", variants: [{ id: 11, public_title: "Black / L", price: 2000 }] } } } } })!;
    expect(p).toMatchObject({ source: "json_ld", name: "Tee", externalProductId: "5", externalVariantId: "11", price: 20, categoryHint: "T-Shirts" });
  });
});

describe("WooCommerce", () => {
  it("reads the product, the variation form and the selected attributes", () => {
    const variations = [
      { variation_id: 41, attributes: { attribute_pa_color: "red", attribute_size: "m" }, image: { full_src: "https://wp.test/red.jpg" }, display_price: 39, is_in_stock: true },
      { variation_id: 42, attributes: { attribute_pa_color: "blue", attribute_size: "m" }, image: { full_src: "https://wp.test/blue.jpg" }, display_price: 39, is_in_stock: true },
    ];
    const doc = page(`<body class="woocommerce single-product"><div class="product">
      <div class="woocommerce-product-gallery__image"><img src="https://wp.test/main-600.jpg" data-large_image="https://wp.test/main.jpg"></div>
      <div class="summary"><h1 class="product_title">Summer Blouse</h1><p class="price"><span class="amount">€39,00</span></p>
      <form class="variations_form cart" data-product_id="40" data-product_variations='${JSON.stringify(variations)}'>
        <select name="attribute_pa_color"><option value="">Choose</option><option value="red">Red</option><option value="blue" selected>Blue</option></select>
        <select name="attribute_size"><option value="m" selected>M</option></select>
        <input type="hidden" name="variation_id" value="42"><button name="add-to-cart" value="40">Add to cart</button>
      </form><span class="posted_in"><a>Blouses</a></span></div></div></body>`);
    // The shopper picked "Blue" in the theme's own dropdown.
    doc.querySelector<HTMLSelectElement>('select[name="attribute_pa_color"]')!.value = "blue";
    expect(detectProduct(doc, "https://wp.test/product/summer-blouse/")).toMatchObject({
      source: "woocommerce", name: "Summer Blouse", externalProductId: "40", externalVariantId: "42", color: "Blue", size: "M",
      price: 39, imageUrl: "https://wp.test/blue.jpg", categoryHint: "Blouses",
    });
  });
});

describe("merchant selectors and JS API", () => {
  it("uses merchant-configured selectors on a custom site", () => {
    const doc = page(`<body><h2 class="pdp-name">Wool Coat</h2><div class="pdp-img"><img data-src="/img/coat.jpg"></div><b class="pdp-price">€ 210</b>
      <select id="sz"><option value="40">40</option><option value="42" selected>EU 42</option></select></body>`);
    doc.querySelector<HTMLSelectElement>("#sz")!.value = "42";
    expect(detectProduct(doc, "https://custom.test/coat", { selectors: { productName: ".pdp-name", productImage: ".pdp-img img", price: ".pdp-price", size: "#sz" } }))
      .toMatchObject({ source: "selectors", name: "Wool Coat", imageUrl: "https://custom.test/img/coat.jpg", price: 210, size: "EU 42" });
  });
  it("prefers what the merchant passes through TryOnAI.setProduct", () => {
    const doc = page(`<head><meta property="og:type" content="product"><meta property="og:title" content="Wrong"><meta property="og:image" content="https://x.test/w.jpg"><meta property="product:price:amount" content="1"></head>`);
    expect(detectProduct(doc, "https://spa.test/p/1", { jsProduct: { name: "Right", image: "https://x.test/r.jpg", color: "Red", category: "dresses" } }))
      .toMatchObject({ source: "js_api", name: "Right", imageUrl: "https://x.test/r.jpg", color: "Red", categoryHint: "dresses", price: 1 });
  });
  it("survives invalid merchant selectors", () => {
    const doc = page(`<head><meta property="og:type" content="product"><meta property="og:title" content="Tee"><meta property="og:image" content="https://x.test/t.jpg"></head>`);
    expect(detectProduct(doc, "https://x.test/t", { selectors: { productName: "!!bad((" } })?.name).toBe("Tee");
  });
});

describe("plugin defaults", () => {
  it("keeps the shopper's live selection when a plugin passes product defaults", () => {
    const doc = page(`<body><select name="attribute_pa_color"><option value="red">Red</option><option value="blue">Blue</option></select></body>`);
    doc.querySelector<HTMLSelectElement>("select")!.value = "blue";
    const js = { name: "Summer Blouse", image: "https://wp.test/main.jpg", variants: [{ id: "1", color: "blue", imageUrl: "https://wp.test/blue.jpg" }] };
    expect(detectProduct(doc, "https://wp.test/p", { jsProduct: js, jsProductIsDefault: true })).toMatchObject({ color: "Blue", imageUrl: "https://wp.test/blue.jpg" });
    const strict = detectProduct(doc, "https://wp.test/p", { jsProduct: js })!;
    expect(strict.color).toBeUndefined();
    expect(strict.imageUrl).toBe("https://wp.test/main.jpg");
  });
});
