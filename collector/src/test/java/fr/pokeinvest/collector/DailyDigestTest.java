package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DailyDigestTest {

    static final LocalDate D = LocalDate.of(2026, 12, 5);

    @Test
    void groupsAlertsByTrainerWithoutMentions() {
        Map<String, List<AlertEngine.Alert>> by = new LinkedHashMap<>();
        by.put("Clem", List.of(new AlertEngine.Alert(D, "swsh7-215", "Noctali VMAX", AlertEngine.Type.BAISSE,
                new BigDecimal("1700"), new BigDecimal("1930"), new BigDecimal("-11.92"))));
        by.put("Max", List.of());
        by.put("@everyone", List.of(new AlertEngine.Alert(D, "sv03.5-199", "Dracaufeu ex", AlertEngine.Type.SEUIL,
                new BigDecimal("280"), new BigDecimal("290"), null)));
        String msg = DailyDigest.message(D, by, Optional.of(new MarketMood(10, 5, 3)));
        assertTrue(msg.startsWith("**📟 Dresseur Capital — bilan du 05/12/2026**"));
        assertTrue(msg.contains("Marché plutôt à la hausse : ▲ 10 en hausse"));
        assertTrue(msg.contains("**Clem**\n• 📉 Noctali VMAX (swsh7-215)"));
        assertFalse(msg.contains("**Max**"), "pas de section vide");
        assertFalse(msg.contains("@"), "aucune mention possible");
    }

    @Test
    void saysSoWhenNothingHappened() {
        String msg = DailyDigest.message(D, Map.of("Clem", List.of()), Optional.empty());
        assertTrue(msg.contains("Aucune alerte aujourd'hui"));
    }

    @Test
    void subscriptionsKeepEachTrainersOwnThresholds() throws Exception {
        Path f = Files.createTempFile("subs", ".json");
        Files.writeString(f, """
                [{"user":"discord:1","name":"Clem","id":"a-1","nom":"A","alerte":10,"prixMax":null},
                 {"user":"discord:2","name":"Max","id":"a-1","nom":"A","alerte":30,"prixMax":95},
                 {"user":"discord:1","name":"Clem","id":"b-1","nom":"B","alerte":null,"prixMax":null}]""");
        Map<String, List<Watchlist.Entry>> by = Subscriptions.load(f);
        assertEquals(List.of("Clem", "Max"), List.copyOf(by.keySet()));
        assertEquals(2, by.get("Clem").size());
        assertEquals(new BigDecimal("30"), by.get("Max").get(0).alerte());
        assertEquals(new BigDecimal("95"), by.get("Max").get(0).prixMax());
    }

    @Test
    void marketMoodCountsCardsAgainstTheirMonthlyAverage() throws Exception {
        Path f = Files.createTempFile("market", ".json");
        Files.writeString(f, """
                {"cards":[{"cm":{"trend":110,"avg30":100}},{"cm":{"trend":90,"avg30":100}},{"cm":{"trend":101,"avg30":100}},{"cm":{"trend":50}}]}""");
        assertEquals(Optional.of(new MarketMood(1, 1, 1)), MarketMood.read(f));
        assertEquals(Optional.empty(), MarketMood.read(f.resolveSibling("absent.json")));
    }
}
