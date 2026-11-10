# Shared application shell

Figma sources: file `yN3uJSb5p0rjjqnqKEu0bZ`, page `2003:253`.

- Doctor EN/AR sidebar: `3271:447` / `3271:2045`.
- Compact doctor master: `2002:966`.
- Patient sidebar: `2002:827`.
- Utility header: `3271:644`.
- Mobile drawer: `2009:4848`.
- Notification popup / empty state: `2002:1409` / `2002:1469`.
- Language / account menus: `2002:1821` / `2002:1851`.
- Button 44px primary / secondary: `2025:5565` / `2025:5633`.
- Text input / card: `2026:310` / `2027:1752`.

`AppShell` owns expanded/compact state and the responsive drawer; role data
supplies flat navigation. `DoctorLayout` supplies the authorized clinic read.
Other roles use the project name when the shell has no authorized clinic name;
it never invents a clinic identity. Owner routes and backend authorization stay
with their existing modules.

Radix provides modal focus management and the language radio group's keyboard
behavior. Utility Escape closes the innermost popup explicitly; focus returns to
its trigger. The mobile popper wrapper is positioned as a bottom sheet so its
transformed desktop containing block cannot squeeze the sheet beside a drawer.

The language menu retains French required by Dev5.md alongside the Figma EN/AR
variants. My Patients remains the scoped MVP destination. Consultation styling
adapts `3366:35709`; note/instructions remain the two shared MVP fields. No private
clinical draft or versioned report workflow is introduced.
