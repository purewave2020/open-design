# Design System Inspired by Atlassian Design System

> Category: Professional & Corporate
> Atlassian Design System — collaboration interaction patterns and a clearly layered token system.

## 1. Visual Theme & Atmosphere

Atlassian Design System is Atlassian's design system. Atlassian Design System — collaboration interaction patterns and a clearly layered token system.

- **Visual style:** collaboration tools, layered tokens, clear hierarchy
- **Design intent:** Keep outputs recognizable as Atlassian Design System while preserving usability, accessibility and readability.
- **Official reference:** https://atlassian.design

## 2. Color

- **Primary:** `#0c66e4` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f7f8f9` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f1f2f4` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#172b4d` — Headings and body copy.
- **Secondary Text:** `#44546f` — Secondary copy and labels.
- **Muted Text:** `#626f86` — Captions, placeholders and helper text.
- **Accent Link:** `#0055cc` — Links, metadata and tertiary emphasis.
- **Border:** `#dcdfe4` — Control and card borders.
- **Divider:** `#f1f2f4` — Inner separators.
- **Success:** `#22a06b` — Positive status.
- **Warning:** `#e2b203` — Caution status.
- **Danger:** `#c9372c` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Atlassian Sans", -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Atlassian Sans", -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** "Atlassian Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 11 / 12 / 14 / 16 / 20 / 24 / 29 / 35 px (body baseline 14px)
- **Line height:** body 1.43, headings 1.2

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Atlassian Design System; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 4px, medium 8px, large 12px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 1px rgba(9, 30, 66, 0.25), 0 0 1px rgba(9, 30, 66, 0.31)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Boards, issue cards and inline edit for work items.
- Side navigation with project switcher and top navigation.
- Lozenges, avatars and mentions for collaboration states.

## 7. Do's and Don'ts

- **Do:** Use elevation.surface tokens for every layer.
- **Do:** Keep inline editing obvious and reversible.
- **Don't:** Do not use more than two lozenge colors in one row.
- **Don't:** Do not hide collaborative context (avatars, owners).

## 8. Best For

- Collaboration, project management and developer workflow tools.
