import { afterEach, describe, expect, it } from 'vitest';
import i18n from './index';
import en from './locales/en.json';
import fr from './locales/fr.json';
import ar from './locales/ar.json';
function keys(object: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(object).flatMap(([key, value]) => typeof value === 'object' && value !== null
    ? keys(value as Record<string, unknown>, `${prefix}${key}.`) : [`${prefix}${key}`]);
}
afterEach(async () => { await i18n.changeLanguage('en'); });
describe('Dev5 language coverage and direction', () => {
  it('keeps EN/FR/AR dictionary keys aligned', () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort());
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });
  it('applies Arabic direction and actual translated status labels', async () => {
    await i18n.changeLanguage('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(i18n.t('doctor.board')).toBe(ar.doctor.board);
    expect(i18n.t('status.IN_PROGRESS')).toBe(ar.status.IN_PROGRESS);
  });
  it('restores left-to-right direction for French', async () => {
    await i18n.changeLanguage('ar'); await i18n.changeLanguage('fr');
    expect(document.documentElement.dir).toBe('ltr');
    expect(i18n.t('notifications.title')).toBe(fr.notifications.title);
  });
});
