package fr.pokeinvest.collector;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Étape 2 : calcule les alertes du jour, les ajoute à data/alerts.csv (lu par le dashboard)
 * et les envoie sur Discord si la variable DISCORD_WEBHOOK_URL est définie.
 *
 * <p>Usage : {@code java -cp collector.jar fr.pokeinvest.collector.AlertsApp [watchlist] [prices] [alerts]}
 */
public final class AlertsApp {

    static final String HEADER = "date,card_id,type,price,variation_pct,message";

    public static void main(String[] args) throws Exception {
        Path watchlist = Path.of(args.length > 0 ? args[0] : "data/watchlist.json");
        Path prices = Path.of(args.length > 1 ? args[1] : "data/prices.csv");
        Path alertsFile = Path.of(args.length > 2 ? args[2] : "data/alerts.csv");
        LocalDate today = LocalDate.now(App.ZONE);

        List<Watchlist.Entry> cards = Watchlist.load(watchlist);
        PriceHistory history = PriceHistory.load(prices, "cardmarket", "trend");
        List<AlertEngine.Alert> alerts = new AlertEngine(history).evaluate(cards, today);

        int added = appendAlerts(alertsFile, alerts);
        System.out.printf("%d alerte(s) aujourd'hui, %d nouvelle(s) dans %s%n", alerts.size(), added, alertsFile);
        alerts.forEach(a -> System.out.println("  " + a.message()));

        String webhook = System.getenv("DISCORD_WEBHOOK_URL");
        if (added == 0) {
            return;
        }
        if (webhook == null || webhook.isBlank()) {
            System.out.println("DISCORD_WEBHOOK_URL absent : pas d'envoi Discord.");
            return;
        }
        try {
            new DiscordNotifier(webhook).send("PokeInvest – alertes du " + today,
                    alerts.stream().map(AlertEngine.Alert::message).toList());
            System.out.println("Alertes envoyées sur Discord.");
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
