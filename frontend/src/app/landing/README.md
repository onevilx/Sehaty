# Official public landing

Source file: https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ

- EN desktop: `2410:243`; AR desktop: `2410:1195`.
- EN mobile: `2410:2147`; AR mobile: `2410:3815`.
- Detailed source/motion handoff: page `2103:238`, map `2424:108117`.
- Hero renders: `2455:6917`, `2455:39679`, `2455:70034`, `2455:97462`.
- Roles: `2455:38489`, `2455:68857`, `2455:96290`.
- Final invitation: `2455:38685`; editorial footer: `2455:38736`,
  `2455:69104`, `2455:96533`.

The root sections contain storyboard review labels outside the actual artwork.
Those labels and legacy Figma simulation controls are excluded from the site.
The handoff calls for one scroll-driven visit, followed by roles, an invitation
and the oversized editorial signature. It does not describe separate app routes
or real patient data.

`story.ts` applies the written A–L progress map. `figma-layouts.json` retains the
four layout families' native positions; SVG root dimensions stay unchanged in
`Artwork`. A negative artwork scale represents the source's directional instance
transform. Logos keep their original orientation. The acting component's visible
child can exceed its instance wrapper: mobile opening Browse is 252×403.2 inside
a 206px wrapper. Its visible geometry is used instead of stretching the wrapper.

`get_motion_context` returned no animation nodes. The progression is translated
from the written developer map, not claimed as an exported verified timeline.
The five previously quota-limited mobile AR selections were retrieved on
2026-11-10, including detailed code, rendered screenshots and geometry:
DChat `2455:109562`, DPress `2455:111125`, F `2455:116530` / `2455:116532`,
GCalled `2455:118682` / `2455:118684`, H `2455:122532`. The scene children
and reception overlays were inspected for the two sparse wrapper responses.
Their patient window, background, desk, copy and request-card positions now use
those source measurements. Arabic copy and the called-state report card follow
the detailed source; queue.svg preserves its native 18×18 geometry.
Other narrative translations retain the earlier captured source/adaptations. French uses the EN composition because the
provided landing references contain EN/AR variants.

Keep actual application interaction on semantic links and the shared language
menu. The visit card is an illustrated example, hidden from the accessibility
tree, with no real submission controls or backend writes. Header/hero/invitation
sign-in actions use the existing `/login` route. The project owner requested an
empty Contact target, so its footer control stays inactive.

Verification is recorded in `docs/DEV5_IMPLEMENTATION.md`. The landing remains an illustrated story; it never writes clinical or booking data.
