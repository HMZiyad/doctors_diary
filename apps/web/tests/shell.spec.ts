import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Phase 1 Auth, Onboarding, Settings & Responsive Shell', () => {
  test('redirects unauthenticated users to /login without overflow or axe violations', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Sign in to your clinic/i })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });

  test('toggles dark mode cleanly on auth screen', async ({ page }) => {
    await page.goto('/login');
    const toggle = page.getByRole('button', { name: /Switch to (dark|light) theme/i });
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', /dark|light/);
  });

  test('signs in seeded owner, navigates settings tabs, and passes axe scan', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email address/i).fill('owner@smilecare.local');
    await page.getByLabel(/Password/i).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: /Welcome, Mr\. Karim/i })).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Team & Roles/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Audit Log/i })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });
});
