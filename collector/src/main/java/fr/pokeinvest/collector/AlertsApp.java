package fr.pokeinvest.collector;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Étape 2 : calcule les alertes du jour, les ajoute à data/alerts.csv (lu par le site), puis publie
 * <b>un seul message par jour</b> sur le salon Discord (DISCORD_WEBHOOK_URL) : les alertes de chaque
 * dresseur sous son nom, sans mention, et l'humeur du marché.
 *
 * <p>Usage : {@code java -cp collector.jar fr.pokeinvest.collector.AlertsApp [watchlist] [prices] [alerts] [subscriptions]}
 */
public final class AlertsApp {

    static final String HEADER = "date,card_id,type,price,variation_pct,message";

    public static void main(String[] args) throws Exception {
        Path watchlist = Path.of(args.length > 0 ? args[0] : "data/watchlist.json");
        Path prices = Path.of(args.length > 1 ? args[1] : "data/prices.csv");
        Path alertsFile = Path.of(args.length > 2 ? args[2] : "data/alerts.csv");
        Path dir = alertsFile.toAbsolutePath().getParent();
        Path subscriptions = args.length > 3 ? Path.of(args[3]) : dir.resolve("subscriptions.json");
        LocalDate today = LocalDate.now(App.ZONE);

        List<Watchlist.Entry> cards = Watchlist.load(watchlist);
        PriceHistory history = PriceHistory.load(prices, "cardmarket", "trend");
        AlertEngine engine = new AlertEngine(history);
        List<AlertEngine.Alert> alerts = engine.evaluate(cards, today);

        int added = appendAlerts(alertsFile, alerts);
        System.out.printf("%d alerte(s) aujourd'hui, %d nouvelle(s) dans %s%n", alerts.size(), added, alertsFile);
        alerts.forEach(a -> System.out.println("  " + a.message()));

        // Alertes de chaque dresseur, avec ses propres seuils (sinon : alertes communes)
        Map<String, List<AlertEngine.Alert>> byTrainer = new LinkedHashMap<>();
        if (Files.exists(subscriptions)) {
            Subscriptions.load(subscriptions).forEach((name, list) -> byTrainer.put(name, engine.evaluate(list, today)));
        } else if (!alerts.isEmpty()) {
            byTrainer.put("", alerts);
        }

        String digest = DailyDigest.message(today, byTrainer, MarketMood.read(dir.resolve("market.json")));
        // calendrier des sorties : lu depuis le repo (lancé à la racine par GitHub Actions)
        Path releases = Path.of(System.getenv().getOrDefault("RELEASES_FILE", "dashboard/shared/releases.json"));
        digest = Releases.line(releases, today).map(l -> l + "\n\n").orElse("") + digest;
        System.out.println(digest);

        Path sent = dir.resolve("digest-sent.txt");
        if (Files.exists(sent) && Files.readString(sent, StandardCharsets.UTF_8).strip().equals(today.toString())) {
            System.out.println("Bilan du jour déjà publié sur Discord.");
            return;
        }
        String webhook = System.getenv("DISCORD_WEBHOOK_URL");
        if (webhook == null || webhook.isBlank()) {
            System.out.println("DISCORD_WEBHOOK_URL absent : pas d'envoi Discord.");
            return;
        }
        try {
            new DiscordNotifier(webhook).send(digest);
            Files.writeString(sent, today + "\n", StandardCharsets.UTF_8);
            System.out.println("Bilan du jour publié sur Discord.");
        } catch (Exception e) {
            // Une panne Discord ne doit pas faire échouer la collecte : on log et on continue.
            System.err.println("Envoi Discord impossible : " + e.getMessage());
        }
    }

    /** Ajoute les alertes absentes (idempotent par date + carte + type). */
    static int appendAlerts(Path file, List<AlertEngine.Alert> alerts) throws IOException {
        Set<String> known = new HashSet<>();
        boolean exists = Files.exists(file) && Files.size(file) > 0;
        if (exists) {
            for (String l : Files.readAllLines(file, StandardCharsets.UTF_8)) {
                String[] c = l.split(",", 4);
                if (c.length >= 3) {
                    known.add(c[0] + "|" + c[1] + "|" + c[2]);
                }
            }
        }
        StringBuilder sb = new StringBuilder();
        if (!exists) {
            sb.append(HEADER).append('\n');
        }
        int added = 0;
        for (AlertEngine.Alert a : alerts) {
            if (known.add(a.date() + "|" + a.cardId() + "|" + a.type())) {
                sb.append(a.date()).append(',').append(a.cardId()).append(',').append(a.type()).append(',')
                        .append(a.price().toPlainString()).append(',')
                        .append(a.variationPct() == null ? "" : a.variationPct().toPlainString()).append(',')
                        .append('"').append(a.message().replace("\"", "'")).append('"').append('\n');
                added++;
            }
        }
        if (added > 0 || !exists) {
            if (file.getParent() != null) {
                Files.createDirectories(file.getParent());
            }
            Files.writeString(file, sb.toString(), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        }
        return added;
    }
}
