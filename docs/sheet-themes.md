# Sheet themes for module and script authors

The system's sheets, windows and dialogs can be given a different look with the
**Sheet Theme** setting. Four themes ship with the system (Stars, Worlds, Cities and
Ashes Without Number). A module or a world script can add more with one function
call, and no CSS file is needed for a theme that only changes colours, fonts and
shapes.

## Quick start

```js
Hooks.once("init", () => {
  swnr.registerSheetTheme("mymodule-ember", {
    label: "Ember",
    extends: "wwn",
    light: {
      accent: "#8a3b00",
      "tab-active": "#8a3b00",
      window: "linear-gradient(180deg, #f6eee0, #eadbc0)",
    },
    dark: {
      accent: "#ffa64d",
      "tab-active": "#ffa64d",
    },
  });
});
```

"Ember" now appears in **Configure Settings → System → Appearance**, in both
*Sheet Theme* (the GM's choice for the world) and *My Sheet Theme* (each player's
own). It looks like the Worlds Without Number theme with a different accent colour
and page background.

## How a theme works

A theme is a set of named values called tokens: `accent`, `window`, `font-body`
and so on. The system's stylesheet reads the tokens and paints every sheet from
them. A theme changes no templates and no layout, so sheets behave the same in
every theme.

A registered theme always starts from one of the built-in themes, named in
`extends`. It sets the tokens it wants to change and takes the rest from that base.
A theme can therefore be three lines or all 58 tokens.

## Where to put the call

| Where | Notes |
|---|---|
| A module | Call from an `init` hook in one of the module's `esmodules`. This is the usual place. |
| A world script | The same call, in a file listed under `esmodules` in the world's `world.json`. |
| The browser console or a macro | Works at once and is handy for trying values, but lasts only until the page reloads. |

The theme must be registered on every client, every session. A theme registered
only on the GM's machine will not show for players.

If the module is later turned off, a world or player still set to its theme falls
back to Foundry Default until another theme is chosen.

## `swnr.registerSheetTheme(id, config)`

| Argument | Type | Description |
|---|---|---|
| `id` | string | Unique id: lower-case letters, digits and hyphens, starting with a letter. Prefix it with your module's id. |
| `config.label` | string | The name in the settings list. Plain text or a localization key. Required. |
| `config.extends` | string | The built-in theme to start from: `"swn"`, `"wwn"`, `"cwn"` or `"awn"`. Default `"swn"`. |
| `config.light` | object | Token values. Keys are token names from the tables below; values are CSS. |
| `config.dark` | object | The token values that differ in Foundry's dark colour scheme. |

- A bad `id`, a missing `label` or an unknown `extends` throws an `Error`.
- A token value that is not valid CSS is left out, with a warning in the console.
- A token name the sheets do not read also gets a warning, which catches typos.
- Calling the function again with the same `id` replaces the theme, and open
  sheets update at once.

Token names can be written with or without the `--swnr-t-` prefix. Names with a
hyphen need quotes: `"tab-active"`.

## Light and dark

Every built-in theme has a light and a dark version, and Foundry's colour scheme
setting picks between them. A single sheet set to its own scheme in Sheet
Configuration is respected too.

- `light` holds the theme's main values.
- `dark` holds the values that change in the dark scheme.
- In the dark scheme, the base theme's dark values win over your `light` values.
  **If you change a colour in `light`, give its dark counterpart in `dark` as
  well**, or the dark version keeps the base theme's colour.
- Fonts, sizes and corner shapes are the same in both schemes in every built-in
  theme, so setting them once in `light` is enough.

## Tokens

Each value is ordinary CSS of the kind noted. For a worked example of every token,
see [`src/scss/themes/_swn.scss`](../src/scss/themes/_swn.scss); the other files in
that folder show how far a theme can go.

### Type

| Token | Value | What it sets |
|---|---|---|
| `font-body` | font stack | Text throughout the window. |
| `font-display` | font stack | Labels, tabs, buttons, headings, section headers and bar text. |
| `font-title` | font stack | The window title and the document name in the sheet header. |
| `display-weight` | font weight | Weight of labels, tabs and section headers. |
| `display-tracking` | length | Letter spacing of display text, for example `0.06em`. |
| `display-case` | `uppercase` or `none` | Capitalisation of display text. |
| `label-size` | length | Size of tabs, labels and save buttons. |
| `title-weight` | font weight | Weight of the window title and document name. |
| `title-size` | length | Size of the window title. |
| `name-size` | length | Size of the document name. Wide faces need a smaller value or long names are cut off. |

### Window

| Token | Value | What it sets |
|---|---|---|
| `window` | background | The page behind the sheet. Any CSS background: a colour, gradients, an image. |
| `frame` | colour | The window's border. |
| `frame-shadow` | box-shadow | The shadow, or glow, around the window. |
| `titlebar` | background | The title bar. |
| `titlebar-text` | colour | Title bar text and buttons. |
| `titlebar-rule` | border | The line under the title bar, for example `2px solid #b8923a`. `0` for none. |

### Text

| Token | Value | What it sets |
|---|---|---|
| `text` | colour | Body text. |
| `text-strong` | colour | Emphasised text: header values, attribute names, hovered tabs. |
| `text-muted` | colour | Labels, hints, inactive tabs and row controls. |

### Accents

