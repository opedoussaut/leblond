import { Encoder, Profile, type FileIdMesg, type SessionMesg, type SportMesg } from "@garmin/fitsdk";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Acceptance journeys for the two LEBLOND experiences on a real local stack:
 *  A — free climbing tracking (no plan, no assessment)
 *  B — guided training: assessment → Atlas → plan → calendar → player → follow-up → reassessment
 *  C — navigation, focus and history (desktop + mobile)
 *  D — authentication guard and cross-account isolation
 *  E — approved light visual identity, responsive layout, screenshots
 * Synthetic *@leblond.local identities only (reset by global-setup).
 */
test.skip(!process.env.E2E_BASE_URL, "E2E_BASE_URL not set — needs the local Supabase stack");
test.describe.configure({ mode: "serial" });

const PASSWORD = "ReasonablyStrongJourneyPassword123!";
const DESKTOP = { width: 1440, height: 900 };
let guidedSessionUrl = "";

function parisDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function mondayOf(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
}

/** Types a duration in the duration field, the way people write it ("1h30"). */
async function pickDuration(scope: Page | Locator, label: string, total: number) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(`${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`);
  await expect(field).toHaveJSProperty("validationMessage", "");
}

async function register(page: Page, name: string, email: string) {
  await page.goto("/login");
  await page.getByRole("tab", { name: "Créer un compte" }).click();
  await page.getByLabel("Prénom ou pseudo").fill(name);
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Commencer avec mon profil" }).click();
  await expect(page).toHaveURL(/\/home/);
}

async function signInWithPassword(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function chooseGym(page: Page, name: string) {
  const picker = page.getByRole("combobox", { name: "Choisir une salle dans l’annuaire" });
  const id = await picker.locator("option").filter({ hasText: name }).first().getAttribute("value");
  if (!id) throw new Error("Gym not in the directory: " + name);
  await picker.selectOption(id);
}

async function logGrade(page: Page, grade: string, results: Array<"Essai" | "Top" | "Flash">) {
  const addButton = page.getByRole("button", { name: /AJOUTER UN BLOC/ });
  if (await addButton.isVisible()) await addButton.click();
  await page.getByRole("button", { name: new RegExp(`^${grade}`, "i") }).first().click();
  const current = page.getByRole("region", { name: "Bloc en cours" });
  for (const r of results) {
    await current.getByRole("button", { name: r, exact: true }).click();
    await expect(page.getByText(/noté\./)).toBeVisible();
  }
}

/**
 * Runs the 7-step full assessment (évaluation complète) with two measured tests:
 * goal → availability → health → tests (readiness right before them) → self-ratings → priorities → programme.
 */
async function runProtocol(page: Page, hangSeconds: number, pullUps: number) {
  const next = () => page.getByRole("button", { name: /^Suivant/ }).click();
  await expect(page.getByRole("heading", { name: "Objectif", exact: true })).toBeVisible();
  await page.getByRole("group", { name: "Ce que tu veux travailler" }).getByText("Bloc", { exact: true }).click();
  await page.getByLabel(/Objectif \(ex\./).fill("Réussir un 7A en bloc");
  await page.getByLabel("Depuis combien de mois grimpes-tu régulièrement ?").fill("36");
  await next();
  await expect(page.getByRole("heading", { name: "Disponibilités" })).toBeFocused();
  await page.getByLabel("Séances de grimpe par semaine (salle ou dehors)").selectOption("2");
  await page.getByLabel(/Séances hors mur par semaine/).selectOption("0");
  await next();
  await expect(page.getByRole("heading", { name: "Santé" })).toBeVisible();
  await expect(page.getByText(/LEBLOND n’est pas un médecin/)).toBeVisible();
  await next();
  await expect(page.getByRole("heading", { name: "Tests (facultatifs)" })).toBeVisible();
  await page.getByRole("group", { name: "Fais-tu les tests aujourd’hui ?" }).getByText("Oui, je fais les tests").click();
  const readiness = page.getByRole("region", { name: "Juste avant les tests" });
  await readiness.getByRole("group", { name: /échauffement complet/ }).getByText("Oui", { exact: true }).click();
  await readiness.getByLabel("Lieu des tests").fill("Salle de test");
  const hang = page.locator("article").filter({ hasText: "Suspension 20 mm" });
  await hang.getByLabel(/Résultat/).fill(String(hangSeconds));
  await hang.getByLabel("Conditions du test").fill("Poutre 20 mm, 18 h");
  const pull = page.locator("article").filter({ hasText: "Tractions strictes" });
  await pull.getByLabel(/Résultat/).fill(String(pullUps));
  await pull.getByLabel("Conditions du test").fill("Barre fixe");
  await next();
  await expect(page.getByRole("slider", { name: "Technique" })).toBeVisible();
  await next();
  const results = page.getByRole("table", { name: "Détail des données et niveaux de preuve" });
  await expect(results.getByText("Mesuré").first()).toBeVisible();
  await expect(results.getByText("Déclaratif").first()).toBeVisible();
  await expect(results.getByText(`${hangSeconds} s`)).toBeVisible();
  await next();
  await expect(page.getByRole("heading", { name: "Programme proposé" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Ta semaine type" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("checkbox", { name: /Je comprends que ce programme/ }).check();
  await page.getByRole("button", { name: "Enregistrer mon évaluation et mon programme" }).click();
  await expect(page.getByRole("heading", { name: "Profil par niveau de preuve" })).toBeVisible();
}

test("A — free climber logs a session and sees it in Follow-up without any plan", async ({ page }) => {
  await register(page, "Free Climber", "free@leblond.local");
  await page.getByRole("link", { name: "Nouvelle séance", exact: true }).click();
  await expect(page).toHaveURL(/\/session\/new/);
  await chooseGym(page, "Demo Arkose");
  await expect(page.getByRole("heading", { name: "Demo Arkose" })).toBeVisible();
  await logGrade(page, "Rouge", ["Essai", "Top"]);
  await logGrade(page, "Bleu", ["Flash"]);
  await page.getByRole("button", { name: "Terminer la séance" }).click();
  await page.getByRole("button", { name: "Terminer la séance" }).last().click();
  await expect(page.getByText("SÉANCE TERMINÉE", { exact: true })).toBeVisible();
  const sessionUrl = page.url();

  await page.reload();
  await expect(page.getByText("SÉANCE TERMINÉE", { exact: true })).toBeVisible();

  await page.goto("/follow-up?tab=climbing");
  const climbing = page.getByRole("region", { name: "Grimpe", exact: true });
  await expect(climbing.getByText("Séances", { exact: true }).locator("..")).toContainText("1");
  await expect(climbing.getByText("Essais", { exact: true }).locator("..")).toContainText("3");
  await expect(climbing.getByText("Blocs réussis", { exact: true }).locator("..")).toContainText("2");
  await expect(page.getByText("Observé · carnet de grimpe")).toBeVisible();
  // The overview sums the section up and opens it.
  await page.goto("/follow-up");
  await expect(page.getByRole("link", { name: /Grimpe et voie/ }).last()).toHaveAttribute("href", "/follow-up?tab=climbing");
  // No plan or assessment was ever needed; training simply shows an empty, optional state.
  await page.goto("/follow-up?tab=training");
  await expect(page.getByText(/Pas encore de séance d’entraînement/)).toBeVisible();
  await page.goto("/session");
  await expect(page.locator(`a[href="${new URL(sessionUrl).pathname}"]`).first()).toBeVisible();
});

test("A2 — route climber logs lead / top-rope routes, kept separate from bouldering", async ({ page }) => {
  await register(page, "Route Climber", "routes@leblond.local");
  await page.goto("/session/new");
  await chooseGym(page, "Climb Up Aubervilliers");
  const choice = page.getByRole("region", { name: /Climb Up Aubervilliers · Que grimpes-tu/ });
  await choice.getByRole("button", { name: /^Voie/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Climb Up Aubervilliers" })).toBeVisible();
  await expect(page.getByText("Séance de voie")).toBeVisible();

  const log = page.getByRole("region", { name: /Choisis la cotation/ });
  await log.getByRole("button", { name: "6b", exact: true }).click();
  await log.getByLabel(/Nom ou repère/).fill("Le dièdre");
  await log.getByRole("button", { name: /^À vue/ }).click();
  await expect(log.getByRole("status")).toHaveText("6b · À vue noté.");
  await log.getByLabel(/Nom ou repère/).fill("");
  await log.getByRole("button", { name: "6a", exact: true }).click();
  await log.getByRole("button", { name: /^Enchaînée/ }).click();
  await expect(log.getByRole("status")).toHaveText("6a · Enchaînée noté.");
  await log.getByRole("button", { name: "6c", exact: true }).click();
  await log.getByRole("button", { name: "Moulinette" }).click();
  await log.getByRole("button", { name: "Ajouter une chute" }).click();
  await log.getByRole("button", { name: "Ajouter une chute" }).click();
  await log.getByRole("button", { name: /^Sortie avec repos/ }).click();
  await expect(log.getByRole("status")).toHaveText("6c · Sortie avec repos noté.");

  await page.reload();
  const list = page.getByRole("region", { name: /Voies de la séance/ });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await page.screenshot({ path: "test-results/visual/390_route_logger.png", fullPage: true });
  await expect(list.getByRole("listitem").filter({ hasText: "6c" })).toContainText("Moulinette · 2");

  // Onsight is impossible on a route already climbed here (accents/case ignored).
  await log.getByRole("button", { name: "6b", exact: true }).click();
  await log.getByLabel(/Nom ou repère/).fill("le diedre");
  await log.getByRole("button", { name: /^À vue/ }).click();
  await expect(log.getByRole("alert")).toContainText("déjà été grimpée");
  await expect(list.getByRole("listitem")).toHaveCount(3);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Terminer la séance" }).click();
  await expect(page.getByText("SÉANCE DE VOIE TERMINÉE")).toBeVisible();
  await expect(page.locator("dl div").filter({ hasText: "Plus haute enchaînée en tête" })).toContainText("6b");
  await expect(page.locator("dl div").filter({ hasText: "Plus haute à vue" })).toContainText("6b");

  await page.goto("/session");
  await expect(page.getByRole("link", { name: /Climb Up Aubervilliers/ })).toContainText("3 voies · 2 enchaînées");
  await page.goto("/follow-up?tab=climbing");
  await expect(page.getByRole("region", { name: "Voie · 30 derniers jours" })).toContainText("6b");
  // Bouldering statistics are untouched by the route session.
  await expect(page.getByRole("region", { name: "Grimpe", exact: true })).toContainText("Aucune séance de grimpe");
});

test("A3 — route project: create, log goes, auto-sent, and Patrick reads routes", async ({ page }) => {
  await signInWithPassword(page, "routes@leblond.local");
  await page.goto("/projects");
  await page.getByText("+ Nouveau projet de voie").click();
  const form = page.getByRole("form", { name: "Nouveau projet de voie" });
  const gymSelect = form.getByLabel("Salle");
  await gymSelect.selectOption(await gymSelect.locator("option").filter({ hasText: "Climb Up Aubervilliers" }).first().getAttribute("value") ?? "");
  await form.getByLabel("Nom ou repère de la voie").fill("Toit bleu");
  await form.getByLabel("Cotation").selectOption("7a");
  await form.getByRole("button", { name: "Créer le projet" }).click();
  await expect(page).toHaveURL(/\/projects\/routes\/[0-9a-f-]{36}$/);
  const projectUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: "Toit bleu" })).toBeVisible();

  await page.goto("/session/new");
  await chooseGym(page, "Climb Up Aubervilliers");
  await page.getByRole("region", { name: /Que grimpes-tu/ }).getByRole("button", { name: /^Voie/ }).click();
  const log = page.getByRole("region", { name: /Choisis la cotation/ });
  await log.getByRole("button", { name: /Toit bleu · 7a/ }).click();
  await expect(log.getByRole("button", { name: "7a", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(log.getByLabel(/Nom ou repère/)).toHaveValue("Toit bleu");
  await log.getByRole("button", { name: "Ajouter une chute" }).click();
  await log.getByRole("button", { name: "Ajouter une chute" }).click();
  await log.getByRole("button", { name: /^Sortie avec repos/ }).click();
  await expect(log.getByRole("status")).toHaveText("7a · Sortie avec repos noté.");
  await log.getByRole("button", { name: /^Enchaînée/ }).click();
  await expect(log.getByRole("status")).toHaveText("Projet enchaîné : Toit bleu !");
  await expect(log.getByRole("button", { name: /Toit bleu · 7a/ })).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Terminer la séance" }).click();
  await expect(page.getByText("SÉANCE DE VOIE TERMINÉE")).toBeVisible();

  await page.goto(projectUrl);
  await expect(page.getByText(/Projets de voie · Enchaîné/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Historique" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "DEMANDER À PATRICK POUR CE PROJET" }).click();
  await expect(page.getByText(/MOCK PATRICK — Route Climber: route project Toit bleu \(7a, SENT\) at Climb Up Aubervilliers — goes=2, falls=2\/0, sessions=1/))
    .toBeVisible({ timeout: 20_000 });

  await page.goto("/patrick?q=lastSession");
  await expect(page.getByText(/MOCK PATRICK — Route Climber: route session at Climb Up Aubervilliers — routes=2, clean=1, hardestLead=7a/))
    .toBeVisible({ timeout: 20_000 });
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /Toit bleu/ })).toContainText("Enchaîné");
});

test("A3b — outdoor projects: a route and a boulder at a crag, with grade, place, topo and details", async ({ page }) => {
  await signInWithPassword(page, "routes@leblond.local");
  await page.goto("/projects");

  // Route project at a new crag, typed in freely.
  await page.getByText("+ Nouveau projet de voie").click();
  const routeForm = page.getByRole("form", { name: "Nouveau projet de voie" });
  await routeForm.getByRole("button", { name: "En extérieur" }).click();
  await routeForm.getByLabel("Site", { exact: true }).selectOption({ label: "+ Nouveau site (saisie libre)" });
  await routeForm.getByLabel("Nom du site").fill("Falaise E2E Projets");
  await routeForm.getByLabel("Nom de la voie").fill("La Fissure E2E");
  await routeForm.getByLabel("Cotation (française)").selectOption("6b+");
  await routeForm.getByLabel(/^Secteur/).fill("Secteur Est");
  await routeForm.getByLabel("Inclinaison").selectOption("VERTICAL");
  await routeForm.getByLabel(/^Bêta/).fill("Repos au troisième point");
  await routeForm.getByLabel(/^Référence topo/).fill("Topo test, p. 12, n° 4");
  await routeForm.getByLabel(/^Lien topo/).fill("https://example.test/topo");
  await routeForm.getByRole("button", { name: "Créer le projet" }).click();
  await expect(page).toHaveURL(/\/projects\/routes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "La Fissure E2E" })).toBeVisible();
  await expect(page.getByText(/Falaise E2E Projets · Secteur Est/).first()).toBeVisible();
  await expect(page.getByText("Topo test, p. 12, n° 4").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /voir le topo/ })).toHaveAttribute("href", "https://example.test/topo");

  // Edit: sector and beta.
  await page.getByLabel(/^Secteur/).fill("Secteur Ouest");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  await expect(page.getByText(/Falaise E2E Projets · Secteur Ouest/).first()).toBeVisible();

  // Boulder project at the same crag (reused by name), Font grade kept as entered.
  await page.goto("/projects");
  await page.getByText("+ Nouveau projet de bloc en extérieur").click();
  const boulderForm = page.getByRole("form", { name: "Nouveau projet de bloc en extérieur" });
  await boulderForm.getByLabel("Site", { exact: true }).selectOption({ label: "+ Nouveau site (saisie libre)" });
  await boulderForm.getByLabel("Nom du site").fill("Blocs E2E Projets");
  await boulderForm.getByLabel("Nom du bloc").fill("Le Toit E2E");
  await boulderForm.getByLabel("Cotation (Font)").selectOption("7A");
  await boulderForm.getByLabel(/^Secteur/).fill("Pignon");
  await boulderForm.getByLabel(/^Référence topo/).fill("Topo blocs, n° 8");
  await boulderForm.getByRole("button", { name: "Créer le projet" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Le Toit E2E" })).toBeVisible();
  await expect(page.getByText(/Blocs E2E Projets · Pignon/).first()).toBeVisible();
  await page.getByLabel(/^Bêta/).fill("Jeté final");
  await page.getByRole("button", { name: "Enregistrer" }).last().click();
  await expect(page.getByText("Enregistré.").last()).toBeVisible();
  await expect(page.getByText(/Jeté final/).first()).toBeVisible();

  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /La Fissure E2E/ })).toContainText("Extérieur");
  await expect(page.getByRole("link", { name: /Le Toit E2E/ })).toContainText("7A");
});

test("A4 — past sessions: add after the fact, edit, Font ranges, route styles, delete", async ({ page }) => {
  test.setTimeout(180_000);
  await register(page, "Past Climber", "past@leblond.local");
  const yesterday = parisDate(new Date(Date.now() - 86_400_000));

  // Bouldering session added afterwards, at Arkose: native colour shown with its Font range.
  await page.goto("/session/new?where=past");
  await expect(page.getByRole("tab", { name: "Séance passée" })).toHaveAttribute("aria-selected", "true");
  await chooseGym(page, "Demo Arkose");
  const pastForm = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await pastForm.getByLabel("Date").fill(yesterday);
  await pastForm.getByLabel("Heure de début").fill("18:00");
  await pickDuration(pastForm, "Durée", 90);
  await pastForm.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/edit$/);
  const editUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: "Modifier la séance" })).toBeVisible();
  // An empty séance can move to another venue and discipline (a FIT import guesses them), and back.
  const place = page.getByRole("region", { name: "Lieu et discipline" });
  await expect(place).toContainText("Demo Arkose");
  for (const venue of ["Climbing District Sèvres-Lecourbe", "Demo Arkose"]) {
    await place.getByRole("button", { name: "Changer" }).click();
    await chooseGym(page, venue);
    await expect(place.getByText(venue).first()).toBeVisible();
    await place.getByRole("button", { name: "Enregistrer le lieu" }).click();
    await expect(place.getByRole("status")).toHaveText("Enregistré.");
  }
  await expect(place).toContainText("Bloc");
  await expect(page.getByText("≈ 6B–6B+").first()).toBeVisible();
  await logGrade(page, "Rouge", ["Essai", "Top"]);
  await logGrade(page, "Bleu", ["Flash"]);
  await page.getByRole("link", { name: /Terminer les modifications/ }).first().click();
  await expect(page.getByText("SÉANCE TERMINÉE", { exact: true })).toBeVisible();
  await expect(page.locator("dl").getByText("≈ 6B–6B+")).toBeVisible();

  // Edit date/time from the summary; the session keeps its attempts.
  await page.getByRole("link", { name: /Modifier/ }).click();
  await expect(page).toHaveURL(editUrl);
  // Once climbs are logged the venue is locked (they belong to it).
  await expect(page.getByRole("region", { name: "Lieu et discipline" })).toContainText("retire-les d’abord");
  await expect(page.getByRole("region", { name: "Lieu et discipline" }).getByRole("button", { name: "Changer" })).toHaveCount(0);
  const when = page.getByRole("form", { name: "Date, heure et durée" });
  await when.getByLabel("Heure de début").fill("10:15");
  await when.getByRole("button", { name: "Enregistrer" }).click();
  await expect(when.getByRole("status")).toHaveText("Enregistré.");
  await page.reload();
  await expect(when.getByLabel("Heure de début")).toHaveValue("10:15");
  await page.goto("/follow-up?tab=climbing");
  const climbing = page.getByRole("region", { name: "Grimpe", exact: true });
  await expect(climbing.getByText("Séances", { exact: true }).locator("..")).toContainText("1");
  await expect(climbing.getByText("Essais", { exact: true }).locator("..")).toContainText("3");

  // Route session afterwards at a colour-graded route gym: colour + French equivalent + style.
  await page.goto("/session/new?where=past");
  await chooseGym(page, "Climbing District Sèvres-Lecourbe");
  const routeForm = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await routeForm.getByLabel("Date").fill(yesterday);
  await routeForm.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/edit$/);
  // Climbing District grades its routes in French grades (not colours): no colour picker.
  const log = page.getByRole("region", { name: /Choisis la cotation/ });
  await expect(log.getByText("Couleur de la salle")).toHaveCount(0);
  await log.getByRole("button", { name: "6a", exact: true }).click();
  await log.getByRole("button", { name: "Enrouleur" }).click();
  await log.getByRole("button", { name: /^Enchaînée/ }).click();
  await expect(log.getByRole("status")).toHaveText("6a · Enchaînée noté.");
  await log.getByRole("button", { name: "6c", exact: true }).click();
  await log.getByRole("button", { name: "Moulinette" }).click();
  await log.getByRole("button", { name: /^Non sortie/ }).click();
  await expect(log.getByRole("status")).toHaveText("6c · Non sortie noté.");
  const list = page.getByRole("region", { name: /Voies de la séance/ });
  await expect(list.getByRole("listitem").filter({ hasText: "Enrouleur" })).toContainText("6a");
  await expect(list.getByRole("listitem").filter({ hasText: "Moulinette" })).toContainText("6c");

  // Every detail of a route can be completed afterwards, on its own page.
  await list.getByRole("listitem").filter({ hasText: "Moulinette" }).getByRole("link", { name: /Détails/ }).click();
  await expect(page).toHaveURL(/\/route\/[0-9a-f-]{36}$/);
  const ascent = page.getByRole("form", { name: "Modifier la voie" });
  await ascent.getByLabel("Nom de la voie").fill("Le dièdre gris");
  await ascent.getByLabel("Secteur").fill("Mur du fond");
  await ascent.getByLabel("Commentaire").fill("Sortie à revoir");
  await ascent.getByRole("button", { name: "Enregistrer" }).click();
  await expect(ascent.getByText("Enregistré.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("form", { name: "Modifier la voie" }).getByLabel("Nom de la voie")).toHaveValue("Le dièdre gris");
  await expect(page.getByRole("form", { name: "Modifier la voie" }).getByLabel("Secteur")).toHaveValue("Mur du fond");

  // Delete the bouldering session.
  await page.goto(editUrl);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Supprimer la séance" }).click();
  await expect(page).toHaveURL(/\/session$/);
  await expect(page.getByRole("link", { name: /Demo Arkose/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Sèvres-Lecourbe/ })).toBeVisible();
});

