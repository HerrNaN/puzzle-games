<script lang="ts">
  import { palette } from './pictures.ts';

  interface Props {
    rows: string[];
    label?: string;
    onanimationend?: (event: AnimationEvent) => void;
  }

  let { rows, label, onanimationend }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();

  $effect(() => {
    if (!canvas) return;
    canvas.width = canvas.height = rows.length;
    const context = canvas.getContext('2d');
    if (!context) return;
    rows.forEach((row, y) => {
      Array.from(row).forEach((color, x) => {
        const fill = palette[color];
        if (!fill) return;
        context.fillStyle = fill;
        context.fillRect(x, y, 1, 1);
      });
    });
  });
</script>

<canvas bind:this={canvas} role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label} {onanimationend}></canvas>

<style>
  canvas { image-rendering: pixelated; }
</style>
