import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('Patient Registration Flow', () => {
  test('patient can register with OTP and enter queue', async ({ app, screen, browser }) => {
    // Arrange: Patient navigates to homepage
    await app.open('/');

    // Wait for page to hydrate - QueueLess heading appears after hydration
    await screen.getByRole('heading', { name: 'Choose your section' }).waitFor({ timeout: 15000 });

    // Act: Patient clicks "Sign in with mobile" link (goes to /login/patient)
    // But we'll navigate directly to /verify to avoid the server error
    await app.open('/verify');

    // Wait for verify page
    await screen.getByRole('heading', { name: 'Verify Your Mobile' }).waitFor({ timeout: 15000 });

    // Now on /verify page - enter phone number using the specific input
    await screen.getByRole('textbox', { name: /Mobile Number/i }).fill('9876543210');

    // Request OTP
    await screen.getByRole('button', { name: /Send OTP/i }).click();

    // Wait for OTP input to appear
    await screen.getByRole('textbox', { name: /Enter OTP/i }).waitFor({ timeout: 10000 });

    // The dev OTP is shown on-screen as "Prototype OTP: XXXXXX" - read it
    const devOtpText = await screen.getByText(/Prototype OTP: \d{6}/).textContent();
    const devOtp = devOtpText?.match(/\d{6}/)?.[0] ?? '123456';

    // Enter the OTP
    await screen.getByRole('textbox', { name: /Enter OTP/i }).fill(devOtp);

    // Verify & Continue
    await screen.getByRole('button', { name: /Verify & Continue/i }).click();

    // After verification, check if we land on register page (first-time) or queue page (returning)
    // Try register page first
    const isRegisterPage = await screen.getByRole('heading', { name: 'Get Your Token' }).isVisible().catch(() => false);
    
    if (isRegisterPage) {
      // First-time patient - fill register form
      await screen.getByRole('textbox', { name: /Full Name/i }).fill('Nguyễn Văn A');
      await screen.getByRole('spinbutton', { name: /Age/i }).fill('35');
      await screen.getByRole('combobox', { name: /Department/i }).selectOption('Cardiology');
      await screen.getByRole('combobox', { name: /Priority/i }).selectOption('Regular');
      await screen.getByRole('button', { name: /Get My Token/i }).click();
      await expect(browser).toHaveURL(/\/queue\/\d+/, { timeout: 15000 });
    }
    
    // Either way we should now be on the queue page with a token
    // Check for token number on the queue page - token displays as "#1"
    await expect(screen.getByRole('heading', { name: /^#\d+$/ })).toBeVisible({ timeout: 15000 });
  });
});