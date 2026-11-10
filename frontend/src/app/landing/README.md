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
The captured layouts cover 59 of 64 metadata selections; the Education quota
limited mobile AR DChat, DPress, F, GCalled and H. These use the related captured
AR actor slots and matching mobile scene slots. Those five intermediate states
need independent source comparison before claiming complete frame parity.
Some narrative translations adapt EN copy; exact AR copy for every intermediate
state remains part of that review. French uses the EN composition because the
provided landing references contain EN/AR variants.

Keep actual application interaction on semantic links and the shared language
menu. The visit card is an illustrated example, hidden from the accessibility
tree, with no real submission controls or backend writes. Header/hero/invitation
sign-in actions use the existing `/login` route. The project owner requested an
empty Contact target, so its footer control stays inactive.

Verification is recorded in `docs/DEV5_IMPLEMENTATION.md`. No private-draft,
publication, EHR or other expanded clinical features are introduced.
