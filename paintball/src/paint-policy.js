// Shared target layout and paint-clearance policy in 960 × 640 world coordinates.
export const TARGET_X = [125, 215, 435, 525, 745, 835];
export const PAINT_FADE_DELAY = 900;
export const PAINT_FADE_DURATION = 4200;

export function overlapsHeadArea(x, y, radius) {
  // Include the visible bust and its rising-tween overshoot, plus paint's footprint.
  return TARGET_X.some(cx => x + radius >= cx - 50 && x - radius <= cx + 50
    && y + radius >= 280 && y - radius <= 420);
}
