# Claude Code Skills

Meine globalen Claude-Code-Skills (Kopie von `~/.claude/skills`, Stand 2026-12-07).

## Installieren

```powershell
git clone <repo-url> $env:TEMP\claude-skills; Copy-Item $env:TEMP\claude-skills\skills\* $env:USERPROFILE\.claude\skills -Recurse -Force
```

## Skills

- **animated-chart**: Make a looping animated chart for LinkedIn or a newsletter in code with Claude Code. Bars that become a line, a number that counts up, a bef
- **apple-launch-film**: Rebuild an Apple-style Mac launch film entirely in code with Claude Code. A thin menu bar, the black notch growing into widgets one scene at
- **brand-intake**: The setup step every other skill in this pack reads. A short interview plus 3 to 5 reference frames becomes two files in your project, brand
- **context7-mcp**: This skill should be used when the user asks about libraries, frameworks, API references, or needs code examples. Activates for setup questi
- **gsap-core**: Official GSAP skill for the core API — gsap.to(), from(), fromTo(), easing, duration, stagger, defaults, gsap.matchMedia() (responsive, pr
- **gsap-frameworks**: Official GSAP skill for Vue, Svelte, and other non-React frameworks — lifecycle, scoping selectors, cleanup on unmount. Use when the user 
- **gsap-performance**: Official GSAP skill for performance — prefer transforms, avoid layout thrashing, will-change, batching. Use when optimizing GSAP animation
- **gsap-plugins**: Official GSAP skill for GSAP plugins — registration, ScrollToPlugin, ScrollSmoother, Flip, Draggable, Inertia, Observer, SplitText, Scramb
- **gsap-react**: Official GSAP skill for React — useGSAP hook, refs, gsap.context(), cleanup. Use when the user wants animation in React or Next.js, or ask
- **gsap-scrolltrigger**: Official GSAP skill for ScrollTrigger — scroll-linked animations, pinning, scrub, triggers. Use when building or recommending scroll-based
- **gsap-timeline**: Official GSAP skill for timelines — gsap.timeline(), position parameter, nesting, playback. Use when sequencing animations, choreographing
- **gsap-utils**: Official GSAP skill for gsap.utils — clamp, mapRange, normalize, interpolate, random, snap, toArray, wrap, pipe. Use when the user asks ab
- **launch-video**: Make a 30-45 second product launch video in code with Claude Code, the kind SaaS companies post on launch day. One sentence split across sce
- **lenis**: Set up and debug Lenis smooth scroll (vanilla JS, React, Next.js, Vue, Nuxt) from the library's authors, Darkroom Engineering. Covers the re
- **loop-cover**: Turn a newsletter or blog cover into a seamless looping GIF at 896 x 640, 180 frames at 20fps. Only the one element you name moves, the loop
- **milestone-reveal**: Make a 12-second looping milestone clip in code with Claude Code. Thousands of tiny points drift like a night sky, pull together into your r
- **model-showdown**: Give the same motion brief to three AI models, keep each first try, render all three the same way and stack them into one comparison video w
- **motion-brief-writer**: Turns a rough idea for an animated graphic into a precise build brief for Claude Code, in your own brand. Asks for anything essential first 
- **motion-effects**: Build any of 16 premium motion effects from scratch in your own brand, as one 8-second looping HTML file with window.seek(seconds) so it exp
- **motion-prompt-writer**: Write a complete 8-part Claude Motion prompt (The bar, Format, The one rule, Look, Motion, Never, Before you finish, The scene) for one shor
- **newsletter-promo**: Turn a newsletter edition into a 12-20 second promo clip for LinkedIn, Instagram or X that drives people to read and subscribe. Hook questio
- **react-bits**: Pick and install components from React Bits (reactbits.dev, github.com/DavidHDev/react-bits), the open source library of animated React UI -
- **reel-export**: Turn any horizontal or square motion video into a 1080 x 1920 Instagram Reel or TikTok that uploads cleanly. Headline and logos inside the s
- **reference-to-motion**: Turn references you admire into a scene-by-scene Claude Motion prompt for your own topic and brand. Takes a video for the moves (screenshots
- **title-sequence-3d**: Make a cinematic 3D title sequence (8-15 seconds) in code with Claude Code and Three.js. A camera moves through a lit scene, such as a rainy
- **vox-explainer**: Make a short Vox-style documentary explainer (30-60 seconds) entirely in code with Claude Code. Torn paper, halftone texture, bold condensed

## Herkunft

Viele Skills stammen von Dritten (u. a. GSAP, Lenis/Darkroom, React Bits, Context7, charlie947/motion-graphics-skills). Rechte liegen bei den jeweiligen Autoren.
