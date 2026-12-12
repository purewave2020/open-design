# Design System Inspired by Cloudscape

> Category: Professional & Corporate
> AWS Cloudscape — complex cloud-console scenarios, data tables and step-by-step wizards.

## 1. Visual Theme & Atmosphere

Cloudscape is AWS's design system. AWS Cloudscape — complex cloud-console scenarios, data tables and step-by-step wizards.

- **Visual style:** cloud consoles, data tables, guided workflows
- **Design intent:** Keep outputs recognizable as Cloudscape while preserving usability, accessibility and readability.
- **Official reference:** https://cloudscape.design

## 2. Color

- **Primary:** `#0972d3` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#fafafa` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f4f4f4` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#000716` — Headings and body copy.
- **Secondary Text:** `#414d5c` — Secondary copy and labels.
- **Muted Text:** `#5f6b7a` — Captions, placeholders and helper text.
- **Accent Link:** `#0972d3` — Links, metadata and tertiary emphasis.
- **Border:** `#b6bec9` — Control and card borders.
- **Divider:** `#e9ebed` — Inner separators.
- **Success:** `#037f0c` — Positive status.
- **Warning:** `#8d6605` — Caution status.
- **Danger:** `#d91515` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Open Sans", "Helvetica Neue", Roboto, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Open Sans", "Helvetica Neue", Roboto, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** Monaco, Menlo, Consolas, monospace
- **Type scale:** 12 / 12 / 14 / 16 / 18 / 20 / 24 / 42 px (body baseline 14px)
- **Line height:** body 1.43, headings 1.25

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Cloudscape; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 8px, medium 16px, large 20px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 1px rgba(0, 7, 22, 0.12), 0 4px 20px rgba(0, 7, 22, 0.1)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- App layout with side navigation, breadcrumbs and split panel.
- Tables / cards collections with filtering, pagination and preferences.
- Wizards, forms and status indicators for resource workflows.

## 7. Do's and Don'ts

- **Do:** Pair every collection with filtering and empty states.
- **Do:** Use wizards for multi-step resource creation.
- **Don't:** Do not nest containers more than two levels.
- **Don't:** Do not truncate resource identifiers without a tooltip.

## 8. Best For

- Cloud consoles, infrastructure dashboards and operational tooling.
