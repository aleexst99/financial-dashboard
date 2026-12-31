// Creates the demo user, if it does not exist, and adds sample transactions.
// The password is typed in the terminal, so it is not stored in the repository.
//
//   npm run seed:demo
//   API_URL=http://localhost:3000/api npm run seed:demo
import { createInterface } from 'node:readline';

const API_URL = process.env.API_URL ?? 'https://financial-dashboard-fpo1.onrender.com/api';
const EMAIL = process.env.DEMO_EMAIL ?? 'demo@example.com';

const MONTHLY = [
  { day: 1, type: 'income', amount: 2100, category: 'Nómina', description: 'Nómina mensual' },
  { day: 2, type: 'expense', amount: 650, category: 'Alquiler', description: 'Piso' },
  { day: 4, type: 'expense', amount: 84.3, category: 'Supermercado', description: 'Compra semanal' },
  { day: 7, type: 'expense', amount: 61.2, category: 'Suministros', description: 'Luz' },
  { day: 11, type: 'expense', amount: 92.75, category: 'Supermercado', description: 'Compra semanal' },
  { day: 14, type: 'expense', amount: 40, category: 'Transporte', description: 'Abono mensual' },
  { day: 19, type: 'expense', amount: 36.5, category: 'Ocio', description: 'Cena' },
  { day: 23, type: 'expense', amount: 78.9, category: 'Supermercado', description: 'Compra semanal' },
];

function askPassword(question) {
  return new Promise((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: process.stdin.isTTY,
    });
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    // Hide what is typed after the question has been printed.
    if (process.stdin.isTTY) rl._writeToOutput = () => undefined;
  });
}

async function request(method, path, { body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

function orFail(result, action) {
  if (!result.ok) {
    throw new Error(`${action}: HTTP ${result.status} ${JSON.stringify(result.data?.message ?? '')}`);
  }
  return result.data;
}

const password = await askPassword(`Contraseña para ${EMAIL} (mínimo 8 caracteres): `);
const credentials = { email: EMAIL, password };

try {
  console.log('Conectando con la API. Si estaba dormida puede tardar un minuto...');
  let login = await request('POST', '/auth/login', { body: credentials });
  if (login.status === 401) {
    orFail(
      await request('POST', '/auth/register', { body: { ...credentials, name: 'Demo' } }),
      'No se pudo crear el usuario',
    );
    console.log('Usuario creado.');
    login = await request('POST', '/auth/login', { body: credentials });
  }
  const { accessToken: token } = orFail(login, 'No se pudo iniciar sesión');

  const existing = orFail(
    await request('GET', '/transactions?limit=1', { token }),
    'No se pudieron leer las transacciones',
  );
  if (existing.meta.total > 0) {
    console.log(`El usuario ya tiene ${existing.meta.total} transacciones. No se añade ninguna.`);
  } else {
    const now = new Date();
    let created = 0;
    for (const monthsAgo of [2, 1, 0]) {
      for (const { day, ...transaction } of MONTHLY) {
        const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() - monthsAgo, day));
        if (date > now) continue;
        const body = { ...transaction, date: date.toISOString().slice(0, 10) };
        orFail(
          await request('POST', '/transactions', { token, body }),
          'No se pudo crear una transacción',
        );
        created++;
      }
    }
    console.log(`Añadidas ${created} transacciones de ejemplo.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
