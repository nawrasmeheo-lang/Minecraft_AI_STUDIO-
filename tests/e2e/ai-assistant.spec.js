import {test,expect} from '@playwright/test';

test('unified AI assistant exposes world, scene, model, animation and visual tasks',async({page})=>{
 await page.goto('/');
 const mode=page.getByLabel('نوع مهمة الذكاء الاصطناعي');
 await expect(mode).toBeVisible();
 await expect(mode.locator('option')).toHaveCount(6);
 await expect(mode.locator('option[value="animation"]')).toHaveText('توليد حركة شخصية');
 await expect(mode.locator('option[value="world"]')).toHaveText('إنشاء عالم جديد');
 await expect(mode.locator('option[value="world-edit"]')).toHaveText('تعديل العالم الحالي');
 await expect(mode.locator('option[value="scene"]')).toHaveText('أوامر المشهد والشخصيات');
 await expect(mode.locator('option[value="model"]')).toHaveText('إنشاء وتعديل نموذج ثلاثي الأبعاد');
 await expect(mode.locator('option[value="visual"]')).toHaveText('تحليل المشهد بصرياً');
});

test('unified AI assistant forwards the shared prompt to the world workflow',async({page})=>{
 await page.goto('/');
 await page.locator('#direction').fill('أنشئ غابة جبلية مع نهر وجسر');
 await page.getByLabel('نوع مهمة الذكاء الاصطناعي').selectOption('world');
 await page.locator('#ai-assistant-run').click();
 await expect(page.locator('#world-ai-prompt')).toHaveValue('أنشئ غابة جبلية مع نهر وجسر');
});
