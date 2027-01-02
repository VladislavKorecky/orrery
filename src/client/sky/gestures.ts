import type { Spot } from './view.ts';

type Gestures = {
  tap(): void;
  drag(x: number, y: number): void;
  /** The end of a drag, with its speed in pixels per millisecond. */
  letGo(x: number, y: number): void;
  zoom(spot: Spot, by: number): void;
  tilt(spot: Spot, by: number): void;
  /** Any touch at all, before it is known what it becomes. */
  touch(spot: Spot): void;
};

/** A touch that moves farther than this, in pixels, is a drag and not a tap. */
const SLIP = 9;
const LONGEST_TAP = 350;
const TILT_PER_PIXEL = 0.005;

type Pair = { spread: number; middle: Spot };
type Touch = { id: number; start: Spot; last: Spot; down: number; time: number; x: number; y: number; dragging: boolean }; // prettier-ignore

/**
 * Turns touches, the mouse and the trackpad into gestures. One finger drags; two fingers pinch to zoom,
 * or move up and down together to tilt. With a mouse, scrolling zooms, and dragging or scrolling with
 * Shift tilts, as does dragging with the right button.
 */
export function listen(element: HTMLElement, gestures: Gestures): () => void {
  const fingers = new Map<number, Spot>();
  let touch: Touch | null = null;
  let pair: { first: Pair; last: Pair; kind: 'unsure' | 'pinch' | 'tilt' } | null = null;
  let tilting = false;

  const spotOf = (event: MouseEvent): Spot => {
    const box = element.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const measure = (): Pair => {
    const [a, b] = [...fingers.values()] as [Spot, Spot];
    return {
      spread: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  function down(event: PointerEvent) {
    if (event.button === 1 || fingers.size === 2) return;
    element.setPointerCapture(event.pointerId);
    const spot = spotOf(event);
    gestures.touch(spot);
    fingers.set(event.pointerId, spot);
    if (fingers.size === 2) {
      touch = null;
      pair = { first: measure(), last: measure(), kind: 'unsure' };
      return;
    }
    tilting = event.button === 2 || event.shiftKey;
    const now = event.timeStamp;
    touch = { id: event.pointerId, start: spot, last: spot, down: now, time: now, x: 0, y: 0, dragging: false }; // prettier-ignore
  }

  function move(event: PointerEvent) {
    if (!fingers.has(event.pointerId)) return;
    const spot = spotOf(event);
    fingers.set(event.pointerId, spot);
    if (pair) return movePair(pair);
    if (!touch || touch.id !== event.pointerId) return;
    if (!touch.dragging) {
      if (Math.hypot(spot.x - touch.start.x, spot.y - touch.start.y) <= SLIP) return;
      touch = { ...touch, dragging: true, last: spot, time: event.timeStamp };
      return;
    }
    const x = spot.x - touch.last.x;
    const y = spot.y - touch.last.y;
    if (tilting) gestures.tilt(touch.start, y * TILT_PER_PIXEL);
    else gestures.drag(x, y);
    const passed = Math.max(1, event.timeStamp - touch.time);
    touch = {
      ...touch,
      last: spot,
      time: event.timeStamp,
      x: touch.x * 0.6 + (x / passed) * 0.4,
      y: touch.y * 0.6 + (y / passed) * 0.4,
    };
  }

  function movePair(two: NonNullable<typeof pair>) {
    const now = measure();
    if (two.kind === 'unsure') {
      const across = Math.abs(now.middle.x - two.first.middle.x);
      const down = Math.abs(now.middle.y - two.first.middle.y);
      const spread = Math.abs(now.spread - two.first.spread);
      if (Math.max(across, down, spread) < SLIP) return;
      two.kind = down > across * 1.5 && down > spread * 1.5 ? 'tilt' : 'pinch';
    } else if (two.kind === 'tilt') {
      gestures.tilt(now.middle, (now.middle.y - two.last.middle.y) * TILT_PER_PIXEL);
    } else {
      gestures.drag(now.middle.x - two.last.middle.x, now.middle.y - two.last.middle.y);
      gestures.zoom(now.middle, now.spread / two.last.spread);
    }
    two.last = now;
  }

  function up(event: PointerEvent) {
    if (!fingers.delete(event.pointerId)) return;
    if (pair) {
      pair = null;
      // The finger that stays goes on dragging, and can no longer tap.
      for (const [id, spot] of fingers)
        touch = { id, start: spot, last: spot, down: 0, time: event.timeStamp, x: 0, y: 0, dragging: true }; // prettier-ignore
      tilting = false;
      return;
    }
    if (!touch || touch.id !== event.pointerId) return;
    const ended = touch;
    touch = null;
    if (event.type === 'pointercancel') return;
    if (!ended.dragging) {
      if (event.button === 0 && event.timeStamp - ended.down < LONGEST_TAP) gestures.tap();
    } else if (!tilting && event.timeStamp - ended.time < 60) gestures.letGo(ended.x, ended.y);
  }

  function wheel(event: WheelEvent) {
    event.preventDefault();
    gestures.touch(spotOf(event));
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    // With Shift, some browsers report scrolling as sideways.
    const by = (event.deltaY || (event.shiftKey ? event.deltaX : 0)) * lines;
    if (event.shiftKey) gestures.tilt(spotOf(event), by * 0.002);
    // A pinch on a trackpad arrives as scrolling with Ctrl, in smaller steps.
    else gestures.zoom(spotOf(event), Math.exp(-by * (event.ctrlKey ? 0.01 : 0.0022)));
  }

  // Safari reports a pinch on a trackpad in its own way. On a phone the fingers are already followed.
  type SafariPinch = MouseEvent & { scale: number };
  let scale = 1;
  const pinchStart = (event: Event) => {
    event.preventDefault();
    gestures.touch(spotOf(event as SafariPinch));
    scale = 1;
  };
  const pinchMove = (event: Event) => {
    event.preventDefault();
    const pinch = event as SafariPinch;
    if (!fingers.size) gestures.zoom(spotOf(pinch), pinch.scale / scale);
    scale = pinch.scale;
  };

  const stop = (event: Event) => event.preventDefault();
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', up);
  element.addEventListener('wheel', wheel, { passive: false });
  element.addEventListener('gesturestart', pinchStart);
  element.addEventListener('gesturechange', pinchMove);
  element.addEventListener('contextmenu', stop);
  return () => {
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', up);
    element.removeEventListener('wheel', wheel);
    element.removeEventListener('gesturestart', pinchStart);
    element.removeEventListener('gesturechange', pinchMove);
    element.removeEventListener('contextmenu', stop);
  };
}
