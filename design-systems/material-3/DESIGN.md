# Design System Inspired by Material Design 3

> Category: Professional & Corporate
> Google Material Design 3 — dynamic color (Material You), cross-platform consistency and the most detailed public specs.

## 1. Visual Theme & Atmosphere

Material Design 3 is Google's design system. Google Material Design 3 — dynamic color (Material You), cross-platform consistency and the most detailed public specs.

- **Visual style:** dynamic color, tonal surfaces, expressive rounded shapes
- **Design intent:** Keep outputs recognizable as Material Design 3 while preserving usability, accessibility and readability.
- **Official reference:** https://m3.material.io

## 2. Color

- **Primary:** `#6750a4` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#fef7ff` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f3edf7` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#1d1b20` — Headings and body copy.
- **Secondary Text:** `#49454f` — Secondary copy and labels.
- **Muted Text:** `#625b71` — Captions, placeholders and helper text.
- **Accent Link:** `#7d5260` — Links, metadata and tertiary emphasis.
- **Border:** `#cac4d0` — Control and card borders.
- **Divider:** `#e7e0ec` — Inner separators.
- **Success:** `#386a20` — Positive status.
- **Warning:** `#7d5700` — Caution status.
- **Danger:** `#b3261e` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Roboto Flex", Roboto, "Noto Sans SC", sans-serif
- **Body font:** Roboto, "Noto Sans SC", Arial, sans-serif
- **Mono font:** "Roboto Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 12 / 14 / 16 / 22 / 24 / 32 / 45 / 57 px (body baseline 16px)
- **Line height:** body 1.5, headings 1.2

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Material Design 3; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 8px, medium 12px, large 16px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 1px 3px rgba(0, 0, 0, 0.15), 0 1px 2px rgba(0, 0, 0, 0.3)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Filled, tonal, outlined and text buttons; FAB for the primary screen action.
- Cards on tonal surface containers; chips for filters and input.
- Navigation bar / rail / drawer chosen by window size class.

## 7. Do's and Don'ts

- **Do:** Derive the palette from one seed color through tonal roles.
- **Do:** Use shape scale tokens (extra-small to extra-large) consistently.
- **Don't:** Do not mix shadows and tonal elevation on the same surface.
- **Don't:** Do not hard-code colors outside the role tokens.

## 8. Best For

- Learning a general-purpose design language; Android and cross-platform products.