| Token | Value | What it sets |
|---|---|---|
| `accent` | colour | Structure: the active tab's underline, focus outlines, ticked boxes, the fill of a hovered button, the rule under the name. |
| `accent-2` | colour | Anything that can be rolled: dice icons, attribute modifiers, hovered rollable text. |
| `accent-bright` | colour | The accent where it sits on the title bar (hovered title bar buttons). |
| `on-accent` | colour | Text and icons on an accent fill. |
| `glow` | text-shadow | Glow on the active tab and hovered header links. `none` for most themes. |
| `warning` | colour | Delete controls and warnings. |

### Lines and shape

| Token | Value | What it sets |
|---|---|---|
| `line` | colour | Fine lines: input borders, row dividers, group boxes. |
| `line-strong` | colour | Heavier lines: button and chip borders, header field underlines, empty checkboxes, the scrollbar. |
| `radius` | length | Corner radius of inputs, buttons, bars and boxes. |

### Surfaces

| Token | Value | What it sets |
|---|---|---|
| `field` | colour | Background of inputs and selects. |
| `raise` | colour | Background of buttons, chips and content links. |
| `row-hover` | colour | Hovered rows and tabs, and alternate rows. Keep it faint. |
| `panel-soft` | colour | Disabled fields and quiet boxes. |
| `icon-bg` | colour | Behind item icons and party portraits. Most icons are drawn in white, so a light theme needs a dark value here; a dark theme can use `transparent`. |

### Section headers

The bar above each list of items.

| Token | Value | What it sets |
|---|---|---|
| `panel` | background | The bar. |
| `panel-text` | colour | Its text. |
| `panel-link-hover` | colour | Hovered links and buttons in the bar. |
| `panel-border` | border | A border all round. `0` for none. |
| `panel-edge` | box-shadow | Rules or edges drawn with inset shadows, for example `inset 0 -2px 0 #2aa5b8` for an underline. |
| `panel-radius` | length | Corner radius. |
| `panel-clip` | clip-path | Cuts the bar to a shape, such as a clipped corner. `none` for a plain rectangle. |

### Save buttons, tabs and portrait

| Token | Value | What it sets |
|---|---|---|
| `chip-radius` | length | Corner radius of the save buttons. |
| `chip-clip` | clip-path | Shape of the save buttons. `none` for a plain shape. |
| `tab-active` | colour | Text of the active tab. |
| `tab-active-bg` | background | Background of the active tab. |
| `portrait` | background | Behind the portrait image. |
| `portrait-button` | colour | Background of the round buttons on the portrait. |
| `portrait-ring` | colour | The portrait's border. |
| `portrait-radius` | length | `50%` for a round portrait, a few pixels for a square one. |
| `portrait-shadow` | box-shadow | Shadow or outer frame of the portrait. |

### Resource bars

| Token | Value | What it sets |
|---|---|---|
| `bar-track` | colour | The empty part of a bar. |
| `bar-text` | colour | Text on the bars. |
| `bar-text-shadow` | text-shadow | Halo that keeps the text readable over the fill. |
| `bar-health` | background | Hit points. |
| `bar-strain` | background | System strain, and a vehicle's armor. |
| `bar-ready` | background | Readied gear, and cargo. |
| `bar-stowed` | background | Stowed gear. |
| `bar-effort` | background | Effort. |
| `bar-over` | background | A bar that is over its limit. |

## Fonts, images and extra CSS

**Fonts.** A font stack can name any font the page has loaded. Declare your own
with `@font-face` in your module's stylesheet, and end the stack with a fallback:

```js
light: { "font-title": '"My Display Face", "Signika", sans-serif' }
```

A face that is wider than Foundry's Signika can push labels onto a second line.
The `size-adjust` descriptor of `@font-face` scales one font without touching the
layout rules.

**Images.** `window`, `titlebar`, `panel` and `portrait` take any CSS background,
including `url(...)`. Paths are resolved from Foundry's root, so use the full
path: `url("modules/mymodule/art/paper.webp")`.

**Extra rules.** For anything the tokens do not cover, add rules to your module's
stylesheet, scoped to your theme:

```css
body[data-swnr-theme~="mymodule-ember"] .application.swnr .window-header {
  text-shadow: 0 0 6px #ff7a00;
}
```

Use `~=` in that selector. While your theme is active the attribute holds two
names, the base theme's and yours (`"wwn mymodule-ember"`).

Set token values through `registerSheetTheme`, not in your stylesheet. Foundry
gives module stylesheets precedence over the whole system stylesheet, so a token
set there would also override the base theme's dark values.

## Checking a theme

- Look at it in both colour schemes. The switch is the Color Scheme option in
  Foundry's own interface settings.
- Open each tab of a character, an NPC and a ship. Long labels and six-column list
  headers are where a wide font shows.
- Keep text at a contrast of 4.5:1 or better against what is behind it, including
  `on-accent` on `accent`, `panel-text` on `panel` and `bar-text` on each bar.
- Watch the console when registering: skipped values and mistyped token names are
  reported there.

## What a theme reaches

- Every sheet and window of the system, and every dialog, including those opened
  by Foundry or by other modules while a theme is active. A few of the system's
  older prompts still use Foundry's previous dialog class and keep the stock look.
- Active effect windows, which open from the system's sheets.
- Not chat cards, the sidebar, or Foundry's other windows such as settings and
  journals.
