<script lang="ts">
  type Props = {
    /** How far it reaches from the bottom left corner, in units of the design. */
    wide: number;
    tall: number;
    /** From 0 to 1. */
    strength: number;
    shown: boolean;
  };
  const { wide, tall, strength, shown }: Props = $props();

  /** On a screen that is wide but low, it leaves the upper part clear. */
  const height = $derived(`min(${tall} * var(--unit), 66dvh)`);

  /** A soft patch of colour that fades out evenly. */
  function patch(colour: string, alpha: number, reach: number) {
    const stops = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      const a = alpha * strength * (1 - t) ** 2 * (1 + 2 * t);
      return `rgb(var(${colour}) / ${a.toFixed(3)}) ${i * 10}%`;
    });
    const size = `calc(${wide * reach} * var(--unit)) calc(${reach} * ${height})`;
    return `radial-gradient(${size} at 0 100%, ${stops.join(', ')})`;
  }
  const background = $derived(
    [patch('--haze', 0.7, 0.72), patch('--haze-second', 0.6, 1), patch('--dark', 0.95, 1)].join(),
  );
</script>

<div class={{ shown }} style:background-image={background} style:height></div>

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
