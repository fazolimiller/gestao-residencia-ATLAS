// Servidor de desenvolvimento.
//   npm run dev            -> só neste computador (http://localhost:3000)
//   npm run dev -- --host  -> também na rede local (celular, outro computador), pelo IP desta máquina
// Os demais argumentos (ex.: -p 3001) seguem para o `next dev`.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { networkInterfaces } from "node:os";

const args = process.argv.slice(2);
const naRede = args.includes("--host");
const repassar = args.filter((a) => a !== "--host");
const iPorta = repassar.findIndex((a) => a === "-p" || a === "--port");
const porta = iPorta >= 0 ? repassar[iPorta + 1] : (process.env.PORT ?? "3000");

const env = { ...process.env };
if (naRede) {
  // Endereços IPv4 desta máquina na rede local (ignora o loopback).
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
  // Lidos pelo next.config.ts (allowedDevOrigins) e pelo login (trustedOrigins).
  env.ATLAS_IPS_REDE = ips.join(",");
  env.ATLAS_PORTA_DEV = porta;
  console.log("\nAtlas na rede local. Abra em outro aparelho da mesma rede:");
  for (const ip of ips) console.log(`  http://${ip}:${porta}`);
  console.log("Se não abrir, libere o Node.js no firewall do Windows (rede privada).\n");
}

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const filho = spawn(process.execPath, [next, "dev", "-H", naRede ? "0.0.0.0" : "localhost", ...repassar], {
  stdio: "inherit",
  env,
});
filho.on("exit", (codigo) => process.exit(codigo ?? 0));
