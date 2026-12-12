# Design System Inspired by Vant

> Category: Professional & Corporate
> Youzan Vant — lightweight, easy-to-use mobile Vue components proven in e-commerce.

## 1. Visual Theme & Atmosphere

Vant is 有赞 Youzan's design system. Youzan Vant — lightweight, easy-to-use mobile Vue components proven in e-commerce.

- **Visual style:** lightweight mobile Vue components, clean and practical
- **Design intent:** Keep outputs recognizable as Vant while preserving usability, accessibility and readability.
- **Official reference:** https://vant-ui.github.io/vant

## 2. Color

- **Primary:** `#1989fa` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f7f8fa` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f2f3f5` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#323233` — Headings and body copy.
- **Secondary Text:** `#646566` — Secondary copy and labels.
- **Muted Text:** `#969799` — Captions, placeholders and helper text.
- **Accent Link:** `#c8c9cc` — Links, metadata and tertiary emphasis.
- **Border:** `#ebedf0` — Control and card borders.
- **Divider:** `#f2f3f5` — Inner separators.
- **Success:** `#07c160` — Positive status.
- **Warning:** `#ff976a` — Caution status.
- **Danger:** `#ee0a24` — Destructive actions and errors.

## 3. Typography

- **Display font:** -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Roboto, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Roboto, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** Menlo, Monaco, Consolas, monospace
- **Type scale:** 10 / 12 / 14 / 16 / 18 / 20 / 24 / 30 px (body baseline 14px)
- **Line height:** body 1.43, headings 1.3

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Vant; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 2px, medium 4px, large 8px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 12px rgba(100, 101, 102, 0.12)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Cell, field and form for mobile input.
- Tabbar, nav bar, popup and action sheet.
- Goods action bar, submit bar and coupon list for commerce.

## 7. Do's and Don'ts

- **Do:** Keep touch targets at least 44px tall.
- **Do:** Use popups and action sheets instead of desktop modals.
- **Don't:** Do not use dense tables on mobile.
- **Don't:** Do not stack more than two primary buttons.

## 8. Best For

- Mobile Vue apps, H5 commerce and lightweight mobile tools.
