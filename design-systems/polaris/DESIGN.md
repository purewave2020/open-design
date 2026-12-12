# Design System Inspired by Polaris

> Category: Professional & Corporate
> Shopify Polaris — deep e-commerce focus and the reference for merchant admin interaction patterns.

## 1. Visual Theme & Atmosphere

Polaris is Shopify's design system. Shopify Polaris — deep e-commerce focus and the reference for merchant admin interaction patterns.

- **Visual style:** merchant-first admin, calm neutrals, dark primary actions
- **Design intent:** Keep outputs recognizable as Polaris while preserving usability, accessibility and readability.
- **Official reference:** https://polaris.shopify.com

## 2. Color

- **Primary:** `#303030` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f1f1f1` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f7f7f7` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#303030` — Headings and body copy.
- **Secondary Text:** `#4a4a4a` — Secondary copy and labels.
- **Muted Text:** `#616161` — Captions, placeholders and helper text.
- **Accent Link:** `#005bd3` — Links, metadata and tertiary emphasis.
- **Border:** `#e3e3e3` — Control and card borders.
- **Divider:** `#ebebeb` — Inner separators.
- **Success:** `#29845a` — Positive status.
- **Warning:** `#b28400` — Caution status.
- **Danger:** `#e51c00` — Destructive actions and errors.

## 3. Typography

- **Display font:** Inter, -apple-system, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** Inter, -apple-system, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 11 / 12 / 13 / 14 / 16 / 20 / 24 / 30 px (body baseline 13px)
- **Line height:** body 1.54, headings 1.25

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Polaris; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 8px, medium 12px, large 16px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 0 rgba(26, 26, 26, 0.07), 0 1px 3px rgba(26, 26, 26, 0.12)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Page header with primary + secondary actions; resource index tables.
- Cards (LegacyCard / Card) with sections and inline actions.
- Badges, banners and toasts for order and fulfilment status.

## 7. Do's and Don'ts

- **Do:** Put the single primary action at the top-right of the page.
- **Do:** Write merchant-friendly, action-led copy.
- **Don't:** Do not use more than one primary button per view.
- **Don't:** Do not invent new status colors beyond the tone set.

## 8. Best For

- Commerce back offices, merchant dashboards and SaaS admin panels.
