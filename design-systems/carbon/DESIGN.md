# Design System Inspired by Carbon Design System

> Category: Professional & Corporate
> IBM Carbon — complex enterprise scenarios, data-dense interfaces and an A11y benchmark.

## 1. Visual Theme & Atmosphere

Carbon Design System is IBM's design system. IBM Carbon — complex enterprise scenarios, data-dense interfaces and an A11y benchmark.

- **Visual style:** rational grid, square geometry, IBM Plex, data density
- **Design intent:** Keep outputs recognizable as Carbon Design System while preserving usability, accessibility and readability.
- **Official reference:** https://carbondesignsystem.com

## 2. Color

- **Primary:** `#0f62fe` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#ffffff` — Page background.
- **Surface:** `#f4f4f4` — Cards, panels and containers.
- **Surface Alt:** `#e8e8e8` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#161616` — Headings and body copy.
- **Secondary Text:** `#393939` — Secondary copy and labels.
- **Muted Text:** `#525252` — Captions, placeholders and helper text.
- **Accent Link:** `#6f6f6f` — Links, metadata and tertiary emphasis.
- **Border:** `#8d8d8d` — Control and card borders.
- **Divider:** `#e0e0e0` — Inner separators.
- **Success:** `#24a148` — Positive status.
- **Warning:** `#f1c21b` — Caution status.
- **Danger:** `#da1e28` — Destructive actions and errors.

## 3. Typography

- **Display font:** "IBM Plex Sans", "IBM Plex Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "IBM Plex Sans", "IBM Plex Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 12 / 14 / 16 / 20 / 28 / 32 / 42 / 54 px (body baseline 16px)
- **Line height:** body 1.43, headings 1.2

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Carbon Design System; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 0px, medium 0px, large 0px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 6px rgba(0, 0, 0, 0.3)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Rectangular buttons (primary, secondary, tertiary, ghost, danger) with icon right.
- Data tables with batch actions, toolbars and expandable rows.
- Tiles, structured lists and the UI shell header / side nav.

## 7. Do's and Don'ts

- **Do:** Align everything to the 2x grid and 8px mini unit.
- **Do:** Use layer tokens to separate surfaces instead of shadows.
- **Don't:** Do not round button or input corners.
- **Don't:** Do not rely on color alone to convey status.

## 8. Best For

- B2B / enterprise consoles, analytics and data-heavy admin tools.
