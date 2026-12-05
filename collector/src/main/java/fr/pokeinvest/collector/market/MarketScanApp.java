package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Usage : {@code java -cp collector.jar fr.pokeinvest.collector.market.MarketScanApp [dossier data]}
 *
 * <p>Variables : TCGDEX_BASE_URL (défaut https://api.tcgdex.net/v2/en), SCAN_DELAY_MS (défaut 120),
 * FX_URL (taux USD→EUR de la BCE via Frankfurter).
 */
public final class MarketScanApp {

    public static void main(String[] args) throws Exception {
        Path dataDir = Path.of(args.length > 0 ? args[0] : "data");
        String base = env("TCGDEX_BASE_URL", "https://api.tcgdex.net/v2/en");
        long delay = Long.parseLong(env("SCAN_DELAY_MS", "120"));
        LocalDate today = LocalDate.now(ZoneId.of("Europe/Paris"));

        BigDecimal usdEur = fetchUsdEur(env("FX_URL", "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR"));
        System.out.println("Taux USD→EUR : " + (usdEur == null ? "indisponible" : usdEur));

        long start = System.currentTimeMillis();
        java.util.Set<String> tracked = trackedSets(Path.of(env("PULLRATES_FILE", "dashboard/shared/pullrates.json")));
        System.out.println("Extensions suivies pour les taux de drop : " + tracked.size());
        // + les extensions présentes dans au moins un classeur, pour que leur valeur soit complète (cartes sous 10 € comprises)
        java.util.Set<String> binder = binderSets(dataDir.resolve("binder-sets.json"));
        tracked.addAll(binder);
        System.out.println("Extensions des classeurs : " + binder.size() + " (total suivi : " + tracked.size() + ")");
        MarketScanner.Result r = new MarketScanner(new HttpJsonFetcher(base, delay)).run(dataDir, today, usdEur, tracked);
        System.out.printf("Scan terminé en %d min : %d cartes au catalogue, %d interrogées, %d ≥ 10 €, %d échecs%n",
                (System.currentTimeMillis() - start) / 60000, r.catalog(), r.scanned(), r.kept(), r.failures());
        // cartes japonaises des classeurs : catalogue /ja, prix Cardmarket de la version japonaise
        java.util.Set<String> japan = JapanScanner.japaneseSets(binder);
        if (!japan.isEmpty()) {
            String jaBase = env("TCGDEX_JA_BASE_URL", base.replaceAll("/[a-z]{2}/?$", "") + "/ja");
            JapanScanner.Result j = new JapanScanner(new HttpJsonFetcher(jaBase, delay)).run(dataDir, today, japan);
            System.out.printf("Japon : %d extension(s), %d cartes, %d avec un prix, %d échecs%n", j.sets(), j.cards(), j.priced(), j.failures());
        }
        if (r.scanned() > 0 && r.failures() > r.scanned() / 2) {
            System.err.println("Plus de la moitié des appels ont échoué.");
            System.exit(1);
        }
    }

    /** Extensions listées dans pullrates.json (et celles dont elles tirent des cartes, ex. 30th-c). */
    static java.util.Set<String> trackedSets(Path file) {
        java.util.Set<String> ids = new java.util.HashSet<>();
        try {
            JsonNode root = new com.fasterxml.jackson.databind.ObjectMapper().readTree(file.toFile());
            for (JsonNode s : root.path("sets")) {
                ids.add(s.path("set").asText());
                s.path("rates").forEach(r -> { if (r.hasNonNull("fromSet")) ids.add(r.get("fromSet").asText()); });
            }
        } catch (Exception e) {
            System.err.println("pullrates.json illisible (" + file + ") : " + e.getMessage());
        }
        return ids;
    }

    /** Extensions des classeurs (binder-sets.json écrit par l'export MongoDB) ; vide si le fichier manque. */
    static java.util.Set<String> binderSets(Path file) {
        java.util.Set<String> ids = new java.util.HashSet<>();
        if (!java.nio.file.Files.exists(file)) {
            return ids;
        }
        try {
            new com.fasterxml.jackson.databind.ObjectMapper().readTree(file.toFile()).forEach(s -> {
                if (s.isTextual() && !s.asText().isBlank()) ids.add(s.asText());
            });
        } catch (Exception e) {
            System.err.println("binder-sets.json illisible (" + file + ") : " + e.getMessage());
        }
        return ids;
    }

    static BigDecimal fetchUsdEur(String url) {
        try {
            int q = url.indexOf('/', url.indexOf("//") + 2);
            JsonNode fx = new HttpJsonFetcher(url.substring(0, q), 0).get(url.substring(q));
            JsonNode rate = fx == null ? null : fx.path("rates").path("EUR");
            return rate != null && rate.isNumber() ? rate.decimalValue() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String env(String k, String def) {
        String v = System.getenv(k);
        return v == null || v.isBlank() ? def : v;
    }
}
