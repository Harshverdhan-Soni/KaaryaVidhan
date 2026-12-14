# KaaryaVidhan — Theme & Color System

A framework-agnostic reference for reusing this look in another application.
Colours are semantic tokens that flip between **light** and **dark** under a
`.dark` class on the root element. Everything below is the source of truth.

---

## 1. Semantic palette

Each token is given as HEX and as the "R G B" channel triplet used for the CSS
variables (the triplet form is what enables opacity utilities like
`bg-blue/10`).

### Light (default)

| Token | Meaning | HEX | RGB triplet |
|---|---|---|---|
| `ink` | Primary text / strong ink | `#0A2540` | `10 37 64` |
| `blue` | Brand / accent (buttons, links) | `#0B4E8C` | `11 78 140` |
| `blue-500` | Accent, one step lighter | `#1565A8` | `21 101 168` |
| `blue-400` | Accent, focus rings, azure | `#2E7BC4` | `46 123 196` |
| `sky` | Subtle tint / hover fill | `#EAF2FA` | `234 242 250` |
| `line` | Borders & dividers | `#D6E3F0` | `214 227 240` |
| `muted` | Secondary / helper text | `#5A7391` | `90 115 145` |
| `surface` | Cards, fields, popovers | `#FFFFFF` | `255 255 255` |
| `page` (bg) | Page background | `#EAF2FA` | `234 242 250` |
| `ok` | Success / on-track | `#1F8A4C` | `31 138 76` |
| `warn` | Warning / slipping | `#E8801A` | `232 128 26` |
| `bad` | Danger / behind / destructive | `#D93025` | `217 48 37` |

### Dark

| Token | HEX | RGB triplet |
|---|---|---|
| `ink` | `#E2ECF7` | `226 236 247` |
| `blue` | `#4294D6` | `66 148 214` |
| `blue-500` | `#60AAE2` | `96 170 226` |
| `blue-400` | `#82BEEB` | `130 190 235` |
| `sky` | `#1E2A40` | `30 42 64` |
| `line` | `#2A384F` | `42 56 79` |
| `muted` | `#94A8BE` | `148 168 190` |
| `surface` | `#161F2F` | `22 31 47` |
| `page` (bg) | `#0D1421` | `13 20 33` |
| `ok` | `#3DB36E` | `61 179 110` |
| `warn` | `#F09A42` | `240 154 66` |
| `bad` | `#F05A4E` | `240 90 78` |

**Depth order in dark:** `page` (darkest) < `surface` (cards) < `sky` (hover).
**Meta theme-color:** `#0B4E8C` (light) / `#0D1421` (dark).

---

## 2. Typography

Loaded from Google Fonts:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
```

| Role | Family | Weights | Fallback |
|---|---|---|---|
| Display / headings | **Archivo** | 500, 600, 700 | system-ui, sans-serif |
| Body / UI | **Inter** | 400, 500, 600 | system-ui, sans-serif |
| Mono / numbers / meta | **IBM Plex Mono** | 400, 500, 600 | ui-monospace, monospace |

Conventions: headings use Archivo; dates, IDs, percentages and small "eyebrow"
labels use IBM Plex Mono; everything else Inter. The **eyebrow** label style is
mono, 10px, uppercase, `letter-spacing: .14em`, colour `muted`.

---

## 3. Elevation, radius, focus

| Thing | Value |
|---|---|
| Card shadow | `0 1px 2px rgba(10,37,64,.06), 0 8px 24px -12px rgba(10,37,64,.18)` |
| Radius — buttons, fields | `0.5rem` (8px) |
| Radius — cards, modals | `0.75rem` (12px) |
| Radius — chips, avatars, progress bars | `9999px` (full) |
| Focus ring | `outline: 2px solid <blue>; outline-offset: 2px` |
| Selection | background `<blue>`, text `#fff` |

---

## 4. Data / contributor palette

A fixed, ordered set used for avatars and multi-person progress segments. Ordered
so **adjacent** entries contrast strongly (hue jumps), keeping small groups
distinct. These are constant across light/dark (mid-tone, legible on both, always
paired with white text on solid fills).

```
#B91C1C red        #0369A1 blue       #B45309 amber/brown  #166534 green
#7C3AED violet     #0E7490 cyan       #9D174D magenta      #3F6212 olive
#C2410C orange     #5B21B6 deep purple #0F766E teal        #A16207 gold
```

---

## 5. Drop-in code

### CSS variables (`:root` + `.dark`)

```css
:root {
  --c-ink:      10 37 64;   --c-blue:     11 78 140;
  --c-blue-500: 21 101 168; --c-blue-400: 46 123 196;
  --c-sky:      234 242 250; --c-line:    214 227 240;
  --c-muted:    90 115 145; --c-surface: 255 255 255;
  --c-bg:       234 242 250;
  --c-ok:       31 138 76;  --c-warn:    232 128 26; --c-bad: 217 48 37;
  color-scheme: light;
}
.dark {
  --c-ink:      226 236 247; --c-blue:    66 148 214;
  --c-blue-500: 96 170 226; --c-blue-400: 130 190 235;
  --c-sky:      30 42 64;   --c-line:    42 56 79;
  --c-muted:    148 168 190; --c-surface: 22 31 47;
  --c-bg:       13 20 33;
  --c-ok:       61 179 110; --c-warn:    240 154 66; --c-bad: 240 90 78;
  color-scheme: dark;
}
```

