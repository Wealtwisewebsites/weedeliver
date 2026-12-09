// Which browser origins may call the API and open a socket. Shared by app.ts (CORS) and socket.ts.
const stripSlash = (s: string) => s.replace(/\/+$/, "");

const ALLOWED = [
  process.env.CLIENT_URL,
  "https://weedeliver-full.vercel.app",
  "https://weedeliver.online",
  "https://www.weedeliver.online",
  "http://localhost:5173",
  "http://localhost:3000",
]
  .filter((o): o is string => Boolean(o))
  .map((o) => stripSlash(o.trim()));

export function isAllowedOrigin(origin: string): boolean {
  const normalized = stripSlash(origin);
  return (
    ALLOWED.includes(normalized) ||
    // The custom domain and any of its subdomains
    /^https:\/\/([a-z0-9-]+\.)?weedeliver\.online$/.test(normalized) ||
    // This project's Vercel preview deployments
    /^https:\/\/weedeliver-full-[a-z0-9-]+\.vercel\.app$/.test(normalized) ||
    process.env.NODE_ENV !== "production"
  );
}
