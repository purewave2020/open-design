# Design System Inspired by Primer

> Category: Professional & Corporate
> GitHub Primer — the canon for developer products, open and transparent with strong accessibility.

## 1. Visual Theme & Atmosphere

Primer is GitHub's design system. GitHub Primer — the canon for developer products, open and transparent with strong accessibility.

- **Visual style:** developer product, open source transparency, functional density
- **Design intent:** Keep outputs recognizable as Primer while preserving usability, accessibility and readability.
- **Official reference:** https://primer.style

## 2. Color

- **Primary:** `#1f883d` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f6f8fa` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f6f8fa` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#1f2328` — Headings and body copy.
- **Secondary Text:** `#31363d` — Secondary copy and labels.
- **Muted Text:** `#59636e` — Captions, placeholders and helper text.
- **Accent Link:** `#0969da` — Links, metadata and tertiary emphasis.
- **Border:** `#d1d9e0` — Control and card borders.
- **Divider:** `#e1e6eb` — Inner separators.
- **Success:** `#1a7f37` — Positive status.
- **Warning:** `#9a6700` — Caution status.
- **Danger:** `#d1242f` — Destructive actions and errors.

## 3. Typography

- **Display font:** -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** "Mona Sans Mono", SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace
- **Type scale:** 12 / 12 / 14 / 16 / 20 / 24 / 32 / 40 px (body baseline 14px)
- **Line height:** body 1.5, headings 1.25

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Primer; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 6px, medium 8px, large 12px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 0 rgba(31, 35, 40, 0.04), 0 1px 3px rgba(31, 35, 40, 0.12)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Buttons (default, primary, invisible, danger) with counters.
- Boxes, timelines and tabular data for repositories and issues.
- Underline navigation, labels and state badges (open / merged / closed).

## 7. Do's and Don'ts

- **Do:** Use functional color tokens (fg / bg / border / accent).
- **Do:** Keep information dense but scannable.
- **Don't:** Do not use green for anything but the main positive action.
- **Don't:** Do not remove visible focus outlines.

## 8. Best For

- Developer tools, code platforms and SaaS for engineers.
