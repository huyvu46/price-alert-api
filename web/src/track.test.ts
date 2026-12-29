import { describe, expect, it } from 'vitest';
import { trackState } from './track';

describe('trackState', () => {
  it('giá đúng bằng ngưỡng thì nằm giữa và đã chạm', () => {
    const state = { position: 50, percent: 0, crossed: true };
    expect(trackState(100, 100, 'ABOVE')).toEqual(state);
    expect(trackState(100, 100, 'BELOW')).toEqual(state);
  });

  it('thấp hơn ngưỡng 5% thì ở một phần tư thanh', () => {
    expect(trackState(95, 100, 'ABOVE')).toMatchObject({
      position: 25,
      crossed: false,
    });
    expect(trackState(95, 100, 'BELOW').crossed).toBe(true);
  });

  it('lệch quá xa thì dừng ở mép thanh', () => {
    expect(trackState(1, 100, 'ABOVE').position).toBe(0);
    expect(trackState(500, 100, 'ABOVE').position).toBe(100);
  });
});
