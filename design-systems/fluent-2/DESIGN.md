# Design System Inspired by Fluent Design 2

> Category: Professional & Corporate
> Microsoft Fluent 2 — depth, material, motion, light and scale; strong dark mode and cross-platform unity.

## 1. Visual Theme & Atmosphere

Fluent Design 2 is Microsoft's design system. Microsoft Fluent 2 — depth, material, motion, light and scale; strong dark mode and cross-platform unity.

- **Visual style:** light, depth, motion, material and scale; calm neutral surfaces
- **Design intent:** Keep outputs recognizable as Fluent Design 2 while preserving usability, accessibility and readability.
- **Official reference:** https://fluent2.microsoft.design

## 2. Color

- **Primary:** `#0f6cbd` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#fafafa` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f5f5f5` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#242424` — Headings and body copy.
- **Secondary Text:** `#424242` — Secondary copy and labels.
- **Muted Text:** `#616161` — Captions, placeholders and helper text.
- **Accent Link:** `#115ea3` — Links, metadata and tertiary emphasis.
- **Border:** `#d1d1d1` — Control and card borders.
- **Divider:** `#e0e0e0` — Inner separators.
- **Success:** `#107c10` — Positive status.
- **Warning:** `#bc4b09` — Caution status.
- **Danger:** `#c50f1f` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Segoe UI Variable Display", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** "Cascadia Code", Consolas, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 10 / 12 / 14 / 16 / 20 / 28 / 40 / 68 px (body baseline 14px)
- **Line height:** body 1.43, headings 1.2

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Fluent Design 2; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 4px, medium 6px, large 8px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 4px rgba(0, 0, 0, 0.14), 0 0 2px rgba(0, 0, 0, 0.12)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Primary, secondary, outline, subtle and transparent buttons.
- Cards and dialogs layered with shadow tokens (2 / 4 / 8 / 16 / 28 / 64).
- Command bars, tabs and the side navigation pane for app shells.

## 7. Do's and Don'ts

- **Do:** Use the neutral ramp for structure and the brand ramp for emphasis.
- **Do:** Scale shadows with elevation instead of borders.
- **Don't:** Do not use pure black for text on light themes.
- **Don't:** Do not round corners beyond the 4–8px scale on controls.

## 8. Best For

- Productivity tools, Windows / Microsoft 365 style apps and design-token driven multi-platform systems.
