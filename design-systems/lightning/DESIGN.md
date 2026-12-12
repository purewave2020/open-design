# Design System Inspired by Lightning Design System

> Category: Professional & Corporate
> Salesforce Lightning — a huge SaaS component system with enterprise form and table standards.

## 1. Visual Theme & Atmosphere

Lightning Design System is Salesforce's design system. Salesforce Lightning — a huge SaaS component system with enterprise form and table standards.

- **Visual style:** enterprise SaaS, CRM density, clear brand blue
- **Design intent:** Keep outputs recognizable as Lightning Design System while preserving usability, accessibility and readability.
- **Official reference:** https://www.lightningdesignsystem.com

## 2. Color

- **Primary:** `#0176d3` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f3f3f3` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#fafaf9` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#181818` — Headings and body copy.
- **Secondary Text:** `#3e3e3c` — Secondary copy and labels.
- **Muted Text:** `#706e6b` — Captions, placeholders and helper text.
- **Accent Link:** `#0b5cab` — Links, metadata and tertiary emphasis.
- **Border:** `#c9c9c9` — Control and card borders.
- **Divider:** `#e5e5e5` — Inner separators.
- **Success:** `#2e844a` — Positive status.
- **Warning:** `#dd7a01` — Caution status.
- **Danger:** `#ba0517` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Salesforce Sans", -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Salesforce Sans", -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** Consolas, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 12 / 13 / 14 / 16 / 20 / 24 / 28 / 32 px (body baseline 14px)
- **Line height:** body 1.5, headings 1.25

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Lightning Design System; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 4px, medium 8px, large 12px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 2px rgba(0, 0, 0, 0.1)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Record pages with highlight panels, tabs and related lists.
- Data tables with inline edit, sorting and row actions.
- Form elements with stacked / horizontal labels and help text.

## 7. Do's and Don'ts

- **Do:** Use the utility classes and design tokens for spacing.
- **Do:** Keep forms aligned to a single label pattern per page.
- **Don't:** Do not stack more than one brand button in a group.
- **Don't:** Do not place critical actions only in overflow menus.

## 8. Best For

- CRM, large SaaS suites and enterprise forms / tables.
