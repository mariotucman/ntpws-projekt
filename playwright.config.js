import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Lozinka testnih računa nije u repozitoriju nego u datoteci .env (predložak je .env.primjer)
if (existsSync('.env')) {
    process.loadEnvFile('.env');
}
if (!process.env.TEST_LOZINKA) {
    throw new Error('Nedostaje TEST_LOZINKA. Kopiraj .env.primjer u .env i upiši lozinku testnih računa.');
}

const PORT = 8081;

// PHP server za testove koji koristi testnu bazu, s načinom rada prognoze (PROGNOZA_NACIN u konfiguraciji).
// Pokrenut je kad se učita izbornik.js, jer baza tada još možda ne postoji.
const server = (port, prognoza) => ({
    command: `php -S 127.0.0.1:${port} -t javno`,
    url: `http://127.0.0.1:${port}/js/izbornik.js`,
    env: { BAZA_NAZIV: 'mjestopis_test', PROGNOZA_NACIN: prognoza },
    reuseExistingServer: false,
    // Popis svih zahtjeva ne ispisuje se među rezultate testova
    stderr: 'ignore',
});

export default defineConfig({
    testDir: './testovi',
    // Testovi dijele istu bazu pa se izvršavaju jedan po jedan
    workers: 1,
    reporter: [['list'], ['html', { open: 'never' }]],
    // Prije testova puni testnu bazu mjestopis_test
    globalSetup: './testovi/priprema.js',
    // Glavni server koristi pravi OpenMeteo, a druga dva glume kvar servisa (testovi/prognoza.spec.js).
    // Portovi testnih načina su za 1 i 2 veći od glavnog.
    webServer: [
        server(PORT, 'stvarno'),
        server(PORT + 1, 'greska'),
        server(PORT + 2, 'neispravno'),
    ],
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        locale: 'hr-HR',
        timezoneId: 'Europe/Zagreb',
        // Za test koji ne prođe ostaje snimka zaslona u izvještaju
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'racunalo', use: { ...devices['Desktop Chrome'] } },
    ],
});
