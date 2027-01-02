import {test,expect} from '@playwright/test';

test('extension asset browser and ZIP installer are visible in the studio',async({page})=>{
 await page.goto('/');
 await expect(page.locator('.extension-asset-browser')).toBeVisible();
 await expect(page.getByRole('heading',{name:'موارد الإضافات الخارجية'})).toBeVisible();
 await expect(page.getByRole('searchbox',{name:'البحث في موارد الإضافات'})).toBeVisible();
 await page.locator('#open-plugins').click();
 await expect(page.locator('#plugins')).toBeVisible();
 await expect(page.getByRole('button',{name:'تثبيت حزمة إضافة ZIP'})).toBeVisible();
});

test('provider manager panel is mounted and accessible',async({page})=>{
 await page.goto('/');
 const panel=page.locator('.addon-provider-panel');
 await expect(panel).toBeAttached();
 await expect(page.locator('#plugins ul')).toBeAttached();
});
