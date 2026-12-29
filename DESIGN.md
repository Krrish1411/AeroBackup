# DESIGN.md — AeroBackup Design System & UI Contract

**Archetype:** Daily Utility / Local-First Backup & Storage Instrument (Android-First + Future PC Companion)  
**Visual Personality:** Precision utilitarian, calm, high-contrast, tactile, zero-bloat. Inspired by clean industrial storage instruments—never flashy SaaS marketing templates.

---

## 1. Color System (Light Default + Semantic Dark Mode + Customizable Accents)

All components MUST use semantic CSS custom properties from `src/styles/tokens.css`. Never hardcode raw hex values or undefined Tailwind tokens (e.g., `brand-*`, `navy-*`) inside components.

### Base Surface & Text Tokens
| Token | Light Mode (Default) | Dark Mode (`.dark`) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F6F7F9` | `#0C0E12` | App background |
| `--bg-surface` | `#FFFFFF` | `#14181F` | Cards, sheets, panels |
| `--bg-subtle` | `#ECEFF3` | `#1C222B` | Inset pills, tracks, secondary rows |
| `--border-subtle` | `#DCE1E8` | `#262E3B` | Hairline borders (`1px`) |
| `--border-strong` | `#C3CBD6` | `#364152` | Active borders, inputs |
| `--ink-primary` | `#11161F` | `#F2F5F9` | Primary text (Light >= 15:1 contrast) |
| `--ink-secondary` | `#475467` | `#A0ACBD` | Metadata, sublabels (Light >= 6.5:1) |
| `--ink-muted` | `#667085` | `#7A8699` | Captions, disabled (Light >= 4.6:1) |
| `--status-success` | `#0E7A4D` | `#34D399` | Verified checksum, backup complete |
| `--status-warn` | `#B45309` | `#FBBF24` | Shizuku inactive, low battery, large junk |
| `--status-danger` | `#B42318` | `#F87171` | Purge / destructive actions |

### User-Customizable Accent Presets (`data-accent="..."` on `<html>`)
Persisted in `localStorage` (`aerobackup_theme_v1`). Every preset guarantees **WCAG AA (>= 4.5:1 text contrast)** in both Light and Dark modes:

| Preset Key | Display Name | Light `--accent` | Light `--accent-ink` | Light `--accent-soft` | Dark `--accent` | Dark `--accent-ink` | Dark `--accent-soft` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `teal` *(default)* | Industrial Teal | `#0F766E` | `#FFFFFF` | `#E6F4F2` | `#2DD4BF` | `#062422` | `#112B2A` |
| `cobalt` | Signal Cobalt | `#1D4ED8` | `#FFFFFF` | `#E8F0FE` | `#60A5FA` | `#0B1A33` | `#13233D` |
| `emerald` | Vault Emerald | `#047857` | `#FFFFFF` | `#E6F5EF` | `#34D399` | `#052319` | `#102B22` |
| `amber` | Forge Amber | `#B45309` | `#FFFFFF` | `#FEF3E6` | `#FBBF24` | `#291502` | `#2E2210` |
| `slate` | Monochrome Steel | `#334155` | `#FFFFFF` | `#EEF1F5` | `#CBD5E1` | `#0F172A` | `#1E2633` |

---

## 2. Typography (Latin `.woff2` Only — Max ~180 KB Total)

- **UI Sans:** `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700` — Latin `.woff2` only via `src/styles/fonts.css`)
- **Technical Mono:** `JetBrains Mono` (weights `400`, `500` — Latin `.woff2` only) for file sizes, compression ratios (`-38.4%`), `BLAKE3` hashes, folder paths, and throughput (`142 MB/s`).
- **Numeric Rule:** Every KPI, file size, percentage, and countdown MUST use `tabular-nums` and fluid `clamp(...)` sizing so 7-to-9-digit numbers never wrap awkwardly or overflow at `360px` width.

---

## 3. Shape, Spacing & Surface Geometry

