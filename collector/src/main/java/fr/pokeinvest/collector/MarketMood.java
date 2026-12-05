package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

/** Humeur du marché : cartes dont le prix du jour est au-dessus / en dessous de leur moyenne 30 j (seuil ±5 %). */
public record MarketMood(int up, int flat, int down) {

    static final double THRESHOLD = 0.05;

    public static Optional<MarketMood> read(Path marketJson) {
        try {
            if (!Files.exists(marketJson)) {
                return Optional.empty();
            }
            JsonNode cards = new ObjectMapper().readTree(marketJson.toFile()).path("cards");
            int up = 0;
            int flat = 0;
            int down = 0;
            for (JsonNode c : cards) {
                double trend = c.path("cm").path("trend").asDouble(0);
                double avg30 = c.path("cm").path("avg30").asDouble(0);
                if (trend <= 0 || avg30 <= 0) {
                    continue;
                }
                double ch = trend / avg30 - 1;
                if (ch >= THRESHOLD) {
                    up++;
                } else if (ch <= -THRESHOLD) {
                    down++;
                } else {
                    flat++;
                }
            }
            return up + flat + down == 0 ? Optional.empty() : Optional.of(new MarketMood(up, flat, down));
        } catch (Exception e) {
            return Optional.empty(); // l'humeur est un bonus : jamais bloquant
        }
    }

    public String label() {
        if (up > down * 1.2) {
            return "plutôt à la hausse";
        }
        if (down > up * 1.2) {
            return "plutôt à la baisse";
        }
        return "calme";
    }
}
