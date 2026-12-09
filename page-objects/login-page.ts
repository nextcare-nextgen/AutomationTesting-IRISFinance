import { Keyboard, Locator, Page, expect } from "@playwright/test";
import dotenv from "dotenv";

export class LoginPage {
    readonly page: Page;
    readonly userNameOrEmailInputField: Locator;
    readonly passwordInputField: Locator;
    readonly signinButton: Locator;
    readonly rememberMeCheckbox: Locator;
    readonly checkBoxSelector: Locator;
    readonly captchaError: Locator;
    private loginUrl?: string;


    constructor(page: Page) {
        this.page = page;
        // this.userNameOrEmailInputField = page.locator("//input[@id='mat-input-0']");
        // this.passwordInputField = page.locator("//input[@id='mat-input-1']");
        //this.signinButton = page.locator('span[title="Sign in"]');
       // code updated 19-12-2024
       //this.signinButton = page.locator("//button[@type='submit']");
       
        this.userNameOrEmailInputField = page.locator("//mat-label[contains(normalize-space(.), 'Email or Username')]/ancestor::mat-form-field//input");
        this.passwordInputField = page.locator("//mat-label[contains(normalize-space(.), 'Password')]/ancestor::mat-form-field//input");
        //this.signinButton = page.locator('span[title="Sign in"]');
       // code updated 19-12-2024
        this.signinButton = page.locator("//button[@type='submit']");
        this.rememberMeCheckbox = page.locator('//mat-checkbox');
        this.checkBoxSelector= page.locator("//input[contains(@type,'checkbox')]");
        this.captchaError= page.locator("//mat-icon[@title='Cancel']//*[name()='svg']");
    }

    private async dismissPasswordExpiryWarning(): Promise<void> {
        const passwordExpiryDialog = this.page
            .locator("mat-dialog-container")
            .filter({ hasText: /change your password/i });
        const warningVisible = await passwordExpiryDialog
            .waitFor({ state: "visible", timeout: 5000 })
            .then(() => true)
            .catch(() => false);

        if (!warningVisible) {
            return;
        }

        console.log("Password expiry warning displayed; dismissing it...");
        await passwordExpiryDialog.getByRole("button", { name: "OK", exact: true }).click();
        await expect(passwordExpiryDialog).toBeHidden({ timeout: 30000 });
    }

