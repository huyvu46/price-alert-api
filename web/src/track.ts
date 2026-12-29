import type { Direction } from './api';

const RANGE_PERCENT = 10; // hai đầu thanh ứng với lệch 10% so với ngưỡng

export interface TrackState {
  position: number; // 0 đến 100, ngưỡng luôn nằm ở 50
  percent: number; // giá lệch bao nhiêu phần trăm so với ngưỡng
  crossed: boolean;
}

export function trackState(
  price: number,
  threshold: number,
  direction: Direction,
): TrackState {
  const percent = ((price - threshold) / threshold) * 100;
  const clamped = Math.max(-RANGE_PERCENT, Math.min(RANGE_PERCENT, percent));
  return {
    position: 50 + (clamped / RANGE_PERCENT) * 50,
    percent,
    crossed: direction === 'ABOVE' ? price >= threshold : price <= threshold,
  };
}
