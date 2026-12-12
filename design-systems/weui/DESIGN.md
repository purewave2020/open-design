# Design System Inspired by WeUI

> Category: Professional & Corporate
> WeChat WeUI — native mini-program experience, light and restrained, the WeChat ecosystem standard.

## 1. Visual Theme & Atmosphere

WeUI is 微信 WeChat's design system. WeChat WeUI — native mini-program experience, light and restrained, the WeChat ecosystem standard.

- **Visual style:** native mini-program feel, light and restrained, WeChat green
- **Design intent:** Keep outputs recognizable as WeUI while preserving usability, accessibility and readability.
- **Official reference:** https://weui.io

## 2. Color

- **Primary:** `#07c160` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#ededed` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#f7f7f7` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#1a1a1a` — Headings and body copy.
- **Secondary Text:** `#737373` — Secondary copy and labels.
- **Muted Text:** `#b2b2b2` — Captions, placeholders and helper text.
- **Accent Link:** `#576b95` — Links, metadata and tertiary emphasis.
- **Border:** `#e5e5e5` — Control and card borders.
- **Divider:** `#f2f2f2` — Inner separators.
- **Success:** `#07c160` — Positive status.
- **Warning:** `#fa9d3b` — Caution status.
- **Danger:** `#fa5151` — Destructive actions and errors.

## 3. Typography

- **Display font:** system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 12 / 14 / 17 / 17 / 20 / 22 / 24 / 30 px (body baseline 17px)
- **Line height:** body 1.41, headings 1.4

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of WeUI; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 4px, medium 8px, large 12px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 8px rgba(0, 0, 0, 0.06)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- Cells and cell groups as the base list pattern.
- Full-width primary buttons, action sheets and half-screen dialogs.
- Msg pages (success / warn) and toasts for results.

## 7. Do's and Don'ts

- **Do:** Keep pages light with the gray background and white cells.
- **Do:** Use one green primary button per screen.
- **Don't:** Do not add heavy shadows or gradients.
- **Don't:** Do not override native navigation bar behavior.

## 8. Best For

- WeChat mini-programs, H5 pages inside WeChat and light mobile flows.