    async gotoLoginPage(url: string) {
        this.loginUrl = process.env.URL || url;
        let lastNavigationError: unknown;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                await this.page.goto(this.loginUrl, {
                    waitUntil: "domcontentloaded",
                    timeout: 120000,
                });
                return;
            } catch (error) {
                lastNavigationError = error;
                if (attempt === 0) {
                    console.warn("Initial login navigation failed; retrying once...");
                    await this.page.waitForTimeout(2000);
                }
            }
        }
        throw lastNavigationError;
    }

    // async gotoLoginPage(url: string) {
    //     const targetUrl = process.env.URL ?? url;

    //     await this.page.goto(targetUrl, {
    //         waitUntil: "domcontentloaded",
    //         timeout: 120000,
    //     });

    //     await expect(this.userNameOrEmailInputField).toBeVisible();
    // }

    // async loginToApplication(superUser: string, password: string) {
    //     await this.userNameOrEmailInputField.fill(superUser);
    //     await this.passwordInputField.fill(password);
    //     await new Promise(resolve => setTimeout(resolve, 10000));
    //     await this.signinButton.click({force:true});
    // }

    //  async gotoLoginPage(url: string) {
    //     await this.page.goto(process.env.URL as string || url);
    //     await this.page.waitForLoadState('networkidle');
    // }
 
    // async loginToApplication(superUser: string, password: string) {
    //     await this.userNameOrEmailInputField.fill(superUser);
    //     await this.passwordInputField.fill(password);
    //     await new Promise(resolve => setTimeout(resolve, 10000));
    //     await this.signinButton.click();
    // }

    async loginToApplication(superUser: string, password: string) {
        let loginFormLoaded = false;
        for (let attempt = 0; attempt < 3; attempt++) {
            loginFormLoaded = await this.userNameOrEmailInputField
                .waitFor({state: "visible", timeout: 30000})
                .then(() => true)
                .catch(() => false);
            if (loginFormLoaded) break;

            if (attempt === 0) {
                console.log("Login form did not load; reloading once...");
                await this.page.reload({waitUntil: "domcontentloaded", timeout: 120000});
            } else if (this.loginUrl) {
                console.log("Login form still unavailable; navigating to the login URL once...");
                await this.page.goto(this.loginUrl, {
                    waitUntil: "domcontentloaded",
                    timeout: 120000,
                });
            }
        }

        expect(loginFormLoaded, "IRIS login form must be available").toBeTruthy();
        await this.userNameOrEmailInputField.fill(superUser);

        await expect(this.passwordInputField).toBeVisible({ timeout: 30000 });
        await this.passwordInputField.fill(password);

        const recaptchaErrorDialog = this.page
            .getByRole("dialog")
            .filter({ hasText: "Failed to load Recaptcha" });
        if (await recaptchaErrorDialog.isVisible().catch(() => false)) {
            console.log("Recaptcha failed to load; requesting one reload...");
            await recaptchaErrorDialog.getByRole("button", { name: "Reload CAPTCHA" }).click();
            await expect(recaptchaErrorDialog).toBeHidden({ timeout: 30000 });
        }

        // On slow CI agents the reCAPTCHA can keep Sign In disabled; reload and refill once
        let signInEnabled = await expect(this.signinButton)
            .toBeEnabled({ timeout: 40000 })
            .then(() => true)
            .catch(() => false);
        if (!signInEnabled) {
            console.log("Sign In still disabled; reloading login page once...");
            await this.page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
            await expect(this.userNameOrEmailInputField).toBeVisible({ timeout: 60000 });
            await this.userNameOrEmailInputField.fill(superUser);
            await expect(this.passwordInputField).toBeVisible({ timeout: 30000 });
            await this.passwordInputField.fill(password);
            await this.page.waitForTimeout(5000);
        }
        await expect(this.signinButton).toBeEnabled({ timeout: 60000 });
        await this.signinButton.click({ force: true });

        const dashboardSearch = this.page.locator('input[placeholder="Quick Search"]');
        const dashboardLoaded = await dashboardSearch
            .waitFor({state: 'visible', timeout: 60000})
            .then(() => true)
            .catch(() => false);

        if (!dashboardLoaded && await this.signinButton.isVisible().catch(() => false)) {
            console.log('Retrying Sign In...');
            await expect(this.signinButton).toBeEnabled({timeout: 30000});
            await this.signinButton.click({ force: true });
        }

        const loginErrorDialog = this.page.getByRole("dialog").filter({ hasText: "Unknown Error" });
        if (await loginErrorDialog.isVisible().catch(() => false)) {
            console.log("Login returned Unknown Error; closing and retrying once...");
            const closeButton = loginErrorDialog.getByRole("button", { name: "Close" });
            const closedNormally = await closeButton
                .click({ timeout: 5000 })
                .then(() => true)
                .catch(() => false);
            if (!closedNormally && await loginErrorDialog.isVisible().catch(() => false)) {
                await closeButton.click({ force: true, timeout: 5000 });
            }
            await expect(loginErrorDialog).toBeHidden({ timeout: 10000 });
            await expect(this.signinButton).toBeEnabled({ timeout: 50000 });
            await this.signinButton.click({ force: true });
        }

        await expect(
            dashboardSearch,
            'IRIS dashboard must be ready after sign in',
        ).toBeVisible({timeout: 90000});
        await this.dismissPasswordExpiryWarning();
        console.log('✅ Login process completed');
    }

    // async loginToApplication(superUser: string, password: string): Promise<void> {
    // // Attempt to close CAPTCHA if present before login
    // if (await this.captchaError.isVisible({ timeout: 3000 }).catch(() => false)) {
    //     console.warn("CAPTCHA detected. Closing it...");
    //     await this.captchaError.click();
    //     await this.page.waitForTimeout(1000);
    // }

    // // Fill in login credentials
    // await this.userNameOrEmailInputField.fill(superUser);
    // await this.passwordInputField.fill(password);
    // await this.signinButton.click();

    // // Wait for possible CAPTCHA again
    // if (await this.captchaError.isVisible({ timeout: 5000 }).catch(() => false)) {
    //     console.warn("CAPTCHA reappeared after login. Closing and retrying...");
    //     await this.captchaError.click();
    //     await this.page.waitForTimeout(1000);

    //     // Retry login once
    //     await this.userNameOrEmailInputField.fill(superUser);
    //     await this.passwordInputField.fill(password);
    //     await this.signinButton.click();
    //     }

    //     await this.page.waitForLoadState('networkidle');
    //     console.log("Login process completed.");
    // }

    async loginToApplicationAndClickOnCheckbox(superUser: string, password: string) {
        await this.userNameOrEmailInputField.fill(superUser);
        await this.passwordInputField.fill(password);
        await this.checkBoxSelector.click(); 
        await new Promise(resolve => setTimeout(resolve, 5000));
        await this.signinButton.click();
    }

    async enterLoginDetails(superUser: string, password: string) {
        await this.userNameOrEmailInputField.fill(superUser);
        await this.passwordInputField.fill(password);
        await this.rememberMeCheckbox.click();
    }
    async enterEmailId(emailID: string) {
        await this.userNameOrEmailInputField.fill(emailID);
    }

    async clickOnSigninButton() {
        await this.signinButton.click();
        await this.page.waitForLoadState('networkidle');
    }

    /**
     * This function is used to verify the current page title
     * @param expectedPageTitle - the title youwant to verify
     */
    async verifyPageTitle(expectedPageTitle: string) {
        await this.page.waitForLoadState('networkidle');
        const actualPageTitle = await this.page.title();
        console.log(actualPageTitle);
        expect(actualPageTitle).toBe(expectedPageTitle);
    }

    async verifyLoginUI() {
        expect(this.userNameOrEmailInputField).toBeVisible();
        expect(this.passwordInputField).toBeVisible();
        expect(this.rememberMeCheckbox).toBeVisible();
        expect(this.signinButton).toBeVisible();

    }
}