package fr.pokeinvest.collector;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Watchlists de chaque dresseur (fichier subscriptions.json écrit par la synchronisation MongoDB) :
 * chacun a ses propres seuils d'alerte.
 */
public final class Subscriptions {

    /** Une carte suivie par un dresseur. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Entry(String user, String name, String id, String nom, BigDecimal alerte, BigDecimal prixMax) {
    }

    private Subscriptions() {
    }

    /** Cartes regroupées par dresseur (nom affiché → cartes), dans l'ordre du fichier. */
    public static Map<String, List<Watchlist.Entry>> load(Path file) throws IOException {
        Entry[] entries = new ObjectMapper().readValue(file.toFile(), Entry[].class);
        Map<String, List<Watchlist.Entry>> byUser = new LinkedHashMap<>();
        Map<String, String> names = new LinkedHashMap<>();
        for (Entry e : entries) {
            if (e.user() == null || e.id() == null || e.id().isBlank()) {
                continue;
            }
            String name = names.computeIfAbsent(e.user(), u -> e.name() == null || e.name().isBlank() ? u : e.name());
            List<Watchlist.Entry> cards = byUser.computeIfAbsent(name, n -> new ArrayList<>());
            if (cards.stream().noneMatch(c -> c.id().equals(e.id()))) {
                cards.add(new Watchlist.Entry(e.id(), e.nom(), null, e.alerte(), e.prixMax()));
            }
        }
        return byUser;
    }
}
