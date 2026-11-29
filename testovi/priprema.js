import { execFileSync } from 'node:child_process';

// Puni testnu bazu ispočetka
export const napuniBazu = () => {
    execFileSync('php', ['testovi/priprema-baze.php'], {
        env: { ...process.env, BAZA_NAZIV: 'mjestopis_test' },
        stdio: 'inherit',
    });
};

// Izvršava se jednom prije svih testova.
export default napuniBazu;
