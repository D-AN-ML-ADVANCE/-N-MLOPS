import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('Admin Portal Flow', () => {
  test('admin can login with employee code and PIN', async ({ app, screen, browser }) => {
    // Navigate to admin login page
    await app.open('/login/admin');

    // Wait for admin login page
    await screen.getByRole('heading', { name: 'Admin Sign In' }).waitFor({ timeout: 15000 });

    // Enter employee code (default: ADM-001)
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('ADM-001');

    // Enter PIN (default: 123456)
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');

    // Submit login
    await screen.getByRole('button', { name: /Sign in/i }).click();

    // After successful login, should redirect to admin portal
    await expect(browser).toHaveURL(/\/admin/, { timeout: 15000 });

    // Verify admin portal elements
    await screen.getByRole('heading', { name: /Admin Dashboard|Admin Portal|Overview/i }).waitFor({ timeout: 10000 });
  });
});

describe('Admin Portal Operations', () => {
  test('admin can view hospital-wide analytics and oversight', async ({ app, screen, browser }) => {
    // Login first
    await app.open('/login/admin');
    await screen.getByRole('heading', { name: 'Admin Sign In' }).waitFor({ timeout: 15000 });
    await screen.getByRole('textbox', { name: /Employee code/i }).fill('ADM-001');
    await screen.getByRole('textbox', { name: /PIN/i }).fill('123456');
    await screen.getByRole('button', { name: /Sign in/i }).click();
    await expect(browser).toHaveURL(/\/admin/, { timeout: 15000 });
    await screen.getByRole('heading', { name: /Admin Dashboard|Admin Portal|Overview/i }).waitFor({ timeout: 10000 });

    // Verify admin portal sections
    await screen.getByText(/Analytics|Bottlenecks|Overview|Hospital-wide/i).first().waitFor({ timeout: 5000 });

    // Check for key metrics
    await screen.getByText(/Active OPDs|Total Patients|Queue|Wait Time/i).first().waitFor({ timeout: 5000 });
  });
});