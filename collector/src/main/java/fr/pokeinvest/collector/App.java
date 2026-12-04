package fr.pokeinvest.collector;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/**
 * Point d'entrée : lit la watchlist, interroge la source de prix et ajoute l'instantané du jour
 * à prices.csv.
 *
 * <p>Usage : {@code java -jar collector.jar [watchlist.json] [prices.csv]}
 * (par défaut data/watchlist.json et data/prices.csv, relatifs au dossier courant).
 *
 * <p>Code de sortie 0 si au moins une carte a été collectée (les erreurs isolées sont loguées),
 * 1 si toutes les cartes ont échoué, 2 en cas d'erreur de configuration.
 */
public final class App {

    static final ZoneId ZONE = ZoneId.of("Europe/Paris");
    private static final long DELAY_BETWEEN_CALLS_MS = 250;

    public static void main(String[] args) throws Exception {
        Path watchlistFile = Path.of(args.length > 0 ? args[0] : "data/watchlist.json");
        Path pricesFile = Path.of(args.length > 1 ? args[1] : "data/prices.csv");
        String baseUrl = System.getenv("TCGDEX_BASE_URL");
        PriceSource source = baseUrl == null || baseUrl.isBlank() ? new TcgdexSource() : new TcgdexSource(baseUrl);

        System.exit(run(watchlistFile, pricesFile, source, LocalDate.now(ZONE)));
    }

    static int run(Path watchlistFile, Path pricesFile, PriceSource source, LocalDate today) throws InterruptedException {
        List<Watchlist.Entry> cards;
        try {
            cards = Watchlist.load(watchlistFile);
        } catch (Exception e) {
            System.err.println("Watchlist illisible : " + e.getMessage());
            return 2;
        }
        System.out.printf("Collecte %s via %s pour %d cartes%n", today, source.name(), cards.size());

        List<PriceRow> rows = new ArrayList<>();
        List<String> failures = new ArrayList<>();
        int withoutPrice = 0;
        for (int i = 0; i < cards.size(); i++) {
            String id = cards.get(i).id();
            try {
                List<PriceRow> cardRows = source.fetch(id, today);
                if (cardRows.isEmpty()) {
                    withoutPrice++;
                    System.out.printf("  %-14s aucun prix publié%n", id);
                } else {
                    System.out.printf("  %-14s %d prix%n", id, cardRows.size());
                }
                rows.addAll(cardRows);
            } catch (Exception e) {
                failures.add(id);
                System.err.printf("  %-14s ÉCHEC : %s%n", id, e.getMessage());
            }
            if (i < cards.size() - 1) {
                Thread.sleep(DELAY_BETWEEN_CALLS_MS);
            }
        }

        int written;
        try {
            written = new PriceCsv(pricesFile).append(rows);
        } catch (Exception e) {
            System.err.println("Écriture impossible dans " + pricesFile + " : " + e.getMessage());
            return 1;
        }

        System.out.printf("Terminé : %d lignes ajoutées, %d cartes sans prix, %d échecs%s%n",
                written, withoutPrice, failures.size(), failures.isEmpty() ? "" : " " + failures);
        return failures.size() == cards.size() && !cards.isEmpty() ? 1 : 0;
    }
}
