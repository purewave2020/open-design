# Design System Inspired by Element Plus

> Category: Professional & Corporate
> Ele.me Element Plus — the first choice in the Vue ecosystem; quick to learn with a rich community.

## 1. Visual Theme & Atmosphere

Element Plus is 饿了么 Ele.me's design system. Ele.me Element Plus — the first choice in the Vue ecosystem; quick to learn with a rich community.

- **Visual style:** consistency, feedback, efficiency, controllability
- **Design intent:** Keep outputs recognizable as Element Plus while preserving usability, accessibility and readability.
- **Official reference:** https://element-plus.org

## 2. Color

- **Primary:** `#409eff` — Brand / primary action color. Use for the one main action per region.
- **On Primary:** `#ffffff` — Text and icons placed on the primary color.
- **Background:** `#f2f3f5` — Page background.
- **Surface:** `#ffffff` — Cards, panels and containers.
- **Surface Alt:** `#fafafa` — Subtle fills, hover rows and grouped backgrounds.
- **Text:** `#303133` — Headings and body copy.
- **Secondary Text:** `#606266` — Secondary copy and labels.
- **Muted Text:** `#909399` — Captions, placeholders and helper text.
- **Accent Link:** `#a8abb2` — Links, metadata and tertiary emphasis.
- **Border:** `#dcdfe6` — Control and card borders.
- **Divider:** `#ebeef5` — Inner separators.
- **Success:** `#67c23a` — Positive status.
- **Warning:** `#e6a23c` — Caution status.
- **Danger:** `#f56c6c` — Destructive actions and errors.

## 3. Typography

- **Display font:** "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Body font:** "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
- **Mono font:** ui-monospace, SFMono-Regular, Menlo, Consolas, monospace
- **Type scale:** 12 / 13 / 14 / 16 / 18 / 20 / 24 / 30 px (body baseline 14px)
- **Line height:** body 1.5, headings 1.3

## 4. Spacing & Layout

- **Base unit:** 4px, laid out on an 8px rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32 / 48).
- **Container:** max 1200px; gutters 32px desktop, 24px tablet, 16px phone.
- **Density:** follow the component sizes of Element Plus; keep one density level per page.

## 5. Shape & Elevation

- **Radius:** small 2px, medium 4px, large 8px, pill 9999px.
- **Elevation:** hairline ring `0 0 0 1px` border for flat surfaces; raised `0 2px 12px rgba(0, 0, 0, 0.1)` for menus, popovers and floating cards.
- **Focus:** a visible focus ring in the primary color on every interactive element.

## 6. Components

- el-container layout with aside menu and header.
- el-table / el-form / el-dialog for admin CRUD.
- Message, notification and popconfirm for feedback.

## 7. Do's and Don'ts

- **Do:** Keep the 14px base and light borders for admin pages.
- **Do:** Use plain / text buttons for secondary actions.
- **Don't:** Do not mix round and square buttons in one group.
- **Don't:** Do not use saturated colors for large backgrounds.

## 8. Best For

- Vue admin consoles and quick-to-build internal tools.
