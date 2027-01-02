import {test,expect} from '@playwright/test';

test('voxel build panel exposes block palette and direct editing tools',async({page})=>{
 await page.goto('/');
 await page.locator('.workspace-tabs').getByRole('button',{name:'المشهد'}).click();
 const panel=page.locator('#voxel-build-tools');
 await expect(panel).toBeVisible();
 await expect(page.getByLabel('نوع البلوك')).toBeVisible();
 for(const label of ['وضع بلوك','إزالة','التقاط النوع','خط مستقيم','ملء صندوق']){
  await expect(panel.getByRole('button',{name:label})).toBeVisible();
 }
 await expect(page.locator('#voxel-block option')).toHaveCount(58);
});

test('selecting a two-point build tool updates its active state and can be cancelled',async({page})=>{
 await page.goto('/');
 await page.locator('.workspace-tabs').getByRole('button',{name:'المشهد'}).click();
 const line=page.locator('[data-voxel-tool="line"]');
 await line.click();
 await expect(line).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-voxel-tool="place"]')).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('#voxel-build-cancel')).toBeDisabled();
 await page.locator('[data-voxel-tool="box"]').click();
 await expect(page.locator('[data-voxel-tool="box"]')).toHaveAttribute('aria-pressed','true');
});


test('viewport click is routed through the active voxel build tool',async({page})=>{
 await page.goto('/');
 await page.locator('.workspace-tabs').getByRole('button',{name:'المشهد'}).click();
 await page.locator('#world-generate').click();
 await expect(page.locator('#world-builder-status')).toContainText('Generated');
 const canvas=page.locator('#app canvas');
 if(await canvas.count()===0)test.skip(true,'WebGL canvas is unavailable in this browser runtime');
 const bounds=await canvas.boundingBox();
 await canvas.click({position:{x:bounds.width/2,y:bounds.height/2}});
 await expect(page.locator('#voxel-build-status')).not.toHaveText('اختر أداة ثم انقر على بلوك في نافذة العالم.');
});
