import { birthdayIconVisible, birthdayNightInStay } from '@/lib/stay-birthday';

describe('stay birthday helpers', () => {
  it('finds a birthday on a companion stay night', () => {
    expect(
      birthdayNightInStay('1982-12-11', '2026-12-10T00:00:00.000Z', '2026-12-13T00:00:00.000Z'),
    ).toBe('2026-12-11');
  });

  it('does not count the checkout day as a birthday night', () => {
    expect(
      birthdayNightInStay('1982-12-13', '2026-12-10T00:00:00.000Z', '2026-12-13T00:00:00.000Z'),
    ).toBeNull();
  });

  it('shows the icon only from two days before through the birthday', () => {
    expect(birthdayIconVisible('2026-12-11', '2026-12-09')).toBe(true);
    expect(birthdayIconVisible('2026-12-11', '2026-12-11')).toBe(true);
    expect(birthdayIconVisible('2026-12-11', '2026-12-08')).toBe(false);
    expect(birthdayIconVisible('2026-12-11', '2026-12-12')).toBe(false);
  });
});
