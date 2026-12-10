# Loadify Brand Guidelines

## Brand idea
**Loadify** is a dependable, modern truck-delivery and freight marketplace. The identity should communicate movement, clear logistics, accessibility, and trust—not heavy industrial complexity.

**Tagline:** MOVE MORE. TOGETHER.

## Primary palette — Blue / Navy / Orange
| Token | HEX | Intended use |
|---|---|---|
| Loadify Navy | `#08233F` | Primary text, dark surfaces, truck silhouette |
| Midnight | `#06182B` | Dark app icon/background |
| Action Blue | `#126DE5` | Primary actions, links, highlighted wordmark |
| Electric Blue | `#168BFF` | Gradient highlight and active states |
| Deep Blue | `#0758D9` | Gradient endpoint / pressed state |
| Cargo Orange | `#FF8A16` | Small high-energy accent, status highlights |
| Speed Orange | `#FF6A00` | Secondary gradient endpoint |
| Warm Amber | `#FFB13B` | Gradient start / supporting accent |
| White | `#FFFFFF` | Light backgrounds and reversed logo |
| Slate | `#29425C` | Supporting text |

Use blue for primary actions, navy for trust/structure, and orange sparingly to highlight movement or a secondary action. Do not use orange and blue at equal intensity across every screen. Maintain WCAG AA contrast for functional text and controls; do not assume brand colors automatically pass contrast.

## Typography
- Preferred: **Inter**; alternatives: Manrope or system sans-serif.
- Wordmark: heavy geometric sans, tight tracking; do not recreate by typing ordinary text when a logo asset is available.
- UI: 400 regular body, 500 medium labels, 600 semibold headings, 700 bold emphasis.
- Avoid overly condensed fonts, excessive all-caps, or decorative type in product UI.

## Logo use
- Use `assets/loadify-logo-horizontal.svg` on light surfaces.
- Use the symbol or app icon for compact placements.
- For dark surfaces, use the app icon dark variant and reverse wordmark text to white if adapting the horizontal lockup; do not place the navy wordmark on navy.
- Keep clear space at least the height of the icon's internal truck wheel around the mark. Never stretch, skew, rotate, outline, or add unapproved shadows.
- Do not place the logo over busy photography without a solid/quiet backing.
- The SVGs in this package are editable vector interpretations of the selected concept. Review them at real product sizes before store submission.

## App icon and favicon
- App icon: use 1024×1024 source; retain the rounded-square shape as artwork, but let iOS/Android apply their own platform masks where required. Do not pre-round further in platform tooling.
- Favicon: use 32×32 or 16×16 PNG, or use the SVG source if supported. For tiny favicons, the symbol-only version is preferred over the wordmark.
- Expo: place the chosen 1024px icon at the app's configured icon path and validate iOS/Android adaptive-icon requirements before release.

## Product UI direction
- Clean, high-contrast, calm layouts; generous spacing; clear job status and next action.
- Map and tracking colors must not rely on color alone; pair statuses with labels/icons.
- Use consistent semantic tokens rather than raw hex values scattered through components.
- Preserve existing approved app screens and flows; integrate the brand without redesigning functional screens unless separately approved.

## Brand asset inventory
- `assets/loadify-logo-horizontal.svg` and `.png`
- `assets/loadify-symbol-transparent.svg` and `.png`
- `assets/loadify-icon-light.svg` and `assets/loadify-icon-dark.svg`
- PNG app-icon exports at 1024, 512, 192, 180, 64, 32, and 16 pixels for light/dark backgrounds
- `assets/brand-board-blue-orange.png` — visual direction board for the alternate blue/orange palette
- `assets/brand-board-original-green.png` — earlier green/teal concept board

## Legal and release note
The package is a design handoff, not trademark clearance. Before public launch, search for conflicting marks in Pakistan and target markets, confirm domains/social handles, and have a designer review all vector exports at small sizes. Do not claim the mark is legally registered.