test("A5 — real gym scales and an alphabetical gym directory", async ({ page }) => {
  await signInWithPassword(page, "past@leblond.local");
  await page.goto("/session/new?where=past");
  const picker = page.getByRole("combobox", { name: "Choisir une salle dans l’annuaire" });
  const names = (await picker.locator("option").allTextContents()).slice(1).map((n) => n.replace(/^[★✓ ]+/, "").split(" · ")[0]);
  const sorted = [...names].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base", ignorePunctuation: true }));
  expect(names).toEqual(sorted);

  const yesterday = parisDate(new Date(Date.now() - 86_400_000));
  for (const [gym, grade, range] of [["Block'Out Paris", "B5", "≈ 6A+"], ["Vertical'Art Rungis", "Bleu", "≈ 6A–6B"]] as const) {
    await page.goto("/session/new?where=past");
    await chooseGym(page, gym);
    const form = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
    await form.getByLabel("Date").fill(yesterday);
    await form.getByRole("button", { name: /Créer la séance/ }).click();
    await expect(page).toHaveURL(/\/edit$/);
    await expect(page.getByRole("button", { name: new RegExp("^" + grade) })).toContainText(range);
  }
  // Climb Up: its own seven colours, white above red, with the first estimate Progrès uses.
  await page.goto("/session/new?where=past");
  await chooseGym(page, "Climb Up Aubervilliers");
  const form = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await form.getByLabel("Date").fill(yesterday);
  await form.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await expect(page.getByRole("button", { name: /^Violet/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Blanc/ })).toContainText("≈ 6C+–7A");
});

/** A minimal watch activity: one session summary starting at `start`, `minutes` long. */
function fitActivity(start: Date, minutes: number): Buffer {
  const enc = new Encoder();
  enc.onMesg(Profile.MesgNum.FILE_ID, { type: "activity", manufacturer: "development", product: 1, serialNumber: 5151, timeCreated: start } as FileIdMesg);
  enc.onMesg(Profile.MesgNum.SESSION, {
    timestamp: new Date(start.getTime() + minutes * 60_000), startTime: start, totalElapsedTime: minutes * 60, avgHeartRate: 128, maxHeartRate: 162,
  } as SessionMesg);
  return Buffer.from(enc.close());
}

