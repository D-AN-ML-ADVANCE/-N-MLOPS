import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('Hospital Portal Flow', () => {
  test('hospital admin can login with employee code and PIN', async ({ app, screen, browser }) => {
    // Navigate to hospital login page
    await app.open('/login/hospital');

    // Wait for hospital login page
    await screen.getByRole('heading', { name: 'Hospital Sign In' }).waitFor({ timeout: 15000 });

    // Enter employee code (default: HOSP-001)
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('HOSP-001');

    // Enter PIN (default: 123456)
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');

    // Submit login
    await screen.getByRole('button', { name: /Sign in/i }).click();

    // After successful login, should redirect to hospital portal
    await expect(browser).toHaveURL(/\/hospital/, { timeout: 15000 });

    // Verify hospital portal elements
    await screen.getByRole('heading', { name: /Hospital Setup|Hospital Portal/i }).waitFor({ timeout: 10000 });
  });
});

describe('Hospital Portal Operations', () => {
  test('hospital admin can manage departments, doctors, and OPD hours', async ({ app, screen, browser }) => {
    // Login first
    await app.open('/login/hospital');
    await screen.getByRole('heading', { name: 'Hospital Sign In' }).waitFor({ timeout: 15000 });
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('HOSP-001');
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');
    await screen.getByRole('button', { name: /Sign in/i }).click();
    await expect(browser).toHaveURL(/\/hospital/, { timeout: 15000 });
    await screen.getByRole('heading', { name: /Hospital Setup|Hospital Portal/i }).waitFor({ timeout: 10000 });

    // Verify hospital portal sections - departments text visible
    await screen.getByText(/Departments/i).first().waitFor({ timeout: 5000 });

    // Test department management - check for add department button
    await screen.getByRole('button', { name: /Add Department|Add department/i }).first().waitFor({ timeout: 5000 });

    // Test doctor management - check for add doctor button (use first)
    await screen.getByRole('button', { name: /Add Doctor|Add doctor/i }).first().waitFor({ timeout: 5000 });

    // Test OPD hours management - OPD hours text visible
    await screen.getByText(/OPD hours/i).first().waitFor({ timeout: 5000 });
  });
});