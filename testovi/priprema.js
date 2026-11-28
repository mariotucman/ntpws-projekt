import { execFileSync } from 'node:child_process';

// Izvršava se jednom prije svih testova: testna baza se puni ispočetka pa je početno stanje uvijek isto
export default () => {
    execFileSync('php', ['testovi/priprema-baze.php'], {
        env: { ...process.env, BAZA_NAZIV: 'mjestopis_test' },
        stdio: 'inherit',
    });
};
