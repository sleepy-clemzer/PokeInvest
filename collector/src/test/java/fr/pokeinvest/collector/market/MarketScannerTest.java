package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class MarketScannerTest {

    private static final ObjectMapper M = new ObjectMapper();
    private static final LocalDate DAY = LocalDate.of(2026, 12, 5);

    /** Fausse API : 2 extensions (dont une TCG Pocket ignorée), 3 cartes. */
    private static final class FakeApi implements JsonFetcher {
        final Map<String, String> docs = new HashMap<>();
        final List<String> calls = new ArrayList<>();

        FakeApi(double charizardTrend) {
            docs.put("/series/tcgp", "{\"sets\":[{\"id\":\"A1\"}]}");
            docs.put("/sets", "[{\"id\":\"sv03.5\"},{\"id\":\"A1\"}]");
            docs.put("/sets/sv03.5", """
                    {"id":"sv03.5","name":"151","releaseDate":"2023-09-22","serie":{"name":"Scarlet & Violet"},
                     "cards":[{"id":"sv03.5-199","localId":"199","name":"Charizard ex","image":"img/199"},
                              {"id":"sv03.5-001","localId":"001","name":"Bulbasaur","image":"img/001"},
                              {"id":"sv03.5-205","localId":"205","name":"Mew ex"}]}""");
            docs.put("/cards/sv03.5-199", """
                    {"name":"Charizard ex","rarity":"Special illustration rare","pricing":{
                      "cardmarket":{"trend":%s,"avg1":290,"avg7":280.123,"avg30":260,"low":240},
                      "tcgplayer":{"holofoil":{"marketPrice":330.5}}}}""".formatted(charizardTrend));
            docs.put("/cards/sv03.5-001", "{\"name\":\"Bulbasaur\",\"pricing\":{\"cardmarket\":{\"trend\":0.2}}}");
            docs.put("/cards/sv03.5-205", "{\"name\":\"Mew ex\",\"pricing\":{\"cardmarket\":{\"trend\":19.9}}}");
        }

        @Override
        public JsonNode get(String path) throws java.io.IOException {
            calls.add(path);
            String d = docs.get(path);
            return d == null ? null : M.readTree(d);
        }
    }

    @Test
    void firstRunScansEverythingAndKeepsValuableCards(@TempDir Path dir) throws Exception {
        FakeApi api = new FakeApi(291.05);
        MarketScanner.Result r = new MarketScanner(api).run(dir, DAY, new BigDecimal("0.86"));

        assertEquals(3, r.catalog());
        assertEquals(3, r.scanned());
        assertEquals(2, r.kept());
        assertFalse(api.calls.contains("/sets/A1"), "TCG Pocket ignoré");

        JsonNode market = M.readTree(dir.resolve("market.json").toFile());
        assertEquals("2026-12-05", market.path("date").asText());
        assertEquals(0.86, market.path("usdEur").asDouble(), 1e-9);
        JsonNode chari = market.path("cards").get(0);
        assertEquals("sv03.5-199", chari.path("id").asText());
        assertEquals("151", chari.path("setName").asText());
        assertEquals("2023-09-22", chari.path("release").asText());
        assertEquals(280.12, chari.path("cm").path("avg7").asDouble(), 1e-9);
        assertEquals(330.5, chari.path("usd").asDouble(), 1e-9);

        List<String> hist = Files.readAllLines(dir.resolve("market/2026-12.csv"));
        assertEquals(List.of(MarketScanner.HISTORY_HEADER, "2026-12-05,sv03.5-199,291.05", "2026-12-05,sv03.5-205,19.90"), hist);
    }

    @Test
    void nextDayRefreshesKnownCardsAndIsIdempotent(@TempDir Path dir) throws Exception {
        new MarketScanner(new FakeApi(291.05)).run(dir, DAY, null);
        FakeApi api = new FakeApi(300);
        MarketScanner.Result r = new MarketScanner(api).run(dir, DAY.plusDays(1), null);

        assertTrue(api.calls.contains("/cards/sv03.5-199"), "carte ≥ 10 € rafraîchie chaque jour");
        assertTrue(r.scanned() >= 2);
        new MarketScanner(new FakeApi(300)).run(dir, DAY.plusDays(1), null); // relance le même jour
        long lines = Files.readAllLines(dir.resolve("market/2026-12.csv")).stream().filter(l -> l.startsWith("2026-12-06")).count();
        assertEquals(2, lines);
    }

    @Test
    void rotationCoversTheCatalogInSevenDays() {
        String id = "sv01-001";
        int hits = 0;
        for (int d = 0; d < MarketScanner.ROTATION; d++) {
            if (MarketScanner.shouldScan(id, false, false, d)) {
                hits++;
            }
        }
        assertEquals(1, hits);
        assertTrue(MarketScanner.shouldScan(id, true, false, 3));
    }

    @Test
    void trackedSetsKeepEveryCardEvenCheapOnes(@TempDir Path dir) throws Exception {
        FakeApi api = new FakeApi(291.05);
        new MarketScanner(api).run(dir, DAY, null, java.util.Set.of("sv03.5"));
        JsonNode sc = M.readTree(dir.resolve("setcards.json").toFile());
        assertEquals(3, sc.path("cards").size(), "y compris Bulbasaur à 0,20 € et Mew sans rareté connue");
        JsonNode bulba = sc.path("cards").get(1);
        assertEquals("sv03.5-001", bulba.path("id").asText());
        assertEquals(0.2, bulba.path("trend").asDouble(), 1e-9);
        assertEquals("None", sc.path("cards").get(2).path("rarity").asText());

        // le lendemain, Bulbasaur (< 10 €, déjà connu) n'est pas forcément ré-interrogé mais reste dans le fichier
        new MarketScanner(new FakeApi(300)).run(dir, DAY.plusDays(1), null, java.util.Set.of("sv03.5"));
        assertEquals(3, M.readTree(dir.resolve("setcards.json").toFile()).path("cards").size());
    }
}
