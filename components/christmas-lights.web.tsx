import React from 'react';
import {
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

import type { ChristmasLightsProps } from './christmas-lights';

export type { ChristmasLightsProps };

const BULB_PALETTE_LIGHT = ['#dc2626', '#d97706', '#2e7d32', '#0284c7'] as const;
const BULB_PALETTE_DARK = ['#f87171', '#fbbf24', '#4ade80', '#38bdf8'] as const;

const SWAG_COUNT = 3;
const WIRE_TOP_Y = 2;
const WIRE_CTRL_Y = 13.5;

const LIGHTS_CSS = `
@keyframes wfChristmasBulbGlow {
  0%, 100% { opacity: 0.76; }
  50% { opacity: 1; }
}
.wf-xmas-bulb-a {
  animation: wfChristmasBulbGlow 3.8s ease-in-out infinite;
}
.wf-xmas-bulb-b {
  animation: wfChristmasBulbGlow 3.8s ease-in-out 1.9s infinite;
}
@media (prefers-reduced-motion: reduce) {
  .wf-xmas-bulb-a, .wf-xmas-bulb-b {
    animation: none !important;
    opacity: 0.94 !important;
  }
}
`;

function evalQuadBezier(
  t: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number
) {
  const mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y2,
  };
}

/**
 * Delicate scalloped fairy-lights strand for web.
 * Renders cleanly within MAX_CONTENT_WIDTH with a gentle shimmer that respects
 * `prefers-reduced-motion`, and automatically disappears after December 31, 2026.
 */
export function ChristmasLights({ style }: ChristmasLightsProps) {
  const { scheme, isChristmas } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();

  if (!isChristmas) {
    return null;
  }

  const isDark = scheme === 'dark';
  const strandWidth = Math.max(240, Math.min(Math.round(windowWidth - 32), MAX_CONTENT_WIDTH));
  const seg = strandWidth / SWAG_COUNT;
  const bulbTs = strandWidth < 340 ? [0.3, 0.7] : [0.22, 0.5, 0.78];

  const wireSegments: string[] = [];
  const bulbs: { x: number; y: number; color: string; groupClass: string }[] = [];
  const colors = isDark ? BULB_PALETTE_DARK : BULB_PALETTE_LIGHT;

  let bulbIdx = 0;
  for (let i = 0; i < SWAG_COUNT; i += 1) {
    const x0 = i * seg;
    const x2 = (i + 1) * seg;
    const cx = x0 + seg / 2;

    if (i === 0) {
      wireSegments.push(`M ${x0.toFixed(1)} ${WIRE_TOP_Y}`);
    }
    wireSegments.push(`Q ${cx.toFixed(1)} ${WIRE_CTRL_Y} ${x2.toFixed(1)} ${WIRE_TOP_Y}`);

    for (const t of bulbTs) {
      const pt = evalQuadBezier(t, x0, WIRE_TOP_Y, cx, WIRE_CTRL_Y, x2, WIRE_TOP_Y);
      bulbs.push({
        x: pt.x,
        y: pt.y,
        color: colors[bulbIdx % colors.length],
        groupClass: bulbIdx % 2 === 0 ? 'wf-xmas-bulb-a' : 'wf-xmas-bulb-b',
      });
      bulbIdx += 1;
    }
  }

  const wireColor = isDark ? 'rgba(134, 239, 172, 0.28)' : 'rgba(46, 125, 50, 0.28)';
  const capColor = isDark ? '#4b5563' : '#3f4f44';
  const haloOpacity = isDark ? 0.26 : 0.14;

  return (
    <View
      style={[styles.wrapper, style]}
      pointerEvents="none"
      accessible={false}
      testID="christmas-lights"
    >
      <svg
        width={strandWidth}
        height={20}
        viewBox={`0 0 ${strandWidth} 22`}
        fill="none"
        aria-hidden="true"
        style={{ display: 'block', maxWidth: '100%', overflow: 'visible' }}
      >
        <style>{LIGHTS_CSS}</style>
        <path
          d={wireSegments.join(' ')}
          stroke={wireColor}
          strokeWidth={1.3}
          strokeLinecap="round"
        />
        {bulbs.map((bulb, index) => (
          <g key={index} className={bulb.groupClass}>
            {/* Ambient halo */}
            <circle
              cx={bulb.x}
              cy={bulb.y + 6.4}
              r={6.4}
              fill={bulb.color}
              opacity={haloOpacity}
            />
            {/* Miniature socket cap */}
            <rect
              x={bulb.x - 1.6}
              y={bulb.y - 0.3}
              width={3.2}
              height={2.4}
              rx={0.8}
              fill={capColor}
            />
            {/* Teardrop bulb */}
            <ellipse
              cx={bulb.x}
              cy={bulb.y + 6.1}
              rx={2.7}
              ry={3.9}
              fill={bulb.color}
            />
            {/* Soft glass glint */}
            <ellipse
              cx={bulb.x - 0.85}
              cy={bulb.y + 4.9}
              rx={0.75}
              ry={1.25}
              fill="#ffffff"
              opacity={0.72}
            />
          </g>
        ))}
      </svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
