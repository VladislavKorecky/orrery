<script lang="ts">
  const { shown }: { shown: boolean } = $props();
</script>

<p class={{ shown }} aria-hidden={!shown}>Drag to look around<br />Tap for the controls</p>

<style>
  p {
    position: fixed;
    left: calc(52 * var(--unit));
    bottom: calc(27px + env(safe-area-inset-bottom));
    margin: 0;
    line-height: 1.65;
    text-shadow:
      0 0 12px #050507,
      0 0 4px #050507;
    opacity: 0;
    transition: opacity 0.9s;
    pointer-events: none;
  }
  .shown {
    opacity: 1;
  }
</style>
