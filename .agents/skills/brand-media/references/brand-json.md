# brand.json

`brands/<slug>/brand.json` of the home is the only source of brand data. Paths are relative to the brand folder and must stay inside it.

```json
{
  "name": "Northwind",
  "colors": {
    "bgTop": "#0E2A47",
    "bgBottom": "#071426",
    "accents": ["#2EE6C5", "#FFB347", "#5B8CFF"],
    "text": "#F4F8FF"
  },
  "copy": { "tagline": "Design in motion", "url": "northwind.example" },
  "logos": { "primary": "assets/logo.svg", "mono": "assets/logo-mono.svg" },
  "fonts": { "Northwind Sans": "assets/NorthwindSans.ttf" },
  "audio": "assets/jingle.mp3",
  "stillAt": 2.5
}
```

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Brand name shown in scenes |
| `colors.bgTop`, `colors.bgBottom` | yes | Background gradient, top and bottom (`#RGB` or `#RRGGBB`) |
| `colors.accents` | yes | One or more accent colours |
| `colors.text` | yes | Text colour; a contrast under 4.5:1 on a background prints a warning |
| `copy` | no | Free string fields (tagline, url, handle, ...) the scene reads by key |
| `logos` | no | Variant -> `.svg`, `.png` or `.webp`. `primary` is the convention; any variant name works |
| `fonts` | no | Font family -> `.ttf`, `.otf`, `.woff` or `.woff2`, loaded before the scene builds |
| `audio` | no | `.mp3`, `.wav`, `.m4a` or `.ogg` muxed onto the video when the scene has no `sound.ts` |
| `stillAt` | no | Scene time in seconds of the still the kit exports; default is the last frame |

All four colour roles are declared, never derived: when the brand has fewer colours than roles, ask the user before adding a variant. `just brand-check <slug>` validates the file and the assets it points to.

In a scene:

- `this.palette` holds the roles (`bgTop`, `bgBottom`, `colors`, `text`), exactly like a built-in palette.
- `this.brand` holds `name`, `copy`, `fonts`, `logos` (paths) and `audio`.
- `this.logos` holds the loaded textures by variant; `brandLogo(texture, width)` scales one to a width in scene units.
