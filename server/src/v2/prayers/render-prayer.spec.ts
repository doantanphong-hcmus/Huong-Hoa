import { describe, expect, it } from 'vitest';
import { lunarDateText, renderPrayer } from './render-prayer.js';

describe('renderPrayer', () => {
  it('điền biến và cho phép khoảng trắng trong ngoặc', () => {
    expect(
      renderPrayer('{{family_name}} tại {{ address }}', {
        family_name: 'Đoàn',
        address: 'Bến Tre',
      }),
    ).toBe('Đoàn tại Bến Tre');
  });
  it('thiếu dữ liệu thì để chỗ trống', () => {
    expect(renderPrayer('{{address}}', { address: '  ' })).toBe('……');
  });
  it('giữ nguyên biến lạ', () => {
    expect(renderPrayer('{{khac}}', {})).toBe('{{khac}}');
  });
  it('tính ngày tiên thường', () => {
    expect(lunarDateText(15, 3, 2026, false, true)).toBe(
      '14 tháng 3 năm 2026 âm lịch',
    );
    expect(lunarDateText(1, 3, 2026, false, true)).toBeNull();
  });
});
