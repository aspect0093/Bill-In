# Styling guide

Bill-In uses Tailwind CSS v4. Theme tokens are defined in `client/src/index.css`.

## Theme tokens

- Background: `#1a1a1a`
- Foreground: `#f5f5f5`
- Primary: `#ff4500`
- Primary foreground: `#ffffff`
- Border: `#333333`
- Muted: `#2a2a2a`
- Muted foreground: `#a3a3a3`
- Card: `#242424`

## Rules

- Use Tailwind utility classes.
- Use theme tokens, not hard-coded colors.
- Keep cards: `bg-card border border-border rounded-lg`.
- Keep text sizes small and readable.
- Use `text-muted-foreground` for helper text.
- Use `primary` for main actions.
- Avoid heavy shadows.
- Keep mobile first and responsive.

## Components

- Buttons: rounded, padding `px-3 py-1.5`, small text.
- Inputs: border, rounded, `bg-background`.
- Modals and sheets: fade and slide animations defined in CSS.
- Tables: compact rows, muted headers.

## Animations

- Sidebar slide in/out.
- Fade in/out.
- Sheet slide up or pop in.
- Keep durations short (0.18s to 0.25s).

## Print

Print styles are in `index.css`. Only invoice image prints.