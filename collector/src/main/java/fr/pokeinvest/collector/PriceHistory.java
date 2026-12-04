package fr.pokeinvest.collector;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.TreeMap;

/** Historique d'une métrique (ex. cardmarket/trend) par carte, chargé depuis prices.csv. */
public final class PriceHistory {

    private final Map<String, NavigableMap<LocalDate, BigDecimal>> byCard = new HashMap<>();

    public static PriceHistory load(Path csv, String source, String metric) throws IOException {
        PriceHistory h = new PriceHistory();
        if (!Files.exists(csv)) {
            return h;
        }
        try (var lines = Files.lines(csv, StandardCharsets.UTF_8)) {
            lines.skip(1).forEach(l -> {
                String[] c = l.split(",", -1);
                if (c.length >= 5 && c[2].equals(source) && c[3].equals(metric)) {
                    try {
                        h.put(c[1], LocalDate.parse(c[0]), new BigDecimal(c[4]));
                    } catch (RuntimeException ignored) {
                        // ligne malformée : ignorée
                    }
                }
            });
        }
        return h;
    }

    public void put(String cardId, LocalDate date, BigDecimal price) {
        byCard.computeIfAbsent(cardId, k -> new TreeMap<>()).put(date, price);
    }

    /** Prix exact à cette date. */
    public Optional<BigDecimal> at(String cardId, LocalDate date) {
        return Optional.ofNullable(byCard.getOrDefault(cardId, new TreeMap<>()).get(date));
    }

    /**
     * Dernier prix connu au plus tard à {@code date}, sans remonter plus loin que {@code maxLookbackDays}
     * (tolère quelques jours sans collecte).
     */
    public Optional<BigDecimal> onOrBefore(String cardId, LocalDate date, int maxLookbackDays) {
        NavigableMap<LocalDate, BigDecimal> series = byCard.get(cardId);
        if (series == null) {
            return Optional.empty();
        }
        Map.Entry<LocalDate, BigDecimal> e = series.floorEntry(date);
        if (e == null || e.getKey().isBefore(date.minusDays(maxLookbackDays))) {
            return Optional.empty();
        }
        return Optional.of(e.getValue());
    }
}
