---
name: progressive-refinement
description: Protocol for densifying AI-generated 3D/game assets, characters, props, environments, and worlds from compressed coarse latent representations via explicit sequential reality layers. Use whenever generating or iterating visual/3D content for games. Replaces vague "make realistic" advice with durable layer targeting.
---

# Progressive Refinement Skill

## Core Insight

Generative models begin with highly compressed representations (coarse volumes). Requesting global "more realism" produces mush. Instead, progressively replace the coarse representation with denser approximations by targeting one missing layer of structural, perceptual, or physical reality at a time.

This is how proper models are built from compressed state.

## Layers (apply in order; adapt descriptors to asset type)

1. **Structure** — Basic volumes, primary proportions, recognizable overall form/identity.
2. **Articulation** — Joints, secondary anatomy/structure, correct proportions, accessories.
3. **Definition** — Muscle/volume flow, refined silhouette, local geometric detail.
4. **Materials** — Textures, surface properties, skin/fur/eyes, contact shadows, micro-detail.
5. **Dynamics** — Weight, inertia, rigging, gait/motion, physical interaction, secondary motion.
6. **Context** — Lighting, atmosphere, terrain, vegetation, particles, post-processing, world integration.

## Protocol

1. Assess current densification state of the asset/scene.
2. Identify the lowest incomplete layer.
3. Prompt only for that layer (or next 1-2): "Advance to Layer X: [concrete additions]. Preserve all prior layers."
4. Iterate until L6 or target fidelity reached.
5. For multi-asset scenes/games: densify components independently then integrate at L6.

## Anti-Patterns (hard fail)

- "Make it more realistic / better / prettier / higher quality"
- One-shot full-detail requests without progressive scaffolding
- Skipping early structural layers

## Prompt Templates

- Initial: "Generate [asset] at Layer 1 only: basic volumes and recognizable shape. Low detail blockout."
- Advance: "Take the current [asset] and advance strictly to Layer 3: add muscle definition, improve limb proportions and silhouette. Do not change materials or lighting yet."
- Scene: "Advance the environment to Layer 6: add consistent lighting, atmospheric perspective, contact shadows, and vegetation that supports the existing character assets."

## Integration

Default for all game-build visual asset generation. Compresses prior prompting knowledge into this single durable protocol. Compatible with art/render/systems modes. Hierarchical application: individual assets → composed scenes → systemic dynamics.

Performance note: higher layers increase cost; freeze lower layers early for constrained budgets or quality tiers.

Source insight compressed from public progressive refinement method (2026).
