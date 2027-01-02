import {test,expect} from '@playwright/test';

test('bundled resource library loads, previews and filters assets',async({page})=>{
 await page.goto('/');
 await page.locator('.workspace-tabs [data-workspace="characters"]').click();
 await expect(page.locator('.workspace-tabs [data-workspace="characters"]')).toHaveAttribute('aria-pressed','true');
 const panel=page.locator('.asset-workbench');
 await expect(panel).toBeVisible();
 await expect(panel.getByRole('heading',{name:'استوديو الشخصيات والحركات'})).toBeVisible();
 await expect(panel.locator('.asset-preview')).toBeVisible();
 await expect(panel.getByText(/اكتمل الفهرس/)).toBeVisible({timeout:20000});
 await expect(panel.locator('.asset-catalog-cards button')).toHaveCount(2);
 await panel.getByRole('button',{name:'الحركات'}).click();
 await expect(panel.locator('.asset-catalog-cards button')).toHaveCount(2);
 await expect(panel.locator('.asset-catalog-summary')).toContainText('الحركات');
});