- **Border Radius:** Cards `16px` (`rounded-2xl`), Controls/Inputs `12px` (`rounded-xl`), Pills/Badges `9999px` (`rounded-full`), Bottom Sheets top `20px`.
- **Touch Targets:** Minimum `44px x 44px` on all mobile buttons, checkboxes, and list actions (Fitts's Law).
- **Dark Mode Depth:** Never use heavy dark drop shadows; use `1px solid var(--border-subtle)` and subtle top border luminance instead.
- **Scrolling Lists:** Zero `backdrop-blur` and zero multi-layer box shadows on scrolling list items. Reserve blur strictly for sticky headers and modal backdrops.

---

## 4. Approved UI Primitives (Do Not Hand-Roll)

| Need | Approved Library | Usage in AeroBackup |
| :--- | :--- | :--- |
| Toasts & Undo | `sonner` | Backup complete, checksum verified, junk cleaned |
| Mobile Bottom Sheets | `vaul` | Backup Options, Archive Inspector, File Details, Verify-Then-Purge Sheet |
| Animated KPIs | `@number-flow/react` | Total Space Reclaimable, Compression Savings, Archive Size |
| Dialogs / Tabs / Popovers / Switches | `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-switch`, `@radix-ui/react-popover` | Accessible settings, Update/Notice Popup, custom dropdowns (NEVER native `<select>`) |
| Icons | `lucide-react` | Consistent `1.75px` stroke SVG icons everywhere |
| Storage Charts | Custom Responsive SVG (`useContainerWidth` `ResizeObserver`) | Storage Donut/Ring & Category Breakdown Bar (ZERO `recharts` / `chart.js`) |

---

## 5. Motion Laws & Micro-Interactions (Daily Utility Profile)

- **Authored Curves:**
  - Entrances: `cubic-bezier(0.23, 1, 0.32, 1)` (`180ms`–`220ms`)
  - On-screen moves / Sliding Pill: `cubic-bezier(0.77, 0, 0.175, 1)` (`200ms`)
  - Bottom sheets (`vaul`): `cubic-bezier(0.32, 0.72, 0, 1)` (`260ms`)
  - Exits (always 25% faster): `cubic-bezier(0.4, 0, 1, 1)` (`120ms`–`150ms`)
- **Approved Patterns:** Tactile Press (`active:scale-[0.97]`), Tab Pill Glide (`useSlidingPill` with `ResizeObserver`), Button-to-Progress (zero layout jump), **Hold-to-Confirm (`1.2s` crimson fill + haptic pulse) for Verify-Then-Purge permanent deletes**, Skeleton Shimmer Handoff, Crossfade Icons w/ Blur (`160ms`).
- **0ms Rule:** Never animate high-frequency interactions (typing in search, rapid checkbox selection across 50 files, scrolling).
- **Interruptible Safety:** Rapid taps cancelling an animation MUST preserve exact final state, focus, and content.
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` globally.
- **Hover Guard:** Wrap all hover transforms/glows in `@media (hover: hover) and (pointer: fine)`.

---

## 6. Strict Anti-Patterns & Production Edge-Case Floor (NON-NEGOTIABLE)

- **BANNED:** AI purple/pink gradients, neon glows, glassmorphic noise cards, colored left-border card stripes, default untouched shadcn styling, bouncing icons, and **emojis as UI icons**.
- **One-Standout Rule:** Allowed ONLY on the GitHub Pages Welcome Hero (one subtle interactive lossless compression-savings visualizer). Strictly ZERO decorative showcase effects inside the Android app views.
- **360px Mobile Reflow:** Long file paths, archive names, and `BLAKE3` hashes MUST wrap (`break-all` or middle-truncate with accessible full-path disclosure) with zero horizontal scroll. Tag/chip rows wrap or use an operable `+n` disclosure.
- **Color-Independent Status:** Every badge (Verified, Tier 2 Active, Warning, Failed) pairs color with an icon + clear text label.
- **IME & Forms:** Guard Enter shortcuts with `e.nativeEvent.isComposing || e.keyCode === 229`. Show clear inline validation messages.
- **Android 15/16 Edge-to-Edge & Modals:** Single scroll container per modal (`max-h-[96%]`, never `dvh`), zero idle `transform` on scrollable sheets, `onFocus` `scrollIntoView`, compact modal headers under `max-height: 500px`, global `touch-action: manipulation`.
- **Copy Standard:** Always write `"Chromium-based browsers"` instead of `"Chrome"` in user-facing text.
- **Interactive Polish:** `cursor-pointer` on all clickable elements, visible keyboard `:focus-visible` rings, Light mode minimum `4.5:1` text contrast.