test("A4b — FIT file on a climbing séance: at creation, removed, attached again", async ({ page }) => {
  test.setTimeout(120_000);
  await signInWithPassword(page, "past@leblond.local");
  const start = new Date(Date.now() - 30 * 3_600_000);
  start.setUTCSeconds(0, 0);
  const file = { name: "bloc.fit", mimeType: "application/octet-stream", buffer: fitActivity(start, 75) };

  // Creation: the file fills in the date, start time and duration.
  await page.goto("/session/new?where=past");
  await chooseGym(page, "Demo Arkose");
  const form = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await form.getByTestId("fit-file-input").setInputFiles(file);
  await expect(form.getByText(/Horaires repris du fichier/)).toBeVisible();
  await expect(form.getByLabel("Date")).toHaveValue(parisDate(start));
  await form.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/edit$/);
  const watch = page.getByTestId("session-fit-attach").locator("..");
  await expect(page.getByText("Fichier FIT importé")).toBeVisible();
  await expect(page.getByText("Horaires repris de la montre")).toBeVisible();
  await expect(page.getByText("Remplacer le fichier FIT")).toBeVisible();

  // Removed: the séance keeps its times; the file can be attached again from the edit page.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retirer le fichier FIT" }).click();
  await expect(page.getByText("Joindre un fichier FIT")).toBeVisible();
  await expect(page.getByText("Fichier FIT importé")).toHaveCount(0);
  await page.getByTestId("fit-file-input").setInputFiles(file);
  await expect(page.getByText(/Fichier FIT joint\./)).toBeVisible();
  await expect(watch.getByText("Fichier FIT importé")).toBeVisible();
});

/** A watch activity of a given sport (FIT strings, as Garmin's SDK names them), optionally named. Made-up values only. */
function fitSportActivity(start: Date, minutes: number, serial: number, sport: string | null, subSport: string | null, name?: string): Buffer {
  const enc = new Encoder();
  enc.onMesg(Profile.MesgNum.FILE_ID, { type: "activity", manufacturer: "development", product: 1, serialNumber: serial, timeCreated: start } as FileIdMesg);
  if (name && sport) enc.onMesg(Profile.MesgNum.SPORT, { sport, subSport: subSport ?? "generic", name } as SportMesg);
  enc.onMesg(Profile.MesgNum.SESSION, {
    timestamp: new Date(start.getTime() + minutes * 60_000), startTime: start, totalElapsedTime: minutes * 60, avgHeartRate: 128, maxHeartRate: 162,
    ...(sport ? { sport } : {}), ...(subSport ? { subSport } : {}),
  } as SessionMesg);
  return Buffer.from(enc.close());
}

test("A4c — one-step FIT import: climbing and training recognised, corrected, asked", async ({ page }) => {
  test.setTimeout(180_000);
  await register(page, "Watch", "watch@leblond.local");
  const hoursAgo = (h: number) => { const d = new Date(Date.now() - h * 3_600_000); d.setUTCSeconds(0, 0); return d; };
  const fit = (name: string, buffer: Buffer) => ({ name, mimeType: "application/octet-stream", buffer });
  const importFile = async (file: ReturnType<typeof fit>) => {
    await page.goto("/session");
    await page.getByTestId("fit-import-input").setInputFiles(file);
  };

  // 1. Bouldering, but no venue known yet: the past-séance form opens with the file attached, to pick the gym.
  const first = hoursAgo(72);
  await importFile(fit("bloc-1.fit", fitSportActivity(first, 80, 7101, "rockClimbing", "bouldering")));
  await expect(page).toHaveURL(/\/session\/new\?where=past&fit=[0-9a-f-]{36}$/);
  await expect(page.getByTestId("past-session-from-fit")).toBeVisible();
  await chooseGym(page, "Demo Arkose");
  const form = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await expect(form.getByLabel("Date")).toHaveValue(parisDate(first));
  await form.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}\/edit$/);
  await expect(page.getByText("Fichier FIT importé")).toBeVisible();

  // 2. Another bouldering file: filed at once, at the venue of the latest boulder séance.
  await importFile(fit("bloc-2.fit", fitSportActivity(hoursAgo(48), 95, 7102, "rockClimbing", "bouldering")));
  await expect(page).toHaveURL(/\/session\/[0-9a-f-]{36}$/);
  const notice = page.getByTestId("fit-import-notice");
  await expect(notice).toContainText("Reconnu comme : bloc en salle");
  await expect(notice).toContainText("d’après le sport enregistré par la montre");
  await expect(notice).toContainText("Lieu repris de ta dernière séance du même type.");
  await expect(page.getByRole("heading", { name: "Demo Arkose" })).toBeVisible();
  await expect(page.getByText("Fichier FIT importé")).toBeVisible();

  // 3. Not right: it was training. The empty séance becomes a training séance with the watch's data.
  await notice.getByRole("button", { name: "Entraînement" }).click();
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("fit-import-notice")).toContainText("Reconnu comme : entraînement — selon ton choix");
  const watch = page.getByTestId("training-watch");
  await expect(watch).toContainText("128 bpm");
  await expect(watch).toContainText("1h35");

  // 4. A strength file named "Renfo": straight to a training séance titled after it.
  await importFile(fit("renfo.fit", fitSportActivity(hoursAgo(26), 45, 7103, "training", "strengthTraining", "Renfo")));
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Renfo" })).toBeVisible();
  await expect(page.getByTestId("fit-import-notice")).toContainText("Reconnu comme : entraînement — renforcement");
  // The file can be taken off; the séance stays.
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("training-watch").getByRole("button", { name: "Retirer le fichier FIT" }).click();
  await expect(page.getByTestId("training-watch")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Renfo" })).toBeVisible();

  // 5. A generic hour with no name: the climber is asked, once.
  const generic = fit("activite.fit", fitSportActivity(hoursAgo(5), 60, 7104, null, null));
  await importFile(generic);
  const ask = page.getByTestId("fit-import");
  await expect(ask.getByText("Grimpe ou entraînement ?")).toBeVisible();
  await ask.getByRole("button", { name: "Entraînement" }).click();
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Séance d’entraînement" })).toBeVisible();

  // 6. The same file again is not imported twice.
  await importFile(generic);
  await expect(page.getByTestId("fit-import").getByText("Ce fichier est déjà dans ton journal.")).toBeVisible();

  // The journal lists them all.
  await page.goto("/session");
  await expect(page.getByRole("link", { name: /Renfo/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Séance d’entraînement/ }).first()).toBeVisible();
});

