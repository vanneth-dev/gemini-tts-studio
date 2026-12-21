# Storyboard JSON Schema Reference

## Top-Level Fields
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | string | `null` | Optional persistent top header text |
| `aspect` | `"9:16"` \| `"16:9"` | `"9:16"` | `1080x1920` vertical or `1920x1080` horizontal |
| `fps` | int | `30` | Frame rate |
| `theme` | `"whiteboard"` \| `"dark"` \| `"notebook"` | `"whiteboard"` | Visual palette and paper style |
| `wobble` | bool | `true` | Hand-drawn 10fps boiling-line effect |
| `scenes` | array | required | Ordered list of scene objects |

## Scene Object
| Field | Type | Description |
| --- | --- | --- |
| `duration` | number | Scene length in seconds (e.g., `3.0`) |
| `title` | string | Optional per-scene title override |
| `ground_y` | number | Floor Y position (`0.0–1.0`, default `0.68` vertical / `0.74` horizontal) |
| `caption` | string | Bottom caption text (English or Khmer) |
| `camera` | object | `{ "zoom": 1.0, "zoom_end": 1.15, "focus_x": 0.5, "focus_y": 0.5, "shake": 0, "ease": "ease_in_out" }` |
| `characters` | array | List of stickman objects |
| `props` | array | List of prop objects |
| `sfx` | array | List of `{ "type": "ding", "at": 0.5, "volume": 1.0 }` |

## Character Object
| Field | Values / Default |
| --- | --- |
| `x`, `x_end` | Horizontal position `0.0–1.0` (animates smoothly from `x` to `x_end`) |
| `scale`, `scale_end` | Size multiplier (default `1.15` vertical, `1.1` horizontal) |
| `ease` | `"ease_in_out"`, `"linear"`, `"ease_out"`, `"ease_in"`, `"ease_out_back"` |
| `facing` | `"right"` (default) or `"left"` |
| `color` | Hex (`"#2563EB"`) or named (`black`, `white`, `blue`, `red`, `green`, `orange`, `purple`, `cyan`, `yellow`, `pink`, `gray`) |
| `accent` | Accent color for accessories (glasses, cap, tie, headband) |
| `pose` | `idle`, `walk`, `run`, `jump`, `wave`, `point_right`, `point_left`, `think`, `shrug`, `celebrate`, `facepalm`, `panic`, `sit_desk`, `typing`, `kick`, `punch`, `fall`, `bow` |
| `expression` | `neutral`, `happy`, `smile`, `laugh`, `surprised`, `shocked`, `angry`, `sad`, `confused`, `smug`, `dead`, `sweat` |
| `accessory` | `null`, `"glasses"`, `"cap"`, `"tie"`, `"crown"`, `"headband"` |
| `speech` | Speech bubble text (also animates talking mouth) |
| `thought` | Thought bubble text |
| `label` | Optional name tag under feet |

## Prop Object
| Field | Description |
| --- | --- |
| `type` | `desk`, `laptop`, `coffee`, `lightbulb`, `bug`, `exclamation`, `question_mark`, `heart`, `text_card`, `arrow`, `explosion`, `box` |
| `x`, `y` | Normalized coordinates `0.0–1.0` (`y` defaults to `ground_y`) |
| `scale` | Size multiplier (default `1.0`) |
| `layer` | `"back"` (behind characters, default) or `"front"` |
| `bob` | `true` for gentle floating bounce |
| `text` | Text content for `text_card` |
| `x2`, `y2` | End point for `arrow` |

## SFX Types
`pop`, `whoosh`, `boing`, `ding`, `buzz`, `impact`, `typing`, `click`
