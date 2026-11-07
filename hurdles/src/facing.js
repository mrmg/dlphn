// Side-on frames were drawn facing right (snout and face on the right of the
// head). Win poses face the camera. Nothing is mirrored: an earlier manifest
// had left and right swapped, which sent Dash and the kid's stumble the wrong
// way. Flips stay in this table so a regenerated pose can be corrected in one
// place without touching the PNGs.
export const SOURCE_FACING = {
  'kid-run-a': 'right',
  'kid-run-b': 'right',
  'kid-run-c': 'right',
  'kid-jump': 'right',
  'kid-stumble': 'right',
  'kid-win': 'front',
  'dolphin-run-a': 'right',
  'dolphin-run-b': 'right',
  'dolphin-run-c': 'right',
  'dolphin-jump': 'right',
  'dolphin-stumble': 'right',
  'dolphin-win': 'front'
};

export const RENDER_FACING = 'right';

export function needsFlip(key) {
  const source = SOURCE_FACING[key];
  return source != null && source !== 'front' && source !== RENDER_FACING;
}

// Set flipX on a Phaser image/sprite so the given texture renders facing
// RENDER_FACING. Safe to call on every texture change.
export function applyFacing(displayObject, key) {
  return displayObject.setFlipX(needsFlip(key));
}
