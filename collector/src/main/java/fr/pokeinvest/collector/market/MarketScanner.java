package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Scan du marché pour la section « Investir ».
 *
 * <ul>
 *   <li>Catalogue : toutes les extensions TCGdex (hors TCG Pocket), avec leur date de sortie.</li>
 *   <li>Chaque jour : prix des cartes déjà connues à {@link #MIN_PRICE} € ou plus, plus 1/{@link #ROTATION}
 *       du reste du catalogue (découverte des cartes qui montent). Premier lancement : tout le catalogue.</li>
 *   <li>Sorties : {@code data/market.json} (instantané des cartes ≥ 10 €) et
 *       {@code data/market/AAAA-MM.csv} (historique du prix tendance, un fichier par mois).</li>
 * </ul>
 */
public final class MarketScanner {

    public static final BigDecimal MIN_PRICE = new BigDecimal("10");
    public static final int ROTATION = 7;
    static final String POCKET_SERIE = "tcgp";
    static final String HISTORY_HEADER = "date,card_id,trend";

    private final JsonFetcher api;
    private final ObjectMapper mapper = new ObjectMapper();

    public MarketScanner(JsonFetcher api) {
        this.api = api;
    }

    /** Une carte du catalogue avec les infos de son extension. */
    record CatalogCard(String id, String localId, String name, String image,
                       String setId, String setName, String serie, String releaseDate) {
    }

    public record Result(int catalog, int scanned, int kept, int failures) {
    }

    /** Vrai si la carte doit être interrogée aujourd'hui. */
    static boolean shouldScan(String cardId, boolean knownValuable, boolean fullScan, int dayIndex) {
        return fullScan || knownValuable || Math.floorMod(cardId.hashCode(), ROTATION) == Math.floorMod(dayIndex, ROTATION);
    }

    public Result run(Path dataDir, LocalDate today, BigDecimal usdEur) throws IOException, InterruptedException {
        return run(dataDir, today, usdEur, Set.of());
    }

    /**
     * @param trackedSets extensions dont on garde le prix de TOUTES les cartes (page « Taux de drop ») :
     *                    écrites dans setcards.json, y compris sous 10 € ; une carte encore inconnue est interrogée tout de suite.
     */
    public Result run(Path dataDir, LocalDate today, BigDecimal usdEur, Set<String> trackedSets) throws IOException, InterruptedException {
        Path marketFile = dataDir.resolve("market.json");
        Path setCardsFile = dataDir.resolve("setcards.json");
        Map<String, ObjectNode> previous = loadPrevious(marketFile);
        Map<String, ObjectNode> prevSetCards = loadPrevious(setCardsFile);
        Map<String, ObjectNode> setCards = new LinkedHashMap<>();
        boolean fullScan = previous.isEmpty();

        List<CatalogCard> catalog = loadCatalog();
        System.out.printf("Catalogue : %d cartes, %d déjà ≥ %s € (%s)%n", catalog.size(), previous.size(), MIN_PRICE,
                fullScan ? "premier scan complet" : "rotation 1/" + ROTATION);

        Map<String, ObjectNode> kept = new LinkedHashMap<>();
        int scanned = 0;
        int failures = 0;
        int dayIndex = (int) today.toEpochDay();
        for (CatalogCard c : catalog) {
            ObjectNode prev = previous.get(c.id());
            boolean tracked = trackedSets.contains(c.setId());
            ObjectNode prevSet = prevSetCards.get(c.id());
            if (!shouldScan(c.id(), prev != null || (tracked && prevSet == null), fullScan, dayIndex)) {
                if (prev != null) {
                    kept.put(c.id(), prev);
                }
                if (prevSet != null) {
                    setCards.put(c.id(), prevSet);
                }
                continue;
            }
            scanned++;
            try {
                JsonNode card = api.get("/cards/" + c.id());
                ObjectNode entry = card == null ? null : toEntry(c, card, today);
                if (entry != null) {
                    kept.put(c.id(), entry);
                }
                if (tracked && card != null) {
                    setCards.put(c.id(), toSetCard(c, card, today));
                }
            } catch (IOException e) {
                failures++;
                if (prev != null) {
                    kept.put(c.id(), prev); // on garde la dernière valeur connue
                }
                if (prevSet != null) {
                    setCards.put(c.id(), prevSet);
                }
            }
            if (scanned % 500 == 0) {
                System.out.printf("  %d cartes interrogées, %d ≥ %s €%n", scanned, kept.size(), MIN_PRICE);
            }
        }

        writeMarket(marketFile, kept.values(), today, usdEur);
        if (!trackedSets.isEmpty()) {
            writeLines(setCardsFile, setCards.values(), today);
        }
        appendHistory(dataDir, kept.values(), today);
        return new Result(catalog.size(), scanned, kept.size(), failures);
    }

    List<CatalogCard> loadCatalog() throws IOException, InterruptedException {
        Set<String> pocket = new HashSet<>();
        JsonNode tcgp = api.get("/series/" + POCKET_SERIE);
        if (tcgp != null) {
            tcgp.path("sets").forEach(s -> pocket.add(s.path("id").asText()));
        }
        List<CatalogCard> catalog = new ArrayList<>();
        JsonNode sets = api.get("/sets");
        if (sets == null) {
            throw new IOException("Liste des extensions indisponible");
        }
        for (JsonNode brief : sets) {
            String setId = brief.path("id").asText();
            if (pocket.contains(setId)) {
                continue;
            }
            JsonNode set = api.get("/sets/" + setId);
            if (set == null) {
                continue;
            }
            String serie = set.path("serie").path("name").asText("");
            for (JsonNode c : set.path("cards")) {
                catalog.add(new CatalogCard(c.path("id").asText(), c.path("localId").asText(), c.path("name").asText(),
                        c.path("image").asText(null), setId, set.path("name").asText(), serie,
                        set.path("releaseDate").asText(null)));
            }
        }
        return catalog;
    }

    /** Entrée de market.json, ou null si la carte vaut moins de 10 € ou n'a pas de prix. */
    ObjectNode toEntry(CatalogCard c, JsonNode card, LocalDate today) {
        JsonNode cm = card.path("pricing").path("cardmarket");
        BigDecimal trend = num(cm.path("trend"));
        if (trend == null || trend.compareTo(MIN_PRICE) < 0) {
            return null;
        }
        ObjectNode e = mapper.createObjectNode();
        e.put("id", c.id());
        e.put("name", card.path("name").asText(c.name()));
        e.put("localId", c.localId());
        e.put("set", c.setId());
        e.put("setName", c.setName());
        e.put("serie", c.serie());
        if (c.releaseDate() != null) {
            e.put("release", c.releaseDate());
        }
        if (card.hasNonNull("rarity")) {
            e.put("rarity", card.get("rarity").asText());
        }
        if (c.image() != null) {
            e.put("image", c.image());
        }
        ObjectNode p = e.putObject("cm");
        for (String k : List.of("trend", "avg1", "avg7", "avg30", "low")) {
            BigDecimal v = num(cm.path(k));
            if (v != null) {
                p.put(k, v);
            }
        }
        JsonNode tcg = card.path("pricing").path("tcgplayer");
        for (String variant : List.of("holofoil", "normal", "reverse-holofoil", "reverse", "holo", "1st-edition-holofoil", "unlimited-holofoil")) {
            BigDecimal v = num(tcg.path(variant).path("marketPrice"));
            if (v != null) {
                e.put("usd", v);
                break;
            }
        }
        e.put("updated", today.toString());
        return e;
    }

    /** Fiche compacte d'une carte d'une extension suivie (prix tendance, même sous 10 €, ou absent). */
    ObjectNode toSetCard(CatalogCard c, JsonNode card, LocalDate today) {
        ObjectNode e = mapper.createObjectNode();
        e.put("id", c.id());
        e.put("set", c.setId());
        e.put("name", card.path("name").asText(c.name()));
        e.put("localId", c.localId());
        e.put("rarity", card.path("rarity").asText("None"));
        if (c.image() != null) {
            e.put("image", c.image());
        }
        BigDecimal trend = num(card.path("pricing").path("cardmarket").path("trend"));
        if (trend != null) {
            e.put("trend", trend);
        }
        e.put("updated", today.toString());
        return e;
    }

    private void writeLines(Path file, Iterable<ObjectNode> cards, LocalDate today) throws IOException {
        Files.createDirectories(file.getParent());
        StringBuilder sb = new StringBuilder("{\"date\":").append(mapper.writeValueAsString(today.toString())).append(",\"cards\":[\n");
        boolean first = true;
        for (ObjectNode c : cards) {
            sb.append(first ? "" : ",\n").append(mapper.writeValueAsString(c));
            first = false;
        }
        sb.append("\n]}\n");
        Files.writeString(file, sb.toString(), StandardCharsets.UTF_8);
    }

    private static BigDecimal num(JsonNode n) {
        if (!n.isNumber()) {
            return null;
        }
        BigDecimal v = n.decimalValue().setScale(2, RoundingMode.HALF_UP);
        return v.signum() > 0 ? v : null;
    }

    private Map<String, ObjectNode> loadPrevious(Path file) throws IOException {
        Map<String, ObjectNode> map = new HashMap<>();
        if (Files.exists(file)) {
            JsonNode root = mapper.readTree(file.toFile());
            for (JsonNode c : root.path("cards")) {
                if (c instanceof ObjectNode o) {
                    map.put(o.path("id").asText(), o);
                }
            }
        }
        return map;
    }

    private void writeMarket(Path file, Iterable<ObjectNode> cards, LocalDate today, BigDecimal usdEur) throws IOException {
        ObjectNode root = mapper.createObjectNode();
        root.put("date", today.toString());
        root.put("minPrice", MIN_PRICE);
        if (usdEur != null) {
            root.put("usdEur", usdEur);
        }
        ArrayNode arr = root.putArray("cards");
        cards.forEach(arr::add);
        Files.createDirectories(file.getParent());
        // une carte par ligne : diffs git lisibles
        StringBuilder sb = new StringBuilder("{\"date\":").append(mapper.writeValueAsString(today.toString()))
                .append(",\"minPrice\":").append(MIN_PRICE);
        if (usdEur != null) {
            sb.append(",\"usdEur\":").append(usdEur.toPlainString());
        }
        sb.append(",\"cards\":[\n");
        for (int i = 0; i < arr.size(); i++) {
            sb.append(mapper.writeValueAsString(arr.get(i))).append(i < arr.size() - 1 ? ",\n" : "\n");
        }
        sb.append("]}\n");
        Files.writeString(file, sb.toString(), StandardCharsets.UTF_8);
    }

    /** Ajoute le prix tendance du jour des cartes mises à jour aujourd'hui (idempotent). */
    private void appendHistory(Path dataDir, Iterable<ObjectNode> cards, LocalDate today) throws IOException {
        Path file = dataDir.resolve("market").resolve(today.toString().substring(0, 7) + ".csv");
        Files.createDirectories(file.getParent());
        Set<String> done = new HashSet<>();
        boolean exists = Files.exists(file);
        if (exists) {
            try (var lines = Files.lines(file)) {
                lines.filter(l -> l.startsWith(today + ",")).forEach(l -> done.add(l.split(",")[1]));
            }
        }
        StringBuilder sb = new StringBuilder(exists ? "" : HISTORY_HEADER + "\n");
        for (ObjectNode c : cards) {
            String id = c.path("id").asText();
            if (today.toString().equals(c.path("updated").asText()) && done.add(id)) {
                sb.append(today).append(',').append(id).append(',')
                        .append(c.path("cm").path("trend").decimalValue().toPlainString()).append('\n');
            }
        }
        Files.writeString(file, sb.toString(), StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
    }
}