test("A6 — faster logging: session name, several problems/routes, tries, comments, projects, colours", async ({ page }) => {
  test.setTimeout(180_000);
  await signInWithPassword(page, "past@leblond.local");
  const yesterday = parisDate(new Date(Date.now() - 86_400_000));

  // Named past bouldering session.
  await page.goto("/session/new?where=past");
  await chooseGym(page, "Demo Arkose");
  const form = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await form.getByLabel("Date").fill(yesterday);
  await form.getByLabel("Nom de la séance (facultatif)").fill("Sortie avec Thomas");
  await form.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/edit$/);

  // 3 red problems in 2 tries each, with a comment, in one tap.
  await page.getByRole("button", { name: /Saisie rapide/ }).click();
  const quick = page.getByRole("region", { name: /Saisie rapide/ });
  await quick.getByRole("button", { name: /^Rouge/ }).click();
  await quick.getByRole("button", { name: "Nombre de blocs +" }).click();
  await quick.getByRole("button", { name: "Nombre de blocs +" }).click();
  await quick.getByRole("button", { name: "Essais +" }).click();
  await quick.getByLabel("Commentaire (facultatif)").fill("arête gauche");
  await expect(quick.getByRole("button", { name: /^Flash/ })).toBeDisabled();
  await quick.getByRole("button", { name: /^Top/ }).click();
  await expect(quick.getByRole("status")).toHaveText("3 bloc(s) Rouge noté(s).");
  // A black project after 4 tries; the flash button is orange.
  await quick.getByRole("button", { name: /^Noir/ }).click();
  await expect(quick.getByRole("button", { name: /^Flash/ })).toHaveCSS("background-color", "rgb(249, 115, 22)");
  await expect(quick.getByRole("button", { name: /^Top/ })).toHaveCSS("background-color", "rgb(37, 99, 235)");
  for (let i = 0; i < 3; i++) await quick.getByRole("button", { name: "Essais +" }).click();
  await quick.getByRole("button", { name: /^Projet/ }).click();
  await expect(quick.getByRole("status")).toHaveText("1 bloc(s) Noir noté(s).");

  await page.getByRole("link", { name: /Terminer les modifications/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Sortie avec Thomas" })).toBeVisible();
  await expect(page.getByText("“arête gauche”")).toHaveCount(3);
  await expect(page.getByText("4 essai(s)", { exact: true })).toBeVisible();
  await expect(page.getByText("2 essai(s)", { exact: true })).toHaveCount(3);
  await page.goto("/projects");
  await expect(page.getByRole("link").filter({ hasText: "Noir" }).first()).toBeVisible();
  await page.goto("/session");
  await expect(page.getByRole("link", { name: /Sortie avec Thomas · Demo Arkose/ })).toBeVisible();

  // Routes: two 6b redpoints in 3 tries with a comment, then a project.
  await page.goto("/session/new?where=past");
  await chooseGym(page, "Climb Up Aubervilliers");
  const rform = page.getByRole("form", { name: "Ajouter une séance déjà faite" });
  await rform.getByLabel("Date").fill(yesterday);
  await rform.getByRole("button", { name: "Voie", exact: true }).click();
  await rform.getByRole("button", { name: /Créer la séance/ }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const log = page.getByRole("region", { name: /Choisis la cotation/ });
  await log.getByRole("button", { name: "6b", exact: true }).click();
  await log.getByRole("button", { name: "Nombre de voies +" }).click();
  await log.getByRole("button", { name: "Essais +" }).click();
  await log.getByRole("button", { name: "Essais +" }).click();
  await log.getByLabel("Commentaire (facultatif)").fill("dalle du haut");
  await expect(log.getByRole("button", { name: /^À vue/ })).toBeDisabled();
  await log.getByRole("button", { name: /^Enchaînée/ }).click();
  await expect(log.getByRole("status")).toHaveText("2 voie(s) 6b notée(s).");
  const list = page.getByRole("region", { name: /Voies de la séance/ });
  await expect(list.getByRole("listitem").filter({ hasText: "dalle du haut" })).toHaveCount(2);
  await expect(list.getByRole("listitem").first()).toContainText("3 essais");
  await log.getByRole("button", { name: "7a", exact: true }).click();
  await log.getByLabel(/Nom ou repère/).fill("Le toit");
  await log.getByRole("button", { name: /^Projet/ }).click();
  await expect(log.getByRole("status")).toHaveText("Projet créé : Le toit.");
  await expect(log.getByRole("button", { name: /Le toit · 7a/ })).toBeVisible();
});

test("A7 — training: record a strength session after the fact, edit it, delete it", async ({ page }) => {
  await signInWithPassword(page, "past@leblond.local");
  const yesterday = parisDate(new Date(Date.now() - 86_400_000));
  // The old address lands in the journal, filtered to training.
  await page.goto("/train/sessions");
  await expect(page).toHaveURL(/\/session\?type=training$/);
  await page.getByRole("link", { name: /Ajouter une séance déjà faite/ }).click();
  await expect(page).toHaveURL(/\/session\/new\?kind=train/);
  const form = page.getByRole("form", { name: "Enregistrer une séance déjà faite" });
  await expect(form.getByLabel("Type de séance")).toHaveValue("strength-conditioning");
  await form.getByLabel("Titre (facultatif)").fill("Renforcement");
  await form.getByLabel("Date").fill(yesterday);
  await pickDuration(form, "Temps total", 75);
  await form.getByLabel(/Effort perçu/).fill("7");
  await form.getByLabel(/Description/).fill("3×8 tractions lestées +5 kg, gainage 3×30 s");
  await form.getByRole("button", { name: "Enregistrer la séance" }).click();
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Renforcement" })).toBeVisible();
  await expect(page.getByText("1h15")).toBeVisible();
  await expect(page.getByText("3×8 tractions lestées +5 kg, gainage 3×30 s")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);

  // Edit: longer, with pain reported.
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  const edit = page.getByRole("form", { name: "Modifier la séance" });
  await pickDuration(edit, "Temps total", 90);
  await edit.getByLabel(/Douleur/).fill("5");
  await edit.getByLabel(/Description/).fill("Tractions + gainage. Point de tension épaule gauche.");
  await edit.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(page.getByText("1h30")).toBeVisible();
  await expect(page.getByText(/Douleur signalée : 5\/10/)).toBeVisible();
  await page.goto("/follow-up/training");
  await expect(page.getByRole("link", { name: /Renforcement/ })).toContainText("90 min");

  // Export: a CSV with the session, and the PNG / PDF buttons.
  await page.getByRole("link", { name: /Renforcement/ }).click();
  const exportBox = page.getByRole("region", { name: "Exporter la séance" });
  await expect(exportBox.getByRole("button", { name: "Image (PNG)" })).toBeVisible();
  await expect(exportBox.getByRole("button", { name: "PDF" })).toBeVisible();
  const [csv] = await Promise.all([page.waitForEvent("download"), exportBox.getByRole("button", { name: "Tableur (CSV)" }).click()]);
  expect(csv.suggestedFilename()).toMatch(/^leblond-\d{4}-\d{2}-\d{2}-.+\.csv$/);
  const [png] = await Promise.all([page.waitForEvent("download"), exportBox.getByRole("button", { name: "Image (PNG)" }).click()]);
  expect(png.suggestedFilename()).toMatch(/\.png$/);

  // Delete.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(page).toHaveURL(/\/session\?type=training$/);
  await expect(page.getByRole("link", { name: /Renforcement/ })).toHaveCount(0);
});

test("B — guided climber: assess, plan, schedule, execute, review, reassess", async ({ page }) => {
  // Nothing can be heard in CI: record the pitch of every tone the timers start.
  await page.addInitScript(() => {
    const w = window as unknown as { __lbTones: number[] };
    w.__lbTones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      w.__lbTones.push(this.frequency.value);
      return start.call(this, when);
    };
  });
  test.setTimeout(240_000);
  await page.setViewportSize(DESKTOP);
  await register(page, "Guided Climber", "guided@leblond.local");

  // Without a programme, Aujourd’hui invites to follow one.
  await page.getByRole("link", { name: /Voir les programmes/ }).click();
  await expect(page).toHaveURL(/\/programmes$/);
  await page.getByRole("link", { name: /Faire mon évaluation complète/ }).first().click();
  await expect(page).toHaveURL(/\/train\/assess/);
  await runProtocol(page, 25, 8);
  await expect(page.getByRole("region", { name: "Profil par niveau de preuve" }).getByText("25 s")).toBeVisible();

  // The full assessment created the programme: Programmes shows it, and step 03 is done.
  await page.goto("/programmes");
  const programme = page.getByRole("region", { name: "Programme en cours" });
  await expect(programme.getByText("Semaine 1 sur 8")).toBeVisible();
  await expect(programme.getByText("Prochaine évaluation complète")).toBeVisible();
  await page.goto("/programmes?tab=guide");
  await expect(page.getByRole("heading", { name: "Évaluation complète, programme, séances : comment ça s’articule" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Choisir mon programme \(fait\)/ })).toBeVisible();
  // Aujourd’hui no longer invites to follow a programme.
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /Voir les programmes/ })).toHaveCount(0);

  // Daily readiness (forme du jour): adapts today's session only. It lives on Aujourd’hui.
  await page.goto("/home");
  await page.getByRole("region", { name: "Ta journée" }).getByRole("link", { name: /Forme du jour/ }).click();
  await expect(page).toHaveURL(/\/train\/today$/);
  await page.getByRole("group", { name: "Ta nuit" }).getByText("Mauvaise").click();
  await page.getByRole("group", { name: "Ta fatigue" }).getByText("Très fatigué").click();
  await page.getByRole("button", { name: "Voir ma séance du jour" }).click();
  const day = page.getByRole("region", { name: "Ta séance idéale aujourd’hui" });
  await expect(day.getByText("De la mobilité douce à la place")).toBeVisible();
  await expect(day.getByText(/Très fatigué : récupérer/)).toBeVisible();
  // Three choices for the suggested séance: start now, keep it for later today, or plan it.
  await expect(day.getByRole("button", { name: /Démarrer maintenant/ })).toBeVisible();
  await day.getByRole("button", { name: "Planifier" }).click();
  await expect(day.getByLabel("Heure (facultatif)")).toBeVisible();
  await day.getByRole("button", { name: "Garder pour aujourd’hui" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("region", { name: "Ta journée" }).getByRole("link", { name: /Mobilité et gainage doux/ })).toBeVisible();
  await page.goto("/train/today");
  await expect(page.getByText(/Forme du jour déjà notée/)).toBeVisible();
  await page.goto("/home");
  // Filled check-in: the self-reported form, the answers, today's session and a way to edit.
  const form = page.getByRole("region", { name: "Forme du jour" });
  await expect(form.getByRole("img", { name: /Forme déclarée : Repos conseillé, 1 segment/ })).toBeVisible();
  await expect(form.getByText("Auto-évaluation")).toBeVisible();
  await expect(form.getByText("Mauvaise")).toBeVisible();
  await expect(form.getByText("De la mobilité douce à la place")).toBeVisible();
  await expect(form.getByRole("link", { name: "Modifier ma forme du jour" })).toHaveAttribute("href", "/train/today");
  // Only saving the form, without opening the session: back to Aujourd’hui, where the badge shows the new form.
  await form.getByRole("link", { name: "Modifier ma forme du jour" }).click();
  await page.getByRole("button", { name: "Noter à nouveau ma forme du jour" }).click();
  await page.getByRole("group", { name: "Ta nuit" }).getByText("Bonne").click();
  await page.getByRole("group", { name: "Ta fatigue" }).getByText("En forme").click();
  await page.getByRole("button", { name: "Valider ma forme" }).click();
  await expect(page).toHaveURL(/\/home$/);
  const saved = page.getByRole("region", { name: "Forme du jour" });
  await expect(saved.getByText("Bonne")).toBeVisible();
  await expect(saved.getByRole("img", { name: /Forme déclarée : Repos conseillé/ })).toHaveCount(0);

  // Recommended Atlas method → add to a plan → schedule this week.
  await page.goto("/atlas/max-hangs");
  await expect(page.getByRole("heading", { name: "Séance type et charge de départ" })).toBeVisible();
  await page.getByRole("link", { name: /Ajouter à un programme/ }).click();
  await expect(page).toHaveURL(/\/programmes\?tab=editor&add=max-hangs/);
  await expect(page.getByText(/Méthode ajoutée au programme/)).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Enregistré en privé")).toBeVisible();
  const monday = mondayOf(parisDate());
  await page.getByLabel("Semaine du").fill(monday);
  await page.getByRole("button", { name: "Planifier cette semaine" }).click();
  await expect(page.getByText(/séance\(s\) ajoutée\(s\) au calendrier/)).toBeVisible();

  // Open the scheduled session from the calendar.
  await page.goto("/calendar?month=" + monday.slice(0, 7));
  await page.getByRole("button", { name: monday, exact: true }).click();
  await page.getByRole("region", { name: monday }).getByRole("link", { name: /Max hangs/ }).click();
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}$/);
  guidedSessionUrl = page.url();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Max hangs");
  await expect(page.getByRole("heading", { name: "Suspensions lourdes" })).toBeVisible();

  // Start → record sets across exercises → pause/resume → refresh → finish.
  await page.getByRole("button", { name: /Démarrer la séance/ }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  // Fullscreen denial must still give a focused viewport, with real wake-lock status.
  await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="Plein écran"]');
    const root = button?.closest('section')?.parentElement?.parentElement;
    if (!root) throw new Error("Missing session player root");
    Object.defineProperty(root, "requestFullscreen", { configurable: true, value: () => Promise.reject(new Error("Fullscreen denied")) });
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: {
      request: async () => {
        const sentinel = Object.assign(new EventTarget(), {
          released: false,
          release: async () => {
            sentinel.released = true;
            sentinel.dispatchEvent(new Event("release"));
            document.documentElement.dataset.focusWakeReleased = "true";
          },
        });
        return sentinel;
      },
    } });
  });
  await page.getByRole("button", { name: "Plein écran", exact: true }).click();
  const focus = page.getByRole("dialog", { name: "Mode focus" });
  await expect(focus).toBeVisible();
  await expect(focus.getByText("Écran maintenu allumé")).toBeVisible();
  await expect(focus.getByRole("navigation", { name: "Exercices" })).toHaveCount(0);
  await expect(focus.getByRole("timer")).toBeVisible();
  await focus.getByRole("button", { name: /Valider la série/ }).click(); // warm-up, 10 min
  await expect(focus.getByText("Enregistré")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(focus).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Exercices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plein écran", exact: true })).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-focus-wake-released", "true");
  await expect(page.getByRole("listitem").filter({ hasText: "Série 1" })).toBeVisible();
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, "wakeLock");
    const root = document.querySelector('button[aria-label="Plein écran"]')?.closest('section')?.parentElement?.parentElement;
    if (root) Reflect.deleteProperty(root, "requestFullscreen");
    delete document.documentElement.dataset.focusWakeReleased;
  });
  await page.getByRole("button", { name: /Exercice suivant/ }).click();
  await expect(page.getByRole("heading", { name: "Échauffement des doigts" })).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: /Valider la série/ }).click();
    await expect(page.getByRole("listitem").filter({ hasText: `Série ${i + 1}` })).toBeVisible();
  }
  await page.getByRole("button", { name: /Exercice suivant/ }).click();
  await expect(page.getByRole("heading", { name: "Suspensions lourdes" })).toBeVisible();
  // Hands on the hangboard, eyes off the phone: 3, 2, 1, a beep to start, a beep at the end.
  const hangTimer = page.getByRole("region", { name: "Chrono de l’exercice" }).last();
  // This method defaults to its full prescribed set count; reduce it so this
  // audio check exercises exactly one 10-second effort after a three-second prep.
  await hangTimer.getByLabel("Préparation (s)").fill("3");
  await hangTimer.getByLabel("Séries à faire").fill("1");
  await hangTimer.getByLabel("Repos (s)").fill("0");
  await page.evaluate(() => { (window as unknown as { __lbTones: number[] }).__lbTones = []; });
  await hangTimer.getByRole("button", { name: "Lancer le chrono · 10 s" }).click();
  await expect(hangTimer.getByText("Prêt…")).toBeVisible();
  await expect(hangTimer.getByText("Tiens !")).toBeVisible({ timeout: 5_000 });
  await page.screenshot({ path: "test-results/visual/hang-timer.png" });
  // Scheduled on the audio clock: 3 pips, go, 3 pips before the end, then the 3-note end (the 440 Hz one is the silent unlock).
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lbTones: number[] }).__lbTones.filter((hz) => hz !== 440)))
    .toEqual([880, 880, 880, 1320, 880, 880, 880, 1320, 1320, 1760]);
  await hangTimer.getByRole("button", { name: /Arrêter le chrono/ }).click();
  await expect(hangTimer.getByRole("button", { name: /Lancer le chrono/ })).toBeVisible();
  await page.getByLabel(/Charge/).fill("5");
  await page.evaluate(() => { (window as unknown as { __lbTones: number[] }).__lbTones = []; });
  await page.getByRole("button", { name: /Valider la série/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Série 1" })).toContainText("+5 kg");
  // The 3-minute rest ends with 3 pips and a beep, scheduled as it starts.
  await expect(page.getByRole("status").filter({ hasText: "Repos" })).toContainText(/2:5\d|3:00/);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lbTones: number[] }).__lbTones.filter((hz) => hz !== 440)))
    .toEqual([880, 880, 880, 1320]);
  await page.getByRole("button", { name: /Valider la série/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Série 2" })).toBeVisible();
  await page.getByRole("button", { name: /Pause/ }).click();
  await expect(page.getByRole("region", { name: "Lecteur de séance" }).getByText("En pause")).toBeVisible();
  await page.getByRole("button", { name: /Reprendre/ }).click();
  await expect(page.getByText("Temps actif")).toBeVisible();
  await page.waitForTimeout(500);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Suspensions lourdes" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Série 2" })).toContainText("+5 kg");

  await page.getByRole("button", { name: "Terminer la séance", exact: true }).last().click();
  const finish = page.getByRole("form", { name: "Terminer la séance" });
  await finish.getByRole("button", { name: "7", exact: true }).click();
  await finish.getByLabel(/Notes et difficultés/).fill("Bonne séance, doigts frais.");
  await finish.getByRole("button", { name: "Enregistrer et terminer" }).click();
  await expect(page.getByRole("heading", { name: "Résumé de la séance" })).toBeVisible();

  await page.reload();
  const table = page.getByRole("table", { name: "Prévu / réalisé" });
  await expect(table.getByRole("row").filter({ hasText: "Suspensions lourdes" })).toContainText("+5 kg");
  await expect(table.getByRole("row").filter({ hasText: "Suspensions lourdes" })).toContainText("Adapté");
  await expect(table.getByRole("row").filter({ hasText: "Retour au calme" })).toContainText("Passé");
  await expect(page.getByText("7 / 10")).toBeVisible();

  // Follow-up shows the executed training.
  await page.goto("/follow-up/training");
  await expect(page.getByRole("link", { name: /Max hangs/ }).filter({ hasText: "Terminée" })).toBeVisible();
  await page.goto("/follow-up?tab=training");
  await expect(page.getByRole("region", { name: "Entraînement", exact: true })).toContainText("min");

  // Controlled reassessment: improved hang → compared with the baseline.
  await page.goto("/training-assessment");
  await page.getByRole("button", { name: /Nouvelle évaluation complète \(réévaluation\)/ }).click();
  await runProtocol(page, 31, 9);
  await expect(page.getByText(/\+6 vs initial/)).toBeVisible();
  await expect(page.getByText(/\+1 vs initial/)).toBeVisible();

  // Repeated assessments read as a trend, one chart per test, never one score.
  await expect(page.getByRole("heading", { name: "Mon niveau actuel" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "L’évolution de ma forme" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Suspension 20 mm au poids du corps" })).toBeVisible();
  await expect(page.getByText("+6 s depuis le premier résultat · en progrès")).toBeVisible();

  // Reset sits in a fold, asks twice, keeps nothing and leaves the journal alone.
  await page.getByText("Repartir de zéro", { exact: true }).click();
  await page.getByRole("button", { name: "Réinitialiser mes évaluations" }).click();
  await page.getByRole("button", { name: "Les garder" }).click();
  await expect(page.getByRole("heading", { name: "L’évolution de ma forme" })).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser mes évaluations" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Supprimer 2 évaluation(s)" })).toBeVisible();
  await page.getByRole("button", { name: "Oui, tout effacer" }).click();
  await expect(page.getByText("Tes évaluations ont été réinitialisées.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "L’évolution de ma forme" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Mon niveau actuel" })).toBeVisible();
  await page.goto("/follow-up/training");
  await expect(page.getByRole("link", { name: /Max hangs/ }).filter({ hasText: "Terminée" })).toBeVisible();
});

