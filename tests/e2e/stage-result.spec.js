// @ts-check
const { test, expect } = require('@playwright/test');

/* =====================================================================
   When a demo ends, the pieces that stage finished are outlined and the
   rest is dimmed, on the main tutorial and in the finger trainer. Stages 1
   and 2 also tip the cube, because their result is on the bottom.
   ===================================================================== */
const OUTLINED = [13, 17, 8, 5, 8, 12, 54];

test('every stage outlines its own result, and Reset clears it', async ({ page }) => {
  await page.goto('/index.html');
  for (let i = 0; i < 7; i++) {
    const stage = page.locator(`#stage-${i + 1}`);
    const scene = stage.locator('.cube-scene');
    await expect(scene).not.toHaveClass(/show-result/);
    await page.evaluate((n) => { const c = window.__controllers[n]; c.jumpTo(c.moves.length); }, i);
    await expect(scene).toHaveClass(/show-result/);
    await expect(scene.locator('.sticker.out')).toHaveCount(OUTLINED[i]);
    if (i < 2) await expect(scene).toHaveClass(/view-under/);
    else await expect(scene).not.toHaveClass(/view-under/);
    await expect(stage.locator('.result-text')).not.toBeEmpty();
    await stage.locator('[data-act="reset"]').click();
    await expect(scene).not.toHaveClass(/show-result|view-under/);
    await expect(scene.locator('.sticker.out')).toHaveCount(0);
  }
});

test('the finger trainer outlines the result too, and Previous clears it', async ({ page }) => {
  await page.goto('/finger-training.html?stage=1');
  await page.evaluate(() => window.__trainer.jumpTo(window.__trainer.steps.length));
  await expect(page.locator('#trainerScene')).toHaveClass(/show-result/);
  await expect(page.locator('#trainerScene .sticker.out')).toHaveCount(OUTLINED[0]);
  await expect(page.locator('#trainerResult')).toContainText(/side colors match their centers/i);
  await page.locator('[data-act="trprev"]').click();
  await expect(page.locator('#trainerScene')).not.toHaveClass(/show-result/);
});

test('Stage 1 demo matches each petal to its side center before turning it down', async ({ page }) => {
  await page.goto('/index.html');
  const matches = await page.evaluate(() => {
    const c = window.__controllers[0];
    const color = (pos, normal) => c.cubies.find((q) => q.pos.join() === pos).stickers.find((s) => s.normal.join() === normal).color;
    const look = (idx, pos, side) => { c.jumpTo(idx); return [color(pos, '0,1,0'), color(pos, side) === color(side, side)]; };
    return [look(1, '0,1,1', '0,0,1'), look(3, '1,1,0', '1,0,0')];
  });
  expect(matches).toEqual([['white', true], ['white', true]]);
});
