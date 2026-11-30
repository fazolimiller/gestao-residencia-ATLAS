import type { NextConfig } from "next";

const producao = process.env.NODE_ENV === "production";

/**
 * Política de conteúdo: só recursos do próprio site. 'unsafe-inline' é necessário para os
 * scripts e estilos que o Next.js injeta. Em desenvolvimento a política não é aplicada
 * (o recarregamento a quente usa eval).
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  // Fotos de perfil do Google (login com Google).
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const cabecalhosDeSeguranca = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(producao
    ? [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "Content-Security-Policy", value: csp },
      ]
    : []),
];

// IPs da rede local quando o dev roda com `npm run dev -- --host` (ver scripts/dev.mjs).
const ipsDaRede = (process.env.ATLAS_IPS_REDE ?? "").split(",").filter(Boolean);

const nextConfig: NextConfig = {
  // Em desenvolvimento, aceita o acesso pelo IP da rede local (celular, outro computador).
  allowedDevOrigins: ipsDaRede,
  // Permite compilar uma segunda cópia (testes e2e) sem atrapalhar o servidor de desenvolvimento.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Envio de arquivos do Científico pelas ações do servidor: 20 MB de arquivo + folga para o formulário.
  experimental: { serverActions: { bodySizeLimit: "22mb" } },
  async headers() {
    return [{ source: "/:path*", headers: cabecalhosDeSeguranca }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
