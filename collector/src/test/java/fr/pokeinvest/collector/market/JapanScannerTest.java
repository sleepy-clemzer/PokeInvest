package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class JapanScannerTest {

    private final ObjectMapper m = new ObjectMapper();

    @Test
    void keepsOnlyPrefixedBinderSets() {
        assertEquals(Set.of("SV2a", "M4"), JapanScanner.japaneseSets(Set.of("sv03.5", "ja.SV2a", "ja.M4", "ja.")));
    }

    @Test
    void writesJapaneseCardsWithPrefixedIds(@TempDir Path dir) throws Exception {
        Map<String, String> docs = Map.of(
                "/sets/SV2a", "{\"id\":\"SV2a\",\"cards\":[{\"id\":\"SV2a-201\",\"localId\":\"201\",\"name\":\"リザードンex\",\"image\":\"https://assets.tcgdex.net/ja/SV/SV2a/201\"},{\"id\":\"SV2a-001\",\"localId\":\"001\",\"name\":\"フシギダネ\"}]}",
                "/cards/SV2a-201", "{\"name\":\"リザードンex\",\"rarity\":\"Special illustration rare\",\"pricing\":{\"cardmarket\":{\"trend\":326.9}}}",
                "/cards/SV2a-001", "{\"name\":\"フシギダネ\",\"rarity\":\"Common\"}");
        JsonFetcher api = path -> docs.containsKey(path) ? m.readTree(docs.get(path)) : null;
        JapanScanner.Result r = new JapanScanner(api).run(dir, LocalDate.of(2026, 12, 5), Set.of("SV2a"));
        assertEquals(new JapanScanner.Result(1, 2, 1, 0), r);
        JsonNode out = m.readTree(Files.readString(dir.resolve("setcards-ja.json")));
        JsonNode first = out.path("cards").get(0);
        assertEquals("ja.SV2a-201", first.path("id").asText());
        assertEquals("ja.SV2a", first.path("set").asText());
        assertEquals(326.9, first.path("trend").asDouble(), 0.001);
        assertFalse(out.path("cards").get(1).has("trend"));
    }
}
