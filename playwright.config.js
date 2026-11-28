import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Lozinka testnih računa nije u repozitoriju nego u datoteci .env (predložak je .env.primjer)
if (existsSync('.env')) {
    process.loadEnvFile('.env');
}
if (!process.env.TEST_LOZINKA) {
    throw new Error('Nedostaje TEST_LOZINKA. Kopiraj .env.primjer u .env i upiši lozinku testnih računa.');
}

const ADRESA = 'http://127.0.0.1:8081';

export default defineConfig({
    testDir: './testovi',
    // Testovi dijele istu bazu pa se izvršavaju jedan po jedan
    workers: 1,
    reporter: [['list'], ['html', { open: 'never' }]],
    // Prije testova puni testnu bazu mjestopis_test
    globalSetup: './testovi/priprema.js',
    // PHP server za testove koji koristi testnu bazu.
    // Pokrenut je kad se učita izbornik.js, jer baza tada još možda ne postoji.
    webServer: {
        command: 'php -S 127.0.0.1:8081 -t javno',
        url: `${ADRESA}/js/izbornik.js`,
        env: { BAZA_NAZIV: 'mjestopis_test' },
        reuseExistingServer: false,
        // Popis svih zahtjeva ne ispisuje se među rezultate testova
        stderr: 'ignore',
    },
    use: {
        baseURL: ADRESA,
        locale: 'hr-HR',
        timezoneId: 'Europe/Zagreb',
        // Za test koji ne prođe ostaje snimka zaslona u izvještaju
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'racunalo', use: { ...devices['Desktop Chrome'] } },
    ],
});
