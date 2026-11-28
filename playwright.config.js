import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './testovi',
    // Testovi dijele istu bazu pa se izvršavaju jedan po jedan
    workers: 1,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: 'http://localhost:8080',
        locale: 'hr-HR',
        timezoneId: 'Europe/Zagreb',
        // Za test koji ne prođe ostaje snimka zaslona u izvještaju
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'racunalo', use: { ...devices['Desktop Chrome'] } },
    ],
});
