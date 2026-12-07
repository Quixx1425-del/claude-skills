---
name: react-bits
description: Pick and install components from React Bits (reactbits.dev, github.com/DavidHDev/react-bits), the open source library of animated React UI - text animations, cursor and hover animations, WebGL/shader backgrounds, galleries, carousels, menus, cards and micro-interactions (switches, buttons, loaders). Covers the full free catalogue with each component's npm dependencies, the shadcn/jsrepo CLI commands, the four variants (JS/TS x CSS/Tailwind), installing without a CLI, and the Vue/Svelte/Solid ports. Use when the user mentions React Bits or reactbits, or wants an animated hero, animated or shiny text, a fancy background (aurora, particles, galaxy, silk, lightning, liquid), a custom cursor, a 3D/tilt card, a dock, an infinite or circular gallery, or eye-catching micro-interactions in a React or Next.js app.
---

# React Bits

React Bits is an open source collection of animated React components by David Haz. Every component installs as **source code you own** (not an npm package): the CLI copies the component file (plus a CSS file in most CSS variants) into the project and installs its npm dependencies.

Five categories: **Text Animations**, **Animations** (cursors, hover effects, reveals), **Components** (galleries, carousels, menus, cards), **Micro** (switches, buttons, inputs, loaders), **Backgrounds** (mostly WebGL shaders).

The full catalogue with one-line descriptions, CLI names and npm dependencies is in [references/catalog.md](references/catalog.md). Read it before you pick a component, and recommend only components listed there. Do not invent component names or props.

## Picking a component

1. Read the user's wish, then search `references/catalog.md` for matching words (for example "cursor", "aurora", "gallery", "scroll", "glass").
2. Recommend **one** best fit, plus at most two alternatives, each with its page link so the user can see the live demo.
3. Check its `Deps:` before you commit. A background with `three` or `ogl`, or a component with `@react-three/fiber`, is heavy. On a light landing page, prefer one with `Deps: none` or only `motion`/`gsap`.
4. Use one or two signature effects per page. Several WebGL backgrounds or cursor effects running at once cost frame rate and look noisy.

## Variant

Each component exists in four variants, kept in sync. Pick the one that matches the project:

| Project | Suffix |
|---|---|
| JavaScript, plain CSS | `JS-CSS` |
| JavaScript, Tailwind | `JS-TW` |
| TypeScript, plain CSS | `TS-CSS` |
| TypeScript, Tailwind | `TS-TW` |

TypeScript means a `tsconfig.json` is present. Tailwind means `tailwindcss` is in `package.json`.

## Install

Component names in the CLI are PascalCase (`SplitText`); page URLs are kebab-case (`/text-animations/split-text`).

**jsrepo**:

```bash
npx jsrepo@latest add https://reactbits.dev/r/SplitText-TS-TW
```

**shadcn** (the project needs a `components.json`, created by `npx shadcn@latest init`):

```bash
npx shadcn@latest add https://reactbits.dev/r/SplitText-TS-TW
```

With the `@react-bits` registry in `components.json`, the short form works too:

```json
{ "registries": { "@react-bits": "https://reactbits.dev/r/{name}.json" } }
```

```bash
npx shadcn@latest add @react-bits/SplitText-TS-TW
```

Use the project's package manager: replace `npx` with `pnpm dlx`, `yarn` or `bun x --bun`.

**Without a CLI:** fetch `https://reactbits.dev/r/<Name>-<VARIANT>.json`. Its `files[]` entries hold `path` and the full `content` of each file, and `dependencies` lists the npm packages. Write the files into the project's components folder, then install the dependencies.

After installing:

1. **Always check and install dependencies.** Compare the component's imports with `package.json`.
2. **Read the installed source** before you use it. The props, their defaults and the expected parent size are in the file. Do not guess props.
3. Render it like any other component, for example `<SplitText text="Hello, you!" delay={100} duration={0.6} />`.

## Using components well

- **Next.js App Router:** components that use hooks, the DOM or WebGL must render in a client component. The component files already start with `'use client'`; keep it when you edit them.
- **Backgrounds** fill their parent. Give the parent an explicit size and position, for example `position: relative; height: 100vh`, and put the content above it with `position: relative; z-index: 1`. A zero-height parent shows nothing.
- **Reduced motion:** respect `prefers-reduced-motion` for large or looping effects. Turn off or calm the effect, for example with `matchMedia('(prefers-reduced-motion: reduce)')`.
- **Cursor effects** are for pointer devices. Hide or skip them on touch screens with `(hover: none)`.
- **Scroll-based components** (Scroll Reveal, Scroll Float, Scroll Stack, Scroll Velocity) work with native scroll. If the project uses Lenis, follow the `lenis` skill so ScrollTrigger and Lenis share one frame loop.
- The code belongs to the project after install. Change styles, props and behaviour directly in the file instead of wrapping it in workarounds.

## Other frameworks

React Bits is React only. For other frameworks, use the official port:

- Vue: [Vue Bits](https://vue-bits.dev/)
- Svelte: [Svelte Bits](https://sveltebits.xyz/)
- Solid: [Solid Bits](https://solid-bits.dev/)

## License and Pro

- License: **MIT + Commons Clause**. Free to use in personal and commercial projects, but the components themselves must not be sold, for example as a component kit or template. Mention this if the user plans to sell something built mainly from React Bits.
- **React Bits Pro** (pro.reactbits.dev) is a separate, paid, license-gated library with blocks, app screens and templates. The free registry above never serves Pro components. Do not offer Pro components unless the user says they own a license.

## Before you finish

1. The variant suffix matches the project (JS or TS, CSS or TW).
2. Every dependency of the component is in `package.json`.
3. Props come from the installed source, not from memory.
4. Backgrounds have a sized parent, and content sits above them.
5. Large or looping motion respects reduced motion.
