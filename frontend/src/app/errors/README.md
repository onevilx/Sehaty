# Public recovery and legal pages

Design source: Sehaty official Figma file `yN3uJSb5p0rjjqnqKEu0bZ`.

- System error collection: `4312:239`. Desktop/mobile, English/Arabic variants
  for 403, 404 and 500 were inspected; there is no separate 400 design here.
- 401 is an owner-requested adaptation of that same visual pattern, with new
  English/Arabic sign-in copy; it is not a separate designer-supplied Figma frame.
- Privacy: `3603:78461`, `3603:78607`, `3603:78752`, `3603:78892`.
- Terms: `3603:79032`, `3603:79178`, `3603:79323`, `3603:79463`.

`SystemErrorPage` uses the existing original `room-patient` (`2104:505`),
`plants` (`2104:553`) and official logos from the landing asset manifest.
The illustration is decorative, mirrored in Arabic as in the design, and omitted
on mobile in favor of the design's citron circle. SVG root dimensions are preserved.

Unknown routes show 404. Authenticated users without a required role are directed
to 403; anonymous users still go to sign-in. A router 401 response uses the 401
page. Its sign-in action clears any stale session first and preserves the original
route. Normal request token refresh and anonymous redirects are unchanged.
Unexpected router exceptions use the 500
recovery page without displaying exception bodies. Explicit `/401`, `/403`, `/404` and
`/500` routes allow previews. API endpoints keep their existing HTTP behavior;
handled request failures still use the affected page's retry states.

Switch account signs out before navigating to login, preserving the requested
destination. Go back uses an existing in-app history entry or falls back to home.
Retry reloads the current page unless a caller supplies a recovery callback.

Legal copy is transcribed from the educational-demo designs, in English and
Arabic. The former unimplemented retention, export and account-deletion promises
have been removed. `PublicChrome` shares the existing landing navigation/footer;
legal section links return to landing anchors. Contact remains disabled, as
previously requested by the project owner.
