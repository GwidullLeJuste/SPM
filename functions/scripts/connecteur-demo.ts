/**
 * Lance le connecteur Claude en local avec les données de démo.
 *   npx -y tsx scripts/connecteur-demo.ts [port] [A|B]
 * Puis : page de connexion, ou un client MCP sur http://localhost:<port>/mcp
 * (Claude Code : claude mcp add --transport http spm-demo http://localhost:<port>/mcp).
 */
import { appDemo } from "../src/connecteur/demo-serveur";

const port = Number(process.argv[2] ?? 8787);
const variante = process.argv[3] === "A" ? "A" : "B";
appDemo({ variante }).app.listen(port, () => {
  console.log(`Connecteur démo : http://localhost:${port}/mcp (comptes *@spm-demo.fr, mot de passe « demo »)`);
});
