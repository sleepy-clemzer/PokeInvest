package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

/**
 * Transforme l'objet {@code pricing} d'une carte TCGdex en lignes de prix.
 *
 * <p>Format TCGdex (extrait) :
 * <pre>
 * "pricing": {
 *   "cardmarket": { "unit": "EUR", "trend": 52.3, "avg7": 50.1, "avg30": 48.9, "low": 40, "trend-holo": ... },
 *   "tcgplayer":  { "unit": "USD", "holofoil": { "marketPrice": 61.2, "lowPrice": 55 }, "normal": { ... } }
 * }
 * </pre>
 */
public final class TcgdexPricingParser {

    /** Métriques Cardmarket conservées (et leur variante « -holo » si présente). */
    static final List<String> CARDMARKET_METRICS = List.of("trend", "avg7", "avg30", "low");

    /** Champs TCGplayer conservés, par variante, et leur nom de métrique dans le CSV. */
    static final Map<String, String> TCGPLAYER_FIELDS = Map.of(
            "marketPrice", "market",
            "lowPrice", "low");

    private TcgdexPricingParser() {
    }

    public static List<PriceRow> parse(String cardId, JsonNode card, LocalDate date) {
        List<PriceRow> rows = new ArrayList<>();
        JsonNode pricing = card.path("pricing");
        if (pricing.isMissingNode() || pricing.isNull()) {
            return rows;
        }

        JsonNode cm = pricing.path("cardmarket");
        if (cm.isObject()) {
            String currency = cm.path("unit").asText("EUR");
            for (String metric : CARDMARKET_METRICS) {
                addIfPositive(rows, date, cardId, "cardmarket", metric, cm.path(metric), currency);
                addIfPositive(rows, date, cardId, "cardmarket", metric + "-holo", cm.path(metric + "-holo"), currency);
            }
        }

        JsonNode tcp = pricing.path("tcgplayer");
        if (tcp.isObject()) {
            String currency = tcp.path("unit").asText("USD");
            Iterator<Map.Entry<String, JsonNode>> variants = tcp.fields();
            List<String> variantNames = new ArrayList<>();
            while (variants.hasNext()) {
                Map.Entry<String, JsonNode> e = variants.next();
                if (e.getValue().isObject()) {
                    variantNames.add(e.getKey());
                }
            }
            variantNames.sort(null); // ordre stable dans le CSV
            for (String variant : variantNames) {
                JsonNode v = tcp.get(variant);
                for (String field : List.of("marketPrice", "lowPrice")) {
                    addIfPositive(rows, date, cardId, "tcgplayer",
                            TCGPLAYER_FIELDS.get(field) + "-" + variant, v.path(field), currency);
                }
            }
        }
        return rows;
    }

    private static void addIfPositive(List<PriceRow> rows, LocalDate date, String cardId, String source,
                                      String metric, JsonNode value, String currency) {
        if (!value.isNumber()) {
            return;
        }
        BigDecimal price = value.decimalValue().setScale(2, RoundingMode.HALF_UP);
        if (price.signum() <= 0) {
            return;
        }
        rows.add(new PriceRow(date, cardId, source, metric, price, currency));
    }
}
