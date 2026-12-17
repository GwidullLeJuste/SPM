// Essai : Claude Haiku 5.5 lit des captures de mails de gestionnaires et remplit l'urgence.
// Usage (dans functions/, après npm ci) : node scripts/essai-haiku-urgence.mjs capture1.jpg capture2.jpg …
// Clé : variable ANTHROPIC_API_KEY. Les captures restent sur la machine : ne jamais les mettre dans le dépôt.
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const Urgence = z.object({
  bailleur: z.string().describe("Bailleur social (Erilia, CDC Habitat, Batigère, Côte d'Azur Habitat…), vide si inconnu"),
  residence: z.string().describe("Nom de la résidence"),
  rue: z.string().describe("N° et rue du logement ou de la résidence (pas l'adresse de l'agence du gestionnaire)"),
  batiment: z.string(),
  logement: z.string().describe("N° de logement, porte ou appartement"),
  etage: z.string(),
  codePostal: z.string(),
  ville: z.string(),
  partiesCommunes: z.boolean(),
  locataireNom: z.string().describe("Nom du locataire, ex. « M. Fortas »"),
  locataireTel: z.string().describe("Téléphone du locataire (jamais celui du gestionnaire)"),
  numerosBon: z.array(z.string()).describe("N° de BT ou RT cités"),
  objet: z.string().describe("La demande en une phrase courte"),
  gestionnaire: z.string().describe("Nom du gestionnaire qui écrit"),
});

const consignes = `Tu lis la capture d'écran d'un mail ou d'un SMS envoyé par le gestionnaire d'un bailleur social à une entreprise de dépannage (SPM).
Remplis les champs de l'intervention demandée. N'invente rien : laisse vide ce qui n'est pas écrit.
Le téléphone et l'adresse dans la signature du gestionnaire ne sont pas ceux du locataire.`;

const client = new Anthropic();
let total = { in: 0, out: 0 };
for (const f of process.argv.slice(2)) {
  const t0 = Date.now();
  const r = await client.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    thinking: { type: "disabled" },
    output_config: { effort: "low", format: zodOutputFormat(Urgence) },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(f).toString("base64") } },
        { type: "text", text: consignes },
      ],
    }],
  });
  if (r.stop_reason === "refusal") { console.log(f, "REFUS", r.stop_details); continue; }
  total.in += r.usage.input_tokens; total.out += r.usage.output_tokens;
  const cout = (r.usage.input_tokens * 0.10 + r.usage.output_tokens * 0.50) / 1e6;
  console.log(`===== ${f} (${Date.now() - t0} ms, ${r.usage.input_tokens} jetons entrée, ${r.usage.output_tokens} sortie, ${cout.toFixed(5)} $)`);
  console.log(JSON.stringify(r.parsed_output, null, 2));
}
console.log("TOTAL", total, (((total.in * 0.10) + (total.out * 0.50)) / 1e6).toFixed(5), "$");
