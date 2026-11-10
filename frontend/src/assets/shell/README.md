# Shared shell assets

Original 20×20 SVG exports from the official Sehaty Figma file
`yN3uJSb5p0rjjqnqKEu0bZ`, retrieved through the Figma connector on 2026-11-10.
No paths or root dimensions have been edited. `manifest.json` records the source
response name, source variable and exact SVG root metadata.

Source selections:

- `sidebar`: Doctor sidebar `3271:447` (dashboard, history, collapse, bell,
  language and settings).
- `header`: Utility header `3271:644` (clinic and breadcrumb chevron).
- `shell-mobile`: Mobile drawer `2009:4848` (menu, close and admin navigation).
- `patient-sidebar`: Patient sidebar `2002:827` (patient destinations).
- `account-popover`: Account menu `2002:1851` (profile and sign out).

`ShellIcon` uses these unchanged files as masks in native 20×20 slots so the
same geometry can take the source's foreground color for active, inactive and
surface states. Only directional collapse/breadcrumb controls change orientation
in RTL. The official EN/AR brand lockups and compact symbol remain unchanged in
`../brand`; they are ordinary images, never recolored or mirrored.

This is a shared shell implementation, not an implementation of the domain pages
owned by Dev1–4. Navigation preserves available project routes. Dev5.md retains
My Patients instead of introducing the expanded Figma My Consultations model.
