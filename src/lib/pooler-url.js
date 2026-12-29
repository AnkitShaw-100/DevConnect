// Supabase's pooler has two modes on the same host. Session mode (port 5432)
// gives each client a database connection of its own, 15 in total, so a few
// serverless copies of the site use them all up and every page fails with
// EMAXCONNSESSION. Transaction mode (6543) shares them between clients. The app
// always uses the shared one; migrations keep the session URL from .env.
export function runtimeDatabaseUrl(connectionString) {
  return connectionString.replace(/(\.pooler\.supabase\.com):5432(?=[/?]|$)/, "$1:6543");
}
