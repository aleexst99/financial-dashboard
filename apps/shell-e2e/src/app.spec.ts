import { APIRequestContext, Page, expect, test } from '@playwright/test';

const API = 'http://localhost:3000/api';
const PASSWORD = 'e2e-password';

/** Each test has its own user, so they do not depend on each other or on existing data. */
async function createUser(request: APIRequestContext): Promise<string> {
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const response = await request.post(`${API}/auth/register`, {
    data: { email, password: PASSWORD, name: 'E2E' },
  });
  expect(response.status()).toBe(201);
  return email;
}

async function login(page: Page, email: string): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
}

/** The API rejects this token with a 401, exactly as it does with an expired one. */
async function expireAccessToken(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.setItem('access_token', 'expired'));
}

test('adding an expense updates the balance', async ({ page, request }) => {
  await login(page, await createUser(request));
  const totals = page.getByLabel('Totales');
  await expect(totals).toContainText('Saldo disponible0,00 EUR');

  await page.getByRole('link', { name: 'Transacciones' }).click();
  await page.getByLabel('Importe').fill('24.90');
  await page.getByLabel('Categoría', { exact: true }).fill('Libros');
  await page.getByRole('button', { name: 'Añadir transacción' }).click();

  await expect(page.getByText('Transacción creada correctamente')).toBeVisible();
  await expect(page.getByText('Total: 1 transacciones')).toBeVisible();

  await page.getByRole('link', { name: 'Resumen' }).click();
  await expect(totals).toContainText('Saldo disponible-24,90 EUR');
  await expect(totals).toContainText('Gastos24,90 EUR');
});

test('two devices keep their own session', async ({ browser, request }) => {
  const email = await createUser(request);
  const laptop = await (await browser.newContext()).newPage();
  const phone = await (await browser.newContext()).newPage();
  await login(laptop, email);
  await login(phone, email);

  // Signing in on the phone must not close the session of the laptop.
  await expireAccessToken(laptop);
  await laptop.reload();
  await expect(laptop.getByRole('heading', { name: 'Resumen' })).toBeVisible();

  // Neither must signing out.
  await laptop.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(laptop.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await expireAccessToken(phone);
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Resumen' })).toBeVisible();
});

test('a refresh token works only once and stops working after logout', async ({ request }) => {
  const email = await createUser(request);
  const bearer = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
  const session = await (
    await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } })
  ).json();

  // Two simultaneous requests with the same token: only one can win.
  const responses = await Promise.all(
    [1, 2].map(() => request.post(`${API}/auth/refresh`, bearer(session.refreshToken))),
  );
  expect(responses.map((response) => response.status()).sort()).toEqual([200, 401]);

  const renewed = await responses.find((response) => response.ok())?.json();
  await request.post(`${API}/auth/logout`, bearer(renewed.accessToken));
  const afterLogout = await request.post(`${API}/auth/refresh`, bearer(renewed.refreshToken));
  expect(afterLogout.status()).toBe(401);
});
