// Pure formatting for the Hurdles result screen — kept Phaser-free so unit tests can import it.

export function fmtTime(seconds) {
  return (seconds ?? 0).toFixed(2).padStart(5, '0');
}

// A null rival time means Dash never crossed the line: the race ended on the
// grace timer while he was still running, so the honest result is DNF — never a placeholder.
export function rivalTimeText(rivalTime) {
  return rivalTime != null ? fmtTime(rivalTime) : 'DNF';
}
