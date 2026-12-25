# Storyboard JSON Schema Reference

## Top-Level Fields
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `style` | `"story"` \| `"classic"` | `"story"` | `"story"` = big ivory head + hair + colored outfit + thin stick limbs; `"classic"` = minimal line stickman |
| `title` | string | `null` | Optional persistent top header text |
| `aspect` | `"9:16"` \| `"16:9"` | `"9:16"` | `1080x1920` vertical or `1920x1080` horizontal |
| `fps` | int | `30` | Frame rate |
| `theme` | `"story_warm"` \| `"whiteboard"` \| `"dark"` \| `"notebook"` | `"story_warm"` (story) / `"whiteboard"` (classic) | Visual palette & fallback backdrop |
| `caption_style` | `"outline"` \| `"box"` | `"outline"` (story) / `"box"` (classic) | Bold outlined Shorts captions or dark pill box |
| `wobble` | bool | `true` | Subtle hand-drawn boiling-line feel |
| `scenes` | array | required | Ordered list of scene objects |

## Scene Object
| Field | Type | Description |
| --- | --- | --- |
| `duration` | number | Scene length in seconds (e.g., `3.0`) |
| `title` | string | Optional per-scene title override |
| `bg_image` | string | Optional path to illustrated scene background PNG/JPG (relative to storyboard or absolute) |
| `bg_dim` | number | Optional darken amount `0.0–0.8` over `bg_image` for contrast |
| `ground_y` | number | Floor Y position (`0.0–1.0`, default `0.70` vertical / `0.75` horizontal) |
| `caption` | string | Bottom caption text (English or Khmer) |
| `camera` | object | `{ "zoom": 1.0, "zoom_end": 1.12, "focus_x": 0.5, "focus_y": 0.5, "shake": 0, "ease": "ease_in_out" }` |
| `characters` | array | List of character objects |
| `props` | array | List of prop objects |
| `sfx` | array | List of `{ "type": "ding", "at": 0.5, "volume": 1.0 }` |

## Character Object
| Field | Values / Default |
| --- | --- |
| `x`, `x_end` | Horizontal position `0.0–1.0` (animates smoothly from `x` to `x_end`) |
| `ground_y` | Optional per-character floor Y override (useful for background/crowd depth!) |
| `scale`, `scale_end` | Size multiplier (default `1.25` in vertical `story`, `1.15` otherwise) |
| `ease` | `"ease_in_out"`, `"linear"`, `"ease_out"`, `"ease_in"`, `"ease_out_back"` |
| `facing` | `"right"` (default) or `"left"` |
| `outfit` | Outfit color for `story` style (`burgundy`, `crimson`, `orange`, `navy`, `blue`, `teal`, `green`, `purple`, `amber`, `brown`, or `#HEX`) |
| `hair` | Recommended minimalist defaults: `"short"`, `"bun"`, `"bald"`, `"bob"`, or `null` paired with `"accessory": "cap"` (supported legacy options: `"curly"`, `"spiky"` — avoid by default as jagged/bumpy vector hair clashes with clean circle heads) |
| `hair_color` | Hair color (`black`, `brown`, `blonde`, `orange`, `red`, `gray`, or `#HEX`) |
| `skin` | Face fill color (default warm ivory `#FCF3E8`) |
| `accessory` | `null`, `"glasses"`, `"cap"`, `"tie"`, `"krama"`, `"crown"`, `"headband"` |
| `pose` | `idle`, `walk`, `run`, `jump`, `wave`, `point_right`, `point_left`, `think`, `shrug`, `celebrate`, `facepalm`, `panic`, `sit_desk`, `typing`, `hold_both`, `kick`, `punch`, `fall`, `bow` |
| `expression` | `neutral`, `happy`, `smile`, `laugh`, `surprised`, `shocked`, `angry`, `sad`, `squint`, `confused`, `smug`, `dead`, `sweat` |
| `speech` | Speech bubble text (also animates talking mouth) |
| `thought` | Thought bubble text |
| `talking` | `true` to animate talking mouth without a bubble |
| `label` | Optional name tag under feet |

## Prop Object
| Field | Description |
| --- | --- |
| `type` | `desk`, `laptop`, `coffee`, `lightbulb`, `bug`, `tire`, `exclamation`, `question_mark`, `heart`, `text_card`, `arrow`, `explosion`, `box` |
| `x`, `y` | Normalized coordinates `0.0–1.0` (`y` defaults to `ground_y`) |
| `scale` | Size multiplier (default `1.0`) |
| `layer` | `"back"` (behind characters, default) or `"front"` |
| `bob` | `true` for gentle floating bounce |
| `text` | Text content for `text_card` |
| `x2`, `y2` | End point for `arrow` |

## SFX Types
`pop`, `whoosh`, `boing`, `ding`, `buzz`, `impact`, `typing`, `click`
