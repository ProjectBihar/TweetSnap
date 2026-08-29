#!/usr/bin/env python3
"""
Convert the heart SVG path from 0-90 coordinate system to 0-24,
so it shares the same viewBox as the other engagement icons
(reply, repost use viewBox="0 0 24 24").

Scale factor: 24/90 = 4/15
"""

import re

# The heart silhouette (outer subpath) — starts at bottom tip (45, 84.334)
HEART_FILLED_PATH_90 = (
    "M45 84.334 L6.802 46.136 C2.416 41.75 0 35.918 0 29.716 "
    "c0 -6.203 2.416 -12.034 6.802 -16.42 "
    "c4.386 -4.386 10.217 -6.802 16.42 -6.802 "
    "c6.203 0 12.034 2.416 16.42 6.802 "
    "L45 18.654 l5.358 -5.358 "
    "c4.386 -4.386 10.218 -6.802 16.42 -6.802 "
    "c6.203 0 12.034 2.416 16.42 6.802 l0 0 l0 0 "
    "C87.585 17.682 90 23.513 90 29.716 "
    "c0 6.203 -2.415 12.034 -6.802 16.42 L45 84.334 z"
)

SCALE = 24.0 / 90.0  # 4/15 = 0.2666...

def scale_num(match: re.Match) -> str:
    val = float(match.group(0))
    scaled = val * SCALE
    # Trim trailing zeros and unnecessary decimal point
    s = f"{scaled:.4f}".rstrip("0").rstrip(".")
    return s

# Scale every numeric literal in the path. Letter commands (M, L, C, c, l, h, v, z)
# are NOT numbers so they pass through unchanged.
HEART_FILLED_PATH_24 = re.sub(r"-?\d+\.?\d*", scale_num, HEART_FILLED_PATH_90)

print("HEART_FILLED_PATH (0-90 coords):")
print(HEART_FILLED_PATH_90)
print()
print("HEART_FILLED_PATH_24 (0-24 coords):")
print(HEART_FILLED_PATH_24)
print()

# Verify the path spans the expected range
nums = [float(n) for n in re.findall(r"-?\d+\.?\d*", HEART_FILLED_PATH_24)]
xs = nums[0::2]
ys = nums[1::2]
print(f"X range: {min(xs):.3f} to {max(xs):.3f}")
print(f"Y range: {min(ys):.3f} to {max(ys):.3f}")

# Also scale the outer+inner combined outline path (for reference, in case we need it)
HEART_OUTLINE_PATH_90 = HEART_FILLED_PATH_90 + " " + (
    "M23.222 10.494 c-5.134 0 -9.961 2 -13.592 5.63 S4 24.582 4 29.716 "
    "s2 9.961 5.63 13.592 L45 78.678 l35.37 -35.37 "
    "C84.001 39.677 86 34.85 86 29.716 s-1.999 -9.961 -5.63 -13.592 l0 0 "
    "c-3.631 -3.63 -8.457 -5.63 -13.592 -5.63 "
    "c-5.134 0 -9.961 2 -13.592 5.63 L45 24.311 l-8.187 -8.187 "
    "C33.183 12.494 28.356 10.494 23.222 10.494 z"
)

HEART_OUTLINE_PATH_24 = re.sub(r"-?\d+\.?\d*", scale_num, HEART_OUTLINE_PATH_90)
print()
print("HEART_OUTLINE_PATH_24 (0-24 coords, two subpaths):")
print(HEART_OUTLINE_PATH_24)
