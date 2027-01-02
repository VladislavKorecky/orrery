<script lang="ts">
  type Props = {
    /** How far it reaches from the bottom left corner, in units of the design. */
    wide: number;
    tall: number;
    /** From 0 to 1. */
    strength: number;
    shown: boolean;
    /** Whether it rises from the whole bottom edge, to carry a longer text. */
    even?: boolean;
  };
  const { wide, tall, strength, shown, even = false }: Props = $props();

  /** On a screen that is wide but low, it leaves the upper part clear. */
  const height = $derived(`min(${tall} * var(--unit), 66dvh)`);

  /** A soft patch of colour that fades out evenly. */
  function patch(colour: string, alpha: number, reach: number, corner = '0') {
    const stops = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      const a = alpha * strength * (1 - t) ** 2 * (1 + 2 * t);
      return `rgb(var(${colour}) / ${a.toFixed(3)}) ${i * 10}%`;
    });
    const size = `calc(${wide * reach} * var(--unit)) calc(${reach} * ${height})`;
    return `radial-gradient(${size} at ${corner} 100%, ${stops.join(', ')})`;
  }
  /** A dark ground that grows towards the bottom. */
  function ground() {
    const stops = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      const a = 0.93 * strength * t * t * (3 - 2 * t);
      return `rgb(var(--dark) / ${a.toFixed(3)}) ${t * 55}%`;
    });
    return `linear-gradient(${stops.join(', ')})`;
  }
  const background = $derived(
    (even
      ? [patch('--haze', 0.78, 1), patch('--haze-second', 0.55, 1, '100%'), ground()]
      : [patch('--haze', 0.7, 0.72), patch('--haze-second', 0.6, 1), patch('--dark', 0.95, 1)]
    ).join(),
  );
</script>

<div class={{ shown, even }} style:background-image={background} style:height></div>

<style>
  div {
    position: fixed;
    inset: auto 0 0;
    background-repeat: no-repeat;
    opacity: 0;
    transform: translate(-22%, 24%);
    transition:
      opacity 0.35s,
      transform 0.5s ease-out;
    pointer-events: none;
  }
  .even {
    transform: translateY(12%);
  }
  .shown {
    opacity: 1;
    transform: none;
  }
  @media (prefers-reduced-motion: reduce) {
    div {
      transform: none;
    }
  }
</style>
