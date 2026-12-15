import assert from 'node:assert/strict';
export const tests = [
  ['catálogo: 11 cards e "Agendar este" abre a agenda', async ({ page, BASE }) => {
    await page.goto(BASE + '/');
    await page.locator('.card').first().waitFor();
    assert.equal(await page.locator('.card').count(), 11);
    await page.locator('.card[data-p="limpeza"]').click();
    await page.locator('.sheet footer a.btn').waitFor();
    const href = await page.locator('.sheet footer a.btn').getAttribute('href');
    assert.equal(href, '/agendar/?p=limpeza');
    assert.match(await page.locator('.sheet footer a.duv').getAttribute('href'), /^https:\/\/wa\.me\/5598991849022/);
    assert.ok(await page.locator('a[href="/agendar/"]').count() >= 2);
  }],
];