Use as `rgb(var(--c-ink))` or, with opacity, `rgb(var(--c-blue) / 0.1)`.

### Tailwind CSS v3 config

```js
export default {
  darkMode: 'class',
  theme: { extend: {
    colors: {
      ink:     'rgb(var(--c-ink) / <alpha-value>)',
      blue:    { DEFAULT: 'rgb(var(--c-blue) / <alpha-value>)', 600: 'rgb(var(--c-blue) / <alpha-value>)', 500: 'rgb(var(--c-blue-500) / <alpha-value>)', 400: 'rgb(var(--c-blue-400) / <alpha-value>)' },
      sky:     'rgb(var(--c-sky) / <alpha-value>)',
      line:    'rgb(var(--c-line) / <alpha-value>)',
      muted:   'rgb(var(--c-muted) / <alpha-value>)',
      surface: 'rgb(var(--c-surface) / <alpha-value>)',
      page:    'rgb(var(--c-bg) / <alpha-value>)',
      ok:      'rgb(var(--c-ok) / <alpha-value>)',
      warn:    'rgb(var(--c-warn) / <alpha-value>)',
      bad:     'rgb(var(--c-bad) / <alpha-value>)',
    },
    fontFamily: {
      display: ['Archivo', 'system-ui', 'sans-serif'],
      sans:    ['Inter', 'system-ui', 'sans-serif'],
      mono:    ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
    },
    boxShadow: { card: '0 1px 2px rgba(10,37,64,.06), 0 8px 24px -12px rgba(10,37,64,.18)' },
  } },
};
```

### Theme switch + no-flash boot

Put this in `<head>` **before** the stylesheet so the theme is applied before
first paint:

```html
<script>
  (function () {
    try {
      var t = localStorage.getItem('kv-theme') ||
              (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      if (t === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
  })();
</script>
```

Toggle at runtime:

```js
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('kv-theme', dark ? 'dark' : 'light');
}
```

---

## 6. Component recipes (Tailwind utility classes)

```css
.card    { @apply bg-surface border border-line rounded-xl shadow-card; }
.eyebrow { @apply font-mono text-[10px] uppercase tracking-[.14em] text-muted; }
.field   { @apply w-full bg-surface border border-line rounded-lg px-3 py-2.5 text-sm text-ink
                  placeholder:text-muted/60 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20 outline-none transition; }
.btn         { @apply inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium
                      transition disabled:opacity-40 disabled:cursor-not-allowed; }
.btn-primary { @apply btn bg-blue text-white hover:bg-ink active:scale-[.98]; }
.btn-ghost   { @apply btn border border-line bg-surface text-ink hover:bg-sky; }
.btn-danger  { @apply btn bg-bad text-white hover:brightness-90; }
.chip        { @apply inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium; }
.tab         { @apply px-3.5 py-2 text-sm font-medium rounded-lg text-muted hover:text-ink transition; }
.tab-on      { @apply bg-surface text-ink shadow-card; }

/* In dark, ink is light — keep the primary button's hover legible. */
.dark .btn-primary:hover { background-color: rgb(var(--c-blue-400)); color: #fff; }
```

**Soft chips (tinted):** set a per-chip CSS var and mix, so darker hues stay
legible in dark mode:

```css
.chip-soft { background: color-mix(in srgb, var(--chip-c) 10%, transparent);
             color: var(--chip-c);
             box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--chip-c) 20%, transparent); }
.dark .chip-soft { background: color-mix(in srgb, var(--chip-c) 22%, transparent);
             color: color-mix(in srgb, var(--chip-c) 55%, white);
             box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--chip-c) 42%, transparent); }
```

---

## 7. Status → colour mapping

| State | Token | Light HEX |
|---|---|---|
| On track / success / completed | `ok` | `#1F8A4C` |
| Slipping / behind / warning | `warn` | `#E8801A` |
| Critical / breached / destructive | `bad` | `#D93025` |
| In progress / informational | `blue` | `#0B4E8C` |
| Neutral / cancelled / secondary | `muted` | `#5A7391` |

---

## 8. Gotchas when reusing

- **Backdrops/scrims** should use `bg-black/50`, not `ink` — `ink` inverts to
  light in dark mode and would make an overlay pale.
- **Hardcoded dark hex as text** (e.g. `#0A2540`) won't flip; use `text-ink`
  or `rgb(var(--c-ink))` so it re-themes.
- **`color-mix`** (used for soft chips) needs a 2023+ browser (Chrome 111,
  Safari 16.2, Firefox 113). Provide a fallback if you must support older ones.
- Set **`color-scheme`** on `:root`/`.dark` so native controls (selects, date
  pickers, scrollbars) match the theme.
