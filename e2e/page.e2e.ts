import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { playWallet, received, say } from './playedWallet.ts';

const LOAD = { calls: [
  { name: 'set_trip', arguments: { from: 'Dallas, TX', to: 'Austin, TX' } },
  { name: 'add_items', arguments: { items: [{ item: 'sofa', count: 1 }, { item: 'medium_box', count: 12 }] } },
] };

const total = async (page: Page) => Number((await page.locator('.bill-total output').textContent())!
  .replace(/[^0-9.]/g, ''));

test('the visitor\'s own AI loads the truck, and the bill fills in with an AI cost of $0.00', async ({ page }) => {
  await playWallet(page, [LOAD, { text: 'Loaded.' }]);
  await page.goto('/');
  await say(page, 'A sofa and 12 boxes, Dallas to Austin');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
  const bill = page.locator('.bill');
  await expect(bill.locator('.bill-items li')).toHaveCount(2);
  await expect(bill.locator('.bill-items')).toContainText('12Medium box');
  await expect(bill.locator('.bill-fields')).toContainText('Dallas, TX');
  await expect(bill.locator('.bill-charges li', { hasText: 'AI cost to this site' })).toContainText('$0.00');
  await expect(bill.locator('.bill-charges')).toContainText('ChatGPT answers on your own account');
  expect(await total(page)).toBeGreaterThan(0);
});

test('a look at the truck reaches the model as a picture, and the visitor sees the same picture', async ({ page }) => {
  await playWallet(page, [LOAD, { calls: [{ name: 'look_at_truck', arguments: { view: 'side' } }] },
    { text: 'The sofa stands by the cab.' }]);
  await page.goto('/');
  await say(page, 'Load it and show me');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('The sofa stands by the cab.', { timeout: 60_000 });
  const parts = (await received(page)).at(-1)!.content as { type: string; url?: string }[];
  expect(parts.some((part) => part.type === 'image' && /^data:image\//.test(part.url!))).toBe(true);
  await expect(page.locator('.polaroid img')).toHaveAttribute('src', /^data:image\/jpeg/);
});

test('a booking waits for the visitor\'s click, and is for the load they booked', async ({ page }) => {
  const date = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const day = new Date(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const hold = { calls: [{ name: 'hold_truck', arguments: { date, window: 'morning' } }] };
  const more = { calls: [{ name: 'add_items', arguments: { items: [{ item: 'bicycle', count: 1 }] } }] };
  await playWallet(page, [
    LOAD, { text: 'Loaded.' }, hold, { text: 'Not booked.' }, hold, { text: 'Booked.' }, more, { text: 'Added.' },
  ]);
  await page.goto('/');
  await say(page, 'Load it');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');

  await say(page, 'Hold it');
  const card = page.locator('.aic-approval[data-state="pending"]');
  await expect(card).toContainText(`${day}, morning`);
  await expect(page.locator('.stamp-held')).toHaveCount(0);
  await card.getByRole('button', { name: 'Decline' }).click();
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Not booked.');
  await expect(page.locator('.bill-number')).toHaveText('Not booked');

  await say(page, 'Hold it after all');
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.locator('.stamp-held')).toContainText(`${day}, morning`);
  await expect(page.locator('.bill-number')).toHaveText(/^WIF-/);

  await say(page, 'And a bicycle');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Added.');
  await expect(page.locator('.stamp-held')).toHaveCount(0);
  await expect(page.locator('.bill-number')).toHaveText('Not booked');
});

test('a discount changes the price only once the dispatcher approved it', async ({ page }) => {
  const ask = { calls: [{ name: 'ask_for_discount', arguments: { percent: 10, reason: 'A cheaper quote.' } }] };
  await playWallet(page, [LOAD, { text: 'Loaded.' }, ask, { text: 'Asked.' }, ask, { text: 'Asked again.' }]);
  await page.goto('/');
  await say(page, 'Load it');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
  const before = await total(page);

  await say(page, 'Can I get 10% off?');
  await expect(page.locator('.phone')).toContainText('10% off');
  expect(await total(page)).toBe(before);
  await page.locator('.phone-no').click();
  await expect(page.locator('.aic-approval[data-state="refused"]')).toBeVisible();
  expect(await total(page)).toBe(before);

  await say(page, 'Please ask once more');
  await page.locator('.phone-yes').click();
  await expect(page.locator('.stamp-ok')).toContainText('10% off');
  expect(await total(page)).toBeLessThan(before);
});

test('after a reload the conversation and the load are both still there', async ({ page }) => {
  await playWallet(page, [LOAD, { text: 'Loaded.' }]);
  await page.goto('/');
  await say(page, 'A sofa and 12 boxes');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
  const before = await total(page);
  await page.reload();
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
  await expect(page.locator('.bill-items li')).toHaveCount(2);
  expect(await total(page)).toBe(before);
});

test('a replay gives the visitor back the load and the conversation they had', async ({ page }) => {
  await playWallet(page, [LOAD, { text: 'Loaded.' }]);
  await page.goto('/');
  await say(page, 'A sofa and 12 boxes');
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
  const before = await total(page);
  await page.getByRole('button', { name: 'Watch a replay' }).click();
  await expect(page.locator('.bill-items')).toContainText('Upright piano');
  await page.getByRole('button', { name: 'Use my own AI' }).click();
  await expect(page.locator('.bill-items li')).toHaveCount(2);
  expect(await total(page)).toBe(before);
  await expect(page.locator('.chat .aic-answer').last()).toHaveText('Loaded.');
});

test('without 3D graphics the replay runs too, and one left with a request on the phone leaves nothing behind', async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Watch it load' }).click();
  await expect(page.locator('.phone')).toContainText('10% off', { timeout: 90_000 });
  await expect(page.locator('.stage-flat')).toBeVisible();
  await expect(page.locator('.chat')).toContainText('The truck is 59% full.');
  await expect(page.locator('.chat')).not.toContainText('picture I got');
  await page.getByRole('button', { name: 'Use my own AI' }).click();
  await expect(page.locator('.phone')).toHaveCount(0);
  await page.getByRole('button', { name: 'Watch a replay' }).click();
  await expect(page.locator('.chat .aic-question')).toHaveCount(1);
  await expect(page.locator('.phone')).toHaveCount(0);
});

test('a visitor ChatGPT sent is greeted by it', async ({ page }) => {
  await page.goto('/?utm_source=chatgpt.com');
  await expect(page.locator('.aic-intro')).toHaveText('ChatGPT sent you. Keep going with it here');
});

test('a truck whose graphics card is taken away comes back on a new canvas', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('.stage-canvas');
  await expect(canvas).toHaveAttribute('style', /touch-action/);
  await canvas.evaluate((element: HTMLCanvasElement) => {
    element.dataset.lost = '';
    element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(page.locator('.stage-canvas[data-lost]')).toHaveCount(0);
  await expect(canvas).toHaveAttribute('style', /touch-action/);
});

test('the replay runs with no AI account and never pretends to be one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Watch it load' }).click();
  await expect(page.locator('.aic-account')).toContainText('a recording');
  await expect(page.locator('.chat-foot')).toContainText('no AI account is used');
  await expect(page.locator('.bill-items li').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.bill-charges')).toContainText('This replay uses no AI account');
  await page.getByRole('button', { name: 'Use my own AI' }).click();
  await expect(page.locator('.bill-empty')).toBeVisible();
});
