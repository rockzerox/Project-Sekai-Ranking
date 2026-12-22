// 同時執行單元測試與冒煙測試（建置已由 npm test 先做完）。任一失敗即回傳非零。
import { spawn } from 'node:child_process';

const npm = (script: string) => new Promise<number>(resolve => {
    const child = spawn(`npm run --silent ${script}`, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output: Buffer[] = [];
    child.stdout.on('data', d => output.push(d));
    child.stderr.on('data', d => output.push(d));
    child.on('close', code => {
        process.stdout.write(`\n── ${script} ──\n${Buffer.concat(output)}`);
        resolve(code ?? 1);
    });
});

Promise.all([npm('test:unit'), npm('test:smoke')]).then(codes => {
    process.exit(codes.some(code => code !== 0) ? 1 : 0);
});
