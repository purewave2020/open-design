# Design System Inspired by Spectrum

> Category: Professional & Corporate
> Adobe Spectrum — professional creative tooling, dark themes and dense toolbar design.

## 1. Visual Theme & Atmosphere

Spectrum is Adobe's design system. Adobe Spectrum — professional creative tooling, dark themes and dense toolbar design.

- **Visual style:** creative tools, dense toolbars, neutral canvas, dark-theme ready
- **Design intent:** Keep outputs recognizable as Spectrum while preserving usability, accessibility and readability.
- **Official reference:** https://spectrum.adobe.com

## 2. Color

- **Primary:** `#1473e6` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f8f8f8` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f1f1f1` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#222222` — Headings and body copy.
- **Secondary Text:** `#464646` — Secondary copy and labels.
- **Muted Text:** `#6e6e6e` — Captions, placeholders and helper text.
- **Accent Link:** `#0d66d0` — Links, metadata and tertiary emphasis.
- **Border:** `#d5d5d5` — Control and card borders.
- **Divider:** `#e6e6e6` — Inner separators.
- **Success:** `#12805c` — Positive status.
- **Warning:** `#cb6f10` — Caution status.
- **Danger:** `#d7373f` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Adobe Clean", "Source Sans Pro", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Adobe Clean", "Source Sans Pro", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** "Source Code Pro", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 11 / 12 / 14 / 16 / 18 / 22 / 28 / 36 px (body baseline 14px)
- **Line height:** body 1.5, headings 1.3

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Spectrum; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 4px, medium 8px, large 16px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 4px rgba(0, 0, 0, 0.15)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Action buttons, action groups and quiet controls for toolbars.
- Panels, popovers and trays for dense property editing.
- Sliders, color wheels and field groups tuned for creative input.

## 7. Do's and Don'ts

- **Do:** Support light, dark and darkest themes from one token set.
- **Do:** Prefer quiet controls inside dense toolbars.
- **Don't:** Do not use the accent color for non-interactive decoration.
- **Don't:** Do not break the 8px spacing rhythm in panels.

## 8. Best For

- Creative and professional tools, editors and dark-theme heavy apps.
