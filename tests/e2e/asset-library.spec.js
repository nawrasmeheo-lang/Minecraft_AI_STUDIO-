import {test,expect} from '@playwright/test';

test('bundled resource library loads, previews and filters assets',async({page})=>{
 await page.goto('/');
 const workspaceTab=page.locator('.workspace-tabs [data-workspace="characters"]');
 if(await workspaceTab.count()){await workspaceTab.click();await expect(workspaceTab).toHaveAttribute('aria-pressed','true');}
 else await page.locator('.studio').evaluate(studio=>{studio.dataset.workspace='characters';});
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