test("C — navigation moves section, selection and focus together (desktop)", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await signInWithPassword(page, "guided@leblond.local");
  await page.goto("/home");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  const area = (name: string) => nav.getByRole("link", { name, exact: true });
  // Six areas, no "Vue d'ensemble" entries: an area link opens its overview.
  for (const name of ["Aujourd’hui", "Séances", "Programmes", "Rival", "Progrès", "Patrick"]) await expect(area(name)).toBeVisible();
  await expect(nav.getByRole("link", { name: /Vue d’ensemble/ })).toHaveCount(0);

  const steps: Array<{ click: () => Promise<void>; url: RegExp; h1: RegExp; active: string; current: string; visible: string[]; hidden: string[] }> = [
    { click: () => area("Séances").click(), url: /\/session$/, h1: /^Journal$/, active: "Séances", current: "Journal", visible: ["Journal", "Agenda", "Projets"], hidden: ["Bibliothèque", "Grimpe"] },
    { click: () => nav.getByRole("link", { name: "Agenda", exact: true }).click(), url: /\/calendar$/, h1: /Mon agenda/, active: "Séances", current: "Agenda", visible: ["Journal"], hidden: ["Mes programmes"] },
    { click: () => area("Programmes").click(), url: /\/programmes$/, h1: /^Programmes$/, active: "Programmes", current: "Mes programmes", visible: ["Mes programmes", "Bibliothèque"], hidden: ["Projets", "Agenda"] },
    { click: () => nav.getByRole("link", { name: "Bibliothèque", exact: true }).click(), url: /\/atlas$/, h1: /^Bibliothèque$/, active: "Programmes", current: "Bibliothèque", visible: ["Mes programmes"], hidden: ["Projets"] },
    { click: () => area("Rival").click(), url: /\/rival$/, h1: /^Mon rival$/, active: "Rival", current: "Duel", visible: ["Duel", "Réglages du rival"], hidden: ["Bibliothèque", "Mes programmes"] },
    { click: () => area("Aujourd’hui").click(), url: /\/home$/, h1: /Bonjour/, active: "Aujourd’hui", current: "Aujourd’hui", visible: [], hidden: ["Bibliothèque", "Agenda"] },
    { click: () => area("Progrès").click(), url: /\/follow-up$/, h1: /^Progrès$/, active: "Progrès", current: "Progrès", visible: ["Grimpe", "Entraînement", "Évaluations"], hidden: ["Bibliothèque", "Journal"] },
    { click: () => nav.getByRole("link", { name: "Évaluations", exact: true }).click(), url: /\/training-assessment$/, h1: /Évaluations/, active: "Progrès", current: "Évaluations", visible: ["Grimpe"], hidden: ["Bibliothèque"] },
    { click: () => area("Patrick").click(), url: /\/patrick$/, h1: /.+/, active: "Patrick", current: "Patrick", visible: [], hidden: ["Grimpe", "Bibliothèque"] },
  ];
  for (const s of steps) {
    await s.click();
    await expect(page).toHaveURL(s.url);
    const h1 = page.locator("#app-main h1");
    await expect(h1).toHaveText(s.h1);
    await expect(h1).toBeFocused();
    await expect(area(s.active)).toHaveAttribute("data-active-area", "true");
    await expect(nav.locator("[data-active-area=true]")).toHaveCount(1);
    for (const v of s.visible) await expect(nav.getByRole("link", { name: v, exact: true })).toBeVisible();
    for (const h of s.hidden) await expect(nav.getByRole("link", { name: h, exact: true })).toHaveCount(0);
    // One strong highlight: the current page only (the area link itself on an overview).
    await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
    await expect(nav.locator("[aria-current=page]")).toHaveText(s.current);
  }

  // Browser history and deep links keep the state consistent.
  await page.goBack();
  await expect(page).toHaveURL(/\/training-assessment$/);
  await expect(area("Progrès")).toHaveAttribute("data-active-area", "true");
  await page.goto("/atlas/repeaters");
  await expect(nav.getByRole("link", { name: "Bibliothèque", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(area("Programmes")).toHaveAttribute("aria-current", "true");
  // The library's sections sit under Bibliothèque in the sidebar (the in-page tabs are for phones).
  for (const name of ["Modèles", "Méthodes", "Coaching", "Outils", "Comparer"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Méthodes", exact: true }).click();
  await expect(page).toHaveURL(/\/atlas\?tab=methods$/);
  await expect(nav.locator("[aria-current=page]")).toHaveText("Méthodes");
  await expect(nav.getByRole("link", { name: "Bibliothèque", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("navigation", { name: "Rubriques de la bibliothèque" })).toBeHidden();
  await nav.getByRole("link", { name: "Comparer", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/atlas\?tab=compare$/);
  await expect(nav.locator("[aria-current=page]")).toHaveText("Comparer");
  await page.goto("/programmes");
  await expect(nav.getByRole("link", { name: "Méthodes", exact: true })).toHaveCount(0);
  // Old URLs keep working and land in their new area.
  await page.goto("/train/assess");
  await expect(area("Programmes")).toHaveAttribute("data-active-area", "true");
  await expect(nav.getByRole("link", { name: "Mes programmes", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/train/today");
  await expect(area("Aujourd’hui")).toHaveAttribute("data-active-area", "true");
  await expect(area("Aujourd’hui")).toHaveAttribute("aria-current", "true");
  for (const [from, to, owner] of [["/climbing", /\/session\?type=climb$/, "Séances"], ["/train", /\/programmes$/, "Programmes"],
    ["/training-plans", /\/programmes$/, "Programmes"], ["/train/sessions", /\/session\?type=training$/, "Séances"]] as const) {
    await page.goto(from);
    await expect(page).toHaveURL(to);
    await expect(area(owner)).toHaveAttribute("data-active-area", "true");
  }
  await page.goto("/train/sessions?method=max-hangs");
  await expect(page).toHaveURL(/\/session\/new\?kind=train&method=max-hangs$/);

  // Keyboard: activate an area with Enter; focus lands on the new heading.
  await area("Séances").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/session$/);
  await expect(page.locator("#app-main h1")).toBeFocused();

  // Account menu at the foot of the sidebar: aria-expanded, keyboard, Esc.
  const sidebar = page.locator("aside");
  const account = sidebar.getByRole("button", { name: /Mon compte/ });
  const item = (name: string) => sidebar.getByRole("link", { name, exact: true });
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await expect(item("Profil")).toBeHidden();
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(account).toHaveAttribute("aria-expanded", "true");
  for (const name of ["Profil", "Connexions", "Réglages"]) await expect(item(name)).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Déconnexion" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await expect(account).toBeFocused();
  await expect(item("Profil")).toBeHidden();
  await page.keyboard.press("ArrowDown");
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await expect(item("Profil")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item("Connexions")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings\/connections$/);
  await expect(nav.locator("[data-active-area=true]")).toHaveCount(0);
  await account.click();
  await expect(item("Connexions")).toHaveAttribute("aria-current", "page");
  await page.locator("#app-main h1").click();
  await expect(account).toHaveAttribute("aria-expanded", "false");

  // Sign-out sits in the account menu, on every page.
  await account.click();
  await sidebar.getByRole("button", { name: "Déconnexion" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("C — mobile: bottom bar, every sub-page on screen, account menu in the header", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signInWithPassword(page, "guided@leblond.local");
  await page.goto("/home");
  const bottom = page.getByRole("navigation", { name: "Navigation principale" });
  const sub = page.getByRole("navigation", { name: "Pages de cette section" });
  await expect(bottom.getByRole("link")).toHaveCount(6);
  // Aujourd’hui has no sub-pages.
  await expect(sub).toHaveCount(0);
  await bottom.getByRole("link", { name: "Séances" }).click();
  await expect(page).toHaveURL(/\/session$/);
  await expect(page.locator("#app-main h1")).toBeFocused();
  await expect(sub.getByRole("link", { name: "Journal" })).toHaveAttribute("aria-current", "page");
  await expect(sub.getByRole("link", { name: "Agenda" })).toBeVisible();
  await expect(sub.getByRole("link", { name: "Bibliothèque" })).toHaveCount(0);
  await bottom.getByRole("link", { name: "Programmes" }).click();
  await expect(page).toHaveURL(/\/programmes$/);
  await expect(page.locator("#app-main h1")).toBeFocused();
  await expect(sub.getByRole("link", { name: "Projets" })).toHaveCount(0);
  await sub.getByRole("link", { name: "Bibliothèque" }).click();
  await expect(page).toHaveURL(/\/atlas$/);
  await expect(page.locator("#app-main h1")).toBeFocused();
  await expect(sub.getByRole("link", { name: "Bibliothèque" })).toHaveAttribute("aria-current", "page");
  await bottom.getByRole("link", { name: "Progrès" }).click();
  await expect(page).toHaveURL(/\/follow-up$/);
  await expect(sub.getByRole("link", { name: "Bibliothèque" })).toHaveCount(0);
  await expect(bottom.locator("[data-active-area=true]")).toHaveText(/Progrès/);
  // Every page of the area is on screen at 375 px: nothing is hidden off to the side.
  for (const name of ["Grimpe", "Entraînement", "Évaluations"]) {
    const box = await sub.getByRole("link", { name }).boundingBox();
    expect(box, name).not.toBeNull();
    expect(box!.x, name).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, name).toBeLessThanOrEqual(375);
  }

  // Account menu in the header: aria-expanded, Esc closes it.
  const account = page.getByRole("button", { name: /Mon compte/ });
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await expect(account).toBeFocused();
  await account.click();
  await page.getByRole("link", { name: "Connexions", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/connections$/);
  await expect(sub.getByRole("link", { name: "Connexions" })).toHaveAttribute("aria-current", "page");
  await expect(bottom.locator("[data-active-area=true]")).toHaveCount(0);
});

test("D — private data: signed-out visitors are redirected, other climbers get 404", async ({ page, request }) => {
  expect(guidedSessionUrl).not.toBe("");
  const path = new URL(guidedSessionUrl).pathname;
  await page.context().clearCookies();
  for (const p of ["/train/sessions", path, "/follow-up/training", "/home"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/login/);
  }
  const anon = await request.get(path, { maxRedirects: 0 });
  expect([302, 303, 307, 308]).toContain(anon.status());

  await signInWithPassword(page, "free@leblond.local");
  const res = await page.goto(path);
  expect(res?.status()).toBe(404);
  await page.goto("/follow-up/training");
  await expect(page.getByRole("link", { name: /Max hangs/ })).toHaveCount(0);

  // Session survives a reload for the signed-in user.
  await page.reload();
  await expect(page).toHaveURL(/\/follow-up\/training/);
});

test("E — approved light identity, intact artwork and no overflow (desktop + mobile)", async ({ page }) => {
  await signInWithPassword(page, "guided@leblond.local");
  for (const size of [DESKTOP, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(size);
    for (const p of ["/home", "/session", "/session?type=training", "/session/new", "/session/new?kind=train", "/projects", "/programmes", "/train/today", "/train/assess", "/train/mobility",
      "/calendar", "/atlas", "/atlas?tab=templates", "/atlas?tab=methods", "/atlas?tab=compare", "/follow-up", "/follow-up?tab=load", "/follow-up?tab=climbing", "/follow-up?tab=training", "/follow-up?tab=compare",
      "/follow-up/training", "/progress", "/progress?tab=gyms", "/progress?tab=styles", "/profile", "/settings", "/settings/grades", "/atlas/max-hangs",
      "/training-assessment", "/rival", "/rival/settings", guidedSessionUrl]) {
      await page.goto(p);
      await expect(page.locator("#app-main h1")).toBeVisible();
      if (p === "/follow-up?tab=load") {
        // The load headline speaks in zones and hours, never a raw ratio such as "4,00".
        const headline = page.getByTestId("load-today");
        if (await headline.count()) await expect(headline).not.toContainText(/\d,\d\d/);
      }
      const look = await page.evaluate(() => ({
        bg: getComputedStyle(document.body).backgroundColor,
        // clientWidth, not innerWidth: a phone zooms out to fit a page that is too wide, which hides the overflow from innerWidth.
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        clipped: [...document.querySelectorAll("#app-main h1, #app-main h2")].filter((el) => el.scrollWidth > el.clientWidth + 1).length,
      }));
      expect(look.bg, p).toBe("rgb(244, 247, 251)");
      expect(look.overflow, p + " horizontal overflow").toBeLessThanOrEqual(0);
      expect(look.clipped, p + " clipped headings").toBe(0);
      await page.screenshot({ path: `test-results/visual/${size.width}${p.replace(/[^a-z0-9]+/gi, "_")}.png`, fullPage: true });
    }
    await page.goto("/home");
    const art = page.getByRole("img", { name: /LeBlond climber|LeBlond, grimpeur/ });
    await expect(art).toBeVisible();
    const ratio = await art.evaluate((img: HTMLImageElement) => ({ natural: img.naturalWidth / img.naturalHeight, shown: img.clientWidth / img.clientHeight, src: img.getAttribute("src") }));
    expect(ratio.src).toBe("/brand/leblond-approved-hero.svg");
    expect(Math.abs(ratio.natural - ratio.shown)).toBeLessThan(0.02);
  }
  // Mobile training controls are large enough for chalky fingers.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/session/new?kind=train");
  await page.getByRole("button", { name: /Commencer maintenant/ }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  for (const name of [/Valider la série/, /Exercice suivant/, /Pause/]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }
  await page.screenshot({ path: "test-results/visual/390_player.png", fullPage: true });
  // Data integrity: logging the same set twice quickly yields two distinct sets, never a lost one.
  await page.getByRole("button", { name: /Valider la série/ }).click();
  await page.getByRole("button", { name: /Valider la série/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /^Série 2/ })).toBeVisible();
  // Reload only once both saves are confirmed: a reload sent mid-save can render before the second one commits.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("lb-pending-sets-")).length)).toBe(0);
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: /Série \d/ })).toHaveCount(2);
});

test("F — alter ego: sign a pact, train alongside it, pause and leave", async ({ page }) => {
  await signInWithPassword(page, "guided@leblond.local");
  // The old addresses lead to the Rival area.
  await page.goto("/programmes?tab=rival");
  await expect(page).toHaveURL(/\/rival$/);
  await page.goto("/train/alter-ego");
  await expect(page).toHaveURL(/\/rival$/);
  await page.getByLabel("Nom de ton rival").fill("Double");
  // The profile fills in the goal only: the form says what is missing.
  await page.getByRole("button", { name: "Signer le pacte" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pour chaque discipline" })).toBeVisible();
  await page.getByLabel("Bloc aujourd’hui").selectOption("6A");
  await page.getByRole("button", { name: "Signer le pacte" }).click();
  await expect(page.getByRole("heading", { name: "Toi contre Double" })).toBeVisible();
  await expect(page.getByText("L’écart n’est qu’un score.", { exact: false })).toBeVisible();

  // The duel: who leads as a medal (in words too), the gap and the rule that decides.
  await expect(page.getByRole("img", { name: /Double est devant toi|Tu es devant Double|À égalité avec Double/ }).first()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Écart" })).toBeVisible();
  await expect(page.getByText("Qui mène : les séances d’abord", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Semaine par semaine" })).toBeVisible();
  // The rival trains through the running session.
  await page.goto("/session");
  await page.getByRole("link", { name: /Entraînement en cours/ }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  const lane = page.getByRole("group", { name: "Double s’entraîne avec toi" });
  await expect(lane).toBeVisible();
  await expect(lane).toContainText(/Série|Repos|terminé/);

  // Nothing overflows at the narrowest phone width.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const p of ["/rival", "/rival/settings", "/programmes"]) {
    await page.goto(p);
    await expect(page.locator("#app-main h1")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, p).toBeLessThanOrEqual(0);
  }

  // A pause freezes the ego, and it leaves the live session too.
  await page.goto("/rival/settings");
  await page.getByRole("button", { name: "Mettre le pacte en pause" }).click();
  await expect(page.getByRole("button", { name: "Reprendre le pacte" })).toBeVisible();
  await expect(page.getByText(/En pause/)).toBeVisible();
  await page.goto("/session");
  await page.getByRole("link", { name: /Entraînement en cours/ }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByRole("group", { name: "Double s’entraîne avec toi" })).toHaveCount(0);

  // Leaving asks twice, then the page offers a new pact.
  await page.goto("/rival/settings");
  await page.getByRole("button", { name: "Reprendre le pacte" }).click();
  // Wait for the resumed pact: a refresh landing mid-confirmation would reset it.
  await expect(page.getByRole("button", { name: "Mettre le pacte en pause" })).toBeVisible();
  await page.getByRole("button", { name: "Abandonner le pacte" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("button", { name: "Mettre le pacte en pause" })).toBeVisible();
  await page.getByRole("button", { name: "Abandonner le pacte" }).click();
  await page.getByRole("button", { name: "Oui, abandonner" }).click();
  await expect(page.getByRole("button", { name: "Signer le pacte" })).toBeVisible();
});

test("G — training plans: assisted mode with phases, then a plan proposed by Patrick", async ({ page }) => {
  await register(page, "Plan Builder", "plans@leblond.local");
  await page.goto("/programmes?tab=editor");

  // No plan yet: choose how to build it.
  await expect(page.getByRole("group", { name: "Comment veux-tu construire ce programme ?" })).toBeVisible();
  await page.getByRole("button", { name: /Je le construis, avec des conseils/ }).click();
  await expect(page.getByText("Construit avec conseils")).toBeVisible();
  const hints = page.getByRole("region", { name: "Conseils de LEBLOND" });
  await page.getByLabel("Nom du programme").fill("Saison 7A");
  await page.getByLabel("Objectif", { exact: true }).fill("Progresser");
  await expect(hints.getByText(/gagnerait à être mesurable/)).toBeVisible();

  // Three months, in two phases.
  await page.getByRole("spinbutton", { name: "Durée du programme" }).fill("3");
  await page.getByLabel("Unité de durée").selectOption("MONTHS");
  await expect(page.getByText("soit 13 semaines")).toBeVisible();
  await expect(hints.getByText(/13 semaines avec la même semaine type/)).toBeVisible();
  await page.getByRole("button", { name: "+ Ajouter une phase" }).click();
  await expect(page.getByRole("tab", { name: "Phase 1 · 9 sem." })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Phase 2 · 4 sem." })).toHaveAttribute("aria-selected", "true");
  await expect(hints.getByText(/Pas d’objectif pour cette phase/).first()).toBeVisible();
  await page.getByLabel("Nom de la phase").fill("Spécifique");
  await page.getByRole("combobox", { name: /^Type/ }).selectOption("BUILD");
  await page.getByLabel(/Objectif de la phase/).fill("3 × 10 s sur 20 mm");
  await page.getByLabel("Objectif", { exact: true }).fill("Faire 7A en 3 mois");
  await expect(hints.getByText(/gagnerait à être mesurable/)).toHaveCount(0);
  await expect(hints.getByText(/Le programme finit sur un bloc chargé/)).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Enregistré en privé")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Saison 7A" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("tab", { name: "Spécifique · 4 sem." })).toBeVisible();

  // Patrick mode: a checked draft, reviewed before saving.
  await page.getByRole("button", { name: "Nouveau programme +" }).click();
  await page.getByRole("button", { name: /Patrick me le propose/ }).click();
  await page.getByLabel("Ton objectif principal").fill("Enchaîner mon premier 7A");
  await page.getByRole("group", { name: "Jours où je grimpe souvent dehors" }).getByRole("button", { name: "Samedi" }).click();
  await page.getByRole("button", { name: "Demander une proposition à Patrick" }).click();
  await expect(page.getByText(/Proposition de Patrick : relis-la/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Proposé par Patrick")).toBeVisible();
  await expect(page.getByText("Les semaines des phases ont été ajustées à la durée choisie.")).toBeVisible();
  await expect(page.getByText("Des exercices hors Atlas ont été gardés sans méthode.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Fondations · 4 sem." })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Semaine allégée · 1 sem." })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Spécifique · 8 sem." })).toBeVisible();
  await expect(page.getByLabel("Nom du programme")).toHaveValue("MOCK PLAN — Enchaîner mon premier 7A");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Enregistré en privé")).toBeVisible();
});

test("H — coach sessions: a personal key lets the coach add a session, the climber runs it", async ({ page, request }) => {
  await register(page, "Coach Fan", "coach@leblond.local");

  // Settings: create a coach key, shown once.
  await page.goto("/settings");
  const access = page.getByRole("region", { name: "Accès du coach" });
  await access.getByRole("button", { name: "Créer une clé" }).click();
  const key = (await access.getByTestId("coach-key").textContent())?.trim() ?? "";
  expect(key).toMatch(/^lbk_[0-9a-f]{48}$/);
  await access.getByRole("button", { name: "J’ai enregistré la clé" }).click();
  await expect(access.getByTestId("coach-key")).toHaveCount(0);
  await expect(access.getByText(key.slice(0, 12) + "…")).toBeVisible();

  // The coach, outside the app: no session cookie, only the key.
  const auth = { authorization: "Bearer " + key };
  expect((await request.get("/api/coach-sessions", { headers: { authorization: "Bearer lbk_" + "0".repeat(48) } })).status()).toBe(401);
  const invalid = await request.post("/api/coach-sessions", { headers: auth, data: {
    slug: "bad", title: "X", minutes: 60, exercises: [{ block: "MAIN", name: "X", musclewiki: "made-up-page" }],
  } });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).issues[0].path).toBe("exercises.0.musclewiki");
  // Only an administrator's key can share a session with every climber.
  expect((await request.post("/api/coach-sessions", { headers: auth, data: {
    slug: "for-all", title: "X", minutes: 60, shared: true, exercises: [{ block: "MAIN", name: "X" }],
  } })).status()).toBe(403);
  const put = await request.post("/api/coach-sessions", { headers: auth, data: {
    slug: "haut-bas-90", title: "Haut et bas test", objective: "Tirage et genou prudent", minutes: 90, place: "HOME",
    exercises: [
      { block: "WARMUP", name: "Écartés à l’élastique", sets: 2, reps: 15, restAfterSeconds: 120, musclewiki: "band-pull-apart" },
      { block: "MAIN", name: "Tractions lestées", sets: 4, reps: 5, restSeconds: 150, load: "poids du corps", musclewiki: "weighted-pull-ups" },
      { block: "COOLDOWN", name: "Squat profond tenu", modality: "HOLD", sets: 3, seconds: 2, restSeconds: 30 },
    ],
    sources: [{ label: "MuscleWiki", url: "https://musclewiki.com" }],
  } });
  expect(put.status()).toBe(200);
  const list = await request.get("/api/coach-sessions", { headers: auth });
  expect((await list.json()).sessions.map((s: { slug: string }) => s.slug)).toEqual(["haut-bas-90"]);
  // The key opens nothing else.
  expect((await request.post("/api/coach", { headers: auth, data: {} })).status()).toBe(401);

  // The climber finds it in the Bibliothèque and runs it.
  await page.goto("/atlas");
  const sections = page.getByRole("navigation", { name: "Rubriques de la bibliothèque" });
  await sections.getByRole("link", { name: "Modèles" }).click();
  await expect(page).toHaveURL(/\/atlas\?tab=templates/);
  await expect(sections.getByRole("link", { name: "Modèles" })).toHaveAttribute("aria-current", "page");
  const coach = page.getByRole("region", { name: "Modèles de séance" });
  await expect(coach.getByText("Haut et bas test")).toBeVisible();
  await coach.getByText("Voir les exercices").click();
  await expect(coach.getByRole("link", { name: /Démonstration MuscleWiki/ }).first()).toHaveAttribute("href", "https://musclewiki.com/exercise/band-pull-apart");
  await coach.getByRole("link", { name: "Choisir cette séance" }).click();
  await expect(page.getByText("Durée prévue par le coach : 1 h 30")).toBeVisible();
  await page.getByRole("button", { name: /Commencer maintenant/ }).click();
  await expect(page).toHaveURL(/\/train\/sessions\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Écartés à l’élastique" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Démonstration MuscleWiki/ })).toHaveAttribute("href", "https://musclewiki.com/exercise/band-pull-apart");
  await expect(page.getByText("Repos avant l’exercice suivant : 2:00")).toBeVisible();

  // Moving on after a logged set starts the rest between exercises.
  await page.getByRole("button", { name: "Valider la série" }).click();
  await page.getByRole("button", { name: "Exercice suivant" }).click();
  const timer = page.getByRole("status").filter({ hasText: "Repos avant l’exercice suivant" });
  await expect(timer).toBeVisible();
  await expect(timer.getByText("Ensuite : Tractions lestées")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tractions lestées" })).toBeVisible();

  // Session rest is frozen while paused and continues from its exact remaining time.
  const sessionRestClock = page.getByText("2:00", { exact: true });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reprendre", exact: true })).toBeVisible();
  await expect(sessionRestClock).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(sessionRestClock).toBeVisible();
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(timer.getByText("1:59", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Passer le repos", exact: true }).click();

  // Pause freezes preparation and internal recovery without replaying expired cues.
  await page.getByRole("button", { name: "Exercice suivant" }).click();
  await expect(page.getByRole("heading", { name: "Squat profond tenu" })).toBeVisible();
  const effort = page.getByRole("region", { name: "Chrono de l’exercice" });
  const effortClock = effort.getByRole("timer");
  const setHeading = (n: number) => page.getByRole("heading", { name: "Série " + n + " / 3", exact: true });
  await expect(effort.getByLabel("Préparation (s)")).toHaveValue("15");
  await effort.getByLabel("Préparation (s)").fill("4");
  await effort.getByLabel("Séries à faire").fill("2");
  await effort.getByLabel("Repos (s)").fill("4");
  await effort.getByRole("button", { name: /Lancer le chrono/ }).click();
  await expect(effortClock).toHaveText("4");
  await page.waitForTimeout(1100);
  await expect(effortClock).toHaveText("3");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(effort.getByText("En pause", { exact: true })).toBeVisible();
  const preparationRemaining = await effortClock.textContent();
  await page.waitForTimeout(1200);
  await expect(effortClock).toHaveText(preparationRemaining!);
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect.poll(() => effortClock.textContent()).not.toBe(preparationRemaining);
  await expect(setHeading(1)).toBeVisible();
  await expect(effort.getByText("Récup 1/2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(effort.getByText("En pause", { exact: true })).toBeVisible();
  const recoveryRemaining = await effortClock.textContent();
  await page.waitForTimeout(1200);
  await expect(effortClock).toHaveText(recoveryRemaining!);
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect.poll(() => effortClock.textContent()).not.toBe(recoveryRemaining);
  await page.getByRole("button", { name: "Valider la série" }).click();
  await expect(setHeading(2)).toBeVisible();
  await expect(page.getByRole("button", { name: "Passer le repos" })).toHaveCount(0);
  await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();
  // Leaving the route cancels scheduled cues; returning does not resurrect an orphan timer.
  const sessionUrl = page.url();
  await page.goto("/home");
  await page.goto(sessionUrl);
  const resumedEffort = page.getByRole("region", { name: "Chrono de l’exercice" });
  await expect(resumedEffort).toBeVisible();
  await expect(resumedEffort.getByRole("timer")).toHaveCount(0);
  await expect(resumedEffort.getByRole("button", { name: /Lancer le chrono/ })).toBeVisible();

  // An interruption also unmounts a running timer while preserving the logged set.
  await resumedEffort.getByLabel("Préparation (s)").fill("0");
  await resumedEffort.getByLabel("Séries à faire").fill("1");
  await resumedEffort.getByRole("button", { name: /Lancer le chrono/ }).click();
  await expect(resumedEffort.getByRole("timer")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Interrompre", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Résumé de la séance" })).toBeVisible();
  await expect(resumedEffort).toHaveCount(0);
  await expect(page.getByRole("cell").filter({ hasText: "2 s" }).last()).toBeVisible();

  // A family: several levels and durations of one session fold into one card of the picker.
  const family = (level: string, label: string, rank: number) => ({
    key: "souplesse-test", title: "Souplesse test", summary: "Bassin et épaules", category: "MOBILITY", axis: "STIFFNESS",
    level: { key: level, label, rank }, tags: ["flexibilité"],
  });
  for (const [level, label, rank, minutes] of [["tres-raide", "Très raide", 1, 30], ["tres-raide", "Très raide", 1, 60], ["raide", "Raide", 2, 60], ["standard", "Standard", 3, 90]] as const) {
    expect((await request.post("/api/coach-sessions", { headers: auth, data: {
      slug: `souplesse-${level}-${minutes}`, title: `Souplesse test · ${label.toLowerCase()}`, minutes,
      exercises: [{ block: "MAIN", name: `Pancake ${label} ${minutes}`, modality: "HOLD", seconds: 60 }],
      family: family(level, label, rank),
    } })).status()).toBe(200);
  }
  await page.goto("/session/new?kind=train");
  await page.getByRole("searchbox", { name: "Rechercher une séance" }).fill("flexibilite");
  await expect(page.getByRole("button", { name: /Haut et bas test/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Souplesse test/ }).click();
  const pickerCard = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /Souplesse test/ }) });
  // The middle of the three levels comes first: Raide, 60 min, the only duration it has.
  await expect(pickerCard.getByRole("radio", { name: "Raide", exact: true })).toBeChecked();
  await expect(page.getByText("Durée prévue par le coach : 1 h")).toBeVisible();
  await pickerCard.getByText("Très raide", { exact: true }).click();
  await pickerCard.getByText("30 min", { exact: true }).click();
  await expect(pickerCard.getByRole("radio", { name: "30 min", exact: true })).toBeChecked();
  await expect(page.getByText("Durée prévue par le coach : 30 min")).toBeVisible();
  await page.getByRole("button", { name: /Commencer maintenant/ }).click();
  await expect(page.getByRole("heading", { name: "Pancake Très raide 30" })).toBeVisible();

  // The Bibliothèque shows the same family as one card.
  await page.goto("/atlas?tab=templates");
  const familyCard = page.getByTestId("coach-family").filter({ hasText: "Souplesse test" });
  await expect(familyCard).toHaveCount(1);
  await familyCard.getByText("Très raide", { exact: true }).click();
  await familyCard.getByText("Voir les exercices").click();
  await expect(familyCard.getByText(/Pancake Très raide 60/)).toBeVisible();
});

test("I — board séance on the Kilter, BoardLib import, board projects and progress", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await signInWithPassword(page, "free@leblond.local");
  await page.goto("/session/new?where=board");
  await expect(page.getByRole("heading", { name: "Séance sur board" })).toBeVisible();
  await expect(page.getByTestId("board-angle")).toHaveText("40°");
  await page.getByRole("button", { name: "Monter l’angle de 5°" }).click();
  await expect(page.getByTestId("board-angle")).toHaveText("45°");
  await page.getByRole("button", { name: "Commencer la séance" }).click();
  await expect(page.getByRole("heading", { name: "Kilter Board · Original" })).toBeVisible();

  // A sent climb, then one not sent yet, kept as a project.
  await page.getByTestId("board-climb-name").fill("Arête du lundi");
  await page.getByTestId("board-grade").selectOption("6B+");
  await page.getByRole("button", { name: "+1" }).click();
  await page.getByRole("button", { name: "+1" }).click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByTestId("board-climbs")).toContainText("Arête du lundi");
  await expect(page.getByTestId("board-climbs")).toContainText("45° · 3 essai(s)");
  await page.getByTestId("board-climb-name").fill("Réglette 40");
  await page.getByTestId("board-grade").selectOption("6C");
  await page.getByRole("button", { name: "Pas encore" }).click();
  await page.getByRole("button", { name: "Garder comme projet" }).click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByTestId("board-climbs")).toContainText("Réglette 40");
  await expect(page.getByText(/en attente/)).toHaveCount(0);
  await page.getByRole("button", { name: "Terminer la séance" }).click();
  await expect(page.getByText("Séance terminée")).toBeVisible();

  await page.goto("/session?type=climb");
  await expect(page.getByText("Kilter · 45°").first()).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByRole("region", { name: "Projets sur board" })).toContainText("Réglette 40");

  // A level goal on the Kilter at 45°, reached by the 6B+ sent above; then a precise climb as a project.
  const boards = page.getByRole("region", { name: "Projets sur board" });
  await boards.getByText("+ Nouvel objectif de niveau").click();
  const goalForm = page.getByRole("form", { name: "Nouvel objectif de niveau" });
  await goalForm.getByLabel("Board").selectOption("KILTER");
  await goalForm.getByLabel("Angle").selectOption("45");
  await goalForm.getByLabel("Cotation").selectOption("6B+");
  await goalForm.getByRole("button", { name: "Créer l’objectif" }).click();
  await expect(boards).toContainText("Objectif 6B+");
  await expect(boards).toContainText("Kilter Board · 45° · Font");
  await expect(boards).toContainText("Meilleur enchaîné : 6B+");
  await expect(boards).toContainText(/Atteint le/);
  await boards.getByText("+ Nouveau projet : un bloc précis").click();
  const climbForm = page.getByRole("form", { name: "Nouveau projet : un bloc précis" });
  await climbForm.getByLabel("Board").selectOption("MOON");
  await climbForm.getByLabel("Nom du bloc").fill("Benchmark E2E");
  await climbForm.getByLabel("Échelle").selectOption("V");
  await climbForm.getByLabel("Cotation").selectOption("V5");
  await climbForm.getByRole("button", { name: "Créer le projet" }).click();
  await expect(boards).toContainText("Benchmark E2E");
  await expect(boards).toContainText("Moon · 40°");
  await page.goto("/progress?tab=boards");
  await expect(page.getByText("Kilter Board · 45° · Font")).toBeVisible();

  // A BoardLib file: read on the device, imported once, never twice.
  const csv = [
    "board,angle,climb_name,date,logged_grade,displayed_grade,is_benchmark,tries,is_mirror,is_ascent,comment",
    "kilter,40,Dalle test,2026-04-02 18:42:11,6a/V3,6a/V3,False,1,False,True,",
    "kilter,40,Toit test,2026-04-02 19:01:00,6b/V4,6b/V4,True,4,False,True,",
  ].join("\n");
  await page.goto("/session/board-import");
  // The BoardLib commands to copy, for the chosen board.
  await expect(page.getByTestId("boardlib-command").nth(1)).toHaveText("boardlib logbook kilter --username=TON_EMAIL --output=kilter.csv");
  await page.getByTestId("boardlib-board").selectOption("DECOY");
  await expect(page.getByTestId("boardlib-command").nth(1)).toHaveText("boardlib database decoy decoy.db --username=TON_IDENTIFIANT");
  await expect(page.getByTestId("boardlib-command").nth(2)).toContainText("--database-path=decoy.db");
  await page.getByTestId("board-import-file").setInputFiles({ name: "kilter.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByTestId("board-import-preview")).toHaveText("2 bloc(s) lus sur 1 jour(s), 0 ligne(s) ignorée(s).");
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(page.getByTestId("board-import-done")).toContainText("2 bloc(s) ajouté(s), 0 déjà importé(s), 1 séance(s) créée(s).");
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(page.getByTestId("board-import-done")).toContainText("0 bloc(s) ajouté(s), 2 déjà importé(s), 0 séance(s) créée(s).");

  // A guided séance: found from Aujourd'hui and from the board tab, grades toward the next colour,
  // fitted to the time, then ticked as climbs are logged.
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /ou une séance board guidée/ })).toHaveAttribute("href", "/session/board-plan");
  await page.goto("/session/new?where=board");
  await page.getByTestId("board-plan-card").click();
  await expect(page).toHaveURL(/\/session\/board-plan$/);
  await expect(page.getByTestId("plan-target")).toContainText("Cotation cible :");
  await expect(page.getByTestId("plan-minutes")).toHaveText("90 min");
  await page.getByRole("button", { name: "−15 min" }).click();
  await expect(page.getByTestId("plan-minutes")).toHaveText("75 min");
  await expect(page.getByTestId("plan-slots").getByText("Échauffement")).toBeVisible();
  await page.getByRole("button", { name: "Commencer cette séance" }).click();
  await expect(page.getByRole("heading", { name: "Ta séance prévue" })).toBeVisible();
  const slots = page.getByTestId("plan-live-slots").getByRole("button");
  const total = await slots.count();
  expect(total).toBeGreaterThan(5);
  await expect(page.getByTestId("plan-progress")).toHaveText(`0/${total} blocs`);
  await slots.first().click();
  if (!(await page.getByTestId("board-climb-name").inputValue())) await page.getByTestId("board-climb-name").fill("Échauffement guidé");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByTestId("plan-progress")).toHaveText(`1/${total} blocs`);
  await expect(slots.first()).toHaveAttribute("aria-pressed", "true");
});

test("J — any programme can be the one in progress, and the rival has a face, a voice and a level", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await signInWithPassword(page, "guided@leblond.local");
  await page.goto("/programmes");
  const follow = page.getByRole("region", { name: "Programme suivi" });
  const pick = follow.getByLabel("Choisir le programme");
  const options = await pick.locator("option").allTextContents();
  expect(options.length).toBeGreaterThan(1);
  // Choose a programme other than the one followed now.
  const current = await pick.inputValue();
  // Own programmes are "plan:<id>"; the suggested ones ("catalogue:<id>") are checked below.
  const other = await pick.locator("option").evaluateAll((els, cur) => els.map((e) => (e as HTMLOptionElement).value).find((v) => v.startsWith("plan:") && v !== cur), current);
  await pick.selectOption(other!);
  await follow.getByRole("button", { name: "Suivre ce programme" }).click();
  await expect(follow.getByTestId("followed-since")).toBeVisible();
  // "Followed since" may already show the earlier programme: wait until the new one is the followed one
  // (its button turns off once the page has refreshed), so the reload cannot race the server action.
  await expect(follow.getByRole("button", { name: "Suivre ce programme" })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("region", { name: "Programme suivi" }).getByLabel("Choisir le programme")).toHaveValue(other!);

  // Suggested programmes: each shows its length, days a week, level and source, and can be followed.
  const again = page.getByRole("region", { name: "Programme suivi" });
  await again.getByLabel("Choisir le programme").selectOption("catalogue:horst-321-6w-3d");
  await expect(again.getByTestId("catalogue-facts")).toHaveText("6 semaines · 3 jours par semaine · intermédiaire à confirmé · bloc");
  await expect(again.getByTestId("catalogue-detail").getByRole("link", { name: /Hörst/ })).toHaveAttribute("href", /trainingforclimbing\.com/);
  await again.getByRole("button", { name: "Suivre ce programme" }).click();
  await expect(again.getByLabel("Choisir le programme")).toHaveValue(/^plan:/);
  await page.reload();
  await expect(page.getByRole("region", { name: "Programme suivi" }).getByLabel("Choisir le programme")).toHaveValue(/^plan:/);
  await expect(page.getByText("Cycle 3-2-1 bloc — 3 jours").first()).toBeVisible();

  // A new pact: the rival shows its portrait, its "fictif" label, its feed and its settings.
  await page.goto("/rival");
  // The avatar: the lowest of six pillars; with no hip assessment it is White and flexibility is to unlock.
  const avatar = page.getByRole("region", { name: "Ton avatar" });
  await expect(avatar.getByTestId("avatar-colour")).toContainText("Blanc");
  await expect(avatar.getByRole("img", { name: "Ton avatar, niveau Blanc" })).toBeVisible();
  await expect(avatar.locator("[data-pillar]")).toHaveCount(6);
  await expect(avatar.locator('[data-pillar="flexibility"]')).toContainText("à débloquer");
  // Every pillar not yet validated says what is missing; the outdoor ones say the gym counts up to Green.
  await expect(avatar.locator('[data-pillar="flexibility"]').getByTestId("avatar-missing")).toContainText("Il manque");
  await expect(avatar.locator('[data-pillar="routeOutdoor"]')).toContainText("Jusqu’au Vert, la salle compte aussi");
  await page.getByLabel("Nom de ton rival").fill("Max");
  await page.getByLabel("Bloc aujourd’hui").selectOption("6A");
  await page.getByRole("button", { name: "Signer le pacte" }).click();
  // The rival's profile (its name and the "fictif" label), then the twin card explaining its level.
  await expect(page.getByRole("heading", { level: 2, name: /^Max\s*fictif$/ })).toBeVisible();
  await expect(page.getByText("fictif", { exact: true })).toBeVisible();
  await expect(page.getByTestId("twin-card").getByRole("heading", { level: 2, name: "Max, c’est toi qui suis le plan à la lettre" })).toBeVisible();
  await expect(page.getByTestId("twin-card")).toContainText("Départ : 6A");
  await expect(page.getByRole("heading", { level: 3, name: "Messages", exact: true })).toBeVisible();
  // The tone is a symbol next to the name, with its label.
  await expect(page.getByRole("img", { name: "Ton : Piquant" })).toBeVisible();
  // The settings have their own page under Rival.
  await page.getByRole("link", { name: "Réglages du rival" }).first().click();
  await expect(page).toHaveURL(/\/rival\/settings$/);
  await page.getByRole("button", { name: "Sans pitié" }).click();
  await page.getByRole("button", { name: "Portrait 4" }).click();
  // The name is a setting too: it changes everywhere.
  await expect(page.getByLabel("Nom du rival")).toHaveValue("Max");
  await page.getByLabel("Nom du rival").fill("Ozzy");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Réglages enregistrés.")).toBeVisible();
  await page.goto("/rival");
  await expect(page.getByRole("img", { name: "Ton : Sans pitié" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Ozzy\s*fictif$/ })).toBeVisible();
  // The climber's own picture replaces the portrait (a 1×1 PNG, cropped and sent to the private bucket).
  await page.goto("/rival/settings");
  const rivalPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.getByLabel("Choisir une photo").setInputFiles({ name: "rival.png", mimeType: "image/png", buffer: rivalPng });
  await expect(page.getByText("Photo du rival mise à jour.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("img", { name: "Photo actuelle du rival" })).toBeVisible();
  await page.goto("/rival");
  await expect(page.locator("img[data-rival-photo]").first()).toBeVisible();
  await page.goto("/rival/settings");
  await page.getByRole("button", { name: "Retirer la photo" }).click();
  await expect(page.getByText("Photo retirée : le portrait est de retour.")).toBeVisible();
  await expect(page.locator("img[data-rival-photo]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "À ta portée" })).toHaveAttribute("aria-pressed", "true");
  // The climber manages load and pain: no safety footnote under the feed.
  await expect(page.getByText(/La douleur arrête la course/)).toHaveCount(0);
});

test("K — results on two scales: boulders on Font (converted, estimated), and the climber's own correspondence", async ({ page }) => {
  // The free climber of journey A topped a red and flashed a blue at Demo Arkose.
  await signInWithPassword(page, "free@leblond.local");
  await page.goto("/follow-up?tab=load");
  const boulder = page.getByTestId("harmonised-boulder");
  await expect(boulder.getByText("Bloc · Font")).toBeVisible();
  await expect(boulder.getByText("converti, estimé")).toBeVisible();
  // Each entry keeps the grade as logged next to the converted one.
  await expect(boulder.getByText("← Rouge, Couleurs Arkose")).toBeVisible();
  await expect(boulder.getByText("6B–6B+", { exact: true })).toBeVisible();
  await expect(boulder.getByText(/Converti depuis : Couleurs Arkose 2/)).toBeVisible();

  // Réglages › correspondence: the climber moves red up; Progrès follows, the native grade stays.
  await boulder.getByRole("link", { name: "Affiner la correspondance" }).click();
  await expect(page).toHaveURL(/\/settings\/grades$/);
  await page.getByTestId("scale-ARKOSE_COLOR").locator("summary").click();
  const red = page.getByTestId("correspondence-ARKOSE_COLOR").getByRole("listitem").filter({ hasText: "Rouge" });
  await red.getByLabel("De").selectOption("6B+");
  await expect(red.getByText("Enregistré")).toBeVisible();
  await page.reload();
  await page.getByTestId("scale-ARKOSE_COLOR").locator("summary").click();
  await expect(page.getByTestId("correspondence-ARKOSE_COLOR").getByRole("listitem").filter({ hasText: "Rouge" }).getByLabel("De")).toHaveValue("6B+");
  await page.goto("/follow-up?tab=load");
  await expect(page.getByTestId("harmonised-boulder").getByText("6B+", { exact: true })).toBeVisible();
  await expect(page.getByTestId("harmonised-boulder").getByText("ton réglage · confiance moyenne")).toBeVisible();
  // The same line drives every Progrès section: one Font card for the top-grade send rate, none per gym scale.
  await page.goto("/follow-up?tab=climbing");
  const topLevel = page.getByTestId("top-level-scale");
  await expect(topLevel).toHaveCount(1);
  // The scale name also sits in the card's screen-reader table caption: check the visible heading line.
  await expect(topLevel.locator("p").filter({ hasText: "Cotation Font (bloc)" })).toBeVisible();
  await expect(topLevel.getByText("converti, estimé")).toBeVisible();
  await expect(topLevel.getByText("6B+", { exact: true })).toBeVisible();
  await expect(topLevel.getByText("6A", { exact: true })).toBeVisible();
  await expect(page.getByText("Couleurs Arkose", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("font-note")).toContainText("Couleurs Arkose 1 (ton réglage)");
  await expect(page.getByTestId("font-note")).toContainText("Couleurs Arkose 1 (observée par Kaskad, non officielle)");
  // The "≈ range" next to the colour follows the climber's line too: the red of journey A's séance.
  // (A board séance from journey I is still open, so no new séance is started here.)
  await page.goto("/session");
  await page.locator('a[href^="/session/"]').filter({ hasText: "Demo Arkose" }).last().click();
  await expect(page.getByText("SÉANCE TERMINÉE", { exact: true })).toBeVisible();
  await expect(page.getByText("≈ 6B+", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("≈ 6B+", { exact: true }).first()).toHaveAttribute("title", /Ton réglage/);
  await expect(page.getByText("≈ 6B–6B+", { exact: true })).toHaveCount(0);

  // Back to the default table.
  await page.goto("/settings");
  await page.getByTestId("settings-grades-link").click();
  await page.getByTestId("scale-ARKOSE_COLOR").locator("summary").click();
  await page.getByTestId("correspondence-ARKOSE_COLOR").getByRole("listitem").filter({ hasText: "Rouge" })
    .getByRole("button", { name: "Revenir au défaut" }).click();
  await expect(page.getByTestId("correspondence-ARKOSE_COLOR").getByRole("listitem").filter({ hasText: "Rouge" }).getByLabel("De")).toHaveValue("6B");

  // Default table again: the red's span 6B–6B+ counts at 6B (middle, rounded down), on every Progrès page.
  await page.goto("/follow-up?tab=climbing");
  await expect(page.getByTestId("top-level-scale").getByText("6B", { exact: true })).toBeVisible();
  await expect(page.getByTestId("font-note")).toContainText("Couleurs Arkose 2 (observée par Kaskad, non officielle)");
  await page.goto("/follow-up");
  await expect(page.getByText("Réussite en 6B", { exact: true })).toBeVisible();
  await page.goto("/progress?tab=boulder-indoor");
  await expect(page.getByTestId("font-note")).toContainText("Couleurs Arkose 2 (observée par Kaskad, non officielle)");
  await expect(page.getByText(/Niveau de travail · Couleurs Arkose/)).toHaveCount(0);
});
