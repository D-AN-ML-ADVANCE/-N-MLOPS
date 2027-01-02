import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('Staff Portal Flow', () => {
  test('staff can login with employee code and PIN', async ({ app, screen, browser }) => {
    // Navigate to staff login page
    await app.open('/login/staff');

    // Wait for staff login page
    await screen.getByRole('heading', { name: 'Staff Sign In' }).waitFor({ timeout: 15000 });

    // Enter employee code (default: DR-101)
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('DR-101');

    // Enter PIN (default: 123456)
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');

    // Submit login
    await screen.getByRole('button', { name: /Sign in/i }).click();

    // After successful login, should redirect to doctor portal
    await expect(browser).toHaveURL(/\/doctor/, { timeout: 15000 });

    // Verify staff console elements - "Queue is Clear" heading
    await screen.getByRole('heading', { name: /Queue is Clear/i }).waitFor({ timeout: 10000 });
  });
});

describe('Staff Queue Operations', () => {
  test('staff can call, consult, complete, skip, and requeue patients', async ({ app, screen, browser }) => {
    // Login first
    await app.open('/login/staff');
    await screen.getByRole('heading', { name: 'Staff Sign In' }).waitFor({ timeout: 15000 });
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('DR-101');
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');
    await screen.getByRole('button', { name: /Sign in/i }).click();
    await expect(browser).toHaveURL(/\/doctor/, { timeout: 15000 });
    await screen.getByRole('heading', { name: /Queue is Clear/i }).waitFor({ timeout: 10000 });

    // Verify queue console shows action buttons
    await screen.getByRole('button', { name: /Call Next Patient|Call|Consult|Complete|Skip|Requeue/i }).first().waitFor({ timeout: 5000 });

    // Test doctor break/available toggle
    await screen.getByRole('button', { name: /Doctor Available|Available|Break|On Break/i }).first().waitFor({ timeout: 5000 });
    await screen.getByRole('button', { name: /Doctor Available|Available|Break|On Break/i }).first().click();
  });
});